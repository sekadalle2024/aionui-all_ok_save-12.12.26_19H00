import type { CommandUserPreset } from '../components/DemarrerMenu';
import type { Case52AccordionPayload, Case52Section } from '../components/Case52AccordionRenderer';
import type { ClaraAttachmentPayload } from '../types';
import type { ClientIntegratedCommand, SequentialNodeExecutionResult, SequentialNodeMode, SequentialNodeSourceKind, SequentialWorkflowDefinition, SequentialWorkflowExportPackage, SequentialWorkflowNode, WorkflowCommandBuilderIdentification, WorkflowDataNodeConfig, WorkflowTreeNode } from '../types/clientWorkflow';
import { buildTreeFromGeneratedCommand, cloneTreeNodeWithNewIds, createDocumentGroupNode, createExamplesGroupNode, extractCommandLinesAndResources, generateCollaborativeReference, nextWorkflowNodeId } from './clientWorkflowEngine';
import { cloneDataConfig, createDataTreeNode, type WorkflowDataCatalogItem } from './workflowDataNodes';

const SEQUENTIAL_WORKFLOWS_STORAGE_PREFIX = 'eaudit_sequential_workflows_v1_';
export const SEQUENTIAL_WORKFLOWS_UPDATED_EVENT = 'eaudit:sequential-workflows-updated';

export const SEQUENTIAL_NODE_MODE_OPTIONS: Array<{ id: SequentialNodeMode; label: string }> = [
  { id: 'normal', label: 'Normal' },
  { id: 'demo', label: 'Demo' },
  { id: 'avance', label: 'Avancé' },
  { id: 'methodo', label: 'Methodo audit' },
  { id: 'guide-commandes', label: 'Guide des commandes' },
  { id: 'manuel', label: 'Manuel' },
];

export function buildTreeFromRawCommandText(title: string, phaseLabel: string, commandText: string, includeCase52Markers = false): WorkflowTreeNode {
  const tree = buildTreeFromGeneratedCommand(
    {
      stepId: `seq_${Date.now().toString(36)}`,
      title: title || 'Étape séquentielle',
      rationale: '',
      commandText: commandText || `[Command] = Etape de mission\n[Etape de mission] = ${title || 'Étape'}`,
    },
    phaseLabel || 'Phase Séquentielle',
    title || 'Étape séquentielle'
  );

  if (!includeCase52Markers) {
    // Strip injected [Nature de [Etape de mission]] if raw command user didn't have it originally
    const hadNatureInOriginal = commandText.toLowerCase().includes('[nature de [etape de mission]]');
    if (!hadNatureInOriginal) {
      return {
        ...tree,
        children: tree.children.map((phaseNode) => ({
          ...phaseNode,
          children: phaseNode.children.map((etapeNode) => ({
            ...etapeNode,
            children: etapeNode.children.filter((c) => !c.name.toLowerCase().includes('nature de [etape de mission]')),
          })),
        })),
      };
    }
  }

  return tree;
}

export function createNodeFromCommandBuilder(cmd: ClientIntegratedCommand): SequentialWorkflowNode {
  return {
    id: nextWorkflowNodeId('seq_cb'),
    name: cmd.etapeName || cmd.nom || 'Command builder',
    sourceKind: 'command_builder',
    mode: 'normal',
    softwareId: 'e-audit-pro',
    commandBuilderId: cmd.id,
    categoryLabel: cmd.activite?.trim() ? `${cmd.categoryName} · ${cmd.activite}` : cmd.categoryName,
    referenceCode: cmd.referenceCode,
    commandText: extractCommandTextFromTree(cmd.tree, false),
    tree: cloneTreeNodeWithNewIds(cmd.tree),
    enabled: true,
    waitPreviousContext: true,
  };
}

export function createNodeFromCommandUser(preset: CommandUserPreset): SequentialWorkflowNode {
  const catParts = [preset.logicielLabel, preset.phaseLabel, preset.cycleLabel].filter(Boolean);
  return {
    id: nextWorkflowNodeId('seq_cu'),
    name: preset.label,
    sourceKind: 'command_user',
    mode: 'normal',
    softwareId: preset.logicielId,
    availableModes: preset.modes,
    commandUserId: preset.id,
    categoryLabel: catParts.join(' › '),
    referenceCode: preset.referenceCode,
    commandText: preset.commandText,
    tree: buildTreeFromRawCommandText(preset.label, preset.phaseLabel, preset.commandText, false),
    enabled: true,
    waitPreviousContext: true,
  };
}

export function createNodeFromSubSequential(subWf: SequentialWorkflowDefinition): SequentialWorkflowNode {
  return {
    id: nextWorkflowNodeId('seq_sub'),
    name: subWf.nom || 'Sous-workflow séquentiel',
    sourceKind: 'sequential_subflow',
    mode: 'normal',
    subSequentialWorkflowId: subWf.id,
    categoryLabel: `Séquentiel imbriqué (${subWf.nodes.length} nodes)`,
    referenceCode: subWf.referenceCode,
    commandText: `[Workflow séquentiel] = ${subWf.nom} (${subWf.referenceCode})`,
    tree: buildSequentialWorkflowGlobalTree(subWf, []),
    enabled: true,
    waitPreviousContext: true,
  };
}

