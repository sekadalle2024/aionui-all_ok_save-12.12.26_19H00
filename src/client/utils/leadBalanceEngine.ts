import ExcelJS from 'exceljs';
import * as XLSX from 'xlsx-republish';
import { downloadBlob, sanitizeFilenameSegment } from './exportHelpers';
import { getWorkflowTheme, loadSavedWorkflowTheme } from './workflowTheme';

export interface LeadBalanceCommonAccount {
  Compte: string;
  Intitule_N: string;
  Intitule_N_1: string;
  Solde_Debit_N: number;
  Solde_Credit_N: number;
  Solde_N: number;
  Solde_Debit_N_1: number;
  Solde_Credit_N_1: number;
  Solde_N_1: number;
  Ecart: number;
  Variation: number | null;
}

export interface LeadBalancePeriodAccount {
  Compte: string;
  Intitule: string;
  Solde_Debit: number;
  Solde_Credit: number;
  Solde_Net: number;
}

export interface LeadBalanceTotals {
  common: {
    solde_n: number;
    solde_n_1: number;
    ecart: number;
    count: number;
  };
  only_n: {
    solde: number;
    count: number;
  };
  only_n_1: {
    solde: number;
    count: number;
  };
  sheet_names: {
    n: string;
    n_1: string;
  };
}

export interface LeadBalanceResults {
  common_accounts: LeadBalanceCommonAccount[];
  only_n: LeadBalancePeriodAccount[];
  only_n_1: LeadBalancePeriodAccount[];
  totals: LeadBalanceTotals;
}

export interface LeadBalanceComputationResult {
  success: boolean;
  message: string;
  results: LeadBalanceResults;
  html: string;
}

export interface SyscohadaSectionConfig {
  id: string;
  title: string;
  icon: string;
  type: 'bilan' | 'resultat';
  nature: 'actif' | 'passif' | 'charge' | 'produit';
  prefixes: string[];
}

export const SYSCOHADA_SECTIONS: SyscohadaSectionConfig[] = [
  // BILAN - ACTIF
  {
    id: 'actif_immobilise',
    title: 'Actif Immobilisé',
    icon: '🏢',
    type: 'bilan',
    nature: 'actif',
    prefixes: ['20', '21', '22', '23', '24', '25', '26', '27'],
  },
  {
    id: 'actif_circulant',
    title: 'Actif Circulant',
    icon: '🔄',
    type: 'bilan',
    nature: 'actif',
    prefixes: ['31', '32', '33', '34', '35', '36', '37', '38', '41', '42', '43', '44', '45', '46', '47', '48'],
  },
  {
    id: 'tresorerie_actif',
    title: 'Trésorerie Actif',
    icon: '💵',
    type: 'bilan',
    nature: 'actif',
    prefixes: ['50', '51', '52', '53', '54', '57', '58'],
  },
  // BILAN - PASSIF
  {
    id: 'capitaux_propres',
    title: 'Capitaux Propres',
    icon: '🏛️',
    type: 'bilan',
    nature: 'passif',
    prefixes: ['10', '11', '12', '13', '14', '15'],
  },
  {
    id: 'dettes_financieres',
    title: 'Dettes Financières',
    icon: '🏦',
    type: 'bilan',
    nature: 'passif',
    prefixes: ['16', '17', '18', '19'],
  },
  {
    id: 'dettes_fournisseurs',
    title: 'Dettes Fournisseurs',
    icon: '📋',
    type: 'bilan',
    nature: 'passif',
    prefixes: ['40'],
  },
  {
    id: 'dettes_fiscales_sociales',
    title: 'Dettes Fiscales et Sociales',
    icon: '🏛️',
    type: 'bilan',
    nature: 'passif',
    prefixes: ['42', '43', '44', '45'],
  },
  {
    id: 'autres_dettes',
    title: 'Autres Dettes',
    icon: '📝',
    type: 'bilan',
    nature: 'passif',
    prefixes: ['46', '47', '48'],
  },
  {
    id: 'tresorerie_passif',
    title: 'Trésorerie Passif',
    icon: '💳',
    type: 'bilan',
    nature: 'passif',
    prefixes: ['56'],
  },
  // RÉSULTAT - CHARGES
  {
    id: 'achats_marchandises',
    title: 'Achats et Variations de Stocks',
    icon: '🛒',
    type: 'resultat',
    nature: 'charge',
    prefixes: ['60'],
  },
  {
    id: 'transports',
    title: 'Transports',
    icon: '🚚',
    type: 'resultat',
    nature: 'charge',
    prefixes: ['61'],
  },
  {
    id: 'services_exterieurs_a',
    title: 'Services Extérieurs A',
    icon: '🔧',
    type: 'resultat',
    nature: 'charge',
    prefixes: ['62'],
  },
  {
    id: 'services_exterieurs_b',
    title: 'Services Extérieurs B',
    icon: '📞',
    type: 'resultat',
    nature: 'charge',
    prefixes: ['63'],
  },
  {
    id: 'impots_taxes',
    title: 'Impôts et Taxes',
    icon: '🏛️',
    type: 'resultat',
    nature: 'charge',
    prefixes: ['64'],
  },
  {
    id: 'autres_charges',
    title: 'Autres Charges',
    icon: '📊',
    type: 'resultat',
    nature: 'charge',
    prefixes: ['65'],
  },
  {
    id: 'charges_personnel',
    title: 'Charges de Personnel',
    icon: '👥',
    type: 'resultat',
    nature: 'charge',
    prefixes: ['66'],
  },
  {
    id: 'charges_financieres',
    title: 'Charges Financières',
    icon: '💹',
    type: 'resultat',
    nature: 'charge',
    prefixes: ['67'],
  },
  {
    id: 'dotations_amortissements',
    title: 'Dotations aux Amortissements',
    icon: '📉',
    type: 'resultat',
    nature: 'charge',
    prefixes: ['68'],
  },
  {
    id: 'dotations_provisions',
    title: 'Dotations aux Provisions',
    icon: '🔒',
    type: 'resultat',
    nature: 'charge',
    prefixes: ['69'],
  },
  // RÉSULTAT - PRODUITS
  {
    id: 'ventes',
    title: 'Ventes',
    icon: '💰',
    type: 'resultat',
    nature: 'produit',
    prefixes: ['70'],
  },
  {
    id: 'subventions_exploitation',
    title: "Subventions d'Exploitation",
    icon: '🎁',
    type: 'resultat',
    nature: 'produit',
    prefixes: ['71'],
  },
  {
    id: 'production_immobilisee',
    title: 'Production Immobilisée',
    icon: '🏭',
    type: 'resultat',
    nature: 'produit',
    prefixes: ['72'],
  },
  {
    id: 'variations_stocks_produits',
    title: 'Variations de Stocks de Produits',
    icon: '📦',
    type: 'resultat',
    nature: 'produit',
    prefixes: ['73'],
  },
  {
    id: 'produits_accessoires',
    title: 'Produits Accessoires',
    icon: '➕',
    type: 'resultat',
    nature: 'produit',
    prefixes: ['74'],
  },
  {
    id: 'autres_produits',
    title: 'Autres Produits',
    icon: '📈',
    type: 'resultat',
    nature: 'produit',
    prefixes: ['75'],
  },
  {
    id: 'produits_financiers',
    title: 'Produits Financiers',
    icon: '💵',
    type: 'resultat',
    nature: 'produit',
    prefixes: ['76', '77'],
  },
  {
    id: 'transferts_charges',
    title: 'Transferts de Charges',
    icon: '🔄',
    type: 'resultat',
    nature: 'produit',
    prefixes: ['78'],
  },
  {
    id: 'reprises_provisions',
    title: 'Reprises de Provisions',
    icon: '🔓',
    type: 'resultat',
    nature: 'produit',
    prefixes: ['79'],
  },
  // HAO
  {
    id: 'charges_hao',
    title: 'Charges HAO',
    icon: '⚡',
    type: 'resultat',
    nature: 'charge',
    prefixes: ['81', '83', '85', '87', '89'],
  },
  {
    id: 'produits_hao',
    title: 'Produits HAO',
    icon: '✨',
    type: 'resultat',
    nature: 'produit',
    prefixes: ['82', '84', '86', '88'],
  },
];

