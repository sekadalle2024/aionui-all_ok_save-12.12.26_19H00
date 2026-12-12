import * as XLSX from 'xlsx-republish';
import ExcelJS from 'exceljs';
import { getWorkflowTheme, loadSavedWorkflowTheme } from './workflowTheme';

export type SamplingMethodKey = 'random' | 'systematic' | 'monetary' | 'mus' | 'stratified' | 'fixed' | 'with_replacement' | 'calculate-size';

export type AnalysisMethodKey = 'duplicates' | 'gaps' | 'benford' | 'threshold' | 'weekend' | 'round_amounts' | 'outliers' | 'period_changes';

export type EchantillonnageMethodKey = SamplingMethodKey | AnalysisMethodKey | 'fraud';

export interface SamplingInputTable {
  tableId: string;
  headers: string[];
  rows: string[][];
}

export interface SamplingStatistics {
  population_size?: number;
  sample_size?: number;
  sampling_rate?: number;
  population_total?: number;
  sample_total?: number;
  population_mean?: number;
  sample_mean?: number;
  population_std?: number;
  sample_std?: number;
  estimated_total?: number;
  [key: string]: unknown;
}

export interface SamplingPersistedSectionTable {
  tableHtml: string;
  updatedAt: number;
}

export interface EchantillonnageAccordionData {
  type: 'sampling' | 'analysis';
  methodLabel: string;
  methodKey: string;
  filename?: string;
  statistics: SamplingStatistics;
  description: Record<string, string | number>;
  sourceTable?: {
    headers: string[];
    rows: string[][];
  };
  resultTable?: {
    headers: string[];
    rows: string[][];
  };
  analysisDetails?: Record<string, unknown>;
}

export interface EchantillonnageSavedData {
  accordionData: EchantillonnageAccordionData;
  openSections?: Record<string, boolean>;
  sectionTables?: Record<string, SamplingPersistedSectionTable>;
  source?: 'widget' | 'menu' | 'autotrigger';
  updatedAt: number;
}

export interface PerformSamplingParams {
  method: string;
  sampleSize?: number | null;
  interval?: number | null;
  confidenceLevel?: number;
  tolerableError?: number;
  expectedError?: number;
  populationValue?: number | null;
  monetaryColumn?: string | null;
  stratifyColumn?: string | null;
  fixedRecords?: number[] | null;
  filename?: string;
}

export interface PerformSamplingResponse {
  success: boolean;
  originalTable: {
    tableId: string;
    headers: string[];
    rows: string[][];
    sampleSize: number;
    method: string;
    statistics?: SamplingStatistics | null;
  };
  sampleTable: {
    tableId: string;
    headers: string[];
    rows: string[][];
    sampleSize: number;
    method: string;
    statistics: SamplingStatistics;
  };
  message: string;
  statistics: SamplingStatistics;
  accordionData: EchantillonnageAccordionData;
  accordionPayload: string;
}

export interface CalculateSizeParams {
  populationSize: number;
  confidenceLevel?: number;
  tolerableError?: number;
  expectedError?: number;
}

export interface CalculateSizeResponse {
  success: boolean;
  sampleSize: number;
  recommendedSampleSize: number;
  populationSize: number;
  confidenceLevel: number;
  tolerableError: number;
  expectedError: number;
  samplingRate: number;
  formula: string;
  message: string;
  originalTable: {
    tableId: string;
    headers: string[];
    rows: string[][];
    sampleSize: number;
    method: string;
  };
  sampleTable: {
    tableId: string;
    headers: string[];
    rows: string[][];
    sampleSize: number;
    method: string;
    statistics: SamplingStatistics;
  };
  statistics: SamplingStatistics;
  accordionData: EchantillonnageAccordionData;
  accordionPayload: string;
}

export interface PerformAnalysisParams {
  method: AnalysisMethodKey;
  columns?: string[] | null;
  sequenceColumn?: string | null;
  amountColumn?: string | null;
  dateColumn?: string | null;
  threshold?: number | null;
  zScoreThreshold?: number | null;
  filename?: string;
}

export interface PerformAnalysisResponse {
  success: boolean;
  result: {
    tableId: string;
    headers: string[];
    rows: string[][];
    count: number;
    method: string;
    details: Record<string, unknown>;
  };
  message: string;
  statistics: Record<string, unknown>;
  accordionData: EchantillonnageAccordionData;
  accordionPayload: string;
}

export const METHOD_LABELS: Record<string, string> = {
  random: 'Aléatoire simple',
  systematic: 'Systématique',
  monetary: 'Monétaire (MUS)',
  mus: 'Monétaire (MUS)',
  stratified: 'Stratifié',
  fixed: 'Enregistrements fixes',
  with_replacement: 'Avec remise',
  'calculate-size': 'Calculer taille échantillon',
  duplicates: 'Détection doublons',
  gaps: 'Trous de séquence',
  benford: 'Loi de Benford',
  threshold: 'Seuil de détection',
  weekend: 'Transactions week-end',
  round_amounts: 'Montants ronds',
  outliers: 'Valeurs aberrantes',
  period_changes: 'Variations périodiques',
};

export const METHOD_AUDIT_SIGNIFICANCE: Record<string, string> = {
  random: "Sélection probabiliste équiprobable conforme à l'ISA 530 : chaque élément de la population dispose de la même probabilité d'être sélectionné pour des tests de détail ou de conformité.",
  systematic: "Sélection à intervalle constant à partir d'un point de départ aléatoire : adaptée aux populations ordonnées chronologiquement ou numériquement (factures, écritures).",
  monetary: "Échantillonnage par Unité Monétaire (MUS) pondéré proportionnellement aux montants : concentre l'effort d'audit sur les éléments de valeur élevée pour détecter les anomalies de surévaluation.",
  mus: "Échantillonnage par Unité Monétaire (MUS) pondéré proportionnellement aux montants : concentre l'effort d'audit sur les éléments de valeur élevée pour détecter les anomalies de surévaluation.",
  stratified: 'Découpage de la population en strates homogènes suivi de tirages proportionnels : améliore la représentativité par catégorie, agence ou typologie tout en réduisant la variance.',
  fixed: "Sélection ciblée d'enregistrements spécifiques par indices (0-based) : utile pour les vérifications dirigées sur des éléments identifiés ou sensibles.",
  with_replacement: 'Tirage aléatoire avec remise autorisant plusieurs sélections du même individu : conforme aux hypothèses théoriques de sondage avec remise.',
  'calculate-size': "Détermination statistique de la taille d'échantillon optimale (formule ISA / Cochran corrigée pour population finie) en fonction du niveau de confiance et du seuil d'erreur tolérable.",
  duplicates: "Identification d'enregistrements en double sur les colonnes clés (risque de double comptabilisation ou double paiement).",
  gaps: 'Détection des ruptures de séquence numérique sur des pièces justificatives (factures, bons de commande, avoirs).',
  benford: 'Contrôle de conformité de la distribution du premier chiffre significatif (Loi de Benford) avec test du Chi-deux (seuil critique 15,51 à α = 5 %).',
  threshold: "Détection des transactions comprises entre 80 % et 100 % d'un seuil d'autorisation (indice potentiel de fractionnement).",
  weekend: 'Repérage des écritures ou opérations enregistrées les samedis et dimanches hors jours ouvrables standards.',
  round_amounts: 'Filtrage des montants ronds (multiples de 100, 500, 1 000) pouvant révéler des estimations ou écritures manuelles fictives.',
  outliers: 'Détection statistique des valeurs aberrantes dont le Z-score dépasse le seuil défini par rapport à la moyenne de la population.',
  period_changes: 'Analyse mensuelle des volumes et détection des variations inter-périodes supérieures à 50 %.',
};

const MONETARY_KEYWORDS = ['montant', 'solde', 'valeur', 'amount', 'total', 'ht', 'ttc', 'debit', 'credit', 'débit', 'crédit'];
const STRATIFY_KEYWORDS = ['categorie', 'catégorie', 'region', 'région', 'type', 'statut', 'departement', 'département', 'secteur', 'service', 'agence'];

