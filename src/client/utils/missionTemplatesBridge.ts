import { chatApi } from '../api';
import type { ClientUser, StoredConversation, StoredMessage } from '../types';
import type { MissionStepDocBlock, MissionStepDocumentData } from '../types/missionStepDocument';
import type { WorkflowTreeNode } from '../types/workflow';
import type { CiaSection } from '../components/CiaAccordionRenderer';
import type { Case52AccordionPayload, Case52Section, DocTemplatePayload } from '../components/Case52AccordionRenderer';
import type { PapierTravailData } from '../services/claraPapierTravailService';
import { buildWordTablesDocxBlob, exportAuditReportDocx, exportFrapIndividuelleDocx, type AuditReportExportPayload, type AuditReportStage, type FrapIndividuelleExportPayload, type WordTablesDocxPayload } from './auditReportExporter';
import { getStepDocumentFromSqlite, importMissionStepFromDocFile, importMissionStepFromDocReportFile, importMissionStepFromExcelFile, loadEAuditSqliteDb, markdownToParsedTables } from './eAuditSqliteStore';
import { exportMissionStepToDoc } from './missionStepDocExporter';
import { exportMissionStepReportToDoc } from './missionStepDocReportExporter';
import { exportMissionStepToExcel } from './missionStepExcelExporter';
import { hasActiveDesignModeling } from './tableDesignModeling';
import { extractParsedTableFromDomElement, extractParsedTablesFromMessageElement, normalizeWorkflowBaseTables, renderParsedTablesToMessageContent, type ParsedBaseTable } from './missionStepsFormatData';
import { findMessageContainer, getMessageIdFromContainer } from './tablePersistence';
import { computeLeadBalanceFromBase64, computeLeadBalanceFromFile, exportLeadBalanceIntegraleExcel, exportLeadBalanceToExcel, exportLeadSheetIntegraleExcel, exportSingleLeadSheetExcel, registerLeadBalanceContext, resolveLeadBalanceContext, type LeadBalanceComputationResult, type LeadBalanceExportSection, type LeadBalanceResults, type LeadBalanceSavedData, type ResolvedLeadBalanceContext } from './leadBalanceEngine';
import { calculateSampleSizeLocal, exportEchantillonnageIntegraleExcel, exportEchantillonnageTableExcel, exportEchantillonnageToExcel, parseSamplingDataFile, performAnalysisLocal, performSamplingLocal, resolveEchantillonnageContext, type CalculateSizeParams, type CalculateSizeResponse, type EchantillonnageAccordionData, type EchantillonnageExportSection, type EchantillonnageSavedData, type PerformAnalysisParams, type PerformAnalysisResponse, type PerformSamplingParams, type PerformSamplingResponse, type ResolvedEchantillonnageContext, type SamplingInputTable } from './echantillonnageEngine';

export type TemplateFormatKind = 'word-tables' | 'word-report' | 'excel' | 'excel-multi';
export type TemplateDesignModeKind = 'with-design' | 'without-design';

export interface TemplateExportOutcome {
  filename: string;
  tableCount: number;
  sheetCount?: number;
  blockCount?: number;
}

export interface TemplateImportOutcome {
  fileName: string;
  tableCount: number;
  sheetCount?: number;
  blockCount?: number;
  messageId?: string;
}

export interface IntegraleImportOutcome {
  importedCount: number;
  totalSections: number;
  messageId?: string;
  createdNewAccordion: boolean;
  stepTitles: string[];
  errors: string[];
}

export interface DeleteMissionStepOutcome {
  deletedStepTitle: string;
  remainingSections: number;
  deletedEntireMessage: boolean;
}

export interface DeleteAllMissionStepsOutcome {
  deletedCount: number;
  messageId: string;
}

export interface EAuditMissionTemplatesAPI {
  isStepLocked: (targetTable?: HTMLTableElement | null) => boolean;
  exportFromTable: (targetTable: HTMLTableElement | null, format: TemplateFormatKind, designMode: TemplateDesignModeKind) => Promise<TemplateExportOutcome>;
  exportMissionStepsIntegrale: (targetTable?: HTMLTableElement | null, onProgress?: (index: number, total: number, stepTitle: string) => void) => Promise<{ exportedCount: number; filenames: string[]; skippedCount: number }>;
  importToTable: (targetTable: HTMLTableElement | null, file: File, format: TemplateFormatKind, designMode: TemplateDesignModeKind) => Promise<TemplateImportOutcome>;
  importMissionStepsIntegrale: (targetTable: HTMLTableElement | null, files: FileList | File[], onProgress?: (index: number, total: number, fileName: string) => void) => Promise<IntegraleImportOutcome>;
  deleteMissionStep: (targetTable?: HTMLTableElement | null) => Promise<DeleteMissionStepOutcome>;
  deleteAllMissionStepsIntegrale: (targetTable?: HTMLTableElement | null) => Promise<DeleteAllMissionStepsOutcome>;
  exportAuditReport: (payload: AuditReportExportPayload) => Promise<{ filename: string; count: number; etape: AuditReportStage }>;
  exportFrapIndividuelle: (payload: FrapIndividuelleExportPayload) => Promise<{ filename: string; sectionsCount: number }>;
  exportWordTablesDocx: (payload: WordTablesDocxPayload) => Promise<{ blob: Blob; filename: string; tableCount: number }>;
  processLeadBalanceFile: (file: File) => Promise<LeadBalanceComputationResult>;
  processLeadBalanceBase64: (fileBase64: string, filename?: string) => Promise<LeadBalanceComputationResult>;
  exportLeadBalanceExcel: (results: LeadBalanceResults, sourceFilename?: string) => string;
  registerLeadBalanceContext: (containerEl: HTMLElement | null | undefined, results: LeadBalanceResults, filename?: string, sectionTables?: LeadBalanceSavedData['sectionTables']) => void;
  saveLeadBalanceState: (targetTable: HTMLTableElement | null | undefined, payload: { fileName: string; results: LeadBalanceResults; source?: 'widget' | 'menu' }) => Promise<boolean>;
  getLeadBalanceExportContext: (targetTable?: HTMLTableElement | null, options?: { includeCommonSummary?: boolean }) => ResolvedLeadBalanceContext;
  exportLeadBalanceIntegrale: (targetTable?: HTMLTableElement | null) => Promise<{ filename: string; sheetCount: number }>;
  exportLeadSheetIntegrale: (targetTable?: HTMLTableElement | null, onProgress?: (index: number, total: number, sectionName: string) => void) => Promise<{ fileCount: number; filenames: string[] }>;
  exportSingleLeadSheet: (targetTable?: HTMLTableElement | null, sectionId?: string) => Promise<{ filename: string; sheetName: string }>;
  parseSamplingFile: (file: File) => Promise<{ headers: string[]; rows: string[][] }>;
  performSampling: (tableData: SamplingInputTable, params: PerformSamplingParams) => PerformSamplingResponse;
  calculateSampleSize: (params: CalculateSizeParams) => CalculateSizeResponse;
  performAnalysis: (tableData: SamplingInputTable, params: PerformAnalysisParams) => PerformAnalysisResponse;
  exportEchantillonnageExcel: (data: EchantillonnageAccordionData, sourceFilename?: string) => string;
  getEchantillonnageExportContext: (targetTable?: HTMLTableElement | null) => ResolvedEchantillonnageContext;
  exportEchantillonnageIntegrale: (targetTable?: HTMLTableElement | null) => Promise<{ filename: string; sheetCount: number }>;
  exportEchantillonnageTable: (targetTable?: HTMLTableElement | null, sectionId?: string) => Promise<{ filename: string; sheetName: string }>;
  saveEchantillonnageState: (
    targetTable: HTMLTableElement | null | undefined,
    payload: {
      accordionData: EchantillonnageAccordionData;
      source?: 'widget' | 'menu' | 'autotrigger';
    }
  ) => Promise<boolean>;
}

