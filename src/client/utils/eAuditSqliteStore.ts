import { getStoredToken } from '../api';
import type { MissionStepDocumentData } from '../types/missionStepDocument';
import type { DesignModelingPresetId, N8nDesignBlock, N8nDesignModelingMode } from '../types/tableDesign';
import type { ClientSessionConfig, MissionStepFormatType, WorkflowTreeNode } from '../types/workflow';
import { buildFormatageDataForNode, normalizeWorkflowBaseTables, type ParsedBaseTable } from './missionStepsFormatData';

export interface SqliteUserRow {
  id: string;
  username: string;
  email: string | null;
  password_hash: string;
  avatar_path: string | null;
  jwt_secret: string | null;
  role: 'admin' | 'user';
  status: 'active' | 'blocked' | 'suspended';
  blocked_at: number | null;
  blocked_by: string | null;
  blocked_reason: string | null;
  created_at: number;
  updated_at: number;
  last_login: number | null;
}

export interface SqliteConversationRow {
  id: string;
  user_id: string;
  name: string;
  type: 'gemini' | 'acp' | 'codex' | 'openclaw-gateway' | 'nanobot' | 'n8n';
  extra: string;
  model: string | null;
  status: 'pending' | 'running' | 'finished';
  source: string | null;
  channel_chat_id: string | null;
  created_at: number;
  updated_at: number;
}

export interface SqliteMessageContentPayload {
  content: string;
  type: 'text' | 'image' | 'system';
  n8nData?: {
    workflowId: string;
    executionId: string;
    webhook?: string;
    stepKey?: string;
    formatType?: MissionStepFormatType;
    reference?: string;
    nodeId?: string;
    documentData?: MissionStepDocumentData;
    tablesData?: ParsedBaseTable[];
  };
}

export interface SqliteMessageRow {
  id: string;
  conversation_id: string;
  msg_id: string | null;
  type: 'text' | 'image' | 'file' | 'system';
  content: string;
  position: 'left' | 'right' | 'center' | 'pop';
  status: 'finish' | 'pending' | 'error' | 'work';
  created_at: number;
}

export interface SqliteAuditLogRow {
  id: string;
  user_id: string;
  target_user_id: string | null;
  action: string;
  resource_type: string | null;
  resource_id: string | null;
  details: string | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: number;
}

export interface EAuditSqliteDatabase {
  schemaVersion: 17;
  dbFile: 'aionui.db';
  journalMode: 'WAL';
  foreignKeys: true;
  users: SqliteUserRow[];
  conversations: SqliteConversationRow[];
  messages: SqliteMessageRow[];
  audit_log: SqliteAuditLogRow[];
}

export interface StepImportOptions {
  designMode?: 'auto' | 'with-design' | 'without-design';
  designPreset?: DesignModelingPresetId;
}

export interface DocMissionStepImportResult {
  tables: ParsedBaseTable[];
  sheets?: string[];
  document?: MissionStepDocumentData | null;
  parserEngine: string;
  detectedFormat: string;
  warnings: string[];
  messageRow: SqliteMessageRow;
}

const STORAGE_KEY = 'eaudit_aionui_sqlite_v17_v1';

function buildAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra || {}) };
  const token = getStoredToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export function tablesToMarkdown(tables: ParsedBaseTable[]): string {
  return tables
    .map((tbl) => {
      const headers = tbl.headers.length > 0 ? tbl.headers : ['Information'];
      const cleanCell = (v: string) =>
        String(v ?? '')
          .replace(/\|/g, '\\|')
          .replace(/\r?\n/g, ' <br/> ')
          .trim();

      const headerLine = `| ${headers.map(cleanCell).join(' | ')} |`;
      const sepLine = `| ${headers.map(() => '---').join(' | ')} |`;
      const rowLines = tbl.rows.map((r) => `| ${headers.map((_, idx) => cleanCell(r[idx] ?? '')).join(' | ')} |`);
      return `### ${tbl.title}\n\n${[headerLine, sepLine, ...rowLines].join('\n')}`;
    })
    .join('\n\n');
}

