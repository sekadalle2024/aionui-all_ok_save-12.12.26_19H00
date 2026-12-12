import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Behavior, Type } from '@google/genai';
import {
  loadLocalEnvSafely,
  normalizeQueryEauditRagInput,
  resolveRagTimeoutMs,
} from '../server/mcp/eauditRagMcpServer';
import {
  assertNoEmptyGeminiObjectSchema,
  convertMcpToolToGeminiFunctionDeclaration,
  createInProcessMcpClient,
} from '../server/mcp/geminiMcpBridge';
import {
  EAUDIT_AGENT_SYSTEM_PROMPT,
  EAUDIT_LIVE_SYSTEM_PROMPT,
  buildEauditChatSystemInstruction,
} from '../server/prompts/eauditAgentPrompt';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(SCRIPT_DIR, '..');

function validateN8nWorkflowFile(filePath: string, expectedNamespaces: string[]): void {
  const raw = fs.readFileSync(filePath, 'utf8');
  const parsed = JSON.parse(raw) as {
    name?: string;
    nodes?: Array<{ name: string; type: string; parameters?: Record<string, unknown> }>;
    connections?: Record<string, Record<string, Array<Array<{ node: string }>>>>;
  };
  assert.ok(Array.isArray(parsed.nodes) && parsed.nodes.length >= 4, `${filePath}: nodes manquants`);
  const nodeNames = new Set(parsed.nodes.map((n) => n.name));
  assert.ok(parsed.connections && typeof parsed.connections === 'object', `${filePath}: connections manquantes`);
  for (const [source, outputs] of Object.entries(parsed.connections)) {
    assert.ok(nodeNames.has(source), `${filePath}: source inconnue "${source}"`);
    for (const branchList of Object.values(outputs)) {
      for (const edgeGroup of branchList) {
        for (const edge of edgeGroup) {
          assert.ok(nodeNames.has(edge.node), `${filePath}: cible inconnue "${edge.node}"`);
        }
      }
    }
  }
  for (const ns of expectedNamespaces) {
    assert.ok(raw.includes(ns), `${filePath}: namespace Pinecone "${ns}" manquant`);
  }
  console.log(`✔ Workflow n8n valide : ${path.basename(filePath)} (${parsed.nodes.length} nodes)`);
}

