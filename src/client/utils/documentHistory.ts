import type { ClaraAttachmentPayload, StoredMessage } from '../types';

export type DocumentNatureTab = 'all' | 'word' | 'excel' | 'pdf' | 'autres';
export type DocumentSourceCategory = 'computer' | 'workflow_service' | 'workflow_intelligent';

export interface UploadedDocumentHistoryItem {
  key: string;
  uploadedAt: number;
  category?: DocumentSourceCategory;
  attachment: ClaraAttachmentPayload;
}

const MAX_UPLOADED_DOCS_HISTORY = 20;
const STORAGE_PREFIX = 'eaudit_uploaded_docs_history_v1_';

export function buildDocumentHistoryKey(doc: Pick<ClaraAttachmentPayload, 'name' | 'filename' | 'size' | 'type'>): string {
  const normalizedName = (doc.filename || doc.name || 'document').trim().toLowerCase();
  return `${normalizedName}::${doc.type}::${Number(doc.size || 0)}`;
}

export function resolveDocumentNatureTab(doc: Pick<ClaraAttachmentPayload, 'name' | 'filename' | 'type'>): Exclude<DocumentNatureTab, 'all'> {
  const lower = (doc.filename || doc.name || '').toLowerCase();
  if (/\.(docx?|rtf)$/i.test(lower) || doc.type === 'word') return 'word';
  if (/\.(xlsx?|xlsm|xlsb|ods|csv)$/i.test(lower) || doc.type === 'excel') return 'excel';
  if (/\.pdf$/i.test(lower) || doc.type === 'pdf') return 'pdf';
  return 'autres';
}

export function resolveDocumentNatureLabel(doc: Pick<ClaraAttachmentPayload, 'name' | 'filename' | 'type'>): string {
  const lower = (doc.filename || doc.name || '').toLowerCase();
  if (/\.csv$/i.test(lower)) return 'CSV';
  if (/\.(xlsx?|xlsm|xlsb|ods)$/i.test(lower) || doc.type === 'excel') return 'Excel';
  if (/\.(docx?|rtf)$/i.test(lower) || doc.type === 'word') return 'Word';
  if (/\.pdf$/i.test(lower) || doc.type === 'pdf') return 'PDF';
  if (/\.pptx?$/i.test(lower)) return 'PowerPoint';
  if (/\.json$/i.test(lower) || doc.type === 'json') return 'JSON';
  if (/\.(txt|md)$/i.test(lower) || doc.type === 'text') return 'Texte';
  return 'Document';
}

function getStorageKey(userId: string): string {
  return `${STORAGE_PREFIX}${userId || 'anon'}`;
}

function sanitizeForStorage(item: UploadedDocumentHistoryItem, stripRawBase64: boolean): UploadedDocumentHistoryItem {
  if (!stripRawBase64 || !item.attachment.rawBase64) return item;
  const { rawBase64: _raw, ...rest } = item.attachment;
  return {
    ...item,
    attachment: rest,
  };
}

export function loadDocumentHistory(userId: string): UploadedDocumentHistoryItem[] {
  if (!userId) return [];
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry): entry is UploadedDocumentHistoryItem => Boolean(entry && typeof entry.key === 'string' && entry.attachment && typeof entry.attachment.name === 'string'))
      .sort((a, b) => (b.uploadedAt || 0) - (a.uploadedAt || 0))
      .slice(0, MAX_UPLOADED_DOCS_HISTORY);
  } catch {
    return [];
  }
}

export function saveDocumentHistory(userId: string, items: UploadedDocumentHistoryItem[]): void {
  if (!userId) return;
  const trimmed = items.slice(0, MAX_UPLOADED_DOCS_HISTORY);
  const key = getStorageKey(userId);
  try {
    localStorage.setItem(key, JSON.stringify(trimmed));
  } catch {
    // Fallback on QuotaExceededError: drop heavy rawBase64 payloads first
    try {
      const compact = trimmed.map((it) => sanitizeForStorage(it, true));
      localStorage.setItem(key, JSON.stringify(compact));
    } catch {
      // Last-resort trim to top 10 compact entries
      try {
        const minimal = trimmed.slice(0, 10).map((it) => sanitizeForStorage(it, true));
        localStorage.setItem(key, JSON.stringify(minimal));
      } catch {
        // Ignore storage errors
      }
    }
  }
}

export function upsertDocumentsIntoHistory(existing: UploadedDocumentHistoryItem[], docs: ClaraAttachmentPayload[], timestamp?: number, category?: DocumentSourceCategory): UploadedDocumentHistoryItem[] {
  if (!docs || docs.length === 0) return existing;
  const map = new Map<string, UploadedDocumentHistoryItem>();
  for (const item of existing) {
    if (item && item.key) {
      map.set(item.key, item);
    }
  }

  const baseTs = typeof timestamp === 'number' ? timestamp : Date.now();
  docs.forEach((doc, idx) => {
    if (!doc || !doc.name) return;
    const key = buildDocumentHistoryKey(doc);
    const prev = map.get(key);
    const entryTs = prev ? Math.max(prev.uploadedAt, baseTs + idx) : baseTs + idx;
    map.set(key, {
      key,
      uploadedAt: entryTs,
      category: category || prev?.category || 'computer',
      attachment: {
        ...doc,
        rawBase64: doc.rawBase64 || prev?.attachment.rawBase64,
      },
    });
  });

  return Array.from(map.values())
    .sort((a, b) => b.uploadedAt - a.uploadedAt)
    .slice(0, MAX_UPLOADED_DOCS_HISTORY);
}

export function mergeMessageAttachmentsIntoHistory(existing: UploadedDocumentHistoryItem[], messages: StoredMessage[]): UploadedDocumentHistoryItem[] {
  let next = existing;
  let changed = false;
  for (const msg of messages) {
    const atts = Array.isArray(msg.metadata?.attachments) ? msg.metadata.attachments : [];
    if (atts.length === 0) continue;
    const msgTs = typeof msg.createdAt === 'number' ? msg.createdAt : Date.now();
    const updated = upsertDocumentsIntoHistory(next, atts, msgTs);
    if (updated !== next) {
      next = updated;
      changed = true;
    }
  }
  return changed ? next : existing;
}