export function cleanNumericValue(value: unknown): number {
  if (value === null || value === undefined || value === '') return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;

  let str = String(value)
    .replace(/[\s\u00A0\u202F]/g, '')
    .replace(/fcfa|eur|xof|xaf|usd|€|\$/gi, '')
    .trim();

  if (!str || str === '-') return 0;

  const hasComma = str.includes(',');
  const hasDot = str.includes('.');
  if (hasComma && hasDot) {
    if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      str = str.replace(/,/g, '');
    }
  } else if (hasComma) {
    const parts = str.split(',');
    if (parts.length === 2 && parts[1].length <= 4) {
      str = `${parts[0]}.${parts[1]}`;
    } else {
      str = str.replace(/,/g, '');
    }
  }

  const sanitized = str.replace(/[^0-9.-]/g, '');
  if (!sanitized || sanitized === '-' || sanitized === '.') return 0;
  const parsed = Number.parseFloat(sanitized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function isStrictlyNumeric(value: unknown): boolean {
  if (typeof value === 'number') return Number.isFinite(value);
  const raw = String(value ?? '').trim();
  if (!raw) return false;
  const cleaned = raw.replace(/[\s\u00A0\u202F,.\-+]/g, '').replace(/fcfa|eur|xof|xaf|usd|€|\$/gi, '');
  return cleaned.length > 0 && /^\d+$/.test(cleaned);
}

function roundTo(val: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

export function formatSamplingNumber(val: number | undefined | null, decimals = 2): string {
  if (val === undefined || val === null || !Number.isFinite(val)) return '—';
  return new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: Number.isInteger(val) ? 0 : decimals,
    maximumFractionDigits: decimals,
  }).format(val);
}

export async function parseSamplingDataFile(file: File): Promise<SamplingInputTable> {
  const lowerName = file.name.toLowerCase();
  const tableId = `table_${Date.now()}`;

  if (lowerName.endsWith('.csv')) {
    const text = await file.text();
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);
    if (lines.length < 2) {
      throw new Error('Le fichier CSV est vide ou ne contient aucune ligne de données.');
    }
    const sep = lines[0].includes(';') ? ';' : ',';
    const splitCsvLine = (line: string): string[] => {
      const cells: string[] = [];
      let current = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            current += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === sep && !inQuotes) {
          cells.push(current.trim());
          current = '';
        } else {
          current += ch;
        }
      }
      cells.push(current.trim());
      return cells;
    };

    const rawHeaders = splitCsvLine(lines[0]);
    const validIndices = rawHeaders.map((h, idx) => (h !== '' ? idx : -1)).filter((idx) => idx >= 0);
    const headers = validIndices.map((idx) => rawHeaders[idx]);
    if (headers.length === 0) {
      throw new Error('Aucun en-tête de colonne trouvé dans le fichier CSV.');
    }
    const rows = lines
      .slice(1)
      .map((line) => {
        const parts = splitCsvLine(line);
        return validIndices.map((idx) => String(parts[idx] ?? '').trim());
      })
      .filter((r) => r.some((cell) => cell !== ''));
    if (rows.length === 0) {
      throw new Error('Aucune ligne de données trouvée dans le fichier CSV.');
    }
    return { tableId, headers, rows };
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheet = workbook.SheetNames[0];
  if (!firstSheet) {
    throw new Error('Aucune feuille trouvée dans le classeur Excel.');
  }
  const worksheet = workbook.Sheets[firstSheet];
  const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    defval: '',
    raw: false,
  });

  if (rawMatrix.length < 2) {
    throw new Error("Le fichier est vide ou ne contient qu'une seule ligne.");
  }

  const headerRowIndex = rawMatrix.findIndex((row) => Array.isArray(row) && row.some((c) => String(c ?? '').trim() !== ''));
  if (headerRowIndex < 0) {
    throw new Error('Aucun en-tête de colonne trouvé dans le fichier Excel.');
  }

  const rawHeaders = (rawMatrix[headerRowIndex] as unknown[]).map((h) => String(h ?? '').trim());
  const validIndices = rawHeaders.map((h, idx) => (h !== '' ? idx : -1)).filter((idx) => idx >= 0);
  const headers = validIndices.map((idx) => rawHeaders[idx]);

  if (headers.length === 0) {
    throw new Error('Aucun en-tête de colonne valide trouvé.');
  }

  const rows = rawMatrix
    .slice(headerRowIndex + 1)
    .filter((row) => Array.isArray(row) && validIndices.some((idx) => String(row[idx] ?? '').trim() !== ''))
    .map((row) => validIndices.map((idx) => String((row as unknown[])[idx] ?? '').trim()));

  if (rows.length === 0) {
    throw new Error('Le fichier ne contient aucune ligne de données exploitable.');
  }

  return { tableId, headers, rows };
}

function getZScore(confidenceLevel: number): number {
  if (confidenceLevel >= 0.99) return 2.576;
  if (confidenceLevel >= 0.95) return 1.96;
  if (confidenceLevel >= 0.9) return 1.645;
  return 1.96;
}

export function computeOptimalSampleSize(populationSize: number, confidenceLevel = 0.95, tolerableError = 0.05, expectedError = 0.01): number {
  const N = Math.max(1, Math.floor(populationSize));
  const z = getZScore(confidenceLevel);
  const p = expectedError > 0 && expectedError < 1 ? expectedError : 0.5;
  const E = tolerableError > 0 ? tolerableError : 0.05;
  const n0 = (z * z * p * (1 - p)) / (E * E);
  const n = n0 / (1 + (n0 - 1) / N);
  return Math.max(1, Math.min(N, Math.ceil(n)));
}

export function calculateSampleSizeLocal(params: CalculateSizeParams): CalculateSizeResponse {
  const populationSize = Math.max(1, Math.floor(params.populationSize || 1000));
  const confidenceLevel = params.confidenceLevel && params.confidenceLevel > 0 && params.confidenceLevel < 1 ? params.confidenceLevel : 0.95;
  const tolerableError = params.tolerableError && params.tolerableError > 0 && params.tolerableError < 1 ? params.tolerableError : 0.05;
  const expectedError = params.expectedError && params.expectedError >= 0 && params.expectedError < 1 ? params.expectedError : 0.01;

  const sampleSize = computeOptimalSampleSize(populationSize, confidenceLevel, tolerableError, expectedError);
  const samplingRate = roundTo((sampleSize / populationSize) * 100, 2);
  const formula = `n = (Z² × p × (1 - p)) / E² ajusté pour population finie (N = ${populationSize})`;
  const message = `✅ Taille d'échantillon recommandée : ${sampleSize} pour une population de ${populationSize}`;

  const paramHeaders = ['Paramètre', 'Valeur'];
  const paramRows: string[][] = [
    ['Taille population (N)', formatSamplingNumber(populationSize, 0)],
    ['Niveau de confiance', `${(confidenceLevel * 100).toFixed(0)} %`],
    ['Erreur tolérable (E)', `${(tolerableError * 100).toFixed(1)} %`],
    ['Erreur attendue (p)', `${(expectedError * 100).toFixed(1)} %`],
    ['Taille recommandée (n)', formatSamplingNumber(sampleSize, 0)],
    ['Taux de sondage', `${samplingRate.toFixed(2)} %`],
    ['Formule', formula],
  ];

  const statistics: SamplingStatistics = {
    population_size: populationSize,
    sample_size: sampleSize,
    sampling_rate: samplingRate,
  };

  const accordionData: EchantillonnageAccordionData = {
    type: 'sampling',
    methodLabel: METHOD_LABELS['calculate-size'],
    methodKey: 'calculate-size',
    statistics,
    description: {
      Méthode: METHOD_LABELS['calculate-size'],
      'Signification Audit': METHOD_AUDIT_SIGNIFICANCE['calculate-size'],
      Population: `${populationSize} enregistrements`,
      'Niveau de confiance': `${(confidenceLevel * 100).toFixed(0)} %`,
      'Erreur tolérable': `${(tolerableError * 100).toFixed(1)} %`,
      'Erreur attendue': `${(expectedError * 100).toFixed(1)} %`,
      Formule: formula,
    },
    sourceTable: {
      headers: ['Paramètre d’entrée', 'Valeur fournie'],
      rows: paramRows.slice(0, 4),
    },
    resultTable: {
      headers: paramHeaders,
      rows: paramRows,
    },
  };

  return {
    success: true,
    sampleSize,
    recommendedSampleSize: sampleSize,
    populationSize,
    confidenceLevel,
    tolerableError,
    expectedError,
    samplingRate: samplingRate / 100,
    formula,
    message,
    originalTable: {
      tableId: 'calculate_size_input',
      headers: ['Paramètre d’entrée', 'Valeur fournie'],
      rows: paramRows.slice(0, 4),
      sampleSize: populationSize,
      method: 'original',
    },
    sampleTable: {
      tableId: 'calculate_size_result',
      headers: paramHeaders,
      rows: paramRows,
      sampleSize,
      method: 'calculate-size',
      statistics,
    },
    statistics,
    accordionData,
    accordionPayload: `__ECHANTILLONNAGE_AUDIT__${JSON.stringify(accordionData)}`,
  };
}