export function createNodeFromAgentCatalog(item: WorkflowDataCatalogItem): SequentialWorkflowNode {
  const dataTreeNode = createDataTreeNode(item);
  const etapeNode: WorkflowTreeNode = {
    id: nextWorkflowNodeId('etape'),
    name: item.shortLabel,
    value: item.name,
    kind: 'etape',
    checked: true,
    expanded: true,
    children: [dataTreeNode, createDocumentGroupNode(), createExamplesGroupNode()],
  };
  const phaseNode: WorkflowTreeNode = {
    id: nextWorkflowNodeId('phase'),
    name: 'Orchestration & Agents',
    value: '',
    kind: 'phase',
    checked: true,
    expanded: true,
    children: [etapeNode],
  };
  const rootTree: WorkflowTreeNode = {
    id: nextWorkflowNodeId('root'),
    name: item.name,
    value: item.description,
    kind: 'root',
    checked: true,
    expanded: true,
    children: [phaseNode],
  };
  const clonedConfig = cloneDataConfig(dataTreeNode.dataConfig);
  return {
    id: nextWorkflowNodeId('seq_ag'),
    name: item.shortLabel,
    sourceKind: 'agent_node',
    mode: 'normal',
    agentCatalogId: item.catalogId,
    dataConfig: clonedConfig,
    categoryLabel: `Agent / Orchestration · ${item.shortLabel}`,
    referenceCode: item.catalogId.toUpperCase(),
    commandText: extractCommandTextFromTree(rootTree, false),
    tree: rootTree,
    enabled: true,
    waitPreviousContext: true,
  };
}

export function createEmptySequentialWorkflow(index: number, seedNodes: SequentialWorkflowNode[] = []): SequentialWorkflowDefinition {
  const ref = generateCollaborativeReference();
  return {
    id: nextWorkflowNodeId(`seq_wf`),
    sectionName: 'Modélisation client',
    subSectionName: 'Workflow séquentiel',
    nom: `Workflow séquentiel ${index + 1}`,
    description: 'Chaîne séquentielle automatisée d’étapes de mission d’audit.',
    referenceCode: ref.reference,
    codeAlpha: ref.codeAlpha,
    codeNumerique: ref.codeNumerique,
    dateHeure: ref.dateHeure,
    nodes: seedNodes,
    createdAt: ref.dateHeure,
    updatedAt: Date.now(),
    applied: false,
  };
}

export function extractCommandTextFromTree(tree: WorkflowTreeNode, forceCase52Markers = false): string {
  const { commandLines, referenceExamples } = extractCommandLinesAndResources(tree);
  const lines = commandLines
    .filter(({ key }) => !key.toLowerCase().includes('workflow command builder'))
    .map(({ key, value }) => {
      const trimmedKey = key.trim();
      const trimmedVal = value.trim();
      if (!trimmedVal && !trimmedKey.startsWith('[')) {
        return trimmedKey;
      }
      const cleanKey = trimmedKey.startsWith('[') && trimmedKey.endsWith(']') ? trimmedKey : `[${trimmedKey}]`;
      return `${cleanKey} = ${trimmedVal}`;
    });

  if (forceCase52Markers && !lines.some((l) => l.toLowerCase().includes('[nature de [etape de mission]]'))) {
    lines.push('[Nature de [Etape de mission]] = Workflow client');
  }

  referenceExamples.forEach((ex, idx) => {
    lines.push(`[Exemple de reference ${idx + 1}] = ${ex.content}`);
  });

  return lines.join('\n');
}

export function applyModeToCommandText(commandText: string, mode: SequentialNodeMode, availableModes?: Array<{ id: string; label: string; command: string }>): string {
  if (Array.isArray(availableModes) && availableModes.length > 0) {
    const exactMatch = availableModes.find((m) => m.id === mode);
    if (exactMatch && exactMatch.command.trim()) {
      return exactMatch.command.trim();
    }
  }

  const rawLines = (commandText || '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const cleanedLines = rawLines.filter((line) => {
    if (/^\[Demo\]\s*[:=]/i.test(line)) return false;
    if (/^\[Mode\]\s*[:=]/i.test(line)) return false;
    if (/^-?\s*\[Methodo(?:logie)?\s+audit\]\s*[:=]/i.test(line)) return false;
    if (/^-?\s*\[Methodo(?:logie)?\s+r[ée]vision\]\s*[:=]/i.test(line)) return false;
    if (/^-?\s*\[Guide\s+des\s+commandes\]\s*[:=]/i.test(line)) return false;
    return true;
  });

  const body = cleanedLines.join('\n');
  const isRevisionContext = /e-revision|programme_controle_comptes|leadsheet|revue analytique|recos revision|recos contrôle interne|règles et méthodes comptables|rapport de synthèse cac/i.test(body);

  if (mode === 'demo') {
    return ['[Demo] = Activate', ...cleanedLines].join('\n');
  }
  if (mode === 'avance') {
    return ['[Mode] = Avancé', ...cleanedLines].join('\n');
  }
  if (mode === 'methodo') {
    return ['[Mode] = Avancé', isRevisionContext ? '- [Methodo revision] : Activate' : '- [Methodo audit] : Activate', ...cleanedLines].join('\n');
  }
  if (mode === 'guide-commandes') {
    return ['[Mode] = Avancé', '[Guide des commandes] : Activate', ...cleanedLines].join('\n');
  }
  if (mode === 'manuel') {
    return ['[Mode] = Manuel', ...cleanedLines].join('\n');
  }
  return cleanedLines.join('\n');
}

