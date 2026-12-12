import ExcelJS from 'exceljs';
import type { DesignModelingPresetId } from '../types/tableDesign';
import type { ClientSessionConfig, WorkflowTreeNode } from '../types/workflow';
import { downloadBlob, sanitizeFilenameSegment } from './exportHelpers';
import { buildFormatageDataForNode, normalizeWorkflowBaseTables, type ParsedBaseTable } from './missionStepsFormatData';
import { buildBodyMergeLookup, getEffectiveHeaderRows, hasActiveDesignModeling, resolveCellVisualStyle, resolveTablesForDesignMode } from './tableDesignModeling';
import { getWorkflowTheme, loadSavedWorkflowTheme, type WorkflowThemeId } from './workflowTheme';

export interface ExcelSheetInput {
  sheetName: string;
  tables: ParsedBaseTable[];
}

export interface ExportMissionStepExcelOptions {
  node: WorkflowTreeNode;
  tables: ParsedBaseTable[];
  session: Pick<ClientSessionConfig, 'client' | 'userSignature'>;
  themeId?: WorkflowThemeId;
  designMode?: 'auto' | 'with-design' | 'without-design';
  designPreset?: DesignModelingPresetId;
  /** Fournit explicitement plusieurs onglets (sinon regroupement automatique par table.sheetName) */
  sheets?: ExcelSheetInput[];
  /** Préfixe de nom de fichier optionnel */
  fileBaseName?: string;
}

export interface ExportMissionStepExcelResult {
  filename: string;
  tableCount: number;
  sheetCount: number;
  byteLength: number;
}

function toArgb(hex: string, fallback = 'FF8B0000'): string {
  const clean = (hex || '').replace('#', '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `FF${clean.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{8}$/.test(clean)) {
    return clean.toUpperCase();
  }
  return fallback;
}

