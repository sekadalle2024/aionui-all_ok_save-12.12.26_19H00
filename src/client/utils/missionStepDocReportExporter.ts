import type { MissionStepDocumentData } from '../types/missionStepDocument';
import type { DesignModelingPresetId } from '../types/tableDesign';
import type { ClientSessionConfig, WorkflowTreeNode } from '../types/workflow';
import { downloadBlob, sanitizeFilenameSegment } from './exportHelpers';
import { buildDefaultMissionStepReportDocument } from './missionStepDocumentModel';
import { buildFormatageDataForNode, normalizeWorkflowBaseTables, type ParsedBaseTable } from './missionStepsFormatData';
import { buildBodyMergeLookup, getEffectiveHeaderRows, hasActiveDesignModeling, resolveCellVisualStyle, resolveTablesForDesignMode } from './tableDesignModeling';
import { getWorkflowTheme, loadSavedWorkflowTheme, type WorkflowThemeId } from './workflowTheme';

export interface ExportMissionStepDocReportOptions {
  node: WorkflowTreeNode;
  tables: ParsedBaseTable[];
  document?: MissionStepDocumentData | null;
  session: Pick<ClientSessionConfig, 'client' | 'userSignature'>;
  themeId?: WorkflowThemeId;
  designMode?: 'auto' | 'with-design' | 'without-design';
  designPreset?: DesignModelingPresetId;
}

