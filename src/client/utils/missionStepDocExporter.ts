import type { DesignModelingPresetId } from '../types/tableDesign';
import type { ClientSessionConfig, WorkflowTreeNode } from '../types/workflow';
import { downloadBlob, sanitizeFilenameSegment } from './exportHelpers';
import { buildFormatageDataForNode, normalizeWorkflowBaseTables, type ParsedBaseTable } from './missionStepsFormatData';
import { buildBodyMergeLookup, getEffectiveHeaderRows, hasActiveDesignModeling, resolveCellVisualStyle, resolveTablesForDesignMode } from './tableDesignModeling';
import { getWorkflowTheme, loadSavedWorkflowTheme, type WorkflowThemeId } from './workflowTheme';

export interface ExportMissionStepDocOptions {
  node: WorkflowTreeNode;
  tables: ParsedBaseTable[];
  session: Pick<ClientSessionConfig, 'client' | 'userSignature'>;
  themeId?: WorkflowThemeId;
  designMode?: 'auto' | 'with-design' | 'without-design';
  designPreset?: DesignModelingPresetId;
}

export interface ExportMissionStepDocResult {
  filename: string;
  tableCount: number;
  html: string;
}

function escapeHtml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatCellHtml(value: string): string {
  const clean = (value ?? '').trim();
  if (!clean) return '&#8212;';
  return escapeHtml(clean).replace(/\r?\n/g, '<br/>');
}

function computeColumnWidths(headers: string[], isRubriqueDescTable: boolean): string[] {
  if (isRubriqueDescTable && headers.length === 2) {
    return ['28%', '72%'];
  }
  const count = headers.length;
  if (count <= 0) return [];
  if (count === 1) return ['100%'];

  const firstNormalized = headers[0].trim().toLowerCase();
  const hasNarrowIndexCol = firstNormalized === 'no' || firstNormalized === 'n°' || firstNormalized === '#' || firstNormalized === 'code';

  if (hasNarrowIndexCol && count >= 3) {
    const firstWidth = count >= 12 ? 4 : count >= 6 ? 5 : 8;
    const restWidth = Math.floor((100 - firstWidth) / (count - 1));
    const remainder = 100 - firstWidth - restWidth * (count - 1);
    return headers.map((_, idx) => {
      if (idx === 0) return `${firstWidth}%`;
      if (idx === count - 1) return `${restWidth + remainder}%`;
      return `${restWidth}%`;
    });
  }

  const base = Math.floor(100 / count);
  const rem = 100 - base * count;
  return headers.map((_, idx) => `${idx === count - 1 ? base + rem : base}%`);
}

function sumSpanWidth(colWidths: string[], startCol: number, span: number): string {
  if (span <= 1) return colWidths[startCol] || 'auto';
  let total = 0;
  for (let i = 0; i < span; i++) {
    const w = colWidths[startCol + i];
    if (!w || !w.endsWith('%')) return 'auto';
    total += Number.parseFloat(w) || 0;
  }
  return total > 0 ? `${total}%` : 'auto';
}