function resolveMonetaryColumn(headers: string[], rows: string[][], hint?: string | null): string | null {
  if (headers.length === 0) return null;

  if (hint && hint.trim()) {
    const trimmed = hint.trim();
    const exact = headers.find((h) => h === trimmed);
    if (exact) return exact;
    const ci = headers.find((h) => h.toLowerCase() === trimmed.toLowerCase());
    if (ci) return ci;
    const partial = headers.find((h) => h.toLowerCase().includes(trimmed.toLowerCase()));
    if (partial) return partial;
  }

  const kwMatch = headers.find((h) => MONETARY_KEYWORDS.some((kw) => h.toLowerCase().includes(kw)));
  if (kwMatch) return kwMatch;

  // Fallback: pick column where majority of non-empty values are numeric
  const sampleRows = rows.slice(0, 50);
  const numericCol = headers.find((_h, idx) => {
    const nonEmpty = sampleRows.map((r) => r[idx]).filter((v) => String(v ?? '').trim() !== '');
    if (nonEmpty.length === 0) return false;
    const numericCount = nonEmpty.filter((v) => isStrictlyNumeric(v)).length;
    return numericCount / nonEmpty.length >= 0.7;
  });

  return numericCol || null;
}

function resolveStratifyColumn(headers: string[], rows: string[][], hint?: string | null): string | null {
  if (headers.length === 0) return null;

  let candidateHint = hint?.trim() || null;
  // Guard from 00_MEMO_CORRECTION_BOGUES_ECHANTILLONNAGE_MUS_STRATIFIE.md:
  // Ignore prompt default "Montant" when stratifying
  if (candidateHint && ['montant', 'solde', 'valeur', 'amount'].some((kw) => candidateHint!.toLowerCase().includes(kw))) {
    candidateHint = null;
  }

  if (candidateHint) {
    const exact = headers.find((h) => h === candidateHint);
    if (exact) return exact;
    const ci = headers.find((h) => h.toLowerCase() === candidateHint!.toLowerCase());
    if (ci) return ci;
    const partial = headers.find((h) => h.toLowerCase().includes(candidateHint!.toLowerCase()));
    if (partial) return partial;
  }

  const kwMatch = headers.find((h) => STRATIFY_KEYWORDS.some((kw) => h.toLowerCase().includes(kw)));
  if (kwMatch) return kwMatch;

  // Fallback: categorical text column with 2..20 unique values
  const catCol = headers.find((h, idx) => {
    if (MONETARY_KEYWORDS.some((kw) => h.toLowerCase().includes(kw))) return false;
    const uniqueVals = new Set(rows.map((r) => String(r[idx] ?? '').trim()).filter(Boolean));
    return uniqueVals.size >= 2 && uniqueVals.size <= 20;
  });
  if (catCol) return catCol;

  // Last resort: first column that is not a monetary column
  return headers.find((h) => !MONETARY_KEYWORDS.some((kw) => h.toLowerCase().includes(kw))) || headers[0];
}

function calculateSampleStatisticsLocal(headers: string[], originalRows: string[][], sampleRows: string[][], monetaryColumn?: string | null): SamplingStatistics {
  const popLen = originalRows.length;
  const sampLen = sampleRows.length;
  const stats: SamplingStatistics = {
    population_size: popLen,
    sample_size: sampLen,
    sampling_rate: popLen > 0 ? roundTo((sampLen / popLen) * 100, 2) : 0,
  };

  const monCol = resolveMonetaryColumn(headers, originalRows, monetaryColumn);
  if (monCol) {
    const colIdx = headers.indexOf(monCol);
    if (colIdx >= 0) {
      const popVals = originalRows.map((r) => cleanNumericValue(r[colIdx]));
      const sampVals = sampleRows.map((r) => cleanNumericValue(r[colIdx]));

      const popSum = popVals.reduce((a, b) => a + b, 0);
      const sampSum = sampVals.reduce((a, b) => a + b, 0);
      const popMean = popLen > 0 ? popSum / popLen : 0;
      const sampMean = sampLen > 0 ? sampSum / sampLen : 0;

      const computeStd = (vals: number[], mean: number): number => {
        if (vals.length <= 1) return 0;
        const variance = vals.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / (vals.length - 1);
        return Math.sqrt(variance);
      };

      stats.population_total = roundTo(popSum, 2);
      stats.sample_total = roundTo(sampSum, 2);
      stats.population_mean = roundTo(popMean, 2);
      stats.sample_mean = roundTo(sampMean, 2);
      stats.population_std = roundTo(computeStd(popVals, popMean), 2);
      stats.sample_std = roundTo(computeStd(sampVals, sampMean), 2);

      if (sampLen > 0) {
        const expansionFactor = popLen / sampLen;
        stats.estimated_total = roundTo(sampSum * expansionFactor, 2);
      }
    }
  }

  return stats;
}

function randomIndicesWithoutReplacement(populationSize: number, sampleSize: number): number[] {
  const actual = Math.min(Math.max(0, sampleSize), populationSize);
  const pool = Array.from({ length: populationSize }, (_, i) => i);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, actual).sort((a, b) => a - b);
}