function sanitizeWorksheetName(raw: string): string {
  const cleaned = (raw || 'Etape Mission')
    .replace(/[\\/?*[\]:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return (cleaned || 'Etape Mission').slice(0, 31);
}

function uniqueWorksheetName(raw: string, usedLowerNames: Set<string>): string {
  const base = sanitizeWorksheetName(raw);
  if (!usedLowerNames.has(base.toLowerCase())) {
    usedLowerNames.add(base.toLowerCase());
    return base;
  }
  let counter = 2;
  while (counter < 200) {
    const suffix = ` (${counter})`;
    const candidate = `${base.slice(0, Math.max(1, 31 - suffix.length))}${suffix}`;
    if (!usedLowerNames.has(candidate.toLowerCase())) {
      usedLowerNames.add(candidate.toLowerCase());
      return candidate;
    }
    counter += 1;
  }
  return base;
}

function groupTablesIntoSheetInputs(tables: ParsedBaseTable[], fallbackSheetName: string): ExcelSheetInput[] {
  const hasAnyNamedSheet = tables.some((t) => Boolean(t.sheetName?.trim()));
  if (!hasAnyNamedSheet) {
    return [{ sheetName: fallbackSheetName, tables }];
  }

  const order: string[] = [];
  const bySheet = new Map<string, ParsedBaseTable[]>();
  const defaultName = fallbackSheetName || 'Feuille 1';

  tables.forEach((tbl) => {
    const sName = tbl.sheetName?.trim() || defaultName;
    if (!bySheet.has(sName)) {
      bySheet.set(sName, []);
      order.push(sName);
    }
    bySheet.get(sName)!.push(tbl);
  });

  return order.map((sheetName) => ({
    sheetName,
    tables: bySheet.get(sheetName) || [],
  }));
}

function writeTablesToWorksheet(
  worksheet: ExcelJS.Worksheet,
  sheetTables: ParsedBaseTable[],
  stylePalette: {
    headBgArgb: string;
    headTextArgb: string;
    headDividerArgb: string;
  }
): void {
  const { headBgArgb, headTextArgb, headDividerArgb } = stylePalette;
  const maxCols = sheetTables.reduce((max, tbl) => Math.max(max, tbl.headers.length), 1);

  const colWidths = Array.from({ length: maxCols }, () => 18);
  let currentRowIdx = 1;

  sheetTables.forEach((table, tIdx) => {
    const headers = table.headers.length > 0 ? table.headers : ['Information'];
    const useDesign = hasActiveDesignModeling(table);
    const isRubriqueDescTable = headers.length === 2 && headers[0].trim().toLowerCase() === 'rubrique' && headers[1].trim().toLowerCase() === 'description';

    const effectiveHeaderRows = getEffectiveHeaderRows(table, useDesign);
    const isMultiLevelHeader = effectiveHeaderRows.length > 1;
    const headerStartRow = currentRowIdx;

    effectiveHeaderRows.forEach((hRow, hrOffset) => {
      const targetRowIdx = headerStartRow + hrOffset;
      const excelHeaderRow = worksheet.getRow(targetRowIdx);
      excelHeaderRow.height = isMultiLevelHeader ? 26 : 24;

      for (let c = 1; c <= headers.length; c++) {
        const bgCell = excelHeaderRow.getCell(c);
        bgCell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: headBgArgb },
        };
        bgCell.border = {
          top: { style: 'thin', color: { argb: headDividerArgb } },
          bottom: { style: 'thin', color: { argb: headDividerArgb } },
          left: { style: 'thin', color: { argb: headDividerArgb } },
          right: { style: 'thin', color: { argb: headDividerArgb } },
        };
      }

      hRow.forEach((cellSpec) => {
        const cStart = cellSpec.colIndex + 1;
        const cSpan = cellSpec.colSpan && cellSpec.colSpan > 1 ? cellSpec.colSpan : 1;
        const rSpan = cellSpec.rowSpan && cellSpec.rowSpan > 1 ? cellSpec.rowSpan : 1;
        const bgArgb = cellSpec.bgColor ? toArgb(cellSpec.bgColor, headBgArgb) : headBgArgb;

        const cell = excelHeaderRow.getCell(cStart);
        cell.value = cellSpec.label;
        cell.font = {
          name: 'Calibri',
          size: headers.length >= 11 ? 9.5 : 10,
          bold: true,
          color: { argb: headTextArgb },
        };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: bgArgb },
        };
        cell.alignment = {
          vertical: 'middle',
          horizontal: isMultiLevelHeader || cSpan > 1 || rSpan > 1 ? 'center' : 'left',
          wrapText: true,
        };
        cell.border = {
          top: { style: 'thin', color: { argb: headDividerArgb } },
          bottom: {
            style: hrOffset + rSpan >= effectiveHeaderRows.length ? 'medium' : 'thin',
            color: { argb: headDividerArgb },
          },
          left: { style: 'thin', color: { argb: headDividerArgb } },
          right: { style: 'thin', color: { argb: headDividerArgb } },
        };

        if (cSpan === 1) {
          colWidths[cellSpec.colIndex] = Math.max(colWidths[cellSpec.colIndex] ?? 16, Math.min(44, Math.max(11, cellSpec.label.length + 4)));
        }

        if (cSpan > 1 || rSpan > 1) {
          try {
            worksheet.mergeCells(targetRowIdx, cStart, targetRowIdx + rSpan - 1, cStart + cSpan - 1);
          } catch {
            // Ignorer si chevauchement déjà couvert
          }
        }
      });
    });

    currentRowIdx = headerStartRow + effectiveHeaderRows.length;

    const bodyStartRow = currentRowIdx;
    const bodyRows = table.rows.length > 0 ? table.rows : [headers.map(() => '—')];
    const { spanMap, hiddenSet } = buildBodyMergeLookup(table, useDesign);

    bodyRows.forEach((row, rIdx) => {
      const targetRowIdx = bodyStartRow + rIdx;
      const excelRow = worksheet.getRow(targetRowIdx);
      let maxLines = 1;

      headers.forEach((_, cIdx) => {
        const key = `${rIdx}:${cIdx}`;
        const rawVal = (row[cIdx] ?? '').trim() || '—';
        const isHidden = hiddenSet.has(key);
        const merge = spanMap.get(key);
        const rSpan = merge && merge.rowSpan > 1 ? merge.rowSpan : 1;
        const cSpan = merge && merge.colSpan > 1 ? merge.colSpan : 1;

        const visualStyle = resolveCellVisualStyle(table, rIdx, cIdx, rawVal, useDesign);
        const isRubriqueCol = isRubriqueDescTable && cIdx === 0;
        const isIndexCol = !isRubriqueDescTable && cIdx === 0 && ['no', 'n°', '#', 'code'].includes(headers[0].trim().toLowerCase());

        const cell = excelRow.getCell(cIdx + 1);
        if (!isHidden) {
          cell.value = rawVal;
        }
        const fgArgb = visualStyle?.bgColor ? toArgb(visualStyle.bgColor, 'FFFFFFFF') : 'FFFFFFFF';
        const txtArgb = visualStyle?.textColor ? toArgb(visualStyle.textColor, 'FF1E293B') : isRubriqueCol ? 'FF334155' : isIndexCol ? 'FF475569' : 'FF1E293B';

        cell.font = {
          name: 'Calibri',
          size: headers.length >= 11 ? 9 : 9.5,
          bold: Boolean(visualStyle?.bold || isRubriqueCol || rSpan > 1),
          color: { argb: txtArgb },
        };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: fgArgb },
        };
        cell.alignment = {
          vertical: rSpan > 1 || visualStyle?.bgColor ? 'middle' : 'top',
          horizontal: visualStyle?.align || (isIndexCol || rSpan > 1 ? 'center' : 'left'),
          wrapText: true,
        };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        };

        const suggestedWidth = isIndexCol ? 8 : isRubriqueCol ? 28 : Math.min(46, Math.max(14, rawVal.length + 3));
        colWidths[cIdx] = Math.max(colWidths[cIdx] ?? 14, suggestedWidth);

        if (rSpan === 1) {
          const wrappedLines = Math.max(rawVal.split(/\r?\n/).length, Math.ceil(rawVal.length / Math.max(18, colWidths[cIdx])));
          if (wrappedLines > maxLines) maxLines = wrappedLines;
        }

        if (!isHidden && (rSpan > 1 || cSpan > 1)) {
          try {
            worksheet.mergeCells(targetRowIdx, cIdx + 1, targetRowIdx + rSpan - 1, cIdx + 1 + cSpan - 1);
          } catch {
            // Ignorer si déjà fusionné
          }
        }
      });

      excelRow.height = Math.max(20, Math.min(110, maxLines * 14 + 6));
    });

    currentRowIdx = bodyStartRow + bodyRows.length;

    if (tIdx < sheetTables.length - 1) {
      const spacerRow = worksheet.getRow(currentRowIdx);
      spacerRow.height = 14;
      currentRowIdx += 1;
    }
  });

  colWidths.forEach((width, idx) => {
    worksheet.getColumn(idx + 1).width = width;
  });
}

