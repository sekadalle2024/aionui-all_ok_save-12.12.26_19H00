import type { MissionStepDocumentData } from '../types/missionStepDocument';
import type { TableBodyMerge, TableCellStyle, TableDesignMode, TableHeaderCell } from '../types/tableDesign';
import type { MissionStepFormatType, WorkflowTreeNode } from '../types/workflow';

export interface ParsedBaseTable {
  id: string;
  title: string;
  sheetName?: string;
  sheetIndex?: number;
  headers: string[];
  rows: string[][];
  headerRows?: TableHeaderCell[][];
  bodyMerges?: TableBodyMerge[];
  cellStyles?: Record<string, TableCellStyle>;
  designMode?: TableDesignMode;
  appliedDesigns?: string[];
}

export interface MissionStepFormatPayload {
  stepKey: string;
  formatType: MissionStepFormatType;
  reference: string;
  phase: string;
  norme: string;
  sourceDocFormat?: 'docx' | 'xlsx' | 'pdf' | 'csv';
  sourceSummary?: string;
  baseTables: ParsedBaseTable[];
}

export function normalizeWorkflowBaseTables(tables: ParsedBaseTable[]): ParsedBaseTable[] {
  return (tables || []).map((tbl, idx) => {
    const rawHeaders = Array.isArray(tbl.headers) ? tbl.headers : [];
    const colCount = Math.max(rawHeaders.length, ...(Array.isArray(tbl.rows) ? tbl.rows.map((r) => (Array.isArray(r) ? r.length : 0)) : [0]), 1);
    const headers = Array.from({ length: colCount }, (_, ci) => {
      const h = rawHeaders[ci];
      return typeof h === 'string' && h.trim().length > 0 ? h.trim() : `Colonne ${ci + 1}`;
    });
    const rawRows = Array.isArray(tbl.rows) && tbl.rows.length > 0 ? tbl.rows : [headers.map(() => '—')];
    const rows = rawRows.map((row) => {
      const arr = Array.isArray(row) ? row : [];
      return Array.from({ length: colCount }, (_, ci) => (arr[ci] !== undefined && arr[ci] !== null ? String(arr[ci]) : ''));
    });

    return {
      ...tbl,
      id: tbl.id && String(tbl.id).trim().length > 0 ? String(tbl.id).trim() : `tbl-${idx + 1}`,
      title: tbl.title && String(tbl.title).trim().length > 0 ? String(tbl.title).trim() : `table ${idx + 1}`,
      headers,
      rows,
    };
  });
}

export function buildFormatageDataForNode(node: WorkflowTreeNode, clientName = 'E-audit Client', exercice = '2026'): MissionStepFormatPayload {
  const stepKey =
    node.stepKey ||
    node.id
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') ||
    'etape-mission';
  const formatType: MissionStepFormatType = node.formatType || 1;
  const reference = node.reference || `REF-${stepKey.slice(0, 12).toUpperCase()}-${exercice}`;
  const phase = node.phase || 'Travaux de mission';
  const norme = node.norme || 'Norme 13.6 Programme de travail';

  const baseTables: ParsedBaseTable[] = [
    {
      id: `${node.id}-meta`,
      title: 'Identification de l’étape',
      headers: ['Rubrique', 'Description'],
      rows: [
        ['Etape de mission', node.label || 'Étape de mission'],
        ['Client / Entité', clientName],
        ['Exercice', exercice],
        ['Norme', norme],
        ['Référence', reference],
      ],
    },
  ];

  return {
    stepKey,
    formatType,
    reference,
    phase,
    norme,
    baseTables,
  };
}

export function buildAuditTresorerie2026Children(_scope: 'user' | 'team' = 'user'): WorkflowTreeNode[] {
  return [];
}

function normalizeCssColorToHex(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed === 'transparent' || trimmed === 'none' || trimmed === 'inherit') return undefined;
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.toUpperCase();
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    const [, r, g, b] = trimmed.match(/^#(.)(.)(.)$/) || [];
    if (r && g && b) return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  const rgbMatch = trimmed.match(/rgba?\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) {
    const hex = [rgbMatch[1], rgbMatch[2], rgbMatch[3]]
      .map((v) =>
        Math.max(0, Math.min(255, Number.parseInt(v, 10) || 0))
          .toString(16)
          .padStart(2, '0')
      )
      .join('');
    return `#${hex.toUpperCase()}`;
  }
  return undefined;
}