export function performSamplingLocal(tableData: SamplingInputTable, params: PerformSamplingParams): PerformSamplingResponse {
  const { headers, rows } = tableData;
  const popLen = rows.length;
  if (popLen === 0) {
    throw new Error('La table source ne contient aucune ligne à échantillonner.');
  }

  const rawMethod = (params.method || 'random').toLowerCase().trim();
  const method = rawMethod === 'mus' ? 'monetary' : rawMethod;

  const confidenceLevel = params.confidenceLevel ?? 0.95;
  const tolerableError = params.tolerableError ?? 0.05;
  const expectedError = params.expectedError ?? 0.01;

  let sampleSize = params.sampleSize && params.sampleSize > 0 ? Math.floor(params.sampleSize) : computeOptimalSampleSize(popLen, confidenceLevel, tolerableError, expectedError);
  if (method !== 'with_replacement') {
    sampleSize = Math.min(sampleSize, popLen);
  }

  let selectedIndices: number[] = [];
  let effectiveMonetaryCol: string | null = null;
  let effectiveStratifyCol: string | null = null;

  if (method === 'random') {
    selectedIndices = randomIndicesWithoutReplacement(popLen, sampleSize);
    effectiveMonetaryCol = resolveMonetaryColumn(headers, rows, params.monetaryColumn);
  } else if (method === 'systematic') {
    const interval = params.interval && params.interval > 0 ? Math.floor(params.interval) : sampleSize > 0 ? Math.max(1, Math.floor(popLen / sampleSize)) : 10;
    const start = Math.floor(Math.random() * Math.min(interval, popLen));
    for (let i = start; i < popLen; i += interval) {
      selectedIndices.push(i);
    }
    effectiveMonetaryCol = resolveMonetaryColumn(headers, rows, params.monetaryColumn);
  } else if (method === 'monetary') {
    const monCol = resolveMonetaryColumn(headers, rows, params.monetaryColumn);
    if (!monCol) {
      throw new Error('Colonne monétaire introuvable dans le tableau pour la méthode MUS.');
    }
    effectiveMonetaryCol = monCol;
    const colIdx = headers.indexOf(monCol);
    const weights = rows.map((r) => Math.abs(cleanNumericValue(r[colIdx])));
    const computedTotal = weights.reduce((a, b) => a + b, 0);
    const totalValue = params.populationValue && params.populationValue > 0 ? params.populationValue : computedTotal;

    if (totalValue <= 0) {
      selectedIndices = randomIndicesWithoutReplacement(popLen, sampleSize);
    } else {
      const samplingInterval = totalValue / Math.max(1, sampleSize);
      const cumulative: number[] = [];
      let running = 0;
      for (const w of weights) {
        running += w;
        cumulative.push(running);
      }

      const start = Math.random() * samplingInterval;
      const seen = new Set<number>();
      let currentTarget = start;
      let cursor = 0;

      for (let step = 0; step < sampleSize; step++) {
        while (cursor < popLen && cumulative[cursor] < currentTarget) {
          cursor++;
        }
        if (cursor < popLen && !seen.has(cursor)) {
          seen.add(cursor);
          selectedIndices.push(cursor);
        }
        currentTarget += samplingInterval;
      }
      selectedIndices.sort((a, b) => a - b);
    }
  } else if (method === 'stratified') {
    const stratCol = resolveStratifyColumn(headers, rows, params.stratifyColumn ?? params.monetaryColumn);
    if (!stratCol) {
      throw new Error('Colonne de stratification introuvable (ex: Catégorie, Région, Statut).');
    }
    effectiveStratifyCol = stratCol;
    effectiveMonetaryCol = resolveMonetaryColumn(headers, rows, null);

    const colIdx = headers.indexOf(stratCol);
    const groups = new Map<string, number[]>();
    rows.forEach((row, idx) => {
      const key = String(row[colIdx] ?? '').trim() || '(Vide)';
      const bucket = groups.get(key);
      if (bucket) bucket.push(idx);
      else groups.set(key, [idx]);
    });

    const chosen: number[] = [];
    groups.forEach((groupIndices) => {
      const proportion = groupIndices.length / popLen;
      const quota = Math.min(groupIndices.length, Math.max(1, Math.round(sampleSize * proportion)));
      const pool = [...groupIndices];
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      chosen.push(...pool.slice(0, quota));
    });
    selectedIndices = chosen.sort((a, b) => a - b);
  } else if (method === 'fixed') {
    if (!params.fixedRecords || params.fixedRecords.length === 0) {
      throw new Error("Aucun indice d'enregistrement fixe fourni.");
    }
    selectedIndices = params.fixedRecords.map((i) => Math.floor(i)).filter((i) => i >= 0 && i < popLen);
    effectiveMonetaryCol = resolveMonetaryColumn(headers, rows, params.monetaryColumn);
  } else if (method === 'with_replacement') {
    for (let i = 0; i < sampleSize; i++) {
      selectedIndices.push(Math.floor(Math.random() * popLen));
    }
    effectiveMonetaryCol = resolveMonetaryColumn(headers, rows, params.monetaryColumn);
  } else {
    throw new Error(`Méthode d'échantillonnage '${method}' non reconnue.`);
  }

  const sampleRows = selectedIndices.map((idx) => [...rows[idx]]);
  const statistics = calculateSampleStatisticsLocal(headers, rows, sampleRows, effectiveMonetaryCol);
  const methodLabel = METHOD_LABELS[method] || method;

  const description: Record<string, string | number> = {
    Méthode: methodLabel,
    'Signification Audit': METHOD_AUDIT_SIGNIFICANCE[method] || METHOD_AUDIT_SIGNIFICANCE.random,
    'Fichier analysé': params.filename || 'Données du tableau',
    Population: `${popLen} enregistrements`,
    'Échantillon obtenu': `${sampleRows.length} enregistrements`,
    'Taux de sondage': `${statistics.sampling_rate ?? 0} %`,
    'Niveau de confiance': `${(confidenceLevel * 100).toFixed(0)} %`,
  };
  if (params.interval && method === 'systematic') {
    description['Intervalle appliqué'] = params.interval;
  }
  if (effectiveMonetaryCol && method === 'monetary') {
    description['Colonne monétaire'] = effectiveMonetaryCol;
  }
  if (effectiveStratifyCol && method === 'stratified') {
    description['Colonne de stratification'] = effectiveStratifyCol;
  }
  if (params.fixedRecords && method === 'fixed') {
    description['Indices sélectionnés'] = params.fixedRecords.join(', ');
  }

  const accordionData: EchantillonnageAccordionData = {
    type: 'sampling',
    methodLabel,
    methodKey: method,
    filename: params.filename || '',
    statistics,
    description,
    sourceTable: {
      headers: [...headers],
      rows: rows.map((r) => [...r]),
    },
    resultTable: {
      headers: [...headers],
      rows: sampleRows,
    },
  };

  return {
    success: true,
    originalTable: {
      tableId: tableData.tableId,
      headers: [...headers],
      rows: rows.map((r) => [...r]),
      sampleSize: popLen,
      method: 'original',
      statistics: null,
    },
    sampleTable: {
      tableId: `${tableData.tableId}_sample`,
      headers: [...headers],
      rows: sampleRows,
      sampleSize: sampleRows.length,
      method,
      statistics,
    },
    message: `✅ Échantillonnage ${methodLabel} : ${sampleRows.length} enregistrements sélectionnés sur ${popLen}`,
    statistics,
    accordionData,
    accordionPayload: `__ECHANTILLONNAGE_AUDIT__${JSON.stringify(accordionData)}`,
  };
}

function findColumnByHint(headers: string[], hint?: string | null, fallbackKeywords: string[] = []): string | null {
  if (headers.length === 0) return null;
  if (hint && hint.trim()) {
    const t = hint.trim().toLowerCase();
    const exact = headers.find((h) => h.toLowerCase() === t);
    if (exact) return exact;
    const partial = headers.find((h) => h.toLowerCase().includes(t));
    if (partial) return partial;
  }
  if (fallbackKeywords.length > 0) {
    const kwMatch = headers.find((h) => fallbackKeywords.some((kw) => h.toLowerCase().includes(kw)));
    if (kwMatch) return kwMatch;
  }
  return headers[0];
}

function parseFlexibleDate(raw: string): Date | null {
  const s = String(raw || '').trim();
  if (!s) return null;
  const frMatch = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})/);
  if (frMatch) {
    const day = Number.parseInt(frMatch[1], 10);
    const month = Number.parseInt(frMatch[2], 10) - 1;
    const yearRaw = frMatch[3].length === 2 ? `20${frMatch[3]}` : frMatch[3];
    const year = Number.parseInt(yearRaw, 10);
    const d = new Date(year, month, day);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const iso = new Date(s);
  return Number.isNaN(iso.getTime()) ? null : iso;
}

