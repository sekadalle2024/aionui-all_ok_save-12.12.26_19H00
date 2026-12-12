import type {
  AgentBuilderMode,
  AgentDynamicWorkflowPlan,
  AgentWorkspaceActionType,
  AgentWorkspaceChatResponse,
  ScenarioWorkflowConfig,
  ScenarioWorkflowItemConfig,
  SequentialNodeSourceKind,
} from '../src/client/types/clientWorkflow';

export interface WorkspaceWorkflowSummary {
  id: string;
  nom: string;
  referenceCode: string;
  nodesCount: number;
  stepsPreview: string;
}

export interface WorkspaceCommandBuilderSummary {
  id: string;
  name: string;
  category: string;
  referenceCode: string;
}

export interface WorkspaceCommandUserSummary {
  id: string;
  label: string;
  logicielId: string;
  logicielLabel: string;
  phaseLabel: string;
  referenceCode: string;
}

export interface WorkspaceAgentNodeSummary {
  catalogId: string;
  shortLabel: string;
  name: string;
  categoryId: string;
  description: string;
}

export interface WorkspaceActivitySummary {
  id: string;
  titre: string;
  periodicite: string;
  workflowId: string;
  statut: string;
  heureExecution: string;
}

export interface WorkspaceScenarioSummary {
  id: string;
  code: string;
  title: string;
  optionLabel: string;
  description: string;
  subScenarios?: Array<{ id: string; code: string; title: string }>;
}

export interface WorkspaceScenarioWorkflowSummary {
  id: string;
  code: string;
  title: string;
  description: string;
  items: Array<{ scenarioId: string; subScenarioId?: string; checked: boolean; order: number }>;
}

export interface WorkspaceChatPayload {
  mode: AgentBuilderMode;
  message: string;
  history?: Array<{ role: string; content: string }>;
  agentSettings?: {
    systemPrompt?: string;
    apiKeyStatus?: 'actif' | 'inactif';
  };
  authorizedWorkflows?: WorkspaceWorkflowSummary[];
  commandBuilders?: WorkspaceCommandBuilderSummary[];
  commandUsers?: WorkspaceCommandUserSummary[];
  agentNodes?: WorkspaceAgentNodeSummary[];
  activities?: WorkspaceActivitySummary[];
  scenarios?: WorkspaceScenarioSummary[];
  scenarioWorkflows?: WorkspaceScenarioWorkflowSummary[];
}