function escapeHtml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function cleanBalanceNumber(value: unknown): number {
  if (value === null || value === undefined || value === '') return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;

  let str = String(value)
    .replace(/[\s\u00A0\u202F]+/g, '')
    .trim();
  if (!str || str.toLowerCase() === 'nan' || str === '-') return 0;

  const hasComma = str.includes(',');
  const hasDot = str.includes('.');
  if (hasComma && hasDot) {
    if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
      str = str.replace(/\./g, '').replace(',', '.');
    } else {
      str = str.replace(/,/g, '');
    }
  } else if (hasComma) {
    const commaCount = (str.match(/,/g) || []).length;
    str = commaCount > 1 ? str.replace(/,/g, '') : str.replace(',', '.');
  }

  const parsed = Number.parseFloat(str);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function formatBalanceNumber(x: number): string {
  const safe = Number.isFinite(x) ? x : 0;
  const fixed = safe.toFixed(2);
  const [intPart, decPart] = fixed.split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${formattedInt},${decPart}`;
}

export function calculateVariation(soldeN: number, soldeN1: number): number | null {
  if (soldeN1 === 0) {
    return soldeN !== 0 ? null : 0;
  }
  return ((soldeN - soldeN1) / Math.abs(soldeN1)) * 100;
}

function normalizeHeaderText(raw: unknown): string {
  return String(raw ?? '')
    .replace(/[\s\u00A0\u202F]+/g, ' ')
    .trim()
    .toLowerCase();
}

interface DetectedBalanceColumnIndexes {
  numero: number;
  intitule: number;
  soldeDebit: number;
  soldeCredit: number;
  soldeNetFallback: number;
}

function detectBalanceColumnIndexes(headerRow: unknown[]): DetectedBalanceColumnIndexes {
  let numero = -1;
  let intitule = -1;
  let soldeDebit = -1;
  let soldeCredit = -1;
  let soldeNetFallback = -1;
  let fallbackDebit = -1;
  let fallbackCredit = -1;

  headerRow.forEach((rawCell, idx) => {
    const col = normalizeHeaderText(rawCell);
    if (!col) return;

    if (numero === -1 && (col.includes('numéro') || col.includes('numero') || col === 'n°' || col.includes('compte'))) {
      numero = idx;
    }

    if (intitule === -1 && (col.includes('intitulé') || col.includes('intitule') || col.includes('libellé') || col.includes('libelle'))) {
      intitule = idx;
    }

    if (col.includes('solde') && (col.includes('débit') || col.includes('debit'))) {
      soldeDebit = idx;
    } else if (col.includes('solde') && (col.includes('crédit') || col.includes('credit'))) {
      soldeCredit = idx;
    } else if (col.includes('solde')) {
      if (soldeNetFallback === -1) soldeNetFallback = idx;
    }

    if (col === 'débit' || col === 'debit') {
      fallbackDebit = idx;
    }
    if (col === 'crédit' || col === 'credit') {
      fallbackCredit = idx;
    }
  });

  if (soldeDebit === -1 && fallbackDebit !== -1) {
    soldeDebit = fallbackDebit;
  }
  if (soldeCredit === -1 && fallbackCredit !== -1) {
    soldeCredit = fallbackCredit;
  }

  return { numero, intitule, soldeDebit, soldeCredit, soldeNetFallback };
}

function findHeaderRowIndex(rawRows: unknown[][]): { headerIndex: number; colMap: DetectedBalanceColumnIndexes } {
  const maxScan = Math.min(rawRows.length, 15);
  for (let i = 0; i < maxScan; i++) {
    const row = rawRows[i];
    if (!Array.isArray(row)) continue;
    const candidate = detectBalanceColumnIndexes(row);
    if (candidate.numero !== -1 && (candidate.soldeDebit !== -1 || candidate.soldeCredit !== -1 || candidate.soldeNetFallback !== -1 || candidate.intitule !== -1)) {
      return { headerIndex: i, colMap: candidate };
    }
  }
  const fallbackMap = rawRows.length > 0 && Array.isArray(rawRows[0]) ? detectBalanceColumnIndexes(rawRows[0]) : { numero: -1, intitule: -1, soldeDebit: -1, soldeCredit: -1, soldeNetFallback: -1 };
  return { headerIndex: 0, colMap: fallbackMap };
}

function processBalanceSheetRows(rawRows: unknown[][], periodName: string): Map<string, LeadBalancePeriodAccount> {
  if (!rawRows || rawRows.length === 0) {
    throw new Error(`L'onglet "${periodName}" est vide.`);
  }

  const { headerIndex, colMap } = findHeaderRowIndex(rawRows);
  if (colMap.numero === -1) {
    throw new Error(`Colonne 'Numéro' ou 'Compte' non trouvée dans l'onglet "${periodName}".`);
  }

  const accountsMap = new Map<string, LeadBalancePeriodAccount>();

  for (let i = headerIndex + 1; i < rawRows.length; i++) {
    const row = rawRows[i];
    if (!Array.isArray(row)) continue;

    const rawNumero = row[colMap.numero];
    const numero = String(rawNumero ?? '').trim();
    if (!numero || numero.toLowerCase() === 'nan' || numero.toLowerCase() === 'null' || numero.toLowerCase() === 'undefined') {
      continue;
    }
    if (/^(totaux?|total|sous[-\s]?totaux?|sous[-\s]?total|attention\b|regroupement\b|[eé]dition\b|imprim[eé]\b|page\s+\d)/i.test(numero)) {
      continue;
    }

    const intitule = colMap.intitule !== -1 ? String(row[colMap.intitule] ?? '').trim() : '';
    if (!intitule && numero.length > 24 && /\s/.test(numero)) {
      continue;
    }

    if (accountsMap.has(numero)) {
      continue;
    }

    let soldeDebit = 0;
    let soldeCredit = 0;
    let soldeNet = 0;

    if (colMap.soldeDebit !== -1 || colMap.soldeCredit !== -1) {
      soldeDebit = colMap.soldeDebit !== -1 ? cleanBalanceNumber(row[colMap.soldeDebit]) : 0;
      soldeCredit = colMap.soldeCredit !== -1 ? cleanBalanceNumber(row[colMap.soldeCredit]) : 0;
      soldeNet = soldeDebit - soldeCredit;
    } else if (colMap.soldeNetFallback !== -1) {
      soldeNet = cleanBalanceNumber(row[colMap.soldeNetFallback]);
      if (soldeNet >= 0) soldeDebit = soldeNet;
      else soldeCredit = Math.abs(soldeNet);
    }

    accountsMap.set(numero, {
      Compte: numero,
      Intitule: intitule,
      Solde_Debit: soldeDebit,
      Solde_Credit: soldeCredit,
      Solde_Net: soldeNet,
    });
  }

  return accountsMap;
}

export function filterAccountsBySyscohadaSection(accounts: LeadBalanceCommonAccount[], section: SyscohadaSectionConfig): LeadBalanceCommonAccount[] {
  return accounts.filter((acc) => {
    const compteStr = String(acc.Compte ?? '');
    return section.prefixes.some((prefix) => compteStr.startsWith(prefix));
  });
}

function generateSectionHtml(section: SyscohadaSectionConfig, accounts: LeadBalanceCommonAccount[], sheetN: string, sheetN1: string): string {
  if (accounts.length === 0) return '';

  const totalN = accounts.reduce((sum, acc) => sum + acc.Solde_N, 0);
  const totalN1 = accounts.reduce((sum, acc) => sum + acc.Solde_N_1, 0);
  const totalEcart = accounts.reduce((sum, acc) => sum + acc.Ecart, 0);
  const ecartClass = totalEcart >= 0 ? 'positive' : 'negative';

  const rowsHtml = accounts
    .map((acc) => {
      const rowClass = acc.Ecart >= 0 ? 'positive' : 'negative';
      const varStr = acc.Variation !== null && Number.isFinite(acc.Variation) ? `${acc.Variation.toFixed(2)}%` : 'N/A';
      return `
                        <tr>
                            <td>${escapeHtml(acc.Compte)}</td>
                            <td>${escapeHtml(acc.Intitule_N)}</td>
                            <td class="number">${formatBalanceNumber(acc.Solde_N)}</td>
                            <td class="number">${formatBalanceNumber(acc.Solde_N_1)}</td>
                            <td class="number ${rowClass}">${formatBalanceNumber(acc.Ecart)}</td>
                            <td class="number ${rowClass}">${escapeHtml(varStr)}</td>
                        </tr>`;
    })
    .join('');

  return `
    <div class="lead-syscohada-section" data-section="${escapeHtml(section.id)}" data-lead-section-id="${escapeHtml(section.id)}" data-lead-section-title="${escapeHtml(section.title)}">
        <div class="section-header" onclick="this.classList.toggle('active'); this.nextElementSibling.classList.toggle('active');">
            <span>${section.icon} ${escapeHtml(section.title)} (${accounts.length} comptes)</span>
            <span class="arrow">›</span>
        </div>
        <div class="section-content">
            <div class="section-summary">
                <span><strong>Total ${escapeHtml(sheetN)}:</strong> ${formatBalanceNumber(totalN)}</span>
                <span><strong>Total ${escapeHtml(sheetN1)}:</strong> ${formatBalanceNumber(totalN1)}</span>
                <span class="${ecartClass}"><strong>Écart:</strong> ${formatBalanceNumber(totalEcart)}</span>
            </div>
            <div class="section-table-wrapper">
                <table class="lead-table">
                    <thead>
                        <tr>
                            <th>Compte</th>
                            <th>Intitulé</th>
                            <th>Solde ${escapeHtml(sheetN)}</th>
                            <th>Solde ${escapeHtml(sheetN1)}</th>
                            <th>Écart</th>
                            <th>Var %</th>
                        </tr>
                    </thead>
                    <tbody>${rowsHtml}
                    </tbody>
                    <tfoot>
                        <tr class="total-row">
                            <td colspan="2"><strong>TOTAL ${escapeHtml(section.title)}</strong></td>
                            <td class="number"><strong>${formatBalanceNumber(totalN)}</strong></td>
                            <td class="number"><strong>${formatBalanceNumber(totalN1)}</strong></td>
                            <td class="number ${ecartClass}"><strong>${formatBalanceNumber(totalEcart)}</strong></td>
                            <td></td>
                        </tr>
                    </tfoot>
                </table>
            </div>
        </div>
    </div>`;
}