export function performAnalysisLocal(tableData: SamplingInputTable, params: PerformAnalysisParams): PerformAnalysisResponse {
  const { headers, rows } = tableData;
  const method = params.method;
  let resultHeaders: string[] = [];
  let resultRows: string[][] = [];
  let stats: Record<string, unknown> = {};

  if (method === 'duplicates') {
    const validCols = params.columns && params.columns.length > 0 ? params.columns.map((c) => headers.findIndex((h) => h.toLowerCase() === c.trim().toLowerCase())).filter((i) => i >= 0) : headers.map((_, i) => i);
    const targetCols = validCols.length > 0 ? validCols : headers.map((_, i) => i);
    const groups = new Map<string, number[]>();
    rows.forEach((row, idx) => {
      const key = targetCols.map((cIdx) => String(row[cIdx] ?? '').trim()).join('||');
      const list = groups.get(key);
      if (list) list.push(idx);
      else groups.set(key, [idx]);
    });

    let groupCounter = 0;
    const dupRows: string[][] = [];
    groups.forEach((indices) => {
      if (indices.length > 1) {
        groupCounter++;
        indices.forEach((idx) => {
          dupRows.push([...rows[idx], `Groupe ${groupCounter} (${indices.length}x)`]);
        });
      }
    });

    resultHeaders = [...headers, 'Groupe doublon'];
    resultRows = dupRows;
    stats = {
      total_records: rows.length,
      duplicate_records: dupRows.length,
      unique_duplicate_groups: groupCounter,
      columns_checked: targetCols.map((i) => headers[i]),
    };
  } else if (method === 'gaps') {
    const seqCol = findColumnByHint(headers, params.sequenceColumn, ['numero', 'numéro', 'facture', 'ref', 'seq', 'id', 'piece', 'pièce']);
    if (!seqCol) throw new Error('Colonne de séquence introuvable.');
    const colIdx = headers.indexOf(seqCol);
    const nums = rows.map((r) => Number.parseInt(String(r[colIdx] ?? '').replace(/[^\d-]/g, ''), 10)).filter((n) => Number.isFinite(n));
    if (nums.length === 0) {
      resultHeaders = [seqCol, 'Statut'];
      resultRows = [];
      stats = { error: 'Aucune valeur numérique trouvée' };
    } else {
      const minVal = Math.min(...nums);
      const maxVal = Math.max(...nums);
      const present = new Set(nums);
      const missing: number[] = [];
      for (let v = minVal; v <= maxVal && missing.length < 2000; v++) {
        if (!present.has(v)) missing.push(v);
      }
      resultHeaders = [seqCol, 'Statut'];
      resultRows = missing.map((m) => [String(m), '⚠️ MANQUANT']);
      stats = {
        sequence_start: minVal,
        sequence_end: maxVal,
        expected_count: maxVal - minVal + 1,
        actual_count: present.size,
        missing_count: missing.length,
      };
    }
  } else if (method === 'benford') {
    const amtCol = findColumnByHint(headers, params.amountColumn, MONETARY_KEYWORDS);
    if (!amtCol) throw new Error('Colonne de montants introuvable.');
    const colIdx = headers.indexOf(amtCol);
    const benfordExpected: Record<number, number> = { 1: 30.1, 2: 17.6, 3: 12.5, 4: 9.7, 5: 7.9, 6: 6.7, 7: 5.8, 8: 5.1, 9: 4.6 };

    const firstDigits: number[] = [];
    rows.forEach((r) => {
      const val = Math.abs(cleanNumericValue(r[colIdx]));
      if (val > 0) {
        const match = String(val)
          .replace(/^0+\.?0*/, '')
          .match(/[1-9]/);
        if (match) firstDigits.push(Number.parseInt(match[0], 10));
      }
    });

    const total = firstDigits.length;
    let chiSquare = 0;
    const suspiciousDigits: number[] = [];
    const benfordRows: string[][] = [];

    for (let d = 1; d <= 9; d++) {
      const observed = firstDigits.filter((x) => x === d).length;
      const obsPct = total > 0 ? (observed / total) * 100 : 0;
      const expPct = benfordExpected[d];
      const deviation = obsPct - expPct;
      const expectedCount = (total * expPct) / 100;
      if (expectedCount > 0) {
        chiSquare += Math.pow(observed - expectedCount, 2) / expectedCount;
      }
      const suspect = Math.abs(deviation) > 5;
      if (suspect) suspiciousDigits.push(d);
      benfordRows.push([String(d), String(observed), `${obsPct.toFixed(1)} %`, `${expPct.toFixed(1)} %`, `${deviation >= 0 ? '+' : ''}${deviation.toFixed(1)} %`, suspect ? '⚠️ SUSPECT' : '✓ OK']);
    }

    resultHeaders = ['Chiffre', 'Occurrences', 'Observé (%)', 'Attendu (%)', 'Écart (%)', 'Statut'];
    resultRows = benfordRows;
    stats = {
      total_values: total,
      chi_square: roundTo(chiSquare, 2),
      critical_value: 15.51,
      conformity: chiSquare < 15.51 ? 'CONFORME' : 'NON CONFORME - Manipulation possible',
      suspicious_digits: suspiciousDigits,
    };
  } else if (method === 'threshold') {
    const amtCol = findColumnByHint(headers, params.amountColumn, MONETARY_KEYWORDS);
    const threshold = params.threshold && params.threshold > 0 ? params.threshold : 10000;
    if (!amtCol) throw new Error('Colonne de montants introuvable.');
    const colIdx = headers.indexOf(amtCol);
    const low = threshold * 0.8;
    let suspiciousSum = 0;

    const hits: string[][] = [];
    rows.forEach((r) => {
      const num = cleanNumericValue(r[colIdx]);
      if (num >= low && num < threshold) {
        suspiciousSum += num;
        hits.push([...r, `${((num / threshold) * 100).toFixed(1)} %`]);
      }
    });

    resultHeaders = [...headers, '% du seuil'];
    resultRows = hits;
    stats = {
      threshold,
      range_checked: `${low.toFixed(2)} - ${threshold.toFixed(2)}`,
      suspicious_count: hits.length,
      total_suspicious_amount: roundTo(suspiciousSum, 2),
    };
  } else if (method === 'weekend') {
    const dateCol = findColumnByHint(headers, params.dateColumn, ['date', 'jour', 'day', 'ecriture']);
    if (!dateCol) throw new Error('Colonne de date introuvable.');
    const colIdx = headers.indexOf(dateCol);
    const dayNames = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

    let validDates = 0;
    let satCount = 0;
    let sunCount = 0;
    const hits: string[][] = [];

    rows.forEach((r) => {
      const d = parseFlexibleDate(String(r[colIdx] ?? ''));
      if (d) {
        validDates++;
        const dow = d.getDay();
        if (dow === 6 || dow === 0) {
          if (dow === 6) satCount++;
          else sunCount++;
          hits.push([...r, dayNames[dow]]);
        }
      }
    });

    resultHeaders = [...headers, 'Jour'];
    resultRows = hits;
    stats = {
      total_records: rows.length,
      valid_dates: validDates,
      weekend_transactions: hits.length,
      saturday_count: satCount,
      sunday_count: sunCount,
    };
  } else if (method === 'round_amounts') {
    const amtCol = findColumnByHint(headers, params.amountColumn, MONETARY_KEYWORDS);
    if (!amtCol) throw new Error('Colonne de montants introuvable.');
    const colIdx = headers.indexOf(amtCol);
    const hits: string[][] = [];

    rows.forEach((r) => {
      const val = Math.abs(cleanNumericValue(r[colIdx]));
      if (val > 0) {
        let label = '';
        if (val % 1000 === 0) label = 'Multiple de 1000';
        else if (val % 500 === 0) label = 'Multiple de 500';
        else if (val % 100 === 0) label = 'Multiple de 100';
        if (label) {
          hits.push([...r, label]);
        }
      }
    });

    resultHeaders = [...headers, 'Type arrondi'];
    resultRows = hits;
    stats = {
      total_records: rows.length,
      round_amounts_count: hits.length,
      round_percentage: rows.length > 0 ? roundTo((hits.length / rows.length) * 100, 1) : 0,
    };
  } else if (method === 'outliers') {
    const amtCol = findColumnByHint(headers, params.amountColumn, MONETARY_KEYWORDS);
    const zThresh = params.zScoreThreshold && params.zScoreThreshold > 0 ? params.zScoreThreshold : 3.0;
    if (!amtCol) throw new Error('Colonne de montants introuvable.');
    const colIdx = headers.indexOf(amtCol);
    const vals = rows.map((r) => cleanNumericValue(r[colIdx]));
    const mean = vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length);
    const std = vals.length > 1 ? Math.sqrt(vals.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / (vals.length - 1)) : 0;

    const hits: string[][] = [];
    let highCount = 0;
    let lowCount = 0;
    if (std > 0) {
      rows.forEach((r, idx) => {
        const val = vals[idx];
        const z = (val - mean) / std;
        if (Math.abs(z) > zThresh) {
          if (z > zThresh) highCount++;
          else lowCount++;
          hits.push([...r, z.toFixed(2), formatSamplingNumber(val - mean, 2)]);
        }
      });
    }

    resultHeaders = [...headers, 'Z-Score', 'Écart à moyenne'];
    resultRows = hits;
    stats = {
      mean: roundTo(mean, 2),
      std: roundTo(std, 2),
      z_threshold: zThresh,
      outliers_count: hits.length,
      outliers_high: highCount,
      outliers_low: lowCount,
    };
  } else if (method === 'period_changes') {
    const amtCol = findColumnByHint(headers, params.amountColumn, MONETARY_KEYWORDS);
    const dateCol = findColumnByHint(headers, params.dateColumn, ['date', 'jour', 'day', 'periode', 'période']);
    if (!amtCol || !dateCol) throw new Error('Colonnes montant et date requises.');
    const amtIdx = headers.indexOf(amtCol);
    const dateIdx = headers.indexOf(dateCol);

    const periodMap = new Map<string, { sum: number; count: number }>();
    rows.forEach((r) => {
      const d = parseFlexibleDate(String(r[dateIdx] ?? ''));
      if (!d) return;
      const periodKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const val = cleanNumericValue(r[amtIdx]);
      const bucket = periodMap.get(periodKey);
      if (bucket) {
        bucket.sum += val;
        bucket.count += 1;
      } else {
        periodMap.set(periodKey, { sum: val, count: 1 });
      }
    });

    const sortedPeriods = Array.from(periodMap.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    const periodRows: string[][] = [];
    let suspiciousPeriods = 0;
    const variations: number[] = [];

    sortedPeriods.forEach(([periodKey, info], idx) => {
      const avg = info.count > 0 ? info.sum / info.count : 0;
      let varStr = '—';
      let alertStr = '✓ OK';
      if (idx > 0) {
        const prevSum = sortedPeriods[idx - 1][1].sum;
        if (prevSum !== 0) {
          const pct = roundTo(((info.sum - prevSum) / Math.abs(prevSum)) * 100, 1);
          variations.push(pct);
          varStr = `${pct >= 0 ? '+' : ''}${pct.toFixed(1)} %`;
          if (Math.abs(pct) > 50) {
            alertStr = '⚠️ SUSPECT';
            suspiciousPeriods++;
          }
        }
      }
      periodRows.push([periodKey, formatSamplingNumber(info.sum, 2), String(info.count), formatSamplingNumber(avg, 2), varStr, alertStr]);
    });

    resultHeaders = ['Période', 'Total', 'Nb transactions', 'Moyenne', 'Variation %', 'Alerte'];
    resultRows = periodRows;
    stats = {
      periods_analyzed: periodRows.length,
      suspicious_periods: suspiciousPeriods,
      max_variation: variations.length > 0 ? Math.max(...variations) : 0,
      min_variation: variations.length > 0 ? Math.min(...variations) : 0,
    };
  }

  const methodLabel = METHOD_LABELS[method] || method;
  const accordionData: EchantillonnageAccordionData = {
    type: 'analysis',
    methodLabel,
    methodKey: method,
    filename: params.filename || '',
    statistics: {
      population_size: rows.length,
      sample_size: resultRows.length,
      sampling_rate: rows.length > 0 ? roundTo((resultRows.length / rows.length) * 100, 2) : 0,
      ...stats,
    },
    description: {
      Méthode: methodLabel,
      'Signification Audit': METHOD_AUDIT_SIGNIFICANCE[method] || '',
      'Fichier analysé': params.filename || 'Tableau analysé',
      'Lignes analysées': rows.length,
      'Résultats détectés': resultRows.length,
    },
    sourceTable: {
      headers: [...headers],
      rows: rows.map((r) => [...r]),
    },
    resultTable: {
      headers: resultHeaders,
      rows: resultRows,
    },
    analysisDetails: stats,
  };

  return {
    success: true,
    result: {
      tableId: `${tableData.tableId}_${method}`,
      headers: resultHeaders,
      rows: resultRows,
      count: resultRows.length,
      method,
      details: stats,
    },
    message: `✅ Analyse ${methodLabel} : ${resultRows.length} résultat(s) trouvé(s)`,
    statistics: stats,
    accordionData,
    accordionPayload: `__ECHANTILLONNAGE_AUDIT__${JSON.stringify(accordionData)}`,
  };
}