function isNeutralCssBg(hex?: string): boolean {
  if (!hex) return true;
  const u = hex.toUpperCase();
  return u === '#FFFFFF' || u === '#F8FAFC' || u === '#F1F5F9' || u === '#F9FAFB' || u === '#111827' || u === '#1F2937';
}

function escapeHtmlAttrOrText(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function extractDomCellText(cell: Element): string {
  const clone = cell.cloneNode(true) as Element;
  clone.querySelectorAll('select').forEach((sel) => {
    const val = sel.value || sel.getAttribute('data-selected-value') || '';
    sel.replaceWith(document.createTextNode(val));
  });
  clone.querySelectorAll('br').forEach((br) => br.replaceWith(document.createTextNode('\n')));
  return (clone.textContent || '').replace(/\r/g, '').trim();
}

export function extractParsedTableFromDomElement(tableEl: HTMLTableElement, index: number, explicitTitle?: string): ParsedBaseTable {
  const theadRows = Array.from(tableEl.querySelectorAll('thead > tr'));
  const tbodyRows = Array.from(tableEl.querySelectorAll('tbody > tr'));
  let allRows: HTMLTableRowElement[];
  let headerRowCount = 0;

  if (theadRows.length > 0) {
    headerRowCount = theadRows.length;
    allRows = [...theadRows, ...tbodyRows] as HTMLTableRowElement[];
  } else {
    const directRows = Array.from(tableEl.querySelectorAll('tr'));
    allRows = directRows as HTMLTableRowElement[];
    headerRowCount = allRows.length > 0 ? 1 : 0;
  }

  interface DomSlot {
    text: string;
    isAnchor: boolean;
    colSpan: number;
    rowSpan: number;
    bgColor?: string;
    textColor?: string;
    bold?: boolean;
    align?: 'left' | 'center' | 'right';
  }

  const grid: Array<Array<DomSlot | undefined>> = [];
  for (let r = 0; r < allRows.length; r++) {
    if (!grid[r]) grid[r] = [];
    const cells = Array.from(allRows[r].querySelectorAll(':scope > th, :scope > td'));
    let cCursor = 0;
    for (const cellEl of cells) {
      while (grid[r][cCursor] !== undefined) {
        cCursor++;
      }
      const cSpan = Math.max(1, Number.parseInt(cellEl.getAttribute('colspan') || '1', 10) || 1);
      const rSpan = Math.max(1, Number.parseInt(cellEl.getAttribute('rowspan') || '1', 10) || 1);
      const text = extractDomCellText(cellEl);
      const htmlCell = cellEl as HTMLElement;
      let bgColor = normalizeCssColorToHex(htmlCell.style?.backgroundColor) || normalizeCssColorToHex(cellEl.getAttribute('bgcolor'));
      let textColor = normalizeCssColorToHex(htmlCell.style?.color);
      let bold = htmlCell.style?.fontWeight === '700' || htmlCell.style?.fontWeight === 'bold';
      let align = (htmlCell.style?.textAlign as 'left' | 'center' | 'right') || undefined;

      if (cellEl.classList.contains('eaudit-cell-risk-high')) {
        bgColor = '#FF0000';
        textColor = '#000000';
        bold = true;
        align = 'center';
      } else if (cellEl.classList.contains('eaudit-cell-risk-med')) {
        bgColor = '#FFFF00';
        textColor = '#000000';
        bold = true;
        align = 'center';
      } else if (cellEl.classList.contains('eaudit-cell-risk-low')) {
        bgColor = '#00B050';
        textColor = '#000000';
        bold = true;
        align = 'center';
      }

      for (let dr = 0; dr < rSpan; dr++) {
        const rr = r + dr;
        if (!grid[rr]) grid[rr] = [];
        for (let dc = 0; dc < cSpan; dc++) {
          const cc = cCursor + dc;
          if (grid[rr][cc] !== undefined) continue;
          grid[rr][cc] = {
            text,
            isAnchor: dr === 0 && dc === 0,
            colSpan: cSpan,
            rowSpan: rSpan,
            bgColor,
            textColor,
            bold,
            align,
          };
        }
      }
      cCursor += cSpan;
    }
  }

  const maxCols = Math.max(
    1,
    grid.reduce((acc, row) => Math.max(acc, row.length), 0)
  );
  const effectiveHeaderCount = headerRowCount > 0 ? Math.min(headerRowCount, Math.max(1, grid.length)) : 1;

  const headerRows: TableHeaderCell[][] = [];
  let hasDesign = tableEl.hasAttribute('data-design-table') || tableEl.classList.contains('eaudit-design-table') || effectiveHeaderCount > 1;

  for (let r = 0; r < effectiveHeaderCount; r++) {
    const hCells: TableHeaderCell[] = [];
    for (let c = 0; c < maxCols; c++) {
      const slot = grid[r]?.[c];
      if (!slot || !slot.isAnchor) continue;
      const clampedRSpan = Math.min(slot.rowSpan, effectiveHeaderCount - r);
      const clampedCSpan = Math.min(slot.colSpan, maxCols - c);
      if (clampedCSpan > 1 || clampedRSpan > 1) hasDesign = true;
      const isDefaultHeaderBg = slot.bgColor && (slot.bgColor.toUpperCase() === '#6B1102' || slot.bgColor.toUpperCase() === '#8B0000' || isNeutralCssBg(slot.bgColor));
      hCells.push({
        label: slot.text || `Colonne ${c + 1}`,
        colIndex: c,
        colSpan: clampedCSpan,
        rowSpan: clampedRSpan,
        ...(slot.bgColor && !isDefaultHeaderBg ? { bgColor: slot.bgColor } : {}),
      });
    }
    headerRows.push(hCells);
  }

  const leafHeaders: string[] = [];
  for (let c = 0; c < maxCols; c++) {
    let found = '';
    for (let r = effectiveHeaderCount - 1; r >= 0; r--) {
      const t = (grid[r]?.[c]?.text || '').trim();
      if (t) {
        found = t;
        break;
      }
    }
    leafHeaders.push(found || `Colonne ${c + 1}`);
  }

  const bodySlice = grid.slice(effectiveHeaderCount);
  const rows: string[][] = [];
  const bodyMerges: TableBodyMerge[] = [];
  const cellStyles: Record<string, TableCellStyle> = {};

  for (let bR = 0; bR < bodySlice.length; bR++) {
    const rowArr: string[] = [];
    for (let c = 0; c < maxCols; c++) {
      const slot = bodySlice[bR]?.[c];
      rowArr.push(slot?.text ?? '');
      if (slot && slot.isAnchor) {
        const rSpan = Math.min(slot.rowSpan, bodySlice.length - bR);
        const cSpan = Math.min(slot.colSpan, maxCols - c);
        if (rSpan > 1 || cSpan > 1) {
          hasDesign = true;
          bodyMerges.push({ row: bR, col: c, rowSpan: rSpan, colSpan: cSpan });
        }
      }
      if (slot?.bgColor && !isNeutralCssBg(slot.bgColor)) {
        hasDesign = true;
        cellStyles[`${bR}:${c}`] = {
          bgColor: slot.bgColor,
          ...(slot.textColor ? { textColor: slot.textColor } : {}),
          ...(slot.bold ? { bold: true } : {}),
          ...(slot.align ? { align: slot.align } : {}),
        };
      }
    }
    rows.push(rowArr);
  }

  const title = explicitTitle || tableEl.getAttribute('data-table-title') || `table ${index + 1}`;
  const id = tableEl.getAttribute('data-table-id') || tableEl.getAttribute('data-stable-table-id') || `dom-tbl-${index + 1}`;

  return {
    id,
    title,
    headers: leafHeaders,
    rows: rows.length > 0 ? rows : [leafHeaders.map(() => '—')],
    ...(hasDesign ? { headerRows } : {}),
    ...(bodyMerges.length > 0 ? { bodyMerges } : {}),
    ...(Object.keys(cellStyles).length > 0 ? { cellStyles } : {}),
    ...(hasDesign ? { designMode: 'with-design' as const } : {}),
  };
}

export function extractParsedTablesFromMessageElement(messageContainer: Element | null, fallbackTable?: HTMLTableElement | null): ParsedBaseTable[] {
  const isPersistableDomTable = (tbl: HTMLTableElement): boolean => {
    if (tbl.classList.contains('claraverse-conso-table')) return false;
    if (tbl.closest('.contextual-menu-accordion, #contextual-table-menu-advanced, .eaudit-modal-overlay, [data-eaudit-ignore], .local-excel-widget')) {
      return false;
    }
    if (tbl.parentElement?.closest('table')) return false;
    return true;
  };

  let domTables: HTMLTableElement[] = [];
  if (messageContainer) {
    domTables = Array.from(messageContainer.querySelectorAll('table')).filter((t): t is HTMLTableElement => t instanceof HTMLTableElement && isPersistableDomTable(t));
  }
  if (domTables.length === 0 && fallbackTable) {
    domTables = [fallbackTable];
  }

  return normalizeWorkflowBaseTables(
    domTables.map((tbl, idx) => {
      const wrapper = tbl.closest('[data-eaudit-table="true"]');
      let titleHint: string | undefined;
      const prevEl = wrapper?.previousElementSibling || tbl.previousElementSibling;
      if (prevEl && /^H[1-6]$/.test(prevEl.tagName)) {
        const txt = (prevEl.textContent || '').trim();
        if (txt && txt.length <= 80) titleHint = txt;
      }
      return extractParsedTableFromDomElement(tbl, idx, titleHint);
    })
  );
}

function tableHasDesignMetadata(table: ParsedBaseTable): boolean {
  if (table.designMode === 'none') return false;
  if (table.designMode === 'with-design') return true;
  if (Array.isArray(table.headerRows) && table.headerRows.length > 1) return true;
  if (Array.isArray(table.bodyMerges) && table.bodyMerges.length > 0) return true;
  if (table.cellStyles && Object.keys(table.cellStyles).length > 0) return true;
  return false;
}

export function renderParsedTableToChatHtml(table: ParsedBaseTable): string {
  const headers = table.headers.length > 0 ? table.headers : ['Information'];
  const useDesign = tableHasDesignMetadata(table);
  const headerRows: TableHeaderCell[][] =
    useDesign && Array.isArray(table.headerRows) && table.headerRows.length > 0
      ? table.headerRows
      : [
          headers.map((label, colIndex) => ({
            label,
            colIndex,
            colSpan: 1,
            rowSpan: 1,
          })),
        ];

  const isMultiHeader = headerRows.length > 1;
  const theadHtml = headerRows
    .map((hRow) => {
      const cells = hRow
        .map((cell) => {
          const cSpan = cell.colSpan && cell.colSpan > 1 ? cell.colSpan : 1;
          const rSpan = cell.rowSpan && cell.rowSpan > 1 ? cell.rowSpan : 1;
          const spanAttrs = `${cSpan > 1 ? ` colspan="${cSpan}"` : ''}${rSpan > 1 ? ` rowspan="${rSpan}"` : ''}`;
          const styles: string[] = [];
          if (cell.bgColor) styles.push(`background-color:${cell.bgColor}`);
          if (isMultiHeader || cSpan > 1 || rSpan > 1) styles.push('text-align:center');
          const styleAttr = styles.length > 0 ? ` style="${styles.join('; ')}"` : '';
          return `<th${spanAttrs}${styleAttr}>${escapeHtmlAttrOrText(cell.label)}</th>`;
        })
        .join('');
      return `<tr>${cells}</tr>`;
    })
    .join('');

  const spanMap = new Map<string, TableBodyMerge>();
  const hiddenSet = new Set<string>();
  if (useDesign && Array.isArray(table.bodyMerges)) {
    for (const m of table.bodyMerges) {
      const r0 = Math.max(0, Math.floor(m.row));
      const c0 = Math.max(0, Math.floor(m.col));
      const rSpan = Math.max(1, Math.min(table.rows.length - r0, Math.floor(m.rowSpan || 1)));
      const cSpan = Math.max(1, Math.min(headers.length - c0, Math.floor(m.colSpan || 1)));
      if (rSpan === 1 && cSpan === 1) continue;
      for (let r = r0; r < r0 + rSpan; r++) {
        for (let c = c0; c < c0 + cSpan; c++) {
          const k = `${r}:${c}`;
          if (r === r0 && c === c0) spanMap.set(k, { row: r0, col: c0, rowSpan: rSpan, colSpan: cSpan });
          else hiddenSet.add(k);
        }
      }
    }
  }

  const rows = table.rows.length > 0 ? table.rows : [headers.map(() => '—')];
  const tbodyHtml = rows
    .map((row, rIdx) => {
      const tds = headers
        .map((_, cIdx) => {
          const k = `${rIdx}:${cIdx}`;
          if (hiddenSet.has(k)) return '';
          const merge = spanMap.get(k);
          const rSpan = merge && merge.rowSpan > 1 ? merge.rowSpan : 1;
          const cSpan = merge && merge.colSpan > 1 ? merge.colSpan : 1;
          const spanAttrs = `${rSpan > 1 ? ` rowspan="${rSpan}"` : ''}${cSpan > 1 ? ` colspan="${cSpan}"` : ''}`;
          const cellStyle = useDesign ? table.cellStyles?.[k] : undefined;
          const styles: string[] = [];
          if (cellStyle?.bgColor) styles.push(`background-color:${cellStyle.bgColor}`);
          if (cellStyle?.textColor) styles.push(`color:${cellStyle.textColor}`);
          if (cellStyle?.bold || rSpan > 1) styles.push('font-weight:700');
          if (cellStyle?.align) styles.push(`text-align:${cellStyle.align}`);
          else if (rSpan > 1) styles.push('text-align:center');
          if (rSpan > 1 || cellStyle?.bgColor) styles.push('vertical-align:middle');
          const styleAttr = styles.length > 0 ? ` style="${styles.join('; ')}"` : '';
          const val = String(row[cIdx] ?? '').trim();
          const cellInner = val ? escapeHtmlAttrOrText(val).replace(/\r?\n/g, '<br/>') : '—';
          return `<td${spanAttrs}${styleAttr}>${cellInner}</td>`;
        })
        .join('');
      return `<tr>${tds}</tr>`;
    })
    .join('');

  const cls = useDesign ? 'min-w-full eaudit-design-table' : 'min-w-full';
  const designAttr = useDesign ? ' data-design-table="true"' : '';
  const titleAttr = ` data-table-title="${escapeHtmlAttrOrText(table.title)}"`;
  const idAttr = ` data-table-id="${escapeHtmlAttrOrText(table.id)}"`;
  return `<table class="${cls}"${designAttr}${idAttr}${titleAttr}><thead>${theadHtml}</thead><tbody>${tbodyHtml}</tbody></table>`;
}

export function renderParsedTablesToMessageContent(tables: ParsedBaseTable[], options?: { includeTitles?: boolean }): string {
  const normalized = normalizeWorkflowBaseTables(tables);
  const includeTitles = options?.includeTitles !== false;
  return normalized
    .map((tbl) => {
      const useHtml = tableHasDesignMetadata(tbl) || tbl.rows.some((r) => r.some((cell) => /[\r\n]/.test(cell)));
      let tableMarkup: string;
      if (useHtml) {
        tableMarkup = renderParsedTableToChatHtml(tbl);
      } else {
        const cleanCell = (v: string) =>
          String(v ?? '')
            .replace(/\|/g, '\\|')
            .replace(/\r?\n/g, ' <br/> ')
            .trim() || '—';
        const headerLine = `| ${tbl.headers.map(cleanCell).join(' | ')} |`;
        const sepLine = `| ${tbl.headers.map(() => '---').join(' | ')} |`;
        const rowLines = tbl.rows.map((r) => `| ${tbl.headers.map((_, idx) => cleanCell(r[idx] ?? '')).join(' | ')} |`);
        tableMarkup = [headerLine, sepLine, ...rowLines].join('\n');
      }
      return includeTitles && tbl.title ? `### ${tbl.title}\n\n${tableMarkup}` : tableMarkup;
    })
    .join('\n\n');
}

export function renderParsedDocumentToMessageContent(doc: MissionStepDocumentData, tables: ParsedBaseTable[]): string {
  const normalized = normalizeWorkflowBaseTables(tables);
  const parts: string[] = [];

  for (const block of doc.blocks) {
    if (block.type === 'heading') {
      const hashes = '#'.repeat(Math.max(1, Math.min(3, block.level)));
      parts.push(`${hashes} ${block.text}`);
    } else if (block.type === 'paragraph') {
      parts.push(block.listType === 'bullet' ? `- ${block.text}` : block.text);
    } else if (block.type === 'page-break') {
      parts.push('---');
    } else if (block.type === 'table') {
      const tbl = normalized.find((t) => t.id === block.tableId) ?? (typeof block.tableIndex === 'number' ? normalized[block.tableIndex] : undefined);
      if (tbl) {
        parts.push(renderParsedTablesToMessageContent([tbl], { includeTitles: false }));
      }
    }
  }

  return parts.filter(Boolean).join('\n\n');
}