export function markdownToParsedTables(markdown: string, prefixId = 'tbl'): ParsedBaseTable[] {
  const lines = markdown.split(/\r?\n/);
  const result: ParsedBaseTable[] = [];

  let currentTitle = 'table 1';
  let tableLines: string[] = [];

  const flushTable = () => {
    if (tableLines.length < 2) {
      tableLines = [];
      return;
    }
    const splitRow = (line: string): string[] => {
      const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
      const cells: string[] = [];
      let cur = '';
      for (let i = 0; i < trimmed.length; i++) {
        if (trimmed[i] === '\\' && trimmed[i + 1] === '|') {
          cur += '|';
          i++;
        } else if (trimmed[i] === '|') {
          cells.push(cur.replace(/ <br\/> /g, '\n').trim());
          cur = '';
        } else {
          cur += trimmed[i];
        }
      }
      cells.push(cur.replace(/ <br\/> /g, '\n').trim());
      return cells;
    };

    const headers = splitRow(tableLines[0]);
    const isSep = /^\|?\s*:?-{2,}:?/.test(tableLines[1].trim());
    const dataStart = isSep ? 2 : 1;
    const rows = tableLines.slice(dataStart).map(splitRow);

    result.push({
      id: `${prefixId}-${result.length}`,
      title: currentTitle,
      headers,
      rows,
    });
    tableLines = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith('### ')) {
      flushTable();
      currentTitle = line.slice(4).trim() || `table ${result.length + 1}`;
    } else if (line.startsWith('|') && line.endsWith('|')) {
      tableLines.push(line);
    } else if (line === '' && tableLines.length > 0) {
      flushTable();
    }
  }
  flushTable();

  return result;
}

export function createSeededEAuditSqliteDb(session?: ClientSessionConfig): EAuditSqliteDatabase {
  const baseTs = Date.now();
  const adminEmail = session?.email || 'ohada.finance@gmail.com';
  const adminSig = session?.userSignature || 'OHA';

  return {
    schemaVersion: 17,
    dbFile: 'aionui.db',
    journalMode: 'WAL',
    foreignKeys: true,
    users: [
      {
        id: 'user_admin_oha',
        username: adminEmail,
        email: adminEmail,
        password_hash: '',
        avatar_path: null,
        jwt_secret: `jwt_v17_${adminSig.toLowerCase()}`,
        role: 'admin',
        status: 'active',
        blocked_at: null,
        blocked_by: null,
        blocked_reason: null,
        created_at: baseTs,
        updated_at: baseTs,
        last_login: baseTs,
      },
    ],
    conversations: [],
    messages: [],
    audit_log: [],
  };
}

export function loadEAuditSqliteDb(session?: ClientSessionConfig): EAuditSqliteDatabase {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as EAuditSqliteDatabase;
        if (parsed && parsed.schemaVersion === 17 && Array.isArray(parsed.messages)) {
          return parsed;
        }
      }
    } catch {
      // fallback
    }
  }
  const seeded = createSeededEAuditSqliteDb(session);
  saveEAuditSqliteDb(seeded);
  return seeded;
}

export function saveEAuditSqliteDb(db: EAuditSqliteDatabase): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch {
      // ignore quota errors
    }
  }
}

