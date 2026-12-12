import { createRequire } from 'node:module';
import * as CFB from 'cfb';
import JSZip from 'jszip';
import * as mammoth from 'mammoth';
import type { DesignModelingPresetId } from '../src/client/types/tableDesign';
import type { ParsedBaseTable } from '../src/client/utils/missionStepsFormatData';
import { resolveTablesForDesignMode } from '../src/client/utils/tableDesignModeling';
import { extractStructuredHtmlTables, extractStructuredWordXmlTables } from './tableSpanExtractor';

const require = createRequire(import.meta.url);
const WordExtractor = require('word-extractor') as new () => {
  extract: (input: Buffer | string) => Promise<{
    getBody: (options?: { includeFootnotes?: boolean; includeEndnotes?: boolean }) => string;
    getHeaders: (options?: { includeFootnotes?: boolean }) => string;
  }>;
};

export interface DocParseOptions {
  designMode?: 'auto' | 'with-design' | 'without-design';
  designPreset?: DesignModelingPresetId;
}

export interface DocParseResult {
  tables: ParsedBaseTable[];
  parserEngine: string;
  detectedFormat: 'docx' | 'doc-ole2' | 'doc-html' | 'doc-wordxml' | 'doc-rtf' | 'text';
  warnings: string[];
}

function finalizeMatrixToTable(matrix: string[][], index: number, explicitTitle?: string): ParsedBaseTable | null {
  const nonEmptyRows = matrix.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c.length > 0));

  if (nonEmptyRows.length === 0) return null;

  const maxCols = nonEmptyRows.reduce((acc, r) => Math.max(acc, r.length), 0);
  if (maxCols === 0) return null;

  const normalizedRows = nonEmptyRows.map((r) => {
    const padded = [...r];
    while (padded.length < maxCols) padded.push('');
    return padded;
  });

  const title = explicitTitle?.trim() || `table ${index + 1}`;
  const id = `doc-import-tbl-${index + 1}-${Date.now().toString(36)}`;

  if (index === 0 && maxCols === 2 && normalizedRows.length >= 2) {
    const c0 = normalizedRows[0][0].toLowerCase();
    const c1 = normalizedRows[0][1].toLowerCase();
    const isAlreadyRubriqueHeader = (c0 === 'rubrique' || c0 === 'champ' || c0 === 'élément' || c0 === 'element') && (c1 === 'description' || c1 === 'valeur' || c1 === 'détail' || c1 === 'detail');

    const looksLikeKeyValueData = !isAlreadyRubriqueHeader && (c0.includes('etape') || c0.includes('étape') || c0.includes('norme') || c0.includes('méthode') || c0.includes('methode') || c0.includes('reference') || c0.includes('référence') || c0.includes('client') || c0.includes('exercice') || c0.includes('objectif'));

    if (looksLikeKeyValueData) {
      return {
        id,
        title,
        headers: ['Rubrique', 'Description'],
        rows: normalizedRows,
      };
    }
  }

  const headers = normalizedRows[0].map((h, ci) => h || `Colonne ${ci + 1}`);
  const dataRows = normalizedRows.slice(1);

  return {
    id,
    title,
    headers,
    rows: dataRows.length > 0 ? dataRows : [headers.map(() => '—')],
  };
}

