import type { DesignModelingPresetId, DesignModelingPresetInfo, TableBodyMerge, TableCellStyle, TableDesignMode, TableHeaderCell } from '../types/tableDesign';
import type { ParsedBaseTable } from './missionStepsFormatData';

export const DESIGN_MODELING_PRESETS: DesignModelingPresetInfo[] = [
  {
    id: 'auto',
    label: 'Mode Auto · Rubriques Audit',
    shortLabel: 'Auto',
    description: 'Regroupe automatiquement les colonnes selon les [Rubrique audit] et applique criticités et fusions verticales.',
  },
  {
    id: 'cartographie-d1',
    label: 'Cartographie des risques (2 niveaux · D1)',
    shortLabel: 'Cartographie 2 niv.',
    description: 'Cycle par sous-processus, Identification du risque, Évaluation par criticité, Dispositif de maîtrise (1er/2e échelon), Plan d’action.',
  },
  {
    id: 'programme-d2',
    label: 'Programme de travail (3 niveaux · D2)',
    shortLabel: 'Programme 3 niv.',
    description: 'Cadrage, Logique de contrôle (Risque & assertion / Contrôle clé), Exécution du test (Procédure / Preuves), Planification & résultat.',
  },
  {
    id: 'surveillance-echelon',
    label: 'Contrôle interne par échelon',
    shortLabel: 'Échelons 1 & 2',
    description: 'Regroupe les contrôles sous Dispositif de contrôle interne (1er échelon Auto-contrôle / 2e échelon Audit interne).',
  },
];

export interface BodyMergeLookup {
  spanMap: Map<string, TableBodyMerge>;
  hiddenSet: Set<string>;
}

const INDEX_COL_HEADERS = new Set(['no', 'n°', 'n', '#', 'num', 'id', 'réf', 'ref']);