export function applyModeToSequentialNode(node: SequentialWorkflowNode, nextMode: SequentialNodeMode): SequentialWorkflowNode {
  if (node.sourceKind === 'sequential_subflow' || node.sourceKind === 'agent_node') {
    return { ...node, mode: nextMode };
  }

  const baseCommandText = extractCommandTextFromTree(node.tree, false) || node.commandText;
  const nextCommandText = applyModeToCommandText(baseCommandText, nextMode, node.availableModes);

  // Preserve attached Documents joints, Exemple de reference, Dossiers, Collections & DATA nodes when updating the command tree
  let preservedDocsGroup: WorkflowTreeNode | null = null;
  let preservedExamplesGroup: WorkflowTreeNode | null = null;
  const preservedExtraNodes: WorkflowTreeNode[] = [];
  const findResourceGroups = (n: WorkflowTreeNode) => {
    if (n.kind === 'documents_group' && !preservedDocsGroup) {
      preservedDocsGroup = cloneTreeNodeWithNewIds(n);
      return;
    }
    if (n.kind === 'examples_group' && !preservedExamplesGroup) {
      preservedExamplesGroup = cloneTreeNodeWithNewIds(n);
      return;
    }
    if (n.kind === 'folder_group' || n.kind === 'doc_collection' || n.kind === 'data_node') {
      preservedExtraNodes.push(cloneTreeNodeWithNewIds(n));
      return;
    }
    for (const child of n.children || []) {
      findResourceGroups(child);
    }
  };
  findResourceGroups(node.tree);

  const rebuiltTree = buildTreeFromRawCommandText(node.name, 'Phase séquentielle', nextCommandText, false);
  const patchedTree: WorkflowTreeNode = {
    ...rebuiltTree,
    children: rebuiltTree.children.map((phaseNode) => ({
      ...phaseNode,
      children: phaseNode.children.map((etapeNode) => {
        if (etapeNode.kind !== 'etape') return etapeNode;
        const cmdChildren = etapeNode.children.filter((c) => c.kind !== 'documents_group' && c.kind !== 'examples_group' && c.kind !== 'data_node' && c.kind !== 'folder_group' && c.kind !== 'doc_collection');
        return {
          ...etapeNode,
          children: [...cmdChildren, preservedDocsGroup || createDocumentGroupNode(), preservedExamplesGroup || createExamplesGroupNode(), ...preservedExtraNodes],
        };
      }),
    })),
  };

  return {
    ...node,
    mode: nextMode,
    commandText: nextCommandText,
    tree: patchedTree,
  };
}

export function sequentialNodeToClientCommand(node: SequentialWorkflowNode, wfName = 'Workflow séquentiel'): ClientIntegratedCommand {
  return {
    id: node.id,
    sectionName: 'Modélisation client',
    subSectionName: 'Workflow client',
    categoryName: node.categoryLabel || wfName,
    activite: node.sourceKind === 'command_user' ? 'Command user' : node.sourceKind === 'sequential_subflow' ? 'Séquentiel imbriqué' : node.sourceKind === 'agent_node' ? 'Agent / Trigger' : 'Command builder',
    etapeName: node.name,
    phaseName: 'Phase séquentielle',
    referenceCode: node.referenceCode || 'SEQ-01',
    nom: node.name,
    norme: node.sourceKind === 'command_user' ? 'Command user (Menu Démarrer)' : node.sourceKind === 'agent_node' ? 'Agent / Orchestration Node' : 'Route 52 / Node 62',
    processus: node.categoryLabel || 'Audit séquentiel',
    tree: node.tree,
    updatedAt: Date.now(),
    applied: false,
  };
}