function normalizeText(input: string): string {
  return String(input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function buildAgentWorkspaceExtraContext(
  payload: WorkspaceChatPayload,
  customSystemPrompt?: string
): string {
  const modeLabel = payload.mode === 'partner' ? 'Partner (Pilotage, Planification & Orchestration)' : 'Intelligent (Chat, Voix & Orchestration dynamique)';
  const workflows = Array.isArray(payload.authorizedWorkflows) ? payload.authorizedWorkflows : [];
  const cmdBuilders = Array.isArray(payload.commandBuilders) ? payload.commandBuilders : [];
  const cmdUsers = Array.isArray(payload.commandUsers) ? payload.commandUsers : [];
  const agentNodes = Array.isArray(payload.agentNodes) ? payload.agentNodes : [];
  const scenarios = Array.isArray(payload.scenarios) ? payload.scenarios : [];
  const scenarioWorkflows = Array.isArray(payload.scenarioWorkflows) ? payload.scenarioWorkflows : [];
  const activities = Array.isArray(payload.activities) ? payload.activities : [];

  const parts: string[] = [];

  if (customSystemPrompt && customSystemPrompt.trim()) {
    parts.push(`# PROMPT SYSTÈME PERSONNALISÉ DE L'AGENT (${modeLabel})\n${customSystemPrompt.trim()}`);
  } else {
    parts.push(`# MODE WORKSPACE ACTIF : Agent ${modeLabel}`);
  }

  parts.push(`# RESSOURCES ET CATALOGUE DISPONIBLES DANS L'ESPACE AGENT
## Workflows séquentiels autorisés (${workflows.length})
${
  workflows.length > 0
    ? workflows
        .slice(0, 25)
        .map((w) => `- id="${w.id}" | nom="${w.nom}" (${w.referenceCode}) | ${w.nodesCount} nodes | étapes: ${w.stepsPreview}`)
        .join('\n')
    : '(Aucun workflow autorisé sélectionné)'
}

## Command Builders client (${cmdBuilders.length})
${
  cmdBuilders.length > 0
    ? cmdBuilders
        .slice(0, 25)
        .map((c) => `- id="${c.id}" | nom="${c.name}" | cat="${c.category}" (${c.referenceCode})`)
        .join('\n')
    : '(Aucun Command Builder)'
}

## Nodes classiques du menu Démarrer (${cmdUsers.length} au total, extrait)
${
  cmdUsers.length > 0
    ? cmdUsers
        .slice(0, 35)
        .map((p) => `- id="${p.id}" | label="${p.label}" | logiciel="${p.logicielLabel}" | phase="${p.phaseLabel}"`)
        .join('\n')
    : '(Aucun node classique transmis)'
}

## Nodes Agent & Data (${agentNodes.length})
${
  agentNodes.length > 0
    ? agentNodes
        .slice(0, 30)
        .map((a) => `- catalogId="${a.catalogId}" | label="${a.shortLabel}" | cat="${a.categoryId}" : ${a.description}`)
        .join('\n')
    : '(Aucun node agent transmis)'
}

## Scénarios invocables par cet Agent (${scenarios.length})
${
  scenarios.length > 0
    ? scenarios
        .map((s) => {
          const subs =
            s.subScenarios && s.subScenarios.length > 0
              ? ` | sous-scénarios: ${s.subScenarios.map((sub) => `${sub.id}="${sub.title}"`).join(', ')}`
              : '';
          return `- id="${s.id}" | code="${s.code}" | titre="${s.title}" | description: ${s.description}${subs}`;
        })
        .join('\n')
    : '(Aucun scénario autorisé dans les paramètres de cet agent)'
}

## Workflows de scénario invocables par cet Agent (${scenarioWorkflows.length})
${
  scenarioWorkflows.length > 0
    ? scenarioWorkflows
        .map((wf) => {
          const checked = [...(wf.items || [])]
            .filter((i) => i.checked)
            .sort((a, b) => a.order - b.order)
            .map((i) => i.scenarioId)
            .join(' -> ');
          return `- id="${wf.id}" | code="${wf.code}" | titre="${wf.title}" | ordre: ${checked || 'aucun'}`;
        })
        .join('\n')
    : '(Aucun workflow de scénario autorisé dans les paramètres de cet agent)'
}${
    activities.length > 0
      ? `\n\n## Activités Gantt planifiées (${activities.length})\n${activities
          .slice(0, 15)
          .map((a) => `- "${a.titre}" (${a.periodicite}, statut: ${a.statut}, workflowId="${a.workflowId}")`)
          .join('\n')}`
      : ''
  }`);

  parts.push(`# PROTOCOLE DE REDIRECTION & D'EXÉCUTION (BLOC ACTION OPTIONNEL)
En plus de ta réponse en français (qui doit utiliser \`query_eaudit_rag\` pour toute question sur le fonctionnement de E-Audit Suite, les commandes, ou la méthodologie), tu peux déclencher une action ou générer un bouton de redirection dans l'interface en terminant ta réponse par UN SEUL bloc :
\`\`\`eaudit_action
{ ... }
\`\`\`
N'invente jamais d'identifiant : utilise UNIQUEMENT les \`id\` / \`catalogId\` listés ci-dessus.
Formats JSON supportés dans \`eaudit_action\` :
1. Exécuter un workflow séquentiel existant :
   \`{"actionType":"execute_workflow","suggestedWorkflowId":"<workflow.id>","autoExecute":true}\`
2. Exécuter un node Command Builder, Node classique, ou Node Agent :
   \`{"actionType":"execute_command_builder"|"execute_command_user"|"execute_agent_node","targetNodeKind":"command_builder"|"command_user"|"agent_node","targetNodeId":"<id>","autoExecute":true}\`
3. Combiner un nouveau workflow dynamique de nodes (si l'utilisateur demande de combiner plusieurs étapes/nodes) :
   \`{"actionType":"compose_dynamic_workflow","autoExecute":false,"dynamicWorkflowPlan":{"nom":"...","description":"...","autoExecute":false,"steps":[{"sourceKind":"command_user"|"command_builder"|"agent_node","targetId":"<id>","label":"...","logicielLabel":"...","reasoning":"..."}]}}\`
4. Rediriger vers un Scénario invocable (pour aider l'utilisateur à comprendre ou configurer un besoin) :
   \`{"actionType":"redirect_scenario","redirectScenario":{"scenarioId":"<scenario.id>","subScenarioId":null,"label":"<titre>","reason":"<courte justification>"}}\`
5. Rediriger vers un Workflow de scénario existant :
   \`{"actionType":"redirect_scenario_workflow","redirectScenarioWorkflow":{"scenarioWorkflowId":"<wf.id>","title":"<titre>","reason":"<courte justification>"}}\`
6. Proposer un Workflow de scénario dynamique (enchaînement personnalisé de scénarios proposés par l'agent, identique au Workflow scénario client) :
   \`{"actionType":"propose_dynamic_scenario_workflow","dynamicScenarioWorkflow":{"title":"Workflow scénario dynamique · ...","description":"...","scenarioIds":["scenario_1","scenario_2"]}}\`

Si la question est purement informative sans intention d'exécution ni besoin de redirection vers un scénario, réponds simplement en Markdown sans bloc \`eaudit_action\`. En revanche, dès que tu expliques un cas pratique qui correspond à un Scénario ou un Workflow de scénario disponible, ajoute volontiers un \`redirect_scenario\`, \`redirect_scenario_workflow\` ou \`propose_dynamic_scenario_workflow\` pertinent afin d'afficher le bouton de redirection dans le chat.`);

  return parts.join('\n\n');
}

function buildScenarioWorkflowFromDynamicSpec(
  rawSpec: Record<string, unknown>,
  payload: WorkspaceChatPayload
): ScenarioWorkflowConfig | null {
  const scenarios = Array.isArray(payload.scenarios) ? payload.scenarios : [];
  if (scenarios.length === 0) return null;

  const validScenarioIds = new Set(scenarios.map((s) => s.id));
  const rawIds = Array.isArray(rawSpec.scenarioIds)
    ? rawSpec.scenarioIds.filter((id): id is string => typeof id === 'string' && validScenarioIds.has(id))
    : [];

  if (rawIds.length === 0) return null;

  const subMap =
    rawSpec.subScenarioMap && typeof rawSpec.subScenarioMap === 'object' && !Array.isArray(rawSpec.subScenarioMap)
      ? (rawSpec.subScenarioMap as Record<string, string>)
      : {};

  const checkedSet = new Set(rawIds);
  const items: ScenarioWorkflowItemConfig[] = [];

  // 1. Checked items in exact order requested by the agent
  rawIds.forEach((scId, idx) => {
    const branch = scenarios.find((s) => s.id === scId);
    const requestedSub = typeof subMap[scId] === 'string' ? subMap[scId] : undefined;
    const validSub = requestedSub && branch?.subScenarios?.some((sub) => sub.id === requestedSub) ? requestedSub : undefined;
    items.push({
      scenarioId: scId,
      ...(validSub ? { subScenarioId: validSub } : {}),
      checked: true,
      order: idx + 1,
    });
  });

  // 2. Remaining scenarios appended unchecked so the UI mirrors client ScenarioWorkflowConfig
  for (const sc of scenarios) {
    if (!checkedSet.has(sc.id)) {
      items.push({
        scenarioId: sc.id,
        checked: false,
        order: items.length + 1,
      });
    }
  }

  const title =
    typeof rawSpec.title === 'string' && rawSpec.title.trim()
      ? rawSpec.title.trim()
      : `Workflow scénario dynamique (${rawIds.length} étapes)`;
  const description =
    typeof rawSpec.description === 'string' && rawSpec.description.trim()
      ? rawSpec.description.trim()
      : `Enchaînement dynamique proposé par l'Agent ${payload.mode === 'partner' ? 'Partner' : 'Intelligent'}.`;

  return {
    id: `wf_scenario_dyn_${Date.now().toString(36)}`,
    code: `WF-DYN-${String(Math.floor(10 + Math.random() * 89))}`,
    title,
    description,
    enabled: true,
    items,
    isDynamic: true,
    createdByAgentMode: payload.mode,
  };
}

export function extractActionFromAgentReply(
  rawReply: string,
  payload: WorkspaceChatPayload
): Omit<AgentWorkspaceChatResponse, 'success'> {
  const blockRegex = /```eaudit_action\s*([\s\S]*?)\s*```/i;
  const match = rawReply.match(blockRegex);
  const cleanReply = rawReply.replace(blockRegex, '').trim();

  if (!match) {
    // Lightweight heuristic ONLY for direct execution commands if model omitted action block
    const inferred = inferDirectExecutionFallback(cleanReply, payload);
    return inferred;
  }

  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(match[1].trim()) as Record<string, unknown>;
  } catch {
    return {
      reply: cleanReply || rawReply,
      actionType: 'chat',
      suggestedWorkflowId: null,
      targetNodeId: null,
      autoExecute: false,
      dynamicWorkflowPlan: null,
    };
  }

  const workflows = payload.authorizedWorkflows || [];
  const cmdBuilders = payload.commandBuilders || [];
  const cmdUsers = payload.commandUsers || [];
  const agentNodes = payload.agentNodes || [];
  const scenarios = payload.scenarios || [];
  const scenarioWorkflows = payload.scenarioWorkflows || [];

  const actionType = (typeof parsed.actionType === 'string' ? parsed.actionType : 'chat') as AgentWorkspaceActionType;
  const autoExecute = Boolean(parsed.autoExecute);

  const result: Omit<AgentWorkspaceChatResponse, 'success'> = {
    reply: cleanReply || 'Action préparée.',
    actionType,
    suggestedWorkflowId: null,
    targetNodeId: null,
    autoExecute,
    dynamicWorkflowPlan: null,
    redirectScenario: null,
    redirectScenarioWorkflow: null,
    dynamicScenarioWorkflow: null,
  };

  if (actionType === 'execute_workflow' && typeof parsed.suggestedWorkflowId === 'string') {
    const foundWf = workflows.find((w) => w.id === parsed.suggestedWorkflowId);
    if (foundWf) {
      result.suggestedWorkflowId = foundWf.id;
      return result;
    }
  }

  if (
    (actionType === 'execute_command_builder' ||
      actionType === 'execute_command_user' ||
      actionType === 'execute_agent_node') &&
    typeof parsed.targetNodeId === 'string'
  ) {
    const kind = parsed.targetNodeKind as SequentialNodeSourceKind | undefined;
    if (actionType === 'execute_command_builder' || kind === 'command_builder') {
      const found = cmdBuilders.find((c) => c.id === parsed.targetNodeId);
      if (found) {
        result.actionType = 'execute_command_builder';
        result.targetNodeKind = 'command_builder';
        result.targetNodeId = found.id;
        return result;
      }
    }
    if (actionType === 'execute_command_user' || kind === 'command_user') {
      const found = cmdUsers.find((u) => u.id === parsed.targetNodeId);
      if (found) {
        result.actionType = 'execute_command_user';
        result.targetNodeKind = 'command_user';
        result.targetNodeId = found.id;
        return result;
      }
    }
    if (actionType === 'execute_agent_node' || kind === 'agent_node') {
      const found = agentNodes.find((a) => a.catalogId === parsed.targetNodeId);
      if (found) {
        result.actionType = 'execute_agent_node';
        result.targetNodeKind = 'agent_node';
        result.targetNodeId = found.catalogId;
        return result;
      }
    }
  }

  if (
    actionType === 'compose_dynamic_workflow' &&
    parsed.dynamicWorkflowPlan &&
    typeof parsed.dynamicWorkflowPlan === 'object'
  ) {
    const rawPlan = parsed.dynamicWorkflowPlan as Record<string, unknown>;
    const rawSteps = Array.isArray(rawPlan.steps) ? rawPlan.steps : [];
    const validSteps = rawSteps
      .map((s) => {
        if (!s || typeof s !== 'object') return null;
        const rec = s as Record<string, unknown>;
        const sk = String(rec.sourceKind || '') as SequentialNodeSourceKind;
        const tid = String(rec.targetId || '');
        const exists =
          (sk === 'command_builder' && cmdBuilders.some((c) => c.id === tid)) ||
          (sk === 'command_user' && cmdUsers.some((u) => u.id === tid)) ||
          (sk === 'agent_node' && agentNodes.some((a) => a.catalogId === tid)) ||
          (sk === 'sequential_subflow' && workflows.some((w) => w.id === tid));
        if (!exists) return null;
        return {
          sourceKind: sk,
          targetId: tid,
          label: String(rec.label || tid),
          logicielLabel: typeof rec.logicielLabel === 'string' ? rec.logicielLabel : undefined,
          reasoning: typeof rec.reasoning === 'string' ? rec.reasoning : undefined,
        };
      })
      .filter((s): s is NonNullable<typeof s> => Boolean(s));

    if (validSteps.length > 0) {
      const plan: AgentDynamicWorkflowPlan = {
        nom: typeof rawPlan.nom === 'string' && rawPlan.nom.trim() ? rawPlan.nom.trim() : 'Workflow dynamique Agent',
        description:
          typeof rawPlan.description === 'string' && rawPlan.description.trim()
            ? rawPlan.description.trim()
            : 'Pipeline dynamique assemblé par l’agent.',
        autoExecute: Boolean(rawPlan.autoExecute ?? autoExecute),
        steps: validSteps,
      };
      result.dynamicWorkflowPlan = plan;
      return result;
    }
  }

  if (parsed.redirectScenario && typeof parsed.redirectScenario === 'object') {
    const rs = parsed.redirectScenario as Record<string, unknown>;
    const branch = scenarios.find((s) => s.id === rs.scenarioId);
    if (branch) {
      const validSub =
        typeof rs.subScenarioId === 'string' && branch.subScenarios?.some((sub) => sub.id === rs.subScenarioId)
          ? rs.subScenarioId
          : null;
      result.actionType = 'redirect_scenario';
      result.redirectScenario = {
        scenarioId: branch.id,
        subScenarioId: validSub,
        label: typeof rs.label === 'string' && rs.label.trim() ? rs.label.trim() : branch.title,
        reason: typeof rs.reason === 'string' ? rs.reason : undefined,
      };
      return result;
    }
  }

  if (parsed.redirectScenarioWorkflow && typeof parsed.redirectScenarioWorkflow === 'object') {
    const rsw = parsed.redirectScenarioWorkflow as Record<string, unknown>;
    const wf = scenarioWorkflows.find((w) => w.id === rsw.scenarioWorkflowId);
    if (wf) {
      result.actionType = 'redirect_scenario_workflow';
      result.redirectScenarioWorkflow = {
        scenarioWorkflowId: wf.id,
        title: typeof rsw.title === 'string' && rsw.title.trim() ? rsw.title.trim() : wf.title,
        reason: typeof rsw.reason === 'string' ? rsw.reason : undefined,
      };
      return result;
    }
  }

  if (parsed.dynamicScenarioWorkflow && typeof parsed.dynamicScenarioWorkflow === 'object') {
    const dyn = buildScenarioWorkflowFromDynamicSpec(
      parsed.dynamicScenarioWorkflow as Record<string, unknown>,
      payload
    );
    if (dyn) {
      result.actionType = 'propose_dynamic_scenario_workflow';
      result.dynamicScenarioWorkflow = dyn;
      return result;
    }
  }

  return {
    ...result,
    actionType: 'chat',
  };
}

