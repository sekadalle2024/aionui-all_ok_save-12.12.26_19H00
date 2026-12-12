import type { Case52AccordionPayload } from '../components/Case52AccordionRenderer';
import type { SequentialNodeExecutionResult, WorkflowGeneratedOfficeDoc } from '../types/clientWorkflow';
import type { ClientSessionConfig, WorkflowTreeNode } from '../types/workflow';
import { markdownToParsedTables } from './eAuditSqliteStore';
import { downloadBlob, sanitizeFilenameSegment } from './exportHelpers';
import { buildMissionStepDocHtml } from './missionStepDocExporter';
import { buildMissionStepDocReportHtml } from './missionStepDocReportExporter';
import { buildDefaultMissionStepReportDocument } from './missionStepDocumentModel';
import { buildMissionStepExcelBuffer } from './missionStepExcelExporter';
import type { ParsedBaseTable } from './missionStepsFormatData';

const WORKFLOW_OFFICE_DOCS_PREFIX = 'eaudit_workflow_office_docs_v1_';
export const WORKFLOW_OFFICE_DOCS_UPDATED_EVENT = 'eaudit:workflow-office-docs-updated';

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function extractReadableMarkdownForOffice(rawContent: string): string {
  const trimmed = (rawContent || '').trim();
  if (!trimmed) return '';

  if (trimmed.startsWith('__CASE52_ACCORDION__') || trimmed.startsWith('__CASE53_ACCORDION__')) {
    const prefix = trimmed.startsWith('__CASE52_ACCORDION__') ? '__CASE52_ACCORDION__' : '__CASE53_ACCORDION__';
    try {
      const payload = JSON.parse(trimmed.slice(prefix.length)) as Case52AccordionPayload;
      if (Array.isArray(payload.sections) && payload.sections.length > 0) {
        return payload.sections
          .map((sec, idx) => {
            const heading = sec.title || sec.etapeName || `Section ${idx + 1}`;
            return `## ${heading}\n\n${sec.content || ''}`;
          })
          .join('\n\n---\n\n');
      }
    } catch {
      return trimmed;
    }
  }

  const ciaPrefixes = ['__CIA_ACCORDION__', '__CIA_METHODO_ACCORDION__', '__METHODO_REVISION_ACCORDION__', '__GUIDE_COMMANDES_ACCORDION__'];
  for (const prefix of ciaPrefixes) {
    if (trimmed.startsWith(prefix)) {
      try {
        const parsed = JSON.parse(trimmed.slice(prefix.length)) as Array<{
          title?: string;
          subtitle?: string;
          content?: string;
          data?: Array<{ title?: string; content?: string }>;
        }>;
        const sections = prefix === '__GUIDE_COMMANDES_ACCORDION__' && parsed[0]?.data ? parsed[0].data : parsed;
        if (Array.isArray(sections) && sections.length > 0) {
          return sections.map((sec, idx) => `## ${sec.title || `Rubrique ${idx + 1}`}\n\n${sec.content || ''}`).join('\n\n---\n\n');
        }
      } catch {
        return trimmed;
      }
    }
  }

  return trimmed;
}

/**
 * Détecte la nature native Office de chaque étape de mission.
 * Conformément à la règle métier : le format natif par défaut est `.doc`
 * (`word-report` pour les livrables narratifs/FRAP/rapports/revues/relances/emails,
 * `word-tables` pour les matrices et programmes tabulaires).
 */