export function buildSequentialWorkflowGlobalTree(wf: SequentialWorkflowDefinition, allWorkflows: SequentialWorkflowDefinition[], depth = 0, visited = new Set<string>()): WorkflowTreeNode {
  const nextVisited = new Set(visited);
  nextVisited.add(wf.id);

  const nodeBranches: WorkflowTreeNode[] = wf.nodes.map((node, idx) => {
    if (node.sourceKind === 'sequential_subflow' && node.subSequentialWorkflowId && depth < 5 && !nextVisited.has(node.subSequentialWorkflowId)) {
      const nested = allWorkflows.find((w) => w.id === node.subSequentialWorkflowId);
      if (nested) {
        const subTree = buildSequentialWorkflowGlobalTree(nested, allWorkflows, depth + 1, nextVisited);
        return {
          ...subTree,
          id: `global_${node.id}`,
          name: `Node ${idx + 1} · [Séquentiel] ${node.name}`,
          value: nested.referenceCode,
          kind: 'phase',
          checked: node.enabled,
          expanded: true,
        };
      }
    }

    const kindBadge = node.sourceKind === 'command_user' ? 'Command user' : node.sourceKind === 'sequential_subflow' ? 'Séquentiel' : node.sourceKind === 'agent_node' ? 'Agent' : 'Command builder';
    return {
      id: `global_${node.id}`,
      name: `Node ${idx + 1} · [${kindBadge}] ${node.name}`,
      value: node.referenceCode || '',
      kind: 'phase',
      checked: node.enabled,
      expanded: true,
      children: node.tree.children.length > 0 ? cloneTreeNodeWithNewIds(node.tree).children : [createDocumentGroupNode(), createExamplesGroupNode()],
    };
  });

  return {
    id: `global_root_${wf.id}`,
    name: `${wf.nom} (${wf.referenceCode})`,
    value: wf.description || '',
    kind: 'root',
    checked: true,
    expanded: true,
    children: nodeBranches,
  };
}

export interface FlattenedSequentialStep {
  stepKey: string;
  stepIndex: number;
  nodeId: string;
  parentPath: string[];
  label: string;
  sourceKind: SequentialNodeSourceKind;
  mode: SequentialNodeMode;
  agentCatalogId?: string;
  softwareId?: string;
  referenceCode?: string;
  commandText: string;
  attachments: ClaraAttachmentPayload[];
  waitPreviousContext: boolean;
}

export function ensureUniqueSequentialNodeIds(workflows: SequentialWorkflowDefinition[]): SequentialWorkflowDefinition[] {
  const seenWorkflowIds = new Set<string>();
  return workflows.map((wf) => {
    const rawWfId = typeof wf.id === 'string' && wf.id.trim() ? wf.id.trim() : '';
    let uniqueWfId = rawWfId;
    if (!uniqueWfId || seenWorkflowIds.has(uniqueWfId)) {
      uniqueWfId = nextWorkflowNodeId('seq_wf');
    }
    seenWorkflowIds.add(uniqueWfId);

    const seenIds = new Set<string>();
    const dedupedNodes = (wf.nodes || []).map((node) => {
      const currentId = typeof node.id === 'string' && node.id.trim() ? node.id.trim() : '';
      if (!currentId || seenIds.has(currentId)) {
        const freshId = nextWorkflowNodeId('seq_node');
        seenIds.add(freshId);
        return {
          ...node,
          id: freshId,
          tree: node.tree ? cloneTreeNodeWithNewIds(node.tree) : node.tree,
        };
      }
      seenIds.add(currentId);
      return node;
    });
    return {
      ...wf,
      id: uniqueWfId,
      nodes: dedupedNodes,
    };
  });
}

export function flattenSequentialExecutableSteps(wf: SequentialWorkflowDefinition, allWorkflows: SequentialWorkflowDefinition[]): FlattenedSequentialStep[] {
  const result: FlattenedSequentialStep[] = [];
  const usedStepKeys = new Set<string>();

  const walk = (currentWf: SequentialWorkflowDefinition, pathLabels: string[], visitedIds: Set<string>, depth: number) => {
    if (depth > 8 || visitedIds.has(currentWf.id)) return;
    const nextVisited = new Set(visitedIds);
    nextVisited.add(currentWf.id);

    for (const node of currentWf.nodes) {
      if (!node.enabled) continue;

      if (node.sourceKind === 'sequential_subflow' && node.subSequentialWorkflowId) {
        const targetSub = allWorkflows.find((w) => w.id === node.subSequentialWorkflowId);
        if (targetSub) {
          walk(targetSub, [...pathLabels, node.name], nextVisited, depth + 1);
          continue;
        }
      }

      const { attachedDocuments } = extractCommandLinesAndResources(node.tree);
      let commandText = extractCommandTextFromTree(node.tree, false);
      if (!commandText.trim()) {
        commandText = node.commandText.trim();
      }

      const nextIdx = result.length + 1;
      const stepKey = usedStepKeys.has(node.id) ? `${node.id}__step_${nextIdx}` : node.id;
      usedStepKeys.add(stepKey);

      result.push({
        stepKey,
        stepIndex: nextIdx,
        nodeId: node.id,
        parentPath: pathLabels,
        label: node.name,
        sourceKind: node.sourceKind,
        mode: node.mode || 'normal',
        agentCatalogId: node.agentCatalogId,
        softwareId: node.softwareId,
        referenceCode: node.referenceCode,
        commandText,
        attachments: attachedDocuments,
        waitPreviousContext: node.waitPreviousContext !== false,
      });
    }
  };

  walk(wf, [], new Set<string>(), 0);
  return result;
}