export function generateLeadBalanceAccordionHtml(results: LeadBalanceResults): string {
  const { totals, common_accounts, only_n, only_n_1 } = results;
  const sheetN = totals.sheet_names.n || 'N';
  const sheetN1 = totals.sheet_names.n_1 || 'N-1';

  const accordionStyle = `
    <style>
    .lead-syscohada-container {
        font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif;
        max-width: 100%;
        margin: 16px 0;
    }
    .lead-header {
        background: linear-gradient(135deg, #800020, #600018);
        color: white;
        padding: 20px;
        border-radius: 12px 12px 0 0;
        text-align: center;
    }
    .lead-header h2 { margin: 0 0 8px 0; font-size: 20px; color: white; }
    .lead-header p { margin: 0; opacity: 0.9; font-size: 14px; color: white; }

    .lead-category {
        margin-bottom: 16px;
        border: 1px solid #dee2e6;
        border-radius: 8px;
        overflow: hidden;
        background: white;
    }
    .category-header {
        padding: 14px 18px;
        font-weight: 700;
        font-size: 16px;
        color: white;
    }
    .category-header.bilan { background: linear-gradient(135deg, #2c3e50, #34495e); }
    .category-header.resultat { background: linear-gradient(135deg, #27ae60, #2ecc71); }

    .subcategory { margin: 8px; }
    .subcategory-header {
        padding: 10px 16px;
        font-weight: 600;
        font-size: 15px;
        border-radius: 6px;
        margin-bottom: 8px;
    }
    .subcategory-header.actif { background: #e3f2fd; color: #1565c0; }
    .subcategory-header.passif { background: #fce4ec; color: #c2185b; }
    .subcategory-header.charges { background: #ffebee; color: #c62828; }
    .subcategory-header.produits { background: #e8f5e9; color: #2e7d32; }

    .lead-syscohada-section {
        margin: 8px 0;
        border: 1px solid #e0e0e0;
        border-radius: 6px;
        overflow: hidden;
    }
    .section-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 12px 16px;
        background: #f8f9fa;
        color: #1e293b;
        cursor: pointer;
        font-weight: 500;
        font-size: 14px;
        transition: background 0.2s;
    }
    .section-header:hover { background: #e9ecef; }
    .section-header.active { background: #dee2e6; }
    .section-header .arrow {
        transition: transform 0.3s;
        font-size: 14px;
    }
    .section-header.active .arrow { transform: rotate(90deg); }

    .section-content {
        max-height: 0;
        overflow: hidden;
        transition: max-height 0.3s ease-out;
        background: white;
    }
    .section-content.active { max-height: 5000px; }

    .section-summary {
        display: flex;
        gap: 24px;
        padding: 12px 16px;
        background: #f8f9fa;
        color: #1e293b;
        border-bottom: 1px solid #e0e0e0;
        font-size: 13px;
        flex-wrap: wrap;
    }
    .section-table-wrapper { overflow-x: auto; }

    .lead-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 13px;
        color: #1e293b;
    }
    .lead-table th {
        background: #343a40;
        color: white;
        padding: 8px 10px;
        text-align: left;
        font-weight: 600;
        white-space: nowrap;
    }
    .lead-table th:nth-child(n+3) { text-align: right; }
    .lead-table td {
        padding: 6px 10px;
        border-bottom: 1px solid #e9ecef;
        background: white;
        color: #1e293b;
    }
    .lead-table td.number { text-align: right; font-family: 'Consolas', monospace; }
    .lead-table tr:hover td { background: #f8f9fa; }
    .lead-table .total-row td {
        background: #e9ecef;
        font-weight: 600;
        border-top: 2px solid #343a40;
    }

    .positive { color: #28a745; font-weight: bold; }
    .negative { color: #dc3545; font-weight: bold; }

    .lead-balance-accordion {
        margin: 16px 0;
        border-radius: 8px;
        overflow: hidden;
        box-shadow: 0 2px 8px rgba(0,0,0,0.1);
        background: white;
    }
    .accordion-header {
        background: linear-gradient(135deg, #800020, #600018);
        color: white;
        padding: 14px 18px;
        cursor: pointer;
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-weight: 600;
        transition: background 0.3s;
    }
    .accordion-header:hover { background: linear-gradient(135deg, #900030, #700028); }
    .accordion-header .arrow { transition: transform 0.3s; }
    .accordion-header.active .arrow { transform: rotate(90deg); }
    .accordion-content {
        max-height: 0;
        overflow: hidden;
        transition: max-height 0.3s ease-out;
        background: #f8f9fa;
    }
    .accordion-content.active { max-height: 8000px; overflow-y: auto; }
    .lead-balance-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 13px;
        color: #1e293b;
    }
    .lead-balance-table th {
        background: #343a40;
        color: white;
        padding: 10px 8px;
        text-align: right;
        border: 1px solid #dee2e6;
        font-weight: 600;
        white-space: nowrap;
    }
    .lead-balance-table th:first-child,
    .lead-balance-table th:nth-child(2),
    .lead-balance-table th:nth-child(3) { text-align: left; }
    .lead-balance-table td {
        padding: 6px 8px;
        border: 1px solid #dee2e6;
        background: white;
        color: #1e293b;
        text-align: right;
    }
    .lead-balance-table td:first-child,
    .lead-balance-table td:nth-child(2),
    .lead-balance-table td:nth-child(3) { text-align: left; }
    .lead-balance-table tr:nth-child(even) td { background: #f8f9fa; }
    .summary-box {
        padding: 12px 18px;
        background: #e8f5e9;
        color: #1e293b;
        border-left: 4px solid #28a745;
        margin: 8px;
        font-size: 14px;
    }
    .summary-box.warning {
        background: #fff3cd;
        border-left-color: #ffc107;
    }
    </style>`;

  const sectionsByNature = (type: 'bilan' | 'resultat', nature: 'actif' | 'passif' | 'charge' | 'produit'): string =>
    SYSCOHADA_SECTIONS.filter((s) => s.type === type && s.nature === nature)
      .map((section) => {
        const sectionAccounts = filterAccountsBySyscohadaSection(common_accounts, section);
        return generateSectionHtml(section, sectionAccounts, sheetN, sheetN1);
      })
      .join('');

  const commonCount = totals.common.count;
  const commonTotalN = formatBalanceNumber(totals.common.solde_n);
  const commonTotalN1 = formatBalanceNumber(totals.common.solde_n_1);
  const commonEcart = formatBalanceNumber(totals.common.ecart);
  const commonEcartClass = totals.common.ecart >= 0 ? 'positive' : 'negative';

  const commonRowsHtml = common_accounts
    .map((row) => {
      const ecartClass = row.Ecart >= 0 ? 'positive' : 'negative';
      const varStr = row.Variation !== null && Number.isFinite(row.Variation) ? `${row.Variation.toFixed(2)}%` : 'N/A';
      return `
                    <tr>
                        <td>${escapeHtml(row.Compte)}</td>
                        <td>${escapeHtml(row.Intitule_N)}</td>
                        <td>${escapeHtml(row.Intitule_N_1)}</td>
                        <td>${formatBalanceNumber(row.Solde_Debit_N)}</td>
                        <td>${formatBalanceNumber(row.Solde_Credit_N)}</td>
                        <td><strong>${formatBalanceNumber(row.Solde_N)}</strong></td>
                        <td>${formatBalanceNumber(row.Solde_Debit_N_1)}</td>
                        <td>${formatBalanceNumber(row.Solde_Credit_N_1)}</td>
                        <td><strong>${formatBalanceNumber(row.Solde_N_1)}</strong></td>
                        <td class="${ecartClass}">${formatBalanceNumber(row.Ecart)}</td>
                        <td class="${ecartClass}">${escapeHtml(varStr)}</td>
                    </tr>`;
    })
    .join('');

  const onlyNRowsHtml = only_n
    .map(
      (row) => `
                    <tr>
                        <td>${escapeHtml(row.Compte)}</td>
                        <td>${escapeHtml(row.Intitule)}</td>
                        <td>${formatBalanceNumber(row.Solde_Debit)}</td>
                        <td>${formatBalanceNumber(row.Solde_Credit)}</td>
                        <td><strong>${formatBalanceNumber(row.Solde_Net)}</strong></td>
                    </tr>`
    )
    .join('');

  const onlyN1RowsHtml = only_n_1
    .map(
      (row) => `
                    <tr>
                        <td>${escapeHtml(row.Compte)}</td>
                        <td>${escapeHtml(row.Intitule)}</td>
                        <td>${formatBalanceNumber(row.Solde_Debit)}</td>
                        <td>${formatBalanceNumber(row.Solde_Credit)}</td>
                        <td><strong>${formatBalanceNumber(row.Solde_Net)}</strong></td>
                    </tr>`
    )
    .join('');

  return `${accordionStyle}
    <div class="lead-syscohada-container">
        <div class="lead-header">
            <h2>📊 Lead par Section Comptable - SYSCOHADA Révisé</h2>
            <p>Analyse comparative ${escapeHtml(sheetN)} vs ${escapeHtml(sheetN1)}</p>
        </div>

        <div class="lead-category">
            <div class="category-header bilan">
                <span>🏛️ COMPTES DE BILAN</span>
            </div>
            <div class="subcategory">
                <div class="subcategory-header actif">ACTIF</div>
                ${sectionsByNature('bilan', 'actif')}
            </div>
            <div class="subcategory">
                <div class="subcategory-header passif">PASSIF</div>
                ${sectionsByNature('bilan', 'passif')}
            </div>
        </div>

        <div class="lead-category">
            <div class="category-header resultat">
                <span>📈 COMPTE DE RÉSULTAT</span>
            </div>
            <div class="subcategory">
                <div class="subcategory-header charges">CHARGES</div>
                ${sectionsByNature('resultat', 'charge')}
            </div>
            <div class="subcategory">
                <div class="subcategory-header produits">PRODUITS</div>
                ${sectionsByNature('resultat', 'produit')}
            </div>
        </div>
    </div>

    <div class="lead-balance-accordion" data-lead-section-id="common_accounts" data-lead-section-title="Comptes communs">
        <div class="accordion-header" onclick="this.classList.toggle('active'); this.nextElementSibling.classList.toggle('active');">
            <span>📊 1. Comptes communs aux deux périodes (${commonCount} comptes)</span>
            <span class="arrow">›</span>
        </div>
        <div class="accordion-content">
            <div class="summary-box">
                <strong>Total Solde ${escapeHtml(sheetN)}:</strong> ${commonTotalN} |
                <strong>Total Solde ${escapeHtml(sheetN1)}:</strong> ${commonTotalN1} |
                <strong>Écart:</strong> <span class="${commonEcartClass}">${commonEcart}</span>
            </div>
            <div style="overflow-x: auto;">
            <table class="lead-balance-table">
                <thead>
                    <tr>
                        <th>Compte</th>
                        <th>Intitulé ${escapeHtml(sheetN)}</th>
                        <th>Intitulé ${escapeHtml(sheetN1)}</th>
                        <th>Solde Débit ${escapeHtml(sheetN)}</th>
                        <th>Solde Crédit ${escapeHtml(sheetN)}</th>
                        <th>Solde Net ${escapeHtml(sheetN)}</th>
                        <th>Solde Débit ${escapeHtml(sheetN1)}</th>
                        <th>Solde Crédit ${escapeHtml(sheetN1)}</th>
                        <th>Solde Net ${escapeHtml(sheetN1)}</th>
                        <th>Écart</th>
                        <th>Variation %</th>
                    </tr>
                </thead>
                <tbody>${commonRowsHtml}
                </tbody>
            </table>
            </div>
        </div>
    </div>

    <div class="lead-balance-accordion" data-lead-section-id="only_n" data-lead-section-title="Nouveaux ${escapeHtml(sheetN)}">
        <div class="accordion-header" onclick="this.classList.toggle('active'); this.nextElementSibling.classList.toggle('active');">
            <span>🆕 2. Comptes uniquement en ${escapeHtml(sheetN)} - Nouveaux (${totals.only_n.count} comptes)</span>
            <span class="arrow">›</span>
        </div>
        <div class="accordion-content">
            <div class="summary-box warning">
                <strong>Total Solde Net:</strong> ${formatBalanceNumber(totals.only_n.solde)}
            </div>
            <div style="overflow-x: auto;">
            <table class="lead-balance-table">
                <thead>
                    <tr>
                        <th>Compte</th>
                        <th>Intitulé</th>
                        <th>Solde Débit</th>
                        <th>Solde Crédit</th>
                        <th>Solde Net</th>
                    </tr>
                </thead>
                <tbody>${onlyNRowsHtml}
                </tbody>
            </table>
            </div>
        </div>
    </div>

    <div class="lead-balance-accordion" data-lead-section-id="only_n_1" data-lead-section-title="Supprimés ${escapeHtml(sheetN1)}">
        <div class="accordion-header" onclick="this.classList.toggle('active'); this.nextElementSibling.classList.toggle('active');">
            <span>🗑️ 3. Comptes uniquement en ${escapeHtml(sheetN1)} - Supprimés (${totals.only_n_1.count} comptes)</span>
            <span class="arrow">›</span>
        </div>
        <div class="accordion-content">
            <div class="summary-box warning">
                <strong>Total Solde Net:</strong> ${formatBalanceNumber(totals.only_n_1.solde)}
            </div>
            <div style="overflow-x: auto;">
            <table class="lead-balance-table">
                <thead>
                    <tr>
                        <th>Compte</th>
                        <th>Intitulé</th>
                        <th>Solde Débit</th>
                        <th>Solde Crédit</th>
                        <th>Solde Net</th>
                    </tr>
                </thead>
                <tbody>${onlyN1RowsHtml}
                </tbody>
            </table>
            </div>
        </div>
    </div>`;
}

