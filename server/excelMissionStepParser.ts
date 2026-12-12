import ExcelJS from 'exceljs';
import * as XLSX from 'xlsx';
import type { DesignModelingPresetId, TableBodyMerge, TableCellStyle, TableHeaderCell } from '../src/client/types/tableDesign';
import type { ParsedBaseTable } from '../src/client/utils/missionStepsFormatData';
import { resolveTablesForDesignMode } from '../src/client/utils/tableDesignModeling';
import { normalizeHexColor } from './tableSpanExtractor';

const MAX_TABLES_PER_SHEET = 15;
const MAX_TOTAL_EXCEL_TABLES = 60;

export interface ExcelParseOptions {
  designMode?: 'auto' | 'with-design' | 'without-design';
  designPreset?: DesignModelingPresetId;
}

export interface ExcelParseResult {
  tables: ParsedBaseTable[];
  sheets: string[];
  parserEngine: string;
  detectedFormat: 'xlsx' | 'xls' | 'ods' | 'csv';
  warnings: string[];
}

interface ExcelCellInfo {
  text: string;
  bgColor?: string;
  textColor?: string;
  bold?: boolean;
}

interface MergedRangeRect {
  r1: number;
  c1: number;
  r2: number;
  c2: number;
}

function parseExcelRangeA1(rangeStr: string): MergedRangeRect | null {
  try {
    const decoded = XLSX.utils.decode_range(rangeStr);
    return {
      r1: decoded.s.r + 1,
      c1: decoded.s.c + 1,
      r2: decoded.e.r + 1,
      c2: decoded.e.c + 1,
    };
  } catch {
    return null;
  }
}

function extractExcelJsCellText(cell: ExcelJS.Cell): string {
  const val = cell.value;
  if (val === null || val === undefined) return '';
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return String(val).trim();
  }
  if (val instanceof Date) {
    return val.toLocaleDateString('fr-FR');
  }
  if (typeof val === 'object') {
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText
        .map((part) => part.text || '')
        .join('')
        .trim();
    }
    if ('result' in val && val.result !== undefined && val.result !== null) {
      return String(val.result).trim();
    }
    if ('text' in val && typeof val.text === 'string') {
      return val.text.trim();
    }
  }
  return (cell.text || '').trim();
}

function extractArgbColor(colorObj?: Partial<ExcelJS.Color> | null): string | undefined {
  if (!colorObj || !colorObj.argb) return undefined;
  const raw = String(colorObj.argb).trim().toUpperCase();
  if (/^[0-9A-F]{8}$/.test(raw)) {
    if (raw.startsWith('00')) return undefined;
    return `#${raw.slice(2)}`;
  }
  return normalizeHexColor(raw);
}

function isNeutralBg(hex?: string): boolean {
  if (!hex) return true;
  const u = hex.toUpperCase();
  return u === '#FFFFFF' || u === '#F8FAFC' || u === '#F1F5F9' || u === '#000000';
}

function isDarkHeaderBg(hex?: string): boolean {
  if (!hex || hex.toUpperCase() === '#000000') return false;
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return false;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.65;
}