export function summarizeExecutionResultForContext(rawContent?: string): string {
  if (!rawContent) return '';
  if (rawContent.startsWith('__CASE52_ACCORDION__') || rawContent.startsWith('__CASE53_ACCORDION__')) {
    const prefix = rawContent.startsWith('__CASE52_ACCORDION__') ? '__CASE52_ACCORDION__' : '__CASE53_ACCORDION__';
    try {
      const payload = JSON.parse(rawContent.slice(prefix.length)) as Case52AccordionPayload;
      const lines = (payload.sections || []).map((s, idx) => `Section ${idx + 1} (${s.etapeName || s.title}): ${(s.content || '').replace(/\s+/g, ' ').slice(0, 320)}`);
      return lines.join('\n').slice(0, 1200);
    } catch {
      return rawContent.slice(0, 800);
    }
  }
  const ciaPrefixes = ['__CIA_ACCORDION__', '__CIA_METHODO_ACCORDION__', '__METHODO_REVISION_ACCORDION__', '__GUIDE_COMMANDES_ACCORDION__'];
  for (const prefix of ciaPrefixes) {
    if (rawContent.startsWith(prefix)) {
      try {
        const parsed = JSON.parse(rawContent.slice(prefix.length)) as Array<{ title?: string; subtitle?: string; content?: string; data?: Array<{ title?: string; content?: string }> }>;
        const sections = prefix === '__GUIDE_COMMANDES_ACCORDION__' && parsed[0]?.data ? parsed[0].data : parsed;
        const lines = (sections || []).map((s, idx) => `Section ${idx + 1} (${s.title || ''}): ${(s.content || '').replace(/\s+/g, ' ').slice(0, 260)}`);
        return lines.join('\n').slice(0, 1200);
      } catch {
        return rawContent.slice(0, 800);
      }
    }
  }
  if (rawContent.startsWith('__DASHBOARD_VIZ__')) {
    try {
      const dash = JSON.parse(rawContent.slice('__DASHBOARD_VIZ__'.length)) as { title?: string; kpis?: Array<{ label: string; value: string | number }>; insights?: string[] };
      const kpiStr = (dash.kpis || []).map((k) => `${k.label}: ${k.value}`).join(' | ');
      const insStr = (dash.insights || []).slice(0, 3).join(' ; ');
      return `Dashboard (${dash.title || 'Visualisation'}): ${kpiStr}${insStr ? ` — ${insStr}` : ''}`.slice(0, 1200);
    } catch {
      return rawContent.slice(0, 800);
    }
  }
  return rawContent.replace(/\s+/g, ' ').trim().slice(0, 1200);
}

export function extractRawJsonValueFromExecutionResult(rawContent?: string, metadata?: Record<string, unknown>, stepLabel?: string): unknown {
  if (metadata && metadata.rawN8nJson !== undefined && metadata.rawN8nJson !== null) {
    return metadata.rawN8nJson;
  }

  const trimmed = (rawContent || '').trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('__CASE52_ACCORDION__') || trimmed.startsWith('__CASE53_ACCORDION__')) {
    const prefix = trimmed.startsWith('__CASE52_ACCORDION__') ? '__CASE52_ACCORDION__' : '__CASE53_ACCORDION__';
    try {
      const payload = JSON.parse(trimmed.slice(prefix.length)) as Case52AccordionPayload;
      return {
        sourceStep: stepLabel || payload.title || 'Étape précédente',
        format: prefix.replace(/_/g, ''),
        title: payload.title,
        sections: (payload.sections || []).map((s) => ({
          index: s.index,
          title: s.title,
          etapeName: s.etapeName,
          phase: s.phase,
          content: s.content,
        })),
      };
    } catch {
      // Fallback below
    }
  }

  const specialPrefixes = ['__CIA_ACCORDION__', '__CIA_METHODO_ACCORDION__', '__METHODO_REVISION_ACCORDION__', '__GUIDE_COMMANDES_ACCORDION__', '__DASHBOARD_VIZ__'];
  for (const prefix of specialPrefixes) {
    if (trimmed.startsWith(prefix)) {
      try {
        const parsed = JSON.parse(trimmed.slice(prefix.length));
        return { sourceStep: stepLabel || 'Étape précédente', format: prefix.replace(/_/g, ''), data: parsed };
      } catch {
        // Fallback below
      }
    }
  }

  if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
    try {
      return JSON.parse(trimmed);
    } catch {
      // Not valid JSON directly
    }
  }

  const jsonBlockMatch = trimmed.match(/```json\s*([\s\S]*?)```/i);
  if (jsonBlockMatch && jsonBlockMatch[1]) {
    try {
      return JSON.parse(jsonBlockMatch[1].trim());
    } catch {
      // Fallback below
    }
  }

  const lines = trimmed.split('\n');
  const tables: Array<{ headers: string[]; rows: string[][] }> = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    if (line.startsWith('|') && i + 1 < lines.length && /^\|[\s:|-]+\|/.test(lines[i + 1].trim())) {
      const parseRow = (r: string) =>
        r
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
      const headers = parseRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseRow(lines[i]));
        i += 1;
      }
      tables.push({ headers, rows });
      continue;
    }
    i += 1;
  }

  return {
    sourceStep: stepLabel || 'Étape précédente',
    caseName: typeof metadata?.caseName === 'string' ? metadata.caseName : undefined,
    tables,
    contenuMarkdown: trimmed.slice(0, 8000),
  };
}

