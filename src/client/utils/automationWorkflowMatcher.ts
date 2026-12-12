import { getPreintegratedCommandUsers, type CommandUserPreset } from '../components/DemarrerMenu';
import type { ClaraAttachmentPayload } from '../types';
import type {
  AutomationTaskInput,
  OnboardingScenarioId,
  PeriodicityKind,
  SequentialWorkflowDefinition,
  SequentialWorkflowNode,
} from '../types/clientWorkflow';
import { generateCollaborativeReference, nextWorkflowNodeId } from './clientWorkflowEngine';
import { createNodeFromAgentCatalog, createNodeFromCommandUser, extractCommandTextFromTree } from './sequentialWorkflowEngine';
import { getDataCatalogItem, WORKFLOW_DATA_CATALOG } from './workflowDataNodes';

export interface MatchedPlanNodeSpec {
  taskId?: string;
  sourceKind: 'agent_node' | 'command_user';
  catalogId?: string;
  commandUserId?: string;
  nodeName: string;
  reasoning: string;
  variableOverrides?: Record<string, string>;
}

export interface AgentGeneratedWorkflowPlan {
  workflowName: string;
  workflowDescription: string;
  matchedNodes: MatchedPlanNodeSpec[];
}

export interface StandardNodeSummaryForAgent {
  sourceKind: 'agent_node' | 'command_user';
  id: string;
  name: string;
  category: string;
  description: string;
  variableKeys: string[];
}

export function getStandardNodeCatalogForAgent(): StandardNodeSummaryForAgent[] {
  const agentNodes: StandardNodeSummaryForAgent[] = WORKFLOW_DATA_CATALOG.map((item) => ({
    sourceKind: 'agent_node',
    id: item.catalogId,
    name: item.name,
    category: item.categoryId,
    description: item.description,
    variableKeys: item.defaultVariables.map((v) => v.key),
  }));

  const presets: StandardNodeSummaryForAgent[] = getPreintegratedCommandUsers().map((p) => ({
    sourceKind: 'command_user',
    id: p.id,
    name: `${p.logicielLabel} — ${p.label}`,
    category: `${p.phaseLabel}${p.cycleLabel ? ` / ${p.cycleLabel}` : ''}`,
    description: `${p.referenceCode} (${p.logicielLabel} · ${p.phaseLabel}) — ${p.commandText.slice(0, 140)}`,
    variableKeys: ['Processus', 'Etape de mission', 'Directive', 'Nb de lignes'],
  }));

  return [...agentNodes, ...presets];
}

function applyVariableOverridesToNode(node: SequentialWorkflowNode, overrides?: Record<string, string>, task?: AutomationTaskInput): SequentialWorkflowNode {
  if (!node.dataConfig) {
    if (!task) return node;
    const enrichedCmd = `${node.commandText}\n[Tache] = ${task.tache}\n[Document_cible] = ${task.document}\n[Resultat_attendu] = ${task.resultat}\n[Rubrique audit] = ${task.rubrique}`.trim();
    return { ...node, commandText: enrichedCmd };
  }

  const nextVars = node.dataConfig.variables.map((v) => {
    const overrideKey = Object.keys(overrides || {}).find((k) => k.toLowerCase() === v.key.toLowerCase());
    if (overrideKey && overrides?.[overrideKey] !== undefined) {
      return { ...v, value: overrides[overrideKey] };
    }
    if (task) {
      const kLower = v.key.toLowerCase();
      if (kLower === 'tache' || kLower === 'instruction_utilisateur' || kLower === 'instructions') {
        const actionsText =
          task.actions.length > 0
            ? `\nActions détaillées:\n${task.actions.map((a, i) => `${i + 1}. ${a.label}${a.subActions.length > 0 ? ` (${a.subActions.join('; ')})` : ''}`).join('\n')}`
            : '';
        return { ...v, value: `${task.tache} — Résultat attendu: ${task.resultat}${actionsText}`.trim() };
      }
      if (kLower === 'document_cible' || kLower === 'nom_fichier' || kLower === 'exemple_document') {
        return { ...v, value: task.document || v.value };
      }
      if (kLower === 'rubrique_audit' || kLower === 'etape_rattachement') {
        return { ...v, value: task.rubrique || v.value };
      }
      if (kLower === 'requete_rag' || kLower === 'requete_web' || kLower === 'objet_action') {
        return { ...v, value: `${task.tache} (${task.document})`.trim() };
      }
      if (kLower === 'format_sortie' || kLower === 'format_reponse' || kLower === 'sortie_revue' || kLower === 'format_livrable') {
        return { ...v, value: task.resultat || v.value };
      }
    }
    return v;
  });

  const nextDataConfig = {
    ...node.dataConfig,
    variables: nextVars,
  };

  const syncDataInTree = (treeNode: SequentialWorkflowNode['tree']): SequentialWorkflowNode['tree'] => ({
    ...treeNode,
    dataConfig: treeNode.kind === 'data_node' ? nextDataConfig : treeNode.dataConfig,
    children: treeNode.children.map(syncDataInTree),
  });

  const nextTree = syncDataInTree(node.tree);
  return {
    ...node,
    dataConfig: nextDataConfig,
    tree: nextTree,
    commandText: extractCommandTextFromTree(nextTree, false) || node.commandText,
  };
}