export interface ExportMissionStepDocReportResult {
  filename: string;
  tableCount: number;
  blockCount: number;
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

function renderReportTableHtml(table: ParsedBaseTable, brandRed: string, brandDivider: string, tintColBg: string): string {
  const headers = table.headers.length > 0 ? table.headers : ['Information'];
  const useDesign = hasActiveDesignModeling(table);
  const isRubriqueDescTable = headers.length === 2 && headers[0].trim().toLowerCase() === 'rubrique' && headers[1].trim().toLowerCase() === 'description';

  const colWidths = computeColumnWidths(headers, isRubriqueDescTable);
  const effectiveHeaderRows = getEffectiveHeaderRows(table, useDesign);
  const isMultiLevelHeader = effectiveHeaderRows.length > 1;
  const headerFontSize = headers.length >= 11 ? '8pt' : isMultiLevelHeader ? '8.5pt' : '9.5pt';
  const bodyFontSize = headers.length >= 11 ? '8pt' : '9.5pt';
  const padCss = headers.length >= 11 ? '4.5pt 5pt' : '5.5pt 9pt';

  const theadRowsHtml = effectiveHeaderRows
    .map((hRow) => {
      const ths = hRow
        .map((cell) => {
          const cSpan = cell.colSpan && cell.colSpan > 1 ? cell.colSpan : 1;
          const rSpan = cell.rowSpan && cell.rowSpan > 1 ? cell.rowSpan : 1;
          const spanAttrs = `${cSpan > 1 ? ` colspan="${cSpan}"` : ''}${rSpan > 1 ? ` rowspan="${rSpan}"` : ''}`;
          const width = sumSpanWidth(colWidths, cell.colIndex, cSpan);
          const cellBg = cell.bgColor || brandRed;
          const align = isRubriqueDescTable || isMultiLevelHeader || cSpan > 1 || rSpan > 1 ? 'center' : 'left';
          return `<th${spanAttrs} bgcolor="${cellBg}" width="${width}" style="width:${width}; background-color:${cellBg}; color:#FFFFFF; font-family:'Calibri','Segoe UI',Arial,sans-serif; font-size:${headerFontSize}; font-weight:700; text-align:${align}; vertical-align:middle; padding:${padCss}; border:1pt solid ${brandDivider};">${escapeHtml(cell.label)}</th>`;
        })
        .join('');
      return `<tr bgcolor="${brandRed}" style="background-color:${brandRed}; color:#FFFFFF; page-break-inside:avoid;">${ths}</tr>`;
    })
    .join('\n    ');

  const rows = table.rows.length > 0 ? table.rows : [headers.map(() => '—')];
  const { spanMap, hiddenSet } = buildBodyMergeLookup(table, useDesign);

  const bodyRows = rows
    .map((row, rIdx) => {
      const tds = headers
        .map((_, cIdx) => {
          const key = `${rIdx}:${cIdx}`;
          if (hiddenSet.has(key)) return '';
          const merge = spanMap.get(key);
          const rSpan = merge && merge.rowSpan > 1 ? merge.rowSpan : 1;
          const cSpan = merge && merge.colSpan > 1 ? merge.colSpan : 1;
          const spanAttrs = `${rSpan > 1 ? ` rowspan="${rSpan}"` : ''}${cSpan > 1 ? ` colspan="${cSpan}"` : ''}`;

          const cellValue = row[cIdx] ?? '';
          const visualStyle = resolveCellVisualStyle(table, rIdx, cIdx, cellValue, useDesign);
          const isRubriqueCol = isRubriqueDescTable && cIdx === 0;
          const cellBg = visualStyle?.bgColor || (isRubriqueCol ? tintColBg : '#FFFFFF');
          const fontWeight = visualStyle?.bold || isRubriqueCol || rSpan > 1 ? '700' : '400';
          const color = visualStyle?.textColor || '#1E293B';
          const textAlign = visualStyle?.align || (rSpan > 1 ? 'center' : 'left');
          const verticalAlign = rSpan > 1 || visualStyle?.bgColor ? 'middle' : 'top';
          const width = sumSpanWidth(colWidths, cIdx, cSpan);

          return `<td${spanAttrs} bgcolor="${cellBg}" width="${width}" style="width:${width}; background-color:${cellBg}; color:${color}; font-family:'Calibri','Segoe UI',Arial,sans-serif; font-size:${bodyFontSize}; font-weight:${fontWeight}; line-height:1.4; text-align:${textAlign}; vertical-align:${verticalAlign}; padding:${padCss}; border:1pt solid #CBD5E1; mso-border-alt:solid #CBD5E1 .5pt;">${formatCellHtml(cellValue)}</td>`;
        })
        .join('');
      return `<tr style="page-break-inside:avoid;">${tds}</tr>`;
    })
    .join('');

  return `<table cellpadding="0" cellspacing="0" border="1" width="100%" style="width:100%; border-collapse:collapse; margin-top:6pt; margin-bottom:10pt; border-color:#CBD5E1;">
  <thead>
    ${theadRowsHtml}
  </thead>
  <tbody>
    ${bodyRows}
  </tbody>
</table>
<p style="margin:0; padding:0; font-size:6pt; line-height:6pt;">&nbsp;</p>`;
}

export function buildMissionStepDocReportHtml({ node, tables, document: providedDocument, session, themeId, designMode = 'auto', designPreset = 'auto' }: ExportMissionStepDocReportOptions): string {
  const theme = getWorkflowTheme(themeId ?? loadSavedWorkflowTheme());
  const brandRed = theme.isLight ? '#8B0000' : theme.tableHeadBg;
  const brandDivider = theme.isLight ? '#5C0A0A' : theme.tableHeadDivider;
  const tintColBg = theme.id === 'orange' ? '#FFF2E8' : theme.id === 'rose' ? '#FDF0F6' : theme.id === 'marron' ? '#F6EFEA' : '#F5E6EA';

  const normalizedTables = resolveTablesForDesignMode(normalizeWorkflowBaseTables(tables), designMode, designPreset);
  const reportDoc = providedDocument && providedDocument.blocks.length > 0 ? providedDocument : buildDefaultMissionStepReportDocument(node, normalizedTables, session.client);

  const tableById = new Map<string, ParsedBaseTable>();
  normalizedTables.forEach((t) => {
    if (t.id) tableById.set(t.id, t);
  });

  const formatPayload = buildFormatageDataForNode(node, session.client, '2026');
  const maxCols = normalizedTables.reduce((max, tbl) => Math.max(max, tbl.headers.length), 0);
  const pageSizeCss = maxCols >= 7 ? '29.7cm 21cm' : '21cm 29.7cm';

  const renderedBlocks = reportDoc.blocks
    .map((block) => {
      if (block.type === 'page-break') {
        return '<p style="page-break-before:always; margin:0; padding:0; font-size:1pt; line-height:1pt;">&nbsp;</p>';
      }
      if (block.type === 'heading') {
        if (block.level === 1) {
          return `<h1 style="font-family:'Calibri','Segoe UI',Arial,sans-serif; font-size:15pt; font-weight:700; color:${brandRed}; margin:14pt 0 10pt 0; padding-bottom:4pt; border-bottom:1.5pt solid ${brandRed}; page-break-after:avoid;">${escapeHtml(block.text)}</h1>`;
        }
        if (block.level === 2) {
          return `<h2 style="font-family:'Calibri','Segoe UI',Arial,sans-serif; font-size:12pt; font-weight:700; color:#1E293B; margin:12pt 0 6pt 0; page-break-after:avoid;">${escapeHtml(block.text)}</h2>`;
        }
        return `<h3 style="font-family:'Calibri','Segoe UI',Arial,sans-serif; font-size:10.5pt; font-weight:700; color:${brandRed}; margin:9pt 0 4pt 0; page-break-after:avoid;">${escapeHtml(block.text)}</h3>`;
      }
      if (block.type === 'paragraph') {
        if (block.listType === 'bullet') {
          return `<p style="font-family:'Calibri','Segoe UI',Arial,sans-serif; font-size:10pt; color:#1E293B; line-height:1.45; margin:0 0 5pt 18pt; text-indent:-10pt;">&#8226;&nbsp; ${escapeHtml(block.text)}</p>`;
        }
        return `<p style="font-family:'Calibri','Segoe UI',Arial,sans-serif; font-size:10pt; color:#1E293B; line-height:1.48; margin:0 0 7pt 0; text-align:justify;">${escapeHtml(block.text)}</p>`;
      }
      if (block.type === 'table') {
        const tbl = (block.tableId ? tableById.get(block.tableId) : undefined) ?? (typeof block.tableIndex === 'number' ? normalizedTables[block.tableIndex] : undefined);
        if (!tbl) return '';
        return renderReportTableHtml(tbl, brandRed, brandDivider, tintColBg);
      }
      return '';
    })
    .join('\n');

  const safeHeaderText = escapeHtml(reportDoc.headerText || `Logiciel E-audit Pro – ${node.label}`);
  const safeFooterText = escapeHtml(reportDoc.footerText || `Automatisez vos activités d'audit, risques et contrôles · ${session.client}`);

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(node.label)} — Rapport ${escapeHtml(formatPayload.reference)}</title>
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
    margin: ${maxCols >= 10 ? '1.5cm 1.2cm 1.5cm 1.2cm' : '2.2cm 2cm 2.2cm 2cm'};
    mso-header-margin: 1cm;
    mso-footer-margin: 1cm;
    mso-header: h1;
    mso-footer: f1;
    mso-paper-source: 0;
  }
  div.Section1 {
    page: Section1;
  }
  p.MsoHeader, div.MsoHeader {
    margin: 0;
    font-family: 'Calibri', 'Segoe UI', Arial, sans-serif;
    font-size: 8.5pt;
    color: #9B3B4E;
  }
  p.MsoFooter, div.MsoFooter {
    margin: 0;
    font-family: 'Calibri', 'Segoe UI', Arial, sans-serif;
    font-size: 8.5pt;
    color: #94A3B8;
    text-align: center;
  }
  body {
    margin: 0;
    padding: 0;
    background-color: #FFFFFF;
    color: #1E293B;
    font-family: 'Calibri', 'Segoe UI', Arial, sans-serif;
    font-size: 10pt;
  }