export function buildMissionStepDocHtml({ node, tables, session, themeId, designMode = 'auto', designPreset = 'auto' }: ExportMissionStepDocOptions): string {
  const theme = getWorkflowTheme(themeId ?? loadSavedWorkflowTheme());
  const headBg = theme.tableHeadBg;
  const headText = theme.tableHeadText;
  const headDivider = theme.tableHeadDivider;
  const normalizedTables = resolveTablesForDesignMode(normalizeWorkflowBaseTables(tables), designMode, designPreset);
  const formatPayload = buildFormatageDataForNode(node, session.client, '2026');
  const maxCols = normalizedTables.reduce((max, tbl) => Math.max(max, tbl.headers.length), 0);
  const isLandscape = maxCols >= 5;
  const pageSizeCss = isLandscape ? '29.7cm 21cm' : '21cm 29.7cm';

  const tableBlocks = normalizedTables.map((table) => {
    const headers = table.headers.length > 0 ? table.headers : ['Information'];
    const useDesign = hasActiveDesignModeling(table);
    const isRubriqueDescTable = headers.length === 2 && headers[0].trim().toLowerCase() === 'rubrique' && headers[1].trim().toLowerCase() === 'description';

    const colWidths = computeColumnWidths(headers, isRubriqueDescTable);
    const effectiveHeaderRows = getEffectiveHeaderRows(table, useDesign);
    const isMultiLevelHeader = effectiveHeaderRows.length > 1;
    const headerFontSize = headers.length >= 11 ? '8pt' : isMultiLevelHeader ? '8.5pt' : '9.5pt';
    const bodyFontSize = headers.length >= 11 ? '8pt' : '9pt';
    const cellPad = headers.length >= 11 ? '5pt 5pt' : '7pt 10pt';
    const headPad = headers.length >= 11 ? '5pt 5pt' : '8pt 10pt';

    const theadRowsHtml = effectiveHeaderRows
      .map((hRow) => {
        const ths = hRow
          .map((cell) => {
            const cSpan = cell.colSpan && cell.colSpan > 1 ? cell.colSpan : 1;
            const rSpan = cell.rowSpan && cell.rowSpan > 1 ? cell.rowSpan : 1;
            const spanAttrs = `${cSpan > 1 ? ` colspan="${cSpan}"` : ''}${rSpan > 1 ? ` rowspan="${rSpan}"` : ''}`;
            const width = sumSpanWidth(colWidths, cell.colIndex, cSpan);
            const cellBg = cell.bgColor || headBg;
            const textAlign = isMultiLevelHeader || cSpan > 1 || rSpan > 1 ? 'center' : 'left';
            return `<th${spanAttrs} bgcolor="${cellBg}" width="${width}" style="width:${width}; background-color:${cellBg}; color:${headText}; font-family:'Calibri','Segoe UI',Arial,sans-serif; font-size:${headerFontSize}; font-weight:700; text-align:${textAlign}; vertical-align:middle; padding:${headPad}; border-top:1pt solid ${headDivider}; border-bottom:1.25pt solid ${headDivider}; border-left:1pt solid ${headDivider}; border-right:1pt solid ${headDivider};">${escapeHtml(cell.label)}</th>`;
          })
          .join('');
        return `<tr bgcolor="${headBg}" style="background-color:${headBg}; color:${headText}; page-break-inside:avoid;">${ths}</tr>`;
      })
      .join('\n      ');

    const rows = table.rows.length > 0 ? table.rows : [headers.map(() => '—')];
    const { spanMap, hiddenSet } = buildBodyMergeLookup(table, useDesign);

    const bodyRows = rows
      .map((row, rIdx) => {
        const tds = headers
          .map((_, cIdx) => {
            const coordKey = `${rIdx}:${cIdx}`;
            if (hiddenSet.has(coordKey)) return '';

            const merge = spanMap.get(coordKey);
            const rSpan = merge && merge.rowSpan > 1 ? merge.rowSpan : 1;
            const cSpan = merge && merge.colSpan > 1 ? merge.colSpan : 1;
            const spanAttrs = `${rSpan > 1 ? ` rowspan="${rSpan}"` : ''}${cSpan > 1 ? ` colspan="${cSpan}"` : ''}`;

            const cellValue = row[cIdx] ?? '';
            const visualStyle = resolveCellVisualStyle(table, rIdx, cIdx, cellValue, useDesign);
            const isRubriqueCol = isRubriqueDescTable && cIdx === 0;
            const isIndexCol = !isRubriqueDescTable && cIdx === 0 && ['no', 'n°', '#'].includes(headers[0].trim().toLowerCase());

            const bg = visualStyle?.bgColor || '#FFFFFF';
            const color = visualStyle?.textColor || (isRubriqueCol ? '#334155' : isIndexCol ? '#475569' : '#1E293B');
            const fontWeight = visualStyle?.bold || isRubriqueCol || rSpan > 1 ? '700' : '400';
            const textAlign = visualStyle?.align || (isIndexCol || rSpan > 1 ? 'center' : 'left');
            const verticalAlign = rSpan > 1 || visualStyle?.bgColor ? 'middle' : 'top';
            const width = sumSpanWidth(colWidths, cIdx, cSpan);

            return `<td${spanAttrs} bgcolor="${bg}" width="${width}" style="width:${width}; background-color:${bg}; color:${color}; font-family:'Calibri','Segoe UI',Arial,sans-serif; font-size:${bodyFontSize}; font-weight:${fontWeight}; line-height:1.4; text-align:${textAlign}; vertical-align:${verticalAlign}; padding:${cellPad}; border:1pt solid #94A3B8; mso-border-alt:solid #94A3B8 .75pt;">${formatCellHtml(cellValue)}</td>`;
          })
          .join('');
        return `<tr bgcolor="#FFFFFF" style="background-color:#FFFFFF; page-break-inside:avoid;">${tds}</tr>`;
      })
      .join('');

    return `<div class="eaudit-table-card" style="background-color:#FFFFFF; border:1px solid #CBD5E1; border-right:2px solid #94A3B8; border-bottom:3px solid #94A3B8; border-radius:8px; box-shadow:0 6px 18px -3px rgba(15,23,42,0.22), 0 3px 8px -2px rgba(15,23,42,0.14); overflow:hidden; page-break-inside:avoid;">
  <table cellpadding="0" cellspacing="0" border="1" width="100%" style="width:100%; border-collapse:collapse; mso-table-lspace:0pt; mso-table-rspace:0pt; background-color:#FFFFFF; border-color:#94A3B8;">
    <thead>
      ${theadRowsHtml}
    </thead>
    <tbody>
      ${bodyRows}
    </tbody>
  </table>
</div>`;
  });

  const tableSpacerHtml = '<p class="eaudit-table-spacer" style="margin:0; padding:0; font-size:16pt; line-height:18pt; mso-line-height-rule:exactly; mso-margin-top-alt:6pt; mso-margin-bottom-alt:6pt;">&nbsp;</p>';
  const tablesHtml = tableBlocks.join(`\n${tableSpacerHtml}\n`);

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(node.label)} — ${escapeHtml(formatPayload.reference)}</title>
<!--[if gte mso 9]>
<xml>
  <w:WordDocument>
    <w:View>Print</w:View>
    <w:Zoom>100</w:Zoom>
    <w:DoNotOptimizeForBrowser/>
  </w:WordDocument>
