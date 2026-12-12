/**
 * Clara Papier Travail Service
 *
 * Specialized service for detecting and processing audit workpapers (Papiers de Travail)
 * from n8n JSON or Markdown responses and preparing them for interactive frontend rendering
 * (Schéma de calcul, Totalisation, Cross-références horizontales).
 */

export interface RevuePoint {
  num: number;
  titre: string;
  statut: 'ok' | 'warn' | 'ko';
  prep: string;
  rev: string;
}

export interface PapierTravailData {
  reference: string;
  natureDeTest?: string;
  schemaFormula?: string;
  crossRefsHorizontale?: {
    byHeader: Record<string, string>;
    list: string[];
  };
  signature: Record<string, unknown> | undefined;
  missionInfo: Record<string, unknown> | undefined;
  objectives: string;
  tasks: Array<Record<string, unknown>>;
  testSection?: {
    headers: string[];
    rows: Array<Record<string, unknown>>;
  };
  legends: Array<Record<string, unknown>>;
  managerReview: RevuePoint[];
  crossRefs: Array<Record<string, unknown>>;
  preparer: string;
  reviewer: string;
}

const NATURE_KEYS = ['nature de test', 'nature_de_test', 'nature test'];

function normalizeToken(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isNatureKey(key: string): boolean {
  const norm = normalizeToken(key);
  return NATURE_KEYS.some((kw) => norm === kw || norm.includes('nature de test'));
}

function escapeHtmlAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function parseMarkdownCells(line: string): string[] {
  const trimmed = line.trim();
  const inner = trimmed.startsWith('|') ? trimmed.slice(1) : trimmed;
  const withoutTrailing = inner.endsWith('|') ? inner.slice(0, -1) : inner;
  return withoutTrailing.split('|').map((c) => c.trim());
}

function isSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
  const cells = parseMarkdownCells(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function isValidMarkdownTableBlock(lines: string[]): boolean {
  const tableLines = lines.filter((l) => l.trim().startsWith('|'));
  return tableLines.length >= 3 && isSeparatorLine(tableLines[1]);
}

function extractMarkdownBlocks(markdown: string): Array<{ raw: string; isTable: boolean; headers: string[]; rows: string[][] }> {
  const lines = markdown.split(/\r?\n/);
  const blocks: Array<{ raw: string; isTable: boolean; headers: string[]; rows: string[][] }> = [];
  let textBuf: string[] = [];
  let i = 0;

  const flushText = () => {
    if (textBuf.length > 0) {
      const joined = textBuf.join('\n').trim();
      if (joined) {
        blocks.push({ raw: joined, isTable: false, headers: [], rows: [] });
      }
      textBuf = [];
    }
  };

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (i + 1 < lines.length && trimmed.startsWith('|') && isSeparatorLine(lines[i + 1])) {
      flushText();
      const tblLines = [lines[i].trim(), lines[i + 1].trim()];
      let j = i + 2;
      while (j < lines.length && lines[j].trim().startsWith('|')) {
        tblLines.push(lines[j].trim());
        j++;
      }
      const headers = parseMarkdownCells(tblLines[0]);
      const rows = tblLines.slice(2).map((l) => parseMarkdownCells(l));
      blocks.push({
        raw: tblLines.join('\n'),
        isTable: true,
        headers,
        rows,
      });
      i = j;
      continue;
    }
    textBuf.push(lines[i]);
    i++;
  }
  flushText();
  return blocks;
}

export class ClaraPapierTravailService {
  /**
   * Detects recursively if the data (Markdown string or n8n JSON object/array)
   * is an audit workpaper ("Papier de travail" with "Nature de test").
   */
  public detectPapierTravail(data: unknown): boolean {
    if (!data) return false;

    if (typeof data === 'string') {
      const norm = normalizeToken(data);
      if (norm.includes('nature de test') || norm.includes('nature_de_test')) {
        return true;
      }
      if (norm.includes('feuille de couverture') && norm.includes('schema de calcul') && norm.includes('ecart')) {
        return true;
      }
      return false;
    }

    const visited = new WeakSet<object>();

    const checkRecursive = (node: unknown, depth: number): boolean => {
      if (!node || typeof node !== 'object' || depth > 7) return false;
      if (visited.has(node)) return false;
      visited.add(node);

      if (Array.isArray(node)) {
        return node.some((item) => checkRecursive(item, depth + 1));
      }

      const record = node as Record<string, unknown>;
      for (const key of Object.keys(record)) {
        const normKey = normalizeToken(key);
        if (isNatureKey(key) || normKey.includes('schema de calcul') || normKey.includes('cross references horizontale')) {
          const val = record[key];
          if (val !== undefined && val !== null && String(val).trim() !== '') {
            return true;
          }
        }

        const val = record[key];
        if (typeof val === 'string') {
          const normVal = normalizeToken(val);
          if (normVal === 'nature de test' || normVal === 'nature_de_test') {
            return true;
          }
        } else if (val && typeof val === 'object') {
          if (checkRecursive(val, depth + 1)) return true;
        }
      }

      return false;
    };

    return checkRecursive(data, 0);
  }

  /**
   * Pivote les deux premières tables Markdown (Signature et Infos mission)
   * pour les transformer de N-colonnes horizontales à 2 colonnes (Rubrique | Description).
   * Ne pivote pas si la table est déjà au format Rubrique | Description.
   */
  public pivotMarkdownTables(markdown: string): string {
    const blocks = extractMarkdownBlocks(markdown);
    let tableIndex = 0;

    const modified = blocks.map((block) => {
      if (!block.isTable) return block.raw;

      const currentIdx = tableIndex;
      tableIndex++;

      if (currentIdx !== 0 && currentIdx !== 1) {
        return block.raw;
      }

      const headers = block.headers;
      const firstHeaderNorm = normalizeToken(headers[0] || '');
      if (headers.length === 2 && (firstHeaderNorm === 'rubrique' || firstHeaderNorm === 'cle' || firstHeaderNorm === 'champ')) {
        return block.raw;
      }

      if (block.rows.length === 0) {
        return block.raw;
      }

      const cells = block.rows[0];
      let newTable = '| Rubrique | Description |\n| --- | --- |';
      headers.forEach((h, idx) => {
        if (h) {
          const cellVal = (cells[idx] ?? '').replace(/\|/g, '\\|');
          newTable += `\n| ${h} | ${cellVal} |`;
        }
      });
      return newTable;
    });

    return modified.join('\n\n');
  }

  /**
   * Extrait la formule du schéma de calcul à partir d'une table ou d'un objet JSON.
   */
  public extractSchemaFormula(data: unknown): string | null {
    if (!data) return null;

    if (typeof data === 'string') {
      const blocks = extractMarkdownBlocks(data);
      for (const b of blocks) {
        if (!b.isTable) continue;
        if (b.headers.length === 1 && normalizeToken(b.headers[0] || '').includes('schema de calcul')) {
          const val = b.rows[0]?.[0]?.trim();
          if (val) return val;
        }
      }
      return null;
    }

    const schemaTable = this.findTable(data, ['table 4b', 'schema de calcul', 'schéma de calcul']);
    if (Array.isArray(schemaTable) && schemaTable.length > 0 && schemaTable[0] && typeof schemaTable[0] === 'object') {
      const firstRow = schemaTable[0] as Record<string, unknown>;
      const val = Object.values(firstRow).find((v) => typeof v === 'string' && v.trim() !== '');
      if (typeof val === 'string') return val.trim();
    } else if (schemaTable && typeof schemaTable === 'object' && !Array.isArray(schemaTable)) {
      const val = Object.values(schemaTable as Record<string, unknown>).find((v) => typeof v === 'string' && v.trim() !== '');
      if (typeof val === 'string') return val.trim();
    }
    return null;
  }

  /**
   * Extrait les cross-références horizontales (ex: [A01], [A02], [A03]) depuis table 7.
   */
  public extractCrossRefsHorizontale(data: unknown): { byHeader: Record<string, string>; list: string[] } | null {
    const bracketRegex = /\[[^\]]+\]/;

    if (typeof data === 'string') {
      const blocks = extractMarkdownBlocks(data);
      for (const b of blocks) {
        if (!b.isTable || b.rows.length !== 1) continue;
        const row = b.rows[0];
        const refs: string[] = [];
        const byHeader: Record<string, string> = {};
        let hasBracketRef = false;
        let hasNumericHeaderColumns = false;

        b.headers.forEach((h, idx) => {
          const cell = (row[idx] || '').trim();
          const hNorm = normalizeToken(h);
          if (hNorm === 'ecart' || hNorm === 'assertion' || hNorm === 'conclusion' || hNorm.startsWith('ctr')) {
            hasNumericHeaderColumns = true;
          }
          if (bracketRegex.test(cell)) {
            hasBracketRef = true;
            refs.push(cell);
            if (h) byHeader[h] = cell;
          }
        });

        // Distinguish Table 7 (horizontal row matching main table headers) from Table 8 (cross references documentaire)
        const isDocCrossRefTable = b.headers.some((h) => normalizeToken(h) === 'document' || normalizeToken(h) === 'cross references');
        if (hasBracketRef && !isDocCrossRefTable && (hasNumericHeaderColumns || b.headers.length >= 5)) {
          return { byHeader, list: refs };
        }
      }
      return null;
    }

    const crossTable = this.findTable(data, ['table 7', 'cross references horizontale', 'cross reference horizontale']);
    if (Array.isArray(crossTable) && crossTable.length > 0 && crossTable[0] && typeof crossTable[0] === 'object') {
      const row = crossTable[0] as Record<string, unknown>;
      const refs: string[] = [];
      const byHeader: Record<string, string> = {};
      Object.entries(row).forEach(([k, v]) => {
        const valStr = String(v ?? '').trim();
        if (bracketRegex.test(valStr)) {
          refs.push(valStr);
          byHeader[k] = valStr;
        }
      });
      if (refs.length > 0) {
        return { byHeader, list: refs };
      }
    }
    return null;
  }

  /**
   * Prépare une réponse Markdown de Papier de Travail pour Aionui_client :
   * - Pivote les tables 0 et 1 (Signature & Informations mission)
   * - Extrait `Schéma de calcul` (table 4b) et `Cross references horizontale` (table 7) dans un marqueur DOM invisible
   * - Supprime les tables redondantes (table 4b 1-colonne, table 6 Total avec en-têtes dupliqués, table 7 avec en-têtes dupliqués)
   *   afin que les 3 scripts JS (`schema-calcul`, `totalisation`, `cross-ref-horizontale`) modélisent et alignent proprement.
   */
  public processMarkdownPapierTravail(markdown: string): string {
    const schemaFormula = this.extractSchemaFormula(markdown);
    const crossRefsHoriz = this.extractCrossRefsHorizontale(markdown);
    const blocks = extractMarkdownBlocks(markdown);

    let tableIdx = 0;
    const cleanedBlocks: string[] = [];
    let metaInjected = false;

    const buildMetaTag = (): string => {
      const attrs = ['data-claraverse-pt-meta="true"', 'style="display:none"'];
      if (schemaFormula) {
        attrs.push(`data-schema-formula="${escapeHtmlAttr(schemaFormula)}"`);
      }
      if (crossRefsHoriz && crossRefsHoriz.list.length > 0) {
        attrs.push(`data-cross-refs="${escapeHtmlAttr(JSON.stringify(crossRefsHoriz))}"`);
      }
      return `<div ${attrs.join(' ')}></div>`;
    };

    for (const block of blocks) {
      if (!block.isTable) {
        cleanedBlocks.push(block.raw);
        continue;
      }

      const currentIdx = tableIdx;
      tableIdx++;

      // 1. Pivoter uniquement les 2 premières tables (Signature + Mission Info)
      if (currentIdx === 0 || currentIdx === 1) {
        const headers = block.headers;
        const firstHeaderNorm = normalizeToken(headers[0] || '');
        if (!(headers.length === 2 && (firstHeaderNorm === 'rubrique' || firstHeaderNorm === 'cle')) && block.rows.length > 0) {
          const cells = block.rows[0];
          let pivoted = '| Rubrique | Description |\n| --- | --- |';
          headers.forEach((h, idx) => {
            if (h) {
              const cellVal = (cells[idx] ?? '').replace(/\|/g, '\\|');
              pivoted += `\n| ${h} | ${cellVal} |`;
            }
          });
          cleanedBlocks.push(pivoted);
          continue;
        }
        cleanedBlocks.push(block.raw);
        continue;
      }

      // 2. Supprimer la table unicolonne brute "Schéma de calcul" (modélisée côté front par papier-travail-schema-calcul.js)
      if (block.headers.length === 1 && normalizeToken(block.headers[0] || '').includes('schema de calcul')) {
        if (!metaInjected && (schemaFormula || crossRefsHoriz)) {
          cleanedBlocks.push(buildMetaTag());
          metaInjected = true;
        }
        continue;
      }

      // 3. Supprimer la table brute "Total / Totalisation" avec en-têtes dupliqués (gérée par papier-travail-totalisation.js + menu.js)
      if (block.rows.length === 1 && !block.headers.some((h) => normalizeToken(h) === 'document')) {
        const firstCellNorm = normalizeToken(block.rows[0]?.[0] || '');
        const hasMainHeaders = block.headers.some((h) => {
          const n = normalizeToken(h);
          return n === 'ecart' || n === 'assertion' || n === 'conclusion' || n.startsWith('ctr');
        });
        if (hasMainHeaders && (firstCellNorm === 'total' || firstCellNorm === 'totalisation' || firstCellNorm === 'total :')) {
          continue;
        }

        // 4. Supprimer la table brute "Cross references horizontale" avec en-têtes dupliqués (modélisée par papier-travail-cross-ref-horizontale.js)
        const isDocCrossRef = block.headers.some((h) => normalizeToken(h) === 'document' || normalizeToken(h) === 'cross references');
        const hasBracketCells = block.rows[0].some((c) => /\[[^\]]+\]/.test(c));
        if (!isDocCrossRef && hasMainHeaders && hasBracketCells) {
          if (!metaInjected && (schemaFormula || crossRefsHoriz)) {
            cleanedBlocks.push(buildMetaTag());
            metaInjected = true;
          }
          continue;
        }
      }

      cleanedBlocks.push(block.raw);
    }

    if (!metaInjected && (schemaFormula || crossRefsHoriz)) {
      cleanedBlocks.push(buildMetaTag());
    }

    return cleanedBlocks.join('\n\n');
  }

  /**
   * Convertit une réponse JSON structurée de Papier de Travail (ex: "Etape mission - Feuille couverture")
   * en Markdown propre et pivoté, compatible avec ReactMarkdown + TableToolbarWrapper + tablePersistence + 3 scripts JS.
   */
  public convertJsonPapierTravailToMarkdown(data: Record<string, unknown> | unknown[]): string {
    const parsed = this.extractStructuredFields(data);
    const parts: string[] = [];

    const formatKeyValueTable = (obj: Record<string, unknown> | undefined): string | null => {
      if (!obj || typeof obj !== 'object') return null;
      const entries = Object.entries(obj);
      if (entries.length === 0) return null;
      let md = '| Rubrique | Description |\n| --- | --- |';
      entries.forEach(([k, v]) => {
        const cleanVal = String(v ?? '')
          .replace(/\|/g, '\\|')
          .replace(/\r?\n/g, ' ')
          .trim();
        md += `\n| **${k}** | ${cleanVal || '-'} |`;
      });
      return md;
    };

    const formatArrayTable = (rows: Array<Record<string, unknown>> | undefined): string | null => {
      if (!Array.isArray(rows) || rows.length === 0) return null;
      const columns = Object.keys(rows[0] || {});
      if (columns.length === 0) return null;
      let md = `| ${columns.join(' | ')} |\n| ${columns.map(() => '---').join(' | ')} |`;
      rows.forEach((row) => {
        const cells = columns.map((col) => {
          const val = row?.[col];
          if (val === null || val === undefined) return '';
          return String(val).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
        });
        md += `\n| ${cells.join(' | ')} |`;
      });
      return md;
    };

    const sigMd = formatKeyValueTable(parsed.signature);
    if (sigMd) parts.push(sigMd);

    const missionMd = formatKeyValueTable(parsed.missionInfo);
    if (missionMd) parts.push(missionMd);

    if (parsed.objectives) {
      const objEscaped = parsed.objectives.replace(/\r?\n/g, '<br><br>').replace(/\|/g, '\\|');
      parts.push(`| **OBJECTIFS** |\n| --- |\n| ${objEscaped} |`);
    }

    const tasksMd = formatArrayTable(parsed.tasks);
    if (tasksMd) parts.push(tasksMd);

    if (parsed.schemaFormula || (parsed.crossRefsHorizontale && parsed.crossRefsHorizontale.list.length > 0)) {
      const attrs = ['data-claraverse-pt-meta="true"', 'style="display:none"'];
      if (parsed.schemaFormula) {
        attrs.push(`data-schema-formula="${escapeHtmlAttr(parsed.schemaFormula)}"`);
      }
      if (parsed.crossRefsHorizontale && parsed.crossRefsHorizontale.list.length > 0) {
        attrs.push(`data-cross-refs="${escapeHtmlAttr(JSON.stringify(parsed.crossRefsHorizontale))}"`);
      }
      parts.push(`<div ${attrs.join(' ')}></div>`);
    }

    const testMd = formatArrayTable(parsed.testSection?.rows);
    if (testMd) parts.push(testMd);

    const crossDocMd = formatArrayTable(parsed.crossRefs);
    if (crossDocMd) parts.push(crossDocMd);

    const legendsMd = formatArrayTable(parsed.legends);
    if (legendsMd) parts.push(legendsMd);

    const revueRaw = this.findTable(data, ['table 10', 'revue manager']);
    if (Array.isArray(revueRaw) && revueRaw.length > 0) {
      const revueMd = formatArrayTable(revueRaw as Array<Record<string, unknown>>);
      if (revueMd) parts.push(revueMd);
    }

    return parts.join('\n\n');
  }

  /**
   * Processes the data to generate either cleaned Markdown (if string)
   * or `"__PAPIER_TRAVAIL__" + JSON.stringify(papierData)` (if JSON object).
   */
  public process(data: unknown): string {
    if (typeof data === 'string') {
      if (!isValidMarkdownTableBlock(data.split(/\r?\n/))) {
        return this.processMarkdownPapierTravail(data);
      }
      return this.processMarkdownPapierTravail(data);
    }

    try {
      const papierData = this.extractStructuredFields(data);
      return '__PAPIER_TRAVAIL__' + JSON.stringify(papierData);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      console.error('Error processing Papier de Travail:', error);
      return `__ERROR__ Erreur lors du traitement du Papier de Travail: ${msg}`;
    }
  }

  private extractStructuredFields(data: unknown): PapierTravailData {
    const signatureRaw = this.findTable(data, ['table 0', 'signature worksheet']);
    const missionInfoRaw = this.findTable(data, ['table 1']);
    const objectivesRaw = this.findTable(data, ['table 2', 'objectifs']);
    const tasksRaw = this.findTable(data, ['table 3', 'travaux']);
    const testTableRaw = this.findTable(data, ['table 5', 'modelised table', 'table principale']);
    const legendsRaw = this.findTable(data, ['table 9', 'legendes', 'légendes']);
    const managerReviewRaw = this.findTable(data, ['table 10', 'revue manager']);
    const crossRefsRaw = this.findTable(data, ['table 8', 'cross references documentaire']);

    const signature = Array.isArray(signatureRaw) ? (signatureRaw[0] as Record<string, unknown>) : (signatureRaw as Record<string, unknown> | undefined);
    const missionInfo = Array.isArray(missionInfoRaw) ? (missionInfoRaw[0] as Record<string, unknown>) : (missionInfoRaw as Record<string, unknown> | undefined);

    const reference = String(missionInfo?.['Réf. papier de travail'] || missionInfo?.['Référence'] || missionInfo?.['Reference'] || signature?.['Référence'] || signature?.['Reference'] || '').trim() || `REF-AUDIT-${Date.now().toString().slice(-4)}`;

    const natureEntry = missionInfo ? Object.entries(missionInfo).find(([k]) => isNatureKey(k)) : undefined;
    const natureDeTest = natureEntry ? String(natureEntry[1] ?? '').trim() : undefined;

    const preparer = String(signature?.['Préparateur'] || signature?.['Preparer'] || 'KMP');
    const reviewer = String(signature?.['Superviseur'] || signature?.['Reviewer'] || 'JFK');

    let objectives = '';
    if (Array.isArray(objectivesRaw) && objectivesRaw.length > 0 && objectivesRaw[0] && typeof objectivesRaw[0] === 'object') {
      const firstObj = objectivesRaw[0] as Record<string, unknown>;
      objectives = String(firstObj['OBJECTIFS'] ?? firstObj['objectifs'] ?? Object.values(firstObj)[0] ?? '');
    } else if (objectivesRaw && typeof objectivesRaw === 'object' && !Array.isArray(objectivesRaw)) {
      const rec = objectivesRaw as Record<string, unknown>;
      objectives = String(rec['OBJECTIFS'] ?? rec['objectifs'] ?? Object.values(rec)[0] ?? '');
    }

    const managerReview: RevuePoint[] = Array.isArray(managerReviewRaw)
      ? managerReviewRaw.map((rawRow, idx) => {
          const row = (rawRow || {}) as Record<string, unknown>;
          const statutStr = String(row.Statut ?? row.statut ?? '').toLowerCase();
          const statut: 'ok' | 'warn' | 'ko' = statutStr.includes('val') || statutStr.includes('ok') ? 'ok' : statutStr.includes('suivre') || statutStr.includes('warn') ? 'warn' : 'ko';
          return {
            num: Number(row.no ?? row.No ?? idx + 1) || idx + 1,
            titre: String(row.Titre ?? row.Point ?? 'Point de revue'),
            statut,
            prep: String(row.Preparer ?? row.prep ?? ''),
            rev: String(row.Superviseur ?? row.rev ?? ''),
          };
        })
      : [];

    const testRows = Array.isArray(testTableRaw) ? (testTableRaw as Array<Record<string, unknown>>) : [];
    const schemaFormula = this.extractSchemaFormula(data) || undefined;
    const crossRefsHorizontale = this.extractCrossRefsHorizontale(data) || undefined;

    return {
      reference,
      natureDeTest,
      schemaFormula,
      crossRefsHorizontale,
      signature,
      missionInfo,
      objectives,
      tasks: Array.isArray(tasksRaw) ? (tasksRaw as Array<Record<string, unknown>>) : [],
      testSection:
        testRows.length > 0
          ? {
              headers: Object.keys(testRows[0] || {}),
              rows: testRows,
            }
          : undefined,
      legends: Array.isArray(legendsRaw) ? (legendsRaw as Array<Record<string, unknown>>) : [],
      managerReview,
      crossRefs: Array.isArray(crossRefsRaw) ? (crossRefsRaw as Array<Record<string, unknown>>) : [],
      preparer,
      reviewer,
    };
  }

  private keyMatchesKeywords(normalizedKey: string, keywords: string[]): boolean {
    return keywords.some((kw) => {
      const normKw = normalizeToken(kw);
      if (!normKw) return false;
      const escaped = normKw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const boundaryRegex = new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`);
      return boundaryRegex.test(normalizedKey);
    });
  }

  private findTable(data: unknown, keywords: string[], depth = 0): unknown {
    if (!data || typeof data !== 'object' || depth > 5) return null;

    if (Array.isArray(data)) {
      for (const item of data) {
        const found = this.findTable(item, keywords, depth + 1);
        if (found !== null) return found;
      }
      return null;
    }

    const record = data as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      const keyNorm = normalizeToken(key);
      if (this.keyMatchesKeywords(keyNorm, keywords)) {
        return record[key];
      }
    }

    for (const key of Object.keys(record)) {
      const val = record[key];
      if (val && typeof val === 'object') {
        const found = this.findTable(val, keywords, depth + 1);
        if (found !== null) return found;
      }
    }

    return null;
  }
}

export const claraPapierTravailService = new ClaraPapierTravailService();