interface MissionTemplatesBridgeDeps {
  getUser: () => ClientUser | null;
  getActiveConvId: () => string | null;
  getConversations: () => StoredConversation[];
  getMessages: () => StoredMessage[];
  replaceMessageContent: (messageId: string, newContent: string, metadataPatch?: Record<string, unknown>) => void;
  appendMessage?: (message: StoredMessage) => void;
  removeMessage?: (messageId: string) => void;
  patchMessageMetadata: (messageId: string, metadataPatch: Record<string, unknown>) => void;
}

function tryParseJson<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function buildSessionIdentity(user: ClientUser | null): { client: string; userSignature: string; userId: string } {
  if (!user) {
    return { client: 'E-audit Client', userSignature: 'OHA', userId: 'user_admin_oha' };
  }
  const fullName = `${user.prenom || ''} ${user.nom || ''}`.trim() || user.username || 'E-audit Client';
  const sigSource = (user.username || fullName).replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return {
    client: fullName,
    userSignature: (sigSource.slice(0, 3) || 'OHA').padEnd(3, 'A'),
    userId: user.id || 'user_admin_oha',
  };
}

function resolveCase52SectionInfo(targetTable: HTMLTableElement | null | undefined): {
  sectionEl: Element | null;
  sectionIndex: number | null;
} {
  const sectionEl = targetTable?.closest('[data-case52-section-id]') || null;
  if (!sectionEl) return { sectionEl: null, sectionIndex: null };
  const rawId = sectionEl.getAttribute('data-case52-section-id') || '';
  const match = rawId.match(/^step-(\d+)$/);
  return {
    sectionEl,
    sectionIndex: match ? Number.parseInt(match[1], 10) : null,
  };
}

function resolveTargetContext(
  targetTable: HTMLTableElement | null | undefined,
  deps: MissionTemplatesBridgeDeps
): {
  container: HTMLElement | null;
  message: StoredMessage | null;
  conversationId: string;
  node: WorkflowTreeNode;
  locked: boolean;
  case52SectionEl: Element | null;
  case52SectionIndex: number | null;
} {
  const messages = deps.getMessages();
  const conversations = deps.getConversations();
  const activeConvId = deps.getActiveConvId();

  const container = targetTable ? findMessageContainer(targetTable) : null;
  const domMessageId = getMessageIdFromContainer(container);

  let message = domMessageId ? messages.find((m) => m.id === domMessageId) || null : null;
  if (!message) {
    const assistantMessages = messages.filter((m) => m.role === 'assistant');
    message = assistantMessages[assistantMessages.length - 1] || messages[messages.length - 1] || null;
  }

  const conversationId = activeConvId || message?.conversationId || 'conv_tres_2026_mission';
  const activeConv = conversations.find((c) => c.id === conversationId) || null;
  const { sectionEl: case52SectionEl, sectionIndex: case52SectionIndex } = resolveCase52SectionInfo(targetTable);

  let rawLabel = (typeof message?.metadata?.caseName === 'string' && message.metadata.caseName.trim()) || activeConv?.name || 'Étape de mission';
  let stepKey = (typeof message?.metadata?.routeKey === 'string' && message.metadata.routeKey.trim()) || (typeof message?.metadata?.format === 'string' && message.metadata.format.trim()) || 'etape-mission';
  let phase: string | undefined;
  let reference: string | undefined;
  let norme: string | undefined;

  if (message?.content?.startsWith('__DOC_TEMPLATE__')) {
    const parsedDoc = tryParseJson<DocTemplatePayload>(message.content.slice('__DOC_TEMPLATE__'.length));
    if (parsedDoc?.nodeMeta) {
      rawLabel = parsedDoc.nodeMeta.label || rawLabel;
      phase = parsedDoc.nodeMeta.phase;
      reference = parsedDoc.nodeMeta.reference;
      norme = parsedDoc.nodeMeta.norme;
    }
  } else if (message?.content?.startsWith('__CASE52_ACCORDION__') && case52SectionIndex !== null) {
    const acc = tryParseJson<Case52AccordionPayload>(message.content.slice('__CASE52_ACCORDION__'.length));
    const sec = acc?.sections?.find((s) => s.index === case52SectionIndex);
    if (sec) {
      rawLabel = sec.etapeName || sec.title || rawLabel;
      phase = sec.phase;
      reference = sec.reference;
      norme = sec.norme;
      stepKey = `case52-step-${sec.index}`;
    }
  }

  const nodeId = case52SectionIndex !== null && message?.id ? `${message.id}-sec-${case52SectionIndex}` : message?.id || conversationId;
  const locked = Boolean(targetTable?.closest('[data-step-locked="true"]') || container?.getAttribute('data-step-locked') === 'true' || document.body.dataset.stepLocked === 'true' || message?.metadata?.locked === true);

  const node: WorkflowTreeNode = {
    id: nodeId,
    label: rawLabel,
    nodeType: 'document',
    isMissionStep: true,
    stepKey,
    phase,
    reference,
    norme,
    sqliteMessageId: message?.id || nodeId,
    sqliteConversationId: conversationId,
    locked,
  };

  return {
    container,
    message,
    conversationId,
    node,
    locked,
    case52SectionEl,
    case52SectionIndex,
  };
}

function extractMessageTablesAndDocument(
  ctx: ReturnType<typeof resolveTargetContext>,
  targetTable: HTMLTableElement | null | undefined
): {
  tables: ParsedBaseTable[];
  document: MissionStepDocumentData | null;
} {
  const msgContent = ctx.message?.content || '';

  if (msgContent.startsWith('__DOC_TEMPLATE__')) {
    const parsed = tryParseJson<DocTemplatePayload>(msgContent.slice('__DOC_TEMPLATE__'.length));
    if (parsed && Array.isArray(parsed.tables)) {
      return {
        tables: parsed.tables,
        document: parsed.document ?? null,
      };
    }
  }

  if (msgContent.startsWith('__CASE52_ACCORDION__')) {
    const acc = tryParseJson<Case52AccordionPayload>(msgContent.slice('__CASE52_ACCORDION__'.length));
    if (acc?.sections) {
      const targetSec = ctx.case52SectionIndex !== null ? acc.sections.find((s) => s.index === ctx.case52SectionIndex) : acc.sections[0];
      if (targetSec?.content?.startsWith('__DOC_TEMPLATE__')) {
        const parsed = tryParseJson<DocTemplatePayload>(targetSec.content.slice('__DOC_TEMPLATE__'.length));
        if (parsed && Array.isArray(parsed.tables)) {
          return {
            tables: parsed.tables,
            document: parsed.document ?? null,
          };
        }
      }
      if (ctx.case52SectionEl) {
        return {
          tables: extractParsedTablesFromMessageElement(ctx.case52SectionEl, targetTable),
          document: null,
        };
      }
    }
  }

  return {
    tables: extractParsedTablesFromMessageElement(ctx.container, targetTable),
    document: null,
  };
}

function extractTablesFromHtmlOrMarkdown(rawContent: string, prefixId: string): ParsedBaseTable[] {
  const htmlTables: ParsedBaseTable[] = [];
  let remainingText = rawContent;

  if (/<table[\s>]/i.test(rawContent) && typeof DOMParser !== 'undefined') {
    const parser = new DOMParser();
    const parsedHtml = parser.parseFromString(rawContent, 'text/html');
    const domTables = Array.from(parsedHtml.querySelectorAll('table')).filter((tbl): tbl is HTMLTableElement => tbl instanceof HTMLTableElement && !tbl.parentElement?.closest('table'));
    domTables.forEach((tbl, idx) => {
      htmlTables.push(extractParsedTableFromDomElement(tbl, idx));
    });
    remainingText = rawContent.replace(/<table[\s\S]*?<\/table>/gi, '\n\n');
  }

  const mdTables = markdownToParsedTables(remainingText, `${prefixId}-md`);
  return normalizeWorkflowBaseTables([...htmlTables, ...mdTables]);
}