function tryExtractMergedKeyValueMetaTable(startR1: number, endR1: number, effectiveCols: number, getCell: (r1: number, c1: number) => ExcelCellInfo, merges: MergedRangeRect[], tableId: string, resolvedTitle: string, sheetTableIdx: number, sheetName: string, sheetIndex: number): ParsedBaseTable | null {
  if (sheetTableIdx > 0 || effectiveCols < 3) return null;
  const totalRows = endR1 - startR1 + 1;
  if (totalRows < 2 || totalRows > 8) return null;

  const kvRows: string[][] = [];
  for (let r1 = startR1; r1 <= endR1; r1++) {
    const mergeForFirst = merges.find((m) => m.r1 === r1 && m.r2 === r1 && m.c1 === 1);
    const labelEndC1 = mergeForFirst ? mergeForFirst.c2 : 1;
    const labelText = getCell(r1, 1).text.trim();

    let valueText = '';
    for (let c1 = labelEndC1 + 1; c1 <= effectiveCols; c1++) {
      const cellTxt = getCell(r1, c1).text.trim();
      if (cellTxt && !valueText) {
        valueText = cellTxt;
        break;
      }
    }

    const extraValues = new Set<string>();
    for (let c1 = labelEndC1 + 1; c1 <= effectiveCols; c1++) {
      const mHere = merges.find((m) => r1 >= m.r1 && r1 <= m.r2 && c1 > m.c1 && c1 <= m.c2);
      if (mHere) continue;
      const cellTxt = getCell(r1, c1).text.trim();
      if (cellTxt) extraValues.add(cellTxt);
    }

    if (extraValues.size > 1 || !labelText) {
      return null;
    }
    kvRows.push([labelText, valueText || '—']);
  }

  const firstKeyLower = (kvRows[0]?.[0] || '').toLowerCase();
  const isLikelyMeta = firstKeyLower.includes('client') || firstKeyLower.includes('entité') || firstKeyLower.includes('entite') || firstKeyLower.includes('etape') || firstKeyLower.includes('étape') || firstKeyLower.includes('exercice') || firstKeyLower.includes('dossier') || firstKeyLower.includes('mission') || firstKeyLower.includes('rubrique');

  if (!isLikelyMeta) return null;

  return {
    id: tableId,
    title: resolvedTitle === `table ${sheetTableIdx + 1}` ? `table 1 · Identification` : resolvedTitle,
    sheetName,
    sheetIndex,
    headers: ['Rubrique', 'Description'],
    rows: kvRows,
  };
}

