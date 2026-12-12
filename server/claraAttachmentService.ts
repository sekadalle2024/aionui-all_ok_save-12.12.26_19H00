import { createRequire } from 'node:module';
import * as CFB from 'cfb';
import JSZip from 'jszip';
import * as mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import type { ParsedBaseTable } from '../src/client/utils/missionStepsFormatData';
import { parseDocFileToMissionTables } from './docMissionStepParser';
import { decodeEntities, extractStructuredHtmlTables, extractStructuredWordXmlTables, stripHtmlCellText } from './tableSpanExtractor';

const require = createRequire(import.meta.url);
const WordExtractor = require('word-extractor') as new () => {
  extract: (input: Buffer | string) => Promise<{
    getBody: (options?: { includeFootnotes?: boolean; includeEndnotes?: boolean }) => string;
    getHeaders: (options?: { includeFootnotes?: boolean }) => string;
  }>;
};

export type ClaraverseAttachmentType = 'excel' | 'word' | 'pdf' | 'text' | 'json';

export type ClaraverseExcelTableBlock = Record<string, Record<string, unknown>[]>;

export interface ClaraverseProcessingResult {
  success: boolean;
  method: string;
  error?: string;
}

export interface ClaraverseProcessedAttachment {
  id: string;
  name: string;
  filename: string;
  type: ClaraverseAttachmentType;
  mimeType: string;
  size: number;
  processed: boolean;
  extractedText: string;
  hierarchicalData?: Record<string, unknown>;
  structuredData?: Record<string, unknown>;
  tables?: ClaraverseExcelTableBlock[];
  sheets?: Record<string, Record<string, unknown>[]>;
  tableCount?: number;
  pageCount?: number;
  rawBase64?: string;
  parserEngine: string;
  processingResult: ClaraverseProcessingResult;
}

export interface RawIncomingAttachmentInput {
  id?: string;
  name?: string;
  filename?: string;
  type?: ClaraverseAttachmentType | string;
  mimeType?: string;
  size?: number;
  base64Content?: string;
  rawBase64?: string;
  textContent?: string;
  content?: unknown;
  processed?: boolean;
  extractedText?: string;
  hierarchicalData?: Record<string, unknown>;
  structuredData?: Record<string, unknown>;
  tables?: ClaraverseExcelTableBlock[];
  sheets?: Record<string, Record<string, unknown>[]>;
  tableCount?: number;
  pageCount?: number;
  parserEngine?: string;
  processingResult?: ClaraverseProcessingResult;
}

export interface ClaraverseN8nPayload {
  data: Array<Record<string, unknown>>;
  question: string;
  attachments: Array<Record<string, unknown>>;
}

/**
 * Detects raw binary file signatures or corrupted binary text (e.g. from File.text() on .docx/.doc/.pdf).
 */
export function containsBinaryGarbage(value: string): boolean {
  if (!value) return false;
  const head = value.slice(0, 64);
  if (head.startsWith('PK\u0003\u0004') || head.startsWith('PK\x03\x04')) return true;
  if (head.startsWith('%PDF-')) return true;
  if (head.startsWith('\xD0\xCF\x11\xE0') || head.startsWith('\u00d0\u00cf\u0011\u00e0')) return true;

  const sample = value.slice(0, 4000);
  let controlOrReplacementCount = 0;
  for (let i = 0; i < sample.length; i++) {
    const code = sample.charCodeAt(i);
    if (code === 0 || code === 0xfffd || (code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d)) {
      controlOrReplacementCount++;
    }
  }
  return controlOrReplacementCount > Math.max(8, sample.length * 0.04);
}

function detectAttachmentType(fileName: string, mimeType = '', buffer?: Buffer): ClaraverseAttachmentType {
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

  if (buffer && buffer.length >= 4) {
    if (buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46) {
      return 'pdf';
    }
  }

  return 'text';
}

