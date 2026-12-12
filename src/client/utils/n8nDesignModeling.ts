import type { ParsedBaseTable } from './missionStepsFormatData';
import type { N8nDesignBlock, N8nDesignModelingMode, N8nDesignStepConfig, TableCellStyle, TableHeaderCell } from '../types/tableDesign';
import { computeAutoVerticalBodyMerges, isIndexHeader, resolveCellVisualStyle } from './tableDesignModeling';

export const N8N_MODELISATION_WEBHOOK_URL = 'https://2dl3ntnj.rpcld.co/webhook/modelisation_designer';

export interface N8nDesignModeInfo {
  id: N8nDesignModelingMode;
  label: string;
  tag: string;
  shortDesc: string;
  workflowLabel: string;
}

export const N8N_DESIGN_MODES: N8nDesignModeInfo[] = [
  {
    id: 'auto',
    label: 'Mode auto',
    tag: '[Mode auto]',
    shortDesc: 'Les modélisations design sont générées et complétées automatiquement par le workflow n8n à partir des tables sources.',
    workflowLabel: '[Mode auto]',
  },
  {
    id: 'manuel',
    label: 'Mode manuel',
    tag: '[Mode manuel]',
    shortDesc: 'Blocs vierges à configurer manuellement ([Niveau 1] à [Niveau 3] et colonnes couvertes) avant exécution dans le workflow n8n.',
    workflowLabel: '[Mode manuel]',
  },
  {
    id: 'intelligent',
    label: 'Mode intelligent',
    tag: '[Mode intelligent]',
    shortDesc: 'Pré-structuration intelligente par analyse des colonnes d’audit avec personnalisation des niveaux et enrichissement n8n.',
    workflowLabel: '[Mode intelligent]',
  },
  {
    id: 'librairie',
    label: 'Mode librairie',
    tag: '[Mode librairie]',
    shortDesc: 'Permet d’intégrer des blocs standards issus de la librairie E-audit ([Modélisation design]) dans la structure en cours.',
    workflowLabel: '[Mode librairie]',
  },
];

export interface DesignLibraryBlockItem {
  libraryId: string;
  category: 'Programme de travail' | 'Cartographie des risques' | 'Contrôle interne';
  block: Omit<N8nDesignBlock, 'id'>;
}

export const DESIGN_LIBRARY_BLOCKS: DesignLibraryBlockItem[] = [
  {
    libraryId: 'lib-cadrage',
    category: 'Programme de travail',
    block: {
      title: 'Design 1 - Cadrage',
      niveau1: 'Cadrage',
      niveau2: ['Sous-processus', 'Tâche clé'],
      niveau3: {},
      colonnesCouvertes: ['Sous-processus', 'Tâche clé'],
      librarySourceId: 'lib-cadrage',
    },
  },
  {
    libraryId: 'lib-logique-controle',
    category: 'Programme de travail',
    block: {
      title: 'Design 2 - Logique de contrôle',
      niveau1: 'Logique de contrôle',
      niveau2: ['Risque et assertion', 'Contrôle clé'],
      niveau3: {
        'Risque et assertion': ['Risque', 'Assertion', 'Criticité brute'],
        'Contrôle clé': ['Objectif de contrôle', 'Point de contrôle'],
      },
      colonnesCouvertes: ['Risque', 'Assertion', 'Criticité brute', 'Objectif de contrôle', 'Point de contrôle'],
      librarySourceId: 'lib-logique-controle',
    },
  },
  {
    libraryId: 'lib-execution-test',
    category: 'Programme de travail',
    block: {
      title: 'Design 3 - Exécution du test',
      niveau1: 'Exécution du test',
      niveau2: ['Procédure', 'Preuves'],
      niveau3: {
        Procédure: ['Contrôle audit', 'Nature du test', 'Échantillon'],
        Preuves: ['Document', 'X-Ref'],
      },
      colonnesCouvertes: ['Contrôle audit', 'Nature du test', 'Échantillon', 'Document', 'X-Ref'],
      librarySourceId: 'lib-execution-test',
    },
  },
  {
    libraryId: 'lib-planification-resp',
    category: 'Programme de travail',
    block: {
      title: 'Design 4 - Planification et responsabilité',
      niveau1: 'Planification et responsabilité',
      niveau2: ['Responsabilité', 'Planification'],
      niveau3: {
        Responsabilité: ['Propriétaire du contrôle', 'Périodicité'],
        Planification: ['Priorité', 'Conclusion'],
      },
      colonnesCouvertes: ['Propriétaire du contrôle', 'Périodicité', 'Priorité', 'Conclusion'],
      librarySourceId: 'lib-planification-resp',
    },
  },
  {
    libraryId: 'lib-carto-cycle',
    category: 'Cartographie des risques',
    block: {
      title: 'Design 1 - Cycle par sous-processus',
      niveau1: 'Cycle par sous-processus',
      niveau2: ['Cycle', 'Processus', 'Sous-processus', 'Tâche clé', 'Opérationnel', 'Document'],
      niveau3: {},
      colonnesCouvertes: ['Cycle', 'Processus', 'Sous-processus', 'Tâche clé', 'Opérationnel', 'Document'],
      librarySourceId: 'lib-carto-cycle',
    },
  },
  {
    libraryId: 'lib-carto-criticite',
    category: 'Cartographie des risques',
    block: {
      title: 'Design 2 - Évaluation des risques par criticité',
      niveau1: 'Évaluation des risques par criticité',
      niveau2: ['Probabilité', 'Impact', 'Criticité brute'],
      niveau3: {},
      colonnesCouvertes: ['Probabilité', 'Impact', 'Criticité brute'],
      librarySourceId: 'lib-carto-criticite',
    },
  },
  {
    libraryId: 'lib-echelon-maitrise',
    category: 'Contrôle interne',
    block: {
      title: 'Design 3 - Dispositif de maîtrise des risques',
      niveau1: 'Dispositif de maîtrise des risques',
      niveau2: ['1er échelon : auto-contrôle / contrôle hiérarchique', '2e échelon : contrôle permanent / audit interne'],
      niveau3: {},
      colonnesCouvertes: ['1er échelon : auto-contrôle / contrôle hiérarchique', '2e échelon : contrôle permanent / audit interne'],
      librarySourceId: 'lib-echelon-maitrise',
    },
  },
];

