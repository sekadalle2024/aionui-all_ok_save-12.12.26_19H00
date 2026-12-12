import JSZip from 'jszip';
import { downloadBlob, sanitizeFilenameSegment } from './exportHelpers';

export type AuditReportStage = 'synthese_frap' | 'rapport_provisoire' | 'rapport_final';

export interface AuditReportExportPayload {
  headers: string[];
  rows: string[][];
  etape?: string | null;
  reference?: string | null;
  meta?: {
    etape?: string;
    norme?: string;
    methode?: string;
    reference?: string;
    processus?: string;
    cycle?: string;
    entite?: string;
    periode?: string;
  };
  filename?: string;
  download?: boolean;
}

export interface FrapSectionTableInput {
  header: string;
  content: string;
}

export interface FrapIndividuelleExportPayload {
  tables: FrapSectionTableInput[];
  reference?: string | null;
  norme?: string | null;
  methode?: string | null;
  etape?: string | null;
  filename?: string;
  download?: boolean;
}

export interface WordTableExportInput {
  headers: string[];
  rows: string[][];
}

export interface WordTablesDocxPayload {
  tables: WordTableExportInput[];
  filename?: string;
  download?: boolean;
}

const BLUE_HEX = '1E3A8A';
const BURGUNDY_HEX = '800020';
const MAROON_HEX = '8B0000';
const GOLD_HEX = 'C59B27';
const ROSE_LIGHT_HEX = 'F9F2F2';
const ROSE_ACCENT_HEX = 'EBD2D2';
const COVER_BORDER_HEX = 'C8A8A8';

const COLUMN_MAPPING: Record<string, string[]> = {
  no: ['no', 'n°', 'numero', 'numéro', 'num', '#'],
  intitule: ['intitule', 'intitulé', 'titre', 'libelle', 'libellé', 'designation', 'désignation'],
  observation: ['observation', 'observations', 'analyse', 'contexte'],
  constat: ['constat', 'constats', 'finding', 'findings', 'anomalie', 'anomalies'],
  risque: ['risque', 'risques', 'risk', 'risks', 'incidence', 'incidences', 'impact', 'impacts'],
  recommandation: ['recommandation', 'recommandations', 'recommendation', 'recommendations', 'preconisation', 'préconisation'],
  commentaire_audite: ['commentaire_audite', 'commentaire audite', 'commentaire audité', 'reponse_audite', 'réponse audité', 'reponse audité'],
  commentaire_auditeur: ['commentaire_auditeur', 'commentaire auditeur', 'reponse_auditeur', 'réponse auditeur'],
  plan_action: ['plan_action', 'plan action', "plan d'action", 'actions', 'action'],
  responsable: ['responsable', 'responsables', 'owner', 'pilote'],
  delai: ['delai', 'délai', 'echeance', 'échéance', 'deadline', 'date'],
};

const RISK_COLORS: Record<'Faible' | 'Moyen' | 'Eleve', { bg: string; text: string }> = {
  Faible: { bg: '28A745', text: 'FFFFFF' },
  Moyen: { bg: 'FFC107', text: '000000' },
  Eleve: { bg: 'DC3545', text: 'FFFFFF' },
};

function stripAccentsAndNormalize(raw: string): string {
  return String(raw ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripInvalidXmlControlChars(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code >= 0x20 || code === 0x09 || code === 0x0a || code === 0x0d) {
      out += raw[i];
    }
  }
  return out;
}