export function extractStructuredJsonFromExecutionResult(rawContent?: string, metadata?: Record<string, unknown>, stepLabel?: string): string {
  const value = extractRawJsonValueFromExecutionResult(rawContent, metadata, stepLabel);
  if (value === null || value === undefined) return '';
  try {
    const jsonStr = JSON.stringify(value, null, 2);
    return jsonStr.length > 24000 ? `${jsonStr.slice(0, 24000)}\n... (tronqué)` : jsonStr;
  } catch {
    return (rawContent || '').trim().slice(0, 14000);
  }
}

export interface PrecedingStepHistoryEntry {
  stepKey: string;
  nodeId: string;
  stepIndex: number;
  label: string;
  json: unknown;
  markdownSummary: string;
}

export function buildCumulativeJsonContext(
  history: PrecedingStepHistoryEntry[],
  options?: {
    includeAll?: boolean;
    selectedNodeIds?: string[];
    wrapperKey?: string;
  }
): Record<string, unknown> {
  const includeAll = options?.includeAll !== false;
  const selectedSet = new Set((options?.selectedNodeIds || []).map((id) => id.trim()).filter(Boolean));
  const filtered = includeAll || selectedSet.size === 0 ? history : history.filter((item) => selectedSet.has(item.nodeId) || selectedSet.has(item.stepKey));

  const wrapperKey = (options?.wrapperKey || '').trim() || 'cumulativeSteps';
  return {
    mode: includeAll || selectedSet.size === 0 ? 'all_preceding_nodes' : 'selected_preceding_nodes',
    count: filtered.length,
    [wrapperKey]: filtered.map((item) => ({
      stepIndex: item.stepIndex,
      nodeId: item.nodeId,
      label: item.label,
      json: item.json,
      markdownSummary: item.markdownSummary,
    })),
    byNodeLabel: filtered.reduce<Record<string, unknown>>((acc, item) => {
      acc[item.label] = item.json;
      return acc;
    }, {}),
  };
}