function norm(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function createDesignBlockId(prefix = 'blk'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function cloneDesignBlock(block: Omit<N8nDesignBlock, 'id'> | N8nDesignBlock, newTitle?: string): N8nDesignBlock {
  const clonedN3: Record<string, string[]> = {};
  Object.entries(block.niveau3 || {}).forEach(([k, v]) => {
    clonedN3[k] = Array.isArray(v) ? [...v] : [];
  });
  return {
    id: createDesignBlockId('blk'),
    title: newTitle ?? block.title,
    niveau1: block.niveau1 || '',
    niveau2: Array.isArray(block.niveau2) ? [...block.niveau2] : [],
    niveau3: clonedN3,
    colonnesCouvertes: Array.isArray(block.colonnesCouvertes) ? [...block.colonnesCouvertes] : [],
    librarySourceId: block.librarySourceId,
  };
}

export function buildStarterDesignBlocks(mode: N8nDesignModelingMode, tables: ParsedBaseTable[], stepLabel: string): N8nDesignBlock[] {
  if (mode === 'manuel') {
    return [1, 2, 3].map((idx) => ({
      id: createDesignBlockId(`manual-${idx}`),
      title: `Design ${idx} - Bloc personnalisé ${idx}`,
      niveau1: '',
      niveau2: [],
      niveau3: {},
      colonnesCouvertes: [],
    }));
  }

  const targetTable = tables.find((t, idx) => idx > 0 && t.headers.length >= 3) || tables.find((t) => t.headers.length >= 3) || tables[1] || tables[0];

  const nonIndexCols = (targetTable?.headers || []).filter((h) => !isIndexHeader(h));
  const stepNorm = norm(stepLabel);

  if (targetTable && Array.isArray(targetTable.headerRows) && targetTable.headerRows.length > 1) {
    const reconstructed = extractDesignBlocksFromHeaderRows(targetTable);
    if (reconstructed.length >= 3) {
      return reconstructed;
    }
  }

  if (mode === 'librairie' || stepNorm.includes('programme') || stepNorm.includes('caisse') || stepNorm.includes('controle')) {
    return DESIGN_LIBRARY_BLOCKS.slice(0, 3).map((item) => cloneDesignBlock(item.block));
  }

  if (nonIndexCols.length >= 3) {
    const n = nonIndexCols.length;
    const cut1 = Math.max(1, Math.ceil(n / 3));
    const cut2 = Math.max(cut1 + 1, Math.ceil((2 * n) / 3));
    const grp1 = nonIndexCols.slice(0, cut1);
    const grp2 = nonIndexCols.slice(cut1, cut2);
    const grp3 = nonIndexCols.slice(cut2);

    return [
      {
        id: createDesignBlockId('b1'),
        title: 'Design 1 - Cadrage',
        niveau1: 'Cadrage',
        niveau2: [...grp1],
        niveau3: {},
        colonnesCouvertes: [...grp1],
      },
      {
        id: createDesignBlockId('b2'),
        title: 'Design 2 - Logique de contrôle',
        niveau1: 'Logique de contrôle',
        niveau2: grp2.length >= 2 ? ['Risque et assertion', 'Contrôle clé'] : [...grp2],
        niveau3:
          grp2.length >= 2
            ? {
                'Risque et assertion': grp2.slice(0, Math.ceil(grp2.length / 2)),
                'Contrôle clé': grp2.slice(Math.ceil(grp2.length / 2)),
              }
            : {},
        colonnesCouvertes: [...grp2],
      },
      {
        id: createDesignBlockId('b3'),
        title: 'Design 3 - Exécution du test & Suivi',
        niveau1: 'Exécution du test',
        niveau2: grp3.length >= 2 ? ['Procédure', 'Preuves et conclusion'] : [...grp3],
        niveau3:
          grp3.length >= 2
            ? {
                Procédure: grp3.slice(0, Math.ceil(grp3.length / 2)),
                'Preuves et conclusion': grp3.slice(Math.ceil(grp3.length / 2)),
              }
            : {},
        colonnesCouvertes: [...grp3],
      },
    ];
  }

  return DESIGN_LIBRARY_BLOCKS.slice(0, 3).map((item) => cloneDesignBlock(item.block));
}

export function extractDesignBlocksFromHeaderRows(table: ParsedBaseTable): N8nDesignBlock[] {
  if (!Array.isArray(table.headerRows) || table.headerRows.length < 2) {
    return [];
  }
  const rows = table.headerRows;
  const leafHeaders = table.headers || [];
  const blocks: N8nDesignBlock[] = [];

  rows[0].forEach((cell0, idx) => {
    const cSpan = cell0.colSpan || 1;
    const rSpan = cell0.rowSpan || 1;
    if (cSpan === 1 && rSpan >= rows.length && isIndexHeader(cell0.label)) {
      return;
    }
    const startCol = cell0.colIndex;
    const endCol = startCol + cSpan;
    const covered = leafHeaders.slice(startCol, endCol);

    if (rows.length === 2) {
      blocks.push({
        id: createDesignBlockId(`hdr-${idx}`),
        title: `Design ${blocks.length + 1} - ${cell0.label}`,
        niveau1: cell0.label,
        niveau2: covered,
        niveau3: {},
        colonnesCouvertes: covered,
      });
      return;
    }

    const row1Cells = rows[1].filter((c) => c.colIndex >= startCol && c.colIndex < endCol);
    const niveau2Labels = row1Cells.map((c) => c.label);
    const niveau3Map: Record<string, string[]> = {};
    let hasLevel3Children = false;

    row1Cells.forEach((c1) => {
      const span1 = c1.colSpan || 1;
      if ((c1.rowSpan || 1) === 1) {
        const subCols = leafHeaders.slice(c1.colIndex, c1.colIndex + span1);
        if (subCols.length > 0) {
          niveau3Map[c1.label] = subCols;
          hasLevel3Children = true;
        }
      }
    });

    blocks.push({
      id: createDesignBlockId(`hdr-${idx}`),
      title: `Design ${blocks.length + 1} - ${cell0.label}`,
      niveau1: cell0.label,
      niveau2: niveau2Labels,
      niveau3: hasLevel3Children ? niveau3Map : {},
      colonnesCouvertes: covered,
    });
  });

  return blocks;
}

const STORAGE_KEY_PREFIX = 'eaudit_n8n_design_config_v1_';

export function loadSavedN8nDesignConfig(nodeId: string, fallbackStepLabel: string, tables: ParsedBaseTable[]): N8nDesignStepConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_KEY_PREFIX}${nodeId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as N8nDesignStepConfig;
    if (!parsed || !Array.isArray(parsed.blocks)) return null;
    return {
      stepTitle: parsed.stepTitle || `Etape mission - ${fallbackStepLabel}`,
      mode: parsed.mode || 'auto',
      nbLignes: Number.isFinite(parsed.nbLignes) && parsed.nbLignes > 0 ? parsed.nbLignes : 20,
      blocks: parsed.blocks,
      updatedAt: parsed.updatedAt || Date.now(),
    };
  } catch {
    void tables;
    return null;
  }
}