export function getStepTablesFromSqlite(
  db: EAuditSqliteDatabase,
  node: WorkflowTreeNode,
  clientName: string
): {
  conversationId: string;
  messageRow: SqliteMessageRow | null;
  tables: ParsedBaseTable[];
} {
  const payload = buildFormatageDataForNode(node, clientName, '2026');
  const candidateIds = [node.sqliteMessageId, `msg_${node.id.replace(/^(user|team)-/, '')}`, `msg_${node.id}`, `msg_sar_${node.id}`].filter(Boolean) as string[];

  const allowStepKeyFallback = node.sqliteHasData !== false && (payload.formatType as number) !== 4;
  const found =
    db.messages.find((m) => candidateIds.includes(m.id)) ||
    (allowStepKeyFallback
      ? db.messages.find((m) => {
          try {
            const parsed = JSON.parse(m.content) as SqliteMessageContentPayload;
            return parsed.n8nData?.stepKey === payload.stepKey && parsed.n8nData?.reference === payload.reference;
          } catch {
            return false;
          }
        })
      : null) ||
    null;

  if (found) {
    try {
      const parsed = JSON.parse(found.content) as SqliteMessageContentPayload;
      if (Array.isArray(parsed.n8nData?.tablesData) && parsed.n8nData.tablesData.length > 0) {
        return {
          conversationId: found.conversation_id,
          messageRow: found,
          tables: normalizeWorkflowBaseTables(parsed.n8nData.tablesData),
        };
      }
      const parsedTables = markdownToParsedTables(parsed.content || '', node.id);
      if (parsedTables.length > 0) {
        return {
          conversationId: found.conversation_id,
          messageRow: found,
          tables: normalizeWorkflowBaseTables(parsedTables),
        };
      }
    } catch {
      // fall through
    }
  }

  const fallbackTables: ParsedBaseTable[] =
    payload.baseTables.length > 0
      ? payload.baseTables
      : [
          {
            id: `${node.id}-src-meta`,
            title: 'table 1 · Identification du document',
            headers: ['Rubrique', 'Description'],
            rows: [
              ['Document', node.label],
              ['Format', `.${payload.sourceDocFormat || node.sourceDocFormat || 'docx'}`],
              ['Référence Drive', node.driveId || node.id],
              ['Client', clientName],
              ['Propriétaire / Signature', node.owner || node.signature || 'OHA'],
              ['Statut', node.status || 'validated'],
            ],
          },
          {
            id: `${node.id}-src-data`,
            title: 'table 2 · Données & Observations',
            headers: ['no', 'Rubrique', 'Contenu / Valeur', 'Statut'],
            rows: [['1', 'Synthèse documentaire', payload.sourceSummary || `Contenu du document « ${node.label} »`, 'Actif']],
          },
        ];

  return {
    conversationId: node.sqliteConversationId || 'conv_tres_2026_mission',
    messageRow: found,
    tables: normalizeWorkflowBaseTables(fallbackTables),
  };
}

export function getStepDocumentFromSqlite(db: EAuditSqliteDatabase, node: WorkflowTreeNode): MissionStepDocumentData | null {
  const candidateIds = [node.sqliteMessageId, `msg_${node.id.replace(/^(user|team)-/, '')}`, `msg_${node.id}`, `msg_sar_${node.id}`].filter(Boolean) as string[];
  const found = db.messages.find((m) => candidateIds.includes(m.id)) || null;
  if (!found) return null;

  try {
    const parsed = JSON.parse(found.content) as SqliteMessageContentPayload;
    const doc = parsed.n8nData?.documentData;
    if (doc && Array.isArray(doc.blocks)) {
      return doc;
    }
  } catch {
    // ignore
  }
  return null;
}

export function getDistinctSheetNames(tables: ParsedBaseTable[]): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  tables.forEach((t) => {
    const name = t.sheetName?.trim();
    if (name && !seen.has(name)) {
      seen.add(name);
      ordered.push(name);
    }
  });
  return ordered;
}