async function runMockMcpSuite(): Promise<void> {
  // 1. Prompt integrity checks
  assert.ok(EAUDIT_AGENT_SYSTEM_PROMPT.includes('Directeur de l\'Audit et du Contrôle Interne'), 'Prompt manquant');
  assert.ok(EAUDIT_AGENT_SYSTEM_PROMPT.includes('SYSCOHADA révisé'), 'Prompt incomplet');
  assert.ok(EAUDIT_AGENT_SYSTEM_PROMPT.includes('query_eaudit_rag'), 'Référence tool manquante');
  assert.ok(EAUDIT_LIVE_SYSTEM_PROMPT.includes('GEMINI LIVE'), 'Section Live manquante');
  assert.ok(buildEauditChatSystemInstruction('Test').includes('Test'), 'Extra context manquant');
  console.log('✔ Prompts Livrable 1 complets et intègres');

  // 2. Timeout enforcement (>= 45000 ms)
  assert.equal(resolveRagTimeoutMs({ N8N_RAG_TIMEOUT_MS: '5000' }), 45_000, 'Timeout plancher 45s non respecté');
  assert.equal(resolveRagTimeoutMs({}), 45_000, 'Timeout défaut 45s non respecté');
  assert.equal(resolveRagTimeoutMs({ N8N_RAG_TIMEOUT_MS: '60000' }), 60_000, 'Timeout 60s non respecté');
  console.log('✔ Timeout >= 45000 ms vérifié');

  // 3. Defensive JSON normalization for stringified fields
  const normalized = normalizeQueryEauditRagInput({
    contexte_utilisateur: 'Comment utiliser le mode avancé sur E-audit pro ?',
    requetes: [
      {
        id: 'Requete 1',
        Database: 'Logiciel E-audit',
        Question: 'Syntaxe du mode avancé et variables CTR',
        'Terme de recherche': '{"Logiciel":"E-audit pro","Mode":"Avancé"}',
        'Nombre de resultat de recherche': 25, // clamped to 15
        'Format de reponse attendu': '{"commande":"","variables":[]}',
      },
    ],
  });
  assert.equal(normalized.requetes[0]['Nombre de resultat de recherche'], 15);
  assert.deepEqual(normalized.requetes[0]['Terme de recherche'], { Logiciel: 'E-audit pro', Mode: 'Avancé' });
  assert.deepEqual(normalized.requetes[0]['Format de reponse attendu'], { commande: '', variables: [] });
  console.log('✔ Normalisation défensive JSON stringifié + clamp topK validée');

  // 4. In-memory MCP Client <-> Server + Gemini Schema validation
  let capturedBody: Record<string, unknown> | null = null;
  const mockFetch: typeof fetch = async (_url, init) => {
    capturedBody = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
    return new Response(
      JSON.stringify({
        'Requete 1': {
          etape_boutton_demarrer: 'E-audit pro -> Phase Réalisation -> FRAP -> Avancé',
          commande_exemple: '[Command] = FRAP\n[Mode] = Avancé\n[CTR 1] = Vérifier les factures',
        },
        'Requete 2': {
          explication_pas_a_pas: 'Renseigner [CTR 1], [CTR 2] avec un espace avant le numéro.',
        },
        'Requete 3': {
          piege_syntaxe: 'Toujours mettre un espace entre CTR et le chiffre (CTR 1, pas CTR1).',
        },
        'Agent RAG': {
          avis_personnel: 'Les 3 bases confirment la syntaxe exacte de FRAP en mode Avancé.',
          lacunes_ou_nuances: 'Aucune lacune majeure.',
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  const bridge = await createInProcessMcpClient({
    webhookUrlOverride: 'https://mock-n8n.local/webhook/eaudit-rag-agent',
    fetchImpl: mockFetch,
    env: { N8N_RAG_TIMEOUT_MS: '45000' },
  });

  try {
    const tools = await bridge.listTools();
    assert.equal(tools.length, 1);
    assert.equal(tools[0].name, 'query_eaudit_rag');

    // Standard Gemini declaration check (no empty OBJECT)
    const chatDecl = convertMcpToolToGeminiFunctionDeclaration(tools[0], { nonBlocking: false });
    assertNoEmptyGeminiObjectSchema(chatDecl.parameters, 'chatDecl');
    const itemProps = chatDecl.parameters?.properties?.requetes?.items?.properties;
    assert.equal(itemProps?.['Terme de recherche']?.type, Type.STRING);
    assert.equal(itemProps?.['Format de reponse attendu']?.type, Type.STRING);

    // Live Gemini declaration check (Behavior.NON_BLOCKING)
    const liveDecl = convertMcpToolToGeminiFunctionDeclaration(tools[0], { nonBlocking: true });
    assertNoEmptyGeminiObjectSchema(liveDecl.parameters, 'liveDecl');
    assert.equal(liveDecl.behavior, Behavior.NON_BLOCKING);
    console.log('✔ Conversion schéma MCP -> Gemini sans aucun Type.OBJECT vide + NON_BLOCKING Live validée');

    // Call official 3-database example with stringified JSON args
    const callRes = await bridge.callTool('query_eaudit_rag', {
      contexte_utilisateur: 'Comment paramétrer une FRAP en mode Avancé avec CTR 1 ?',
      requetes: [
        {
          id: 'Requete 1',
          Database: 'Logiciel E-audit',
          Question: 'Syntaxe exacte de [Command] = FRAP en mode Avancé',
          'Terme de recherche': '{"Logiciel":"E-audit pro","Etape de mission":"FRAP","Mode":"Avancé"}',
          'Nombre de resultat de recherche': 5,
          'Format de reponse attendu': '{"etape_boutton_demarrer":"","commande_exemple":""}',
        },
        {
          id: 'Requete 2',
          Database: 'Manuel de formation E-audit',
          Question: 'Procédure pas à pas pour la FRAP',
          'Terme de recherche': '{"Etape de mission":"FRAP"}',
          'Nombre de resultat de recherche': 5,
          'Format de reponse attendu': '{"explication_pas_a_pas":""}',
        },
        {
          id: 'Requete 3',
          Database: 'FAQ',
          Question: 'Erreurs fréquentes avec les variables CTR',
          'Terme de recherche': '{"Variable":"CTR"}',
          'Nombre de resultat de recherche': 3,
          'Format de reponse attendu': '{"piege_syntaxe":""}',
        },
      ],
    });

    assert.equal(callRes.isError, false);
    assert.ok(capturedBody && Array.isArray(capturedBody.requetes) && capturedBody.requetes.length === 3);
    const parsedOut = callRes.parsed as Record<string, unknown>;
    assert.ok(parsedOut['Agent RAG'], 'Réponse Agent RAG manquante');
    console.log('✔ Appel MCP bout-en-bout 3 bases (Mock n8n) validé');
  } finally {
    await bridge.close();
  }

  // 5. Error handling test (missing webhook & HTTP 500)
  const errBridge = await createInProcessMcpClient({
    webhookUrlOverride: 'https://mock-n8n.local/webhook/fail',
    fetchImpl: async () => new Response('Internal error', { status: 500 }),
  });
  try {
    const errRes = await errBridge.callTool('query_eaudit_rag', {
      requetes: [
        {
          id: 'Requete 1',
          Database: 'FAQ',
          Question: 'Test erreur HTTP',
          'Format de reponse attendu': '{}',
        },
      ],
    });
    assert.equal(errRes.isError, true);
    console.log('✔ Gestion propre des erreurs HTTP n8n (isError: true sans crash) validée');
  } finally {
    await errBridge.close();
  }
}

async function runLiveRagTest(): Promise<void> {
  const url = (process.env.N8N_RAG_WEBHOOK_URL || '').trim();
  if (!url) {
    console.error('❌ N8N_RAG_WEBHOOK_URL non configuré dans .env pour --live');
    process.exit(1);
  }
  const bridge = await createInProcessMcpClient();
  try {
    console.log(`📡 Appel réel vers ${url} (timeout ${resolveRagTimeoutMs()} ms)...`);
    const res = await bridge.callTool('query_eaudit_rag', {
      contexte_utilisateur: 'Test réel 3 bases E-Audit Suite',
      requetes: [
        {
          id: 'Requete 1',
          Database: 'Logiciel E-audit',
          Question: 'Quels sont les principaux modes disponibles dans E-audit pro ?',
          'Terme de recherche': '{"Logiciel":"E-audit pro","Mode":"Avancé"}',
          'Nombre de resultat de recherche': 5,
          'Format de reponse attendu': '{"modes":[],"commande_exemple":""}',
        },
      ],
    });
    console.log(res.isError ? '⚠️ Réponse erreur MCP :' : '✅ Réponse réelle n8n RAG :');
    console.log(res.text);
  } finally {
    await bridge.close();
  }
}

async function main(): Promise<void> {
  loadLocalEnvSafely(PROJECT_ROOT);
  const n8nDir = path.join(PROJECT_ROOT, 'n8n', 'workflows');
  validateN8nWorkflowFile(path.join(n8nDir, 'eaudit-rag-agent-api.json'), ['manuel_formation', 'logiciel_eaudit', 'faq', 'seka-3072']);
  validateN8nWorkflowFile(path.join(n8nDir, 'eaudit-pinecone-ingestion.json'), ['manuel_formation', 'logiciel_eaudit', 'faq', 'seka-3072']);

  await runMockMcpSuite();

  if (process.argv.includes('--live')) {
    await runLiveRagTest();
  }
}

void main().catch((err) => {
  console.error('❌ Échec test-rag-mcp:', err);
  process.exit(1);
});