export function stripConversationalAgentCommentary(content: string): string {
  const raw = (content || '').trim();
  if (!raw) return '';
  if (raw.startsWith('__') && raw.includes('__')) {
    return raw;
  }

  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const firstStructuredIdx = lines.findIndex((line) => {
    const t = line.trim();
    return /^#{1,6}\s+/.test(t) || (/^\|.+\|$/.test(t) && t.includes('|')) || /^```json/i.test(t);
  });

  const conversationalIntroRegex =
    /excellente\s+initiative|en\s+tant\s+que\s+directeur|vous\s+utilisez\s+ici|je\s+vais\s+vous\s+expliquer|avec\s+plaisir|bonjour|bienvenue|n['’]h[eé]sitez\s+pas|voici\s+(le|la|les|votre|un|une)/i;

  let trimmedLines = lines;
  if (firstStructuredIdx > 0) {
    const preamble = lines.slice(0, firstStructuredIdx).join(' ').trim();
    if (preamble && conversationalIntroRegex.test(preamble)) {
      trimmedLines = lines.slice(firstStructuredIdx);
    }
  }

  // Strip trailing conversational wrap-up lines after the last table/heading/list block
  const conversationalOutroRegex =
    /n['’]h[eé]sitez\s+pas|souhaitez-vous|voulez-vous\s+que|je\s+reste\s+[àa]\s+votre\s+disposition|si\s+vous\s+souhaitez\s+approfondir|pouvons-nous\s+passer/i;
  while (trimmedLines.length > 0) {
    const last = trimmedLines[trimmedLines.length - 1].trim();
    if (!last) {
      trimmedLines.pop();
      continue;
    }
    if (!last.startsWith('|') && !last.startsWith('#') && !last.startsWith('-') && !last.startsWith('*') && conversationalOutroRegex.test(last)) {
      trimmedLines.pop();
      continue;
    }
    break;
  }

  const cleaned = trimmedLines.join('\n').trim();
  return cleaned || raw;
}

export function buildAggregatedSequentialAccordionContent(workflowName: string, results: SequentialNodeExecutionResult[]): string {
  const sections: Case52Section[] = [];

  for (const res of results) {
    if (res.status === 'idle') continue;
    const raw = stripConversationalAgentCommentary(res.content || '');

    if (raw.startsWith('__CASE52_ACCORDION__') || raw.startsWith('__CASE53_ACCORDION__')) {
      const prefix = raw.startsWith('__CASE52_ACCORDION__') ? '__CASE52_ACCORDION__' : '__CASE53_ACCORDION__';
      try {
        const parsed = JSON.parse(raw.slice(prefix.length)) as Case52AccordionPayload;
        if (Array.isArray(parsed.sections) && parsed.sections.length > 0) {
          for (const sub of parsed.sections) {
            const seqIdx = sections.length + 1;
            sections.push({
              ...sub,
              index: seqIdx,
              title: `${seqIdx}. ${res.label}${sub.etapeName && sub.etapeName !== res.label ? ` — ${sub.etapeName}` : ''}`,
              etapeName: sub.etapeName || res.label,
              phase: res.caseName ? `${res.caseName}${res.mode && res.mode !== 'normal' ? ` · ${res.mode}` : ''}` : sub.phase,
              source: res.sourceKind === 'command_user' ? 'Command user' : res.sourceKind === 'agent_node' ? 'Agent' : 'Command builder',
              content: stripConversationalAgentCommentary(sub.content || ''),
            });
          }
          continue;
        }
      } catch {
        // Fallback below if malformed Accordion payload
      }
    }

    const seqIdx = sections.length + 1;
    const fallbackBody = res.error ? `**Erreur lors de l'exécution :** ${res.error}\n\n${raw}` : raw || '_Aucune sortie retournée pour cette étape._';
    sections.push({
      index: seqIdx,
      title: `${seqIdx}. ${res.label}`,
      etapeName: res.label,
      commandeNo: res.stepIndex,
      phase: res.caseName ? `${res.caseName}${res.mode && res.mode !== 'normal' ? ` · ${res.mode}` : ''}` : res.sourceKind === 'command_user' ? 'Command user' : res.sourceKind === 'agent_node' ? 'Agent / Orchestration' : 'Workflow séquentiel',
      source: res.sourceKind === 'command_user' ? 'Command user' : res.sourceKind === 'agent_node' ? 'Agent' : 'Command builder',
      content: fallbackBody,
      format: 'markdown',
    });
  }

  return `__CASE52_ACCORDION__${JSON.stringify({
    title: `${workflowName} (${sections.length} étape${sections.length > 1 ? 's' : ''})`,
    sections,
  })}`;
}

export function buildSequentialCollaborativeExportPackage(sequentialWorkflows: SequentialWorkflowDefinition[], identification: WorkflowCommandBuilderIdentification): SequentialWorkflowExportPackage {
  return {
    schema: 'eaudit-workflow-command-builder-sequentiel/v1',
    identification: {
      ...identification,
      exportedAt: new Date().toISOString(),
    },
    section: 'Modélisation client',
    subSection: 'Workflow séquentiel',
    route: 'server.ts Switch Router (/api/workflow/execute-node — 53 endpoints)',
    sequentialWorkflows,
  };
}

export function parseSequentialCollaborativeImportPayload(
  rawText: string,
  existingCount = 0
): {
  sequentialWorkflows: SequentialWorkflowDefinition[];
  identification?: Partial<WorkflowCommandBuilderIdentification>;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Fichier JSON invalide : impossible de lire le format séquentiel.');
  }

  if (!parsed || (typeof parsed !== 'object' && !Array.isArray(parsed))) {
    throw new Error('Structure JSON non reconnue pour [Workflow command builder séquentiel].');
  }

  let identification: Partial<WorkflowCommandBuilderIdentification> | undefined;
  let rawList: unknown[] = [];

  if (Array.isArray(parsed)) {
    rawList = parsed;
  } else {
    const obj = parsed as Record<string, unknown>;
    if (obj.identification && typeof obj.identification === 'object') {
      identification = obj.identification as Partial<WorkflowCommandBuilderIdentification>;
    }
    if (Array.isArray(obj.sequentialWorkflows)) {
      rawList = obj.sequentialWorkflows;
    } else if (Array.isArray(obj.workflows)) {
      rawList = obj.workflows;
    } else if (Array.isArray(obj.nodes)) {
      rawList = [obj];
    }
  }

  if (rawList.length === 0) {
    throw new Error('Aucun workflow séquentiel trouvé dans le fichier JSON importé.');
  }

  const normalized: SequentialWorkflowDefinition[] = rawList.map((entry, idx) => {
    const item = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const ref = generateCollaborativeReference();
    const nom = typeof item.nom === 'string' && item.nom.trim() ? item.nom.trim() : `Workflow séquentiel importé ${existingCount + idx + 1}`;
    const rawNodes = Array.isArray(item.nodes) ? item.nodes : [];
    const nodes: SequentialWorkflowNode[] = rawNodes.map((n, nIdx) => {
      const nObj = (n && typeof n === 'object' ? n : {}) as Record<string, unknown>;
      const explicitAgentCatalogId = typeof nObj.agentCatalogId === 'string' && nObj.agentCatalogId.trim() ? nObj.agentCatalogId.trim() : undefined;
      const sourceKind: SequentialNodeSourceKind = nObj.sourceKind === 'command_user' || nObj.sourceKind === 'sequential_subflow' || nObj.sourceKind === 'agent_node' ? nObj.sourceKind : explicitAgentCatalogId ? 'agent_node' : 'command_builder';
      const nodeName = typeof nObj.name === 'string' && nObj.name.trim() ? nObj.name.trim() : `Node ${nIdx + 1}`;
      const cmdText = typeof nObj.commandText === 'string' ? nObj.commandText : '';
      const rawMode = typeof nObj.mode === 'string' ? nObj.mode : 'normal';
      const validMode: SequentialNodeMode = rawMode === 'demo' || rawMode === 'avance' || rawMode === 'methodo' || rawMode === 'guide-commandes' || rawMode === 'manuel' ? rawMode : 'normal';
      const tree = nObj.tree && typeof nObj.tree === 'object' && (nObj.tree as WorkflowTreeNode).kind === 'root' ? cloneTreeNodeWithNewIds(nObj.tree as WorkflowTreeNode) : buildTreeFromRawCommandText(nodeName, 'Phase séquentielle', cmdText, false);

      return {
        id: typeof nObj.id === 'string' && nObj.id.trim() ? nObj.id.trim() : nextWorkflowNodeId('seq_node'),
        name: nodeName,
        sourceKind,
        mode: validMode,
        softwareId: typeof nObj.softwareId === 'string' ? nObj.softwareId : undefined,
        availableModes: Array.isArray(nObj.availableModes) ? (nObj.availableModes as Array<{ id: string; label: string; command: string }>) : undefined,
        commandBuilderId: typeof nObj.commandBuilderId === 'string' ? nObj.commandBuilderId : undefined,
        commandUserId: typeof nObj.commandUserId === 'string' ? nObj.commandUserId : undefined,
        subSequentialWorkflowId: typeof nObj.subSequentialWorkflowId === 'string' ? nObj.subSequentialWorkflowId : undefined,
        agentCatalogId: typeof nObj.agentCatalogId === 'string' ? nObj.agentCatalogId : undefined,
        dataConfig: nObj.dataConfig && typeof nObj.dataConfig === 'object' ? cloneDataConfig(nObj.dataConfig as WorkflowDataNodeConfig) : undefined,
        categoryLabel: typeof nObj.categoryLabel === 'string' ? nObj.categoryLabel : undefined,
        referenceCode: typeof nObj.referenceCode === 'string' ? nObj.referenceCode : undefined,
        commandText: cmdText,
        tree,
        enabled: nObj.enabled !== false,
        waitPreviousContext: nObj.waitPreviousContext !== false,
        notes: typeof nObj.notes === 'string' ? nObj.notes : undefined,
      };
    });

    return {
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : nextWorkflowNodeId('seq_wf_imp'),
      sectionName: 'Modélisation client',
      subSectionName: 'Workflow séquentiel',
      nom,
      description: typeof item.description === 'string' ? item.description : '',
      referenceCode: typeof item.referenceCode === 'string' && item.referenceCode.trim() ? item.referenceCode.trim() : ref.reference,
      codeAlpha: typeof item.codeAlpha === 'string' && item.codeAlpha.trim() ? item.codeAlpha.trim() : ref.codeAlpha,
      codeNumerique: typeof item.codeNumerique === 'string' && item.codeNumerique.trim() ? item.codeNumerique.trim() : ref.codeNumerique,
      dateHeure: typeof item.dateHeure === 'string' && item.dateHeure.trim() ? item.dateHeure.trim() : ref.dateHeure,
      nodes,
      createdAt: typeof item.createdAt === 'string' && item.createdAt.trim() ? item.createdAt.trim() : ref.dateHeure,
      updatedAt: Date.now(),
      applied: Boolean(item.applied),
    };
  });

  return { sequentialWorkflows: ensureUniqueSequentialNodeIds(normalized), identification };
}

export function loadSequentialWorkflowsLocal(userId?: string): SequentialWorkflowDefinition[] {
  try {
    const key = `${SEQUENTIAL_WORKFLOWS_STORAGE_PREFIX}${userId || 'default'}`;
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? ensureUniqueSequentialNodeIds(parsed as SequentialWorkflowDefinition[]) : [];
  } catch {
    return [];
  }
}

export function saveSequentialWorkflowsLocal(userId: string | undefined, sequentialWorkflows: SequentialWorkflowDefinition[]): void {
  const deduped = ensureUniqueSequentialNodeIds(sequentialWorkflows);
  try {
    const key = `${SEQUENTIAL_WORKFLOWS_STORAGE_PREFIX}${userId || 'default'}`;
    localStorage.setItem(key, JSON.stringify(deduped));
  } catch {
    // Ignore quota errors
  }
  const dispatchUpdated = () => {
    window.dispatchEvent(new CustomEvent(SEQUENTIAL_WORKFLOWS_UPDATED_EVENT, { detail: { sequentialWorkflows: deduped } }));
  };
  if (typeof queueMicrotask === 'function') {
    queueMicrotask(dispatchUpdated);
  } else {
    Promise.resolve().then(dispatchUpdated);
  }
}