function buildMarkdownReportDocument(node: WorkflowTreeNode, rawContent: string, tables: ParsedBaseTable[], clientName: string): { doc: MissionStepDocumentData; proseCount: number } {
  const withoutHtmlTables = rawContent.replace(/<table[\s\S]*?<\/table>/gi, '\n__TABLE_PLACEHOLDER__\n');
  const lines = withoutHtmlTables.split(/\r?\n/);
  const blocks: MissionStepDocBlock[] = [];
  let seq = 0;
  let proseCount = 0;
  let tableCursor = 0;
  let inPipeTable = false;

  const pushNextTableBlock = () => {
    if (tableCursor < tables.length) {
      const tbl = tables[tableCursor];
      blocks.push({
        id: `blk-tbl-${++seq}`,
        type: 'table',
        tableId: tbl.id,
        tableIndex: tableCursor,
      });
      tableCursor += 1;
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      if (inPipeTable) {
        inPipeTable = false;
        pushNextTableBlock();
      }
      continue;
    }

    if (trimmed === '__TABLE_PLACEHOLDER__') {
      if (inPipeTable) {
        inPipeTable = false;
        pushNextTableBlock();
      }
      pushNextTableBlock();
      continue;
    }

    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      inPipeTable = true;
      continue;
    }

    if (inPipeTable) {
      inPipeTable = false;
      pushNextTableBlock();
    }

    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = Math.min(3, Math.max(1, headingMatch[1].length)) as 1 | 2 | 3;
      const cleanHeading = headingMatch[2].replace(/\*\*/g, '').trim();
      if (cleanHeading) {
        blocks.push({ id: `blk-h-${++seq}`, type: 'heading', level, text: cleanHeading });
      }
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ id: `blk-pb-${++seq}`, type: 'page-break' });
      continue;
    }

    const bulletMatch = trimmed.match(/^(?:[-*•]|\u2022)\s+(.+)$/);
    if (bulletMatch) {
      const cleanText = bulletMatch[1]
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, '')
        .trim();
      if (cleanText) {
        blocks.push({ id: `blk-li-${++seq}`, type: 'paragraph', text: cleanText, listType: 'bullet' });
        proseCount += 1;
      }
      continue;
    }

    const plainLine = trimmed
      .replace(/<[^>]+>/g, ' ')
      .replace(/\*\*/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (plainLine) {
      blocks.push({ id: `blk-p-${++seq}`, type: 'paragraph', text: plainLine });
      proseCount += 1;
    }
  }

  if (inPipeTable) {
    pushNextTableBlock();
  }
  while (tableCursor < tables.length) {
    pushNextTableBlock();
  }

  const doc: MissionStepDocumentData = {
    headerText: `Logiciel E-audit Pro – ${node.label}`,
    footerText: `Automatisez vos activités d'audit, risques et contrôles · ${clientName}`,
    blocks,
    updatedAt: Date.now(),
  };

  return { doc, proseCount };
}

function extractPapierTravailTables(data: PapierTravailData): ParsedBaseTable[] {
  const out: ParsedBaseTable[] = [];
  const pushKv = (id: string, title: string, entries?: Record<string, unknown>) => {
    if (!entries || Object.keys(entries).length === 0) return;
    out.push({
      id,
      title,
      headers: ['Rubrique', 'Description'],
      rows: Object.entries(entries).map(([k, v]) => [k, String(v ?? '—')]),
    });
  };
  const pushArray = (id: string, title: string, items?: Array<Record<string, unknown>>) => {
    if (!Array.isArray(items) || items.length === 0) return;
    const headers = Object.keys(items[0] || {});
    if (headers.length === 0) return;
    out.push({
      id,
      title,
      headers,
      rows: items.map((row) => headers.map((h) => String(row?.[h] ?? '—'))),
    });
  };

  pushKv('pt-sig', 'Signature', data.signature);
  pushKv('pt-info', 'Informations Mission', data.missionInfo);

  if (data.objectives && String(data.objectives).trim()) {
    out.push({
      id: 'pt-obj',
      title: 'Objectifs',
      headers: ['OBJECTIFS'],
      rows: [[String(data.objectives).trim()]],
    });
  }

  pushArray('pt-tasks', 'Tâches', data.tasks);

  if (data.testSection?.headers && data.testSection.headers.length > 0) {
    const tHeaders = data.testSection.headers;
    const tRows = (data.testSection.rows || []).map((row) => tHeaders.map((h) => String(row?.[h] ?? '—')));
    out.push({
      id: 'pt-test',
      title: 'Tableau de test',
      headers: tHeaders,
      rows: tRows.length > 0 ? tRows : [tHeaders.map(() => '—')],
    });
  }

  pushArray('pt-xref', 'Références croisées', data.crossRefs);
  pushArray('pt-leg', 'Légendes', data.legends);

  if (Array.isArray(data.managerReview) && data.managerReview.length > 0) {
    out.push({
      id: 'pt-rev',
      title: 'Revue Manager',
      headers: ['no', 'Point de revue', 'Statut', 'Preparer', 'Superviseur'],
      rows: data.managerReview.map((pt) => [String(pt.num ?? ''), String(pt.titre ?? ''), String(pt.statut ?? ''), String(pt.prep ?? ''), String(pt.rev ?? '')]),
    });
  }

  return normalizeWorkflowBaseTables(out);
}

function extractHeatmapTables(raw: unknown): ParsedBaseTable[] {
  const arr = Array.isArray(raw) ? raw : [raw];
  const first = arr[0] as Record<string, unknown> | undefined;
  const dataObj = (first?.data && typeof first.data === 'object' ? first.data : first) as Record<string, unknown> | undefined;
  if (!dataObj) return [];

  const cartoKey = Object.keys(dataObj).find((k) => k.toLowerCase().includes('etape') && k.toLowerCase().includes('cartographie')) || Object.keys(dataObj)[0];
  const rawTables = Array.isArray(dataObj[cartoKey]) ? (dataObj[cartoKey] as Record<string, unknown>[]) : [];
  const out: ParsedBaseTable[] = [];

  for (const entry of rawTables) {
    if (!entry || typeof entry !== 'object') continue;
    const firstKey = Object.keys(entry)[0];
    if (!firstKey) continue;
    const val = entry[firstKey];
    if (Array.isArray(val) && val.length > 0 && typeof val[0] === 'object' && val[0] !== null) {
      const rowsObj = val as Record<string, unknown>[];
      const headers = Object.keys(rowsObj[0]);
      if (headers.length > 0) {
        out.push({
          id: `hm-${out.length}`,
          title: firstKey,
          headers,
          rows: rowsObj.map((r) => headers.map((h) => String(r[h] ?? '—'))),
        });
      }
    } else if (val && typeof val === 'object' && !Array.isArray(val)) {
      const kv = val as Record<string, unknown>;
      const entries = Object.entries(kv);
      if (entries.length > 0) {
        out.push({
          id: `hm-${out.length}`,
          title: firstKey,
          headers: ['Rubrique', 'Description'],
          rows: entries.map(([k, v]) => [k, String(v ?? '—')]),
        });
      }
    }
  }

  return normalizeWorkflowBaseTables(out);
}