export function computeLeadBalanceFromArrayBuffer(buffer: ArrayBuffer, filename = 'balance.xlsx'): LeadBalanceComputationResult {
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetNames = workbook.SheetNames || [];

  if (sheetNames.length < 2) {
    throw new Error(`Le fichier doit contenir au moins 2 onglets (Balance N et Balance N-1). Trouvé: ${sheetNames.length}`);
  }

  const sheetNName = sheetNames[0];
  const sheetN1Name = sheetNames[1];
  const rawN = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetNName], { header: 1, defval: '', raw: true });
  const rawN1 = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetN1Name], { header: 1, defval: '', raw: true });

  const balanceN = processBalanceSheetRows(rawN, sheetNName);
  const balanceN1 = processBalanceSheetRows(rawN1, sheetN1Name);

  const commonAccounts: LeadBalanceCommonAccount[] = [];
  const onlyN: LeadBalancePeriodAccount[] = [];
  const onlyN1: LeadBalancePeriodAccount[] = [];

  balanceN.forEach((accN, compte) => {
    const accN1 = balanceN1.get(compte);
    if (accN1) {
      const ecart = accN.Solde_Net - accN1.Solde_Net;
      const variation = calculateVariation(accN.Solde_Net, accN1.Solde_Net);
      commonAccounts.push({
        Compte: compte,
        Intitule_N: accN.Intitule,
        Intitule_N_1: accN1.Intitule,
        Solde_Debit_N: accN.Solde_Debit,
        Solde_Credit_N: accN.Solde_Credit,
        Solde_N: accN.Solde_Net,
        Solde_Debit_N_1: accN1.Solde_Debit,
        Solde_Credit_N_1: accN1.Solde_Credit,
        Solde_N_1: accN1.Solde_Net,
        Ecart: ecart,
        Variation: variation,
      });
    } else {
      onlyN.push(accN);
    }
  });

  balanceN1.forEach((accN1, compte) => {
    if (!balanceN.has(compte)) {
      onlyN1.push(accN1);
    }
  });

  const byCompte = (a: { Compte: string }, b: { Compte: string }) => a.Compte.localeCompare(b.Compte, 'fr', { numeric: true });
  commonAccounts.sort(byCompte);
  onlyN.sort(byCompte);
  onlyN1.sort(byCompte);

  const totals: LeadBalanceTotals = {
    common: {
      solde_n: commonAccounts.reduce((s, r) => s + r.Solde_N, 0),
      solde_n_1: commonAccounts.reduce((s, r) => s + r.Solde_N_1, 0),
      ecart: commonAccounts.reduce((s, r) => s + r.Ecart, 0),
      count: commonAccounts.length,
    },
    only_n: {
      solde: onlyN.reduce((s, r) => s + r.Solde_Net, 0),
      count: onlyN.length,
    },
    only_n_1: {
      solde: onlyN1.reduce((s, r) => s + r.Solde_Net, 0),
      count: onlyN1.length,
    },
    sheet_names: {
      n: sheetNName,
      n_1: sheetN1Name,
    },
  };

  const results: LeadBalanceResults = {
    common_accounts: commonAccounts,
    only_n: onlyN,
    only_n_1: onlyN1,
    totals,
  };

  const html = generateLeadBalanceAccordionHtml(results);
  const message = `✅ Lead Balance calculée depuis '${filename}': ${totals.common.count} comptes communs, ${totals.only_n.count} nouveaux comptes, ${totals.only_n_1.count} comptes supprimés`;

  return {
    success: true,
    message,
    results,
    html,
  };
}

