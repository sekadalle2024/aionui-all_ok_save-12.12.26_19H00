import { Behavior, Type, type Content, type FunctionDeclaration, type GoogleGenAI, type Schema } from '@google/genai';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createEauditRagMcpServer, type EauditRagExecutionOptions } from './eauditRagMcpServer';

export interface McpToolDefinitionLike {
  name: string;
  description?: string;
  inputSchema: Record<string, unknown>;
}

export interface InProcessMcpBridgeHandle {
  client: Client;
  close: () => Promise<void>;
  listTools: () => Promise<McpToolDefinitionLike[]>;
  getGeminiFunctionDeclarations: (options?: { nonBlocking?: boolean }) => Promise<FunctionDeclaration[]>;
  callTool: (name: string, args: unknown) => Promise<{ isError: boolean; text: string; parsed?: unknown }>;
}

const JSON_OBJECT_HINT_SUFFIX = ' (chaîne JSON valide représentant un objet JSON, ex: {"cle":"valeur"})';

function mapPrimitiveType(rawType: unknown): Type {
  switch (rawType) {
    case 'integer':
      return Type.INTEGER;
    case 'number':
      return Type.NUMBER;
    case 'boolean':
      return Type.BOOLEAN;
    case 'array':
      return Type.ARRAY;
    case 'object':
      return Type.OBJECT;
    case 'string':
    default:
      return Type.STRING;
  }
}

export function convertMcpSchemaNodeToGeminiSchema(node: unknown, fieldName = 'root'): Schema {
  if (!node || typeof node !== 'object') {
    return { type: Type.STRING, description: `Valeur texte pour ${fieldName}` };
  }

  const record = node as Record<string, unknown>;
  const rawType = Array.isArray(record.type) ? record.type[0] : record.type;
  const baseDescription = typeof record.description === 'string' ? record.description.trim() : '';

  if (rawType === 'object' || (!rawType && (record.properties || record.additionalProperties !== undefined))) {
    const rawProps = record.properties && typeof record.properties === 'object' && !Array.isArray(record.properties) ? (record.properties as Record<string, unknown>) : {};
    const propKeys = Object.keys(rawProps);
    const hasOpenAdditionalProps = record.additionalProperties !== undefined && record.additionalProperties !== false;

    // Gemini API rejects OBJECT schemas with empty `properties` (HTTP 400).
    // Convert open/dynamic object nodes (e.g. `Terme de recherche`, `Format de reponse attendu`) into STRING (stringified JSON).
    if (propKeys.length === 0 || (hasOpenAdditionalProps && propKeys.length === 0)) {
      const hint = baseDescription.toLowerCase().includes('json') ? `${baseDescription} — passer sous forme de chaîne JSON valide.` : `${baseDescription || `Objet JSON pour ${fieldName}`}${JSON_OBJECT_HINT_SUFFIX}`;
      return {
        type: Type.STRING,
        description: hint,
      };
    }

    const properties: Record<string, Schema> = {};
    for (const [key, childSchema] of Object.entries(rawProps)) {
      properties[key] = convertMcpSchemaNodeToGeminiSchema(childSchema, key);
    }

    const required = Array.isArray(record.required) ? record.required.filter((r): r is string => typeof r === 'string' && r in properties) : undefined;

    return {
      type: Type.OBJECT,
      ...(baseDescription ? { description: baseDescription } : {}),
      properties,
      ...(required && required.length > 0 ? { required } : {}),
    };
  }

  if (rawType === 'array') {
    const convertedItems = record.items ? convertMcpSchemaNodeToGeminiSchema(record.items, `${fieldName}[]`) : { type: Type.STRING };
    return {
      type: Type.ARRAY,
      ...(baseDescription ? { description: baseDescription } : {}),
      items: convertedItems,
    };
  }

  const mappedType = mapPrimitiveType(rawType);
  const schema: Schema = {
    type: mappedType,
    ...(baseDescription ? { description: baseDescription } : {}),
  };

  if (Array.isArray(record.enum) && record.enum.length > 0 && mappedType === Type.STRING) {
    schema.enum = record.enum.map((val) => String(val));
  }

  return schema;
}

export function assertNoEmptyGeminiObjectSchema(schema: Schema | undefined, path = 'parameters'): void {
  if (!schema) return;
  if (schema.type === Type.OBJECT) {
    const props = schema.properties || {};
    if (Object.keys(props).length === 0) {
      throw new Error(`Invalid Gemini schema at "${path}": OBJECT schema must define non-empty properties.`);
    }
    for (const [key, child] of Object.entries(props)) {
      assertNoEmptyGeminiObjectSchema(child, `${path}.${key}`);
    }
  }
  if (schema.type === Type.ARRAY && schema.items) {
    assertNoEmptyGeminiObjectSchema(schema.items, `${path}[]`);
  }
}

export function convertMcpToolToGeminiFunctionDeclaration(tool: McpToolDefinitionLike, options: { nonBlocking?: boolean } = {}): FunctionDeclaration {
  const convertedParameters = convertMcpSchemaNodeToGeminiSchema(tool.inputSchema, tool.name);
  assertNoEmptyGeminiObjectSchema(convertedParameters, tool.name);

  return {
    name: tool.name,
    description: tool.description || '',
    parameters: convertedParameters,
    ...(options.nonBlocking ? { behavior: Behavior.NON_BLOCKING } : {}),
  };
}