function finalizeExcelBlockWithMerges(blockStartRow1: number, blockEndRow1: number, maxColCount: number, getCell: (r1: number, c1: number) => ExcelCellInfo, merges: MergedRangeRect[], globalTableIdx: number, sheetTableIdx: number, sheetName: string, sheetIndex: number, explicitTitle?: string): ParsedBaseTable | null {
  let effectiveCols = 0;
  for (let r1 = blockStartRow1; r1 <= blockEndRow1; r1++) {
    for (let c1 = maxColCount; c1 >= 1; c1--) {
      if (getCell(r1, c1).text.length > 0) {
        if (c1 > effectiveCols) effectiveCols = c1;
        break;
      }
    }
  }
  if (effectiveCols === 0) return null;

  let startR1 = blockStartRow1;
  let resolvedTitle = explicitTitle?.trim() || `table ${sheetTableIdx + 1}`;

  if (blockEndRow1 - startR1 + 1 >= 2 && effectiveCols >= 2) {
    const r0Cells: string[] = [];
    for (let c1 = 1; c1 <= effectiveCols; c1++) {
      const t = getCell(startR1, c1).text;
      if (t.length > 0) r0Cells.push(t);
    }
    const r1NonEmpty = Array.from({ length: effectiveCols }, (_, idx) => getCell(startR1 + 1, idx + 1).text).filter((t) => t.length > 0);

    const hasFullBannerMerge = merges.some((m) => m.r1 === startR1 && m.r2 === startR1 && m.c1 === 1 && m.c2 >= Math.max(2, effectiveCols - 1));
    if ((hasFullBannerMerge || (r0Cells.length === 1 && r1NonEmpty.length >= 2)) && r0Cells[0].length <= 160) {
      resolvedTitle = r0Cells[0];
      startR1 += 1;
    }
  }

  const totalRows = blockEndRow1 - startR1 + 1;
  if (totalRows <= 0) return null;

  const id = `excel-tbl-${globalTableIdx + 1}-${Date.now().toString(36)}`;

  const kvMetaTable = tryExtractMergedKeyValueMetaTable(startR1, blockEndRow1, effectiveCols, getCell, merges, id, resolvedTitle, sheetTableIdx, sheetName, sheetIndex);
  if (kvMetaTable) {
    return kvMetaTable;
  }

  const localMerges = merges
    .filter((m) => m.r1 >= startR1 && m.r1 <= blockEndRow1 && m.c1 >= 1 && m.c1 <= effectiveCols)
    .map((m) => ({
      row: m.r1 - startR1,
      col: m.c1 - 1,
      rowSpan: Math.min(m.r2, blockEndRow1) - m.r1 + 1,
      colSpan: Math.min(m.c2, effectiveCols) - m.c1 + 1,
    }));

  let headerRowCount = 1;
  if (totalRows >= 3) {
    const r0MultiCol = localMerges.some((m) => m.row === 0 && m.colSpan >= 2);
    const r1MultiCol = localMerges.some((m) => m.row === 1 && m.colSpan >= 2);
    const r0Dark = Array.from({ length: effectiveCols }, (_, c) => getCell(startR1, c + 1)).filter((info) => isDarkHeaderBg(info.bgColor)).length >= Math.ceil(effectiveCols / 2);
    const r1Dark = Array.from({ length: effectiveCols }, (_, c) => getCell(startR1 + 1, c + 1)).filter((info) => isDarkHeaderBg(info.bgColor)).length >= Math.ceil(effectiveCols / 2);
    const r2Dark = totalRows >= 4 && Array.from({ length: effectiveCols }, (_, c) => getCell(startR1 + 2, c + 1)).filter((info) => isDarkHeaderBg(info.bgColor)).length >= Math.ceil(effectiveCols / 2);

    if (r0Dark && r1Dark && r2Dark) {
      headerRowCount = 3;
    } else if ((r0MultiCol || (r0Dark && r1Dark)) && !r1MultiCol) {
      headerRowCount = 2;
    } else if (r0MultiCol && r1MultiCol && totalRows >= 4) {
      headerRowCount = 3;
    } else if (r0MultiCol) {
      headerRowCount = 2;
    }
  }

  if (headerRowCount >= totalRows) {
    headerRowCount = Math.max(1, totalRows - 1);
  }

  const headerRows: TableHeaderCell[][] = [];
  const headerOccupied = Array.from({ length: headerRowCount }, () => Array(effectiveCols).fill(false));

  for (let hr = 0; hr < headerRowCount; hr++) {
    const rowCells: TableHeaderCell[] = [];
    for (let c = 0; c < effectiveCols; c++) {
      if (headerOccupied[hr][c]) continue;
      const absR = startR1 + hr;
      const absC = c + 1;
      const info = getCell(absR, absC);
      const merge = localMerges.find((m) => m.row === hr && m.col === c);
      const rowSpan = Math.min(merge?.rowSpan ?? 1, headerRowCount - hr);
      const colSpan = Math.min(merge?.colSpan ?? 1, effectiveCols - c);

      for (let dr = 0; dr < rowSpan; dr++) {
        for (let dc = 0; dc < colSpan; dc++) {
          headerOccupied[hr + dr][c + dc] = true;
        }
      }

      rowCells.push({
        label: info.text || `Colonne ${c + 1}`,
        colIndex: c,
        ...(colSpan > 1 ? { colSpan } : {}),
        ...(rowSpan > 1 ? { rowSpan } : {}),
        ...(info.bgColor && !isNeutralBg(info.bgColor) ? { bgColor: info.bgColor } : {}),
      });
    }
    if (rowCells.length > 0) {
      headerRows.push(rowCells);
    }
  }

  const leafHeaders: string[] = [];
  for (let c = 0; c < effectiveCols; c++) {
    let found = '';
    for (let hr = headerRowCount - 1; hr >= 0; hr--) {
      const absR = startR1 + hr;
      const txt = getCell(absR, c + 1).text;
      if (txt) {
        found = txt;
        break;
      }
    }
    leafHeaders.push(found || `Colonne ${c + 1}`);
  }

  const hasMultiSpanOrLevel = headerRows.length > 1 || headerRows[0]?.some((c) => (c.colSpan || 1) > 1 || (c.rowSpan || 1) > 1);

  const bodyRowCount = totalRows - headerRowCount;
  const bodyRows: string[][] = [];
  const bodyMerges: TableBodyMerge[] = [];
  const cellStyles: Record<string, TableCellStyle> = {};

  const mergeValueAt = new Map<string, ExcelCellInfo>();
  for (const m of localMerges) {
    if (m.row >= headerRowCount) {
      const bodyR = m.row - headerRowCount;
      const clampedRSpan = Math.min(m.rowSpan, bodyRowCount - bodyR);
      const clampedCSpan = Math.min(m.colSpan, effectiveCols - m.col);
      if (clampedRSpan > 1 || clampedCSpan > 1) {
        bodyMerges.push({
          row: bodyR,
          col: m.col,
          rowSpan: clampedRSpan,
          colSpan: clampedCSpan,
        });
      }
      const anchorInfo = getCell(startR1 + m.row, m.col + 1);
      for (let dr = 0; dr < clampedRSpan; dr++) {
        for (let dc = 0; dc < clampedCSpan; dc++) {
          mergeValueAt.set(`${bodyR + dr}:${m.col + dc}`, anchorInfo);
        }
      }
    }
  }

  for (let bR = 0; bR < bodyRowCount; bR++) {
    const absR = startR1 + headerRowCount + bR;
    const rowArr: string[] = [];
    for (let c = 0; c < effectiveCols; c++) {
      const mergedAnchor = mergeValueAt.get(`${bR}:${c}`);
      const info = mergedAnchor && !getCell(absR, c + 1).text ? mergedAnchor : getCell(absR, c + 1);
      rowArr.push(info.text);

      if (info.bgColor && !isNeutralBg(info.bgColor)) {
        cellStyles[`${bR}:${c}`] = {
          bgColor: info.bgColor,
          ...(info.textColor ? { textColor: info.textColor } : {}),
          bold: Boolean(info.bold) || info.bgColor.toUpperCase() === '#FF0000' || info.bgColor.toUpperCase() === '#FFFF00' || info.bgColor.toUpperCase() === '#00B050',
          align: info.bgColor.toUpperCase() === '#FF0000' || info.bgColor.toUpperCase() === '#FFFF00' || info.bgColor.toUpperCase() === '#00B050' ? 'center' : undefined,
        };
      }
    }
    if (rowArr.some((v) => v.length > 0)) {
      bodyRows.push(rowArr);
    }
  }

  const finalRows = bodyRows.length > 0 ? bodyRows : [leafHeaders.map(() => '—')];
  const isDesignActive = hasMultiSpanOrLevel || bodyMerges.length > 0 || Object.keys(cellStyles).length > 0;

  return {
    id,
    title: resolvedTitle,
    sheetName,
    sheetIndex,
    headers: leafHeaders,
    rows: finalRows,
    ...(isDesignActive ? { headerRows } : {}),
    ...(bodyMerges.length > 0 ? { bodyMerges } : {}),
    ...(Object.keys(cellStyles).length > 0 ? { cellStyles } : {}),
    ...(isDesignActive
      ? {
          designMode: 'with-design' as const,
          appliedDesigns: headerRows[0].filter((c) => (c.colSpan || 1) >= 2 || (c.rowSpan || 1) === 1).map((c) => c.label),
        }
      : {}),
  };
}