</xml>
<![endif]-->
<style>
  @page Section1 {
    size: ${pageSizeCss};
    margin: ${maxCols >= 10 ? '1.0cm 1.0cm 1.0cm 1.0cm' : '1.5cm 1.5cm 1.5cm 1.5cm'};
    mso-header-margin: 0.8cm;
    mso-footer-margin: 0.8cm;
    mso-paper-source: 0;
  }
  div.Section1 {
    page: Section1;
  }
  body {
    margin: 0;
    padding: 16pt;
    background-color: #FFFFFF;
    color: #1E293B;
    font-family: 'Calibri', 'Segoe UI', Arial, sans-serif;
    font-size: 9.5pt;
  }
</style>
</head>
<body bgcolor="#FFFFFF">
<div class="Section1">
${tablesHtml}
</div>
</body>
</html>`;
}

export function exportMissionStepToDoc(options: ExportMissionStepDocOptions): ExportMissionStepDocResult {
  const normalizedTables = resolveTablesForDesignMode(normalizeWorkflowBaseTables(options.tables), options.designMode ?? 'auto', options.designPreset ?? 'auto');
  const formatPayload = buildFormatageDataForNode(options.node, options.session.client, '2026');
  const html = buildMissionStepDocHtml({
    ...options,
    tables: normalizedTables,
  });

  const datePart = new Date().toISOString().slice(0, 10);
  const labelPart = sanitizeFilenameSegment(options.node.label);
  const refPart = sanitizeFilenameSegment(formatPayload.reference);
  const designSuffix = options.designMode === 'with-design' ? '_Design' : options.designMode === 'without-design' ? '_Standard' : '';
  const filename = `${labelPart}${designSuffix}_${refPart}_${datePart}.doc`;

  const blob = new Blob(['\ufeff', html], {
    type: 'application/msword;charset=utf-8',
  });
  downloadBlob(blob, filename);

  return {
    filename,
    tableCount: normalizedTables.length,
    html,
  };
}