function cleanTextForSections(rawText: string): string {
  return rawText
    .replace(/\u00a0/g, ' ')
    .replace(/\r/g, '')
    .replace(/📄 Contenu extrait du document (?:Word|PDF|Excel):.*?\n+/g, '')
    .replace(/---\s*Page\s*(?:Break|\d+)\s*---/gi, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function addSectionValue(target: Record<string, unknown>, rawKey: string, value: unknown): void {
  const baseKey = rawKey.trim() || 'section';
  let key = baseKey;
  let suffix = 2;
  while (Object.prototype.hasOwnProperty.call(target, key)) {
    key = `${baseKey} (${suffix})`;
    suffix++;
  }
  target[key] = value;
}

function tableToRowObjects(table: ParsedBaseTable): Record<string, string>[] {
  const headers = table.headers.map((h, idx) => h.trim() || `Colonne ${idx + 1}`);
  return table.rows.map((row) => {
    const obj: Record<string, string> = {};
    headers.forEach((header, idx) => {
      obj[header] = (row[idx] ?? '').trim();
    });
    return obj;
  });
}

/**
 * Parses extracted plain text into Claraverse hierarchical JSON sections matching n8n Code integrate14.
 */
export function parseTextToHierarchicalSections(text: string): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  const cleanText = cleanTextForSections(text);
  if (!cleanText) return result;

  const lines = cleanText.split('\n');
  const headingLineRegex = /^(?:((?:I{1,3}|IV|V|VI{0,3}|IX|X)\.\s+.+)|(\d+(?:\.\d+){0,2}\.\s+[^:\n]{2,100})|(\d+(?:\.\d+){1,2}\s+[^:\n]{2,100})|(#{1,4}\s+.+))$/;

  let currentHeading: string | null = null;
  let currentBuffer: string[] = [];
  let foundAnyHeading = false;
  let orphanParagraphCount = 0;

  const flushSection = () => {
    const body = currentBuffer.join('\n').trim();
    if (!body && !currentHeading) return;
    if (currentHeading) {
      addSectionValue(result, currentHeading, body || '');
    } else if (body) {
      const paragraphs = body
        .split(/\n\n+/)
        .map((p) => p.trim())
        .filter(Boolean);
      for (const p of paragraphs) {
        orphanParagraphCount++;
        addSectionValue(result, `paragraphe_${orphanParagraphCount}`, p);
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

    const headingMatch = line.match(headingLineRegex);
    if (headingMatch && line.length <= 120) {
      flushSection();
      currentHeading = line.replace(/^#{1,4}\s+/, '').trim();
      foundAnyHeading = true;
      continue;
    }

    currentBuffer.push(line);
  }
  flushSection();

  if (foundAnyHeading && Object.keys(result).length > 0) {
    return result;
  }

  // Fallback 1: FRAP / audit field headers (Destinataire, Objet, Observation, Cause, Risque, Recommandation...)
  const frapResult: Record<string, unknown> = {};
  const frapHeaders = ['Destinataire', 'Objet', 'Titre', 'Libellé', 'Observation', 'Faits', 'Constats', 'Cause', 'Risque', 'Conséquence', 'Recommandation', 'Contenu', 'Conclusion'];
  const headerUnion = frapHeaders.map((h) => `${h}\\s*[:\\n]`).join('|');
  let sectionIdx = 1;
  let foundFrap = false;

  for (const header of frapHeaders) {
    const regex = new RegExp(`(?:^|\\n)\\s*${header}\\s*[:\\n]\\s*([\\s\\S]*?)(?=\\n\\s*(?:${headerUnion})|$)`, 'i');
    const m = cleanText.match(regex);
    if (m && m[1].trim()) {
      addSectionValue(frapResult, `${sectionIdx}. ${header}`, m[1].trim());
      sectionIdx++;
      foundFrap = true;
    }
  }

  if (foundFrap && Object.keys(frapResult).length > 0) {
    return frapResult;
  }

  // Fallback 2: Split paragraphs
  const paragraphResult: Record<string, unknown> = {};
  const paragraphs = cleanText
    .split(/\n\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (paragraphs.length > 0) {
    paragraphs.forEach((para, idx) => {
      paragraphResult[`paragraphe_${idx + 1}`] = para;
    });
  } else {
    paragraphResult['paragraphe_1'] = cleanText;
  }
  return paragraphResult;
}

/**
 * Extracts hierarchical sections AND tables in document order from Mammoth HTML output.
 */
function parseMammothHtmlToHierarchy(html: string): { hierarchicalData: Record<string, unknown>; extractedText: string; tableCount: number } {
  const hierarchicalData: Record<string, unknown> = {};
  const textBlocks: string[] = [];
  const extractedTables = extractStructuredHtmlTables(html, 'word-tbl');

  const htmlWithTablePlaceholders = html.replace(/<table\b[\s\S]*?<\/table>/gi, (tableMatch, offset) => {
    const tablesBefore = html.slice(0, offset).match(/<table\b/gi)?.length || 0;
    return `<p>__CLARA_TABLE_TOKEN_${tablesBefore}__</p>`;
  });

  const blockRegex = /<(h[1-6]|p|li)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let currentHeading: string | null = null;
  let currentLines: string[] = [];
  let paraCounter = 0;
  let tableCounter = 0;

  const flushParagraphBuffer = () => {
    const content = currentLines.join('\n').trim();
    currentLines = [];
    if (!content) return;
    if (currentHeading) {
      addSectionValue(hierarchicalData, currentHeading, content);
      currentHeading = null;
    } else {
      paraCounter++;
      addSectionValue(hierarchicalData, `paragraphe_${paraCounter}`, content);
    }
  };

  let match: RegExpExecArray | null;
  while ((match = blockRegex.exec(htmlWithTablePlaceholders)) !== null) {
    const tag = match[1].toLowerCase();
    const innerText = stripHtmlCellText(match[2]);
    if (!innerText) continue;

    const tokenMatch = innerText.match(/^__CLARA_TABLE_TOKEN_(\d+)__$/);
    if (tokenMatch) {
      flushParagraphBuffer();
      const idx = Number.parseInt(tokenMatch[1], 10);
      const parsedTable = extractedTables[idx];
      if (parsedTable) {
        tableCounter++;
        const rows = tableToRowObjects(parsedTable);
        addSectionValue(hierarchicalData, `table_${tableCounter}`, rows);
        textBlocks.push(`[Tableau ${tableCounter}: ${parsedTable.headers.join(' | ')} (${rows.length} ligne(s))]`);
      }
      continue;
    }

    if (tag.startsWith('h')) {
      flushParagraphBuffer();
      currentHeading = innerText;
      textBlocks.push(innerText);
      continue;
    }

    const formattedLine = tag === 'li' ? `• ${innerText}` : innerText;
    currentLines.push(formattedLine);
    textBlocks.push(formattedLine);
  }

  flushParagraphBuffer();

  // If Mammoth returned mostly unheaded paragraphs with numbered prefixes like "1. Titre", refine sections
  const keys = Object.keys(hierarchicalData);
  const onlyParagraphs = keys.length > 0 && keys.every((k) => k.startsWith('paragraphe_'));
  if (onlyParagraphs) {
    const combinedText = keys.map((k) => String(hierarchicalData[k])).join('\n\n');
    const refined = parseTextToHierarchicalSections(combinedText);
    if (Object.keys(refined).length > 0) {
      return {
        hierarchicalData: refined,
        extractedText: textBlocks.join('\n\n').trim() || cleanTextForSections(stripHtmlCellText(html)),
        tableCount: tableCounter,
      };
    }
  }

  return {
    hierarchicalData,
    extractedText: textBlocks.join('\n\n').trim() || cleanTextForSections(stripHtmlCellText(html)),
    tableCount: tableCounter,
  };
}

function normalizeSpreadsheetCell(cell: unknown): string | number | boolean | null {
  if (cell === null || cell === undefined) return '';
  if (cell instanceof Date) {
    return Number.isNaN(cell.getTime()) ? '' : cell.toISOString().slice(0, 10);
  }
  if (typeof cell === 'number' || typeof cell === 'boolean') {
    return cell;
  }
  return String(cell).replace(/\r/g, '').trim();
}

function convertMatrixBlockToRowObjects(rows: unknown[][]): Record<string, unknown>[] {
  if (rows.length === 0) return [];
  const normalizedRows = rows.map((row) => row.map(normalizeSpreadsheetCell));
  const maxCols = normalizedRows.reduce((max, row) => Math.max(max, row.length), 0);
  if (maxCols === 0) return [];

  const headerRow = normalizedRows[0];
  const headers = Array.from({ length: maxCols }, (_, colIdx) => {
    const raw = headerRow[colIdx];
    const label = raw === null || raw === undefined ? '' : String(raw).trim();
    return label || `Colonne ${colIdx + 1}`;
  });

  if (normalizedRows.length === 1) {
    const singleObj: Record<string, unknown> = {};
    headers.forEach((h, i) => {
      singleObj[h] = headerRow[i] ?? '';
    });
    return [singleObj];
  }

  const dataRows: Record<string, unknown>[] = [];
  for (let r = 1; r < normalizedRows.length; r++) {
    const row = normalizedRows[r];
    const hasValue = row.some((c) => c !== '' && c !== null && c !== undefined);
    if (!hasValue) continue;
    const obj: Record<string, unknown> = {};
    headers.forEach((header, c) => {
      obj[header] = row[c] ?? '';
    });
    dataRows.push(obj);
  }
  return dataRows;
}

function extractExcelOrCsvBuffer(buffer: Buffer, fileName: string, mimeType: string): ClaraverseProcessedAttachment {
  const isCsv = /\.csv$/i.test(fileName) || mimeType.toLowerCase().includes('csv');
  let workbook: XLSX.WorkBook;

  if (isCsv) {
    let csvText = buffer.toString('utf8').replace(/^\uFEFF/, '');
    if (csvText.includes('\uFFFD')) {
      csvText = buffer.toString('latin1');
    }
    const firstLine = csvText.split(/\r?\n/, 1)[0] || '';
    const semiCount = (firstLine.match(/;/g) || []).length;
    const commaCount = (firstLine.match(/,/g) || []).length;
    workbook = XLSX.read(csvText, {
      type: 'string',
      FS: semiCount > commaCount ? ';' : ',',
      cellDates: true,
    });
  } else {
    workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });
  }

  const tables: ClaraverseExcelTableBlock[] = [];
  const sheets: Record<string, Record<string, unknown>[]> = {};
  const textParts: string[] = [];

  workbook.SheetNames.forEach((sheetName, sheetIdx) => {
    const worksheet = workbook.Sheets[sheetName];
    if (!worksheet) return;

    const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, { header: 1, defval: '' });
    // Split contiguous non-empty row blocks separated by blank rows into distinct tables
    const blocks: unknown[][][] = [];
    let currentBlock: unknown[][] = [];

    for (const rawRow of matrix) {
      const hasData = Array.isArray(rawRow) && rawRow.some((cell) => normalizeSpreadsheetCell(cell) !== '');
      if (hasData) {
        currentBlock.push(rawRow);
      } else if (currentBlock.length > 0) {
        blocks.push(currentBlock);
        currentBlock = [];
      }
    }
    if (currentBlock.length > 0) {
      blocks.push(currentBlock);
    }

    const sheetRowObjects: Record<string, unknown>[] = [];
    let tableIdxInSheet = 0;

    for (const block of blocks) {
      const rowObjs = convertMatrixBlockToRowObjects(block);
      if (rowObjs.length === 0) continue;
      tableIdxInSheet++;
      const claraverseTableKey = `onglet_${sheetIdx + 1} - table ${tableIdxInSheet}`;
      tables.push({ [claraverseTableKey]: rowObjs });
      sheetRowObjects.push(...rowObjs);
    }

    if (sheetRowObjects.length > 0) {
      sheets[sheetName] = sheetRowObjects;
      textParts.push(`Feuille "${sheetName}" (${sheetRowObjects.length} ligne(s), ${tableIdxInSheet} tableau(x))`);
    }
  });

  const hierarchicalData: Record<string, unknown> = {};
  tables.forEach((tblBlock) => {
    const key = Object.keys(tblBlock)[0];
    if (key) {
      hierarchicalData[key] = tblBlock[key];
    }
  });

  return {
    id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name: fileName,
    filename: fileName,
    type: 'excel',
    mimeType: mimeType || (isCsv ? 'text/csv' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'),
    size: buffer.length,
    processed: true,
    extractedText: textParts.join('\n') || `Fichier Excel ${fileName} (${tables.length} tableau(x))`,
    hierarchicalData,
    structuredData: hierarchicalData,
    tables,
    sheets,
    tableCount: tables.length,
    parserEngine: isCsv ? 'xlsx (csv structured)' : 'xlsx (Claraverse multi-table)',
    processingResult: {
      success: tables.length > 0,
      method: 'claraverse-excel',
      error: tables.length === 0 ? `Aucune donnée tabulaire détectée dans ${fileName}` : undefined,
    },
  };
}

async function extractWordBuffer(buffer: Buffer, fileName: string, mimeType: string): Promise<ClaraverseProcessedAttachment> {
  const isZipPk = buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
  const isOle2 = buffer.length >= 8 && buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0;

  let hierarchicalData: Record<string, unknown> = {};
  let extractedText = '';
  let tableCount = 0;
  let parserEngine = 'word-unknown';

  if (isZipPk) {
    // DOCX (OOXML ZIP) -> Mammoth HTML + Raw Text + JSZip fallback
    try {
      const htmlRes = await mammoth.convertToHtml({ buffer });
      const parsedHtml = parseMammothHtmlToHierarchy(htmlRes.value);
      hierarchicalData = parsedHtml.hierarchicalData;
      extractedText = parsedHtml.extractedText;
      tableCount = parsedHtml.tableCount;
      parserEngine = 'mammoth (docx html + tables)';

      if (!extractedText.trim()) {
        const rawRes = await mammoth.extractRawText({ buffer });
        extractedText = cleanTextForSections(rawRes.value);
        hierarchicalData = parseTextToHierarchicalSections(extractedText);
        parserEngine = 'mammoth (docx rawText)';
      }
    } catch {
      // Fallback: inspect word/document.xml directly via JSZip
      const zip = await JSZip.loadAsync(buffer);
      const docXmlFile = zip.file('word/document.xml');
      if (docXmlFile) {
        const docXml = await docXmlFile.async('string');
        const xmlTables = extractStructuredWordXmlTables(docXml, 'word-xml-tbl');
        const strippedText = cleanTextForSections(
          decodeEntities(
            docXml
              .replace(/<w:p\b[^>]*>/gi, '\n')
              .replace(/<w:tab\b[^>]*\/>/gi, '\t')
              .replace(/<[^>]+>/g, '')
          )
        );
        extractedText = strippedText;
        hierarchicalData = parseTextToHierarchicalSections(strippedText);
        xmlTables.forEach((tbl, idx) => {
          tableCount++;
          addSectionValue(hierarchicalData, `table_${idx + 1}`, tableToRowObjects(tbl));
        });
        parserEngine = 'jszip (word/document.xml fallback)';
      }
    }
  } else if (isOle2) {
    // Legacy binary .doc (OLE2 CFB) -> word-extractor
    CFB.read(buffer, { type: 'buffer' });
    const extractor = new WordExtractor();
    const extracted = await extractor.extract(buffer);
    const headersText = cleanTextForSections(extracted.getHeaders({ includeFootnotes: false }) || '');
    const bodyText = cleanTextForSections(extracted.getBody({ includeFootnotes: false, includeEndnotes: false }) || '');
    extractedText = [headersText, bodyText].filter(Boolean).join('\n\n');
    hierarchicalData = parseTextToHierarchicalSections(extractedText);

    try {
      const parsedTables = await parseDocFileToMissionTables(buffer, fileName);
      parsedTables.tables.forEach((tbl, idx) => {
        tableCount++;
        addSectionValue(hierarchicalData, `table_${idx + 1}`, tableToRowObjects(tbl));
      });
    } catch {
      // Document may legitimately have no tables, only prose
    }
    parserEngine = 'word-extractor + cfb (OLE2 .doc)';
  } else {
    // Word HTML/MHTML, Word 2003 XML, or RTF disguised as .doc
    const rawUtf8 = buffer.toString('utf8');
    const trimmedLower = rawUtf8.slice(0, 4096).trim().toLowerCase();

    if (trimmedLower.includes('<html') || trimmedLower.includes('<!doctype') || rawUtf8.toLowerCase().includes('<body')) {
      const htmlParsed = parseMammothHtmlToHierarchy(rawUtf8);
      hierarchicalData = htmlParsed.hierarchicalData;
      extractedText = htmlParsed.extractedText;
      tableCount = htmlParsed.tableCount;
      parserEngine = 'html-doc parser';
    } else if (rawUtf8.includes('<w:t') || rawUtf8.includes('<w:tbl')) {
      const xmlTables = extractStructuredWordXmlTables(rawUtf8, 'wordxml-tbl');
      extractedText = cleanTextForSections(decodeEntities(rawUtf8.replace(/<w:p\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, '')));
      hierarchicalData = parseTextToHierarchicalSections(extractedText);
      xmlTables.forEach((tbl, idx) => {
        tableCount++;
        addSectionValue(hierarchicalData, `table_${idx + 1}`, tableToRowObjects(tbl));
      });
      parserEngine = 'word2003-xml parser';
    } else if (trimmedLower.startsWith('{\\rtf')) {
      const decodedRtf = rawUtf8
        .replace(/\\par\b/g, '\n')
        .replace(/\\line\b/g, '\n')
        .replace(/\\tab\b/g, '\t')
        .replace(/\\'([0-9a-fA-F]{2})/g, (_m, hex) => Buffer.from(hex, 'hex').toString('latin1'))
        .replace(/\\u(-?\d+)\??/g, (_m, codeStr) => {
          const code = Number.parseInt(codeStr, 10);
          return code >= 0 ? String.fromCharCode(code) : String.fromCharCode(65536 + code);
        })
        .replace(/\\[a-zA-Z]+-?\d* ?/g, '')
        .replace(/[{}]/g, '');
      extractedText = cleanTextForSections(decodedRtf);
      hierarchicalData = parseTextToHierarchicalSections(extractedText);
      try {
        const parsedTables = await parseDocFileToMissionTables(buffer, fileName);
        parsedTables.tables.forEach((tbl, idx) => {
          tableCount++;
          addSectionValue(hierarchicalData, `table_${idx + 1}`, tableToRowObjects(tbl));
        });
      } catch {
        // Ignore if RTF contains prose only
      }
      parserEngine = 'rtf-doc parser';
    } else if (!containsBinaryGarbage(rawUtf8)) {
      extractedText = cleanTextForSections(rawUtf8);
      hierarchicalData = parseTextToHierarchicalSections(extractedText);
      parserEngine = 'plain-text word fallback';
    }
  }

  return {
    id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name: fileName,
    filename: fileName,
    type: 'word',
    mimeType: mimeType || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    size: buffer.length,
    processed: true,
    extractedText,
    hierarchicalData,
    structuredData: hierarchicalData,
    tableCount,
    parserEngine,
    processingResult: {
      success: Boolean(extractedText.trim() || Object.keys(hierarchicalData).length > 0),
      method: parserEngine,
      error: !extractedText.trim() && Object.keys(hierarchicalData).length === 0 ? `Aucun texte lisible extrait de ${fileName}` : undefined,
    },
  };
}

interface PdfTextItemLike {
  str?: string;
  transform?: number[];
  width?: number;
  hasEOL?: boolean;
}

async function extractPdfBuffer(buffer: Buffer, fileName: string, mimeType: string): Promise<ClaraverseProcessedAttachment> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    verbosity: 0,
    useSystemFonts: true,
  });

  const pdfDoc = await loadingTask.promise;
  const pageCount = pdfDoc.numPages;
  const pageTexts: string[] = [];

  try {
    for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const textContent = await page.getTextContent();
      const rawItems = (textContent.items || []) as PdfTextItemLike[];

      // Reconstruct lines by grouping items with similar Y coordinate (transform[5])
      const linesMap: Array<{ y: number; items: Array<{ x: number; text: string }> }> = [];
      for (const item of rawItems) {
        const str = typeof item.str === 'string' ? item.str : '';
        if (!str.trim() && !item.hasEOL) continue;
        const x = Array.isArray(item.transform) && typeof item.transform[4] === 'number' ? item.transform[4] : 0;
        const y = Array.isArray(item.transform) && typeof item.transform[5] === 'number' ? item.transform[5] : 0;

        let lineEntry = linesMap.find((entry) => Math.abs(entry.y - y) <= 3);
        if (!lineEntry) {
          lineEntry = { y, items: [] };
          linesMap.push(lineEntry);
        }
        if (str.trim()) {
          lineEntry.items.push({ x, text: str });
        }
      }

      // Sort top-to-bottom (higher Y first in PDF coordinate space)
      linesMap.sort((a, b) => b.y - a.y);

      const pageLines = linesMap
        .map((line) => {
          line.items.sort((a, b) => a.x - b.x);
          return line.items
            .map((it) => it.text)
            .join(' ')
            .replace(/\s{2,}/g, ' ')
            .trim();
        })
        .filter(Boolean);

      if (pageLines.length > 0) {
        pageTexts.push(pageLines.join('\n'));
      }
    }
  } finally {
    await pdfDoc.cleanup();
    await loadingTask.destroy();
  }

  const extractedText = cleanTextForSections(pageTexts.join('\n\n'));
  const hierarchicalData = parseTextToHierarchicalSections(extractedText);

  return {
    id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name: fileName,
    filename: fileName,
    type: 'pdf',
    mimeType: mimeType || 'application/pdf',
    size: buffer.length,
    processed: true,
    extractedText,
    hierarchicalData,
    structuredData: hierarchicalData,
    pageCount,
    parserEngine: 'pdfjs-dist (Claraverse PDF)',
    processingResult: {
      success: Boolean(extractedText.trim()),
      method: 'pdfjs-dist',
      error: !extractedText.trim() ? `Aucun texte sélectionnable trouvé dans ${fileName} (PDF scanné/image ?)` : undefined,
    },
  };
}

function extractTextOrJsonBuffer(buffer: Buffer, fileName: string, mimeType: string, type: 'text' | 'json'): ClaraverseProcessedAttachment {
  let rawText = buffer.toString('utf8').replace(/^\uFEFF/, '');
  if (rawText.includes('\uFFFD')) {
    rawText = buffer.toString('latin1');
  }

  if (type === 'json') {
    try {
      const parsed = JSON.parse(rawText) as unknown;
      const hierarchicalData: Record<string, unknown> = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : { items: parsed };
      return {
        id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        name: fileName,
        filename: fileName,
        type: 'json',
        mimeType: mimeType || 'application/json',
        size: buffer.length,
        processed: true,
        extractedText: JSON.stringify(parsed, null, 2),
        hierarchicalData,
        structuredData: hierarchicalData,
        parserEngine: 'json-native',
        processingResult: { success: true, method: 'json' },
      };
    } catch {
      // Fallback to text parsing if JSON is malformed
    }
  }

  const clean = cleanTextForSections(rawText);
  const hierarchicalData = parseTextToHierarchicalSections(clean);
  return {
    id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    name: fileName,
    filename: fileName,
    type: 'text',
    mimeType: mimeType || 'text/plain',
    size: buffer.length,
    processed: true,
    extractedText: clean,
    hierarchicalData,
    structuredData: hierarchicalData,
    parserEngine: 'utf8-text-sections',
    processingResult: { success: Boolean(clean.trim()), method: 'text' },
  };
}

/**
 * Extracts any uploaded document Buffer into clean Claraverse JSON structure.
 */
export async function extractAttachmentFromBuffer(buffer: Buffer, fileName: string, mimeType = ''): Promise<ClaraverseProcessedAttachment> {
  const safeName = fileName.trim() || 'document';
  const type = detectAttachmentType(safeName, mimeType, buffer);

  if (type === 'excel') {
    return extractExcelOrCsvBuffer(buffer, safeName, mimeType);
  }
  if (type === 'word') {
    return await extractWordBuffer(buffer, safeName, mimeType);
  }
  if (type === 'pdf') {
    return await extractPdfBuffer(buffer, safeName, mimeType);
  }
  return extractTextOrJsonBuffer(buffer, safeName, mimeType, type);
}

/**
 * Sanitizes and completes raw attachment payloads received by /api/conversations/:id/send.
 * Ensures NO raw binary (PK\x03\x04, OLE2, %PDF-) is ever forwarded to n8n.
 */
export async function ensureProcessedAttachments(rawAttachments: unknown[]): Promise<ClaraverseProcessedAttachment[]> {
  const results: ClaraverseProcessedAttachment[] = [];

  for (const item of rawAttachments) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as RawIncomingAttachmentInput;
    const fileName = String(raw.filename || raw.name || 'document').trim() || 'document';
    const mimeType = String(raw.mimeType || '');

    // Case 1: Base64 payload sent by client -> run full server extraction
    if (typeof raw.base64Content === 'string' && raw.base64Content.trim()) {
      const cleanBase64 = raw.base64Content.replace(/^data:[^;]+;base64,/, '');
      const buffer = Buffer.from(cleanBase64, 'base64');
      results.push(await extractAttachmentFromBuffer(buffer, fileName, mimeType));
      continue;
    }

    // Case 2: Already cleanly processed Claraverse attachment (verify no binary garbage leaked in!)
    if (raw.processed && raw.hierarchicalData && typeof raw.hierarchicalData === 'object') {
      const serializedCheck = JSON.stringify(raw.hierarchicalData).slice(0, 4000);
      if (!containsBinaryGarbage(serializedCheck) && !containsBinaryGarbage(raw.extractedText || '')) {
        results.push({
          id: raw.id || `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          name: fileName,
          filename: fileName,
          type: (raw.type as ClaraverseAttachmentType) || detectAttachmentType(fileName, mimeType),
          mimeType,
          size: typeof raw.size === 'number' ? raw.size : 0,
          processed: true,
          extractedText: raw.extractedText || '',
          hierarchicalData: raw.hierarchicalData,
          structuredData: raw.structuredData || raw.hierarchicalData,
          tables: raw.tables,
          sheets: raw.sheets,
          tableCount: raw.tableCount,
          pageCount: raw.pageCount,
          rawBase64: typeof raw.rawBase64 === 'string' && raw.rawBase64.length <= 3 * 1024 * 1024 ? raw.rawBase64 : undefined,
          parserEngine: raw.parserEngine || 'claraverse-client',
          processingResult: raw.processingResult || { success: true, method: 'pre-extracted' },
        });
        continue;
      }
    }

    // Case 3: Legacy { name, content } payload
    const content = raw.content !== undefined ? raw.content : raw.textContent;
    if (typeof content === 'string') {
      if (containsBinaryGarbage(content)) {
        // Recover latin1 binary if a caller mistakenly read binary via text; prefer clean diagnostic otherwise
        const recoveredBuffer = Buffer.from(content, 'latin1');
        const isValidBinary = (recoveredBuffer[0] === 0x50 && recoveredBuffer[1] === 0x4b) || (recoveredBuffer[0] === 0x25 && recoveredBuffer[1] === 0x50 && recoveredBuffer[2] === 0x44) || (recoveredBuffer[0] === 0xd0 && recoveredBuffer[1] === 0xcf);
        if (isValidBinary && !content.includes('\uFFFD')) {
          results.push(await extractAttachmentFromBuffer(recoveredBuffer, fileName, mimeType));
          continue;
        }
        throw new Error(`Le fichier « ${fileName} » contient des données binaires non extraites. Veuillez le re-sélectionner depuis l'interface E-audit.`);
      }
      results.push(await extractAttachmentFromBuffer(Buffer.from(content, 'utf8'), fileName, mimeType));
      continue;
    }

    if (content && typeof content === 'object' && !Array.isArray(content)) {
      const sheetsObj = content as Record<string, unknown>;
      const tables: ClaraverseExcelTableBlock[] = [];
      const sheets: Record<string, Record<string, unknown>[]> = {};
      const sheetNames = Object.keys(sheetsObj);

      sheetNames.forEach((sheetName, idx) => {
        const val = sheetsObj[sheetName];
        if (Array.isArray(val)) {
          const rows = val.filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'));
          sheets[sheetName] = rows;
          tables.push({ [`onglet_${idx + 1} - table 1`]: rows });
        }
      });

      const isExcelLike = detectAttachmentType(fileName, mimeType) === 'excel' || tables.length > 0;
      const hierarchicalData: Record<string, unknown> = {};
      tables.forEach((t) => {
        const k = Object.keys(t)[0];
        if (k) hierarchicalData[k] = t[k];
      });

      results.push({
        id: raw.id || `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        name: fileName,
        filename: fileName,
        type: isExcelLike ? 'excel' : 'json',
        mimeType,
        size: typeof raw.size === 'number' ? raw.size : 0,
        processed: true,
        extractedText: isExcelLike ? `Feuilles Excel (${sheetNames.join(', ')})` : JSON.stringify(content, null, 2),
        hierarchicalData: isExcelLike ? hierarchicalData : sheetsObj,
        structuredData: isExcelLike ? hierarchicalData : sheetsObj,
        tables: isExcelLike ? tables : undefined,
        sheets: isExcelLike ? sheets : undefined,
        tableCount: tables.length,
        parserEngine: 'structured-object',
        processingResult: { success: true, method: 'object' },
      });
    }
  }

  return results;
}

/**
 * Parses "[Key] = Value" / "[Key]: Value" directives from userMessage into Claraverse User_message items.
 */
export function parseUserMessageToVariables(userMessage: string): Array<Record<string, string | number>> {
  const items: Array<Record<string, string | number>> = [];
  const keyValueRegex = /\[([^\]]+)\]\s*[=:]\s*([^[\n]*)/g;
  let match: RegExpExecArray | null;

  while ((match = keyValueRegex.exec(userMessage)) !== null) {
    const key = `[${match[1].trim()}]`;
    const rawVal = match[2].trim();
    const coerced: string | number = /^\d+$/.test(rawVal) ? Number.parseInt(rawVal, 10) : rawVal;
    items.push({ [key]: coerced });
  }

  if (items.length === 0 && userMessage.trim()) {
    items.push({ '[Message]': userMessage.trim() });
  }
  return items;
}

/**
 * Formats user message and extracted attachments into Claraverse's structured JSON array:
 * [{ User_message: [...] }, { "file.docx": {...} }, { "file.xlsx": [{ "onglet_1 - table 1": [...] }] }]
 */
export function formatDataForN8nStructured(userMessage: string, attachments: ClaraverseProcessedAttachment[]): Array<Record<string, unknown>> {
  const result: Array<Record<string, unknown>> = [];
  const userMessageItems = parseUserMessageToVariables(userMessage);
  if (userMessageItems.length > 0) {
    result.push({ User_message: userMessageItems });
  }

  for (const att of attachments) {
    const fileName = att.filename || att.name;
    if (att.type === 'excel') {
      if (att.tables && att.tables.length > 0) {
        result.push({ [fileName]: att.tables });
      } else if (att.sheets && Object.keys(att.sheets).length > 0) {
        const formattedTables: ClaraverseExcelTableBlock[] = Object.values(att.sheets).map((rows, idx) => ({
          [`onglet_${idx + 1} - table 1`]: rows,
        }));
        result.push({ [fileName]: formattedTables });
      } else {
        result.push({
          [fileName]: [{ 'onglet_1 - table 1': [{ Info: att.extractedText || `Fichier Excel ${fileName}` }] }],
        });
      }
      continue;
    }

    if (att.hierarchicalData && Object.keys(att.hierarchicalData).length > 0) {
      result.push({ [fileName]: att.hierarchicalData });
    } else if (att.extractedText) {
      result.push({ [fileName]: parseTextToHierarchicalSections(att.extractedText) });
    }
  }

  return result;
}

/**
 * Builds the webhook payload compatible with BOTH patched n8n Code integrate (webhookData.body.data[])
 * and existing Format 2 Code integrate14 ([DISPLAY_META:...] + User Question: ...).
 */
export function buildN8nDocumentPayload(userMessage: string, attachments: ClaraverseProcessedAttachment[]): ClaraverseN8nPayload {
  const structuredData = formatDataForN8nStructured(userMessage, attachments);

  const flowiseExtractedData: Record<string, Array<Record<string, unknown>>> = {};
  const n8nFiles: Array<Record<string, unknown>> = [];

  for (const att of attachments) {
    const fileName = att.filename || att.name;
    if (att.type === 'excel') {
      const baseName = fileName.replace(/\.(xlsx|xls|xlsm|xlsb|ods|csv)$/i, '');
      const tableEntries =
        att.tables && att.tables.length > 0
          ? att.tables.map((tbl, idx) => {
              const firstKey = Object.keys(tbl)[0] || `onglet_1 - table ${idx + 1}`;
              return { [`table ${idx + 1}`]: tbl[firstKey] };
            })
          : Object.values(att.sheets || {}).map((rows, idx) => ({ [`table ${idx + 1}`]: rows }));
      flowiseExtractedData[baseName] = tableEntries;
    } else {
      n8nFiles.push({
        filename: fileName,
        type: att.type === 'word' || att.type === 'pdf' ? att.type : 'word',
        hierarchicalData: att.hierarchicalData && Object.keys(att.hierarchicalData).length > 0 ? att.hierarchicalData : parseTextToHierarchicalSections(att.extractedText),
      });
    }
  }

  const displayMeta: Record<string, unknown> = {};
  if (Object.keys(flowiseExtractedData).length > 0) {
    displayMeta.flowiseExtractedData = flowiseExtractedData;
  }
  if (n8nFiles.length > 0) {
    displayMeta.n8nExtractedData = { files: n8nFiles };
  }

  const question = Object.keys(displayMeta).length > 0 ? `[DISPLAY_META:${JSON.stringify(displayMeta)}]\n\nUser Question: ${userMessage}` : userMessage;

  const compactAttachments = attachments.map((att) => ({
    filename: att.filename || att.name,
    type: att.type,
    mimeType: att.mimeType,
    size: att.size,
    parserEngine: att.parserEngine,
    pageCount: att.pageCount,
    tableCount: att.tableCount,
    hierarchicalData: att.hierarchicalData,
    tables: att.tables,
  }));

  return {
    data: structuredData,
    question,
    attachments: compactAttachments,
  };
}