export async function computeLeadBalanceFromFile(file: File): Promise<LeadBalanceComputationResult> {
  const buffer = await file.arrayBuffer();
  return computeLeadBalanceFromArrayBuffer(buffer, file.name);
}

export function computeLeadBalanceFromBase64(fileBase64: string, filename = 'balance.xlsx'): LeadBalanceComputationResult {
  const binary = atob(fileBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return computeLeadBalanceFromArrayBuffer(bytes.buffer, filename);
}

export function exportLeadBalanceToExcel(results: LeadBalanceResults, sourceFilename = 'lead_balance'): string {
  const sheetN = results.totals.sheet_names.n || 'N';
  const sheetN1 = results.totals.sheet_names.n_1 || 'N-1';
  const wb = XLSX.utils.book_new();

  // 1. Synthèse SYSCOHADA
  const syscohadaSummaryRows = SYSCOHADA_SECTIONS.map((sec) => {
    const accounts = filterAccountsBySyscohadaSection(results.common_accounts, sec);
    const totalN = accounts.reduce((s, a) => s + a.Solde_N, 0);
    const totalN1 = accounts.reduce((s, a) => s + a.Solde_N_1, 0);
    const totalEcart = accounts.reduce((s, a) => s + a.Ecart, 0);
    const varPct = calculateVariation(totalN, totalN1);
    return {
      Catégorie: sec.type === 'bilan' ? 'Bilan' : 'Compte de Résultat',
      Nature: sec.nature.toUpperCase(),
      Section: sec.title,
      'Nb Comptes': accounts.length,
      [`Total ${sheetN}`]: totalN,
      [`Total ${sheetN1}`]: totalN1,
      Écart: totalEcart,
      'Variation %': varPct !== null && Number.isFinite(varPct) ? Number(varPct.toFixed(2)) : 'N/A',
    };
  }).filter((r) => r['Nb Comptes'] > 0);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(syscohadaSummaryRows), 'Synthèse SYSCOHADA');

  // 2. Comptes communs
  const commonSheetRows = results.common_accounts.map((a) => ({
    Compte: a.Compte,
    [`Intitulé ${sheetN}`]: a.Intitule_N,
    [`Intitulé ${sheetN1}`]: a.Intitule_N_1,
    [`Solde Débit ${sheetN}`]: a.Solde_Debit_N,
    [`Solde Crédit ${sheetN}`]: a.Solde_Credit_N,
    [`Solde Net ${sheetN}`]: a.Solde_N,
    [`Solde Débit ${sheetN1}`]: a.Solde_Debit_N_1,
    [`Solde Crédit ${sheetN1}`]: a.Solde_Credit_N_1,
    [`Solde Net ${sheetN1}`]: a.Solde_N_1,
    Écart: a.Ecart,
    'Variation %': a.Variation !== null && Number.isFinite(a.Variation) ? Number(a.Variation.toFixed(2)) : 'N/A',
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(commonSheetRows), 'Comptes Communs');

  // 3. Nouveaux N
  if (results.only_n.length > 0) {
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        results.only_n.map((a) => ({
          Compte: a.Compte,
          Intitulé: a.Intitule,
          'Solde Débit': a.Solde_Debit,
          'Solde Crédit': a.Solde_Credit,
          'Solde Net': a.Solde_Net,
        }))
      ),
      'Nouveaux N'
    );
  }

  // 4. Supprimés N-1
  if (results.only_n_1.length > 0) {
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        results.only_n_1.map((a) => ({
          Compte: a.Compte,
          Intitulé: a.Intitule,
          'Solde Débit': a.Solde_Debit,
          'Solde Crédit': a.Solde_Credit,
          'Solde Net': a.Solde_Net,
        }))
      ),
      'Supprimés N-1'
    );
  }

  const baseName = sanitizeFilenameSegment(sourceFilename.replace(/\.[^.]+$/, '') || 'lead_balance');
  const outName = `lead_balance_${baseName}_${new Date().toISOString().slice(0, 10)}.xlsx`;
  XLSX.writeFile(wb, outName);
  return outName;
}

// ============================================================================
// REGISTRE CONTEXTUEL & EXPORT PAR SECTIONS (LEAD BALANCE / LEAD SHEET)
// ============================================================================

export interface LeadBalanceExportSectionTable {
  title?: string;
  summaryText?: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  totalRow?: Array<string | number>;
}

export interface LeadBalanceExportSection {
  id: string;
  name: string;
  category: string;
  accountCount: number;
  totalN?: number;
  totalN1?: number;
  totalEcart?: number;
  tables: LeadBalanceExportSectionTable[];
}

export interface LeadBalancePersistedSectionTable {
  tableHtml: string;
  updatedAt: number;
}

export interface LeadBalanceSavedData {
  fileName: string;
  results: LeadBalanceResults;
  openSections?: Record<string, boolean>;
  sectionTables?: Record<string, LeadBalancePersistedSectionTable>;
  source?: 'widget' | 'menu';
  updatedAt: number;
}

export interface RegisteredLeadBalanceEntry {
  results: LeadBalanceResults;
  filename: string;
  sectionTables?: Record<string, LeadBalancePersistedSectionTable>;
  updatedAt: number;
}

export interface ResolvedLeadBalanceContext {
  results: LeadBalanceResults | null;
  filename: string;
  sheetN: string;
  sheetN1: string;
  activeSectionId: string | null;
  activeSectionName: string | null;
  containerEl: HTMLElement | null;
  sections: LeadBalanceExportSection[];
}

const LEAD_BALANCE_PROP = '__eauditLeadBalanceData';
let latestLeadBalanceEntry: RegisteredLeadBalanceEntry | null = null;

export function registerLeadBalanceContext(containerEl: HTMLElement | null | undefined, results: LeadBalanceResults, filename = 'lead_balance', sectionTables?: Record<string, LeadBalancePersistedSectionTable>): void {
  const entry: RegisteredLeadBalanceEntry = {
    results,
    filename: filename || 'lead_balance',
    sectionTables,
    updatedAt: Date.now(),
  };
  latestLeadBalanceEntry = entry;

  if (!containerEl) return;
  (containerEl as unknown as Record<string, unknown>)[LEAD_BALANCE_PROP] = entry;

  const messageContainer = containerEl.closest('[data-eaudit-message-id], [data-message-id], .message-item') as HTMLElement | null;
  if (messageContainer) {
    (messageContainer as unknown as Record<string, unknown>)[LEAD_BALANCE_PROP] = entry;
  }
}

function readEntryFromElement(el: Element | null | undefined): RegisteredLeadBalanceEntry | null {
  if (!el) return null;
  const raw = (el as unknown as Record<string, unknown>)[LEAD_BALANCE_PROP];
  if (raw && typeof raw === 'object' && 'results' in raw) {
    return raw as RegisteredLeadBalanceEntry;
  }
  return null;
}