function sanitizeSheetName(name: string, fallback = 'Feuille', usedNames?: Set<string>): string {
  const cleaned = String(name || fallback)
    .replace(/[\\/?*[\]:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const base = (cleaned || fallback).slice(0, 31).trim() || fallback;

  if (!usedNames) return base;

  let candidate = base;
  let counter = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    const suffix = ` (${counter})`;
    candidate = `${base.slice(0, Math.max(1, 31 - suffix.length)).trim()}${suffix}`;
    counter++;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

function sanitizeExcelFilename(name: string, fallback = 'Echantillonnage'): string {
  const cleaned = String(name || fallback)
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  return `${cleaned || fallback}.xlsx`;
}

export interface EchantillonnageExportSection {
  id: string;
  name: string;
  category: string;
  rowCount: number;
  headers: string[];
  rows: Array<Array<string | number>>;
}

export interface ResolvedEchantillonnageContext {
  accordionData: EchantillonnageAccordionData | null;
  filename: string;
  methodLabel: string;
  activeSectionId: string | null;
  activeSectionName: string | null;
  containerEl: HTMLElement | null;
  sections: EchantillonnageExportSection[];
}

interface EchantillonnageRegistryEntry {
  data: EchantillonnageAccordionData;
  filename?: string;
  sectionTables?: Record<string, SamplingPersistedSectionTable>;
  updatedAt: number;
}

const echantillonnageRegistry = new WeakMap<HTMLElement, EchantillonnageRegistryEntry>();
let latestEchantillonnageEntry: EchantillonnageRegistryEntry | null = null;

export function registerEchantillonnageContext(containerEl: HTMLElement | null | undefined, data: EchantillonnageAccordionData, filename?: string, sectionTables?: Record<string, SamplingPersistedSectionTable>): void {
  const entry: EchantillonnageRegistryEntry = {
    data,
    filename,
    sectionTables,
    updatedAt: Date.now(),
  };
  latestEchantillonnageEntry = entry;
  if (!containerEl) return;
  echantillonnageRegistry.set(containerEl, entry);
  const messageEl = containerEl.closest('[data-eaudit-message-id], [data-message-id], .message-item') as HTMLElement | null;
  if (messageEl) {
    echantillonnageRegistry.set(messageEl, entry);
  }
}

function readSamplingEntryFromEl(el: HTMLElement | null | undefined): EchantillonnageRegistryEntry | null {
  if (!el) return null;
  const fromMap = echantillonnageRegistry.get(el);
  if (fromMap) return fromMap;
  const rawAttr = el.getAttribute('data-echantillonnage-data');
  if (rawAttr) {
    try {
      const parsed = JSON.parse(rawAttr) as EchantillonnageAccordionData;
      return { data: parsed, filename: parsed.filename, updatedAt: Date.now() };
    } catch {
      return null;
    }
  }
  return null;
}

function parseSamplingHtmlTable(table: HTMLTableElement): { headers: string[]; rows: Array<Array<string | number>> } | null {
  const headRows = Array.from(table.querySelectorAll('thead tr'));
  const headerSourceRow = headRows.length > 0 ? headRows[headRows.length - 1] : table.querySelector('tr');
  if (!headerSourceRow) return null;

  const headers = Array.from(headerSourceRow.querySelectorAll('th, td')).map((c) => (c.textContent || '').replace(/\s+/g, ' ').trim());
  if (headers.length === 0) return null;

  const bodyRowsEls = Array.from(table.querySelectorAll('tbody tr'));
  const rowEls = bodyRowsEls.length > 0 ? bodyRowsEls : Array.from(table.querySelectorAll('tr')).slice(1);

  const readCellText = (cell: Element): string => {
    const sel = cell.querySelector('select');
    if (sel) return sel.value || sel.getAttribute('data-selected-value') || '';
    const inp = cell.querySelector('input');
    if (inp) {
      if (inp.type === 'checkbox' || inp.type === 'radio') return inp.checked ? 'Oui' : 'Non';
      return inp.value || '';
    }
    return (cell.textContent || '').replace(/\s+/g, ' ').trim();
  };

  const rows: Array<Array<string | number>> = [];
  for (const tr of rowEls) {
    const vals = Array.from(tr.querySelectorAll('td, th')).map((c) => readCellText(c));
    if (vals.length > 0) rows.push(vals);
  }

  return { headers, rows };
}

function resolveSamplingSectionTableOverride(sectionId: string, containerEl?: HTMLElement | null, sectionTables?: Record<string, SamplingPersistedSectionTable>): { headers: string[]; rows: Array<Array<string | number>> } | null {
  if (containerEl) {
    const secEl = containerEl.querySelector(`[data-echantillonnage-section-id="${sectionId}"]`);
    if (secEl) {
      const liveTables = Array.from(secEl.querySelectorAll('table'));
      if (liveTables.some((t) => t.hasAttribute('data-echantillonnage-table-edited'))) {
        const parsed = parseSamplingHtmlTable(liveTables[0]);
        if (parsed) return parsed;
      }
    }
  }

  const savedHtml = sectionTables?.[sectionId]?.tableHtml;
  if (savedHtml && typeof document !== 'undefined') {
    const tmp = document.createElement('div');
    tmp.innerHTML = savedHtml;
    const tbl = tmp.querySelector('table');
    if (tbl) {
      return parseSamplingHtmlTable(tbl);
    }
  }

  return null;
}

const STAT_EXPORT_LABELS: Record<string, string> = {
  population_size: 'Population',
  sample_size: 'Échantillon',
  sampling_rate: 'Taux de sondage (%)',
  population_total: 'Total population',
  sample_total: 'Total échantillon',
  population_mean: 'Moyenne population',
  sample_mean: 'Moyenne échantillon',
  population_std: 'Écart-type population',
  sample_std: 'Écart-type échantillon',
  estimated_total: 'Total extrapolé',
  total_records: 'Enregistrements analysés',
  duplicate_records: 'Doublons détectés',
  unique_duplicate_groups: 'Groupes doublons',
  missing_count: 'Numéros manquants',
  chi_square: 'Chi-deux (χ²)',
  conformity: 'Conformité Benford',
  suspicious_count: 'Transactions suspectes',
  total_suspicious_amount: 'Montant suspect',
  weekend_transactions: 'Opérations week-end',
  round_amounts_count: 'Montants ronds',
  outliers_count: 'Valeurs aberrantes',
  periods_analyzed: 'Périodes analysées',
  suspicious_periods: 'Périodes suspectes',
};

export function extractEchantillonnageSections(data: EchantillonnageAccordionData | null, containerEl?: HTMLElement | null, sectionTables?: Record<string, SamplingPersistedSectionTable>): EchantillonnageExportSection[] {
  if (data) {
    const sections: EchantillonnageExportSection[] = [];

    // 1. Statistiques
    const statRows: Array<[string, string | number]> = [];
    Object.entries(data.statistics || {}).forEach(([key, val]) => {
      if (val !== undefined && val !== null && typeof val !== 'object') {
        const label = STAT_EXPORT_LABELS[key] || key.replace(/_/g, ' ');
        statRows.push([label, typeof val === 'number' || typeof val === 'string' ? val : String(val)]);
      }
    });
    if (statRows.length > 0) {
      sections.push({
        id: 'statistics',
        name: 'Statistiques',
        category: 'Indicateurs clés',
        rowCount: statRows.length,
        headers: ['Indicateur', 'Valeur'],
        rows: statRows,
      });
    }

    // 2. Description
    const descRows: Array<[string, string | number]> = Object.entries(data.description || {}).map(([k, v]) => [k, v]);
    if (descRows.length > 0) {
      sections.push({
        id: 'description',
        name: 'Description',
        category: 'Paramètres & Méthodologie',
        rowCount: descRows.length,
        headers: ['Rubrique', 'Description'],
        rows: descRows,
      });
    }

    // 3. Données source
    const sourceOverride = resolveSamplingSectionTableOverride('source', containerEl, sectionTables);
    const sourceHeaders = sourceOverride?.headers || data.sourceTable?.headers || [];
    const sourceRows = sourceOverride?.rows || data.sourceTable?.rows || [];
    if (sourceHeaders.length > 0 && sourceRows.length > 0) {
      sections.push({
        id: 'source',
        name: 'Données source',
        category: 'Population d’origine',
        rowCount: sourceRows.length,
        headers: sourceHeaders,
        rows: sourceRows,
      });
    }

    // 4. Méthode analyse de données : [Méthode]
    const resultOverride = resolveSamplingSectionTableOverride('result', containerEl, sectionTables);
    const resultHeaders = resultOverride?.headers || data.resultTable?.headers || [];
    const resultRows = resultOverride?.rows || data.resultTable?.rows || [];
    if (resultHeaders.length > 0) {
      sections.push({
        id: 'result',
        name: data.methodLabel || 'Résultat analyse',
        category: data.type === 'analysis' ? 'Résultat Analyse & Fraude' : 'Échantillon sélectionné',
        rowCount: resultRows.length,
        headers: resultHeaders,
        rows: resultRows,
      });
    }

    return sections;
  }

  // Repli DOM (ex. accordéon HTML hors React ou résultats transitoires)
  if (!containerEl) return [];
  const sections: EchantillonnageExportSection[] = [];
  const sectionEls = Array.from(containerEl.querySelectorAll('[data-echantillonnage-section-id]'));

  sectionEls.forEach((secEl, idx) => {
    const secId = secEl.getAttribute('data-echantillonnage-section-id') || `section_${idx + 1}`;
    if (secId === 'cover') return;
    const tbl = secEl.querySelector('table');
    if (!tbl) return;
    const parsed = parseSamplingHtmlTable(tbl);
    if (!parsed) return;

    const attrTitle = secEl.getAttribute('data-echantillonnage-section-title') || '';
    const headerSpan = secEl.querySelector('button span:first-child');
    const rawTitle = (attrTitle || headerSpan?.textContent || `Section ${idx + 1}`).replace(/^[^\p{L}\p{N}]+/u, '').trim();
    const cleanedTitle = rawTitle
      .replace(/\(\d+\s*lignes?\)\s*$/i, '')
      .replace(/^Méthode analyse de données\s*:\s*/i, '')
      .trim();

    sections.push({
      id: secId,
      name: cleanedTitle || `Section ${idx + 1}`,
      category: 'Échantillonnage Audit',
      rowCount: parsed.rows.length,
      headers: parsed.headers,
      rows: parsed.rows,
    });
  });

  return sections;
}

export function resolveEchantillonnageContext(targetTable?: HTMLTableElement | null): ResolvedEchantillonnageContext {
  const sectionEl = (targetTable?.closest('[data-echantillonnage-section-id]') as HTMLElement | null) || null;
  const activeSectionId = sectionEl ? sectionEl.getAttribute('data-echantillonnage-section-id') : null;
  const activeHeaderSpan = sectionEl?.querySelector('button span:first-child');
  const activeSectionName = sectionEl
    ? (sectionEl.getAttribute('data-echantillonnage-section-title') || activeHeaderSpan?.textContent || '')
        .replace(/^[^\p{L}\p{N}]+/u, '')
        .replace(/\(\d+\s*lignes?\)\s*$/i, '')
        .trim() || null
    : null;

  const widgetOrMountEl = (targetTable?.closest('.echantillonnage-accordion-widget, .echantillonnage-accordion-mount, .local-excel-widget') as HTMLElement | null) || null;
  const messageEl = (targetTable?.closest('[data-eaudit-message-id], [data-message-id], .message-item') as HTMLElement | null) || null;

  let entry = readSamplingEntryFromEl(widgetOrMountEl) || readSamplingEntryFromEl(messageEl);
  let containerEl: HTMLElement | null = widgetOrMountEl || messageEl;

  if (!entry && messageEl) {
    const innerHolder = messageEl.querySelector('.echantillonnage-accordion-widget, .echantillonnage-accordion-mount, .local-excel-widget') as HTMLElement | null;
    if (innerHolder) {
      entry = readSamplingEntryFromEl(innerHolder);
      containerEl = innerHolder;
    }
  }

  if (!entry && latestEchantillonnageEntry) {
    entry = latestEchantillonnageEntry;
  }

  if (!containerEl && typeof document !== 'undefined') {
    containerEl = (document.querySelector('.echantillonnage-accordion-widget, .echantillonnage-accordion-mount, .local-excel-widget') as HTMLElement | null) || null;
  }

  const accordionData = entry?.data || null;
  const filename = entry?.filename || accordionData?.filename || 'echantillonnage';
  const methodLabel = accordionData?.methodLabel || 'Échantillonnage Audit';
  const sections = extractEchantillonnageSections(accordionData, containerEl, entry?.sectionTables);

  return {
    accordionData,
    filename,
    methodLabel,
    activeSectionId,
    activeSectionName,
    containerEl,
    sections,
  };
}

function toExcelArgb(hex: string, fallback = 'FF800020'): string {
  const clean = (hex || '').replace('#', '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return `FF${clean.toUpperCase()}`;
  if (/^[0-9a-fA-F]{8}$/.test(clean)) return clean.toUpperCase();
  return fallback;
}

function downloadExcelBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function addEchantillonnageSectionWorksheet(workbook: ExcelJS.Workbook, section: EchantillonnageExportSection, usedTabNames: Set<string>, contextMeta?: { methodLabel?: string; filename?: string }): ExcelJS.Worksheet {
  const theme = getWorkflowTheme(loadSavedWorkflowTheme());
  const headBgArgb = toExcelArgb(theme.tableHeadBg, 'FF800020');
  const headTextArgb = toExcelArgb(theme.tableHeadText, 'FFFFFFFF');
  const dividerArgb = toExcelArgb(theme.tableHeadDivider, 'FF5C0A0A');

  const tabName = sanitizeSheetName(section.name, 'Section', usedTabNames);
  const colCount = Math.max(section.headers.length, 2);
  const ws = workbook.addWorksheet(tabName, {
    views: [{ state: 'frozen', ySplit: 4 }],
  });

  // Ligne 1 : Titre de la section
  const titleRow = ws.getRow(1);
  titleRow.height = 26;
  const titleCell = titleRow.getCell(1);
  titleCell.value = `${section.name.toUpperCase()} — ${contextMeta?.methodLabel || section.category}`;
  titleCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: headTextArgb } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headBgArgb } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  if (colCount > 1) ws.mergeCells(1, 1, 1, colCount);

  // Ligne 2 : Métadonnées
  const subRow = ws.getRow(2);
  subRow.height = 19;
  const subCell = subRow.getCell(1);
  const fileLabel = contextMeta?.filename ? `Source : ${contextMeta.filename}  |  ` : '';
  subCell.value = `${fileLabel}Catégorie : ${section.category}  |  ${section.rowCount} ligne(s)  |  Généré le ${new Date().toLocaleDateString('fr-FR')}`;
  subCell.font = { name: 'Calibri', size: 9.5, italic: true, color: { argb: 'FF475569' } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
  subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  if (colCount > 1) ws.mergeCells(2, 1, 2, colCount);

  // Ligne 3 : Séparateur
  ws.getRow(3).height = 8;

  // Ligne 4 : En-têtes
  const colWidths: number[] = [];
  const headerRow = ws.getRow(4);
  headerRow.height = 24;
  section.headers.forEach((h, cIdx) => {
    const cell = headerRow.getCell(cIdx + 1);
    cell.value = h;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: headTextArgb } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headBgArgb } };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: dividerArgb } },
      bottom: { style: 'thin', color: { argb: dividerArgb } },
      left: { style: 'thin', color: { argb: dividerArgb } },
      right: { style: 'thin', color: { argb: dividerArgb } },
    };
    colWidths[cIdx] = Math.max(colWidths[cIdx] || 12, Math.min(h.length + 5, 42));
  });

  // Données à partir de la ligne 5
  let rowIdx = 5;
  section.rows.forEach((rowVals, rOffset) => {
    const excelRow = ws.getRow(rowIdx);
    excelRow.height = 20;
    const zebraFill = rOffset % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';

    rowVals.forEach((val, cIdx) => {
      const cell = excelRow.getCell(cIdx + 1);
      const strVal = String(val ?? '');
      const isAlert = strVal.includes('⚠️') || strVal.includes('SUSPECT') || strVal.includes('ABERRANT') || strVal.includes('NON CONFORME');
      const isNumeric = typeof val === 'number' && Number.isFinite(val);

      cell.value = val;
      cell.font = {
        name: 'Calibri',
        size: 10,
        bold: isAlert || (cIdx === 0 && (section.id === 'statistics' || section.id === 'description')),
        color: { argb: isAlert ? 'FFB91C1C' : 'FF0F172A' },
      };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: isAlert ? 'FFFEE2E2' : zebraFill },
      };

      if (isNumeric) {
        cell.numFmt = Number.isInteger(val) ? '#,##0' : '#,##0.00';
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
      } else {
        cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: section.id === 'description' || strVal.length > 35 };
      }

      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };

      colWidths[cIdx] = Math.max(colWidths[cIdx] || 12, Math.min(strVal.length + 4, section.id === 'description' ? 68 : 44));
    });
    rowIdx++;
  });

  colWidths.forEach((w, idx) => {
    ws.getColumn(idx + 1).width = Math.max(12, Math.min(w, 72));
  });

  return ws;
}