export function updateStepDocumentInSqlite(node: WorkflowTreeNode, tables: ParsedBaseTable[], documentData: MissionStepDocumentData | null, userId = 'user_admin_oha', actionDetail = 'Mise à jour document rapport Word (.doc) dans SQLite', clientName = 'E-audit Client', syncServer = true): { db: EAuditSqliteDatabase; messageRow: SqliteMessageRow } {
  const db = loadEAuditSqliteDb({ client: clientName });
  const markdown = tablesToMarkdown(tables);
  const now = Date.now();
  const payload = buildFormatageDataForNode(node, clientName, '2026');

  const msgId = node.sqliteMessageId || `msg_${node.id.replace(/^(user|team)-/, '')}`;
  const convId = node.sqliteConversationId || 'conv_tres_2026_mission';

  const existingIdx = db.messages.findIndex((m) => m.id === msgId);
  let prevContent: SqliteMessageContentPayload = { content: markdown, type: 'text' };
  if (existingIdx >= 0) {
    try {
      prevContent = JSON.parse(db.messages[existingIdx].content) as SqliteMessageContentPayload;
    } catch {
      // keep fallback
    }
  }

  const nextContent: SqliteMessageContentPayload = {
    ...prevContent,
    content: markdown,
    type: 'text',
    n8nData: {
      workflowId: prevContent.n8nData?.workflowId || convId,
      executionId: `exec_${now}`,
      stepKey: prevContent.n8nData?.stepKey || payload.stepKey,
      formatType: prevContent.n8nData?.formatType || payload.formatType,
      reference: prevContent.n8nData?.reference || payload.reference,
      nodeId: node.id,
      tablesData: tables,
      ...(documentData ? { documentData } : {}),
    },
  };

  const updatedRow: SqliteMessageRow =
    existingIdx >= 0
      ? {
          ...db.messages[existingIdx],
          content: JSON.stringify(nextContent),
        }
      : {
          id: msgId,
          conversation_id: convId,
          msg_id: msgId,
          type: 'text',
          content: JSON.stringify(nextContent),
          position: 'left',
          status: 'finish',
          created_at: now,
        };

  if (existingIdx >= 0) {
    db.messages[existingIdx] = updatedRow;
  } else {
    db.messages.push(updatedRow);
  }

  const convIdx = db.conversations.findIndex((c) => c.id === updatedRow.conversation_id);
  if (convIdx >= 0) {
    db.conversations[convIdx] = { ...db.conversations[convIdx], updated_at: now };
  } else {
    db.conversations.push({
      id: updatedRow.conversation_id,
      user_id: userId,
      name: `Workflow Mission — ${updatedRow.conversation_id}`,
      type: 'n8n',
      extra: JSON.stringify({ client: clientName }),
      model: null,
      status: 'finished',
      source: 'aionui',
      channel_chat_id: `user:${userId}`,
      created_at: now,
      updated_at: now,
    });
  }

  db.audit_log.unshift({
    id: `audit_${now}_${Math.random().toString(36).slice(2, 8)}`,
    user_id: userId,
    target_user_id: null,
    action: 'update_message',
    resource_type: 'message',
    resource_id: updatedRow.id,
    details: JSON.stringify({
      detail: actionDetail,
      stepTitle: node.label,
      tablesCount: tables.length,
      blocksCount: documentData?.blocks.length ?? 0,
    }),
    ip_address: '127.0.0.1',
    user_agent: 'E-audit / DocumentViewer',
    created_at: now,
  });

  saveEAuditSqliteDb(db);

  if (syncServer && typeof window !== 'undefined' && typeof fetch === 'function') {
    void fetch(`/api/mission-steps/sqlite/${encodeURIComponent(node.id)}`, {
      method: 'PUT',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        stepLabel: node.label,
        conversationId: updatedRow.conversation_id,
        messageId: updatedRow.id,
        tables,
        document: documentData ?? undefined,
        updatedBy: userId,
        action: actionDetail,
      }),
    }).catch(() => undefined);
  }

  return { db, messageRow: updatedRow };
}