function matchSingleTaskDeterministic(task: AutomationTaskInput): MatchedPlanNodeSpec {
  const combined = `${task.tache} ${task.document} ${task.resultat} ${task.rubrique} ${task.actions.map((a) => `${a.label} ${a.subActions.join(' ')}`).join(' ')}`.toLowerCase();

  const presets = getPreintegratedCommandUsers();
  const findPreset = (needle: RegExp): CommandUserPreset | undefined => presets.find((p) => needle.test(`${p.id} ${p.label} ${p.phaseLabel} ${p.cycleLabel || ''}`.toLowerCase()));

  if (/cartograph/i.test(combined)) {
    const preset = findPreset(/cartographie/);
    if (preset) {
      return {
        taskId: task.id,
        sourceKind: 'command_user',
        commandUserId: preset.id,
        nodeName: task.document || preset.label,
        reasoning: `Correspondance directe avec la commande standard « ${preset.label} » (${preset.logicielLabel}).`,
      };
    }
  }
  if (/programme de travail|diligence|pta\b/i.test(combined)) {
    const preset = findPreset(/programme de travail/);
    if (preset) {
      return {
        taskId: task.id,
        sourceKind: 'command_user',
        commandUserId: preset.id,
        nodeName: task.document || preset.label,
        reasoning: `Correspondance avec l’étape standard « ${preset.label} » (${preset.logicielLabel}).`,
      };
    }
  }
  if (/feuille de couverture|test d.?audit|échantillon.*couverture/i.test(combined)) {
    const preset = findPreset(/couverture/);
    if (preset) {
      return {
        taskId: task.id,
        sourceKind: 'command_user',
        commandUserId: preset.id,
        nodeName: task.document || preset.label,
        reasoning: `Correspondance avec « ${preset.label} ».`,
      };
    }
  }
  if (/\bfrap\b|constat.*recommandation/i.test(combined)) {
    const preset = findPreset(/\bfrap\b/);
    if (preset) {
      return {
        taskId: task.id,
        sourceKind: 'command_user',
        commandUserId: preset.id,
        nodeName: task.document || preset.label,
        reasoning: `Correspondance avec la commande standard « ${preset.label} ».`,
      };
    }
  }
  if (/matrice de surveillance|surveillance permanente/i.test(combined)) {
    const preset = findPreset(/surveillance/);
    if (preset) {
      return {
        taskId: task.id,
        sourceKind: 'command_user',
        commandUserId: preset.id,
        nodeName: task.document || preset.label,
        reasoning: `Correspondance avec « ${preset.label} ».`,
      };
    }
  }
  if (/lead\s*schedule|feuille ma[iî]tresse/i.test(combined)) {
    const preset = findPreset(/lead/);
    if (preset) {
      return {
        taskId: task.id,
        sourceKind: 'command_user',
        commandUserId: preset.id,
        nodeName: task.document || preset.label,
        reasoning: `Correspondance avec le module E-revision « ${preset.label} ».`,
      };
    }
  }
  if (/revue analytique|variation.*n\/?n-?1/i.test(combined)) {
    const preset = findPreset(/revue analytique/);
    if (preset) {
      return {
        taskId: task.id,
        sourceKind: 'command_user',
        commandUserId: preset.id,
        nodeName: task.document || preset.label,
        reasoning: `Correspondance avec « ${preset.label} ».`,
      };
    }
  }

  // Standard Agent / [DATA] Nodes matching
  if (/dashboard|recharts|d3|graphique|tableau de bord|kpi/i.test(combined)) {
    return {
      taskId: task.id,
      sourceKind: 'agent_node',
      catalogId: 'node_agent_dashboard',
      nodeName: task.document || 'Agent Dashboard (Recharts / D3)',
      reasoning: 'Modélisation visuelle détectée → Node Agent Dashboard (Recharts / D3).',
    };
  }
  if (/dossier partag[ée]|drive|collecte.*email|dép[oô]t externe|partager.*dossier/i.test(combined)) {
    return {
      taskId: task.id,
      sourceKind: 'agent_node',
      catalogId: 'node_dossier_partage',
      nodeName: task.document || 'Dossier partagé (Drive)',
      reasoning: 'Stockage / dépôt collaboratif avec emails autorisés → Node Dossier Partagé.',
    };
  }
  if (/http|api|curl|webhook|rest/i.test(combined)) {
    return {
      taskId: task.id,
      sourceKind: 'agent_node',
      catalogId: 'node_http_request',
      nodeName: task.document || 'HTTP Request',
      reasoning: 'Appel API / cURL externe détecté → Node HTTP Request.',
    };
  }
  if (/javascript|script js|code js|transformer.*json/i.test(combined)) {
    return {
      taskId: task.id,
      sourceKind: 'agent_node',
      catalogId: 'node_code_js',
      nodeName: task.document || 'Code JavaScript',
      reasoning: 'Traitement algorithmique JS → Node Code JS.',
    };
  }
  if (/word|docx|pptx|xlsx|skill office|gabarit|template|mise en forme|rapport.*mod[eè]le/i.test(combined)) {
    return {
      taskId: task.id,
      sourceKind: 'agent_node',
      catalogId: 'node_agent_skill_office',
      nodeName: task.document || 'Agent Skill Office (Anthropic)',
      reasoning: 'Génération / modélisation selon gabarit Office → Node Agent Skill Office (Anthropic).',
    };
  }
  if (/benford|statistique|échantillon|mus|doublon|ecart|écarts|anomalie|pareto|balance/i.test(combined)) {
    return {
      taskId: task.id,
      sourceKind: 'agent_node',
      catalogId: 'data_analyst',
      nodeName: task.document || 'Data Analyst & Statistiques',
      reasoning: 'Analyse quantitative / détection d’anomalies → Node [DATA Analyst].',
    };
  }
  if (/python|repl/i.test(combined)) {
    return {
      taskId: task.id,
      sourceKind: 'agent_node',
      catalogId: 'node_python_repl',
      nodeName: task.document || 'Agent Python REPL',
      reasoning: 'Calcul analytique avancé → Node Agent Python REPL.',
    };
  }
  if (/veille|réglement|norme|web|recherche internet/i.test(combined)) {
    return {
      taskId: task.id,
      sourceKind: 'agent_node',
      catalogId: 'node_agent_websearch',
      nodeName: task.document || 'Agent Websearch',
      reasoning: 'Recherche normative / réglementaire → Node Agent Websearch.',
    };
  }
  if (/revue|supervision|validation manager|qualit[ée]/i.test(combined)) {
    return {
      taskId: task.id,
      sourceKind: 'agent_node',
      catalogId: 'node_revue_manager',
      nodeName: task.document || 'Agent Revue Manager',
      reasoning: 'Contrôle qualité / revue managériale → Node Agent Revue Manager.',
    };
  }
  if (/relance|pbc|pi[eè]ces attendues|audit[ée]/i.test(combined)) {
    return {
      taskId: task.id,
      sourceKind: 'agent_node',
      catalogId: 'node_relance_audite',
      nodeName: task.document || 'Relance Audité',
      reasoning: 'Relance documentaire audités → Node Relance Audité.',
    };
  }
  if (/email|mail|envoi|courriel/i.test(combined)) {
    return {
      taskId: task.id,
      sourceKind: 'agent_node',
      catalogId: 'node_email',
      nodeName: task.document || 'Email',
      reasoning: 'Notification / diffusion par email → Node Email.',
    };
  }
  if (/extraire|extraction|manuel.*proc[ée]dure|rubrique/i.test(combined)) {
    return {
      taskId: task.id,
      sourceKind: 'agent_node',
      catalogId: 'data_extraction',
      nodeName: task.document || 'Data extraction',
      reasoning: 'Extraction structurée de rubriques depuis documents → Node [DATA Extraction].',
    };
  }
  if (/rag|sémantique|corpus|index/i.test(combined)) {
    return {
      taskId: task.id,
      sourceKind: 'agent_node',
      catalogId: 'data_rag',
      nodeName: task.document || 'DATA RAG Sémantique',
      reasoning: 'Interrogation sémantique de corpus → Node [DATA RAG].',
    };
  }
  if (/cumul|contexte pr[ée]c[ée]dent|contexte data/i.test(combined)) {
    return {
      taskId: task.id,
      sourceKind: 'agent_node',
      catalogId: 'node_contexte_data',
      nodeName: task.document || 'Contexte Data (Cumul JSON)',
      reasoning: 'Agrégation multi-étapes → Node Contexte Data.',
    };
  }

  return {
    taskId: task.id,
    sourceKind: 'agent_node',
    catalogId: 'node_llm_google',
    nodeName: task.document || task.tache || 'LLM Google AI Studio',
    reasoning: 'Traitement cognitif / rédaction structurée sur tâche personnalisée → Node LLM Google AI Studio.',
  };
}