function splitRowRangesIntoBlocks(maxRowCount: number, maxColCount: number, getCell: (r1: number, c1: number) => ExcelCellInfo, merges: MergedRangeRect[]): Array<{ startR1: number; endR1: number }> {
  const rowHasMergeContinuation = (r1: number) => merges.some((m) => r1 > m.r1 && r1 <= m.r2);

  const rowHasContent = (r1: number) => {
    if (rowHasMergeContinuation(r1)) return true;
    for (let c1 = 1; c1 <= maxColCount; c1++) {
      if (getCell(r1, c1).text.length > 0) return true;
    }
    return false;
  };

  const blocks: Array<{ startR1: number; endR1: number }> = [];
  let currentStart: number | null = null;

  for (let r1 = 1; r1 <= maxRowCount; r1++) {
    if (rowHasContent(r1)) {
      if (currentStart === null) currentStart = r1;
    } else if (currentStart !== null) {
      blocks.push({ startR1: currentStart, endR1: r1 - 1 });
      currentStart = null;
    }
  }
  if (currentStart !== null) {
    blocks.push({ startR1: currentStart, endR1: maxRowCount });
  }
  return blocks;
}

async function parseWithExcelJS(buffer: Buffer, warnings: string[]): Promise<{ tables: ParsedBaseTable[]; sheets: string[]; sheetCount: number } | null> {
  try {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const tables: ParsedBaseTable[] = [];
    const sheets: string[] = [];

    for (let wsIdx = 0; wsIdx < workbook.worksheets.length; wsIdx++) {
      if (tables.length >= MAX_TOTAL_EXCEL_TABLES) break;
      const worksheet = workbook.worksheets[wsIdx];
      const maxRow = Math.max(worksheet.rowCount || 0, worksheet.actualRowCount || 0);
      const maxCol = Math.max(worksheet.columnCount || 0, worksheet.actualColumnCount || 0);
      if (maxRow === 0 || maxCol === 0) continue;

      const merges: MergedRangeRect[] = [];
      const modelMerges = (worksheet.model as { merges?: string[] })?.merges || [];
      for (const rangeStr of modelMerges) {
        const rect = parseExcelRangeA1(rangeStr);
        if (rect) merges.push(rect);
      }

      const getCell = (r1: number, c1: number): ExcelCellInfo => {
        const cell = worksheet.getRow(r1).getCell(c1);
        const master = cell.master && cell.master !== cell ? cell.master : cell;
        const fill = (master.fill || cell.fill) as ExcelJS.FillPattern | undefined;
        const font = master.font || cell.font;
        let bgColor: string | undefined;
        if (fill && fill.type === 'pattern' && fill.fgColor) {
          bgColor = extractArgbColor(fill.fgColor);
        }
        const textColor = font?.color ? extractArgbColor(font.color) : undefined;
        return {
          text: extractExcelJsCellText(cell),
          bgColor,
          textColor,
          bold: Boolean(font?.bold),
        };
      };

      const blocks = splitRowRangesIntoBlocks(maxRow, maxCol, getCell, merges);
      let sheetTableIdx = 0;
      for (let bIdx = 0; bIdx < blocks.length; bIdx++) {
        if (sheetTableIdx >= MAX_TABLES_PER_SHEET || tables.length >= MAX_TOTAL_EXCEL_TABLES) {
          break;
        }
        const defaultTitle = blocks.length === 1 ? worksheet.name : undefined;
        const tbl = finalizeExcelBlockWithMerges(blocks[bIdx].startR1, blocks[bIdx].endR1, maxCol, getCell, merges, tables.length, sheetTableIdx, worksheet.name, wsIdx, defaultTitle);
        if (tbl) {
          tables.push(tbl);
          sheetTableIdx += 1;
        }
      }
      if (sheetTableIdx > 0) {
        sheets.push(worksheet.name);
      }
    }

    if (tables.length > 0) {
      return { tables, sheets, sheetCount: workbook.worksheets.length };
    }
  } catch (err) {
    warnings.push(`ExcelJS fallback vers SheetJS : ${err instanceof Error ? err.message : String(err)}`);
  }
  return null;
}