export function inferDirectExecutionFallback(
  replyText: string,
  payload: WorkspaceChatPayload
): Omit<AgentWorkspaceChatResponse, 'success'> {
  const msgNorm = normalizeText(payload.message);
  const workflows = payload.authorizedWorkflows || [];
  const cmdUsers = payload.commandUsers || [];
  const agentNodes = payload.agentNodes || [];
  const scenarios = payload.scenarios || [];
  const scenarioWorkflows = payload.scenarioWorkflows || [];

  const wantsExecute = /\b(execute|exécute|lance|demarre|demarres|run)\b/.test(msgNorm);
  const wantsCombine = /\b(combine|compose|assemble|cree un workflow|workflow dynamique)\b/.test(msgNorm);

  if (wantsCombine && (cmdUsers.length > 0 || agentNodes.length > 0)) {
    const pickedSteps: AgentDynamicWorkflowPlan['steps'] = [];
    const eauditNode =
      cmdUsers.find((u) => msgNorm.includes('e-audit') && normalizeText(u.logicielLabel).includes('audit')) ||
      cmdUsers[0];
    if (eauditNode) {
      pickedSteps.push({
        sourceKind: 'command_user',
        targetId: eauditNode.id,
        label: eauditNode.label,
        logicielLabel: eauditNode.logicielLabel,
        reasoning: 'Étape métier sélectionnée depuis le catalogue.',
      });
    }
    const revueNode = agentNodes.find(
      (a) =>
        normalizeText(a.shortLabel).includes('revue') ||
        normalizeText(a.shortLabel).includes('analyst') ||
        normalizeText(a.categoryId).includes('revue')
    );
    if (revueNode) {
      pickedSteps.push({
        sourceKind: 'agent_node',
        targetId: revueNode.catalogId,
        label: revueNode.shortLabel,
        logicielLabel: 'Agents & Nodes',
        reasoning: 'Étape de revue / analyse intelligente.',
      });
    }
    const officeNode = agentNodes.find(
      (a) =>
        normalizeText(a.shortLabel).includes('office') ||
        normalizeText(a.shortLabel).includes('word') ||
        normalizeText(a.shortLabel).includes('excel') ||
        normalizeText(a.catalogId).includes('office')
    );
    if (officeNode && officeNode.catalogId !== revueNode?.catalogId) {
      pickedSteps.push({
        sourceKind: 'agent_node',
        targetId: officeNode.catalogId,
        label: officeNode.shortLabel,
        logicielLabel: 'Export Office',
        reasoning: 'Génération du livrable dans le Répertoire Office.',
      });
    }
    if (pickedSteps.length > 0) {
      return {
        reply: replyText,
        actionType: 'compose_dynamic_workflow',
        autoExecute: false,
        dynamicWorkflowPlan: {
          nom: `Workflow dynamique · ${payload.message.slice(0, 36)}`,
          description: 'Pipeline combiné automatiquement à partir de votre demande.',
          autoExecute: false,
          steps: pickedSteps,
        },
      };
    }
  }

  if (wantsExecute) {
    const matchedWf = workflows.find(
      (w) =>
        msgNorm.includes(normalizeText(w.nom)) ||
        msgNorm.includes(normalizeText(w.referenceCode))
    );
    if (matchedWf) {
      return {
        reply: replyText,
        actionType: 'execute_workflow',
        suggestedWorkflowId: matchedWf.id,
        autoExecute: true,
      };
    }
    const matchedUserCmd = cmdUsers.find(
      (u) =>
        (msgNorm.includes('programme de travail') && normalizeText(u.label).includes('programme de travail')) ||
        msgNorm.includes(normalizeText(u.label))
    );
    if (matchedUserCmd) {
      return {
        reply: replyText,
        actionType: 'execute_command_user',
        targetNodeKind: 'command_user',
        targetNodeId: matchedUserCmd.id,
        autoExecute: true,
      };
    }
  }

  // If explicitly asking to go to a scenario workflow or scenario
  const wantsDynamicScenario =
    /\b(workflow de scenario dynamique|workflow scenario dynamique|parcours dynamique)\b/.test(msgNorm);
  if (wantsDynamicScenario && scenarios.length > 0) {
    const dyn = buildScenarioWorkflowFromDynamicSpec(
      {
        title: `Workflow scénario dynamique · ${payload.mode === 'partner' ? 'Partner' : 'Intelligent'}`,
        description: 'Parcours séquentiel dynamique proposé par l’agent.',
        scenarioIds: scenarios.slice(0, Math.min(2, scenarios.length)).map((s) => s.id),
      },
      payload
    );
    if (dyn) {
      return {
        reply: replyText,
        actionType: 'propose_dynamic_scenario_workflow',
        dynamicScenarioWorkflow: dyn,
      };
    }
  }

  const matchedScenarioWf = scenarioWorkflows.find((w) =>
    msgNorm.includes(normalizeText(w.title)) || msgNorm.includes(normalizeText(w.code))
  );
  if (matchedScenarioWf && /\b(ouvre|redirige|lance|aller|scenario)\b/.test(msgNorm)) {
    return {
      reply: replyText,
      actionType: 'redirect_scenario_workflow',
      redirectScenarioWorkflow: {
        scenarioWorkflowId: matchedScenarioWf.id,
        title: matchedScenarioWf.title,
      },
    };
  }

  const matchedScenario = scenarios.find(
    (s) => msgNorm.includes(normalizeText(s.code)) || msgNorm.includes(normalizeText(s.optionLabel))
  );
  if (matchedScenario && /\b(ouvre|redirige|lance|aller|vers le scenario|scénario)\b/.test(msgNorm)) {
    return {
      reply: replyText,
      actionType: 'redirect_scenario',
      redirectScenario: {
        scenarioId: matchedScenario.id,
        label: matchedScenario.title,
      },
    };
  }

  return {
    reply: replyText,
    actionType: 'chat',
    suggestedWorkflowId: null,
    targetNodeId: null,
    autoExecute: false,
    dynamicWorkflowPlan: null,
  };
}