function escapeXml(raw: string): string {
  return stripInvalidXmlControlChars(String(raw ?? ''))
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function normalizeBrToNewlines(raw: string): string {
  return String(raw ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\\n/g, '\n')
    .replace(/\r\n?/g, '\n')
    .trim();
}

export function normalizeAuditColumnName(header: string): string | null {
  const h = stripAccentsAndNormalize(header);
  if (!h) return null;

  for (const [standardName, variants] of Object.entries(COLUMN_MAPPING)) {
    for (const variant of variants) {
      const vNorm = stripAccentsAndNormalize(variant);
      if (h === vNorm || h.includes(vNorm) || (h.length >= 3 && vNorm.includes(h))) {
        return standardName;
      }
    }
  }
  return null;
}

export function detectAuditStage(headers: string[]): AuditReportStage {
  const normalizedSet = new Set(headers.map((h) => normalizeAuditColumnName(h)).filter((v): v is string => Boolean(v)));

  if (normalizedSet.has('plan_action') || normalizedSet.has('responsable') || normalizedSet.has('delai')) {
    return 'rapport_final';
  }
  if (normalizedSet.has('commentaire_audite')) {
    return 'rapport_provisoire';
  }
  return 'synthese_frap';
}

function mapAuditColumns(headers: string[]): Record<string, number> {
  const indexes: Record<string, number> = {};
  headers.forEach((header, idx) => {
    const standard = normalizeAuditColumnName(header);
    if (standard && indexes[standard] === undefined) {
      indexes[standard] = idx;
    }
  });
  return indexes;
}

function normalizeRiskLevel(value: string): 'Faible' | 'Moyen' | 'Eleve' | null {
  const v = stripAccentsAndNormalize(value);
  if (!v) return null;
  if (['f', 'faible', 'low', 'bas'].includes(v) || v.includes('faible') || v.includes('low') || v.includes('bas')) {
    return 'Faible';
  }
  if (['m', 'moyen', 'medium', 'mod', 'modere'].includes(v) || v.includes('moyen') || v.includes('medium') || v.includes('modere')) {
    return 'Moyen';
  }
  if (['e', 'eleve', 'high', 'haut', 'h', 'critique'].includes(v) || v.includes('eleve') || v.includes('high') || v.includes('haut') || v.includes('critique')) {
    return 'Eleve';
  }
  return null;
}

function detectRiskColumns(headers: string[]): Set<number> {
  const riskIdx = new Set<number>();
  headers.forEach((h, idx) => {
    const norm = stripAccentsAndNormalize(h);
    if (/probabilit|prob\b|obab/.test(norm) || /impact|impa|mpa/.test(norm) || /criticit|ritici/.test(norm)) {
      riskIdx.add(idx);
    }
  });
  return riskIdx;
}

interface DocxParagraphOptions {
  text?: string;
  runs?: Array<{
    text: string;
    bold?: boolean;
    italic?: boolean;
    color?: string;
    sizePt?: number;
  }>;
  style?: 'Normal' | 'Title' | 'Heading1' | 'Heading2' | 'Heading3';
  align?: 'left' | 'center' | 'right' | 'both';
  spaceBeforePt?: number;
  spaceAfterPt?: number;
  lineSpacing?: number;
  indentLeftCm?: number;
}

function buildParagraphXml(opts: DocxParagraphOptions): string {
  const pPrParts: string[] = [];
  if (opts.style && opts.style !== 'Normal') {
    pPrParts.push(`<w:pStyle w:val="${opts.style}"/>`);
  }
  if (opts.align) {
    pPrParts.push(`<w:jc w:val="${opts.align}"/>`);
  }
  if (opts.spaceBeforePt !== undefined || opts.spaceAfterPt !== undefined || opts.lineSpacing !== undefined) {
    const before = Math.round((opts.spaceBeforePt ?? 0) * 20);
    const after = Math.round((opts.spaceAfterPt ?? 0) * 20);
    const lineAttr = opts.lineSpacing !== undefined ? ` w:line="${Math.round(opts.lineSpacing)}" w:lineRule="auto"` : '';
    pPrParts.push(`<w:spacing w:before="${before}" w:after="${after}"${lineAttr}/>`);
  }
  if (opts.indentLeftCm !== undefined && opts.indentLeftCm > 0) {
    const twips = Math.round(opts.indentLeftCm * 567);
    pPrParts.push(`<w:ind w:left="${twips}"/>`);
  }

  const pPrXml = pPrParts.length > 0 ? `<w:pPr>${pPrParts.join('')}</w:pPr>` : '';

  const runs = opts.runs && opts.runs.length > 0 ? opts.runs : opts.text !== undefined ? [{ text: opts.text }] : [];
  const runsXml = runs
    .map((r) => {
      const rPrParts: string[] = [];
      rPrParts.push('<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>');
      if (r.bold) rPrParts.push('<w:b/>');
      if (r.italic) rPrParts.push('<w:i/>');
      if (r.color) rPrParts.push(`<w:color w:val="${r.color.replace('#', '')}"/>`);
      if (r.sizePt) {
        const halfPt = Math.round(r.sizePt * 2);
        rPrParts.push(`<w:sz w:val="${halfPt}"/><w:szCs w:val="${halfPt}"/>`);
      }
      const rPrXml = `<w:rPr>${rPrParts.join('')}</w:rPr>`;
      const lines = String(r.text ?? '').split('\n');
      const textParts = lines.map((line, idx) => `${idx > 0 ? '<w:br/>' : ''}<w:t xml:space="preserve">${escapeXml(line)}</w:t>`).join('');
      return `<w:r>${rPrXml}${textParts}</w:r>`;
    })
    .join('');

  return `<w:p>${pPrXml}${runsXml}</w:p>`;
}

function buildBookmarkStartXml(id: number, name: string): string {
  return `<w:bookmarkStart w:id="${id}" w:name="${escapeXml(name)}"/>`;
}

function buildBookmarkEndXml(id: number): string {
  return `<w:bookmarkEnd w:id="${id}"/>`;
}

function buildPageBreakXml(): string {
  return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
}

interface DocxTableCellSpec {
  text: string;
  bgHex?: string;
  textHex?: string;
  bold?: boolean;
  align?: 'left' | 'center' | 'right';
  sizePt?: number;
  widthTwips?: number;
  colSpan?: number;
  minHeightTwips?: number;
}

interface DocxTableOptions {
  borderHex?: string;
  vPadTwips?: number;
  hPadTwips?: number;
  repeatFirstRowHeader?: boolean;
}

function buildTableXml(rows: DocxTableCellSpec[][], colWidthsTwips: number[], borderHexOrOptions: string | DocxTableOptions = '475569'): string {
  const opts: DocxTableOptions = typeof borderHexOrOptions === 'string' ? { borderHex: borderHexOrOptions } : borderHexOrOptions;
  const borderHex = opts.borderHex ?? '475569';
  const vPad = opts.vPadTwips ?? 45;
  const hPad = opts.hPadTwips ?? 130;
  const repeatFirstRowHeader = opts.repeatFirstRowHeader ?? true;

  const totalWidthTwips = colWidthsTwips.reduce((a, b) => a + b, 0);
  const gridColsXml = colWidthsTwips.map((w) => `<w:gridCol w:w="${Math.max(400, Math.round(w))}"/>`).join('');

  const rowsXml = rows
    .map((row, rowIdx) => {
      const isHeader = repeatFirstRowHeader && rowIdx === 0;
      const rowMinHeight = row.reduce((acc, c) => Math.max(acc, c.minHeightTwips ?? 0), 0);
      const heightXml = rowMinHeight > 0 ? `<w:trHeight w:val="${Math.round(rowMinHeight)}" w:hRule="atLeast"/>` : '';
      const trPr = `<w:trPr>${isHeader ? '<w:tblHeader/>' : ''}<w:cantSplit/>${heightXml}</w:trPr>`;

      let colCursor = 0;
      const cellsXml = row
        .map((cell) => {
          const span = Math.max(1, cell.colSpan ?? 1);
          const spannedWidth = colWidthsTwips.slice(colCursor, colCursor + span).reduce((a, b) => a + b, 0);
          const width = cell.widthTwips ?? (spannedWidth || colWidthsTwips[colCursor] || 2000);
          colCursor += span;
          const gridSpanXml = span > 1 ? `<w:gridSpan w:val="${span}"/>` : '';
          const shdXml = cell.bgHex ? `<w:shd w:val="clear" w:color="auto" w:fill="${cell.bgHex.replace('#', '')}"/>` : '';
          const tcPrXml = `<w:tcPr><w:tcW w:w="${Math.max(400, Math.round(width))}" w:type="dxa"/>${gridSpanXml}${shdXml}<w:tcMar><w:top w:w="${vPad}" w:type="dxa"/><w:bottom w:w="${vPad}" w:type="dxa"/><w:left w:w="${hPad}" w:type="dxa"/><w:right w:w="${hPad}" w:type="dxa"/></w:tcMar><w:vAlign w:val="center"/></w:tcPr>`;
          const paraXml = buildParagraphXml({
            runs: [
              {
                text: cell.text,
                bold: cell.bold,
                color: cell.textHex || '1E293B',
                sizePt: cell.sizePt ?? 9.5,
              },
            ],
            align: cell.align || 'left',
            spaceAfterPt: 0,
            spaceBeforePt: 0,
            lineSpacing: 240,
          });
          return `<w:tc>${tcPrXml}${paraXml}</w:tc>`;
        })
        .join('');
      return `<w:tr>${trPr}${cellsXml}</w:tr>`;
    })
    .join('');

  return `<w:tbl>
    <w:tblPr>
      <w:tblW w:w="${Math.round(totalWidthTwips)}" w:type="dxa"/>
      <w:tblBorders>
        <w:top w:val="single" w:sz="6" w:space="0" w:color="${borderHex}"/>
        <w:left w:val="single" w:sz="6" w:space="0" w:color="${borderHex}"/>
        <w:bottom w:val="single" w:sz="6" w:space="0" w:color="${borderHex}"/>
        <w:right w:val="single" w:sz="6" w:space="0" w:color="${borderHex}"/>
        <w:insideH w:val="single" w:sz="4" w:space="0" w:color="${borderHex}"/>
        <w:insideV w:val="single" w:sz="4" w:space="0" w:color="${borderHex}"/>
      </w:tblBorders>
      <w:tblLayout w:type="fixed"/>
    </w:tblPr>
    <w:tblGrid>${gridColsXml}</w:tblGrid>
    ${rowsXml}
  </w:tbl>`;
}

function buildDocxStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>
        <w:sz w:val="20"/>
        <w:szCs w:val="20"/>
        <w:color w:val="1E293B"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr>
        <w:spacing w:after="100" w:line="260" w:lineRule="auto"/>
      </w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:qFormat/>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Title">
    <w:name w:val="Title"/>
    <w:basedOn w:val="Normal"/>
    <w:qFormat/>
    <w:pPr><w:jc w:val="center"/><w:spacing w:before="120" w:after="120"/></w:pPr>
    <w:rPr><w:b/><w:color w:val="${BLUE_HEX}"/><w:sz w:val="36"/><w:szCs w:val="36"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:qFormat/>
    <w:pPr><w:keepNext/><w:spacing w:before="280" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr>
    <w:rPr><w:b/><w:color w:val="${BLUE_HEX}"/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="heading 2"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:qFormat/>
    <w:pPr><w:keepNext/><w:spacing w:before="200" w:after="80"/><w:outlineLvl w:val="1"/></w:pPr>
    <w:rPr><w:b/><w:color w:val="${BLUE_HEX}"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading3">
    <w:name w:val="heading 3"/>
    <w:basedOn w:val="Normal"/>
    <w:next w:val="Normal"/>
    <w:qFormat/>
    <w:pPr><w:keepNext/><w:spacing w:before="140" w:after="60"/><w:outlineLvl w:val="2"/></w:pPr>
    <w:rPr><w:b/><w:color w:val="${BLUE_HEX}"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr>
  </w:style>
</w:styles>`;
}

function buildAuditHeaderXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:tbl>
    <w:tblPr>
      <w:tblW w:w="9000" w:type="dxa"/>
      <w:tblBorders>
        <w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:bottom w:val="single" w:sz="12" w:space="0" w:color="${GOLD_HEX}"/>
        <w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      </w:tblBorders>
      <w:tblLayout w:type="fixed"/>
    </w:tblPr>
    <w:tblGrid>
      <w:gridCol w:w="3000"/>
      <w:gridCol w:w="3400"/>
      <w:gridCol w:w="2600"/>
    </w:tblGrid>
    <w:tr>
      <w:tc>
        <w:tcPr><w:tcW w:w="3000" w:type="dxa"/><w:tcMar><w:bottom w:w="80" w:type="dxa"/></w:tcMar></w:tcPr>
        ${buildParagraphXml({ runs: [{ text: "DIRECTION DE L'AUDIT INTERNE", bold: true, color: MAROON_HEX, sizePt: 8.5 }], align: 'left', spaceBeforePt: 0, spaceAfterPt: 0 })}
      </w:tc>
      <w:tc>
        <w:tcPr><w:tcW w:w="3400" w:type="dxa"/><w:tcMar><w:bottom w:w="80" w:type="dxa"/></w:tcMar></w:tcPr>
        ${buildParagraphXml({ runs: [{ text: 'Logiciel automatisé E-audit pro 2.0', bold: true, color: MAROON_HEX, sizePt: 8.5 }], align: 'center', spaceBeforePt: 0, spaceAfterPt: 0 })}
      </w:tc>
      <w:tc>
        <w:tcPr><w:tcW w:w="2600" w:type="dxa"/><w:tcMar><w:bottom w:w="80" w:type="dxa"/></w:tcMar></w:tcPr>
        ${buildParagraphXml({ runs: [{ text: 'STRICTEMENT CONFIDENTIEL', bold: true, color: MAROON_HEX, sizePt: 8.5 }], align: 'right', spaceBeforePt: 0, spaceAfterPt: 0 })}
      </w:tc>
    </w:tr>
  </w:tbl>
  <w:p><w:pPr><w:spacing w:before="0" w:after="40"/></w:pPr></w:p>
</w:hdr>`;
}

function buildAuditFooterXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  ${buildParagraphXml({
    runs: [{ text: "Automatisez vos activités d'audit, risques et contrôles - Whatsapp : + 225 05 44 13 07 98", color: MAROON_HEX, sizePt: 8.5 }],
    align: 'right',
    spaceBeforePt: 4,
    spaceAfterPt: 0,
  })}
</w:ftr>`;
}

function buildDocxSettingsXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:updateFields w:val="true"/>
</w:settings>`;
}

interface PackDocxOptions {
  includeAuditHeaderFooter?: boolean;
}

async function packDocxBlob(bodyXml: string, landscape = false, options: PackDocxOptions = {}): Promise<Blob> {
  const includeAuditHeaderFooter = Boolean(options.includeAuditHeaderFooter);
  const pgSzXml = landscape ? '<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>' : '<w:pgSz w:w="11906" w:h="16838"/>';
  // Standard A4 margins: 2.5cm (1418 twips) left/right/bottom/top in portrait, 2.0cm (1134 twips) in landscape
  const lrMargin = landscape ? 1134 : 1418;
  const topMargin = includeAuditHeaderFooter && !landscape ? 1531 : landscape ? 1134 : 1418;
  const bottomMargin = landscape ? 1134 : 1418;
  const headerRefXml = includeAuditHeaderFooter ? '<w:headerReference w:type="default" r:id="rId2"/><w:footerReference w:type="default" r:id="rId3"/>' : '';

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${bodyXml}
    <w:sectPr>
      ${headerRefXml}
      ${pgSzXml}
      <w:pgMar w:top="${topMargin}" w:right="${lrMargin}" w:bottom="${bottomMargin}" w:left="${lrMargin}" w:header="680" w:footer="680" w:gutter="0"/>
      <w:cols w:space="708"/>
      <w:docGrid w:linePitch="360"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const extraContentTypes = includeAuditHeaderFooter ? `\n  <Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>\n  <Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>` : '';

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>${extraContentTypes}
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const extraDocRels = includeAuditHeaderFooter ? `\n  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>\n  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>` : '';

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${extraDocRels}
  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>
</Relationships>`;

  const zip = new JSZip();
  zip.file('[Content_Types].xml', contentTypesXml);
  zip.file('_rels/.rels', rootRelsXml);
  zip.file('word/document.xml', documentXml);
  zip.file('word/styles.xml', buildDocxStylesXml());
  zip.file('word/settings.xml', buildDocxSettingsXml());
  if (includeAuditHeaderFooter) {
    zip.file('word/header1.xml', buildAuditHeaderXml());
    zip.file('word/footer1.xml', buildAuditFooterXml());
  }
  zip.file('word/_rels/document.xml.rels', docRelsXml);

  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
}

function appendBulletOrTextParagraphs(blocks: string[], rawValue: string, allowBullets = true): void {
  const cleaned = normalizeBrToNewlines(rawValue);
  const lines = cleaned
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of lines) {
    let text = line;
    if (allowBullets) {
      if (/^[-•*]\s*/.test(text)) {
        text = `• ${text.replace(/^[-•*]\s*/, '').trim()}`;
      } else if (lines.length > 1) {
        text = `• ${text}`;
      }
    }
    blocks.push(
      buildParagraphXml({
        runs: [{ text, sizePt: 10.5, color: '1E293B' }],
        indentLeftCm: 0.4,
        spaceAfterPt: 4,
      })
    );
  }
}

function appendAuditSubSection(blocks: string[], title: string, content: string, asBullets = false, accentHex = BLUE_HEX): void {
  const cleaned = normalizeBrToNewlines(content);
  if (!cleaned) return;

  blocks.push(
    buildParagraphXml({
      runs: [{ text: title, bold: true, color: accentHex, sizePt: 11 }],
      spaceBeforePt: 8,
      spaceAfterPt: 3,
    })
  );

  if (asBullets) {
    appendBulletOrTextParagraphs(blocks, cleaned, true);
  } else {
    cleaned
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .forEach((line) => {
        blocks.push(
          buildParagraphXml({
            runs: [{ text: line, sizePt: 10.5, color: '1E293B' }],
            indentLeftCm: 0.4,
            spaceAfterPt: 4,
          })
        );
      });
  }
}

function buildCoverBannerXml(processusTitle: string): string {
  return `<w:tbl>
    <w:tblPr>
      <w:tblW w:w="9000" w:type="dxa"/>
      <w:tblBorders>
        <w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:bottom w:val="none" w:sz="0" w:space="0" w:color="auto"/>
        <w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>
      </w:tblBorders>
      <w:tblLayout w:type="fixed"/>
    </w:tblPr>
    <w:tblGrid><w:gridCol w:w="9000"/></w:tblGrid>
    <w:tr>
      <w:trPr><w:cantSplit/></w:trPr>
      <w:tc>
        <w:tcPr>
          <w:tcW w:w="9000" w:type="dxa"/>
          <w:shd w:val="clear" w:color="auto" w:fill="${MAROON_HEX}"/>
          <w:tcMar><w:top w:w="220" w:type="dxa"/><w:bottom w:w="220" w:type="dxa"/><w:left w:w="220" w:type="dxa"/><w:right w:w="220" w:type="dxa"/></w:tcMar>
          <w:vAlign w:val="center"/>
        </w:tcPr>
        ${buildParagraphXml({
          runs: [{ text: "RAPPORT D'AUDIT INTERNE", bold: true, color: GOLD_HEX, sizePt: 12 }],
          align: 'center',
          spaceBeforePt: 0,
          spaceAfterPt: 4,
        })}
        ${buildParagraphXml({
          runs: [{ text: 'Audit du processus :', color: 'FFFFFF', sizePt: 11.5 }],
          align: 'center',
          spaceBeforePt: 0,
          spaceAfterPt: 4,
        })}
        ${buildParagraphXml({
          runs: [{ text: processusTitle, bold: true, color: 'FFFFFF', sizePt: 19 }],
          align: 'center',
          spaceBeforePt: 0,
          spaceAfterPt: 0,
        })}
      </w:tc>
    </w:tr>
  </w:tbl>`;
}

function buildCoverSectionHeadingXml(title: string): string {
  return buildParagraphXml({
    runs: [{ text: title, bold: true, color: MAROON_HEX, sizePt: 9.5 }],
    spaceBeforePt: 7,
    spaceAfterPt: 2,
  });
}

function buildCoverTwoColTableXml(rows: Array<{ label: string; value: string; highlight?: boolean }>): string {
  const specs: DocxTableCellSpec[][] = rows.map((r) => [
    {
      text: r.label,
      bgHex: r.highlight ? ROSE_ACCENT_HEX : ROSE_LIGHT_HEX,
      textHex: MAROON_HEX,
      bold: true,
      sizePt: 9,
    },
    {
      text: r.value,
      bgHex: 'FFFFFF',
      textHex: '1E293B',
      sizePt: 9,
    },
  ]);
  return buildTableXml(specs, [2450, 6550], {
    borderHex: COVER_BORDER_HEX,
    vPadTwips: 25,
    hPadTwips: 110,
    repeatFirstRowHeader: false,
  });
}

function buildSommaireEntryParagraphXml(bookmarkName: string, label: string, estimatedPage: number): string {
  return `<w:p>
    <w:pPr>
      <w:tabs><w:tab w:val="right" w:leader="dot" w:pos="9000"/></w:tabs>
      <w:spacing w:before="50" w:after="70"/>
    </w:pPr>
    <w:hyperlink w:anchor="${escapeXml(bookmarkName)}" w:history="1">
      <w:r>
        <w:rPr>
          <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>
          <w:color w:val="1E293B"/>
          <w:sz w:val="21"/><w:szCs w:val="21"/>
        </w:rPr>
        <w:t xml:space="preserve">${escapeXml(label)}</w:t>
      </w:r>
      <w:r><w:tab/></w:r>
      <w:fldSimple w:instr="PAGEREF ${escapeXml(bookmarkName)} \\h">
        <w:r>
          <w:rPr>
            <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>
            <w:color w:val="1E293B"/>
            <w:sz w:val="21"/><w:szCs w:val="21"/>
          </w:rPr>
          <w:t>${estimatedPage}</w:t>
        </w:r>
      </w:fldSimple>
    </w:hyperlink>
  </w:p>`;
}

export async function buildAuditReportDocxBlob(payload: AuditReportExportPayload): Promise<{ blob: Blob; filename: string; count: number; etape: AuditReportStage }> {
  const headers = payload.headers || [];
  const rows = (payload.rows || []).filter((r) => Array.isArray(r) && r.some((cell) => String(cell ?? '').trim() !== ''));

  const etape: AuditReportStage = payload.etape === 'synthese_frap' || payload.etape === 'rapport_provisoire' || payload.etape === 'rapport_final' ? payload.etape : detectAuditStage(headers);

  const columnIndexes = mapAuditColumns(headers);
  const etapeLabels: Record<AuditReportStage, string> = {
    synthese_frap: 'Synthèse des FRAP',
    rapport_provisoire: 'Rapport Provisoire',
    rapport_final: 'Rapport Final',
  };

  const readField = (row: string[], key: string): string => {
    const idx = columnIndexes[key];
    return idx !== undefined && idx >= 0 && idx < row.length ? String(row[idx] ?? '').trim() : '';
  };

  const reference = (payload.reference || payload.meta?.reference || '').trim();
  const processusTitle = (payload.meta?.processus || payload.meta?.cycle || '').trim().toUpperCase() || 'PROCESSUS XXXXX';
  const refAndStatus = [reference, etapeLabels[etape]].filter(Boolean).join(' — ');
  const totalRecommandations = rows.reduce((acc, row) => {
    const rec = normalizeBrToNewlines(readField(row, 'recommandation'));
    if (!rec) return acc;
    const lines = rec
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    return acc + Math.max(lines.length, 1);
  }, 0);

  const blocks: string[] = [];

  // 1. Page de couverture standard (A1 + A2) — sans tableau récapitulatif initial
  blocks.push(buildCoverBannerXml(processusTitle));
  blocks.push(buildParagraphXml({ text: '', spaceBeforePt: 0, spaceAfterPt: 6 }));

  blocks.push(
    buildCoverTwoColTableXml([
      { label: 'Référence / Statut', value: refAndStatus },
      { label: "Date d'émission", value: new Date().toLocaleDateString('fr-FR') },
    ])
  );

  blocks.push(buildCoverSectionHeadingXml('PÉRIMÈTRE ET CADRE DE LA MISSION'));
  blocks.push(
    buildCoverTwoColTableXml([
      { label: 'Entités et sites audités', value: (payload.meta?.entite || '').trim() },
      { label: 'Période auditée', value: (payload.meta?.periode || '').trim() },
      { label: 'Cadre normatif', value: (payload.meta?.norme || '').trim() },
    ])
  );

  blocks.push(buildCoverSectionHeadingXml('ÉQUIPE ET DESTINATAIRES'));
  blocks.push(
    buildCoverTwoColTableXml([
      { label: 'Direction de la mission', value: '' },
      { label: 'Pour action', value: '' },
      { label: 'Pour information', value: '' },
    ])
  );

  blocks.push(buildCoverSectionHeadingXml("SYNTHÈSE DE L'OPINION"));
  blocks.push(
    buildCoverTwoColTableXml([
      { label: 'Assurance globale', value: '' },
      { label: 'Risque résiduel', value: '', highlight: true },
      { label: 'Maturité du contrôle', value: '' },
      { label: 'Impact financier cumulé', value: '' },
      { label: 'Conclusion', value: '' },
    ])
  );

  blocks.push(buildCoverSectionHeadingXml('CONSTATS ET RECOMMANDATIONS'));
  blocks.push(
    buildCoverTwoColTableXml([
      { label: `Constats FRAP (${rows.length})`, value: '' },
      { label: `Recommandations (${totalRecommandations})`, value: '' },
      { label: 'Acceptation des audités', value: '' },
    ])
  );

  blocks.push(buildCoverSectionHeadingXml('VISAS'));
  blocks.push(
    buildCoverTwoColTableXml([
      { label: "Directeur de l'audit interne", value: '' },
      { label: 'DAF (audité)', value: '' },
    ])
  );

  // 2. Sommaire lié aux anomalies (A3)
  blocks.push(buildPageBreakXml());
  blocks.push(
    buildParagraphXml({
      runs: [{ text: 'Sommaire', bold: true, color: MAROON_HEX, sizePt: 15 }],
      spaceBeforePt: 4,
      spaceAfterPt: 10,
    })
  );

  const findingEntries = rows.map((row, rowIdx) => {
    const no = readField(row, 'no') || String(rowIdx + 1);
    const intitule = readField(row, 'intitule') || `Constatation ${no}`;
    return {
      row,
      rowIdx,
      no,
      intitule,
      bookmarkName: `finding_${rowIdx + 1}`,
      bookmarkId: rowIdx + 1,
    };
  });

  findingEntries.forEach((entry) => {
    blocks.push(buildSommaireEntryParagraphXml(entry.bookmarkName, `${entry.no}.    ${entry.intitule}`, 3 + entry.rowIdx));
  });

  // 3. Corps du rapport : Liste détaillée des anomalies
  if (findingEntries.length > 0) {
    blocks.push(buildPageBreakXml());
  }

  function buildValidationAuditTableXml(commentaireAudite: string, commentaireAuditeur: string): string {
    const auditeText = normalizeBrToNewlines(commentaireAudite);
    const auditeurText = normalizeBrToNewlines(commentaireAuditeur);
    return buildTableXml(
      [
        [
          {
            text: "Validation des points d'audit",
            bgHex: MAROON_HEX,
            textHex: 'FFFFFF',
            bold: true,
            align: 'center',
            sizePt: 10,
            colSpan: 2,
          },
        ],
        [
          {
            text: 'Commentaire audité',
            bgHex: 'FFFFFF',
            textHex: '1E293B',
            bold: true,
            align: 'center',
            sizePt: 9.5,
          },
          {
            text: 'Commentaire auditeur',
            bgHex: 'FFFFFF',
            textHex: '1E293B',
            bold: true,
            align: 'center',
            sizePt: 9.5,
          },
        ],
        [
          {
            text: auditeText,
            bgHex: 'FFFFFF',
            textHex: '1E293B',
            sizePt: 9.5,
            minHeightTwips: 260,
          },
          {
            text: auditeurText,
            bgHex: 'FFFFFF',
            textHex: '1E293B',
            sizePt: 9.5,
            minHeightTwips: 260,
          },
        ],
      ],
      [4500, 4500],
      {
        borderHex: COVER_BORDER_HEX,
        vPadTwips: 35,
        hPadTwips: 120,
        repeatFirstRowHeader: true,
      }
    );
  }

  function splitActionLines(raw: string): string[] {
    return normalizeBrToNewlines(raw)
      .split('\n')
      .map((line) => line.replace(/^\s*(?:[-•*]|\d+[.)])\s*/, '').trim())
      .filter(Boolean);
  }

  function buildPlanActionTableXml(planAction: string, responsable: string, delai: string): string {
    const actionLines = splitActionLines(planAction);
    const respLines = splitActionLines(responsable);
    const delaiLines = splitActionLines(delai);

    const rowCount = Math.max(3, actionLines.length, respLines.length, delaiLines.length);
    const dataRows: DocxTableCellSpec[][] = Array.from({ length: rowCount }, (_, idx) => {
      const act = actionLines[idx] ?? '';
      const resp = respLines[idx] ?? (idx === 0 && respLines.length === 1 && actionLines.length > 1 ? respLines[0] : respLines.length === 1 && act ? respLines[0] : '');
      const del = delaiLines[idx] ?? (idx === 0 && delaiLines.length === 1 && actionLines.length > 1 ? delaiLines[0] : delaiLines.length === 1 && act ? delaiLines[0] : '');

      return [
        {
          text: String(idx + 1),
          bgHex: 'FFFFFF',
          textHex: '1E293B',
          bold: true,
          align: 'center',
          sizePt: 9.5,
          minHeightTwips: 180,
        },
        {
          text: act,
          bgHex: 'FFFFFF',
          textHex: '1E293B',
          sizePt: 9.5,
          minHeightTwips: 180,
        },
        {
          text: resp,
          bgHex: 'FFFFFF',
          textHex: '1E293B',
          sizePt: 9.5,
          minHeightTwips: 180,
        },
        {
          text: del,
          bgHex: 'FFFFFF',
          textHex: '1E293B',
          align: 'center',
          sizePt: 9.5,
          minHeightTwips: 180,
        },
      ];
    });

    return buildTableXml(
      [
        [
          {
            text: "Plan d'action",
            bgHex: MAROON_HEX,
            textHex: 'FFFFFF',
            bold: true,
            align: 'center',
            sizePt: 10,
            colSpan: 4,
          },
        ],
        [
          {
            text: 'no',
            bgHex: 'FFFFFF',
            textHex: '1E293B',
            bold: true,
            align: 'center',
            sizePt: 9.5,
          },
          {
            text: 'Actions',
            bgHex: 'FFFFFF',
            textHex: '1E293B',
            bold: true,
            align: 'center',
            sizePt: 9.5,
          },
          {
            text: 'Responsable',
            bgHex: 'FFFFFF',
            textHex: '1E293B',
            bold: true,
            align: 'center',
            sizePt: 9.5,
          },
          {
            text: 'Delai',
            bgHex: 'FFFFFF',
            textHex: '1E293B',
            bold: true,
            align: 'center',
            sizePt: 9.5,
          },
        ],
        ...dataRows,
      ],
      [650, 4650, 2300, 1400],
      {
        borderHex: COVER_BORDER_HEX,
        vPadTwips: 35,
        hPadTwips: 110,
        repeatFirstRowHeader: true,
      }
    );
  }

  findingEntries.forEach(({ row, rowIdx, no, intitule, bookmarkName, bookmarkId }) => {
    if (rowIdx > 0) {
      blocks.push(buildPageBreakXml());
    }

    blocks.push(
      `<w:p>
        <w:pPr><w:pStyle w:val="Heading1"/><w:spacing w:before="80" w:after="120"/></w:pPr>
        ${buildBookmarkStartXml(bookmarkId, bookmarkName)}
        <w:r>
          <w:rPr>
            <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>
            <w:b/><w:color w:val="${MAROON_HEX}"/><w:sz w:val="26"/><w:szCs w:val="26"/>
          </w:rPr>
          <w:t xml:space="preserve">${escapeXml(`${no}. ${intitule}`)}</w:t>
        </w:r>
        ${buildBookmarkEndXml(bookmarkId)}
      </w:p>`
    );

    appendAuditSubSection(blocks, 'Observation / Analyse', readField(row, 'observation'), false, MAROON_HEX);
    appendAuditSubSection(blocks, 'Constat', readField(row, 'constat'), false, MAROON_HEX);
    appendAuditSubSection(blocks, 'Risque(s) / Incidence(s)', readField(row, 'risque'), true, MAROON_HEX);
    appendAuditSubSection(blocks, 'Recommandation', readField(row, 'recommandation'), true, MAROON_HEX);

    const commentaireAudite = readField(row, 'commentaire_audite');
    const commentaireAuditeur = readField(row, 'commentaire_auditeur');
    const planAction = readField(row, 'plan_action');
    const responsable = readField(row, 'responsable');
    const delai = readField(row, 'delai');

    if (etape === 'rapport_provisoire' || etape === 'rapport_final') {
      blocks.push(buildParagraphXml({ text: '', spaceBeforePt: 6, spaceAfterPt: 2 }));
      blocks.push(buildValidationAuditTableXml(commentaireAudite, commentaireAuditeur));
    }

    if (etape === 'rapport_final') {
      blocks.push(buildParagraphXml({ text: '', spaceBeforePt: 8, spaceAfterPt: 2 }));
      blocks.push(buildPlanActionTableXml(planAction, responsable, delai));
    }
  });

  const blob = await packDocxBlob(blocks.join('\n'), false, { includeAuditHeaderFooter: true });
  const timestamp = new Date().toISOString().slice(0, 19).replace(/[:]/g, '-');
  const refSuffix = reference ? `_${sanitizeFilenameSegment(reference)}` : '';
  const filename = payload.filename || `rapport_audit_${etape}${refSuffix}_${timestamp}.docx`;

  if (payload.download !== false) {
    downloadBlob(blob, filename);
  }

  return {
    blob,
    filename,
    count: rows.length,
    etape,
  };
}

export async function exportAuditReportDocx(payload: AuditReportExportPayload): Promise<{ filename: string; count: number; etape: AuditReportStage }> {
  const { filename, count, etape } = await buildAuditReportDocxBlob({ ...payload, download: true });
  return { filename, count, etape };
}

export async function buildFrapIndividuelleDocxBlob(payload: FrapIndividuelleExportPayload): Promise<{ blob: Blob; filename: string; sectionsCount: number }> {
  const metadata: { reference: string; etape: string; norme: string; methode: string } = {
    reference: (payload.reference || '').trim(),
    etape: (payload.etape || 'FRAP').trim(),
    norme: (payload.norme || '').trim(),
    methode: (payload.methode || '').trim(),
  };

  const sectionOrder: Array<{ key: string; title: string; asBullets: boolean }> = [
    { key: 'intitule', title: 'INTITULÉ', asBullets: false },
    { key: 'observation', title: 'OBSERVATION / ANALYSE', asBullets: false },
    { key: 'constat', title: 'CONSTAT', asBullets: false },
    { key: 'risque', title: 'RISQUE(S) / INCIDENCE(S)', asBullets: true },
    { key: 'recommandation', title: 'RECOMMANDATION', asBullets: true },
    { key: 'commentaire_audite', title: "COMMENTAIRE DE L'AUDITÉ", asBullets: false },
    { key: 'commentaire_auditeur', title: "COMMENTAIRE DE L'AUDITEUR", asBullets: false },
    { key: 'plan_action', title: "PLAN D'ACTION", asBullets: false },
  ];

  const groupedSections: Record<string, string[]> = {};
  const extraSections: Array<{ title: string; content: string }> = [];

  for (const tbl of payload.tables || []) {
    const h = stripAccentsAndNormalize(tbl.header);
    const c = normalizeBrToNewlines(tbl.content);
    if (!c) continue;

    if (h.includes('reference') || h === 'ref') {
      if (!metadata.reference) metadata.reference = c;
    } else if (h.includes('etape') || h.includes('mission')) {
      metadata.etape = c;
    } else if (h.includes('norme')) {
      if (!metadata.norme) metadata.norme = c;
    } else if (h.includes('methode')) {
      if (!metadata.methode) metadata.methode = c;
    } else if (h.includes('intitul') || h.includes('titre')) {
      (groupedSections.intitule ||= []).push(c);
    } else if (h.includes('observation') || h.includes('analyse')) {
      (groupedSections.observation ||= []).push(c);
    } else if (h.includes('constat') || h.includes('anomalie')) {
      (groupedSections.constat ||= []).push(c);
    } else if (h.includes('risque') || h.includes('incidence')) {
      (groupedSections.risque ||= []).push(c);
    } else if (h.includes('recomm') || h.includes('preconis')) {
      (groupedSections.recommandation ||= []).push(c);
    } else if (h.includes('commentaire') && h.includes('audit')) {
      if (h.includes('auditeur')) (groupedSections.commentaire_auditeur ||= []).push(c);
      else (groupedSections.commentaire_audite ||= []).push(c);
    } else if (h.includes('plan') && h.includes('action')) {
      (groupedSections.plan_action ||= []).push(c);
    } else {
      extraSections.push({ title: tbl.header.toUpperCase(), content: c });
    }
  }

  const blocks: string[] = [];
  blocks.push(
    buildParagraphXml({
      style: 'Title',
      runs: [{ text: "FICHE DE RÉVÉLATION ET D'ANALYSE DE PROBLÈME", bold: true, color: BLUE_HEX, sizePt: 15 }],
      align: 'center',
      spaceAfterPt: 4,
    })
  );
  blocks.push(
    buildParagraphXml({
      runs: [{ text: 'FRAP', bold: true, color: BLUE_HEX, sizePt: 13 }],
      align: 'center',
      spaceAfterPt: 10,
    })
  );

  const metaItems: Array<[string, string]> = [
    ['Référence', metadata.reference],
    ['Étape de mission', metadata.etape],
    ['Norme', metadata.norme],
    ['Méthode', metadata.methode],
  ].filter((pair): pair is [string, string] => Boolean(pair[1]));

  if (metaItems.length > 0) {
    const metaTableRows: DocxTableCellSpec[][] = metaItems.map(([label, val]) => [
      { text: label, bgHex: BLUE_HEX, textHex: 'FFFFFF', bold: true, sizePt: 10 },
      { text: val, sizePt: 10 },
    ]);
    blocks.push(buildTableXml(metaTableRows, [2600, 6400], '64748B'));
    blocks.push(buildParagraphXml({ text: '', spaceAfterPt: 10 }));
  }

  let sectionsCount = 0;
  for (const spec of sectionOrder) {
    const contents = groupedSections[spec.key];
    if (!contents || contents.length === 0) continue;
    sectionsCount += contents.length;
    blocks.push(
      buildParagraphXml({
        style: 'Heading2',
        runs: [{ text: spec.title, bold: true, color: BLUE_HEX, sizePt: 12 }],
        spaceBeforePt: 10,
        spaceAfterPt: 4,
      })
    );
    contents.forEach((item) => {
      if (spec.key === 'intitule') {
        blocks.push(
          buildParagraphXml({
            runs: [{ text: item, bold: true, sizePt: 11, color: '1E293B' }],
            indentLeftCm: 0.5,
            spaceAfterPt: 6,
          })
        );
      } else {
        appendBulletOrTextParagraphs(blocks, item, spec.asBullets);
      }
    });
  }

  for (const extra of extraSections) {
    sectionsCount += 1;
    blocks.push(
      buildParagraphXml({
        style: 'Heading2',
        runs: [{ text: extra.title, bold: true, color: BLUE_HEX, sizePt: 12 }],
        spaceBeforePt: 10,
        spaceAfterPt: 4,
      })
    );
    appendBulletOrTextParagraphs(blocks, extra.content, false);
  }

  const blob = await packDocxBlob(blocks.join('\n'), false);
  const timestamp = new Date().toISOString().slice(0, 19).replace(/[:]/g, '-');
  const safeRef = sanitizeFilenameSegment(metadata.reference || 'export');
  const filename = payload.filename || `frap_${safeRef}_${timestamp}.docx`;

  if (payload.download !== false) {
    downloadBlob(blob, filename);
  }

  return {
    blob,
    filename,
    sectionsCount,
  };
}

export async function exportFrapIndividuelleDocx(payload: FrapIndividuelleExportPayload): Promise<{ filename: string; sectionsCount: number }> {
  const { filename, sectionsCount } = await buildFrapIndividuelleDocxBlob({ ...payload, download: true });
  return { filename, sectionsCount };
}

export async function buildWordTablesDocxBlob(payload: WordTablesDocxPayload): Promise<{ blob: Blob; filename: string; tableCount: number }> {
  const tables = (payload.tables || []).filter((t) => (t.headers?.length || 0) > 0 || (t.rows?.length || 0) > 0);
  const maxCols = tables.reduce((acc, t) => Math.max(acc, t.headers?.length || 0, ...(t.rows || []).map((r) => r.length)), 1);
  const landscape = maxCols >= 5;
  const usableTwips = landscape ? 14400 : 9000;

  const blocks: string[] = [];

  tables.forEach((tbl, tIdx) => {
    if (tIdx > 0) {
      blocks.push(buildParagraphXml({ text: '', spaceAfterPt: 8 }));
    }
    const headers = tbl.headers || [];
    const rows = tbl.rows || [];
    const numCols = Math.max(headers.length, ...rows.map((r) => r.length), 1);
    const riskCols = detectRiskColumns(headers);

    const weights = Array.from({ length: numCols }, (_, ci) => {
      let maxLen = headers[ci] ? headers[ci].length : 5;
      rows.forEach((r) => {
        if (r[ci]) maxLen = Math.max(maxLen, String(r[ci]).length);
      });
      return Math.min(Math.max(maxLen, 6), 45);
    });
    const totalWeight = weights.reduce((a, b) => a + b, 0) || numCols;
    const colWidthsTwips = weights.map((w) => Math.max(700, Math.round((usableTwips * w) / totalWeight)));

    const tableSpec: DocxTableCellSpec[][] = [];
    if (headers.length > 0) {
      tableSpec.push(
        Array.from({ length: numCols }, (_, ci) => ({
          text: String(headers[ci] ?? ''),
          bgHex: BURGUNDY_HEX,
          textHex: 'FFFFFF',
          bold: true,
          align: 'center',
          sizePt: 10,
        }))
      );
    }

    rows.forEach((row) => {
      tableSpec.push(
        Array.from({ length: numCols }, (_, ci) => {
          const val = String(row[ci] ?? '');
          const risk = riskCols.has(ci) ? normalizeRiskLevel(val) : null;
          if (risk) {
            return {
              text: val,
              bgHex: RISK_COLORS[risk].bg,
              textHex: RISK_COLORS[risk].text,
              bold: true,
              align: 'center',
              sizePt: 9,
            };
          }
          return {
            text: val,
            sizePt: 9,
          };
        })
      );
    });

    blocks.push(buildTableXml(tableSpec, colWidthsTwips, '334155'));
  });

  const blob = await packDocxBlob(blocks.join('\n'), landscape);
  const timestamp = new Date().toISOString().slice(0, 19).replace(/[:]/g, '-');
  const filename = payload.filename || `claraverse_template_${timestamp}.docx`;

  if (payload.download !== false) {
    downloadBlob(blob, filename);
  }

  return {
    blob,
    filename,
    tableCount: tables.length,
  };
}
