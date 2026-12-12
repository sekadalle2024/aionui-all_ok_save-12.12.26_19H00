import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';

export const EAUDIT_RAG_DATABASES = ['Manuel de formation E-audit', 'Logiciel E-audit', 'FAQ'] as const;
export type EauditRagDatabase = (typeof EAUDIT_RAG_DATABASES)[number];

export const DEFAULT_RAG_TIMEOUT_MS = 45_000;
export const MIN_RAG_TIMEOUT_MS = 45_000;
export const MAX_RAG_TIMEOUT_MS = 180_000;

export const QUERY_EAUDIT_RAG_TOOL_SPEC = {
  name: 'query_eaudit_rag',
  description: "Interroge l'Agent RAG Pinecone de la suite E-Audit via n8n. Permet d'envoyer 1 à N requêtes ciblées vers les 3 bases ('Manuel de formation E-audit', 'Logiciel E-audit', 'FAQ') en précisant un schéma JSON de réponse attendu (valeurs vides) et retourne les résultats structurés + l'avis personnel de l'Agent RAG.",
  inputSchema: {
    type: 'object' as const,
    required: ['requetes'],
    properties: {
      contexte_utilisateur: {
        type: 'string',
        description: "La question brute ou le contexte global de l'utilisateur pour aider l'Agent RAG à formuler son avis personnel.",
      },
      requetes: {
        type: 'array',
        minItems: 1,
        items: {
          type: 'object',
          required: ['id', 'Database', 'Question', 'Format de reponse attendu'],
          properties: {
            id: {
              type: 'string',
              description: "Identifiant séquentiel de la requête : 'Requete 1', 'Requete 2', etc.",
            },
            Database: {
              type: 'string',
              enum: ['Manuel de formation E-audit', 'Logiciel E-audit', 'FAQ'],
              description: 'Base vectorielle à interroger en priorité.',
            },
            Question: {
              type: 'string',
              description: 'Question précise posée à la base vectorielle.',
            },
            'Terme de recherche': {
              type: 'object',
              additionalProperties: { type: 'string' },
              description: 'Paires clé-valeur guidant la recherche sémantique (ex: Logiciel, Etape de mission, Mode, Rubriques).',
            },
            'Nombre de resultat de recherche': {
              type: 'integer',
              minimum: 1,
              maximum: 15,
              default: 5,
              description: 'Nombre de passages (topK) à récupérer dans Pinecone.',
            },
            'Format de reponse attendu': {
              type: 'object',
              description: 'Squelette JSON ou nested JSON avec valeurs vides ("", [], null) que l\'Agent RAG devra remplir.',
            },
          },
        },
      },
    },
  },
};

export interface NormalizedRagQueryItem {
  id: string;
  Database: EauditRagDatabase;
  Question: string;
  'Terme de recherche': Record<string, string>;
  'Nombre de resultat de recherche': number;
  'Format de reponse attendu': Record<string, unknown>;
}

export interface NormalizedRagInputPayload {
  contexte_utilisateur?: string;
  requetes: NormalizedRagQueryItem[];
}

export interface EauditRagExecutionOptions {
  webhookUrlOverride?: string;
  timeoutMsOverride?: number;
  fetchImpl?: typeof fetch;
  env?: Record<string, string | undefined>;
}

export interface EauditRagMcpToolResult {
  [key: string]: unknown;
  isError?: boolean;
  content: Array<{ type: 'text'; text: string }>;
  structured?: unknown;
}

const DatabaseSchema = z.enum(EAUDIT_RAG_DATABASES);

const NormalizedRequestItemSchema = z.object({
  id: z.string().min(1),
  Database: DatabaseSchema,
  Question: z.string().min(1),
  'Terme de recherche': z.record(z.string(), z.string()),
  'Nombre de resultat de recherche': z.number().int().min(1).max(15),
  'Format de reponse attendu': z.record(z.string(), z.unknown()),
});

const NormalizedInputSchema = z.object({
  contexte_utilisateur: z.string().optional(),
  requetes: z.array(NormalizedRequestItemSchema).min(1),
});

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