const EXCEL_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export async function exportEchantillonnageIntegraleExcel(sections: EchantillonnageExportSection[], sourceFilename = 'echantillonnage', methodLabel = 'Échantillonnage'): Promise<{ filename: string; sheetCount: number }> {
  if (!sections || sections.length === 0) {
    throw new Error("Aucune section d'échantillonnage disponible à exporter.");
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'E-audit Pro';
  workbook.created = new Date();

  const usedTabNames = new Set<string>();
  sections.forEach((section) => {
    addEchantillonnageSectionWorksheet(workbook, section, usedTabNames, {
      methodLabel,
      filename: sourceFilename,
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const baseMethod = String(methodLabel || 'echantillonnage')
    .replace(/\.(xlsx|xls|csv)$/i, '')
    .replace(/[^a-zA-Z0-9À-ÿ_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const filename = `Echantillonnage_integrale_${baseMethod || 'audit'}_${new Date().toISOString().slice(0, 10)}.xlsx`;
  downloadExcelBlob(new Blob([buffer], { type: EXCEL_MIME }), filename);

  return { filename, sheetCount: usedTabNames.size };
}

export async function exportEchantillonnageTableExcel(section: EchantillonnageExportSection, contextMeta?: { methodLabel?: string; filename?: string }): Promise<{ filename: string; sheetName: string }> {
  if (!section) {
    throw new Error('Aucune section sélectionnée pour export.');
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'E-audit Pro';
  workbook.created = new Date();

  const usedTabNames = new Set<string>();
  const ws = addEchantillonnageSectionWorksheet(workbook, section, usedTabNames, contextMeta);
  const buffer = await workbook.xlsx.writeBuffer();
  const filename = sanitizeExcelFilename(section.name, 'Echantillonnage_table');
  downloadExcelBlob(new Blob([buffer], { type: EXCEL_MIME }), filename);

  return { filename, sheetName: ws.name };
}

export function exportEchantillonnageToExcel(data: EchantillonnageAccordionData, sourceFilename?: string): string {
  const wb = XLSX.utils.book_new();

  // 1. Statistiques
  const statsRows: Array<[string, string | number]> = [['Indicateur', 'Valeur']];
  Object.entries(data.statistics || {}).forEach(([key, val]) => {
    if (val !== undefined && val !== null && typeof val !== 'object') {
      statsRows.push([STAT_EXPORT_LABELS[key] || key.replace(/_/g, ' '), typeof val === 'number' || typeof val === 'string' ? val : String(val)]);
    }
  });
  const wsStats = XLSX.utils.aoa_to_sheet(statsRows);
  XLSX.utils.book_append_sheet(wb, wsStats, 'Statistiques');

  // 2. Description
  const descRows: Array<[string, string | number]> = [['Rubrique', 'Description']];
  Object.entries(data.description || {}).forEach(([k, v]) => {
    descRows.push([k, v]);
  });
  const wsDesc = XLSX.utils.aoa_to_sheet(descRows);
  XLSX.utils.book_append_sheet(wb, wsDesc, 'Description');

  // 3. Résultat (Méthode)
  if (data.resultTable) {
    const wsResult = XLSX.utils.aoa_to_sheet([data.resultTable.headers, ...data.resultTable.rows]);
    XLSX.utils.book_append_sheet(wb, wsResult, sanitizeSheetName(data.methodLabel, 'Résultat'));
  }

  // 4. Données source
  if (data.sourceTable && data.sourceTable.rows.length > 0) {
    const wsSource = XLSX.utils.aoa_to_sheet([data.sourceTable.headers, ...data.sourceTable.rows]);
    XLSX.utils.book_append_sheet(wb, wsSource, 'Données source');
  }

  const baseName = (sourceFilename || data.filename || data.methodKey || 'echantillonnage').replace(/\.(xlsx|xls|csv)$/i, '').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const outName = `echantillonnage_${baseName}_${new Date().toISOString().slice(0, 10)}.xlsx`;
  XLSX.writeFile(wb, outName);
  return outName;
}