function buildCiaAccordionDocument(sections: CiaSection[], node: WorkflowTreeNode, clientName: string): { doc: MissionStepDocumentData; tables: ParsedBaseTable[] } {
  const blocks: MissionStepDocBlock[] = [];
  const summaryRows: string[][] = [];
  let seq = 0;

  sections.forEach((sec, sIdx) => {
    const sousSection = sec['Sous-section'] || `Section ${sIdx + 1}`;
    blocks.push({ id: `cia-h1-${++seq}`, type: 'heading', level: 1, text: sousSection });
    const subItems = Array.isArray(sec['Sub-items']) ? sec['Sub-items'] : [];
    subItems.forEach((subItem, subIdx) => {
      const subItemKey = Object.keys(subItem).find((k) => k.toLowerCase().startsWith('sub-item'));
      const panelTitle = subItemKey ? String(subItem[subItemKey]) : `Thème ${subIdx + 1}`;
      blocks.push({ id: `cia-h2-${++seq}`, type: 'heading', level: 2, text: panelTitle });

      const items = (Array.isArray(subItem.Items) ? subItem.Items : []) as Array<Record<string, string>>;
      items.forEach((item, iIdx) => {
        const itemKey = Object.keys(item).find((k) => k !== 'Rubrique' && k !== 'Contenu');
        const itemLabel = itemKey ? String(item[itemKey] || itemKey) : `Item ${iIdx + 1}`;
        const rubrique = String(item.Rubrique || '');
        const contenu = String(item.Contenu || '');
        blocks.push({
          id: `cia-h3-${++seq}`,
          type: 'heading',
          level: 3,
          text: rubrique ? `${itemLabel} (${rubrique})` : itemLabel,
        });
        if (contenu.trim()) {
          blocks.push({ id: `cia-p-${++seq}`, type: 'paragraph', text: contenu.trim() });
        }
        summaryRows.push([sousSection, panelTitle, rubrique || itemLabel, contenu || '—']);
      });
    });
  });

  const tables: ParsedBaseTable[] =
    summaryRows.length > 0
      ? [
          {
            id: 'cia-summary',
            title: node.label,
            headers: ['Sous-section', 'Thème', 'Rubrique', 'Contenu'],
            rows: summaryRows,
          },
        ]
      : [];

  return {
    doc: {
      headerText: `Logiciel E-audit Pro – ${node.label}`,
      footerText: `Automatisez vos activités d'audit, risques et contrôles · ${clientName}`,
      blocks,
      updatedAt: Date.now(),
    },
    tables,
  };
}

function buildCiaQcmDocument(raw: unknown[], node: WorkflowTreeNode, clientName: string): { doc: MissionStepDocumentData; tables: ParsedBaseTable[] } {
  const blocks: MissionStepDocBlock[] = [];
  const rows: string[][] = [];
  let seq = 0;

  const mainObj = (Array.isArray(raw) ? raw[0] : raw) as Record<string, unknown> | undefined;
  const etape = mainObj?.['Etape mission - CIA'];
  const groups = new Map<string, Array<{ Option?: string; 'REPONSE CIA'?: string; Remarques?: string }>>();

  if (Array.isArray(etape)) {
    etape.forEach((tableObj) => {
      if (!tableObj || typeof tableObj !== 'object') return;
      Object.values(tableObj as Record<string, unknown>).forEach((list) => {
        if (!Array.isArray(list)) return;
        list.forEach((item) => {
          const r = item as { Question?: string; Option?: string; 'REPONSE CIA'?: string; Remarques?: string };
          if (r?.Question && r?.Option) {
            const qText = String(r.Question).trim();
            if (!groups.has(qText)) groups.set(qText, []);
            groups.get(qText)!.push(r);
          }
        });
      });
    });
  }

  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
  let qNum = 0;
  groups.forEach((opts, questionText) => {
    qNum += 1;
    blocks.push({ id: `qcm-h-${++seq}`, type: 'heading', level: 2, text: `Question ${qNum} : ${questionText}` });
    opts.forEach((opt, oIdx) => {
      blocks.push({ id: `qcm-opt-${++seq}`, type: 'paragraph', text: `${letters[oIdx] || String(oIdx + 1)}. ${opt.Option || ''}`, listType: 'bullet' });
    });
    const refOpt = opts.find((o) => o.Remarques && o.Remarques.trim() !== '') || opts[0];
    const correct = refOpt?.['REPONSE CIA'] || '';
    const remarques = refOpt?.Remarques || '';
    if (correct) {
      blocks.push({ id: `qcm-ans-${++seq}`, type: 'paragraph', text: `Réponse CIA : ${correct}` });
    }
    if (remarques) {
      blocks.push({ id: `qcm-rem-${++seq}`, type: 'paragraph', text: `Remarques : ${remarques}` });
    }
    rows.push([String(qNum), questionText, correct || '—', remarques || '—']);
  });

  const tables: ParsedBaseTable[] =
    rows.length > 0
      ? [
          {
            id: 'qcm-summary',
            title: 'Synthèse QCM CIA',
            headers: ['N°', 'Question', 'Réponse CIA', 'Remarques'],
            rows,
          },
        ]
      : [];

  return {
    doc: {
      headerText: `Logiciel E-audit Pro – ${node.label}`,
      footerText: `Automatisez vos activités d'audit, risques et contrôles · ${clientName}`,
      blocks,
      updatedAt: Date.now(),
    },
    tables,
  };
}