export function parseJsonLikeObject(value: unknown, fallback: Record<string, unknown> = {}): Record<string, unknown> {
  if (value === null || value === undefined) {
    return fallback;
  }
  if (typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  if (typeof value === 'string') {
    const cleaned = stripCodeFences(value);
    if (!cleaned) return fallback;
    try {
      const parsed = JSON.parse(cleaned) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function normalizeSearchTerms(value: unknown): Record<string, string> {
  const obj = parseJsonLikeObject(value, {});
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    const cleanKey = String(k || '').trim();
    if (!cleanKey) continue;
    if (v === null || v === undefined) continue;
    if (typeof v === 'string') {
      if (v.trim()) out[cleanKey] = v.trim();
    } else if (typeof v === 'number' || typeof v === 'boolean') {
      out[cleanKey] = String(v);
    } else {
      out[cleanKey] = JSON.stringify(v);
    }
  }
  return out;
}

function normalizeDatabaseName(raw: unknown): EauditRagDatabase {
  const str = String(raw || '').trim();
  if ((EAUDIT_RAG_DATABASES as readonly string[]).includes(str)) {
    return str as EauditRagDatabase;
  }
  const lower = str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (lower.includes('manuel') || lower === 'manuel_formation') {
    return 'Manuel de formation E-audit';
  }
  if (lower.includes('logiciel') || lower === 'logiciel_eaudit') {
    return 'Logiciel E-audit';
  }
  if (lower.includes('faq')) {
    return 'FAQ';
  }
  throw new Error(`Database invalide "${str}". Valeurs attendues : ${EAUDIT_RAG_DATABASES.join(', ')}.`);
}

function clampTopK(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) return 5;
  return Math.max(1, Math.min(15, Math.round(parsed)));
}

export function normalizeQueryEauditRagInput(rawArgs: unknown): NormalizedRagInputPayload {
  let rootObj: Record<string, unknown>;
  if (typeof rawArgs === 'string') {
    rootObj = parseJsonLikeObject(rawArgs, {});
  } else if (rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs)) {
    rootObj = rawArgs as Record<string, unknown>;
  } else {
    throw new Error('Arguments query_eaudit_rag invalides : un objet JSON contenant "requetes" est requis.');
  }

  let rawRequetes: unknown = rootObj.requetes;
  if (typeof rawRequetes === 'string') {
    const cleaned = stripCodeFences(rawRequetes);
    try {
      rawRequetes = JSON.parse(cleaned);
    } catch {
      rawRequetes = [];
    }
  }

  if (!Array.isArray(rawRequetes) || rawRequetes.length === 0) {
    throw new Error('Le champ "requetes" doit contenir au moins 1 requête structurée.');
  }

  const normalizedItems: NormalizedRagQueryItem[] = rawRequetes.map((entry, idx) => {
    const item = typeof entry === 'string' ? parseJsonLikeObject(entry, {}) : entry && typeof entry === 'object' && !Array.isArray(entry) ? (entry as Record<string, unknown>) : {};
    const id = String(item.id || `Requete ${idx + 1}`).trim() || `Requete ${idx + 1}`;
    const Database = normalizeDatabaseName(item.Database);
    const Question = String(item.Question || '').trim();
    if (!Question) {
      throw new Error(`La requête "${id}" doit inclure une "Question" non vide.`);
    }
    const terms = normalizeSearchTerms(item['Terme de recherche']);
    const topK = clampTopK(item['Nombre de resultat de recherche']);
    const expectedFormat = parseJsonLikeObject(item['Format de reponse attendu'], {
      synthese: '',
      details: [],
    });

    return {
      id,
      Database,
      Question,
      'Terme de recherche': terms,
      'Nombre de resultat de recherche': topK,
      'Format de reponse attendu': expectedFormat,
    };
  });

  const contexteUtilisateur = typeof rootObj.contexte_utilisateur === 'string' && rootObj.contexte_utilisateur.trim() ? rootObj.contexte_utilisateur.trim() : undefined;

  return NormalizedInputSchema.parse({
    ...(contexteUtilisateur ? { contexte_utilisateur: contexteUtilisateur } : {}),
    requetes: normalizedItems,
  });
}

export function loadLocalEnvSafely(envDir?: string): void {
  try {
    const candidatePath = path.join(envDir || process.cwd(), '.env');
    if (!fs.existsSync(candidatePath)) return;
    const raw = fs.readFileSync(candidatePath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      if (!key || (process.env[key] !== undefined && process.env[key] !== '')) continue;
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      process.env[key] = val;
    }
  } catch {
    // Ignore local .env read errors
  }
}

export function resolveRagTimeoutMs(env: Record<string, string | undefined> = process.env, overrideMs?: number): number {
  const candidate = overrideMs ?? Number(env.N8N_RAG_TIMEOUT_MS);
  if (Number.isFinite(candidate) && candidate > 0) {
    return Math.max(MIN_RAG_TIMEOUT_MS, Math.min(MAX_RAG_TIMEOUT_MS, Math.round(candidate)));
  }
  return DEFAULT_RAG_TIMEOUT_MS;
}

export function validateRagWebhookUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error('N8N_RAG_WEBHOOK_URL non configuré. Renseignez cette variable dans .env (ex: https://votre-n8n.com/webhook/eaudit-rag-agent).');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`N8N_RAG_WEBHOOK_URL invalide : "${trimmed}".`);
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error(`Protocole non autorisé pour N8N_RAG_WEBHOOK_URL : "${parsed.protocol}".`);
  }
  const host = parsed.hostname.toLowerCase();
  if (host === '169.254.169.254' || host === 'metadata.google.internal') {
    throw new Error('Hôte metadata bloqué pour N8N_RAG_WEBHOOK_URL.');
  }
  return parsed.toString();
}