function cleanSectionDisplayTitle(raw: string): string {
  return (raw || '')
    .replace(/^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\s]+/gu, '')
    .replace(/\(\s*\d+\s+comptes?\s*\)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseTableElementToSectionTable(table: HTMLTableElement): LeadBalanceExportSectionTable | null {
  const headRows = Array.from(table.querySelectorAll('thead tr'));
  const headerSourceRow = headRows.length > 0 ? headRows[headRows.length - 1] : table.querySelector('tr');
  if (!headerSourceRow) return null;

  const headers = Array.from(headerSourceRow.querySelectorAll('th, td')).map((c) => (c.textContent || '').replace(/\s+/g, ' ').trim());
  if (headers.length === 0) return null;

  const bodyRowsEls = Array.from(table.querySelectorAll('tbody tr'));
  const fallbackRowsEls = bodyRowsEls.length > 0 ? bodyRowsEls : Array.from(table.querySelectorAll('tr')).slice(1);

  const parseCellVal = (text: string, colIdx: number): string | number => {
    const clean = text.replace(/\s+/g, ' ').trim();
    if (colIdx === 0 || colIdx === 1) return clean;
    if (/^-?[\d\s\u00A0\u202F]+,\d{2}$/.test(clean) || /^-?[\d\s\u00A0\u202F]+(\.\d+)?$/.test(clean)) {
      return cleanBalanceNumber(clean);
    }
    return clean;
  };

  const readCellText = (cell: Element): string => {
    const sel = cell.querySelector('select');
    if (sel) return sel.value || sel.getAttribute('data-selected-value') || '';
    const inp = cell.querySelector('input');
    if (inp) {
      if (inp.type === 'checkbox' || inp.type === 'radio') return inp.checked ? 'Oui' : 'Non';
      return inp.value || '';
    }
    return cell.textContent || '';
  };

  const rows: Array<Array<string | number>> = [];
  let totalRow: Array<string | number> | undefined;

  for (const tr of fallbackRowsEls) {
    if (tr.classList.contains('total-row')) {
      totalRow = Array.from(tr.querySelectorAll('td, th')).map((c, idx) => parseCellVal(readCellText(c), idx));
      continue;
    }
    const vals = Array.from(tr.querySelectorAll('td, th')).map((c, idx) => parseCellVal(readCellText(c), idx));
    if (vals.length > 0) rows.push(vals);
  }

  const tfootRow = table.querySelector('tfoot tr');
  if (!totalRow && tfootRow) {
    const cells = Array.from(tfootRow.querySelectorAll('td, th'));
    const expanded: Array<string | number> = [];
    cells.forEach((cell) => {
      const span = Math.max(1, Number(cell.getAttribute('colspan') || 1));
      const rawText = readCellText(cell).replace(/\s+/g, ' ').trim();
      expanded.push(parseCellVal(rawText, expanded.length));
      for (let s = 1; s < span; s++) {
        expanded.push('');
      }
    });
    if (expanded.length > 0) totalRow = expanded;
  }

  return { headers, rows, totalRow };
}

function resolveOverrideSectionTables(sectionId: string, containerEl?: HTMLElement | null, sectionTables?: Record<string, LeadBalancePersistedSectionTable>): LeadBalanceExportSectionTable[] | null {
  if (containerEl) {
    const liveSection = containerEl.querySelector(`[data-lead-section-id="${sectionId}"]`);
    if (liveSection) {
      const liveTables = Array.from(liveSection.querySelectorAll('table'));
      if (liveTables.some((t) => t.hasAttribute('data-lead-table-edited'))) {
        const parsed = liveTables.map((t) => parseTableElementToSectionTable(t)).filter((t): t is LeadBalanceExportSectionTable => Boolean(t));
        if (parsed.length > 0) return parsed;
      }
    }
  }

  const savedHtml = sectionTables?.[sectionId]?.tableHtml;
  if (savedHtml && typeof document !== 'undefined') {
    const tmp = document.createElement('div');
    tmp.innerHTML = savedHtml;
    const parsed = Array.from(tmp.querySelectorAll('table'))
      .map((t) => parseTableElementToSectionTable(t))
      .filter((t): t is LeadBalanceExportSectionTable => Boolean(t));
    if (parsed.length > 0) return parsed;
  }

  return null;
}

export function extractLeadBalanceSections(results: LeadBalanceResults | null, containerEl?: HTMLElement | null, options?: { includeCommonSummary?: boolean; includeEmptySections?: boolean; sectionTables?: Record<string, LeadBalancePersistedSectionTable> }): LeadBalanceExportSection[] {
  const includeCommonSummary = Boolean(options?.includeCommonSummary);
  const includeEmptySections = Boolean(options?.includeEmptySections);
  const sectionTables = options?.sectionTables;

  if (results) {
    const sheetN = results.totals.sheet_names.n || 'N';
    const sheetN1 = results.totals.sheet_names.n_1 || 'N-1';
    const sections: LeadBalanceExportSection[] = [];

    for (const sec of SYSCOHADA_SECTIONS) {
      const accounts = filterAccountsBySyscohadaSection(results.common_accounts, sec);
      if (!includeEmptySections && accounts.length === 0) continue;

      const totalN = accounts.reduce((sum, a) => sum + a.Solde_N, 0);
      const totalN1 = accounts.reduce((sum, a) => sum + a.Solde_N_1, 0);
      const totalEcart = accounts.reduce((sum, a) => sum + a.Ecart, 0);
      const totalVar = calculateVariation(totalN, totalN1);

      const categoryLabel = sec.type === 'bilan' ? (sec.nature === 'actif' ? 'Bilan - Actif' : 'Bilan - Passif') : sec.nature === 'charge' ? 'Compte de Résultat - Charges' : 'Compte de Résultat - Produits';

      const rows: Array<Array<string | number>> = accounts.map((acc) => [acc.Compte, acc.Intitule_N || acc.Intitule_N_1, acc.Solde_N, acc.Solde_N_1, acc.Ecart, acc.Variation !== null && Number.isFinite(acc.Variation) ? `${acc.Variation.toFixed(2)}%` : 'N/A']);

      const defaultTable: LeadBalanceExportSectionTable = {
        title: sec.title,
        summaryText: `Total ${sheetN}: ${formatBalanceNumber(totalN)} | Total ${sheetN1}: ${formatBalanceNumber(totalN1)} | Écart: ${formatBalanceNumber(totalEcart)}`,
        headers: ['Compte', 'Intitulé', `Solde ${sheetN}`, `Solde ${sheetN1}`, 'Écart', 'Var %'],
        rows,
        totalRow: [`TOTAL ${sec.title}`, '', totalN, totalN1, totalEcart, totalVar !== null && Number.isFinite(totalVar) ? `${totalVar.toFixed(2)}%` : 'N/A'],
      };
      const overrideTables = resolveOverrideSectionTables(sec.id, containerEl, sectionTables);
      if (overrideTables && overrideTables[0]) {
        overrideTables[0].title = overrideTables[0].title || defaultTable.title;
        overrideTables[0].summaryText = overrideTables[0].summaryText || defaultTable.summaryText;
      }

      sections.push({
        id: sec.id,
        name: sec.title,
        category: categoryLabel,
        accountCount: accounts.length,
        totalN,
        totalN1,
        totalEcart,
        tables: overrideTables || [defaultTable],
      });
    }

    if (includeCommonSummary && results.common_accounts.length > 0) {
      const totalVar = calculateVariation(results.totals.common.solde_n, results.totals.common.solde_n_1);
      const defaultCommonTable: LeadBalanceExportSectionTable = {
        title: 'Comptes communs aux deux périodes',
        summaryText: `Total ${sheetN}: ${formatBalanceNumber(results.totals.common.solde_n)} | Total ${sheetN1}: ${formatBalanceNumber(results.totals.common.solde_n_1)} | Écart: ${formatBalanceNumber(results.totals.common.ecart)}`,
        headers: ['Compte', `Intitulé ${sheetN}`, `Intitulé ${sheetN1}`, `Solde Débit ${sheetN}`, `Solde Crédit ${sheetN}`, `Solde Net ${sheetN}`, `Solde Débit ${sheetN1}`, `Solde Crédit ${sheetN1}`, `Solde Net ${sheetN1}`, 'Écart', 'Variation %'],
        rows: results.common_accounts.map((r) => [r.Compte, r.Intitule_N, r.Intitule_N_1, r.Solde_Debit_N, r.Solde_Credit_N, r.Solde_N, r.Solde_Debit_N_1, r.Solde_Credit_N_1, r.Solde_N_1, r.Ecart, r.Variation !== null && Number.isFinite(r.Variation) ? `${r.Variation.toFixed(2)}%` : 'N/A']),
        totalRow: ['TOTAL Comptes communs', '', '', '', '', results.totals.common.solde_n, '', '', results.totals.common.solde_n_1, results.totals.common.ecart, totalVar !== null && Number.isFinite(totalVar) ? `${totalVar.toFixed(2)}%` : 'N/A'],
      };
      const overrideCommon = resolveOverrideSectionTables('common_accounts', containerEl, sectionTables);
      if (overrideCommon && overrideCommon[0]) {
        overrideCommon[0].title = overrideCommon[0].title || defaultCommonTable.title;
        overrideCommon[0].summaryText = overrideCommon[0].summaryText || defaultCommonTable.summaryText;
      }

      sections.push({
        id: 'common_accounts',
        name: 'Comptes communs',
        category: 'Synthèse',
        accountCount: results.common_accounts.length,
        totalN: results.totals.common.solde_n,
        totalN1: results.totals.common.solde_n_1,
        totalEcart: results.totals.common.ecart,
        tables: overrideCommon || [defaultCommonTable],
      });
    }

    if (results.only_n.length > 0) {
      const defaultOnlyNTable: LeadBalanceExportSectionTable = {
        title: `Comptes uniquement en ${sheetN} (Nouveaux)`,
        summaryText: `Total Solde Net: ${formatBalanceNumber(results.totals.only_n.solde)}`,
        headers: ['Compte', 'Intitulé', 'Solde Débit', 'Solde Crédit', 'Solde Net'],
        rows: results.only_n.map((r) => [r.Compte, r.Intitule, r.Solde_Debit, r.Solde_Credit, r.Solde_Net]),
        totalRow: [`TOTAL Nouveaux ${sheetN}`, '', results.only_n.reduce((s, a) => s + a.Solde_Debit, 0), results.only_n.reduce((s, a) => s + a.Solde_Credit, 0), results.totals.only_n.solde],
      };
      const overrideOnlyN = resolveOverrideSectionTables('only_n', containerEl, sectionTables);
      if (overrideOnlyN && overrideOnlyN[0]) {
        overrideOnlyN[0].title = overrideOnlyN[0].title || defaultOnlyNTable.title;
        overrideOnlyN[0].summaryText = overrideOnlyN[0].summaryText || defaultOnlyNTable.summaryText;
      }

      sections.push({
        id: 'only_n',
        name: `Nouveaux ${sheetN}`,
        category: 'Mouvements de périmètre',
        accountCount: results.only_n.length,
        totalN: results.totals.only_n.solde,
        tables: overrideOnlyN || [defaultOnlyNTable],
      });
    }

    if (results.only_n_1.length > 0) {
      const defaultOnlyN1Table: LeadBalanceExportSectionTable = {
        title: `Comptes uniquement en ${sheetN1} (Supprimés)`,
        summaryText: `Total Solde Net: ${formatBalanceNumber(results.totals.only_n_1.solde)}`,
        headers: ['Compte', 'Intitulé', 'Solde Débit', 'Solde Crédit', 'Solde Net'],
        rows: results.only_n_1.map((r) => [r.Compte, r.Intitule, r.Solde_Debit, r.Solde_Credit, r.Solde_Net]),
        totalRow: [`TOTAL Supprimés ${sheetN1}`, '', results.only_n_1.reduce((s, a) => s + a.Solde_Debit, 0), results.only_n_1.reduce((s, a) => s + a.Solde_Credit, 0), results.totals.only_n_1.solde],
      };
      const overrideOnlyN1 = resolveOverrideSectionTables('only_n_1', containerEl, sectionTables);
      if (overrideOnlyN1 && overrideOnlyN1[0]) {
        overrideOnlyN1[0].title = overrideOnlyN1[0].title || defaultOnlyN1Table.title;
        overrideOnlyN1[0].summaryText = overrideOnlyN1[0].summaryText || defaultOnlyN1Table.summaryText;
      }

      sections.push({
        id: 'only_n_1',
        name: `Supprimés ${sheetN1}`,
        category: 'Mouvements de périmètre',
        accountCount: results.only_n_1.length,
        totalN1: results.totals.only_n_1.solde,
        tables: overrideOnlyN1 || [defaultOnlyN1Table],
      });
    }

    return sections;
  }

  // Fallback DOM extraction if HTML Lead Balance sections were generated outside React/API
  if (!containerEl) return [];
  const domSectionEls = Array.from(containerEl.querySelectorAll('[data-lead-section-id], .lead-syscohada-section, .lead-balance-accordion'));
  const domSections: LeadBalanceExportSection[] = [];

  domSectionEls.forEach((secEl, idx) => {
    const tables = Array.from(secEl.querySelectorAll('table'))
      .map((tbl) => parseTableElementToSectionTable(tbl))
      .filter((t): t is LeadBalanceExportSectionTable => Boolean(t));
    if (tables.length === 0) return;

    const attrId = secEl.getAttribute('data-lead-section-id') || secEl.getAttribute('data-section') || `section_${idx + 1}`;
    const attrTitle = secEl.getAttribute('data-lead-section-title') || '';
    const headerSpan = secEl.querySelector('.section-header span:first-child, .accordion-header span:first-child, button span:first-child');
    const cleanTitle = attrTitle || cleanSectionDisplayTitle(headerSpan?.textContent || `Section ${idx + 1}`);
    const totalRows = tables.reduce((sum, t) => sum + t.rows.length, 0);

    domSections.push({
      id: attrId,
      name: cleanTitle || `Section ${idx + 1}`,
      category: 'Lead Balance',
      accountCount: totalRows,
      tables,
    });
  });

  return domSections;
}

export function resolveLeadBalanceContext(targetTable?: HTMLTableElement | null, options?: { includeCommonSummary?: boolean }): ResolvedLeadBalanceContext {
  const sectionEl = (targetTable?.closest('[data-lead-section-id], .lead-syscohada-section, .lead-balance-accordion') as HTMLElement | null) || null;
  const activeSectionId = sectionEl ? sectionEl.getAttribute('data-lead-section-id') || sectionEl.getAttribute('data-section') || null : null;
  const activeHeaderSpan = sectionEl?.querySelector('.section-header span:first-child, .accordion-header span:first-child, button span:first-child');
  const activeSectionName = sectionEl ? sectionEl.getAttribute('data-lead-section-title') || cleanSectionDisplayTitle(activeHeaderSpan?.textContent || '') || null : null;

  const widgetOrResultsEl = (targetTable?.closest('.local-excel-widget, .lead-balance-results') as HTMLElement | null) || null;
  const messageEl = (targetTable?.closest('[data-eaudit-message-id], [data-message-id], .message-item') as HTMLElement | null) || null;

  let entry = readEntryFromElement(widgetOrResultsEl) || readEntryFromElement(messageEl);
  let containerEl: HTMLElement | null = widgetOrResultsEl || messageEl;

  if (!entry && messageEl) {
    const innerHolder = messageEl.querySelector('.local-excel-widget, .lead-balance-results') as HTMLElement | null;
    if (innerHolder) {
      entry = readEntryFromElement(innerHolder);
      containerEl = innerHolder;
    }
  }

  if (!entry && latestLeadBalanceEntry) {
    entry = latestLeadBalanceEntry;
  }

  if (!containerEl && typeof document !== 'undefined') {
    containerEl = (document.querySelector('.local-excel-widget, .lead-balance-results') as HTMLElement | null) || null;
  }

  const results = entry?.results || null;
  const filename = entry?.filename || 'lead_balance';
  const sheetN = results?.totals.sheet_names.n || 'N';
  const sheetN1 = results?.totals.sheet_names.n_1 || 'N-1';
  const sections = extractLeadBalanceSections(results, containerEl, {
    includeCommonSummary: options?.includeCommonSummary ?? Boolean(activeSectionId === 'common_accounts'),
    sectionTables: entry?.sectionTables,
  });

  return {
    results,
    filename,
    sheetN,
    sheetN1,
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

export function sanitizeExcelTabName(raw: string, usedNames?: Set<string>): string {
  const cleaned = (raw || 'Lead Sheet')
    .replace(/[\\/?*[\]:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const base = (cleaned || 'Lead Sheet').slice(0, 31).trim() || 'Lead Sheet';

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

export function sanitizeExcelSectionFilename(sectionName: string): string {
  const cleaned = (sectionName || 'Lead_sheet')
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  return `${cleaned || 'Lead_sheet'}.xlsx`;
}

function addLeadSectionWorksheet(workbook: ExcelJS.Workbook, section: LeadBalanceExportSection, usedTabNames: Set<string>, meta?: { sheetN?: string; sheetN1?: string }): ExcelJS.Worksheet {
  const theme = getWorkflowTheme(loadSavedWorkflowTheme());
  const headBgArgb = toExcelArgb(theme.tableHeadBg, 'FF800020');
  const headTextArgb = toExcelArgb(theme.tableHeadText, 'FFFFFFFF');
  const dividerArgb = toExcelArgb(theme.tableHeadDivider, 'FF5C0A0A');

  const tabName = sanitizeExcelTabName(section.name, usedTabNames);
  const maxCols = Math.max(
    section.tables.reduce((max, t) => Math.max(max, t.headers.length), 1),
    5
  );

  const ws = workbook.addWorksheet(tabName, {
    views: [{ showGridLines: true }],
    pageSetup: {
      paperSize: 9,
      orientation: maxCols >= 5 ? 'landscape' : 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  const colWidths = Array.from({ length: maxCols }, () => 14);
  let rowIdx = 1;

  // Bannière de section
  const titleRow = ws.getRow(rowIdx);
  titleRow.height = 26;
  const titleCell = titleRow.getCell(1);
  titleCell.value = section.name;
  titleCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: headTextArgb } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headBgArgb } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  if (maxCols > 1) {
    ws.mergeCells(rowIdx, 1, rowIdx, maxCols);
  }
  rowIdx++;

  const subtitleParts: string[] = [];
  if (section.category) subtitleParts.push(section.category);
  if (section.accountCount > 0) subtitleParts.push(`${section.accountCount} compte(s)`);
  if (meta?.sheetN && meta?.sheetN1) subtitleParts.push(`${meta.sheetN} vs ${meta.sheetN1}`);
  if (subtitleParts.length > 0) {
    const subRow = ws.getRow(rowIdx);
    subRow.height = 19;
    const subCell = subRow.getCell(1);
    subCell.value = subtitleParts.join(' · ');
    subCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF475569' } };
    subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
    subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    if (maxCols > 1) {
      ws.mergeCells(rowIdx, 1, rowIdx, maxCols);
    }
    rowIdx++;
  }

  rowIdx++;

  section.tables.forEach((tbl, tIdx) => {
    if (tIdx > 0) rowIdx++;

    if (tbl.summaryText) {
      const infoRow = ws.getRow(rowIdx);
      infoRow.height = 19;
      const infoCell = infoRow.getCell(1);
      infoCell.value = tbl.summaryText;
      infoCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1E293B' } };
      infoCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
      infoCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
      const mergeSpan = Math.max(tbl.headers.length, 1);
      if (mergeSpan > 1) ws.mergeCells(rowIdx, 1, rowIdx, mergeSpan);
      rowIdx++;
    }

    // En-tête de table
    const headerRow = ws.getRow(rowIdx);
    headerRow.height = 24;
    tbl.headers.forEach((h, cIdx) => {
      const cell = headerRow.getCell(cIdx + 1);
      cell.value = h;
      cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: headTextArgb } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headBgArgb } };
      cell.alignment = {
        vertical: 'middle',
        horizontal: cIdx >= 2 && tbl.headers.length <= 6 ? 'right' : cIdx >= 3 ? 'right' : 'left',
        wrapText: true,
      };
      cell.border = {
        top: { style: 'thin', color: { argb: dividerArgb } },
        bottom: { style: 'thin', color: { argb: dividerArgb } },
        left: { style: 'thin', color: { argb: dividerArgb } },
        right: { style: 'thin', color: { argb: dividerArgb } },
      };
      colWidths[cIdx] = Math.max(colWidths[cIdx] || 12, Math.min(h.length + 4, 42));
    });
    rowIdx++;

    // Lignes de données
    tbl.rows.forEach((rowVals, rOffset) => {
      const excelRow = ws.getRow(rowIdx);
      excelRow.height = 20;
      const zebraFill = rOffset % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';

      rowVals.forEach((val, cIdx) => {
        const cell = excelRow.getCell(cIdx + 1);
        cell.value = val;
        const isNumeric = typeof val === 'number' && Number.isFinite(val);
        const headerLower = (tbl.headers[cIdx] || '').toLowerCase();
        const isEcartCol = headerLower.includes('écart') || headerLower.includes('ecart') || headerLower.includes('var');
        let textArgb = 'FF0F172A';
        if (isEcartCol && isNumeric) {
          textArgb = val >= 0 ? 'FF15803D' : 'FFB91C1C';
        }

        cell.font = { name: 'Calibri', size: 10, bold: isEcartCol, color: { argb: textArgb } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebraFill } };
        if (isNumeric) {
          cell.numFmt = '#,##0.00';
          cell.alignment = { vertical: 'middle', horizontal: 'right' };
        } else {
          cell.alignment = { vertical: 'middle', horizontal: headerLower.includes('var') ? 'right' : 'left', wrapText: cIdx === 1 };
        }
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        };

        const displayLen = isNumeric ? formatBalanceNumber(val).length : String(val ?? '').length;
        colWidths[cIdx] = Math.max(colWidths[cIdx] || 12, Math.min(displayLen + 4, cIdx === 1 ? 46 : 26));
      });
      rowIdx++;
    });

    // Ligne Total
    if (tbl.totalRow && tbl.totalRow.length > 0) {
      const totalExcelRow = ws.getRow(rowIdx);
      totalExcelRow.height = 22;
      tbl.totalRow.forEach((val, cIdx) => {
        const cell = totalExcelRow.getCell(cIdx + 1);
        cell.value = val;
        const isNumeric = typeof val === 'number' && Number.isFinite(val);
        const headerLower = (tbl.headers[cIdx] || '').toLowerCase();
        cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
        if (isNumeric) {
          cell.numFmt = '#,##0.00';
          cell.alignment = { vertical: 'middle', horizontal: 'right' };
        } else {
          cell.alignment = { vertical: 'middle', horizontal: headerLower.includes('var') ? 'right' : 'left' };
        }
        cell.border = {
          top: { style: 'medium', color: { argb: 'FF334155' } },
          bottom: { style: 'medium', color: { argb: 'FF334155' } },
          left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        };
      });
      rowIdx++;
    }
  });

  colWidths.forEach((w, idx) => {
    ws.getColumn(idx + 1).width = Math.max(12, Math.min(w, 48));
  });

  return ws;
}

const EXCEL_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export async function exportLeadBalanceIntegraleExcel(sections: LeadBalanceExportSection[], sourceFilename = 'lead_balance', meta?: { sheetN?: string; sheetN1?: string }): Promise<{ filename: string; sheetCount: number }> {
  if (!sections || sections.length === 0) {
    throw new Error('Aucune section de Lead Balance disponible à exporter.');
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'E-audit Pro';
  workbook.created = new Date();

  const usedTabNames = new Set<string>();
  sections.forEach((section) => {
    addLeadSectionWorksheet(workbook, section, usedTabNames, meta);
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const baseName = sanitizeFilenameSegment(sourceFilename.replace(/\.[^.]+$/, '') || 'lead_balance');
  const filename = `Lead_balance_integrale_${baseName}_${new Date().toISOString().slice(0, 10)}.xlsx`;
  downloadBlob(new Blob([buffer], { type: EXCEL_MIME }), filename);

  return { filename, sheetCount: usedTabNames.size };
}

export async function exportSingleLeadSheetExcel(section: LeadBalanceExportSection, meta?: { sheetN?: string; sheetN1?: string }): Promise<{ filename: string; sheetName: string }> {
  if (!section) {
    throw new Error('Aucune section sélectionnée pour export.');
  }

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'E-audit Pro';
  workbook.created = new Date();

  const usedTabNames = new Set<string>();
  const ws = addLeadSectionWorksheet(workbook, section, usedTabNames, meta);
  const buffer = await workbook.xlsx.writeBuffer();
  const filename = sanitizeExcelSectionFilename(section.name);
  downloadBlob(new Blob([buffer], { type: EXCEL_MIME }), filename);

  return { filename, sheetName: ws.name };
}

function downloadBlobRetained(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export async function exportLeadSheetIntegraleExcel(sections: LeadBalanceExportSection[], meta?: { sheetN?: string; sheetN1?: string }, onProgress?: (index: number, total: number, sectionName: string) => void): Promise<{ fileCount: number; filenames: string[] }> {
  if (!sections || sections.length === 0) {
    throw new Error('Aucune section de Lead Balance disponible à exporter.');
  }

  const filenames: string[] = [];
  const usedFilenames = new Set<string>();

  for (let i = 0; i < sections.length; i++) {
    const section = sections[i];
    onProgress?.(i + 1, sections.length, section.name);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'E-audit Pro';
    workbook.created = new Date();

    const usedTabNames = new Set<string>();
    addLeadSectionWorksheet(workbook, section, usedTabNames, meta);

    const buffer = await workbook.xlsx.writeBuffer();
    let filename = sanitizeExcelSectionFilename(section.name);
    if (usedFilenames.has(filename.toLowerCase())) {
      filename = filename.replace(/\.xlsx$/i, `_${i + 1}.xlsx`);
    }
    usedFilenames.add(filename.toLowerCase());

    downloadBlobRetained(new Blob([buffer], { type: EXCEL_MIME }), filename);
    filenames.push(filename);

    if (i < sections.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }

  return { fileCount: filenames.length, filenames };
}