export function updateStepTablesInSqlite(node: WorkflowTreeNode, tables: ParsedBaseTable[], userId = 'user_admin_oha', actionDetail = 'Modification table étape de mission (Menu contextuel)', clientName = 'E-audit Client', syncServer = true): { db: EAuditSqliteDatabase; messageRow: SqliteMessageRow } {
  const db = loadEAuditSqliteDb({ client: clientName });
  const markdown = tablesToMarkdown(tables);
  const now = Date.now();
  const payload = buildFormatageDataForNode(node, clientName, '2026');

  const msgId = node.sqliteMessageId || `msg_${node.id.replace(/^(user|team)-/, '')}`;
  const convId = node.sqliteConversationId || 'conv_tres_2026_mission';

  const existingIdx = db.messages.findIndex((m) => m.id === msgId);
  let updatedRow: SqliteMessageRow;

  if (existingIdx >= 0) {
    const prevRow = db.messages[existingIdx];
    let prevContent: SqliteMessageContentPayload = { content: markdown, type: 'text' };
    try {
      prevContent = JSON.parse(prevRow.content) as SqliteMessageContentPayload;
    } catch {
      // fallback
    }
    const nextContent: SqliteMessageContentPayload = {
      ...prevContent,
      content: markdown,
      type: 'text',
      n8nData: {
        ...(prevContent.n8nData || { workflowId: convId, executionId: `exec_${now}` }),
        stepKey: prevContent.n8nData?.stepKey || payload.stepKey,
        formatType: prevContent.n8nData?.formatType || payload.formatType,
        reference: prevContent.n8nData?.reference || payload.reference,
        nodeId: node.id,
        tablesData: tables,
      },
    };
    updatedRow = {
      ...prevRow,
      content: JSON.stringify(nextContent),
    };
    db.messages[existingIdx] = updatedRow;
  } else {
    const contentPayload: SqliteMessageContentPayload = {
      content: markdown,
      type: 'text',
      n8nData: {
        workflowId: convId,
        executionId: `exec_${now}`,
        stepKey: payload.stepKey,
        formatType: payload.formatType,
        reference: payload.reference,
        nodeId: node.id,
        tablesData: tables,
      },
    };
    updatedRow = {
      id: msgId,
      conversation_id: convId,
      msg_id: msgId,
      type: 'text',
      content: JSON.stringify(contentPayload),
      position: 'left',
      status: 'finish',
      created_at: now,
    };
    db.messages.push(updatedRow);
  }

  db.audit_log.unshift({
    id: `audit_${now}_${Math.random().toString(36).slice(2, 8)}`,
    user_id: userId,
    target_user_id: null,
    action: 'update_message',
    resource_type: 'message',
    resource_id: updatedRow.id,
    details: JSON.stringify({
      detail: actionDetail,
      stepTitle: node.label,
      tablesCount: tables.length,
    }),
    ip_address: '127.0.0.1',
    user_agent: 'E-audit / TableContextMenu',
    created_at: now,
  });

  saveEAuditSqliteDb(db);

  if (syncServer && typeof window !== 'undefined' && typeof fetch === 'function') {
    void fetch(`/api/mission-steps/sqlite/${encodeURIComponent(node.id)}`, {
      method: 'PUT',
      credentials: 'include',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        stepLabel: node.label,
        conversationId: updatedRow.conversation_id,
        messageId: updatedRow.id,
        tables,
        updatedBy: userId,
        action: actionDetail,
      }),
    }).catch(() => undefined);
  }

  return { db, messageRow: updatedRow };
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',').pop() || '' : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Impossible de lire le fichier sélectionné.'));
    reader.readAsDataURL(file);
  });
}

export async function importMissionStepFromDocFile(file: File, node: WorkflowTreeNode, clientName = 'E-audit Client', userId = 'user_admin_oha', options?: StepImportOptions): Promise<DocMissionStepImportResult> {
  const fileBase64 = await readFileAsBase64(file);
  const msgId = node.sqliteMessageId || `msg_${node.id.replace(/^(user|team)-/, '')}`;
  const convId = node.sqliteConversationId || 'conv_tres_2026_mission';

  const res = await fetch('/api/mission-steps/import-doc', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      fileName: file.name,
      fileBase64,
      nodeId: node.id,
      stepLabel: node.label,
      conversationId: convId,
      messageId: msgId,
      updatedBy: userId,
      designMode: options?.designMode,
      designPreset: options?.designPreset,
    }),
  });

  const payload = (await res.json()) as {
    error?: string;
    tables?: ParsedBaseTable[];
    parserEngine?: string;
    detectedFormat?: string;
    warnings?: string[];
  };

  if (!res.ok || !Array.isArray(payload.tables) || payload.tables.length === 0) {
    throw new Error(payload.error || `Impossible d'extraire des tableaux depuis « ${file.name} ».`);
  }

  const normalizedTables = normalizeWorkflowBaseTables(payload.tables);
  const designSuffix = options?.designMode === 'with-design' ? ' · Avec [Modélisation design]' : options?.designMode === 'without-design' ? ' · Sans [Modélisation design]' : '';
  const { messageRow } = updateStepTablesInSqlite(node, normalizedTables, userId, `Import étape .doc (${file.name} · ${normalizedTables.length} table(s)${designSuffix})`, clientName, false);

  return {
    tables: normalizedTables,
    parserEngine: payload.parserEngine || 'doc-parser',
    detectedFormat: payload.detectedFormat || 'doc',
    warnings: Array.isArray(payload.warnings) ? payload.warnings : [],
    messageRow,
  };
}