export function buildDeterministicPlanFromTasks(params: {
  workflowName: string;
  businessProfile: string;
  periodicityDetail: string;
  tasks: AutomationTaskInput[];
}): AgentGeneratedWorkflowPlan {
  const matchedNodes: MatchedPlanNodeSpec[] = [];

  if (params.tasks.length > 1) {
    matchedNodes.push({
      sourceKind: 'agent_node',
      catalogId: 'node_trigger',
      nodeName: `Déclencheur · ${params.periodicityDetail || 'Séquence'}`,
      reasoning: 'Point d’entrée automatique de la chaîne d’automatisation.',
      variableOverrides: {
        Type_declencheur: 'Manuel / Lancement séquence',
        Evenement_source: `${params.workflowName} (${params.businessProfile})`,
      },
    });
  }

  for (const task of params.tasks) {
    matchedNodes.push(matchSingleTaskDeterministic(task));
  }

  return {
    workflowName: params.workflowName || 'Workflow automatisé E-audit',
    workflowDescription: `Automatisation générée (${params.businessProfile} · ${params.periodicityDetail}) à partir de ${params.tasks.length} tâche(s) séquentielle(s).`,
    matchedNodes,
  };
}

export function hydrateSequentialWorkflowFromPlan(params: {
  plan: AgentGeneratedWorkflowPlan;
  originScenario: OnboardingScenarioId;
  businessProfile: string;
  periodicityMode: PeriodicityKind;
  periodicityDetail: string;
  tasks: AutomationTaskInput[];
  existingWorkflow?: SequentialWorkflowDefinition | null;
  feedbackMessage?: string;
}): SequentialWorkflowDefinition {
  const presets = getPreintegratedCommandUsers();
  const nodes: SequentialWorkflowNode[] = [];

  for (const spec of params.plan.matchedNodes) {
    const linkedTask = spec.taskId ? params.tasks.find((t) => t.id === spec.taskId) : undefined;
    let builtNode: SequentialWorkflowNode | null = null;

    if (spec.sourceKind === 'command_user' && spec.commandUserId) {
      const preset = presets.find((p) => p.id === spec.commandUserId);
      if (preset) {
        builtNode = createNodeFromCommandUser(preset);
      }
    }

    if (!builtNode) {
      const targetCatalogId = spec.catalogId || 'node_llm_google';
      const catalogItem = getDataCatalogItem(targetCatalogId) || getDataCatalogItem('node_llm_google') || WORKFLOW_DATA_CATALOG[0];
      builtNode = createNodeFromAgentCatalog(catalogItem);
    }

    builtNode = applyVariableOverridesToNode(builtNode, spec.variableOverrides, linkedTask);
    builtNode = {
      ...builtNode,
      name: spec.nodeName || builtNode.name,
      validationStatus: 'en_attente_validation',
      matchedReasoning: spec.reasoning,
      notes: linkedTask
        ? `Tâche: ${linkedTask.tache}\nDocument: ${linkedTask.document}\nRésultat: ${linkedTask.resultat}\nRubrique: ${linkedTask.rubrique}`
        : spec.reasoning,
      taskMeta: linkedTask
        ? {
            tache: linkedTask.tache,
            document: linkedTask.document,
            resultat: linkedTask.resultat,
            rubrique: linkedTask.rubrique,
            actions: linkedTask.actions,
          }
        : undefined,
    };
    nodes.push(builtNode);
  }

  const ref = generateCollaborativeReference();
  const now = Date.now();
  const prevHistory = params.existingWorkflow?.feedbackHistory || [];
  const nextHistory = params.feedbackMessage?.trim()
    ? [...prevHistory, { id: nextWorkflowNodeId('fb'), message: params.feedbackMessage.trim(), timestamp: now }]
    : prevHistory;

  if (params.existingWorkflow) {
    return {
      ...params.existingWorkflow,
      nom: params.plan.workflowName || params.existingWorkflow.nom,
      description: params.plan.workflowDescription || params.existingWorkflow.description,
      nodes,
      updatedAt: now,
      applied: false,
      validationStatus: 'en_attente_validation',
      originScenario: params.originScenario,
      businessProfile: params.businessProfile,
      periodicityMode: params.periodicityMode,
      periodicityDetail: params.periodicityDetail,
      sourceTasks: params.tasks,
      feedbackHistory: nextHistory,
    };
  }

  return {
    id: nextWorkflowNodeId('seq_wf'),
    sectionName: 'Modélisation client',
    subSectionName: 'Workflow séquentiel',
    nom: params.plan.workflowName || 'Workflow automatisé',
    description: params.plan.workflowDescription || 'Workflow généré par l’agent d’onboarding.',
    referenceCode: ref.reference,
    codeAlpha: ref.codeAlpha,
    codeNumerique: ref.codeNumerique,
    dateHeure: ref.dateHeure,
    nodes,
    createdAt: ref.dateHeure,
    updatedAt: now,
    applied: false,
    validationStatus: 'en_attente_validation',
    originScenario: params.originScenario,
    businessProfile: params.businessProfile,
    periodicityMode: params.periodicityMode,
    periodicityDetail: params.periodicityDetail,
    sourceTasks: params.tasks,
    feedbackHistory: nextHistory,
  };
}