function parseRtfTables(rtf: string): ParsedBaseTable[] {
  const decodeRtfChunk = (chunk: string): string => {
    let out = chunk
      .replace(/\\par\b/g, '\n')
      .replace(/\\line\b/g, '\n')
      .replace(/\\tab\b/g, ' ')
      .replace(/\\'([0-9a-fA-F]{2})/g, (_m, hex) => Buffer.from(hex, 'hex').toString('latin1'))
      .replace(/\\u(-?\d+)\??/g, (_m, codeStr) => {
        const code = Number.parseInt(codeStr, 10);
        return code >= 0 ? String.fromCharCode(code) : String.fromCharCode(65536 + code);
      });
    out = out.replace(/\\[a-zA-Z]+-?\d* ?/g, '').replace(/[{}]/g, '');
    return out.trim();
  };

  const tables: ParsedBaseTable[] = [];
  let currentMatrix: string[][] = [];
  let currentColCount = 0;

  const rowBlocks = rtf.split(/\\row\b/);
  for (const block of rowBlocks) {
    if (!block.includes('\\cell')) continue;
    const rawCells = block.split(/\\cell\b/);
    const cellTokens = rawCells.slice(0, -1).map(decodeRtfChunk);
    if (cellTokens.length === 0) continue;

    if (currentMatrix.length > 0 && currentColCount > 0 && cellTokens.length !== currentColCount) {
      const finalized = finalizeMatrixToTable(currentMatrix, tables.length);
      if (finalized) tables.push(finalized);
      currentMatrix = [];
    }
    currentColCount = cellTokens.length;
    currentMatrix.push(cellTokens);
  }

  if (currentMatrix.length > 0) {
    const finalized = finalizeMatrixToTable(currentMatrix, tables.length);
    if (finalized) tables.push(finalized);
  }
  return tables;
}

function parseWordExtractorBodyToTables(body: string): ParsedBaseTable[] {
  const lines = body.replace(/\r/g, '').split('\n');
  const tables: ParsedBaseTable[] = [];

  let currentMatrix: string[][] = [];
  let currentColCount = 0;
  let pendingHeading: string | undefined;

  const flushCurrent = () => {
    if (currentMatrix.length === 0) return;
    const finalized = finalizeMatrixToTable(currentMatrix, tables.length, pendingHeading);
    if (finalized) tables.push(finalized);
    currentMatrix = [];
    currentColCount = 0;
    pendingHeading = undefined;
  };

  for (const rawLine of lines) {
    if (!rawLine.includes('\t')) {
      const cleanLine = rawLine.trim();
      if (currentMatrix.length > 0) {
        flushCurrent();
      }
      if (cleanLine && cleanLine.length <= 80 && !/^\|?\s*-{3,}/.test(cleanLine)) {
        pendingHeading = cleanLine;
      }
      continue;
    }

    const normalizedLine = rawLine.endsWith('\t') ? rawLine.slice(0, -1) : rawLine;
    const cells = normalizedLine.split('\t').map((c) => c.trim());
    if (cells.length < 2) {
      if (currentMatrix.length > 0) flushCurrent();
      continue;
    }

    if (currentMatrix.length >= 2 && currentColCount >= 2 && cells.length !== currentColCount) {
      flushCurrent();
    }

    if (currentMatrix.length === 0) {
      currentColCount = cells.length;
    }
    currentMatrix.push(cells);
  }

  flushCurrent();

  if (tables.length === 0 && body.includes('|')) {
    const mdLines = lines.map((l) => l.trim());
    let mdMatrix: string[][] = [];
    for (const l of mdLines) {
      if (l.startsWith('|') && l.endsWith('|')) {
        if (/^\|[\s:|-]+\|$/.test(l)) continue;
        const cells = l
          .slice(1, -1)
          .split('|')
          .map((c) => c.trim());
        mdMatrix.push(cells);
      } else if (mdMatrix.length > 0) {
        const finalized = finalizeMatrixToTable(mdMatrix, tables.length);
        if (finalized) tables.push(finalized);
        mdMatrix = [];
      }
    }
    if (mdMatrix.length > 0) {
      const finalized = finalizeMatrixToTable(mdMatrix, tables.length);
      if (finalized) tables.push(finalized);
    }
  }

  return tables;
}

function finalizeDesignMode(tables: ParsedBaseTable[], options?: DocParseOptions): ParsedBaseTable[] {
  return resolveTablesForDesignMode(tables.slice(0, 10), options?.designMode ?? 'auto', options?.designPreset ?? 'auto');
}

export async function parseDocFileToMissionTables(buffer: Buffer, fileName: string, options?: DocParseOptions): Promise<DocParseResult> {
  const warnings: string[] = [];
  const headAscii = buffer.subarray(0, 4096).toString('utf8');
  const isZipPk = buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
  const isOle2 = buffer.length >= 8 && buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0;

  if (isZipPk) {
    try {
      const zip = await JSZip.loadAsync(buffer);
      const docXmlFile = zip.file('word/document.xml');
      if (docXmlFile) {
        const docXml = await docXmlFile.async('string');
        const xmlTables = extractStructuredWordXmlTables(docXml, 'doc-xml-tbl');
        if (xmlTables.length > 0) {
          return {
            tables: finalizeDesignMode(xmlTables, options),
            parserEngine: 'jszip (word/document.xml + OOXML spans/shd)',
            detectedFormat: 'docx',
            warnings,
          };
        }
      }
    } catch (err) {
      warnings.push(`Lecture OOXML directe en repli vers mammoth : ${err instanceof Error ? err.message : String(err)}`);
    }

    try {
      const mammothResult = await mammoth.convertToHtml({ buffer });
      if (mammothResult.messages?.length) {
        warnings.push(...mammothResult.messages.map((m) => m.message));
      }
      const htmlTables = extractStructuredHtmlTables(mammothResult.value, 'doc-mammoth-tbl');
      if (htmlTables.length > 0) {
        return {
          tables: finalizeDesignMode(htmlTables, options),
          parserEngine: 'mammoth + structured HTML table extractor',
          detectedFormat: 'docx',
          warnings,
        };
      }
    } catch (err) {
      warnings.push(`Mammoth fallback échoué : ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  if (isOle2) {
    const cfbContainer = CFB.read(buffer, { type: 'buffer' });
    const hasWordDocumentStream = Boolean(CFB.find(cfbContainer, 'WordDocument'));
    if (!hasWordDocumentStream) {
      warnings.push(`Flux OLE2 WordDocument absent dans ${fileName}, tentative word-extractor.`);
    }

    const extractor = new WordExtractor();
    const extracted = await extractor.extract(buffer);
    const bodyText = extracted.getBody({ includeFootnotes: false, includeEndnotes: false });
    const tables = parseWordExtractorBodyToTables(bodyText);
    if (tables.length > 0) {
      return {
        tables: finalizeDesignMode(tables, options),
        parserEngine: 'word-extractor + cfb (OLE2 Word .doc)',
        detectedFormat: 'doc-ole2',
        warnings,
      };
    }
  }

  const fullUtf8 = buffer.toString('utf8');
  const trimmedLower = headAscii.trim().toLowerCase();
  if (trimmedLower.includes('<html') || trimmedLower.includes('<!doctype') || fullUtf8.toLowerCase().includes('<table')) {
    let htmlContent = fullUtf8;
    if (headAscii.toLowerCase().includes('mime-version') && headAscii.toLowerCase().includes('quoted-printable')) {
      htmlContent = fullUtf8.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (_m, hex) => String.fromCharCode(Number.parseInt(hex, 16)));
    }
    const htmlTables = extractStructuredHtmlTables(htmlContent, 'doc-html-tbl');
    if (htmlTables.length > 0) {
      return {
        tables: finalizeDesignMode(htmlTables, options),
        parserEngine: 'HTML/MHTML .doc structured span parser',
        detectedFormat: 'doc-html',
        warnings,
      };
    }
  }

  if (fullUtf8.includes('<w:tbl')) {
    const xmlTables = extractStructuredWordXmlTables(fullUtf8, 'doc-wordxml-tbl');
    if (xmlTables.length > 0) {
      return {
        tables: finalizeDesignMode(xmlTables, options),
        parserEngine: 'Word 2003 XML (<w:tbl> + spans/shd) parser',
        detectedFormat: 'doc-wordxml',
        warnings,
      };
    }
  }

  if (trimmedLower.startsWith('{\\rtf')) {
    const rtfTables = parseRtfTables(fullUtf8);
    if (rtfTables.length > 0) {
      return {
        tables: finalizeDesignMode(rtfTables, options),
        parserEngine: 'RTF .doc table parser',
        detectedFormat: 'doc-rtf',
        warnings,
      };
    }
  }

  const textTables = parseWordExtractorBodyToTables(fullUtf8);
  if (textTables.length > 0) {
    return {
      tables: finalizeDesignMode(textTables, options),
      parserEngine: 'Tab/Markdown text fallback',
      detectedFormat: 'text',
      warnings,
    };
  }

  throw new Error(`Aucune table n'a pu être extraite du fichier « ${fileName} ». Vérifiez qu'il s'agit bien d'un fichier Word (.doc ou .docx) contenant des tableaux.`);
}