async function exportCase52SectionInDedicatedFormat(sec: Case52Section, messageId: string, conversationId: string, locked: boolean, session: { client: string; userSignature: string }): Promise<string | null> {
  const rawContent = sec.content || '';
  if (!rawContent.trim() || sec.format === 'case52_item_error') {
    return null;
  }

  const cleanStepName = (sec.etapeName || sec.title || `Étape ${sec.index}`).replace(/^\d+\.\s*/, '').trim();
  const numberedLabel = `${String(sec.index).padStart(2, '0')} - ${cleanStepName}`;

  const stepNode: WorkflowTreeNode = {
    id: `${messageId}-sec-${sec.index}`,
    label: numberedLabel,
    nodeType: 'document',
    isMissionStep: true,
    stepKey: `case52-step-${sec.index}`,
    phase: sec.phase,
    reference: sec.reference,
    norme: sec.norme,
    sqliteMessageId: messageId,
    sqliteConversationId: conversationId,
    locked,
  };

  if (rawContent.startsWith('__DOC_TEMPLATE__')) {
    const parsed = tryParseJson<DocTemplatePayload>(rawContent.slice('__DOC_TEMPLATE__'.length));
    if (!parsed) return null;
    const stepTables = normalizeWorkflowBaseTables(Array.isArray(parsed.tables) ? parsed.tables : []);
    const distinctSheetNames = new Set(stepTables.map((t) => t.sheetName?.trim()).filter(Boolean));
    const hasNamedSheets = distinctSheetNames.size > 0;
    const hasDesignTables = stepTables.some((t) => hasActiveDesignModeling(t));
    const isMultiSheetExcel = !hasDesignTables && (distinctSheetNames.size > 1 || (hasNamedSheets && (parsed.initialViewMode === 'tables' || /excel.*onglet|multi-?onglet/i.test(sec.norme || parsed.nodeMeta?.norme || ''))));
    const hasReportBlocks = Boolean(parsed.document && Array.isArray(parsed.document.blocks) && parsed.document.blocks.length > 0);

    if (isMultiSheetExcel) {
      if (stepTables.length === 0) return null;
      const res = await exportMissionStepToExcel({
        node: stepNode,
        tables: stepTables,
        session,
        designMode: 'auto',
      });
      return res.filename;
    }

    if (hasDesignTables && stepTables.length > 0) {
      const res = exportMissionStepToDoc({
        node: stepNode,
        tables: stepTables,
        session,
        designMode: 'with-design',
      });
      return res.filename;
    }

    if (hasReportBlocks && parsed.initialViewMode !== 'tables') {
      const res = exportMissionStepReportToDoc({
        node: stepNode,
        tables: stepTables,
        document: parsed.document ?? null,
        session,
        designMode: 'auto',
      });
      return res.filename;
    }

    if (stepTables.length > 0) {
      const res = exportMissionStepToDoc({
        node: stepNode,
        tables: stepTables,
        session,
        designMode: 'auto',
      });
      return res.filename;
    }

    if (hasReportBlocks) {
      const res = exportMissionStepReportToDoc({
        node: stepNode,
        tables: stepTables,
        document: parsed.document ?? null,
        session,
        designMode: 'auto',
      });
      return res.filename;
    }
    return null;
  }

  if (rawContent.startsWith('__PAPIER_TRAVAIL__')) {
    const pt = tryParseJson<PapierTravailData>(rawContent.slice('__PAPIER_TRAVAIL__'.length));
    if (!pt) return null;
    const stepTables = extractPapierTravailTables(pt);
    if (stepTables.length === 0) return null;
    const res = exportMissionStepToDoc({
      node: stepNode,
      tables: stepTables,
      session,
      designMode: 'auto',
    });
    return res.filename;
  }

  if (rawContent.startsWith('__HEATMAP_RISQUE_ACCORDION__')) {
    const hm = tryParseJson<unknown>(rawContent.slice('__HEATMAP_RISQUE_ACCORDION__'.length));
    if (!hm) return null;
    const stepTables = extractHeatmapTables(hm);
    if (stepTables.length === 0) return null;
    const res = exportMissionStepToDoc({
      node: stepNode,
      tables: stepTables,
      session,
      designMode: 'auto',
    });
    return res.filename;
  }

  if (rawContent.startsWith('__CIA_ACCORDION__') || rawContent.startsWith('__CIA_METHODO_ACCORDION__') || rawContent.startsWith('__METHODO_REVISION_ACCORDION__') || rawContent.startsWith('__GUIDE_COMMANDES_ACCORDION__')) {
    const prefix = rawContent.startsWith('__CIA_ACCORDION__') ? '__CIA_ACCORDION__' : rawContent.startsWith('__CIA_METHODO_ACCORDION__') ? '__CIA_METHODO_ACCORDION__' : rawContent.startsWith('__METHODO_REVISION_ACCORDION__') ? '__METHODO_REVISION_ACCORDION__' : '__GUIDE_COMMANDES_ACCORDION__';
    const rawJson = tryParseJson<Array<{ data?: CiaSection[] } | CiaSection>>(rawContent.slice(prefix.length));
    if (!rawJson) return null;
    const first = rawJson[0] as { data?: CiaSection[] } | undefined;
    const sections = prefix === '__GUIDE_COMMANDES_ACCORDION__' && first && Array.isArray(first.data) ? first.data : (rawJson as CiaSection[]);
    if (!Array.isArray(sections) || sections.length === 0) return null;
    const { doc, tables } = buildCiaAccordionDocument(sections, stepNode, session.client);
    const res = exportMissionStepReportToDoc({
      node: stepNode,
      tables,
      document: doc,
      session,
      designMode: 'auto',
    });
    return res.filename;
  }

  if (rawContent.startsWith('__CIA_QCM_ACCORDION__')) {
    const qcmJson = tryParseJson<unknown[]>(rawContent.slice('__CIA_QCM_ACCORDION__'.length));
    if (!qcmJson || qcmJson.length === 0) return null;
    const { doc, tables } = buildCiaQcmDocument(qcmJson, stepNode, session.client);
    if (doc.blocks.length === 0 && tables.length === 0) return null;
    const res = exportMissionStepReportToDoc({
      node: stepNode,
      tables,
      document: doc,
      session,
      designMode: 'auto',
    });
    return res.filename;
  }

  const parsedTables = extractTablesFromHtmlOrMarkdown(rawContent, `case52-s${sec.index}`);
  const { doc, proseCount } = buildMarkdownReportDocument(stepNode, rawContent, parsedTables, session.client);
  const hasDesignTables = parsedTables.some((t) => hasActiveDesignModeling(t));

  if (hasDesignTables && parsedTables.length > 0) {
    const res = exportMissionStepToDoc({
      node: stepNode,
      tables: parsedTables,
      session,
      designMode: 'with-design',
    });
    return res.filename;
  }

  if (proseCount > 2 && doc.blocks.length > 0) {
    const res = exportMissionStepReportToDoc({
      node: stepNode,
      tables: parsedTables,
      document: doc,
      session,
      designMode: 'auto',
    });
    return res.filename;
  }

  if (parsedTables.length > 0) {
    const res = exportMissionStepToDoc({
      node: stepNode,
      tables: parsedTables,
      session,
      designMode: 'auto',
    });
    return res.filename;
  }

  if (doc.blocks.length > 0) {
    const res = exportMissionStepReportToDoc({
      node: stepNode,
      tables: parsedTables,
      document: doc,
      session,
      designMode: 'auto',
    });
    return res.filename;
  }

  return null;
}