export async function buildMissionStepExcelBuffer({ node, tables, themeId, designMode = 'auto', designPreset = 'auto', sheets }: ExportMissionStepExcelOptions): Promise<{
  buffer: Uint8Array;
  tableCount: number;
  sheetCount: number;
}> {
  const theme = getWorkflowTheme(themeId ?? loadSavedWorkflowTheme());
  const stylePalette = {
    headBgArgb: toArgb(theme.tableHeadBg, 'FF8B0000'),
    headTextArgb: toArgb(theme.tableHeadText, 'FFFFFFFF'),
    headDividerArgb: toArgb(theme.tableHeadDivider, 'FF5C0A0A'),
  };

  const resolvedSheets: ExcelSheetInput[] =
    Array.isArray(sheets) && sheets.length > 0
      ? sheets
          .filter((s) => Array.isArray(s.tables) && s.tables.length > 0)
          .map((s) => ({
            sheetName: s.sheetName,
            tables: resolveTablesForDesignMode(normalizeWorkflowBaseTables(s.tables), designMode, designPreset),
          }))
      : groupTablesIntoSheetInputs(resolveTablesForDesignMode(normalizeWorkflowBaseTables(tables), designMode, designPreset), node.label);

  const safeSheets = resolvedSheets.length > 0 ? resolvedSheets : [{ sheetName: node.label || 'Feuille 1', tables: [] }];

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'E-audit Workflow';
  workbook.created = new Date();

  const usedSheetNames = new Set<string>();
  let totalTableCount = 0;

  safeSheets.forEach((sheetGroup) => {
    const maxCols = sheetGroup.tables.reduce((max, tbl) => Math.max(max, tbl.headers.length), 1);
    const wsName = uniqueWorksheetName(sheetGroup.sheetName, usedSheetNames);
    const worksheet = workbook.addWorksheet(wsName, {
      views: [{ showGridLines: true }],
      pageSetup: {
        paperSize: 9,
        orientation: maxCols >= 5 ? 'landscape' : 'portrait',
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
      },
    });
    writeTablesToWorksheet(worksheet, sheetGroup.tables, stylePalette);
    totalTableCount += sheetGroup.tables.length;
  });

  const rawBuffer = await workbook.xlsx.writeBuffer();
  const bytes = rawBuffer instanceof Uint8Array ? rawBuffer : new Uint8Array(rawBuffer);

  return {
    buffer: bytes,
    tableCount: totalTableCount,
    sheetCount: safeSheets.length,
  };
}