export async function importMissionStepFromDocReportFile(file: File, node: WorkflowTreeNode, clientName = 'E-audit Client', userId = 'user_admin_oha', options?: StepImportOptions): Promise<DocMissionStepImportResult> {
  const fileBase64 = await readFileAsBase64(file);
  const msgId = node.sqliteMessageId || `msg_${node.id.replace(/^(user|team)-/, '')}`;
  const convId = node.sqliteConversationId || 'conv_tres_2026_mission';

  const res = await fetch('/api/mission-steps/import-doc-report', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      fileName: file.name,
      fileBase64,
      nodeId: node.id,
      stepLabel: node.label,
      conversationId: convId,
      messageId: msgId,
      updatedBy: userId,
      designMode: options?.designMode,
      designPreset: options?.designPreset,
    }),
  });

  const payload = (await res.json()) as {
    error?: string;
    tables?: ParsedBaseTable[];
    document?: MissionStepDocumentData;
    parserEngine?: string;
    detectedFormat?: string;
    warnings?: string[];
  };

  if (!res.ok || !payload.document || !Array.isArray(payload.document.blocks)) {
    throw new Error(payload.error || `Impossible d'extraire le rapport Word depuis « ${file.name} ».`);
  }

  const normalizedTables = normalizeWorkflowBaseTables(payload.tables || []);
  const designSuffix = options?.designMode === 'with-design' ? ' · Avec [Modélisation design]' : options?.designMode === 'without-design' ? ' · Sans [Modélisation design]' : '';
  const { messageRow } = updateStepDocumentInSqlite(node, normalizedTables, payload.document, userId, `Import rapport Word (${file.name} · ${normalizedTables.length} table(s) · ${payload.document.blocks.length} bloc(s)${designSuffix})`, clientName, false);

  return {
    tables: normalizedTables,
    document: payload.document,
    parserEngine: payload.parserEngine || 'doc-report-parser',
    detectedFormat: payload.detectedFormat || 'doc-report',
    warnings: Array.isArray(payload.warnings) ? payload.warnings : [],
    messageRow,
  };
}

