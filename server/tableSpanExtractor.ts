import type { TableBodyMerge, TableCellStyle, TableHeaderCell } from '../src/client/types/tableDesign';
import type { ParsedBaseTable } from '../src/client/utils/missionStepsFormatData';

export function decodeEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&rsquo;|&lsquo;/gi, '’')
    .replace(/&ldquo;|&rdquo;/gi, '"')
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&eacute;/gi, 'é')
    .replace(/&egrave;/gi, 'è')
    .replace(/&ecirc;/gi, 'ê')
    .replace(/&agrave;/gi, 'à')
    .replace(/&ccedil;/gi, 'ç')
    .replace(/&ocirc;/gi, 'ô')
    .replace(/&ucirc;/gi, 'û')
    .replace(/&icirc;/gi, 'î')
    .replace(/&deg;/gi, '°')
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number.parseInt(dec, 10) || 32))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCharCode(Number.parseInt(hex, 16) || 32));
}

export function stripHtmlCellText(rawHtml: string): string {
  const withBreaks = rawHtml.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h[1-6])>/gi, '\n');
  const withoutTags = withBreaks.replace(/<[^>]+>/g, '');
  return decodeEntities(withoutTags)
    .replace(/\r/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function normalizeHexColor(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed === 'auto' || trimmed === 'transparent' || trimmed === 'none') {
    return undefined;
  }
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  if (/^[0-9a-f]{6}$/i.test(trimmed)) {
    return `#${trimmed.toUpperCase()}`;
  }
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    const [, r, g, b] = trimmed.match(/^#(.)(.)(.)$/) || [];
    if (r && g && b) return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  const rgbMatch = trimmed.match(/rgb\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/i);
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
  const named: Record<string, string> = {
    red: '#FF0000',
    yellow: '#FFFF00',
    green: '#00B050',
    lime: '#00FF00',
    white: '#FFFFFF',
    black: '#000000',
    darkred: '#8B0000',
    maroon: '#800000',
  };
  return named[trimmed];
}

function isWhiteOrNeutralBg(hex?: string): boolean {
  if (!hex) return true;
  const upper = hex.toUpperCase();
  return upper === '#FFFFFF' || upper === '#F8FAFC' || upper === '#F1F5F9';
}

function isDarkHeaderBg(hex?: string): boolean {
  if (!hex) return false;
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return false;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum < 0.65;
}

interface PlacedCell {
  text: string;
  colSpan: number;
  rowSpan: number;
  bgColor?: string;
  textColor?: string;
  isTh?: boolean;
  isHeaderFlag?: boolean;
}

interface GridSlot {
  text: string;
  isAnchor: boolean;
  anchorRow: number;
  anchorCol: number;
  colSpan: number;
  rowSpan: number;
  bgColor?: string;
  textColor?: string;
  isTh?: boolean;
  isHeaderFlag?: boolean;
}

function finalizeGridToParsedTable(grid: Array<Array<GridSlot | undefined>>, rowMeta: Array<{ inThead?: boolean; hasTblHeader?: boolean }>, tableIndex: number, explicitTitle?: string, idPrefix = 'doc-import-tbl'): ParsedBaseTable | null {
  if (grid.length === 0) return null;

  const maxCols = grid.reduce((acc, row) => Math.max(acc, row.length), 0);
  if (maxCols === 0) return null;

  const nonEmptyGridIndices: number[] = [];
  for (let r = 0; r < grid.length; r++) {
    const row = grid[r];
    const hasContent = row.some((slot) => slot && (slot.text.trim().length > 0 || !slot.isAnchor));
    if (hasContent) nonEmptyGridIndices.push(r);
  }
  if (nonEmptyGridIndices.length === 0) return null;

  let headerRowCount = 0;
  const hasExplicitThead = rowMeta.some((m) => m.inThead);
  const hasExplicitXmlHeader = rowMeta.some((m) => m.hasTblHeader);

  if (hasExplicitThead) {
    for (let r = 0; r < grid.length; r++) {
      if (rowMeta[r]?.inThead) headerRowCount = r + 1;
      else break;
    }
  } else if (hasExplicitXmlHeader) {
    for (let r = 0; r < grid.length; r++) {
      if (rowMeta[r]?.hasTblHeader) headerRowCount = r + 1;
      else break;
    }
  } else {
    const row0Bg = grid[0].find((s) => s?.bgColor && !isWhiteOrNeutralBg(s.bgColor))?.bgColor;
    for (let r = 0; r < Math.min(4, grid.length - 1); r++) {
      const slots = grid[r].filter(Boolean) as GridSlot[];
      if (slots.length === 0) break;
      const thCount = slots.filter((s) => s.isTh).length;
      const darkBgCount = slots.filter((s) => isDarkHeaderBg(s.bgColor)).length;
      const sameHeaderBgCount = row0Bg ? slots.filter((s) => s.bgColor?.toUpperCase() === row0Bg.toUpperCase()).length : 0;

      if (r === 0) {
        headerRowCount = 1;
        const hasColSpan = slots.some((s) => s.colSpan > 1);
        if (thCount === 0 && darkBgCount === 0 && !hasColSpan) break;
      } else {
        if (thCount >= Math.ceil(slots.length * 0.5) || darkBgCount >= Math.ceil(slots.length * 0.5) || sameHeaderBgCount >= Math.ceil(slots.length * 0.5)) {
          headerRowCount = r + 1;
        } else {
          break;
        }
      }
    }
  }

  if (headerRowCount <= 0) headerRowCount = 1;
  if (headerRowCount >= grid.length && grid.length >= 2) {
    headerRowCount = Math.min(headerRowCount, grid.length - 1);
  }

  const title = explicitTitle?.trim() || `table ${tableIndex + 1}`;
  const id = `${idPrefix}-${tableIndex + 1}-${Date.now().toString(36)}`;

  if (tableIndex === 0 && maxCols === 2 && headerRowCount === 1 && grid.length >= 2) {
    const r0c0 = (grid[0][0]?.text || '').trim().toLowerCase();
    const r0c1 = (grid[0][1]?.text || '').trim().toLowerCase();
    const isAlreadyRubriqueHeader = (r0c0 === 'rubrique' || r0c0 === 'champ' || r0c0 === 'élément' || r0c0 === 'element') && (r0c1 === 'description' || r0c1 === 'valeur' || r0c1 === 'détail' || r0c1 === 'detail');

    const looksLikeKeyValueData = !isAlreadyRubriqueHeader && (r0c0.includes('etape') || r0c0.includes('étape') || r0c0.includes('norme') || r0c0.includes('méthode') || r0c0.includes('methode') || r0c0.includes('reference') || r0c0.includes('référence') || r0c0.includes('client') || r0c0.includes('exercice') || r0c0.includes('objectif'));

    if (looksLikeKeyValueData) {
      const kvRows = grid.map((row) => [(row[0]?.text || '').trim(), (row[1]?.text || '').trim()]);
      return {
        id,
        title,
        headers: ['Rubrique', 'Description'],
        rows: kvRows.filter((r) => r.some((c) => c.length > 0)),
      };
    }
  }

  const headerRows: TableHeaderCell[][] = [];
  let hasMultiSpanOrMultiLevel = headerRowCount > 1;

  for (let r = 0; r < headerRowCount; r++) {
    const rowCells: TableHeaderCell[] = [];
    for (let c = 0; c < maxCols; c++) {
      const slot = grid[r]?.[c];
      if (!slot || !slot.isAnchor) continue;
      const clampedRowSpan = Math.min(slot.rowSpan, headerRowCount - r);
      if (slot.colSpan > 1 || clampedRowSpan > 1) {
        hasMultiSpanOrMultiLevel = true;
      }
      rowCells.push({
        label: slot.text.trim() || `Colonne ${c + 1}`,
        colIndex: c,
        colSpan: slot.colSpan,
        rowSpan: clampedRowSpan,
        ...(slot.bgColor && !isWhiteOrNeutralBg(slot.bgColor) ? { bgColor: slot.bgColor } : {}),
      });
    }
    headerRows.push(rowCells);
  }

  const leafHeaders: string[] = [];
  for (let c = 0; c < maxCols; c++) {
    let found = '';
    for (let r = headerRowCount - 1; r >= 0; r--) {
      const txt = (grid[r]?.[c]?.text || '').trim();
      if (txt) {
        found = txt;
        break;
      }
    }
    leafHeaders.push(found || `Colonne ${c + 1}`);
  }

  const bodySlice = grid.slice(headerRowCount);
  const bodyRows: string[][] = [];
  const bodyMerges: TableBodyMerge[] = [];
  const cellStyles: Record<string, TableCellStyle> = {};

  for (let bR = 0; bR < bodySlice.length; bR++) {
    const rowSlots = bodySlice[bR];
    const rowStrings: string[] = [];
    for (let c = 0; c < maxCols; c++) {
      const slot = rowSlots[c];
      const val = (slot?.text || '').trim();
      rowStrings.push(val);

      if (slot && slot.isAnchor) {
        const clampedBodyRowSpan = Math.min(slot.rowSpan, bodySlice.length - bR);
        const clampedColSpan = Math.min(slot.colSpan, maxCols - c);
        if (clampedBodyRowSpan > 1 || clampedColSpan > 1) {
          bodyMerges.push({
            row: bR,
            col: c,
            rowSpan: clampedBodyRowSpan,
            colSpan: clampedColSpan,
          });
        }
      }

      if (slot?.bgColor && !isWhiteOrNeutralBg(slot.bgColor)) {
        cellStyles[`${bR}:${c}`] = {
          bgColor: slot.bgColor,
          ...(slot.textColor ? { textColor: slot.textColor } : {}),
          bold: slot.bgColor.toUpperCase() === '#FF0000' || slot.bgColor.toUpperCase() === '#FFFF00' || slot.bgColor.toUpperCase() === '#00B050',
          align: slot.bgColor.toUpperCase() === '#FF0000' || slot.bgColor.toUpperCase() === '#FFFF00' || slot.bgColor.toUpperCase() === '#00B050' ? 'center' : undefined,
        };
      }
    }
    if (rowStrings.some((cell) => cell.length > 0)) {
      bodyRows.push(rowStrings);
    }
  }

  const finalRows = bodyRows.length > 0 ? bodyRows : [leafHeaders.map(() => '—')];
  const isDesignActive = hasMultiSpanOrMultiLevel || bodyMerges.length > 0 || Object.keys(cellStyles).length > 0;

  return {
    id,
    title,
    headers: leafHeaders,
    rows: finalRows,
    ...(isDesignActive ? { headerRows } : {}),
    ...(bodyMerges.length > 0 ? { bodyMerges } : {}),
    ...(Object.keys(cellStyles).length > 0 ? { cellStyles } : {}),
    ...(isDesignActive
      ? {
          designMode: 'with-design' as const,
          appliedDesigns: headerRows[0].filter((cell) => (cell.colSpan || 1) >= 2 || (cell.rowSpan || 1) === 1).map((cell) => cell.label),
        }
      : {}),
  };
}

function buildGridFromRowPlacements(
  rawRows: Array<{
    cells: PlacedCell[];
    inThead?: boolean;
    hasTblHeader?: boolean;
  }>
): {
  grid: Array<Array<GridSlot | undefined>>;
  rowMeta: Array<{ inThead?: boolean; hasTblHeader?: boolean }>;
} {
  const grid: Array<Array<GridSlot | undefined>> = [];
  const rowMeta: Array<{ inThead?: boolean; hasTblHeader?: boolean }> = [];

  for (let r = 0; r < rawRows.length; r++) {
    if (!grid[r]) grid[r] = [];
    rowMeta[r] = {
      inThead: rawRows[r].inThead,
      hasTblHeader: rawRows[r].hasTblHeader,
    };

    let colCursor = 0;
    for (const cell of rawRows[r].cells) {
      while (grid[r][colCursor] !== undefined) {
        colCursor++;
      }
      const cSpan = Math.max(1, Math.min(30, cell.colSpan || 1));
      const rSpan = Math.max(1, Math.min(100, cell.rowSpan || 1));

      for (let dr = 0; dr < rSpan; dr++) {
        const rr = r + dr;
        if (!grid[rr]) grid[rr] = [];
        for (let dc = 0; dc < cSpan; dc++) {
          const cc = colCursor + dc;
          if (grid[rr][cc] !== undefined) continue;
          grid[rr][cc] = {
            text: cell.text,
            isAnchor: dr === 0 && dc === 0,
            anchorRow: r,
            anchorCol: colCursor,
            colSpan: cSpan,
            rowSpan: rSpan,
            bgColor: cell.bgColor,
            textColor: cell.textColor,
            isTh: cell.isTh,
            isHeaderFlag: cell.isHeaderFlag,
          };
        }
      }
      colCursor += cSpan;
    }
  }

  return { grid, rowMeta };
}

function extractColorFromHtmlAttrs(attrs: string): {
  bgColor?: string;
  textColor?: string;
} {
  let bgRaw: string | undefined;
  let textRaw: string | undefined;

  const styleMatch = attrs.match(/\bstyle\s*=\s*["']([^"']+)["']/i);
  if (styleMatch) {
    const style = styleMatch[1];
    const bgCss = style.match(/(?:^|;)\s*background(?:-color)?\s*:\s*([^;]+)/i);
    if (bgCss) bgRaw = bgCss[1];
    const fgCss = style.match(/(?:^|;)\s*color\s*:\s*([^;]+)/i);
    if (fgCss) textRaw = fgCss[1];
  }
  if (!bgRaw) {
    const bgAttr = attrs.match(/\bbgcolor\s*=\s*["']?([^"'\s>]+)/i);
    if (bgAttr) bgRaw = bgAttr[1];
  }
  return {
    bgColor: normalizeHexColor(bgRaw),
    textColor: normalizeHexColor(textRaw),
  };
}

export function extractStructuredHtmlTable(tableInnerOrOuterHtml: string, tableIndex: number, explicitTitle?: string, idPrefix = 'doc-import-tbl'): ParsedBaseTable | null {
  const theadRanges: Array<[number, number]> = [];
  const theadRegex = /<thead\b[^>]*>([\s\S]*?)<\/thead>/gi;
  let theadMatch: RegExpExecArray | null;
  while ((theadMatch = theadRegex.exec(tableInnerOrOuterHtml)) !== null) {
    theadRanges.push([theadMatch.index, theadMatch.index + theadMatch[0].length]);
  }

  const isInThead = (idx: number) => theadRanges.some(([start, end]) => idx >= start && idx < end);

  const rowRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  const rawRows: Array<{ cells: PlacedCell[]; inThead: boolean }> = [];
  let rowMatch: RegExpExecArray | null;

  while ((rowMatch = rowRegex.exec(tableInnerOrOuterHtml)) !== null) {
    const rowHtml = rowMatch[1];
    const inThead = isInThead(rowMatch.index);
    const cells: PlacedCell[] = [];
    const cellRegex = /<(t[hd])\b([^>]*)>([\s\S]*?)<\/\1>/gi;
    let cellMatch: RegExpExecArray | null;

    while ((cellMatch = cellRegex.exec(rowHtml)) !== null) {
      const tag = cellMatch[1].toLowerCase();
      const attrs = cellMatch[2] || '';
      const text = stripHtmlCellText(cellMatch[3]);
      const colspanMatch = attrs.match(/\bcolspan\s*=\s*["']?(\d+)/i);
      const rowspanMatch = attrs.match(/\browspan\s*=\s*["']?(\d+)/i);
      const colSpan = colspanMatch ? Math.max(1, Number.parseInt(colspanMatch[1], 10) || 1) : 1;
      const rowSpan = rowspanMatch ? Math.max(1, Number.parseInt(rowspanMatch[1], 10) || 1) : 1;
      const { bgColor, textColor } = extractColorFromHtmlAttrs(attrs);
      cells.push({
        text,
        colSpan,
        rowSpan,
        bgColor,
        textColor,
        isTh: tag === 'th',
      });
    }

    if (cells.length > 0) {
      rawRows.push({ cells, inThead });
    }
  }

  if (rawRows.length === 0) return null;
  const { grid, rowMeta } = buildGridFromRowPlacements(rawRows);
  return finalizeGridToParsedTable(grid, rowMeta, tableIndex, explicitTitle, idPrefix);
}

export function extractStructuredHtmlTables(html: string, idPrefix = 'doc-import-tbl'): ParsedBaseTable[] {
  const tables: ParsedBaseTable[] = [];
  const tableRegex = /<table\b[^>]*>([\s\S]*?)<\/table>/gi;
  let tableMatch: RegExpExecArray | null;
  let lastEndIndex = 0;

  while ((tableMatch = tableRegex.exec(html)) !== null) {
    const precedingChunk = html.slice(lastEndIndex, tableMatch.index);
    const headingMatch = precedingChunk.match(/<(?:h[1-6]|p|strong|caption)[^>]*>([\s\S]*?)<\/(?:h[1-6]|p|strong|caption)>\s*$/i);
    const candidateTitle = headingMatch ? stripHtmlCellText(headingMatch[1]) : undefined;
    const usableTitle = candidateTitle && candidateTitle.length > 0 && candidateTitle.length <= 80 ? candidateTitle : undefined;

    lastEndIndex = tableMatch.index + tableMatch[0].length;
    const tbl = extractStructuredHtmlTable(tableMatch[1], tables.length, usableTitle, idPrefix);
    if (tbl) tables.push(tbl);
  }
  return tables;
}

export function extractStructuredWordXmlTable(tblXml: string, tableIndex: number, explicitTitle?: string, idPrefix = 'doc-import-tbl'): ParsedBaseTable | null {
  const trRegex = /<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/gi;
  const trList: string[] = [];
  let trMatch: RegExpExecArray | null;
  while ((trMatch = trRegex.exec(tblXml)) !== null) {
    trList.push(trMatch[1]);
  }
  if (trList.length === 0) return null;

  interface XmlRawCell {
    text: string;
    colSpan: number;
    vMerge: 'restart' | 'continue' | null;
    bgColor?: string;
    textColor?: string;
  }

  const parsedRows: Array<{
    hasTblHeader: boolean;
    cells: XmlRawCell[];
  }> = [];

  for (const trXml of trList) {
    const trPrMatch = trXml.match(/<w:trPr\b[^>]*>([\s\S]*?)<\/w:trPr>/i);
    const hasTblHeader = Boolean(trPrMatch && /<w:tblHeader\b/i.test(trPrMatch[1]));

    const cells: XmlRawCell[] = [];
    const tcRegex = /<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/gi;
    let tcMatch: RegExpExecArray | null;

    while ((tcMatch = tcRegex.exec(trXml)) !== null) {
      const tcXml = tcMatch[1];
      const tcPrMatch = tcXml.match(/<w:tcPr\b[^>]*>([\s\S]*?)<\/w:tcPr>/i);
      const tcPr = tcPrMatch ? tcPrMatch[1] : '';

      const spanMatch = tcPr.match(/<w:gridSpan\b[^>]*w:val=["'](\d+)["']/i);
      const colSpan = spanMatch ? Math.max(1, Math.min(30, Number.parseInt(spanMatch[1], 10) || 1)) : 1;

      let vMerge: 'restart' | 'continue' | null = null;
      const vMergeMatch = tcPr.match(/<w:vMerge\b([^>]*)\/?>/i);
      if (vMergeMatch) {
        const valMatch = vMergeMatch[1].match(/w:val=["']([^"']+)["']/i);
        vMerge = valMatch && valMatch[1].toLowerCase() === 'restart' ? 'restart' : 'continue';
      }

      let bgColor: string | undefined;
      const shdMatch = tcPr.match(/<w:shd\b[^>]*w:fill=["']([^"']+)["']/i);
      if (shdMatch) {
        bgColor = normalizeHexColor(shdMatch[1]);
      }

      let textColor: string | undefined;
      const colorMatch = tcXml.match(/<w:color\b[^>]*w:val=["']([^"']+)["']/i);
      if (colorMatch) {
        textColor = normalizeHexColor(colorMatch[1]);
      }

      const paragraphs: string[] = [];
      const pRegex = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/gi;
      let pMatch: RegExpExecArray | null;
      while ((pMatch = pRegex.exec(tcXml)) !== null) {
        const tParts: string[] = [];
        const tRegex = /<w:t(?:\s+[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>/gi;
        let tMatch: RegExpExecArray | null;
        while ((tMatch = tRegex.exec(pMatch[1])) !== null) {
          if (tMatch[1] !== undefined) tParts.push(decodeEntities(tMatch[1]));
          else tParts.push(' ');
        }
        paragraphs.push(tParts.join(''));
      }
      const cellText = paragraphs.join('\n').trim();

      cells.push({
        text: cellText,
        colSpan,
        vMerge,
        bgColor,
        textColor,
      });
    }

    if (cells.length > 0) {
      parsedRows.push({ hasTblHeader, cells });
    }
  }

  if (parsedRows.length === 0) return null;

  const grid: Array<Array<GridSlot | undefined>> = [];
  const rowMeta: Array<{ inThead?: boolean; hasTblHeader?: boolean }> = [];

  for (let r = 0; r < parsedRows.length; r++) {
    grid[r] = [];
    rowMeta[r] = { hasTblHeader: parsedRows[r].hasTblHeader };

    let colCursor = 0;
    for (const cell of parsedRows[r].cells) {
      if (cell.vMerge === 'continue' && r > 0) {
        const above = grid[r - 1]?.[colCursor];
        if (above) {
          const anchorSlot = grid[above.anchorRow]?.[above.anchorCol];
          if (anchorSlot) {
            anchorSlot.rowSpan = Math.max(anchorSlot.rowSpan, r - above.anchorRow + 1);
            for (let dr = 0; dr < anchorSlot.rowSpan; dr++) {
              const rr = anchorSlot.anchorRow + dr;
              if (!grid[rr]) grid[rr] = [];
              for (let dc = 0; dc < anchorSlot.colSpan; dc++) {
                const cc = anchorSlot.anchorCol + dc;
                grid[rr][cc] = {
                  text: anchorSlot.text,
                  isAnchor: dr === 0 && dc === 0,
                  anchorRow: anchorSlot.anchorRow,
                  anchorCol: anchorSlot.anchorCol,
                  colSpan: anchorSlot.colSpan,
                  rowSpan: anchorSlot.rowSpan,
                  bgColor: anchorSlot.bgColor,
                  textColor: anchorSlot.textColor,
                  isHeaderFlag: anchorSlot.isHeaderFlag,
                };
              }
            }
          }
          colCursor += cell.colSpan;
          continue;
        }
      }

      const cSpan = Math.max(1, cell.colSpan);
      for (let dc = 0; dc < cSpan; dc++) {
        grid[r][colCursor + dc] = {
          text: cell.text,
          isAnchor: dc === 0,
          anchorRow: r,
          anchorCol: colCursor,
          colSpan: cSpan,
          rowSpan: 1,
          bgColor: cell.bgColor,
          textColor: cell.textColor,
          isHeaderFlag: parsedRows[r].hasTblHeader,
        };
      }
      colCursor += cSpan;
    }
  }

  return finalizeGridToParsedTable(grid, rowMeta, tableIndex, explicitTitle, idPrefix);
}

export function extractStructuredWordXmlTables(xml: string, idPrefix = 'doc-import-tbl'): ParsedBaseTable[] {
  const tables: ParsedBaseTable[] = [];
  const tblRegex = /<w:tbl\b[^>]*>([\s\S]*?)<\/w:tbl>/gi;
  let tblMatch: RegExpExecArray | null;
  while ((tblMatch = tblRegex.exec(xml)) !== null) {
    const tbl = extractStructuredWordXmlTable(tblMatch[1], tables.length, undefined, idPrefix);
    if (tbl) tables.push(tbl);
  }
  return tables;
}