export function registerMissionTemplatesBridge(deps: MissionTemplatesBridgeDeps): () => void {
  const api: EAuditMissionTemplatesAPI = {
    isStepLocked: (targetTable) => {
      return resolveTargetContext(targetTable, deps).locked;
    },

    exportFromTable: async (targetTable, format, designMode) => {
      const ctx = resolveTargetContext(targetTable, deps);
      const { node } = ctx;
      const session = buildSessionIdentity(deps.getUser());
      const { tables, document: embeddedDoc } = extractMessageTablesAndDocument(ctx, targetTable);

      if (tables.length === 0) {
        throw new Error('Aucun tableau détecté dans cette étape à exporter.');
      }

      if (format === 'word-tables') {
        const res = exportMissionStepToDoc({
          node,
          tables,
          session: { client: session.client, userSignature: session.userSignature },
          designMode,
        });
        return { filename: res.filename, tableCount: res.tableCount };
      }

      if (format === 'word-report') {
        const sqliteDb = loadEAuditSqliteDb({ client: session.client });
        const savedDoc = embeddedDoc ?? getStepDocumentFromSqlite(sqliteDb, node);
        const res = exportMissionStepReportToDoc({
          node,
          tables,
          document: savedDoc,
          session: { client: session.client, userSignature: session.userSignature },
          designMode,
        });
        return { filename: res.filename, tableCount: res.tableCount, blockCount: res.blockCount };
      }

      const hasNamedSheets = tables.some((t) => Boolean(t.sheetName?.trim()));
      const explicitMultiSheets = format === 'excel-multi' && !hasNamedSheets && tables.length > 1 ? tables.map((t, idx) => ({ sheetName: t.title || `Onglet ${idx + 1}`, tables: [t] })) : undefined;

      const res = await exportMissionStepToExcel({
        node,
        tables,
        ...(explicitMultiSheets ? { sheets: explicitMultiSheets } : {}),
        session: { client: session.client, userSignature: session.userSignature },
        designMode,
      });
      return { filename: res.filename, tableCount: res.tableCount, sheetCount: res.sheetCount };
    },

    exportMissionStepsIntegrale: async (targetTable, onProgress) => {
      const ctx = resolveTargetContext(targetTable, deps);
      const messages = deps.getMessages();
      let case52Message = ctx.message?.content?.startsWith('__CASE52_ACCORDION__') ? ctx.message : null;
      if (!case52Message) {
        case52Message = [...messages].reverse().find((m) => typeof m.content === 'string' && m.content.startsWith('__CASE52_ACCORDION__')) || null;
      }
      if (!case52Message) {
        throw new Error('Aucune étape de mission dans un menu accordéon détectée dans cette conversation.');
      }

      const acc = tryParseJson<Case52AccordionPayload>(case52Message.content.slice('__CASE52_ACCORDION__'.length));
      const sections = Array.isArray(acc?.sections) ? acc.sections : [];
      if (sections.length === 0) {
        throw new Error('Le menu accordéon ne contient aucune étape de mission à exporter.');
      }

      const session = buildSessionIdentity(deps.getUser());
      const convId = ctx.conversationId || case52Message.conversationId || 'conv_tres_2026_mission';
      const locked = Boolean(ctx.locked || case52Message.metadata?.locked === true);
      const filenames: string[] = [];
      let skippedCount = 0;

      for (let i = 0; i < sections.length; i++) {
        const sec = sections[i];
        onProgress?.(i + 1, sections.length, sec.title || sec.etapeName || `Étape ${sec.index}`);
        const exportedFilename = await exportCase52SectionInDedicatedFormat(sec, case52Message.id, convId, locked, {
          client: session.client,
          userSignature: session.userSignature,
        });
        if (exportedFilename) {
          filenames.push(exportedFilename);
          if (i < sections.length - 1) {
            await new Promise((resolve) => setTimeout(resolve, 220));
          }
        } else {
          skippedCount += 1;
        }
      }

      if (filenames.length === 0) {
        throw new Error("Aucune étape exploitable n'a pu être exportée depuis le menu accordéon.");
      }

      return {
        exportedCount: filenames.length,
        filenames,
        skippedCount,
      };
    },

    importToTable: async (targetTable, file, format, designMode) => {
      const ctx = resolveTargetContext(targetTable, deps);
      if (ctx.locked) {
        throw new Error('Cette étape est verrouillée : importation désactivée.');
      }

      const session = buildSessionIdentity(deps.getUser());
      const result = format === 'word-tables' ? await importMissionStepFromDocFile(file, ctx.node, session.client, session.userId, { designMode }) : format === 'word-report' ? await importMissionStepFromDocReportFile(file, ctx.node, session.client, session.userId, { designMode }) : await importMissionStepFromExcelFile(file, ctx.node, session.client, session.userId, { designMode });

      const buildDocTemplateContent = (initialViewMode: 'tables' | 'document'): string => {
        const payload: DocTemplatePayload = {
          nodeMeta: {
            id: ctx.node.id,
            label: ctx.node.label || file.name.replace(/\.[^.]+$/, ''),
            phase: ctx.node.phase,
            reference: ctx.node.reference,
            norme: ctx.node.norme,
          },
          tables: result.tables,
          document: result.document ?? undefined,
          initialViewMode,
        };
        return `__DOC_TEMPLATE__${JSON.stringify(payload)}`;
      };

      const isMultiSheetExcel = format === 'excel-multi' || (format === 'excel' && ((result.sheets && result.sheets.length > 1) || result.tables.some((t) => Boolean(t.sheetName?.trim()))));

      const nextSectionOrMessageContent = format === 'word-report' && result.document ? buildDocTemplateContent('document') : isMultiSheetExcel ? buildDocTemplateContent('tables') : renderParsedTablesToMessageContent(result.tables, { includeTitles: true });

      const distinctSheets = new Set(result.tables.map((t) => t.sheetName?.trim()).filter(Boolean));
      const sheetCount = result.sheets?.length || (distinctSheets.size > 0 ? distinctSheets.size : undefined);

      if (ctx.message && ctx.conversationId) {
        let finalMessageContent = nextSectionOrMessageContent;
        if (ctx.message.content.startsWith('__CASE52_ACCORDION__') && ctx.case52SectionIndex !== null) {
          const acc = tryParseJson<Case52AccordionPayload>(ctx.message.content.slice('__CASE52_ACCORDION__'.length));
          if (acc?.sections) {
            const nextSections = acc.sections.map((sec) => (sec.index === ctx.case52SectionIndex ? { ...sec, content: nextSectionOrMessageContent } : sec));
            finalMessageContent = `__CASE52_ACCORDION__${JSON.stringify({ ...acc, sections: nextSections })}`;
          }
        }

        const metadataPatch: Record<string, unknown> = {
          importedFileName: file.name,
          importedFormat: format,
          importedDesignMode: designMode,
          importedAt: Date.now(),
        };
        deps.replaceMessageContent(ctx.message.id, finalMessageContent, metadataPatch);
        await chatApi.patchMessage(ctx.conversationId, ctx.message.id, {
          content: finalMessageContent,
          metadataPatch,
        });

        window.setTimeout(() => {
          window.dispatchEvent(new Event('claraverse:sync:ready'));
          document.dispatchEvent(new CustomEvent('claraverse:request:rescan'));
        }, 120);
      }

      return {
        fileName: file.name,
        tableCount: result.tables.length,
        sheetCount,
        blockCount: result.document?.blocks.length,
        messageId: ctx.message?.id,
      };
    },

    importMissionStepsIntegrale: async (targetTable, files, onProgress) => {
      const ctx = resolveTargetContext(targetTable, deps);
      if (ctx.locked) {
        throw new Error('Cette étape est verrouillée : importation désactivée.');
      }
      const rawFiles = Array.from(files || []).filter((f): f is File => Boolean(f && f.name));
      if (rawFiles.length === 0) {
        throw new Error('Aucun fichier sélectionné pour l’import intégral.');
      }

      const sortedFiles = [...rawFiles].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
      const session = buildSessionIdentity(deps.getUser());
      const messages = deps.getMessages();

      let existingCase52Message = ctx.message?.content?.startsWith('__CASE52_ACCORDION__') ? ctx.message : null;
      if (!existingCase52Message) {
        existingCase52Message = [...messages].reverse().find((m) => typeof m.content === 'string' && m.content.startsWith('__CASE52_ACCORDION__')) || null;
      }

      const existingAcc = existingCase52Message ? tryParseJson<Case52AccordionPayload>(existingCase52Message.content.slice('__CASE52_ACCORDION__'.length)) : null;
      const existingSections: Case52Section[] = Array.isArray(existingAcc?.sections) ? existingAcc.sections : [];

      const convId = ctx.conversationId || existingCase52Message?.conversationId || 'conv_tres_2026_mission';
      const targetMsgId = existingCase52Message?.id || `msg_acc_${Date.now()}`;
      let nextSeqIndex = existingSections.reduce((max, s) => Math.max(max, Number(s.index) || 0), existingSections.length) + 1;

      const deriveStepName = (fileName: string, seqIdx: number): string => {
        const withoutExt = fileName.replace(/\.[^.]+$/, '');
        const withoutDate = withoutExt.replace(/_?\d{4}-\d{2}-\d{2}$/, '');
        const withoutLeadingNum = withoutDate.replace(/^\d{1,3}(?:\s*[._-]\s*|\s+)/, '');
        const cleaned = (withoutLeadingNum || withoutExt).replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
        return cleaned || `Étape ${seqIdx}`;
      };

      const newSections: Case52Section[] = [];
      const errors: string[] = [];

      for (let i = 0; i < sortedFiles.length; i++) {
        const file = sortedFiles[i];
        onProgress?.(i + 1, sortedFiles.length, file.name);
        const seqNum = nextSeqIndex;
        const etapeName = deriveStepName(file.name, seqNum);
        const reference = `IMP-${String(seqNum).padStart(3, '0')}`;
        const stepNode: WorkflowTreeNode = {
          id: `${targetMsgId}-sec-${seqNum}`,
          label: etapeName,
          nodeType: 'document',
          isMissionStep: true,
          stepKey: `import-integrale-${seqNum}`,
          phase: 'Import intégral',
          reference,
          sqliteMessageId: targetMsgId,
          sqliteConversationId: convId,
          locked: false,
        };

        try {
          const lowerName = file.name.toLowerCase();
          const isSpreadsheet = /\.(xlsx|xls|xlsm|ods|csv)$/i.test(lowerName);
          let sectionContent = '';
          let sectionFormat = 'case52_subitem';
          let formatBadge = 'Import';

          if (isSpreadsheet) {
            const excelRes = await importMissionStepFromExcelFile(file, stepNode, session.client, session.userId, { designMode: 'auto' });
            const sheetNames = new Set(excelRes.tables.map((t) => t.sheetName?.trim()).filter(Boolean));
            const sheetCount = excelRes.sheets?.length || sheetNames.size;
            const isMultiSheet = sheetCount > 1;

            if (isMultiSheet) {
              const docPayload: DocTemplatePayload = {
                nodeMeta: {
                  id: stepNode.id,
                  label: etapeName,
                  phase: 'Import intégral',
                  reference,
                  norme: `Excel · ${sheetCount} onglets`,
                },
                tables: excelRes.tables,
                initialViewMode: 'tables',
              };
              sectionContent = `__DOC_TEMPLATE__${JSON.stringify(docPayload)}`;
              sectionFormat = 'case52_modele_document';
              formatBadge = `Excel · ${sheetCount} onglets`;
            } else {
              sectionContent = renderParsedTablesToMessageContent(excelRes.tables, { includeTitles: true });
              sectionFormat = 'case52_subitem';
              formatBadge = lowerName.endsWith('.csv') ? 'CSV' : 'Excel (.xlsx)';
            }
          } else {
            let docReportRes: Awaited<ReturnType<typeof importMissionStepFromDocReportFile>> | null = null;
            try {
              docReportRes = await importMissionStepFromDocReportFile(file, stepNode, session.client, session.userId, { designMode: 'auto' });
            } catch {
              docReportRes = null;
            }

            const hasNarrativeBlocks = Boolean(docReportRes?.document?.blocks?.some((b) => b.type === 'heading' || b.type === 'paragraph'));

            if (docReportRes?.document && (hasNarrativeBlocks || docReportRes.tables.length === 0)) {
              const docPayload: DocTemplatePayload = {
                nodeMeta: {
                  id: stepNode.id,
                  label: etapeName,
                  phase: 'Import intégral',
                  reference,
                  norme: 'Word · Rapport',
                },
                tables: docReportRes.tables,
                document: docReportRes.document,
                initialViewMode: 'document',
              };
              sectionContent = `__DOC_TEMPLATE__${JSON.stringify(docPayload)}`;
              sectionFormat = 'case52_modele_document';
              formatBadge = 'Word · Rapport';
            } else if (docReportRes && docReportRes.tables.length > 0) {
              sectionContent = renderParsedTablesToMessageContent(docReportRes.tables, { includeTitles: true });
              sectionFormat = 'case52_subitem';
              formatBadge = 'Word · Tables';
            } else {
              const docTablesRes = await importMissionStepFromDocFile(file, stepNode, session.client, session.userId, { designMode: 'auto' });
              sectionContent = renderParsedTablesToMessageContent(docTablesRes.tables, { includeTitles: true });
              sectionFormat = 'case52_subitem';
              formatBadge = 'Word · Tables';
            }
          }

          newSections.push({
            index: seqNum,
            title: `${seqNum}. ${etapeName}`,
            etapeName,
            processus: file.name,
            reference,
            norme: formatBadge,
            phase: 'Import intégral',
            source: 'import_integrale',
            content: sectionContent,
            format: sectionFormat,
          });
          nextSeqIndex += 1;
        } catch (fileErr) {
          const msg = fileErr instanceof Error ? fileErr.message : String(fileErr);
          errors.push(`${file.name} : ${msg}`);
        }
      }

      if (newSections.length === 0) {
        throw new Error(errors[0] || "Aucune étape exploitable n'a pu être importée.");
      }

      const allSections = [...existingSections, ...newSections];
      const existingCustomTitle = existingAcc?.title && !/^Dossier d['’]audit intégral\s*\(\d+\s*étapes?\)$/i.test(existingAcc.title.trim()) ? existingAcc.title : undefined;
      const nextAccordionPayload: Case52AccordionPayload = {
        ...(existingAcc || {}),
        title: existingCustomTitle || `Dossier d’audit intégral (${allSections.length} étape${allSections.length > 1 ? 's' : ''})`,
        sections: allSections,
      };
      const finalAccordionContent = `__CASE52_ACCORDION__${JSON.stringify(nextAccordionPayload)}`;
      const metadataPatch: Record<string, unknown> = {
        format: 'case52_accordion',
        totalSections: allSections.length,
        importedIntegraleCount: newSections.length,
        importedAt: Date.now(),
      };

      let finalMessageId: string | undefined;
      let createdNewAccordion = false;

      if (existingCase52Message) {
        deps.replaceMessageContent(existingCase52Message.id, finalAccordionContent, metadataPatch);
        await chatApi.patchMessage(convId, existingCase52Message.id, {
          content: finalAccordionContent,
          metadataPatch,
        });
        finalMessageId = existingCase52Message.id;
      } else {
        const created = await chatApi.appendMessage(convId, {
          role: 'assistant',
          content: finalAccordionContent,
          metadata: metadataPatch,
        });
        deps.appendMessage?.(created.message);
        finalMessageId = created.message.id;
        createdNewAccordion = true;
      }

      window.setTimeout(() => {
        window.dispatchEvent(new Event('claraverse:sync:ready'));
        document.dispatchEvent(new CustomEvent('claraverse:request:rescan'));
      }, 140);

      return {
        importedCount: newSections.length,
        totalSections: allSections.length,
        messageId: finalMessageId,
        createdNewAccordion,
        stepTitles: newSections.map((s) => s.title),
        errors,
      };
    },

    deleteMissionStep: async (targetTable) => {
      const ctx = resolveTargetContext(targetTable, deps);
      if (ctx.locked) {
        throw new Error('Cette étape est verrouillée : suppression désactivée.');
      }
      if (!ctx.message) {
        throw new Error('Aucune étape de mission ciblée à supprimer.');
      }

      if (ctx.message.content.startsWith('__CASE52_ACCORDION__')) {
        const acc = tryParseJson<Case52AccordionPayload>(ctx.message.content.slice('__CASE52_ACCORDION__'.length));
        const sections = Array.isArray(acc?.sections) ? acc.sections : [];
        if (sections.length === 0) {
          throw new Error('Aucune étape de mission présente dans ce menu accordéon.');
        }

        const targetIndex = ctx.case52SectionIndex !== null ? ctx.case52SectionIndex : sections.length === 1 ? sections[0].index : null;
        if (targetIndex === null) {
          throw new Error('Sélectionnez une étape de mission précise dans l’accordéon à supprimer.');
        }

        const targetSec = sections.find((s) => s.index === targetIndex);
        if (!targetSec) {
          throw new Error('Étape de mission introuvable dans le menu accordéon.');
        }

        const remainingRaw = sections.filter((s) => s.index !== targetIndex);
        const renumbered: Case52Section[] = remainingRaw.map((sec, idx) => {
          const seqNum = idx + 1;
          const baseName = (sec.etapeName || sec.title || `Étape ${seqNum}`).replace(/^\d+\.\s*/, '').trim() || `Étape ${seqNum}`;
          return {
            ...sec,
            index: seqNum,
            title: `${seqNum}. ${baseName}`,
          };
        });

        const existingCustomTitle = acc?.title && !/^Dossier d['’]audit intégral\s*\(\d+\s*étapes?\)$/i.test(acc.title.trim()) ? acc.title : undefined;
        const nextPayload: Case52AccordionPayload = {
          ...(acc || {}),
          title: existingCustomTitle || `Dossier d’audit intégral (${renumbered.length} étape${renumbered.length > 1 ? 's' : ''})`,
          sections: renumbered,
        };
        const finalContent = `__CASE52_ACCORDION__${JSON.stringify(nextPayload)}`;
        const metadataPatch: Record<string, unknown> = {
          format: 'case52_accordion',
          totalSections: renumbered.length,
          updatedAt: Date.now(),
        };

        deps.replaceMessageContent(ctx.message.id, finalContent, metadataPatch);
        await chatApi.patchMessage(ctx.conversationId, ctx.message.id, {
          content: finalContent,
          metadataPatch,
        });

        return {
          deletedStepTitle: targetSec.title || targetSec.etapeName || `Étape ${targetSec.index}`,
          remainingSections: renumbered.length,
          deletedEntireMessage: false,
        };
      }

      await chatApi.deleteMessage(ctx.conversationId, ctx.message.id);
      deps.removeMessage?.(ctx.message.id);

      return {
        deletedStepTitle: ctx.node.label || 'Étape de mission',
        remainingSections: 0,
        deletedEntireMessage: true,
      };
    },

    deleteAllMissionStepsIntegrale: async (targetTable) => {
      const ctx = resolveTargetContext(targetTable, deps);
      if (ctx.locked) {
        throw new Error('Ce dossier est verrouillé : suppression désactivée.');
      }
      const messages = deps.getMessages();
      let case52Message = ctx.message?.content?.startsWith('__CASE52_ACCORDION__') ? ctx.message : null;
      if (!case52Message) {
        case52Message = [...messages].reverse().find((m) => typeof m.content === 'string' && m.content.startsWith('__CASE52_ACCORDION__')) || null;
      }
      if (!case52Message) {
        throw new Error('Aucun menu accordéon détecté dans cette conversation.');
      }
      if (case52Message.metadata?.locked === true) {
        throw new Error('Ce dossier est verrouillé : suppression désactivée.');
      }

      const acc = tryParseJson<Case52AccordionPayload>(case52Message.content.slice('__CASE52_ACCORDION__'.length));
      const existingSections = Array.isArray(acc?.sections) ? acc.sections : [];
      if (existingSections.length === 0) {
        throw new Error('Toutes les étapes sont déjà supprimées : seule la section couverture est présente.');
      }

      const existingCustomTitle = acc?.title && !/^Dossier d['’]audit intégral\s*\(\d+\s*étapes?\)$/i.test(acc.title.trim()) ? acc.title : undefined;
      const nextPayload: Case52AccordionPayload = {
        ...(acc || {}),
        title: existingCustomTitle || 'Dossier d’audit intégral (0 étape)',
        sections: [],
      };
      const finalContent = `__CASE52_ACCORDION__${JSON.stringify(nextPayload)}`;
      const metadataPatch: Record<string, unknown> = {
        format: 'case52_accordion',
        totalSections: 0,
        clearedAt: Date.now(),
      };
      const convId = ctx.conversationId || case52Message.conversationId || 'conv_tres_2026_mission';

      deps.replaceMessageContent(case52Message.id, finalContent, metadataPatch);
      await chatApi.patchMessage(convId, case52Message.id, {
        content: finalContent,
        metadataPatch,
      });

      return {
        deletedCount: existingSections.length,
        messageId: case52Message.id,
      };
    },

    exportAuditReport: (payload) => exportAuditReportDocx(payload),

    exportFrapIndividuelle: (payload) => exportFrapIndividuelleDocx(payload),

    exportWordTablesDocx: (payload) => buildWordTablesDocxBlob(payload),

    processLeadBalanceFile: (file) => computeLeadBalanceFromFile(file),

    processLeadBalanceBase64: async (fileBase64, filename) => computeLeadBalanceFromBase64(fileBase64, filename),

    exportLeadBalanceExcel: (results, sourceFilename) => exportLeadBalanceToExcel(results, sourceFilename),

    registerLeadBalanceContext: (containerEl, results, filename, sectionTables) => registerLeadBalanceContext(containerEl, results, filename, sectionTables),

    saveLeadBalanceState: async (targetTable, payload) => {
      const ctx = resolveTargetContext(targetTable, deps);
      if (!ctx.message || !ctx.conversationId) {
        return false;
      }
      const leadBalanceData: LeadBalanceSavedData = {
        fileName: payload.fileName || 'lead_balance',
        results: payload.results,
        openSections: { common_accounts: false, only_n: false, only_n_1: false },
        sectionTables: {},
        source: payload.source || 'menu',
        updatedAt: Date.now(),
      };
      deps.patchMessageMetadata(ctx.message.id, { leadBalanceData });
      await chatApi.patchMessage(ctx.conversationId, ctx.message.id, {
        metadataPatch: { leadBalanceData },
      });
      return true;
    },

    getLeadBalanceExportContext: (targetTable, options) => resolveLeadBalanceContext(targetTable, options),

    exportLeadBalanceIntegrale: async (targetTable) => {
      const ctx = resolveLeadBalanceContext(targetTable, { includeCommonSummary: false });
      if (ctx.sections.length === 0) {
        throw new Error("Aucune section de Lead Balance générée détectée dans ce message. Importez d'abord une balance Excel.");
      }
      return exportLeadBalanceIntegraleExcel(ctx.sections, ctx.filename, { sheetN: ctx.sheetN, sheetN1: ctx.sheetN1 });
    },

    exportLeadSheetIntegrale: async (targetTable, onProgress) => {
      const ctx = resolveLeadBalanceContext(targetTable, { includeCommonSummary: false });
      if (ctx.sections.length === 0) {
        throw new Error("Aucune section de Lead Balance générée détectée dans ce message. Importez d'abord une balance Excel.");
      }
      return exportLeadSheetIntegraleExcel(ctx.sections, { sheetN: ctx.sheetN, sheetN1: ctx.sheetN1 }, onProgress);
    },

    exportSingleLeadSheet: async (targetTable, sectionId) => {
      const ctx = resolveLeadBalanceContext(targetTable, { includeCommonSummary: true });
      if (ctx.sections.length === 0) {
        throw new Error("Aucune section de Lead Balance générée détectée dans ce message. Importez d'abord une balance Excel.");
      }
      const targetId = sectionId || ctx.activeSectionId;
      let section: LeadBalanceExportSection | undefined;
      if (targetId) {
        section = ctx.sections.find((s) => s.id === targetId);
      }
      if (!section && ctx.activeSectionName) {
        const lower = ctx.activeSectionName.toLowerCase();
        section = ctx.sections.find((s) => s.name.toLowerCase() === lower);
      }
      if (!section) {
        section = ctx.sections[0];
      }
      return exportSingleLeadSheetExcel(section, { sheetN: ctx.sheetN, sheetN1: ctx.sheetN1 });
    },

    parseSamplingFile: async (file) => {
      const parsed = await parseSamplingDataFile(file);
      return { headers: parsed.headers, rows: parsed.rows };
    },

    performSampling: (tableData, params) => performSamplingLocal(tableData, params),

    calculateSampleSize: (params) => calculateSampleSizeLocal(params),

    performAnalysis: (tableData, params) => performAnalysisLocal(tableData, params),

    exportEchantillonnageExcel: (data, sourceFilename) => exportEchantillonnageToExcel(data, sourceFilename),

    getEchantillonnageExportContext: (targetTable) => resolveEchantillonnageContext(targetTable),

    exportEchantillonnageIntegrale: async (targetTable) => {
      const ctx = resolveEchantillonnageContext(targetTable);
      if (ctx.sections.length === 0) {
        throw new Error("Aucune section d'échantillonnage générée détectée dans ce message. Exécutez d'abord une méthode d'échantillonnage.");
      }
      return exportEchantillonnageIntegraleExcel(ctx.sections, ctx.filename, ctx.methodLabel);
    },

    exportEchantillonnageTable: async (targetTable, sectionId) => {
      const ctx = resolveEchantillonnageContext(targetTable);
      if (ctx.sections.length === 0) {
        throw new Error("Aucune section d'échantillonnage générée détectée dans ce message. Exécutez d'abord une méthode d'échantillonnage.");
      }
      const targetId = sectionId || ctx.activeSectionId;
      let section: EchantillonnageExportSection | undefined;
      if (targetId) {
        section = ctx.sections.find((s) => s.id === targetId);
      }
      if (!section && ctx.activeSectionName) {
        const lower = ctx.activeSectionName.toLowerCase();
        section = ctx.sections.find((s) => s.name.toLowerCase() === lower);
      }
      if (!section) {
        section = ctx.sections.find((s) => s.id === 'result') || ctx.sections[0];
      }
      return exportEchantillonnageTableExcel(section, {
        methodLabel: ctx.methodLabel,
        filename: ctx.filename,
      });
    },

    saveEchantillonnageState: async (targetTable, payload) => {
      const ctx = resolveTargetContext(targetTable, deps);
      if (!ctx.message || !ctx.conversationId) {
        return false;
      }

      if (ctx.container) {
        ctx.container.querySelectorAll('.echantillonnage-accordion-mount, .sample-results-container, .analysis-results-container').forEach((el) => el.remove());
      }

      const samplingData: EchantillonnageSavedData = {
        accordionData: payload.accordionData,
        openSections: { stats: true, description: true, source: false, result: true },
        sectionTables: {},
        source: payload.source || 'menu',
        updatedAt: Date.now(),
      };
      deps.patchMessageMetadata(ctx.message.id, { samplingData });
      await chatApi.patchMessage(ctx.conversationId, ctx.message.id, {
        metadataPatch: { samplingData },
      });
      return true;
    },
  };

  window.eauditMissionTemplatesAPI = api;

  return () => {
    if (window.eauditMissionTemplatesAPI === api) {
      delete window.eauditMissionTemplatesAPI;
    }
  };
}