export function buildAnthropicOfficeSkillWorkflow(params: {
  workflowName: string;
  businessProfile: string;
  skillChoice: string;
  rubrique: string;
  inputJsonSample: string;
  userContext: string;
  exampleAttachment?: ClaraAttachmentPayload | null;
  includeDataContextNode?: boolean;
  existingWorkflow?: SequentialWorkflowDefinition | null;
  feedbackMessage?: string;
}): SequentialWorkflowDefinition {
  const nodes: SequentialWorkflowNode[] = [];

  if (params.includeDataContextNode) {
    const ctxItem = getDataCatalogItem('node_contexte_data');
    if (ctxItem) {
      let ctxNode = createNodeFromAgentCatalog(ctxItem);
      ctxNode = applyVariableOverridesToNode(ctxNode, {
        Mode_cumul: 'Tous les nœuds précédents',
        Inclure_resume_markdown: 'Oui (JSON brut + résumé Markdown)',
      });
      ctxNode.validationStatus = 'en_attente_validation';
      ctxNode.matchedReasoning = 'Agrège les données JSON des étapes précédentes avant modélisation Office.';
      nodes.push(ctxNode);
    }
  }

  const officeItem = getDataCatalogItem('node_agent_skill_office') || WORKFLOW_DATA_CATALOG[0];
  let officeNode = createNodeFromAgentCatalog(officeItem);
  officeNode = applyVariableOverridesToNode(officeNode, {
    Skill_office_anthropic: params.skillChoice,
    Document_format_exemple: params.exampleAttachment?.name || '{{document_exemple_joint}}',
    Contexte_additionnel_utilisateur: params.userContext || 'Respecter fidèlement les styles, tableaux et rubriques du document exemple.',
    Mode_modelisation_skill: 'Modéliser + générer le script docx-js / ExcelJS prêt à exécuter',
    Input_json_precedent: params.inputJsonSample?.trim() || '{{etape_precedente_json}}',
  });

  if (params.exampleAttachment) {
    const attachIntoDocsGroup = (treeNode: SequentialWorkflowNode['tree']): SequentialWorkflowNode['tree'] => {
      if (treeNode.kind === 'documents_group') {
        const docItem: SequentialWorkflowNode['tree'] = {
          id: nextWorkflowNodeId('doc_ex'),
          name: params.exampleAttachment!.name,
          value: `Document exemple (${params.exampleAttachment!.type})`,
          kind: 'document_item',
          checked: true,
          expanded: false,
          attachment: params.exampleAttachment!,
          children: [],
        };
        return {
          ...treeNode,
          expanded: true,
          children: [docItem, ...treeNode.children],
        };
      }
      return {
        ...treeNode,
        children: treeNode.children.map(attachIntoDocsGroup),
      };
    };
    officeNode.tree = attachIntoDocsGroup(officeNode.tree);
    officeNode.commandText = extractCommandTextFromTree(officeNode.tree, false) || officeNode.commandText;
  }

  officeNode.name = params.workflowName || 'Modélisation Template Anthropic Office';
  officeNode.validationStatus = 'en_attente_validation';
  officeNode.matchedReasoning = `Agent Skill Office Anthropic (${params.skillChoice}) configuré avec document exemple & JSON d'entrée.`;
  officeNode.taskMeta = {
    tache: `Modéliser le template selon ${params.skillChoice}`,
    document: params.exampleAttachment?.name || params.workflowName,
    resultat: 'Document / Modèle structuré prêt à exporter (.docx / .xlsx / .pptx)',
    rubrique: params.rubrique || 'Modélisation Template Office',
  };
  nodes.push(officeNode);

  const ref = generateCollaborativeReference();
  const now = Date.now();
  const prevHistory = params.existingWorkflow?.feedbackHistory || [];
  const nextHistory = params.feedbackMessage?.trim()
    ? [...prevHistory, { id: nextWorkflowNodeId('fb'), message: params.feedbackMessage.trim(), timestamp: now }]
    : prevHistory;

  if (params.existingWorkflow) {
    return {
      ...params.existingWorkflow,
      nom: params.workflowName || params.existingWorkflow.nom,
      description: `Template Anthropic Office Skill (${params.skillChoice}) · ${params.rubrique || 'Mission audit'}`,
      nodes,
      updatedAt: now,
      applied: false,
      validationStatus: 'en_attente_validation',
      originScenario: 'scenario_3',
      businessProfile: params.businessProfile,
      feedbackHistory: nextHistory,
    };
  }

  return {
    id: nextWorkflowNodeId('seq_wf'),
    sectionName: 'Modélisation client',
    subSectionName: 'Workflow séquentiel',
    nom: params.workflowName || 'Template Anthropic Skill Office',
    description: `Modélisation de template avec Agent Skill Office Anthropic (${params.skillChoice}).`,
    referenceCode: ref.reference,
    codeAlpha: ref.codeAlpha,
    codeNumerique: ref.codeNumerique,
    dateHeure: ref.dateHeure,
    nodes,
    createdAt: ref.dateHeure,
    updatedAt: now,
    applied: false,
    validationStatus: 'en_attente_validation',
    originScenario: 'scenario_3',
    businessProfile: params.businessProfile,
    feedbackHistory: nextHistory,
  };
}