export async function exportMissionStepToExcel(options: ExportMissionStepExcelOptions): Promise<ExportMissionStepExcelResult> {
  const formatPayload = buildFormatageDataForNode(options.node, options.session.client, '2026');
  const { buffer, tableCount, sheetCount } = await buildMissionStepExcelBuffer(options);

  const datePart = new Date().toISOString().slice(0, 10);
  const labelPart = sanitizeFilenameSegment(options.fileBaseName || options.node.label);
  const refPart = sanitizeFilenameSegment(formatPayload.reference);
  const sheetSuffix = sheetCount > 1 ? `_${sheetCount}onglets` : '';
  const designSuffix = options.designMode === 'with-design' ? '_Design' : options.designMode === 'without-design' ? '_Standard' : '';
  const filename = `${labelPart}${sheetSuffix}${designSuffix}_${refPart}_${datePart}.xlsx`;

  const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;
  const blob = new Blob([arrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  downloadBlob(blob, filename);

  return {
    filename,
    tableCount,
    sheetCount,
    byteLength: buffer.byteLength,
  };
}

export async function exportMultiNodesToMultiSheetExcel(options: { title: string; entries: Array<{ node: WorkflowTreeNode; tables: ParsedBaseTable[] }>; session: Pick<ClientSessionConfig, 'client' | 'userSignature'>; themeId?: WorkflowThemeId; designMode?: 'auto' | 'with-design' | 'without-design'; designPreset?: DesignModelingPresetId }): Promise<ExportMissionStepExcelResult> {
  const { title, entries, session, themeId, designMode = 'auto', designPreset = 'auto' } = options;

  const sheets: ExcelSheetInput[] = [];
  entries.forEach(({ node, tables }) => {
    const grouped = groupTablesIntoSheetInputs(tables, node.label);
    if (grouped.length === 1 && !tables.some((t) => Boolean(t.sheetName?.trim()))) {
      sheets.push({ sheetName: node.label, tables: grouped[0].tables });
    } else {
      grouped.forEach((g) => {
        sheets.push({
          sheetName: entries.length === 1 ? g.sheetName : `${node.label.slice(0, 14)} · ${g.sheetName}`,
          tables: g.tables,
        });
      });
    }
  });

  const anchorNode = entries[0]?.node ?? {
    id: 'multi-sheet-export',
    label: title,
    nodeType: 'folder' as const,
  };
  const { buffer, tableCount, sheetCount } = await buildMissionStepExcelBuffer({
    node: anchorNode,
    tables: [],
    sheets,
    session,
    themeId,
    designMode,
    designPreset,
  });

  const datePart = new Date().toISOString().slice(0, 10);
  const labelPart = sanitizeFilenameSegment(title || 'Export_Multi_Onglets');
  const designSuffix = designMode === 'with-design' ? '_Design' : designMode === 'without-design' ? '_Standard' : '';
  const filename = `${labelPart}_MultiOnglets_${sheetCount}onglets${designSuffix}_${datePart}.xlsx`;

  const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;
  const blob = new Blob([arrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  downloadBlob(blob, filename);

  return {
    filename,
    tableCount,
    sheetCount,
    byteLength: buffer.byteLength,
  };
}