export function saveN8nDesignConfig(nodeId: string, config: N8nDesignStepConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${STORAGE_KEY_PREFIX}${nodeId}`,
      JSON.stringify({
        ...config,
        updatedAt: Date.now(),
      })
    );
  } catch {
    // ignore quota errors
  }
}

export function serializeTablesToN8nContextJson(stepTitle: string, tables: ParsedBaseTable[]): Record<string, unknown[]> {
  const cleanTitle = stepTitle.trim() || 'Etape mission';
  const rootKey = cleanTitle.toLowerCase().startsWith('etape mission') ? cleanTitle : `Etape mission - ${cleanTitle}`;

  const tableEntries: unknown[] = tables.map((tbl, idx) => {
    const tblKey = `table ${idx + 1}`;
    const headers = tbl.headers || [];
    const rows = tbl.rows || [];

    const isKeyValueMeta = idx === 0 && headers.length === 2 && norm(headers[0]) === 'rubrique' && norm(headers[1]) === 'description';

    if (isKeyValueMeta) {
      const obj: Record<string, string> = {};
      rows.forEach((r) => {
        const k = (r[0] || '').trim();
        if (k) {
          obj[k] = (r[1] || '').trim();
        }
      });
      return { [tblKey]: obj };
    }

    const rowObjects = rows.map((r, rIdx) => {
      const obj: Record<string, string | number> = {};
      headers.forEach((h, cIdx) => {
        const keyName = h.trim() || `Colonne ${cIdx + 1}`;
        const rawVal = (r[cIdx] ?? '').trim();
        if (cIdx === 0 && isIndexHeader(keyName) && /^\d+$/.test(rawVal)) {
          obj[keyName] = Number.parseInt(rawVal, 10);
        } else {
          obj[keyName] = rawVal || (cIdx === 0 && isIndexHeader(keyName) ? rIdx + 1 : '');
        }
      });
      return obj;
    });

    return { [tblKey]: rowObjects };
  });

  return {
    [rootKey]: tableEntries,
  };
}

export function serializeBlocksToModelisationDesignObject(blocks: N8nDesignBlock[]): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = {};
  blocks.forEach((blk, idx) => {
    const key = blk.title.trim() || `Design ${idx + 1} - ${blk.niveau1 || `Bloc ${idx + 1}`}`;
    const entry: Record<string, unknown> = {
      '[Niveau 1]': blk.niveau1.trim() || key,
      '[Niveau 2]': blk.niveau2.filter(Boolean),
    };
    const n3Keys = Object.keys(blk.niveau3 || {}).filter((k) => Array.isArray(blk.niveau3[k]) && blk.niveau3[k].length > 0);
    if (n3Keys.length > 0) {
      const n3Clean: Record<string, string[]> = {};
      n3Keys.forEach((k) => {
        n3Clean[k] = blk.niveau3[k].filter(Boolean);
      });
      entry['[Niveau 3]'] = n3Clean;
    }
    const covered = blk.colonnesCouvertes && blk.colonnesCouvertes.length > 0 ? blk.colonnesCouvertes.filter(Boolean) : n3Keys.length > 0 ? n3Keys.flatMap((k) => blk.niveau3[k].filter(Boolean)) : blk.niveau2.filter(Boolean);
    entry['Colonnes couvertes'] = covered;
    out[key] = entry;
  });
  return out;
}

export function buildN8nUserMessagePayload(options: { stepTitle: string; mode: N8nDesignModelingMode; blocks: N8nDesignBlock[]; tables: ParsedBaseTable[]; nbLignes?: number; nodeId?: string; client?: string }): {
  userMessage: string;
  contextJson: Record<string, unknown[]>;
  designObject: Record<string, Record<string, unknown>>;
  payload: Record<string, unknown>;
} {
  const modeMeta = N8N_DESIGN_MODES.find((m) => m.id === options.mode) || N8N_DESIGN_MODES[0];
  const nbLignes = options.nbLignes && options.nbLignes > 0 ? options.nbLignes : 20;
  const contextJson = serializeTablesToN8nContextJson(options.stepTitle, options.tables);
  const designObject = serializeBlocksToModelisationDesignObject(options.blocks);

  const blocksSummaryLines = options.blocks
    .map((blk, i) => {
      const n1 = blk.niveau1 || blk.title || `Bloc ${i + 1}`;
      const n2 = blk.niveau2.join(', ') || '—';
      const n3Entries = Object.entries(blk.niveau3 || {})
        .filter(([, cols]) => cols.length > 0)
        .map(([k, cols]) => `${k}: [${cols.join(', ')}]`)
        .join(' ; ');
      return `  - ${blk.title || `Design ${i + 1}`} : [Niveau 1] = ${n1} | [Niveau 2] = ${n2}${n3Entries ? ` | [Niveau 3] = ${n3Entries}` : ''} | Colonnes couvertes = [${blk.colonnesCouvertes.join(', ')}]`;
    })
    .join('\n');

  const userMessage = [`[Command] = Voir [Contexte]`, `[Processus] = Voir [Contexte] (${options.stepTitle})`, `Mode [Modelisation design] = ${options.mode === 'librairie' ? 'Mode librairie' : modeMeta.label}`, `[Modele] = Voir [Contexte]`, `[Mode de [Modelisation design]] = ${modeMeta.workflowLabel}`, `[Modélisation design] = ${JSON.stringify(designObject, null, 2)}`, blocksSummaryLines ? `[Détail des blocs [Modélisation design]] :\n${blocksSummaryLines}` : '', `[Contexte] = ${JSON.stringify(contextJson, null, 2)}`, `[Nb de lignes] = ${nbLignes}`].filter(Boolean).join('\n');

  const payload = {
    user_message: userMessage,
    chatInput: userMessage,
    command: 'Voir [Contexte]',
    processus: options.stepTitle,
    mode: options.mode,
    modeLabel: modeMeta.workflowLabel,
    stepTitle: options.stepTitle,
    nodeId: options.nodeId,
    client: options.client,
    nbLignes,
    '[Modélisation design]': designObject,
    '[Contexte]': contextJson,
    blocks: options.blocks,
  };

  return {
    userMessage,
    contextJson,
    designObject,
    payload,
  };
}

function getEffectiveBlockLeafColumns(block: N8nDesignBlock): string[] {
  if (block.colonnesCouvertes && block.colonnesCouvertes.length > 0) {
    return block.colonnesCouvertes.filter(Boolean);
  }
  const n3Entries = Object.values(block.niveau3 || {})
    .flat()
    .filter(Boolean);
  if (n3Entries.length > 0) return n3Entries;
  return (block.niveau2 || []).filter(Boolean);
}

export function applyDesignBlocksToTable(table: ParsedBaseTable, blocks: N8nDesignBlock[], tableIdx: number): ParsedBaseTable {
  const baseHeaders = Array.isArray(table.headers) && table.headers.length > 0 ? [...table.headers] : ['Information'];
  const baseRows = Array.isArray(table.rows) ? table.rows : [];

  const isRubriqueTable = baseHeaders.length <= 2 && norm(baseHeaders[0]) === 'rubrique';

  if (isRubriqueTable || (tableIdx === 0 && baseHeaders.length <= 2) || baseHeaders.length < 3) {
    return {
      ...table,
      designMode: 'with-design',
    };
  }

  const activeBlocks = blocks.filter((b) => (b.niveau1 || '').trim().length > 0 && getEffectiveBlockLeafColumns(b).length > 0);
  if (activeBlocks.length === 0) {
    return {
      ...table,
      designMode: 'with-design',
    };
  }

  const usedColIndices = new Set<number>();
  const leadingIndexCols: number[] = [];
  baseHeaders.forEach((h, cIdx) => {
    if (isIndexHeader(h) && cIdx === 0) {
      leadingIndexCols.push(cIdx);
      usedColIndices.add(cIdx);
    }
  });

  const findMatchingColIndex = (label: string): number => {
    const target = norm(label);
    if (!target) return -1;
    for (let i = 0; i < baseHeaders.length; i++) {
      if (!usedColIndices.has(i) && norm(baseHeaders[i]) === target) return i;
    }
    for (let i = 0; i < baseHeaders.length; i++) {
      if (usedColIndices.has(i)) continue;
      const hn = norm(baseHeaders[i]);
      if (hn.includes(target) || target.includes(hn)) return i;
    }
    return -1;
  };

  interface ResolvedBlockPlan {
    block: N8nDesignBlock;
    hasLevel3: boolean;
    colIndices: number[];
    colLabels: string[];
    level2Groups: Array<{
      label: string;
      leafColIndices: number[];
      leafLabels: string[];
    }>;
  }

  const plans: ResolvedBlockPlan[] = [];

  for (const blk of activeBlocks) {
    const n3Keys = Object.keys(blk.niveau3 || {}).filter((k) => Array.isArray(blk.niveau3[k]) && blk.niveau3[k].length > 0);
    const hasLevel3 = n3Keys.length > 0;
    const blockColIndices: number[] = [];
    const blockColLabels: string[] = [];
    const level2Groups: ResolvedBlockPlan['level2Groups'] = [];

    if (hasLevel3) {
      const l2List = blk.niveau2 && blk.niveau2.length > 0 ? blk.niveau2 : Object.keys(blk.niveau3 || {});

      for (const l2Label of l2List) {
        const subLabels = blk.niveau3?.[l2Label];
        if (Array.isArray(subLabels) && subLabels.length > 0) {
          const grpIndices: number[] = [];
          const grpLabels: string[] = [];
          for (const leafLbl of subLabels) {
            const matchedIdx = findMatchingColIndex(leafLbl);
            if (matchedIdx !== -1) {
              usedColIndices.add(matchedIdx);
              grpIndices.push(matchedIdx);
              grpLabels.push(baseHeaders[matchedIdx]);
              blockColIndices.push(matchedIdx);
              blockColLabels.push(baseHeaders[matchedIdx]);
            }
          }
          if (grpIndices.length > 0) {
            level2Groups.push({
              label: l2Label,
              leafColIndices: grpIndices,
              leafLabels: grpLabels,
            });
          }
        } else {
          const matchedIdx = findMatchingColIndex(l2Label);
          if (matchedIdx !== -1) {
            usedColIndices.add(matchedIdx);
            level2Groups.push({
              label: baseHeaders[matchedIdx],
              leafColIndices: [matchedIdx],
              leafLabels: [baseHeaders[matchedIdx]],
            });
            blockColIndices.push(matchedIdx);
            blockColLabels.push(baseHeaders[matchedIdx]);
          }
        }
      }
    } else {
      const leaves = getEffectiveBlockLeafColumns(blk);
      for (const leafLbl of leaves) {
        const matchedIdx = findMatchingColIndex(leafLbl);
        if (matchedIdx !== -1) {
          usedColIndices.add(matchedIdx);
          blockColIndices.push(matchedIdx);
          blockColLabels.push(baseHeaders[matchedIdx]);
          level2Groups.push({
            label: baseHeaders[matchedIdx],
            leafColIndices: [matchedIdx],
            leafLabels: [baseHeaders[matchedIdx]],
          });
        }
      }
    }

    if (blockColIndices.length > 0) {
      plans.push({
        block: blk,
        hasLevel3,
        colIndices: blockColIndices,
        colLabels: blockColLabels,
        level2Groups,
      });
    }
  }

  const remainingColIndices: number[] = [];
  for (let i = 0; i < baseHeaders.length; i++) {
    if (!usedColIndices.has(i)) {
      remainingColIndices.push(i);
    }
  }

  if (plans.length === 0) {
    return {
      ...table,
      designMode: 'with-design',
    };
  }

  const finalColOrder: number[] = [...leadingIndexCols, ...plans.flatMap((p) => p.colIndices), ...remainingColIndices];
  const reorderedHeaders = finalColOrder.map((origIdx) => baseHeaders[origIdx]);
  const reorderedRows = baseRows.map((row) => finalColOrder.map((origIdx) => row[origIdx] ?? ''));

  const maxDepth = plans.some((p) => p.hasLevel3) ? 3 : 2;
  const row0: TableHeaderCell[] = [];
  const row1: TableHeaderCell[] = [];
  const row2: TableHeaderCell[] = [];

  let cursor = 0;
  for (let i = 0; i < leadingIndexCols.length; i++) {
    row0.push({
      label: reorderedHeaders[cursor],
      colIndex: cursor,
      colSpan: 1,
      rowSpan: maxDepth,
    });
    cursor += 1;
  }

  for (const plan of plans) {
    const blkColStart = cursor;
    const totalSpan = plan.colIndices.length;
    row0.push({
      label: plan.block.niveau1,
      colIndex: blkColStart,
      colSpan: totalSpan,
      rowSpan: 1,
    });

    if (maxDepth === 2) {
      plan.colLabels.forEach((lbl) => {
        row1.push({
          label: lbl,
          colIndex: cursor,
          colSpan: 1,
          rowSpan: 1,
        });
        cursor += 1;
      });
    } else if (!plan.hasLevel3) {
      plan.colLabels.forEach((lbl) => {
        row1.push({
          label: lbl,
          colIndex: cursor,
          colSpan: 1,
          rowSpan: 2,
        });
        cursor += 1;
      });
    } else {
      for (const grp of plan.level2Groups) {
        const grpSpan = grp.leafColIndices.length;
        const isTrueLevel3Group = grpSpan > 1 || norm(grp.label) !== norm(grp.leafLabels[0] || '');
        if (isTrueLevel3Group) {
          row1.push({
            label: grp.label,
            colIndex: cursor,
            colSpan: grpSpan,
            rowSpan: 1,
          });
          grp.leafLabels.forEach((leafLbl) => {
            row2.push({
              label: leafLbl,
              colIndex: cursor,
              colSpan: 1,
              rowSpan: 1,
            });
            cursor += 1;
          });
        } else {
          row1.push({
            label: grp.leafLabels[0] || grp.label,
            colIndex: cursor,
            colSpan: 1,
            rowSpan: 2,
          });
          cursor += 1;
        }
      }
    }
  }

  for (let i = 0; i < remainingColIndices.length; i++) {
    row0.push({
      label: reorderedHeaders[cursor],
      colIndex: cursor,
      colSpan: 1,
      rowSpan: maxDepth,
    });
    cursor += 1;
  }

  const headerRows: TableHeaderCell[][] = maxDepth === 3 ? [row0, row1, row2] : [row0, row1];

  const tempTable: ParsedBaseTable = {
    ...table,
    headers: reorderedHeaders,
    rows: reorderedRows,
    headerRows,
    designMode: 'with-design',
  };

  const bodyMerges = computeAutoVerticalBodyMerges(reorderedHeaders, reorderedRows);
  const cellStyles: Record<string, TableCellStyle> = {};
  for (let r = 0; r < reorderedRows.length; r++) {
    for (let c = 0; c < reorderedHeaders.length; c++) {
      const style = resolveCellVisualStyle(tempTable, r, c, reorderedRows[r]?.[c] ?? '', true);
      if (style) {
        cellStyles[`${r}:${c}`] = style;
      }
    }
  }

  return {
    ...tempTable,
    ...(bodyMerges.length > 0 ? { bodyMerges } : { bodyMerges: undefined }),
    ...(Object.keys(cellStyles).length > 0 ? { cellStyles } : { cellStyles: undefined }),
    appliedDesigns: plans.map((p) => p.block.niveau1),
  };
}

export function applyDesignBlocksToTables(tables: ParsedBaseTable[], blocks: N8nDesignBlock[]): ParsedBaseTable[] {
  return tables.map((tbl, idx) => applyDesignBlocksToTable(tbl, blocks, idx));
}

function tryParseJsonString(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw;
  const trimmed = raw.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;
  if (!candidate.startsWith('{') && !candidate.startsWith('[')) {
    return raw;
  }
  try {
    return JSON.parse(candidate);
  } catch {
    return raw;
  }
}

function parseDesignObjectToBlocks(rawDesignObj: Record<string, unknown>): N8nDesignBlock[] {
  const blocks: N8nDesignBlock[] = [];
  Object.entries(rawDesignObj).forEach(([designKey, val], idx) => {
    if (!val || typeof val !== 'object' || Array.isArray(val)) return;
    const obj = val as Record<string, unknown>;
    const niveau1Raw = obj['[Niveau 1]'] ?? obj['Niveau 1'] ?? obj.niveau1 ?? designKey;
    const niveau1 = typeof niveau1Raw === 'string' ? niveau1Raw.trim() : designKey;

    const rawN2 = obj['[Niveau 2]'] ?? obj['Niveau 2'] ?? obj.niveau2;
    const niveau2 = Array.isArray(rawN2)
      ? rawN2.map((x) => String(x ?? '').trim()).filter(Boolean)
      : typeof rawN2 === 'string'
        ? rawN2
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [];

    const rawN3 = obj['[Niveau 3]'] ?? obj['Niveau 3'] ?? obj.niveau3;
    const niveau3: Record<string, string[]> = {};
    if (rawN3 && typeof rawN3 === 'object' && !Array.isArray(rawN3)) {
      Object.entries(rawN3 as Record<string, unknown>).forEach(([k, list]) => {
        if (Array.isArray(list)) {
          niveau3[k] = list.map((x) => String(x ?? '').trim()).filter(Boolean);
        }
      });
    }

    const rawCovered = obj['Colonnes couvertes'] ?? obj.colonnesCouvertes ?? obj.colonnes;
    const colonnesCouvertes = Array.isArray(rawCovered) ? rawCovered.map((x) => String(x ?? '').trim()).filter(Boolean) : Object.keys(niveau3).length > 0 ? Object.values(niveau3).flat() : [...niveau2];

    blocks.push({
      id: createDesignBlockId(`n8n-${idx + 1}`),
      title: designKey,
      niveau1,
      niveau2,
      niveau3,
      colonnesCouvertes,
    });
  });
  return blocks;
}

export function parseN8nWebhookResponseToTables(
  rawInput: unknown,
  fallbackStepLabel: string,
  fallbackBlocks: N8nDesignBlock[] = []
): {
  tables: ParsedBaseTable[];
  blocks: N8nDesignBlock[];
  stepTitle: string;
} {
  let root: unknown = tryParseJsonString(rawInput);
  if (Array.isArray(root) && root.length > 0) {
    const first = tryParseJsonString(root[0]);
    if (first && typeof first === 'object') {
      root = first;
    }
  }

  if (root && typeof root === 'object' && !Array.isArray(root)) {
    const rec = root as Record<string, unknown>;
    if ('data' in rec && rec.data !== undefined) {
      root = tryParseJsonString(rec.data);
    } else if ('output' in rec && rec.output !== undefined) {
      root = tryParseJsonString(rec.output);
    } else if ('json' in rec && rec.json !== undefined) {
      root = tryParseJsonString(rec.json);
    }
  }

  let stepTitle = fallbackStepLabel;
  let itemsArray: unknown[] = [];

  if (Array.isArray(root)) {
    itemsArray = root;
  } else if (root && typeof root === 'object') {
    const rec = root as Record<string, unknown>;
    const etapeEntry = Object.entries(rec).find(([k, v]) => Array.isArray(v) && (k.toLowerCase().includes('etape') || k.toLowerCase().includes('étape') || k.toLowerCase().includes('mission') || k.toLowerCase().includes('programme')));
    if (etapeEntry) {
      stepTitle = etapeEntry[0];
      itemsArray = etapeEntry[1] as unknown[];
    } else {
      const anyArrayEntry = Object.entries(rec).find(([, v]) => Array.isArray(v));
      if (anyArrayEntry) {
        stepTitle = anyArrayEntry[0];
        itemsArray = anyArrayEntry[1] as unknown[];
      } else {
        itemsArray = [rec];
      }
    }
  }

  const rawTables: ParsedBaseTable[] = [];
  let extractedBlocks: N8nDesignBlock[] = [];

  itemsArray.forEach((rawItem) => {
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) return;
    const entryObj = rawItem as Record<string, unknown>;

    Object.entries(entryObj).forEach(([key, val]) => {
      const kLower = key.toLowerCase().trim();
      if (kLower.includes('modélisation design') || kLower.includes('modelisation design')) {
        if (val && typeof val === 'object' && !Array.isArray(val)) {
          const parsedBlks = parseDesignObjectToBlocks(val as Record<string, unknown>);
          if (parsedBlks.length > 0) {
            extractedBlocks = parsedBlks;
          }
        }
        return;
      }

      if (val && typeof val === 'object' && !Array.isArray(val)) {
        const kvEntries = Object.entries(val as Record<string, unknown>);
        if (kvEntries.length > 0) {
          rawTables.push({
            id: `n8n-tbl-${rawTables.length + 1}-${Date.now().toString(36)}`,
            title: key,
            headers: ['Rubrique', 'Description'],
            rows: kvEntries.map(([rk, rv]) => [rk, rv === null || rv === undefined ? '' : typeof rv === 'object' ? JSON.stringify(rv) : String(rv)]),
            designMode: 'with-design',
          });
        }
        return;
      }

      if (Array.isArray(val) && val.length > 0) {
        const rowObjs = val.filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === 'object' && !Array.isArray(r));
        if (rowObjs.length === 0) return;

        const orderedHeaders: string[] = [];
        const seenHeaders = new Set<string>();
        rowObjs.forEach((rowObj) => {
          Object.keys(rowObj).forEach((colKey) => {
            if (!seenHeaders.has(colKey)) {
              seenHeaders.add(colKey);
              orderedHeaders.push(colKey);
            }
          });
        });

        const matrixRows = rowObjs.map((rowObj) =>
          orderedHeaders.map((h) => {
            const cellVal = rowObj[h];
            if (cellVal === null || cellVal === undefined) return '';
            if (typeof cellVal === 'object') return JSON.stringify(cellVal);
            return String(cellVal);
          })
        );

        rawTables.push({
          id: `n8n-tbl-${rawTables.length + 1}-${Date.now().toString(36)}`,
          title: key,
          headers: orderedHeaders,
          rows: matrixRows,
        });
      }
    });
  });

  if (rawTables.length === 0) {
    throw new Error('La réponse du workflow n8n ne contient aucune table exploitable (table 1 / table 2).');
  }

  const effectiveBlocks = extractedBlocks.length > 0 ? extractedBlocks : fallbackBlocks;
  const modeledTables = effectiveBlocks.length > 0 ? applyDesignBlocksToTables(rawTables, effectiveBlocks) : rawTables.map((t) => ({ ...t, designMode: 'with-design' as const }));

  return {
    tables: modeledTables,
    blocks: effectiveBlocks,
    stepTitle,
  };
}