export async function parseExcelFileToMissionTables(buffer: Buffer, fileName: string, options?: ExcelParseOptions): Promise<ExcelParseResult> {
  const lower = fileName.toLowerCase();
  const warnings: string[] = [];
  const isZipPk = buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
  const detectedFormat: ExcelParseResult['detectedFormat'] = lower.endsWith('.xls') ? 'xls' : lower.endsWith('.ods') ? 'ods' : lower.endsWith('.csv') ? 'csv' : 'xlsx';

  const mode = options?.designMode ?? 'auto';
  const preset = options?.designPreset ?? 'auto';

  if (detectedFormat === 'xlsx' || isZipPk) {
    const excelJsRes = await parseWithExcelJS(buffer, warnings);
    if (excelJsRes && excelJsRes.tables.length > 0) {
      if (excelJsRes.tables.length >= MAX_TOTAL_EXCEL_TABLES) {
        warnings.push(`Nombre maximal de ${MAX_TOTAL_EXCEL_TABLES} tables atteint pour l’import.`);
      }
      return {
        tables: resolveTablesForDesignMode(excelJsRes.tables.slice(0, MAX_TOTAL_EXCEL_TABLES), mode, preset),
        sheets: excelJsRes.sheets,
        parserEngine: `exceljs (${excelJsRes.sheets.length}/${excelJsRes.sheetCount} onglet(s) · fusions & couleurs)`,
        detectedFormat,
        warnings,
      };
    }
  }

  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true, cellStyles: true });
  } catch (err) {
    throw new Error(`Impossible de lire le classeur Excel « ${fileName} » : ${err instanceof Error ? err.message : String(err)}`);
  }

  const tables: ParsedBaseTable[] = [];
  const sheets: string[] = [];

  for (let wsIdx = 0; wsIdx < workbook.SheetNames.length; wsIdx++) {
    if (tables.length >= MAX_TOTAL_EXCEL_TABLES) break;
    const sheetName = workbook.SheetNames[wsIdx];
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;

    const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      raw: false,
    });
    const maxRow = rawRows.length;
    const maxCol = rawRows.reduce((acc, row) => Math.max(acc, Array.isArray(row) ? row.length : 0), 0);
    if (maxRow === 0 || maxCol === 0) continue;

    const merges: MergedRangeRect[] = (sheet['!merges'] || []).map((m) => ({
      r1: m.s.r + 1,
      c1: m.s.c + 1,
      r2: m.e.r + 1,
      c2: m.e.c + 1,
    }));

    const getCell = (r1: number, c1: number): ExcelCellInfo => {
      const rowArr = rawRows[r1 - 1];
      const text = Array.isArray(rowArr) && rowArr[c1 - 1] !== undefined ? String(rowArr[c1 - 1] ?? '').trim() : '';
      return { text };
    };

    const blocks = splitRowRangesIntoBlocks(maxRow, maxCol, getCell, merges);
    let sheetTableIdx = 0;
    for (let bIdx = 0; bIdx < blocks.length; bIdx++) {
      if (sheetTableIdx >= MAX_TABLES_PER_SHEET || tables.length >= MAX_TOTAL_EXCEL_TABLES) {
        break;
      }
      const defaultTitle = blocks.length === 1 ? sheetName : undefined;
      const tbl = finalizeExcelBlockWithMerges(blocks[bIdx].startR1, blocks[bIdx].endR1, maxCol, getCell, merges, tables.length, sheetTableIdx, sheetName, wsIdx, defaultTitle);
      if (tbl) {
        tables.push(tbl);
        sheetTableIdx += 1;
      }
    }
    if (sheetTableIdx > 0) {
      sheets.push(sheetName);
    }
  }

  if (tables.length === 0) {
    throw new Error(`Aucune table n'a pu être extraite du fichier Excel « ${fileName} ». Vérifiez que les feuilles contiennent des tableaux séparés par une ligne vide.`);
  }

  if (tables.length >= MAX_TOTAL_EXCEL_TABLES) {
    warnings.push(`Nombre maximal de ${MAX_TOTAL_EXCEL_TABLES} tables atteint pour l’import.`);
  }

  return {
    tables: resolveTablesForDesignMode(tables.slice(0, MAX_TOTAL_EXCEL_TABLES), mode, preset),
    sheets,
    parserEngine: `xlsx (SheetJS · ${sheets.length}/${workbook.SheetNames.length} onglet(s) · !merges)`,
    detectedFormat,
    warnings,
  };
}