</style>
</head>
<body bgcolor="#FFFFFF">
<div class="Section1">
${renderedBlocks}
</div>

<div style="mso-element:header" id="h1">
  <p class="MsoHeader" style="border-bottom:1pt solid ${brandRed}; padding-bottom:3pt; color:${brandRed}; font-size:8.5pt;">
    ${safeHeaderText}
  </p>
</div>

<div style="mso-element:footer" id="f1">
  <p class="MsoFooter" style="font-size:8.5pt; color:#94A3B8; text-align:center;">
    ${safeFooterText} &#8212; Page <span style="mso-field-code:'PAGE'">1</span> / <span style="mso-field-code:'NUMPAGES'">1</span>
  </p>
</div>
</body>
</html>`;
}

export function exportMissionStepReportToDoc(options: ExportMissionStepDocReportOptions): ExportMissionStepDocReportResult {
  const normalizedTables = resolveTablesForDesignMode(normalizeWorkflowBaseTables(options.tables), options.designMode ?? 'auto', options.designPreset ?? 'auto');
  const formatPayload = buildFormatageDataForNode(options.node, options.session.client, '2026');
  const html = buildMissionStepDocReportHtml({
    ...options,
    tables: normalizedTables,
  });

  const datePart = new Date().toISOString().slice(0, 10);
  const labelPart = sanitizeFilenameSegment(options.node.label);
  const refPart = sanitizeFilenameSegment(formatPayload.reference);
  const designSuffix = options.designMode === 'with-design' ? '_Design' : options.designMode === 'without-design' ? '_Standard' : '';
  const filename = `${labelPart}_Rapport${designSuffix}_${refPart}_${datePart}.doc`;

  const blob = new Blob(['\ufeff', html], {
    type: 'application/msword;charset=utf-8',
  });
  downloadBlob(blob, filename);

  return {
    filename,
    tableCount: normalizedTables.length,
    blockCount: options.document?.blocks.length ?? normalizedTables.length,
    html,
  };
}