export async function importMissionStepFromExcelFile(file: File, node: WorkflowTreeNode, clientName = 'E-audit Client', userId = 'user_admin_oha', options?: StepImportOptions): Promise<DocMissionStepImportResult> {
  const fileBase64 = await readFileAsBase64(file);
  const msgId = node.sqliteMessageId || `msg_${node.id.replace(/^(user|team)-/, '')}`;
  const convId = node.sqliteConversationId || 'conv_tres_2026_mission';

  const res = await fetch('/api/mission-steps/import-excel', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      fileName: file.name,
      fileBase64,
      nodeId: node.id,
      stepLabel: node.label,
      conversationId: convId,
      messageId: msgId,
      updatedBy: userId,
      designMode: options?.designMode,
      designPreset: options?.designPreset,
    }),
  });

  const payload = (await res.json()) as {
    error?: string;
    tables?: ParsedBaseTable[];
    sheets?: string[];
    parserEngine?: string;
    detectedFormat?: string;
    warnings?: string[];
  };

  if (!res.ok || !Array.isArray(payload.tables) || payload.tables.length === 0) {
    throw new Error(payload.error || `Impossible d'extraire des tableaux depuis « ${file.name} ».`);
  }

  const normalizedTables = normalizeWorkflowBaseTables(payload.tables);
  const sheets = Array.isArray(payload.sheets) && payload.sheets.length > 0 ? payload.sheets : getDistinctSheetNames(normalizedTables);
  const designSuffix = options?.designMode === 'with-design' ? ' · Avec [Modélisation design]' : options?.designMode === 'without-design' ? ' · Sans [Modélisation design]' : '';
  const sheetSuffix = sheets.length > 1 ? ` · ${sheets.length} onglet(s)` : '';
  const { messageRow } = updateStepTablesInSqlite(node, normalizedTables, userId, `Import étape Excel (${file.name} · ${normalizedTables.length} table(s)${sheetSuffix}${designSuffix})`, clientName, false);

  return {
    tables: normalizedTables,
    sheets,
    parserEngine: payload.parserEngine || 'excel-parser',
    detectedFormat: payload.detectedFormat || 'xlsx',
    warnings: Array.isArray(payload.warnings) ? payload.warnings : [],
    messageRow,
  };
}

export interface N8nModelisationDesignExecutionResult {
  tables: ParsedBaseTable[];
  blocks: N8nDesignBlock[];
  stepTitle: string;
  mode: N8nDesignModelingMode;
  parserEngine: string;
  userMessagePreview?: string;
  messageRow: SqliteMessageRow;
}

export async function runN8nModelisationDesignOnStep(options: { node: WorkflowTreeNode; tables: ParsedBaseTable[]; mode: N8nDesignModelingMode; blocks: N8nDesignBlock[]; stepTitle?: string; nbLignes?: number; clientName?: string; userId?: string }): Promise<N8nModelisationDesignExecutionResult> {
  const { node, tables, mode, blocks, stepTitle = node.label, nbLignes = 20, clientName = 'E-audit Client', userId = 'user_admin_oha' } = options;

  const msgId = node.sqliteMessageId || `msg_${node.id.replace(/^(user|team)-/, '')}`;
  const convId = node.sqliteConversationId || 'conv_tres_2026_mission';

  const res = await fetch('/api/mission-steps/n8n-modelisation-design', {
    method: 'POST',
    credentials: 'include',
    headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      nodeId: node.id,
      stepLabel: node.label,
      stepTitle,
      conversationId: convId,
      messageId: msgId,
      updatedBy: userId,
      client: clientName,
      mode,
      nbLignes,
      blocks,
      tables,
    }),
  });

  const payload = (await res.json()) as {
    error?: string;
    tables?: ParsedBaseTable[];
    blocks?: N8nDesignBlock[];
    stepTitle?: string;
    mode?: N8nDesignModelingMode;
    parserEngine?: string;
    userMessagePreview?: string;
  };

  if (!res.ok || !Array.isArray(payload.tables) || payload.tables.length === 0) {
    throw new Error(payload.error || 'Le workflow n8n [Modélisation design] n’a pas retourné de tables valides.');
  }

  const normalizedTables = normalizeWorkflowBaseTables(payload.tables);
  const { messageRow } = updateStepTablesInSqlite(node, normalizedTables, userId, `Workflow n8n [Modélisation design · Mode ${mode}] (${normalizedTables.length} table(s))`, clientName, false);

  return {
    tables: normalizedTables,
    blocks: Array.isArray(payload.blocks) ? payload.blocks : blocks,
    stepTitle: payload.stepTitle || stepTitle,
    mode: payload.mode || mode,
    parserEngine: payload.parserEngine || `n8n (${mode})`,
    userMessagePreview: payload.userMessagePreview,
    messageRow,
  };
}