function normalizeText(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function isIndexHeader(header: string): boolean {
  return INDEX_COL_HEADERS.has(normalizeText(header));
}

export function hasActiveDesignModeling(table: ParsedBaseTable): boolean {
  if (table.designMode === 'none') return false;
  if (table.designMode === 'with-design') return true;
  if (Array.isArray(table.headerRows) && table.headerRows.length > 1) return true;
  if (Array.isArray(table.bodyMerges) && table.bodyMerges.length > 0) return true;
  if (table.cellStyles && Object.keys(table.cellStyles).length > 0) return true;
  return false;
}

export function stepHasAnyDesignModeling(tables: ParsedBaseTable[]): boolean {
  return tables.some((t) => hasActiveDesignModeling(t));
}

export function getEffectiveHeaderRows(table: ParsedBaseTable, useDesign: boolean): TableHeaderCell[][] {
  const leafHeaders = Array.isArray(table.headers) && table.headers.length > 0 ? table.headers : ['Information'];
  if (!useDesign || !Array.isArray(table.headerRows) || table.headerRows.length === 0) {
    return [
      leafHeaders.map((label, colIndex) => ({
        label,
        colIndex,
        colSpan: 1,
        rowSpan: 1,
      })),
    ];
  }
  return table.headerRows;
}

export function buildBodyMergeLookup(table: ParsedBaseTable, useDesign: boolean): BodyMergeLookup {
  const spanMap = new Map<string, TableBodyMerge>();
  const hiddenSet = new Set<string>();
  if (!useDesign || !Array.isArray(table.bodyMerges) || table.bodyMerges.length === 0) {
    return { spanMap, hiddenSet };
  }

  const rowCount = table.rows.length;
  const colCount = table.headers.length;
  const occupied = new Set<string>();

  for (const rawMerge of table.bodyMerges) {
    const r0 = Math.max(0, Math.floor(rawMerge.row));
    const c0 = Math.max(0, Math.floor(rawMerge.col));
    if (r0 >= rowCount || c0 >= colCount) continue;
    const rSpan = Math.max(1, Math.min(rowCount - r0, Math.floor(rawMerge.rowSpan || 1)));
    const cSpan = Math.max(1, Math.min(colCount - c0, Math.floor(rawMerge.colSpan || 1)));
    if (rSpan === 1 && cSpan === 1) continue;

    let conflict = false;
    for (let r = r0; r < r0 + rSpan; r++) {
      for (let c = c0; c < c0 + cSpan; c++) {
        if (occupied.has(`${r}:${c}`)) {
          conflict = true;
          break;
        }
      }
      if (conflict) break;
    }
    if (conflict) continue;

    for (let r = r0; r < r0 + rSpan; r++) {
      for (let c = c0; c < c0 + cSpan; c++) {
        const key = `${r}:${c}`;
        occupied.add(key);
        if (r === r0 && c === c0) {
          spanMap.set(key, { row: r0, col: c0, rowSpan: rSpan, colSpan: cSpan });
        } else {
          hiddenSet.add(key);
        }
      }
    }
  }

  return { spanMap, hiddenSet };
}

function getLuminanceFromHex(hex: string): number {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return 1;
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255;
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

export function resolveCellVisualStyle(table: ParsedBaseTable, rIdx: number, cIdx: number, cellVal: string, useDesign: boolean): TableCellStyle | null {
  if (!useDesign) return null;

  const key = `${rIdx}:${cIdx}`;
  const explicit = table.cellStyles?.[key];
  if (explicit && (explicit.bgColor || explicit.textColor || explicit.bold || explicit.align)) {
    const resolvedBg = explicit.bgColor;
    let resolvedText = explicit.textColor;
    if (resolvedBg && !resolvedText) {
      const upper = resolvedBg.toUpperCase();
      if (upper === '#FF0000' || upper === '#FFFF00' || upper === '#00B050') {
        resolvedText = '#000000';
      } else {
        resolvedText = getLuminanceFromHex(resolvedBg) < 0.45 ? '#FFFFFF' : '#0F172A';
      }
    }
    return {
      ...explicit,
      textColor: resolvedText,
    };
  }

  const headerNorm = normalizeText(table.headers[cIdx] || '');
  const valNorm = normalizeText(cellVal);
  if (!valNorm) return null;

  const isSemanticCol = headerNorm.includes('criticite') || headerNorm.includes('probabilite') || headerNorm.includes('impact') || headerNorm.includes('niveau') || headerNorm.includes('amplitude') || headerNorm.includes('appreciation') || headerNorm.includes('evaluation');

  if (isSemanticCol) {
    const valBase = valNorm.replace(/\([^)]*\)/g, '').trim();
    if (valBase === 'eleve' || valBase === 'elevee' || valBase === 'tres eleve' || valBase === 'tres elevee' || valBase === 'critique' || valBase === 'forte' || valBase === 'fort' || valBase === 'majeur' || valBase === 'majeure' || valBase.startsWith('critique ') || valBase.startsWith('eleve')) {
      return { bgColor: '#FF0000', textColor: '#000000', bold: true, align: 'center' };
    }
    if (valBase === 'moyen' || valBase === 'moyenne' || valBase === 'modere' || valBase === 'moderee' || valBase.startsWith('moyen') || valBase.startsWith('modere')) {
      return { bgColor: '#FFFF00', textColor: '#000000', bold: true, align: 'center' };
    }
    if (valBase === 'faible' || valBase === 'bas' || valBase === 'basse' || valBase === 'mineur' || valBase === 'mineure' || valBase === 'negligeable' || valBase.startsWith('faible')) {
      return { bgColor: '#00B050', textColor: '#000000', bold: true, align: 'center' };
    }
  }

  return null;
}

export function computeAutoVerticalBodyMerges(headers: string[], rows: string[][]): TableBodyMerge[] {
  if (rows.length < 2 || headers.length < 3) return [];
  const merges: TableBodyMerge[] = [];

  for (let c = 0; c < headers.length; c++) {
    const h = normalizeText(headers[c]);
    const isStructuralCol = h === 'cycle' || h === 'processus' || h === 'sous-processus' || h === 'sous processus' || h === 'domaine' || h === 'chapitre' || h === 'phase' || h === 'axe' || h === 'direction';
    if (!isStructuralCol) continue;

    let runStart = 0;
    while (runStart < rows.length) {
      const anchorVal = (rows[runStart]?.[c] ?? '').trim();
      if (!anchorVal || anchorVal === '—' || anchorVal === '-') {
        runStart++;
        continue;
      }
      let runEnd = runStart + 1;
      while (runEnd < rows.length) {
        const nextVal = (rows[runEnd]?.[c] ?? '').trim();
        if (nextVal === anchorVal) {
          runEnd++;
        } else {
          break;
        }
      }
      if (runEnd - runStart >= 2) {
        merges.push({ row: runStart, col: c, rowSpan: runEnd - runStart, colSpan: 1 });
      }
      runStart = runEnd;
    }
  }

  return merges;
}

interface ColumnClassification {
  level1: string | null;
  level2?: string | null;
}

function classifyHeaderColumn(header: string, presetId: DesignModelingPresetId): ColumnClassification {
  const h = normalizeText(header);
  if (isIndexHeader(header)) {
    return { level1: null, level2: null };
  }

  if (presetId === 'programme-d2') {
    if (h.includes('cycle') || h === 'processus' || h.includes('sous-processus') || h.includes('sous processus') || h.includes('tache') || h.includes('champ') || h === 'jalon' || h === 'phase') {
      return { level1: 'Cadrage', level2: null };
    }
    if (h.includes('risque') || h.includes('assertion') || h.includes('cartographie') || h.includes('cause') || h.includes('consequence')) {
      return { level1: 'Logique de contrôle', level2: 'Risque et assertion' };
    }
    if (h.includes('objectif') || h.includes('point de controle') || h.includes('controle cle') || h.includes('dispositif')) {
      return { level1: 'Logique de contrôle', level2: 'Contrôle clé' };
    }
    if (h.includes('controle audit') || h.includes('travaux') || h.includes('nature') || h.includes('echantillon') || h.includes('procedure') || h.startsWith('ctr') || h.includes('superviseur') || h.includes('preparer')) {
      return { level1: 'Exécution du test', level2: 'Procédure' };
    }
    if (h.includes('document') || h.includes('preuve') || h.includes('x-ref') || h.includes('cross ref') || h.includes('ref. pv') || h.includes('dossier')) {
      return { level1: 'Exécution du test', level2: 'Preuves' };
    }
    if (h.includes('priorite') || h === 'sem.' || h.includes('semaine') || h.includes('jour') || h.includes('date') || h.includes('charge') || h.includes('delai') || h.includes('responsable') || h.includes('operationnel')) {
      return { level1: 'Planification et résultat', level2: 'Planification' };
    }
    return { level1: 'Planification et résultat', level2: 'Résultat' };
  }

  if (presetId === 'surveillance-echelon') {
    if (h.includes('1er echelon') || h.includes('2e echelon') || h.includes('auto-controle') || h.includes('permanent') || h.includes('dispositif')) {
      return { level1: 'Dispositif de contrôle interne' };
    }
    if (h.includes('probabilite') || h.includes('impact') || h.includes('criticite')) {
      return { level1: 'Évaluation des risques par criticité' };
    }
    if (h.includes('risque') || h.includes('cause') || h.includes('consequence')) {
      return { level1: 'Identification du risque' };
    }
    if (h.includes('cycle') || h.includes('processus') || h.includes('tache') || h.includes('operationnel') || h.includes('document')) {
      return { level1: 'Cycle par sous-processus' };
    }
    return { level1: 'Suivi et plan d’action' };
  }

  if (h.includes('cycle') || h === 'processus' || h.includes('sous-processus') || h.includes('sous processus') || h.includes('tache') || h.includes('champ') || h.includes('operationnel') || (presetId === 'cartographie-d1' && h.includes('document'))) {
    return { level1: 'Cycle par sous-processus' };
  }
  if (h.includes('risque identifie') || h === 'risque' || h.includes('risque couvert') || h.includes('cause') || h.includes('consequence') || h.includes('assertion') || h.includes('objectif de controle') || h.includes('point de controle')) {
    return { level1: presetId === 'cartographie-d1' ? 'Identification du risque' : 'Identification & Logique de contrôle' };
  }
  if (h.includes('probabilite') || h.includes('impact') || h.includes('criticite brute') || h === 'criticite' || h.includes('amplitude')) {
    return { level1: 'Évaluation des risques par criticité' };
  }
  if (h.includes('1er echelon') || h.includes('2e echelon') || h.includes('dispositif') || h.includes('controle interne') || h.includes('controle audit') || h.includes('travaux') || h.includes('nature') || h.includes('echantillon') || h.startsWith('ctr') || h.includes('document') || h.includes('x-ref') || h.includes('cross ref')) {
    return { level1: presetId === 'cartographie-d1' ? 'Dispositif de maîtrise des risques' : 'Exécution des contrôles & Preuves' };
  }
  if (h.includes('criticite nette') || h.includes("plan d'action") || h.includes('plan action') || h.includes('conclusion') || h.includes('observation') || h.includes('ecart') || h.includes('recommandation') || h.includes('priorite') || h.includes('sem') || h.includes('jour') || h.includes('date') || h.includes('charge') || h.includes('responsable') || h.includes('phase') || h.includes('jalon')) {
    return { level1: presetId === 'cartographie-d1' ? 'Risque résiduel et plan d’action' : 'Résultats & Plan d’action' };
  }

  return { level1: 'Informations complémentaires' };
}

function buildMultiLevelHeadersFromLeafs(leafHeaders: string[], presetId: DesignModelingPresetId): { headerRows: TableHeaderCell[][]; appliedDesigns: string[] } {
  const n = leafHeaders.length;
  const classifications = leafHeaders.map((h) => classifyHeaderColumn(h, presetId));

  const useThreeLevels = presetId === 'programme-d2' || (presetId === 'auto' && n >= 7 && classifications.some((c) => Boolean(c.level2)));

  if (useThreeLevels) {
    const classes3 = leafHeaders.map((h) => classifyHeaderColumn(h, presetId === 'auto' ? 'programme-d2' : presetId));
    const row0: TableHeaderCell[] = [];
    const row1: TableHeaderCell[] = [];
    const row2: TableHeaderCell[] = [];

    let c = 0;
    while (c < n) {
      const cls = classes3[c];
      if (!cls.level1) {
        row0.push({ label: leafHeaders[c], colIndex: c, colSpan: 1, rowSpan: 3 });
        c++;
        continue;
      }

      let end1 = c + 1;
      while (end1 < n && classes3[end1].level1 === cls.level1) {
        end1++;
      }
      const span1 = end1 - c;

      const hasAnyL2 = classes3.slice(c, end1).some((item) => Boolean(item.level2));
      if (!hasAnyL2) {
        row0.push({ label: cls.level1, colIndex: c, colSpan: span1, rowSpan: 2 });
        for (let k = c; k < end1; k++) {
          row2.push({ label: leafHeaders[k], colIndex: k, colSpan: 1, rowSpan: 1 });
        }
      } else {
        row0.push({ label: cls.level1, colIndex: c, colSpan: span1, rowSpan: 1 });

        let c2 = c;
        while (c2 < end1) {
          const l2 = classes3[c2].level2 || cls.level1;
          let end2 = c2 + 1;
          while (end2 < end1 && (classes3[end2].level2 || cls.level1) === l2) {
            end2++;
          }
          const span2 = end2 - c2;
          row1.push({ label: l2, colIndex: c2, colSpan: span2, rowSpan: 1 });
          for (let k = c2; k < end2; k++) {
            row2.push({ label: leafHeaders[k], colIndex: k, colSpan: 1, rowSpan: 1 });
          }
          c2 = end2;
        }
      }

      c = end1;
    }

    const appliedDesigns = Array.from(new Set(row0.filter((cell) => (cell.colSpan || 1) >= 2 || (cell.rowSpan || 1) === 1).map((cell) => cell.label)));
    return { headerRows: [row0, row1, row2], appliedDesigns };
  }

  const effectiveClasses = classifications.map((cls) => cls);
  const runs: Array<{ label: string | null; start: number; len: number }> = [];
  let i = 0;
  while (i < n) {
    const l1 = effectiveClasses[i].level1;
    let j = i + 1;
    while (j < n && effectiveClasses[j].level1 === l1) {
      j++;
    }
    runs.push({ label: l1, start: i, len: j - i });
    i = j;
  }

  const hasGroupSpan = runs.some((r) => r.label !== null && r.len >= 2);
  if (!hasGroupSpan && n >= 3) {
    const firstNonIndex = runs[0]?.label === null ? 1 : 0;
    const rem = n - firstNonIndex;
    if (rem >= 2) {
      const splitPoint = firstNonIndex + Math.ceil(rem / 2);
      for (let k = firstNonIndex; k < n; k++) {
        effectiveClasses[k] = {
          level1: k < splitPoint ? 'Cadrage & Contrôle clé' : 'Analyse, Preuves & Suivi',
        };
      }
    }
  }

  const row0: TableHeaderCell[] = [];
  const row1: TableHeaderCell[] = [];

  let col = 0;
  while (col < n) {
    const l1 = effectiveClasses[col].level1;
    if (!l1) {
      row0.push({ label: leafHeaders[col], colIndex: col, colSpan: 1, rowSpan: 2 });
      col++;
      continue;
    }

    let end = col + 1;
    while (end < n && effectiveClasses[end].level1 === l1) {
      end++;
    }
    const span = end - col;
    row0.push({ label: l1, colIndex: col, colSpan: span, rowSpan: 1 });
    for (let k = col; k < end; k++) {
      row1.push({ label: leafHeaders[k], colIndex: k, colSpan: 1, rowSpan: 1 });
    }
    col = end;
  }

  const appliedDesigns = Array.from(new Set(row0.filter((c) => (c.rowSpan || 1) === 1).map((c) => c.label)));
  return { headerRows: [row0, row1], appliedDesigns };
}

export function applyDesignModelingToTable(table: ParsedBaseTable, tableIdx: number, presetId: DesignModelingPresetId = 'auto'): ParsedBaseTable {
  const headers = Array.isArray(table.headers) && table.headers.length > 0 ? table.headers : ['Information'];
  const rows = Array.isArray(table.rows) ? table.rows : [];

  const isRubriqueTable = headers.length <= 2 && headers[0]?.trim().toLowerCase() === 'rubrique';
  if (isRubriqueTable || (tableIdx === 0 && headers.length <= 2) || headers.length < 3) {
    return {
      ...table,
      designMode: 'with-design',
    };
  }

  const hasExistingMultiHeaders = Array.isArray(table.headerRows) && table.headerRows.length > 1;
  if (hasExistingMultiHeaders && presetId === 'auto') {
    const autoMerges = table.bodyMerges && table.bodyMerges.length > 0 ? table.bodyMerges : computeAutoVerticalBodyMerges(headers, rows);
    return {
      ...table,
      bodyMerges: autoMerges,
      designMode: 'with-design',
      appliedDesigns: table.appliedDesigns && table.appliedDesigns.length > 0 ? table.appliedDesigns : table.headerRows![0].filter((c) => (c.colSpan || 1) >= 2 || (c.rowSpan || 1) === 1).map((c) => c.label),
    };
  }

  const { headerRows, appliedDesigns } = buildMultiLevelHeadersFromLeafs(headers, presetId);
  const autoMerges = table.bodyMerges && table.bodyMerges.length > 0 ? table.bodyMerges : computeAutoVerticalBodyMerges(headers, rows);

  const nextCellStyles: Record<string, TableCellStyle> = { ...(table.cellStyles || {}) };
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < headers.length; c++) {
      const k = `${r}:${c}`;
      if (!nextCellStyles[k]) {
        const autoStyle = resolveCellVisualStyle(table, r, c, rows[r]?.[c] ?? '', true);
        if (autoStyle) {
          nextCellStyles[k] = autoStyle;
        }
      }
    }
  }

  return {
    ...table,
    headerRows,
    bodyMerges: autoMerges,
    cellStyles: Object.keys(nextCellStyles).length > 0 ? nextCellStyles : undefined,
    designMode: 'with-design',
    appliedDesigns,
  };
}

export function applyDesignModelingToTables(tables: ParsedBaseTable[], presetId: DesignModelingPresetId = 'auto'): ParsedBaseTable[] {
  return tables.map((tbl, idx) => applyDesignModelingToTable(tbl, idx, presetId));
}

export function stripDesignModelingFromTable(table: ParsedBaseTable): ParsedBaseTable {
  const { headerRows: _hr, bodyMerges: _bm, cellStyles: _cs, appliedDesigns: _ad, ...rest } = table;
  return {
    ...rest,
    designMode: 'none' as TableDesignMode,
  };
}

export function stripDesignModelingFromTables(tables: ParsedBaseTable[]): ParsedBaseTable[] {
  return tables.map((tbl) => stripDesignModelingFromTable(tbl));
}

export function resolveTablesForDesignMode(tables: ParsedBaseTable[], mode: 'auto' | 'with-design' | 'without-design' = 'auto', presetId: DesignModelingPresetId = 'auto'): ParsedBaseTable[] {
  if (mode === 'without-design') {
    return stripDesignModelingFromTables(tables);
  }
  if (mode === 'with-design') {
    return applyDesignModelingToTables(tables, presetId);
  }
  return tables;
}