export async function createInProcessMcpClient(serverOptions: EauditRagExecutionOptions = {}): Promise<InProcessMcpBridgeHandle> {
  const server = createEauditRagMcpServer(serverOptions);
  const client = new Client(
    {
      name: 'eaudit-gemini-mcp-client',
      version: '1.0.0',
    },
    {
      capabilities: {},
    }
  );

  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);

  const listTools = async (): Promise<McpToolDefinitionLike[]> => {
    const res = await client.listTools();
    return (res.tools || []).map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: (t.inputSchema || { type: 'object', properties: {} }) as Record<string, unknown>,
    }));
  };

  const getGeminiFunctionDeclarations = async (options: { nonBlocking?: boolean } = {}): Promise<FunctionDeclaration[]> => {
    const tools = await listTools();
    return tools.map((tool) => convertMcpToolToGeminiFunctionDeclaration(tool, options));
  };

  const callTool = async (name: string, args: unknown): Promise<{ isError: boolean; text: string; parsed?: unknown }> => {
    const toolArgs = args && typeof args === 'object' && !Array.isArray(args) ? (args as Record<string, unknown>) : {};
    const res = await client.callTool({
      name,
      arguments: toolArgs,
    });
    const textParts = Array.isArray(res.content) ? res.content.filter((c): c is { type: 'text'; text: string } => Boolean(c && typeof c === 'object' && c.type === 'text' && typeof c.text === 'string')).map((c) => c.text) : [];
    const text = textParts.join('\n').trim() || JSON.stringify(res);
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = undefined;
    }
    return {
      isError: Boolean(res.isError),
      text,
      parsed,
    };
  };

  const close = async (): Promise<void> => {
    await Promise.allSettled([client.close(), server.close()]);
  };

  return {
    client,
    close,
    listTools,
    getGeminiFunctionDeclarations,
    callTool,
  };
}

let sharedBridgePromise: Promise<InProcessMcpBridgeHandle> | null = null;

export function getSharedEauditMcpBridge(): Promise<InProcessMcpBridgeHandle> {
  if (!sharedBridgePromise) {
    sharedBridgePromise = createInProcessMcpClient().catch((err) => {
      sharedBridgePromise = null;
      throw err;
    });
  }
  return sharedBridgePromise;
}

export interface RunGeminiMcpChatParams {
  ai: GoogleGenAI;
  model?: string;
  systemInstruction: string;
  contents: Content[];
  maxToolRounds?: number;
  mcpBridge?: InProcessMcpBridgeHandle;
}

export interface RunGeminiMcpChatResult {
  text: string;
  toolCallsExecuted: Array<{ name: string; isError: boolean }>;
  rounds: number;
}

export async function runGeminiChatWithMcpTools(params: RunGeminiMcpChatParams): Promise<RunGeminiMcpChatResult> {
  const bridge = params.mcpBridge ?? (await getSharedEauditMcpBridge());
  const functionDeclarations = await bridge.getGeminiFunctionDeclarations({ nonBlocking: false });
  const model = params.model || 'gemini-4-hydrogen';
  const maxToolRounds = Math.max(1, Math.min(6, params.maxToolRounds ?? 4));

  const conversation: Content[] = [...params.contents];
  const toolCallsExecuted: Array<{ name: string; isError: boolean }> = [];
  let rounds = 0;

  while (rounds < maxToolRounds) {
    rounds += 1;
    const response = await params.ai.models.generateContent({
      model,
      contents: conversation,
      config: {
        systemInstruction: params.systemInstruction,
        tools: [{ functionDeclarations }],
      },
    });

    const calls = response.functionCalls;
    const candidateContent = response.candidates?.[0]?.content;

    if (!calls || calls.length === 0) {
      return {
        text: (response.text || '').trim(),
        toolCallsExecuted,
        rounds,
      };
    }

    if (candidateContent) {
      conversation.push(candidateContent);
    }

    const responseParts = await Promise.all(
      calls.map(async (call, idx) => {
        const toolName = call.name || 'query_eaudit_rag';
        const callId = call.id || `${toolName}_${rounds}_${idx}`;
        const toolRes = await bridge.callTool(toolName, call.args || {});
        toolCallsExecuted.push({ name: toolName, isError: toolRes.isError });
        return {
          functionResponse: {
            id: callId,
            name: toolName,
            response: toolRes.parsed && typeof toolRes.parsed === 'object' && !Array.isArray(toolRes.parsed) ? (toolRes.parsed as Record<string, unknown>) : { output: toolRes.parsed ?? toolRes.text, isError: toolRes.isError },
          },
        };
      })
    );

    conversation.push({
      role: 'user',
      parts: responseParts,
    });
  }

  // Final synthesis turn without requesting further tools if maxToolRounds was reached
  const finalResponse = await params.ai.models.generateContent({
    model,
    contents: conversation,
    config: {
      systemInstruction: params.systemInstruction,
    },
  });

  return {
    text: (finalResponse.text || '').trim(),
    toolCallsExecuted,
    rounds: rounds + 1,
  };
}