export async function executeQueryEauditRag(rawArgs: unknown, options: EauditRagExecutionOptions = {}): Promise<EauditRagMcpToolResult> {
  const env = options.env || process.env;
  let normalizedInput: NormalizedRagInputPayload;
  try {
    normalizedInput = normalizeQueryEauditRagInput(rawArgs);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      isError: true,
      content: [
        {
          type: 'text',
          text: JSON.stringify({ error: true, stage: 'validation', message }, null, 2),
        },
      ],
    };
  }

  let webhookUrl: string;
  try {
    webhookUrl = validateRagWebhookUrl(options.webhookUrlOverride ?? env.N8N_RAG_WEBHOOK_URL ?? '');
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      isError: true,
      content: [
        {
          type: 'text',
          text: JSON.stringify({ error: true, stage: 'configuration', message }, null, 2),
        },
      ],
    };
  }

  const timeoutMs = resolveRagTimeoutMs(env, options.timeoutMsOverride);
  const fetchFn = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  const authToken = (env.N8N_WEBHOOK_AUTH_TOKEN || '').trim();
  const authHeader = (env.N8N_WEBHOOK_AUTH_HEADER || '').trim() || 'Authorization';
  if (authToken) {
    headers[authHeader] = authToken;
  }

  try {
    const response = await fetchFn(webhookUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(normalizedInput),
      signal: controller.signal,
    });
    const rawBody = await response.text();

    if (!response.ok) {
      return {
        isError: true,
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                error: true,
                stage: 'n8n_http',
                status: response.status,
                message: `Erreur HTTP ${response.status} retournée par le webhook n8n RAG.`,
                details: rawBody.slice(0, 1200),
              },
              null,
              2
            ),
          },
        ],
      };
    }

    let parsedOutput: unknown = rawBody;
    try {
      parsedOutput = rawBody ? JSON.parse(rawBody) : {};
    } catch {
      parsedOutput = { rawText: rawBody };
    }

    const formattedText = typeof parsedOutput === 'string' ? parsedOutput : JSON.stringify(parsedOutput, null, 2);
    return {
      isError: false,
      content: [{ type: 'text', text: formattedText }],
      structured: parsedOutput,
    };
  } catch (err) {
    const errorObj = err instanceof Error ? err : new Error(String(err));
    const isAbort = errorObj.name === 'AbortError';
    return {
      isError: true,
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              error: true,
              stage: isAbort ? 'timeout' : 'network',
              timeoutMs,
              message: isAbort ? `Timeout RAG n8n dépassé après ${timeoutMs} ms.` : `Impossible de joindre le webhook n8n RAG : ${errorObj.message}`,
            },
            null,
            2
          ),
        },
      ],
    };
  } finally {
    clearTimeout(timer);
  }
}

export function createEauditRagMcpServer(options: EauditRagExecutionOptions = {}): Server {
  const server = new Server(
    {
      name: 'eaudit-rag-mcp-server',
      version: '1.0.0',
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: [
        {
          name: QUERY_EAUDIT_RAG_TOOL_SPEC.name,
          description: QUERY_EAUDIT_RAG_TOOL_SPEC.description,
          inputSchema: QUERY_EAUDIT_RAG_TOOL_SPEC.inputSchema,
        },
      ],
    };
  });

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    if (request.params.name !== QUERY_EAUDIT_RAG_TOOL_SPEC.name) {
      return {
        isError: true,
        content: [
          {
            type: 'text',
            text: JSON.stringify({ error: true, message: `Outil MCP inconnu : ${request.params.name}` }),
          },
        ],
      };
    }

    const result = await executeQueryEauditRag(request.params.arguments, options);
    return {
      isError: Boolean(result.isError),
      content: result.content,
    };
  });

  return server;
}

async function runStdioMain(): Promise<void> {
  loadLocalEnvSafely(process.cwd());
  const server = createEauditRagMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

const isDirectEntry = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isDirectEntry || process.argv.includes('--stdio')) {
  void runStdioMain().catch((err) => {
    console.error('[eaudit-rag-mcp-server] Fatal stdio startup error:', err);
    process.exit(1);
  });
}