export async function hydrateClientSqliteFromServer(session?: ClientSessionConfig): Promise<string[]> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return [];
  try {
    const res = await fetch('/api/mission-steps/sqlite', {
      credentials: 'include',
      headers: buildAuthHeaders(),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      records?: Array<{
        nodeId: string;
        stepLabel: string;
        conversationId: string;
        messageId: string;
        tables: ParsedBaseTable[];
        document?: MissionStepDocumentData | null;
        markdown: string;
        sourceFile?: string | null;
        updatedAt: number;
      }>;
    };
    const records = data.records || [];
    if (records.length === 0) return [];

    const db = loadEAuditSqliteDb(session);
    const hydratedNodeIds: string[] = [];

    for (const rec of records) {
      if (!rec.nodeId || (!Array.isArray(rec.tables) && !rec.document)) continue;
      if (Array.isArray(rec.tables) && rec.tables.length === 0 && !rec.document) continue;
      hydratedNodeIds.push(rec.nodeId);

      const convId = rec.conversationId || 'conv_tres_2026_mission';
      const msgId = rec.messageId || `msg_${rec.nodeId.replace(/^(user|team)-/, '')}`;
      const md = rec.markdown || tablesToMarkdown(rec.tables || []);
      const contentPayload: SqliteMessageContentPayload = {
        content: md,
        type: 'text',
        n8nData: {
          workflowId: convId,
          executionId: `exec_sqlite_${rec.updatedAt}`,
          nodeId: rec.nodeId,
          tablesData: rec.tables,
          ...(rec.document ? { documentData: rec.document } : {}),
        },
      };

      const existingIdx = db.messages.findIndex((m) => m.id === msgId);
      const row: SqliteMessageRow = {
        id: msgId,
        conversation_id: convId,
        msg_id: msgId,
        type: 'text',
        content: JSON.stringify(contentPayload),
        position: 'left',
        status: 'finish',
        created_at: rec.updatedAt || Date.now(),
      };
      if (existingIdx >= 0) {
        db.messages[existingIdx] = row;
      } else {
        db.messages.push(row);
      }

      if (!db.conversations.some((c) => c.id === convId)) {
        db.conversations.push({
          id: convId,
          user_id: 'user_admin_oha',
          name: `Workflow Mission — ${convId}`,
          type: 'n8n',
          extra: JSON.stringify({ client: session?.client || 'E-audit Client' }),
          model: null,
          status: 'finished',
          source: 'aionui',
          channel_chat_id: 'user:user_admin_oha',
          created_at: rec.updatedAt || Date.now(),
          updated_at: rec.updatedAt || Date.now(),
        });
      }
    }

    saveEAuditSqliteDb(db);
    return hydratedNodeIds;
  } catch {
    return [];
  }
}

export function appendMessageToSqliteChat(conversationId: string, userId: string, title: string, tables: ParsedBaseTable[], n8nMeta?: SqliteMessageContentPayload['n8nData']): EAuditSqliteDatabase {
  const db = loadEAuditSqliteDb();
  const now = Date.now();
  const markdown = `${title}\n\n${tablesToMarkdown(tables)}`;
  const msgId = `msg_${now}_${Math.random().toString(36).slice(2, 9)}`;

  const payload: SqliteMessageContentPayload = {
    content: markdown,
    type: 'text',
    n8nData: n8nMeta,
  };

  db.messages.push({
    id: msgId,
    conversation_id: conversationId,
    msg_id: msgId,
    type: 'text',
    content: JSON.stringify(payload),
    position: 'left',
    status: 'finish',
    created_at: now,
  });

  const convIdx = db.conversations.findIndex((c) => c.id === conversationId);
  if (convIdx >= 0) {
    db.conversations[convIdx] = { ...db.conversations[convIdx], updated_at: now };
  }

  db.audit_log.unshift({
    id: `audit_${now}_${Math.random().toString(36).slice(2, 8)}`,
    user_id: userId,
    target_user_id: null,
    action: 'add_message',
    resource_type: 'message',
    resource_id: msgId,
    details: JSON.stringify({ title, tablesCount: tables.length }),
    ip_address: '127.0.0.1',
    user_agent: 'E-audit / MissionStepViewer',
    created_at: now,
  });

  saveEAuditSqliteDb(db);
  return db;
}