export function detectStepOfficeFormat(stepTitle: string, rawContent: string, agentCatalogId?: string): 'word-tables' | 'word-report' {
  const norm = `${stepTitle} ${agentCatalogId || ''}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const tableFocusedKeywords = ['programme de travail', 'programme_controle', 'programme controle', 'feuille de couverture', 'matrice', 'collecte', 'leadsheet', 'lead_balance', 'revue analytique', 'echantillonnage', 'grille de separation', 'tableau'];

  const reportFocusedKeywords = ['frap', 'rapport', 'synthese', 'cartographie', 'heatmap', 'plan', 'note', 'revue manager', 'node_revue_manager', 'relance', 'node_relance_audite', 'email', 'node_email', 'websearch', 'node_agent_websearch', 'llm', 'node_llm_google', 'trigger', 'schedule'];

  if (reportFocusedKeywords.some((kw) => norm.includes(kw))) {
    return 'word-report';
  }
  if (tableFocusedKeywords.some((kw) => norm.includes(kw))) {
    return 'word-tables';
  }

  const markdown = extractReadableMarkdownForOffice(rawContent);
  const parsedTables = markdownToParsedTables(markdown, 'detect');
  const proseWithoutTables = markdown
    .split('\n')
    .filter((line) => !line.trim().startsWith('|') && !line.trim().startsWith('#') && line.trim().length > 0)
    .join(' ');

  if (parsedTables.length > 0 && proseWithoutTables.length < 180) {
    return 'word-tables';
  }

  return 'word-report';
}

function buildSynthesizedTablesAndNarrative(
  stepTitle: string,
  markdown: string,
  stepKey: string
): {
  tables: ParsedBaseTable[];
  narrativeText: string;
} {
  let tables = markdownToParsedTables(markdown, stepKey);

  // Extract non-table narrative text cleanly for Word Rapport mode
  const narrativeLines = markdown
    .split('\n')
    .filter((line) => {
      const trimmed = line.trim();
      if (trimmed.startsWith('|')) return false;
      if (/^[-|: ]+$/.test(trimmed)) return false;
      return true;
    })
    .map((line) => line.replace(/^#{1,6}\s+/, '').trim());

  const narrativeText = narrativeLines.join('\n').trim();

  if (tables.length === 0) {
    tables = [
      {
        id: `tbl_${stepKey}`,
        title: stepTitle || 'Livrable étape de mission',
        headers: ['Rubrique', 'Description'],
        rows: [
          ['Intitulé du livrable', stepTitle || 'Étape de mission'],
          ['Synthèse opérationnelle', narrativeText.slice(0, 1400) || 'Contenu généré lors de l’exécution du workflow séquentiel.'],
        ],
      },
    ];
  }

  return { tables, narrativeText };
}

export async function generateOfficeDocFromExecutionResult(options: { workflowId: string; workflowName: string; result: SequentialNodeExecutionResult; clientName?: string; userSignature?: string; overrideNature?: 'word-tables' | 'word-report' | 'excel'; designMode?: 'with-design' | 'without-design'; agentCatalogId?: string }): Promise<WorkflowGeneratedOfficeDoc> {
  const { workflowId, workflowName, result, clientName = 'E-audit Client', userSignature = '', overrideNature, designMode = 'with-design', agentCatalogId } = options;
  const stepKey = result.stepKey || result.nodeId;
  const rawContent = result.content || result.error || '';
  const readableMarkdown = extractReadableMarkdownForOffice(rawContent);
  const stepNature: 'word-tables' | 'word-report' | 'excel' = overrideNature || detectStepOfficeFormat(result.label, readableMarkdown, agentCatalogId);

  const syntheticNode: WorkflowTreeNode = {
    id: stepKey,
    label: result.label,
    nodeType: 'document',
    isMissionStep: true,
    stepKey,
    reference: `WF-${String(result.stepIndex).padStart(2, '0')}`,
    phase: result.caseName ? `${workflowName} · ${result.caseName}` : workflowName,
    norme: result.sourceKind === 'command_user' ? 'Command user E-audit' : result.sourceKind === 'agent_node' ? 'Agent Orchestration' : 'Workflow command builder',
  };

  const session: Pick<ClientSessionConfig, 'client' | 'userSignature'> = {
    client: clientName,
    userSignature,
  };

  const { tables, narrativeText } = buildSynthesizedTablesAndNarrative(result.label, readableMarkdown, stepKey);
  const datePart = new Date().toISOString().slice(0, 10);
  const slugTitle = sanitizeFilenameSegment(result.label) || `Etape_${result.stepIndex}`;
  const slugPhase = sanitizeFilenameSegment(workflowName || 'Workflow');
  const designSuffix = designMode === 'with-design' ? '_Design' : '_Standard';

  if (stepNature === 'excel') {
    const { buffer, tableCount, sheetCount } = await buildMissionStepExcelBuffer({
      node: syntheticNode,
      tables,
      session,
      designMode,
      fileBaseName: slugTitle,
    });
    const base64 = uint8ArrayToBase64(buffer);
    const filename = `${slugTitle}_${slugPhase}${designSuffix}_${datePart}.xlsx`;
    return {
      id: `doc_${stepKey}_excel_${Date.now().toString(36)}`,
      workflowId,
      workflowName,
      stepKey,
      stepTitle: result.label,
      phaseName: syntheticNode.phase || workflowName,
      stepNature: 'excel',
      formatExt: 'xlsx',
      designMode,
      filename,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      contentBase64: base64,
      tableCount,
      sheetCount,
      sizeBytes: buffer.byteLength,
      createdAt: Date.now(),
    };
  }

  if (stepNature === 'word-tables') {
    const html = buildMissionStepDocHtml({
      node: syntheticNode,
      tables,
      session,
      designMode,
    });
    const filename = `${slugTitle}_${slugPhase}_Tables${designSuffix}_${datePart}.doc`;
    return {
      id: `doc_${stepKey}_wt_${Date.now().toString(36)}`,
      workflowId,
      workflowName,
      stepKey,
      stepTitle: result.label,
      phaseName: syntheticNode.phase || workflowName,
      stepNature: 'word-tables',
      formatExt: 'doc',
      designMode,
      filename,
      mimeType: 'application/msword;charset=utf-8',
      contentText: html,
      tableCount: tables.length,
      sizeBytes: new Blob([html]).size,
      createdAt: Date.now(),
    };
  }

  // Default: Word Rapport (.doc)
  const reportDoc = buildDefaultMissionStepReportDocument(syntheticNode, tables, clientName, narrativeText);
  const html = buildMissionStepDocReportHtml({
    node: syntheticNode,
    tables,
    document: reportDoc,
    session,
    designMode,
  });
  const filename = `${slugTitle}_${slugPhase}_Rapport${designSuffix}_${datePart}.doc`;
  return {
    id: `doc_${stepKey}_wr_${Date.now().toString(36)}`,
    workflowId,
    workflowName,
    stepKey,
    stepTitle: result.label,
    phaseName: syntheticNode.phase || workflowName,
    stepNature: 'word-report',
    formatExt: 'doc',
    designMode,
    filename,
    mimeType: 'application/msword;charset=utf-8',
    contentText: html,
    tableCount: tables.length,
    sizeBytes: new Blob([html]).size,
    createdAt: Date.now(),
  };
}

export function downloadWorkflowOfficeDoc(doc: WorkflowGeneratedOfficeDoc): void {
  if (doc.formatExt === 'xlsx' && doc.contentBase64) {
    const bytes = base64ToUint8Array(doc.contentBase64);
    const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const blob = new Blob([arrayBuffer], { type: doc.mimeType });
    downloadBlob(blob, doc.filename);
    return;
  }

  const html = doc.contentText || '<html lang="fr"><body><p>Document vide</p></body></html>';
  const blob = new Blob(['\ufeff', html], { type: doc.mimeType || 'application/msword;charset=utf-8' });
  downloadBlob(blob, doc.filename);
}

export function loadWorkflowOfficeDocsLocal(userId?: string): WorkflowGeneratedOfficeDoc[] {
  try {
    const key = `${WORKFLOW_OFFICE_DOCS_PREFIX}${userId || 'default'}`;
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as WorkflowGeneratedOfficeDoc[]) : [];
  } catch {
    return [];
  }
}

export function saveWorkflowOfficeDocsLocal(userId: string | undefined, docs: WorkflowGeneratedOfficeDoc[]): void {
  try {
    const trimmed = docs.slice(0, 60);
    const key = `${WORKFLOW_OFFICE_DOCS_PREFIX}${userId || 'default'}`;
    localStorage.setItem(key, JSON.stringify(trimmed));
    const dispatchDocsUpdated = () => {
      window.dispatchEvent(new CustomEvent(WORKFLOW_OFFICE_DOCS_UPDATED_EVENT, { detail: { docs: trimmed } }));
    };
    if (typeof queueMicrotask === 'function') {
      queueMicrotask(dispatchDocsUpdated);
    } else {
      Promise.resolve().then(dispatchDocsUpdated);
    }
  } catch {
    // Ignore storage quota exceeded; try trimming binary base64 items to keep latest docs
    try {
      const liteDocs = docs.slice(0, 20);
      const key = `${WORKFLOW_OFFICE_DOCS_PREFIX}${userId || 'default'}`;
      localStorage.setItem(key, JSON.stringify(liteDocs));
    } catch {
      // Ignore unrecoverable quota error
    }
  }
}
