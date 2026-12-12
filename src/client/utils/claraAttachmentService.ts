import * as XLSX from 'xlsx-republish';
import { chatApi } from '../api';
import type { ClaraAttachmentPayload, ClaraAttachmentType } from '../types';

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return btoa(chunks.join(''));
}

function detectFileType(fileName: string, mimeType = ''): ClaraAttachmentType {
  const lower = fileName.toLowerCase();
  const mime = mimeType.toLowerCase();
  if (/\.(xlsx|xls|xlsm|xlsb|ods|csv)$/i.test(lower) || mime.includes('spreadsheet') || mime.includes('excel') || mime.includes('csv')) {
    return 'excel';
  }
  if (/\.(docx|doc|rtf)$/i.test(lower) || mime.includes('wordprocessingml') || mime.includes('msword')) {
    return 'word';
  }
  if (/\.pdf$/i.test(lower) || mime.includes('pdf')) {
    return 'pdf';
  }
  if (/\.json$/i.test(lower) || mime.includes('application/json')) {
    return 'json';
  }
  return 'text';
}

function cleanTextForSections(rawText: string): string {
  return rawText
    .replace(/\u00a0/g, ' ')
    .replace(/\r/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function parseTextToSections(text: string): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  const cleanText = cleanTextForSections(text);
  if (!cleanText) return result;

  const lines = cleanText.split('\n');
  const headingLineRegex = /^(?:((?:I{1,3}|IV|V|VI{0,3}|IX|X)\.\s+.+)|(\d+(?:\.\d+){0,2}\.\s+[^:\n]{2,100})|(\d+(?:\.\d+){1,2}\s+[^:\n]{2,100})|(#{1,4}\s+.+))$/;

  let currentHeading: string | null = null;
  let currentBuffer: string[] = [];
  let foundHeading = false;
  let paraIdx = 0;

  const addKey = (key: string, val: string) => {
    let resolved = key.trim() || 'section';
    let suffix = 2;
    while (Object.prototype.hasOwnProperty.call(result, resolved)) {
      resolved = `${key.trim()} (${suffix})`;
      suffix++;
    }
    result[resolved] = val;
  };

  const flush = () => {
    const body = currentBuffer.join('\n').trim();
    if (currentHeading) {
      addKey(currentHeading, body);
    } else if (body) {
      for (const p of body.split(/\n\n+/).filter((x) => x.trim())) {
        paraIdx++;
        addKey(`paragraphe_${paraIdx}`, p.trim());
      }
    }
    currentBuffer = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (currentBuffer.length > 0 && currentBuffer[currentBuffer.length - 1] !== '') {
        currentBuffer.push('');
      }
      continue;
    }
    if (headingLineRegex.test(line) && line.length <= 120) {
      flush();
      currentHeading = line.replace(/^#{1,4}\s+/, '').trim();
      foundHeading = true;
      continue;
    }
    currentBuffer.push(line);
  }
  flush();

  if (foundHeading && Object.keys(result).length > 0) {
    return result;
  }

  const frapHeaders = ['Destinataire', 'Objet', 'Titre', 'Libellé', 'Observation', 'Faits', 'Constats', 'Cause', 'Risque', 'Conséquence', 'Recommandation', 'Contenu', 'Conclusion'];
  const headerUnion = frapHeaders.map((h) => `${h}\\s*[:\\n]`).join('|');
  const frapResult: Record<string, unknown> = {};
  let sectionNum = 1;
  for (const header of frapHeaders) {
    const regex = new RegExp(`(?:^|\\n)\\s*${header}\\s*[:\\n]\\s*([\\s\\S]*?)(?=\\n\\s*(?:${headerUnion})|$)`, 'i');
    const match = cleanText.match(regex);
    if (match && match[1].trim()) {
      frapResult[`${sectionNum}. ${header}`] = match[1].trim();
      sectionNum++;
    }
  }
  if (Object.keys(frapResult).length > 0) {
    return frapResult;
  }

  const fallback: Record<string, unknown> = {};
  const paras = cleanText
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  paras.forEach((p, idx) => {
    fallback[`paragraphe_${idx + 1}`] = p;
  });
  return fallback;
}

function normalizeCell(cell: unknown): string | number | boolean | null {
  if (cell === null || cell === undefined) return '';
  if (cell instanceof Date) {
    return Number.isNaN(cell.getTime()) ? '' : cell.toISOString().slice(0, 10);
  }
  if (typeof cell === 'number' || typeof cell === 'boolean') return cell;
  return String(cell).replace(/\r/g, '').trim();
}

function matrixBlockToRows(block: unknown[][]): Record<string, unknown>[] {
  if (block.length === 0) return [];
  const normalized = block.map((r) => r.map(normalizeCell));
  const maxCols = normalized.reduce((m, r) => Math.max(m, r.length), 0);
  if (maxCols === 0) return [];

  const headerRow = normalized[0];
  const headers = Array.from({ length: maxCols }, (_, i) => {
    const val = headerRow[i];
    const text = val === null || val === undefined ? '' : String(val).trim();
    return text || `Colonne ${i + 1}`;
  });

  if (normalized.length === 1) {
    const rowObj: Record<string, unknown> = {};
    headers.forEach((h, i) => {
      rowObj[h] = headerRow[i] ?? '';
    });
    return [rowObj];
  }

  const out: Record<string, unknown>[] = [];
  for (let r = 1; r < normalized.length; r++) {
    const row = normalized[r];
    if (!row.some((c) => c !== '' && c !== null && c !== undefined)) continue;
    const obj: Record<string, unknown> = {};
    headers.forEach((h, c) => {
      obj[h] = row[c] ?? '';
    });
    out.push(obj);
  }
  return out;
}

async function extractExcelClient(file: File): Promise<ClaraAttachmentPayload> {
  const isCsv = /\.csv$/i.test(file.name) || file.type.toLowerCase().includes('csv');
  let wb: XLSX.WorkBook;

  if (isCsv) {
    const raw = (await file.text()).replace(/^\uFEFF/, '');
    const firstLine = raw.split(/\r?\n/, 1)[0] || '';
    const semiCount = (firstLine.match(/;/g) || []).length;
    const commaCount = (firstLine.match(/,/g) || []).length;
    wb = XLSX.read(raw, { type: 'string', FS: semiCount > commaCount ? ';' : ',', cellDates: true });
  } else {
    const buf = await file.arrayBuffer();
    wb = XLSX.read(buf, { type: 'array', cellDates: true });
  }

  const tables: Record<string, Record<string, unknown>[]>[] = [];
  const sheets: Record<string, Record<string, unknown>[]> = {};
  const summaryParts: string[] = [];

  wb.SheetNames.forEach((sheetName, sheetIdx) => {
    const ws = wb.Sheets[sheetName];
    if (!ws) return;
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
    const blocks: unknown[][][] = [];
    let currentBlock: unknown[][] = [];

    for (const row of matrix) {
      const hasData = Array.isArray(row) && row.some((c) => normalizeCell(c) !== '');
      if (hasData) {
        currentBlock.push(row);
      } else if (currentBlock.length > 0) {
        blocks.push(currentBlock);
        currentBlock = [];
      }
    }
    if (currentBlock.length > 0) blocks.push(currentBlock);

    const sheetRows: Record<string, unknown>[] = [];
    let tblIdx = 0;
    for (const block of blocks) {
      const rows = matrixBlockToRows(block);
      if (rows.length === 0) continue;
      tblIdx++;
      tables.push({ [`onglet_${sheetIdx + 1} - table ${tblIdx}`]: rows });
      sheetRows.push(...rows);
    }

    if (sheetRows.length > 0) {
      sheets[sheetName] = sheetRows;
      summaryParts.push(`Feuille "${sheetName}" (${sheetRows.length} ligne(s), ${tblIdx} tableau(x))`);
    }
  });

  const hierarchicalData: Record<string, unknown> = {};
  tables.forEach((tbl) => {
    const key = Object.keys(tbl)[0];
    if (key) hierarchicalData[key] = tbl[key];
  });

  let rawBase64: string | undefined;
  if (file.size <= 3 * 1024 * 1024) {
    try {
      rawBase64 = arrayBufferToBase64(await file.arrayBuffer());
    } catch {
      rawBase64 = undefined;
    }
  }

  return {
    id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name: file.name,
    filename: file.name,
    type: 'excel',
    mimeType: file.type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    size: file.size,
    processed: true,
    extractedText: summaryParts.join('\n') || `Fichier Excel ${file.name}`,
    hierarchicalData,
    structuredData: hierarchicalData,
    tables,
    sheets,
    tableCount: tables.length,
    rawBase64,
    parserEngine: 'xlsx-republish (client Claraverse)',
    processingResult: {
      success: tables.length > 0,
      method: 'claraverse-excel-client',
      error: tables.length === 0 ? `Aucune donnée tabulaire détectée dans ${file.name}` : undefined,
    },
  };
}

async function extractTextOrJsonClient(file: File, type: 'text' | 'json'): Promise<ClaraAttachmentPayload> {
  const raw = (await file.text()).replace(/^\uFEFF/, '');
  let rawBase64: string | undefined;
  if (file.size <= 3 * 1024 * 1024) {
    try {
      rawBase64 = arrayBufferToBase64(await file.arrayBuffer());
    } catch {
      rawBase64 = undefined;
    }
  }
  if (type === 'json') {
    try {
      const parsed = JSON.parse(raw) as unknown;
      const hierarchicalData: Record<string, unknown> = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : { items: parsed };
      return {
        id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        name: file.name,
        filename: file.name,
        type: 'json',
        mimeType: file.type || 'application/json',
        size: file.size,
        processed: true,
        extractedText: JSON.stringify(parsed, null, 2),
        hierarchicalData,
        structuredData: hierarchicalData,
        rawBase64,
        parserEngine: 'json-native (client)',
        processingResult: { success: true, method: 'json' },
      };
    } catch {
      // Fallback to text parsing
    }
  }

  const clean = cleanTextForSections(raw);
  const hierarchicalData = parseTextToSections(clean);
  return {
    id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name: file.name,
    filename: file.name,
    type: 'text',
    mimeType: file.type || 'text/plain',
    size: file.size,
    processed: true,
    extractedText: clean,
    hierarchicalData,
    structuredData: hierarchicalData,
    rawBase64,
    parserEngine: 'utf8-text-sections (client)',
    processingResult: { success: Boolean(clean), method: 'text' },
  };
}

class ClaraAttachmentService {
  /**
   * Processes selected files into Claraverse structured JSON payloads.
   * Excel/CSV/TXT/JSON are extracted locally in browser; Word (.docx/.doc) and PDF (.pdf)
   * are extracted cleanly via the backend Claraverse extractor (mammoth, word-extractor, pdfjs-dist).
   */
  public async processFileAttachments(files: File[]): Promise<{ attachments: ClaraAttachmentPayload[]; errors: string[] }> {
    const attachments: ClaraAttachmentPayload[] = [];
    const errors: string[] = [];
    const serverFiles: Array<{ name: string; filename: string; mimeType: string; base64Content: string }> = [];

    for (const file of files) {
      const type = detectFileType(file.name, file.type);
      try {
        if (type === 'excel') {
          attachments.push(await extractExcelClient(file));
        } else if (type === 'text' || type === 'json') {
          attachments.push(await extractTextOrJsonClient(file, type));
        } else {
          // Binary documents (.docx, .doc, .rtf, .pdf) MUST be read as ArrayBuffer -> base64 (never file.text()!)
          const arrayBuffer = await file.arrayBuffer();
          const base64Content = arrayBufferToBase64(arrayBuffer);
          serverFiles.push({
            name: file.name,
            filename: file.name,
            mimeType: file.type,
            base64Content,
          });
        }
      } catch (err) {
        errors.push(`${file.name}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    if (serverFiles.length > 0) {
      try {
        const res = await chatApi.extractAttachments(serverFiles);
        if (Array.isArray(res.attachments)) {
          const enriched = res.attachments.map((att, idx) => {
            const matchedSource = serverFiles.find((sf) => sf.filename === (att.filename || att.name)) || serverFiles[idx];
            if (matchedSource && matchedSource.base64Content.length <= 4 * 1024 * 1024) {
              return { ...att, rawBase64: matchedSource.base64Content };
            }
            return att;
          });
          attachments.push(...enriched);
        }
      } catch (err) {
        errors.push(`Extraction serveur Word/PDF impossible: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    return { attachments, errors };
  }

  /**
   * Formats user message + extracted attachments into the exact Claraverse JSON array expected by n8n:
   * [{ User_message: [...] }, { "doc.docx": {...} }, { "sheet.xlsx": [{ "onglet_1 - table 1": [...] }] }]
   */
  public formatDataForN8nStructured(userMessage: string, attachments: ClaraAttachmentPayload[]): Array<Record<string, unknown>> {
    const result: Array<Record<string, unknown>> = [];
    const userMsgItems: Array<Record<string, string | number>> = [];
    const keyValueRegex = /\[([^\]]+)\]\s*[=:]\s*([^[\n]*)/g;
    let kvMatch: RegExpExecArray | null;

    while ((kvMatch = keyValueRegex.exec(userMessage)) !== null) {
      const key = `[${kvMatch[1].trim()}]`;
      const rawVal = kvMatch[2].trim();
      userMsgItems.push({ [key]: /^\d+$/.test(rawVal) ? Number.parseInt(rawVal, 10) : rawVal });
    }
    if (userMsgItems.length === 0 && userMessage.trim()) {
      userMsgItems.push({ '[Message]': userMessage.trim() });
    }
    if (userMsgItems.length > 0) {
      result.push({ User_message: userMsgItems });
    }

    for (const att of attachments) {
      const fileName = att.filename || att.name;
      if (att.type === 'excel') {
        if (att.tables && att.tables.length > 0) {
          result.push({ [fileName]: att.tables });
        } else if (att.sheets && Object.keys(att.sheets).length > 0) {
          const tables = Object.values(att.sheets).map((rows, idx) => ({ [`onglet_${idx + 1} - table 1`]: rows }));
          result.push({ [fileName]: tables });
        } else {
          result.push({
            [fileName]: [{ 'onglet_1 - table 1': [{ Info: att.extractedText || `Fichier Excel ${fileName}` }] }],
          });
        }
      } else if (att.hierarchicalData && Object.keys(att.hierarchicalData).length > 0) {
        result.push({ [fileName]: att.hierarchicalData });
      } else if (att.extractedText) {
        result.push({ [fileName]: parseTextToSections(att.extractedText) });
      }
    }

    return result;
  }
}

export const claraAttachmentService = new ClaraAttachmentService();
