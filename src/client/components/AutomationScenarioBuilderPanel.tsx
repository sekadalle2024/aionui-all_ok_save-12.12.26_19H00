import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  GitBranch,
  Layers,
  Loader2,
  MessageSquare,
  Paperclip,
  Pencil,
  Plus,
  Radio,
  Send,
  Settings2,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { chatApi, onboardingApi } from '../api';
import {
  BUSINESS_PROFILES,
  MISSION_GRANULARITIES,
  PONCTUEL_PERIODICITIES,
  TOP_100_DOCUMENTS,
  inferScenarioBaseMode,
  syncWorkflowItemsWithBranches,
  type Top100DocumentItem,
} from '../data/onboardingRouting';
import type { ClaraAttachmentPayload } from '../types';
import type {
  AutomationActionItem,
  AutomationTaskInput,
  OnboardingRoutingConfig,
  OnboardingScenarioBranchConfig,
  OnboardingScenarioId,
  OnboardingSubScenarioConfig,
  PeriodicityKind,
  ScenarioBaseMode,
  ScenarioWorkflowConfig,
  SequentialWorkflowDefinition,
  SequentialWorkflowNode,
} from '../types/clientWorkflow';
import { nextWorkflowNodeId } from '../utils/clientWorkflowEngine';
import {
  buildAnthropicOfficeSkillWorkflow,
  buildDeterministicPlanFromTasks,
  getStandardNodeCatalogForAgent,
  hydrateSequentialWorkflowFromPlan,
} from '../utils/automationWorkflowMatcher';
import ConversationalTreeValidation, { type ConversationalTreeItem } from './ConversationalTreeValidation';
import LogoShootingStar from './LogoShootingStar';

export interface ScenarioJumpDirective {
  scenarioId: OnboardingScenarioId;
  subScenarioId?: string | null;
  stepTurn?: 'profile' | 'periodicity_mode' | 'periodicity_detail' | 'scenario' | 'sub_scenario' | 's2_source' | 's2_tasks' | 's3_skill' | 's3_example' | 's3_payload' | 'custom_steps';
  scenarioWorkflowId?: string | null;
  nonce: number;
}

export interface AutomationScenarioBuilderPanelProps {
  routingConfig: OnboardingRoutingConfig;
  onUpdateRoutingConfig?: (next: OnboardingRoutingConfig) => void;
  selectedScenarioId: OnboardingScenarioId;
  onSelectScenario: (id: OnboardingScenarioId) => void;
  selectedSubScenarioId?: string | null;
  onSelectSubScenario?: (id: string | null) => void;
  activeScenarioWorkflowId?: string | null;
  onSelectScenarioWorkflow?: (wfId: string | null) => void;
  completedWorkflowScenarioIds?: Record<string, boolean>;
  onAdvanceWorkflowScenario?: () => void;
  jumpDirective?: ScenarioJumpDirective | null;
  businessProfileId: string;
  onChangeBusinessProfile: (id: string) => void;
  periodicityMode: PeriodicityKind;
  onChangePeriodicityMode: (mode: PeriodicityKind) => void;
  periodicityDetail: string;
  onChangePeriodicityDetail: (detail: string) => void;
  feedbackWorkflow: SequentialWorkflowDefinition | null;
  onClearFeedbackWorkflow: () => void;
  onWorkflowTransferredToMenu: (workflow: SequentialWorkflowDefinition) => void;
  onGoToMenu: () => void;
  onTestInSequential: (workflowId: string) => void;
  onThreadAdvance?: () => void;
  onScenarioConfirmedChange?: (confirmed: boolean) => void;
  onResolvedBaseModeChange?: (mode: ScenarioBaseMode) => void;
  onTalkToWorkflowAgent?: (ctx: {
    scenarioId: OnboardingScenarioId;
    scenarioTitle: string;
    subScenarioId?: string | null;
    subScenarioTitle?: string | null;
    scenarioWorkflowId?: string | null;
    scenarioWorkflowTitle?: string | null;
    openVoice?: boolean;
  }) => void;
  resetNonce?: number;
}

type ChatTurnKey =
  | 'profile'
  | 'periodicity_mode'
  | 'periodicity_detail'
  | 'scenario'
  | 'sub_scenario'
  | 's2_source'
  | 's2_tasks'
  | 's2_review'
  | 's3_skill'
  | 's3_example'
  | 's3_payload'
  | 's3_review'
  | 'custom_steps';

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Impossible de lire le fichier sélectionné.'));
    reader.readAsDataURL(file);
  });
}

function collectCheckedLeafIds(nodes: ConversationalTreeItem[], out: Set<string>): void {
  for (const node of nodes) {
    if (node.children && node.children.length > 0) {
      collectCheckedLeafIds(node.children, out);
    } else if (node.selectable !== false && node.checked) {
      out.add(node.id);
    }
  }
}

function buildTop100Tree(
  docs: Top100DocumentItem[],
  checkedIds: Set<string>
): ConversationalTreeItem[] {
  const byDomain = new Map<string, Top100DocumentItem[]>();
  for (const doc of docs) {
    const list = byDomain.get(doc.domain) || [];
    list.push(doc);
    byDomain.set(doc.domain, list);
  }
  return Array.from(byDomain.entries()).map(([domain, items], idx) => {
    const children: ConversationalTreeItem[] = items.map((doc) => ({
      id: `top100_${doc.rank}`,
      label: `#${doc.rank} · ${doc.title}`,
      meta: `${doc.rubrique} · ${doc.frequencyLabel} · Tâche : ${doc.defaultTask}`,
      checked: checkedIds.has(`top100_${doc.rank}`),
      selectable: true,
    }));
    const allChecked = children.length > 0 && children.every((c) => Boolean(c.checked));
    return {
      id: `domain_${idx}_${domain}`,
      label: `${domain} (${items.length})`,
      meta: 'Catégorie documentaire',
      checked: allChecked,
      expanded: idx < 2,
      selectable: true,
      children,
    };
  });
}

function buildTasksTree(
  tasks: AutomationTaskInput[],
  checkedTaskIds: Set<string>
): ConversationalTreeItem[] {
  return tasks.map((task, idx) => {
    const actionChildren: ConversationalTreeItem[] = task.actions.map((act, aIdx) => ({
      id: act.id,
      label: `Action ${aIdx + 1} · ${act.label || 'Action sans titre'}`,
      meta: act.subActions.length > 0 ? `Sous-actions : ${act.subActions.join(' · ')}` : undefined,
      checked: checkedTaskIds.has(task.id),
      selectable: false,
    }));
    return {
      id: task.id,
      label: `Étape ${idx + 1} · ${task.tache || task.document || 'Nouvelle tâche'}`,
      meta: [
        task.document ? `Doc : ${task.document}` : '',
        task.resultat ? `Résultat : ${task.resultat}` : '',
        task.rubrique ? `Rubrique : ${task.rubrique}` : '',
      ]
        .filter(Boolean)
        .join(' · '),
      checked: checkedTaskIds.has(task.id),
      expanded: idx === tasks.length - 1,
      selectable: true,
      children: actionChildren,
    };
  });
}

function buildWorkflowNodesValidationTree(
  wf: SequentialWorkflowDefinition,
  checkedNodeIds: Set<string>
): ConversationalTreeItem[] {
  return [
    {
      id: `wf_root_${wf.id}`,
      label: `${wf.nom} (${wf.referenceCode})`,
      meta: `${wf.nodes.length} node(s) séquentiel(s) généré(s)`,
      expanded: true,
      selectable: true,
      checked: wf.nodes.length > 0 && wf.nodes.every((n) => checkedNodeIds.has(n.id)),
      children: wf.nodes.map((node, idx) => {
        const metaChildren: ConversationalTreeItem[] = [];
        if (node.taskMeta) {
          metaChildren.push({
            id: `${node.id}_meta`,
            label: `${node.taskMeta.tache || node.name}`,
            meta: `Document : ${node.taskMeta.document || '—'} · Résultat : ${node.taskMeta.resultat || '—'} · Rubrique : ${node.taskMeta.rubrique || '—'}`,
            selectable: false,
          });
        }
        if (node.dataConfig && node.dataConfig.variables.length > 0) {
          metaChildren.push({
            id: `${node.id}_vars`,
            label: `Paramètres du node (${node.dataConfig.variables.length})`,
            meta: node.dataConfig.variables
              .slice(0, 4)
              .map((v) => `${v.key}: ${v.value ? v.value.slice(0, 32) : 'auto'}`)
              .join(' · '),
            selectable: false,
          });
        }
        return {
          id: node.id,
          label: `${String(idx + 1).padStart(2, '0')}. ${node.name}`,
          meta: node.matchedReasoning || node.categoryLabel || node.sourceKind,
          checked: checkedNodeIds.has(node.id),
          expanded: false,
          selectable: true,
          children: metaChildren,
        };
      }),
    },
  ];
}

export const AutomationScenarioBuilderPanel: React.FC<AutomationScenarioBuilderPanelProps> = ({
  routingConfig,
  onUpdateRoutingConfig,
  selectedScenarioId,
  onSelectScenario,
  selectedSubScenarioId: propSelectedSubScenarioId,
  onSelectSubScenario,
  activeScenarioWorkflowId: propActiveScenarioWorkflowId,
  onSelectScenarioWorkflow,
  completedWorkflowScenarioIds = {},
  onAdvanceWorkflowScenario,
  jumpDirective,
  businessProfileId,
  onChangeBusinessProfile,
  periodicityMode,
  onChangePeriodicityMode,
  periodicityDetail,
  onChangePeriodicityDetail,
  feedbackWorkflow,
  onClearFeedbackWorkflow,
  onWorkflowTransferredToMenu,
  onGoToMenu,
  onTestInSequential,
  onThreadAdvance,
  onScenarioConfirmedChange,
  onResolvedBaseModeChange,
  onTalkToWorkflowAgent,
  resetNonce,
}) => {
  const activeProfile = useMemo(
    () => BUSINESS_PROFILES.find((p) => p.id === businessProfileId) || BUSINESS_PROFILES[0],
    [businessProfileId]
  );

  // Chat confirmation progression
  const [confirmedTurns, setConfirmedTurns] = useState<Record<string, boolean>>({});
  const [editingTurn, setEditingTurn] = useState<ChatTurnKey | null>(null);
  const [customProfileLabel, setCustomProfileLabel] = useState('');
  const [customPeriodModeLabel, setCustomPeriodModeLabel] = useState('');
  const [customPeriodDetailInput, setCustomPeriodDetailInput] = useState('');

  // Local fallback states for sub-scenario & workflow scénario if parent doesn't supply them
  const [internalSubScenarioId, setInternalSubScenarioId] = useState<string | null>(null);
  const selectedSubScenarioId = propSelectedSubScenarioId !== undefined ? propSelectedSubScenarioId : internalSubScenarioId;
  const setSelectedSubScenarioId = (id: string | null) => {
    setInternalSubScenarioId(id);
    onSelectSubScenario?.(id);
  };

  const [internalWorkflowId, setInternalWorkflowId] = useState<string | null>(null);
  const activeScenarioWorkflowId = propActiveScenarioWorkflowId !== undefined ? propActiveScenarioWorkflowId : internalWorkflowId;
  const setActiveScenarioWorkflowId = (id: string | null) => {
    setInternalWorkflowId(id);
    onSelectScenarioWorkflow?.(id);
  };

  // Inline Scenario / Sub-scenario & Workflow scénario creators
  const [showScenarioCreator, setShowScenarioCreator] = useState(false);
  const [newScenarioTitle, setNewScenarioTitle] = useState('');
  const [newScenarioDesc, setNewScenarioDesc] = useState('');
  const [newScenarioBaseMode, setNewScenarioBaseMode] = useState<ScenarioBaseMode>('scenario_2');
  const [newScenarioHasSub, setNewScenarioHasSub] = useState(false);
  const [newScenarioSubTitles, setNewScenarioSubTitles] = useState('');

  const [showSubScenarioManager, setShowSubScenarioManager] = useState(false);
  const [newSubTitle, setNewSubTitle] = useState('');
  const [newSubDesc, setNewSubDesc] = useState('');

  const [showWorkflowCreator, setShowWorkflowCreator] = useState(false);
  const [newWorkflowTitle, setNewWorkflowTitle] = useState('Workflow scénario personnalisé');
  const [newWorkflowCheckedMap, setNewWorkflowCheckedMap] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    routingConfig.branches.forEach((b) => {
      map[b.id] = true;
    });
    return map;
  });

  // Custom scenario step checklist state
  const [checkedCustomStepIds, setCheckedCustomStepIds] = useState<Set<string>>(() => new Set());
  const [customStepNotes, setCustomStepNotes] = useState('');

  // Inline custom inputs inside chat turns
  const [inlineInput, setInlineInput] = useState('');

  // Scenario 2 states
  const [s2SourceChoice, setS2SourceChoice] = useState<'top100' | 'manual' | null>(null);
  const [top100ProfileOnly, setTop100ProfileOnly] = useState(true);
  const [checkedTop100Ids, setCheckedTop100Ids] = useState<Set<string>>(() => new Set());
  const [tasks, setTasks] = useState<AutomationTaskInput[]>([]);
  const [checkedTaskIds, setCheckedTaskIds] = useState<Set<string>>(() => new Set());
  const [workflowName, setWorkflowName] = useState(`Automatisation · ${activeProfile.shortLabel}`);

  // Quick Task Draft inputs inside Turn 6B
  const [draftTache, setDraftTache] = useState('');
  const [draftDocument, setDraftDocument] = useState('');
  const [draftResultat, setDraftResultat] = useState('');
  const [draftRubrique, setDraftRubrique] = useState('');
  const [draftActionsText, setDraftActionsText] = useState('');
  const [showDetailedTaskForm, setShowDetailedTaskForm] = useState(false);

  // Feedback & Generation
  const [feedbackComment, setFeedbackComment] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [proposedWorkflow, setProposedWorkflow] = useState<SequentialWorkflowDefinition | null>(null);
  const [checkedGeneratedNodeIds, setCheckedGeneratedNodeIds] = useState<Set<string>>(() => new Set());
  const [transferredDone, setTransferredDone] = useState(false);

  // Scenario 3 states
  const [skillChoice, setSkillChoice] = useState('Auto (détecté selon le document exemple)');
  const [officeWorkflowName, setOfficeWorkflowName] = useState('Template Mission · Agent Skill Office');
  const [officeRubrique, setOfficeRubrique] = useState('');
  const [officeAttachment, setOfficeAttachment] = useState<ClaraAttachmentPayload | null>(null);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [officeJsonInput, setOfficeJsonInput] = useState(
    '{\n  "processus": "Achats & Fournisseurs",\n  "constats": [\n    { "reference": "FRAP-01", "risque": "Validation commande absente", "criticite": "Critique" }\n  ]\n}'
  );
  const [officeUserContext, setOfficeUserContext] = useState(
    'Reproduire exactement les titres, colonnes, tableaux et la charte du document exemple joint.'
  );
  const [includeContextDataNode, setIncludeContextDataNode] = useState(true);

  const officeFileRef = useRef<HTMLInputElement | null>(null);

  const notifyAdvance = () => {
    window.setTimeout(() => {
      onThreadAdvance?.();
    }, 50);
  };

  useEffect(() => {
    onScenarioConfirmedChange?.(Boolean(confirmedTurns.scenario));
  }, [confirmedTurns.scenario, onScenarioConfirmedChange]);

  useEffect(() => {
    if (!resetNonce) return;
    setConfirmedTurns({});
    setEditingTurn(null);
    setSelectedSubScenarioId(null);
    setActiveScenarioWorkflowId(null);
    setS2SourceChoice(null);
    setTasks([]);
    setCheckedTaskIds(new Set());
    setCheckedTop100Ids(new Set());
    setProposedWorkflow(null);
    setTransferredDone(false);
    setGenerationError(null);
    setFeedbackComment('');
    setInlineInput('');
  }, [resetNonce]);

  // Sync when user returns from 12. Workflow Menu with a workflow to refine
  useEffect(() => {
    if (!feedbackWorkflow) return;
    const isSc3 = feedbackWorkflow.originScenario === 'scenario_3';
    onSelectScenario(isSc3 ? 'scenario_3' : 'scenario_2');
    if (feedbackWorkflow.periodicityMode) onChangePeriodicityMode(feedbackWorkflow.periodicityMode);
    if (feedbackWorkflow.periodicityDetail) onChangePeriodicityDetail(feedbackWorkflow.periodicityDetail);

    setWorkflowName(feedbackWorkflow.nom || `Automatisation · ${activeProfile.shortLabel}`);
    if (feedbackWorkflow.sourceTasks && feedbackWorkflow.sourceTasks.length > 0) {
      setTasks(feedbackWorkflow.sourceTasks);
      setCheckedTaskIds(new Set(feedbackWorkflow.sourceTasks.map((t) => t.id)));
    } else if (feedbackWorkflow.nodes.length > 0) {
      const rebuilt: AutomationTaskInput[] = feedbackWorkflow.nodes.map((n, idx) => ({
        id: nextWorkflowNodeId('auto_task'),
        stepOrder: idx + 1,
        tache: n.taskMeta?.tache || n.name,
        document: n.taskMeta?.document || '',
        resultat: n.taskMeta?.resultat || '',
        rubrique: n.taskMeta?.rubrique || '',
        actions: n.taskMeta?.actions || [],
      }));
      setTasks(rebuilt);
      setCheckedTaskIds(new Set(rebuilt.map((t) => t.id)));
    }

    if (isSc3) {
      setOfficeWorkflowName(feedbackWorkflow.nom || 'Template Mission · Agent Skill Office');
    }

    setS2SourceChoice('manual');
    setProposedWorkflow(null);
    setTransferredDone(false);
    setGenerationError(null);
    setEditingTurn(null);
    setConfirmedTurns({
      profile: true,
      periodicity_mode: true,
      periodicity_detail: true,
      scenario: true,
      s2_source: true,
      ...(isSc3 ? { s3_skill: true } : {}),
    });
    notifyAdvance();
  }, [feedbackWorkflow]);

  const activeBranch = useMemo(
    () => routingConfig.branches.find((b) => b.id === selectedScenarioId) || routingConfig.branches[0],
    [routingConfig.branches, selectedScenarioId]
  );

  const enabledSubScenarios = useMemo(
    () => (activeBranch?.subScenarios || []).filter((s) => s.enabled),
    [activeBranch]
  );

  const activeSubScenario = useMemo(
    () => enabledSubScenarios.find((s) => s.id === selectedSubScenarioId) || null,
    [enabledSubScenarios, selectedSubScenarioId]
  );

  const effectiveBaseMode: ScenarioBaseMode = useMemo(() => {
    if (activeSubScenario?.baseMode) return activeSubScenario.baseMode;
    return inferScenarioBaseMode(activeBranch);
  }, [activeBranch, activeSubScenario]);

  useEffect(() => {
    onResolvedBaseModeChange?.(effectiveBaseMode);
  }, [effectiveBaseMode, onResolvedBaseModeChange]);

  const scenarioWorkflows = useMemo(
    () => (routingConfig.scenarioWorkflows || []).filter((w) => w.enabled),
    [routingConfig.scenarioWorkflows]
  );

  const activeScenarioWorkflow = useMemo(
    () => scenarioWorkflows.find((w) => w.id === activeScenarioWorkflowId) || null,
    [activeScenarioWorkflowId, scenarioWorkflows]
  );

  const orderedCheckedWorkflowItems = useMemo(() => {
    if (!activeScenarioWorkflow) return [];
    return [...activeScenarioWorkflow.items]
      .filter((item) => item.checked)
      .sort((a, b) => a.order - b.order);
  }, [activeScenarioWorkflow]);

  const nextScenarioInWorkflow = useMemo(() => {
    if (!activeScenarioWorkflow) return null;
    const idx = orderedCheckedWorkflowItems.findIndex((i) => i.scenarioId === selectedScenarioId);
    if (idx < 0 || idx + 1 >= orderedCheckedWorkflowItems.length) return null;
    const nextItem = orderedCheckedWorkflowItems[idx + 1];
    return routingConfig.branches.find((b) => b.id === nextItem.scenarioId) || null;
  }, [activeScenarioWorkflow, orderedCheckedWorkflowItems, routingConfig.branches, selectedScenarioId]);

  // Handle direct jumps from the Scenario Navigation Menu or Workflow Scénario step switcher
  useEffect(() => {
    if (!jumpDirective) return;
    const targetBranch = routingConfig.branches.find((b) => b.id === jumpDirective.scenarioId);
    if (!targetBranch) return;
    const subList = (targetBranch.subScenarios || []).filter((s) => s.enabled);
    const hasSub = subList.length > 0;
    const targetSubId = jumpDirective.subScenarioId !== undefined ? jumpDirective.subScenarioId : null;

    if (jumpDirective.scenarioWorkflowId !== undefined) {
      setActiveScenarioWorkflowId(jumpDirective.scenarioWorkflowId);
    }
    onSelectScenario(targetBranch.id);
    setSelectedSubScenarioId(targetSubId);
    setProposedWorkflow(null);
    setTransferredDone(false);
    setGenerationError(null);

    const stepTurn = jumpDirective.stepTurn;
    if (stepTurn === 'profile' || stepTurn === 'periodicity_mode' || stepTurn === 'periodicity_detail' || stepTurn === 'scenario') {
      setEditingTurn(stepTurn);
      setConfirmedTurns((prev) => ({
        ...prev,
        profile: stepTurn !== 'profile' ? true : prev.profile,
        periodicity_mode: stepTurn !== 'profile' && stepTurn !== 'periodicity_mode' ? true : prev.periodicity_mode,
        periodicity_detail: stepTurn === 'scenario' ? true : prev.periodicity_detail,
      }));
    } else {
      setEditingTurn(null);
      setConfirmedTurns({
        profile: true,
        periodicity_mode: true,
        periodicity_detail: true,
        scenario: true,
        sub_scenario: !hasSub || Boolean(targetSubId) || stepTurn !== 'sub_scenario',
        ...(stepTurn === 's2_tasks' ? { s2_source: true } : {}),
        ...(stepTurn === 's3_example' ? { s3_skill: true } : {}),
        ...(stepTurn === 's3_payload' ? { s3_skill: true, s3_example: true } : {}),
      });
      if (stepTurn === 's2_tasks' && !s2SourceChoice) {
        setS2SourceChoice('manual');
      }
    }
    if (targetBranch.steps.length > 0) {
      setCheckedCustomStepIds(new Set(targetBranch.steps.map((s) => s.id)));
    }
    notifyAdvance();
  }, [jumpDirective?.nonce]);

  // Filtered Top 100 docs for TreeView
  const visibleTop100Docs = useMemo(() => {
    if (!top100ProfileOnly) return TOP_100_DOCUMENTS;
    const scoped = TOP_100_DOCUMENTS.filter((d) => d.profiles.includes(businessProfileId));
    return scoped.length > 0 ? scoped : TOP_100_DOCUMENTS;
  }, [businessProfileId, top100ProfileOnly]);

  const top100Tree = useMemo(
    () => buildTop100Tree(visibleTop100Docs, checkedTop100Ids),
    [visibleTop100Docs, checkedTop100Ids]
  );

  const tasksTree = useMemo(
    () => buildTasksTree(tasks, checkedTaskIds),
    [tasks, checkedTaskIds]
  );

  const generatedWorkflowTree = useMemo(
    () => (proposedWorkflow ? buildWorkflowNodesValidationTree(proposedWorkflow, checkedGeneratedNodeIds) : []),
    [proposedWorkflow, checkedGeneratedNodeIds]
  );

  const customStepsTree: ConversationalTreeItem[] = useMemo(() => {
    const steps = activeSubScenario?.steps && activeSubScenario.steps.length > 0 ? activeSubScenario.steps : activeBranch?.steps || [];
    return steps.map((st, idx) => ({
      id: st.id,
      label: `${String(idx + 1).padStart(2, '0')}. ${st.title}`,
      meta: `${st.description}${st.conditionNote ? ` · ${st.conditionNote}` : ''}`,
      checked: checkedCustomStepIds.has(st.id),
      selectable: true,
    }));
  }, [activeBranch, activeSubScenario, checkedCustomStepIds]);

  // Compute which turn is currently active
  const currentActiveTurn: ChatTurnKey | null = useMemo(() => {
    if (editingTurn) return editingTurn;
    if (!confirmedTurns.profile) return 'profile';
    if (!confirmedTurns.periodicity_mode) return 'periodicity_mode';
    if (!confirmedTurns.periodicity_detail) return 'periodicity_detail';
    if (!confirmedTurns.scenario) return 'scenario';

    if (enabledSubScenarios.length > 0 && !confirmedTurns.sub_scenario) {
      return 'sub_scenario';
    }

    if (effectiveBaseMode === 'scenario_2') {
      if (!confirmedTurns.s2_source) return 's2_source';
      if (!confirmedTurns.s2_tasks) return 's2_tasks';
      if (!confirmedTurns.s2_review) return 's2_review';
    }
    if (effectiveBaseMode === 'scenario_3') {
      if (!confirmedTurns.s3_skill) return 's3_skill';
      if (!confirmedTurns.s3_example) return 's3_example';
      if (!confirmedTurns.s3_payload) return 's3_payload';
      if (!confirmedTurns.s3_review) return 's3_review';
    }
    if (effectiveBaseMode === 'custom') {
      if (!confirmedTurns.custom_steps) return 'custom_steps';
    }
    return null;
  }, [confirmedTurns, editingTurn, effectiveBaseMode, enabledSubScenarios.length]);

  const isTurnInteractive = (turn: ChatTurnKey) => currentActiveTurn === turn;

  const confirmTurn = (turn: ChatTurnKey) => {
    setConfirmedTurns((prev) => ({ ...prev, [turn]: true }));
    if (editingTurn === turn) setEditingTurn(null);
    setInlineInput('');
    notifyAdvance();
  };

  const activateScenarioBranch = (branch: OnboardingScenarioBranchConfig, keepWorkflow = false) => {
    if (!keepWorkflow) {
      setActiveScenarioWorkflowId(null);
    }
    onSelectScenario(branch.id);
    setSelectedSubScenarioId(null);
    setGenerationError(null);
    setProposedWorkflow(null);
    setTransferredDone(false);
    setS2SourceChoice(null);
    const subCount = (branch.subScenarios || []).filter((s) => s.enabled).length;
    setCheckedCustomStepIds(new Set((branch.steps || []).map((s) => s.id)));
    setConfirmedTurns((prev) => ({
      ...prev,
      scenario: true,
      sub_scenario: subCount === 0,
      s2_source: false,
      s2_tasks: false,
      s2_review: false,
      s3_skill: false,
      s3_example: false,
      s3_payload: false,
      s3_review: false,
      custom_steps: false,
    }));
    if (editingTurn === 'scenario') setEditingTurn(null);
    notifyAdvance();
  };

  const activateScenarioWorkflow = (wf: ScenarioWorkflowConfig) => {
    const checkedItems = [...wf.items].filter((i) => i.checked).sort((a, b) => a.order - b.order);
    const firstItem = checkedItems[0];
    const firstBranch = (firstItem && routingConfig.branches.find((b) => b.id === firstItem.scenarioId)) || routingConfig.branches[0];
    setActiveScenarioWorkflowId(wf.id);
    if (firstBranch) {
      activateScenarioBranch(firstBranch, true);
      if (firstItem?.subScenarioId) {
        setSelectedSubScenarioId(firstItem.subScenarioId);
        setConfirmedTurns((prev) => ({ ...prev, sub_scenario: true }));
      }
    }
  };

  const handleToggleWorkflowItemCheck = (wfId: string, scenarioId: string) => {
    if (!onUpdateRoutingConfig) return;
    const nextWorkflows = (routingConfig.scenarioWorkflows || []).map((wf) => {
      if (wf.id !== wfId) return wf;
      const toggled = wf.items.map((item) =>
        item.scenarioId === scenarioId ? { ...item, checked: !item.checked } : item
      );
      return {
        ...wf,
        items: syncWorkflowItemsWithBranches(toggled, routingConfig.branches, false),
      };
    });
    onUpdateRoutingConfig({
      ...routingConfig,
      updatedAt: Date.now(),
      scenarioWorkflows: nextWorkflows,
    });
  };

  const handleMoveWorkflowItem = (wfId: string, scenarioId: string, direction: -1 | 1) => {
    if (!onUpdateRoutingConfig) return;
    const nextWorkflows = (routingConfig.scenarioWorkflows || []).map((wf) => {
      if (wf.id !== wfId) return wf;
      const checked = [...wf.items].filter((i) => i.checked).sort((a, b) => a.order - b.order);
      const unchecked = wf.items.filter((i) => !i.checked);
      const idx = checked.findIndex((i) => i.scenarioId === scenarioId);
      const target = idx + direction;
      if (idx < 0 || target < 0 || target >= checked.length) return wf;
      const [moved] = checked.splice(idx, 1);
      checked.splice(target, 0, moved);
      const reindexed = [...checked, ...unchecked].map((it, i) => ({ ...it, order: i + 1 }));
      return { ...wf, items: reindexed };
    });
    onUpdateRoutingConfig({
      ...routingConfig,
      updatedAt: Date.now(),
      scenarioWorkflows: nextWorkflows,
    });
  };

  const handleUpdateWorkflowItemSubScenario = (wfId: string, scenarioId: string, subScenarioId: string) => {
    if (!onUpdateRoutingConfig) return;
    const nextWorkflows = (routingConfig.scenarioWorkflows || []).map((wf) => {
      if (wf.id !== wfId) return wf;
      return {
        ...wf,
        items: wf.items.map((item) =>
          item.scenarioId === scenarioId ? { ...item, subScenarioId: subScenarioId || undefined } : item
        ),
      };
    });
    onUpdateRoutingConfig({
      ...routingConfig,
      updatedAt: Date.now(),
      scenarioWorkflows: nextWorkflows,
    });
  };

  const handleCreateCustomScenario = () => {
    const title = newScenarioTitle.trim();
    if (!title || !onUpdateRoutingConfig) return;
    const id = `scenario_custom_${Date.now().toString(36)}`;
    const code = `SC-${String(routingConfig.branches.length + 1).padStart(2, '0')}`;
    const parsedSubs: OnboardingSubScenarioConfig[] = newScenarioHasSub
      ? newScenarioSubTitles
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
          .map((subTitle, idx) => ({
            id: `${id}_sub_${idx + 1}`,
            code: `${code}.${idx + 1}`,
            title: subTitle,
            optionLabel: subTitle,
            description: `Sous-scénario de ${title}`,
            enabled: true,
            baseMode: newScenarioBaseMode,
          }))
      : [];

    const newBranch: OnboardingScenarioBranchConfig = {
      id,
      code,
      title: `${code} · ${title}`,
      optionLabel: title,
      description: newScenarioDesc.trim() || `Scénario personnalisé (${parsedSubs.length} sous-scénario${parsedSubs.length > 1 ? 's' : ''})`,
      conditionExpression: `SI besoin == '${id}'`,
      enabled: true,
      entryTab: 'besoins',
      accentColor: '#f59e0b',
      baseMode: newScenarioBaseMode,
      subScenarios: parsedSubs,
      steps: [
        { id: `${id}_step_1`, order: 1, title: 'Cadrage & Collecte contexte', description: `Paramètres du scénario ${title}`, targetTab: 'besoins', conditionNote: 'Étape initiale' },
        { id: `${id}_step_2`, order: 2, title: 'Modélisation & Validation', description: 'Génération des nodes et transfert Workflow Menu', targetTab: 'menu', conditionNote: 'Validation finale' },
      ],
    };

    const nextBranches = [...routingConfig.branches, newBranch];
    const nextWorkflows = (routingConfig.scenarioWorkflows || []).map((wf) => ({
      ...wf,
      items: syncWorkflowItemsWithBranches(wf.items, nextBranches, false),
    }));

    onUpdateRoutingConfig({
      ...routingConfig,
      updatedAt: Date.now(),
      branches: nextBranches,
      scenarioWorkflows: nextWorkflows,
    });

    setNewScenarioTitle('');
    setNewScenarioDesc('');
    setNewScenarioHasSub(false);
    setNewScenarioSubTitles('');
    setShowScenarioCreator(false);
    activateScenarioBranch(newBranch);
  };

  const handleAddSubScenarioToActive = () => {
    const title = newSubTitle.trim();
    if (!title || !activeBranch || !onUpdateRoutingConfig) return;
    const currentSubs = activeBranch.subScenarios || [];
    const createdSub: OnboardingSubScenarioConfig = {
      id: `${activeBranch.id}_sub_${Date.now().toString(36)}`,
      code: `${activeBranch.code}.${currentSubs.length + 1}`,
      title,
      optionLabel: title,
      description: newSubDesc.trim() || `Sous-scénario optionnel de ${activeBranch.title}`,
      enabled: true,
      baseMode: inferScenarioBaseMode(activeBranch),
    };
    const nextBranches = routingConfig.branches.map((b) =>
      b.id === activeBranch.id ? { ...b, subScenarios: [...currentSubs, createdSub] } : b
    );
    onUpdateRoutingConfig({
      ...routingConfig,
      updatedAt: Date.now(),
      branches: nextBranches,
    });
    setNewSubTitle('');
    setNewSubDesc('');
    setSelectedSubScenarioId(createdSub.id);
    setConfirmedTurns((prev) => ({ ...prev, sub_scenario: false }));
  };

  const handleRemoveSubScenarioFromActive = (subId: string) => {
    if (!activeBranch || !onUpdateRoutingConfig) return;
    const nextBranches = routingConfig.branches.map((b) =>
      b.id === activeBranch.id
        ? { ...b, subScenarios: (b.subScenarios || []).filter((s) => s.id !== subId) }
        : b
    );
    onUpdateRoutingConfig({
      ...routingConfig,
      updatedAt: Date.now(),
      branches: nextBranches,
    });
    if (selectedSubScenarioId === subId) {
      setSelectedSubScenarioId(null);
    }
  };

  const handleCreateScenarioWorkflow = () => {
    const title = newWorkflowTitle.trim();
    if (!title || !onUpdateRoutingConfig) return;
    const items = routingConfig.branches.map((b, idx) => ({
      scenarioId: b.id,
      checked: Boolean(newWorkflowCheckedMap[b.id]),
      order: idx + 1,
    }));
    const synced = syncWorkflowItemsWithBranches(items, routingConfig.branches, false);
    if (!synced.some((i) => i.checked)) {
      synced[0] = { ...synced[0], checked: true };
    }
    const createdWf: ScenarioWorkflowConfig = {
      id: `wf_scenario_${Date.now().toString(36)}`,
      code: `WF-SC-${String((routingConfig.scenarioWorkflows?.length || 0) + 1).padStart(2, '0')}`,
      title,
      description: 'Enchaînement séquentiel personnalisé des scénarios cochés.',
      enabled: true,
      items: synced,
    };
    onUpdateRoutingConfig({
      ...routingConfig,
      updatedAt: Date.now(),
      scenarioWorkflows: [...(routingConfig.scenarioWorkflows || []), createdWf],
    });
    setShowWorkflowCreator(false);
    activateScenarioWorkflow(createdWf);
  };

  // Top 100 selection -> Tasks
  const handleConfirmTop100Tree = () => {
    const selectedDocs = TOP_100_DOCUMENTS.filter((d) => checkedTop100Ids.has(`top100_${d.rank}`));
    if (selectedDocs.length === 0) return;

    const newTasks: AutomationTaskInput[] = selectedDocs.map((doc, idx) => ({
      id: nextWorkflowNodeId('auto_task'),
      stepOrder: idx + 1,
      tache: doc.defaultTask,
      document: doc.title,
      resultat: doc.defaultResult,
      rubrique: doc.rubrique,
      actions: [],
    }));
    setTasks((prev) => {
      const existingDocs = new Set(prev.map((p) => p.document.toLowerCase()));
      const merged = [
        ...prev,
        ...newTasks.filter((t) => !existingDocs.has(t.document.toLowerCase())),
      ].map((t, i) => ({ ...t, stepOrder: i + 1 }));
      setCheckedTaskIds(new Set(merged.map((m) => m.id)));
      return merged;
    });
    confirmTurn('s2_source');
  };

  // Add task from quick chat line ("Tache | Document | Resultat | Rubrique") or structured fields
  const handleAddDraftTask = (quickText?: string) => {
    let tache = draftTache.trim();
    let doc = draftDocument.trim();
    let res = draftResultat.trim();
    let rub = draftRubrique.trim();

    if (quickText && quickText.trim()) {
      const parts = quickText.split('|').map((s) => s.trim());
      tache = parts[0] || quickText.trim();
      doc = parts[1] || doc || `Document · ${tache.slice(0, 32)}`;
      res = parts[2] || res || `Livrable structuré pour ${tache.slice(0, 32)}`;
      rub = parts[3] || rub || 'Audit / Contrôle';
    }

    if (!tache && !doc && !res && !rub) return;

    const actions: AutomationActionItem[] = draftActionsText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        const [labelPart, subsPart] = line.split(':');
        return {
          id: nextWorkflowNodeId('act'),
          label: (labelPart || line).trim(),
          subActions: subsPart
            ? subsPart
                .split(';')
                .map((s) => s.trim())
                .filter(Boolean)
            : [],
        };
      });

    const created: AutomationTaskInput = {
      id: nextWorkflowNodeId('auto_task'),
      stepOrder: tasks.length + 1,
      tache: tache || doc,
      document: doc || tache,
      resultat: res || 'Livrable modélisé',
      rubrique: rub || 'Rubrique générale',
      actions,
    };

    setTasks((prev) => [...prev, created]);
    setCheckedTaskIds((prev) => new Set([...prev, created.id]));
    setDraftTache('');
    setDraftDocument('');
    setDraftResultat('');
    setDraftRubrique('');
    setDraftActionsText('');
    setInlineInput('');
    notifyAdvance();
  };

  const applyGeneratedWorkflow = (wf: SequentialWorkflowDefinition) => {
    setProposedWorkflow(wf);
    setCheckedGeneratedNodeIds(new Set(wf.nodes.map((n) => n.id)));
    setTransferredDone(false);
    confirmTurn('s2_tasks');
    setConfirmedTurns((prev) => ({ ...prev, s2_review: false }));
    notifyAdvance();
  };

  const handleGenerateWithAgent = async (mode: 'gemini' | 'standard', customFeedback?: string) => {
    const activeTasks = tasks.filter((t) => checkedTaskIds.has(t.id));
    if (activeTasks.length === 0) {
      setGenerationError('Ajoutez ou cochez au moins une tâche séquentielle avant de générer.');
      return;
    }

    const fbMsg = (customFeedback ?? feedbackComment).trim();
    const resolvedPeriodicityDetail = customPeriodDetailInput || periodicityDetail;

    if (mode === 'standard') {
      setGenerationError(null);
      const plan = buildDeterministicPlanFromTasks({
        workflowName: workflowName.trim() || `Automatisation · ${customProfileLabel || activeProfile.shortLabel}`,
        businessProfile: customProfileLabel || activeProfile.label,
        periodicityDetail: resolvedPeriodicityDetail,
        tasks: activeTasks,
      });
      const hydrated = hydrateSequentialWorkflowFromPlan({
        plan,
        originScenario: 'scenario_2',
        businessProfile: customProfileLabel || activeProfile.label,
        periodicityMode,
        periodicityDetail: resolvedPeriodicityDetail,
        tasks: activeTasks,
        existingWorkflow: feedbackWorkflow || proposedWorkflow,
        feedbackMessage: fbMsg || undefined,
      });
      applyGeneratedWorkflow(hydrated);
      setFeedbackComment('');
      return;
    }

    setIsGenerating(true);
    setGenerationError(null);
    try {
      const catalogSummary = getStandardNodeCatalogForAgent();
      const baseWf = feedbackWorkflow || proposedWorkflow;
      const existingSummary = baseWf
        ? `Workflow "${baseWf.nom}" (${baseWf.nodes.length} nodes): ${baseWf.nodes
            .map((n, i) => `${i + 1}. ${n.name} [${n.agentCatalogId || n.commandUserId || n.sourceKind}]`)
            .join(', ')}`
        : undefined;

      const res = await onboardingApi.generateSequentialWorkflow({
        workflowName: workflowName.trim() || `Automatisation · ${customProfileLabel || activeProfile.shortLabel}`,
        businessProfile: customProfileLabel || activeProfile.label,
        periodicityMode,
        periodicityDetail: resolvedPeriodicityDetail,
        tasks: activeTasks,
        catalogSummary,
        feedbackMessage: fbMsg || undefined,
        existingWorkflowSummary: existingSummary,
      });

      const hydrated = hydrateSequentialWorkflowFromPlan({
        plan: res.plan,
        originScenario: 'scenario_2',
        businessProfile: customProfileLabel || activeProfile.label,
        periodicityMode,
        periodicityDetail: resolvedPeriodicityDetail,
        tasks: activeTasks,
        existingWorkflow: baseWf,
        feedbackMessage: fbMsg || undefined,
      });
      applyGeneratedWorkflow(hydrated);
      setFeedbackComment('');
    } catch (err) {
      setGenerationError(err instanceof Error ? err.message : 'Erreur Agent Gemini.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleUploadExampleDoc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingAttachment(true);
    setGenerationError(null);
    try {
      const base64 = await fileToBase64(file);
      const res = await chatApi.extractAttachments([
        {
          name: file.name,
          filename: file.name,
          mimeType: file.type || 'application/octet-stream',
          base64Content: base64,
        },
      ]);
      if (res.success && Array.isArray(res.attachments) && res.attachments[0]) {
        setOfficeAttachment(res.attachments[0]);
      }
    } catch (err) {
      setGenerationError(err instanceof Error ? err.message : 'Impossible d’extraire ce document exemple.');
    } finally {
      setUploadingAttachment(false);
    }
  };

  const handleGenerateOfficeSkill = () => {
    const wf = buildAnthropicOfficeSkillWorkflow({
      workflowName: officeWorkflowName.trim() || 'Template Mission · Agent Skill Office',
      businessProfile: customProfileLabel || activeProfile.label,
      skillChoice,
      rubrique: officeRubrique.trim() || 'Template Livrable Mission',
      inputJsonSample: officeJsonInput,
      userContext: officeUserContext,
      exampleAttachment: officeAttachment,
      includeDataContextNode: includeContextDataNode,
      existingWorkflow: feedbackWorkflow?.originScenario === 'scenario_3' ? feedbackWorkflow : proposedWorkflow,
      feedbackMessage: feedbackComment.trim() || undefined,
    });
    setProposedWorkflow(wf);
    setCheckedGeneratedNodeIds(new Set(wf.nodes.map((n) => n.id)));
    setTransferredDone(false);
    confirmTurn('s3_payload');
    setConfirmedTurns((prev) => ({ ...prev, s3_review: false }));
    setFeedbackComment('');
  };

  const handleConfirmTransferToMenu = (target: 'menu' | 'sequentiel') => {
    if (!proposedWorkflow) return;
    const validatedNodes: SequentialWorkflowNode[] = proposedWorkflow.nodes
      .filter((n) => checkedGeneratedNodeIds.has(n.id))
      .map((n) => ({ ...n, validationStatus: 'en_attente_validation' }));

    const finalWf: SequentialWorkflowDefinition = {
      ...proposedWorkflow,
      nodes: validatedNodes.length > 0 ? validatedNodes : proposedWorkflow.nodes,
      validationStatus: 'en_attente_validation',
      applied: false,
      updatedAt: Date.now(),
    };

    onWorkflowTransferredToMenu(finalWf);
    setProposedWorkflow(finalWf);
    setTransferredDone(true);
    if (selectedScenarioId === 'scenario_2') confirmTurn('s2_review');
    if (selectedScenarioId === 'scenario_3') confirmTurn('s3_review');

    if (target === 'menu') {
      onGoToMenu();
    } else {
      onTestInSequential(finalWf.id);
    }
  };

  const renderUserBubble = (text: string, turn: ChatTurnKey, subnote?: string) => (
    <div className='flex flex-col items-end gap-1'>
      <div
        className='rounded-2xl rounded-tr-sm border px-4 py-2 text-[13px] font-medium max-w-md'
        style={{
          backgroundColor: 'var(--cp-user-bubble-bg)',
          color: 'var(--cp-user-bubble-text)',
          borderColor: 'var(--cp-user-bubble-border)',
        }}
      >
        {text}
      </div>
      <div className='flex items-center gap-1.5 text-[11px] text-[var(--cp-text-muted)]'>
        {subnote && <span>{subnote} ·</span>}
        <button
          type='button'
          onClick={() => {
            setEditingTurn(turn);
            setInlineInput('');
            notifyAdvance();
          }}
          className='inline-flex items-center gap-1 hover:text-[var(--cp-text-primary)] underline underline-offset-2 cursor-pointer'
        >
          <Pencil className='w-2.5 h-2.5' />
          <span>Modifier</span>
        </button>
      </div>
    </div>
  );

  const renderAssistantBubble = (text: string, aide?: string) => (
    <div className='flex items-start gap-3'>
      <LogoShootingStar size='sm' className='mt-0.5 shrink-0' />
      <div className='rounded-2xl rounded-tl-sm border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-4 py-2.5 text-[13.5px] text-[var(--cp-text-primary)] max-w-xl leading-relaxed'>
        <span>{text}</span>
        {aide && <span className='ml-1.5 text-xs text-[var(--cp-text-muted)]'>{aide}</span>}
      </div>
    </div>
  );

  const handleLaunchWorkflowAgent = (openVoice = false) => {
    if (!onTalkToWorkflowAgent || !activeBranch) return;
    onTalkToWorkflowAgent({
      scenarioId: activeBranch.id,
      scenarioTitle: activeBranch.title,
      subScenarioId: activeSubScenario?.id ?? null,
      subScenarioTitle: activeSubScenario?.title ?? null,
      scenarioWorkflowId: activeScenarioWorkflow?.id ?? null,
      scenarioWorkflowTitle: activeScenarioWorkflow?.title ?? null,
      openVoice,
    });
  };

  return (
    <div className='space-y-4'>
      {onTalkToWorkflowAgent && activeBranch && (
        <div className='flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-3.5 py-2.5'>
          <div className='flex items-center gap-2 min-w-0'>
            <Sparkles className='w-4 h-4 text-[var(--cp-accent-bg)] shrink-0' />
            <div className='min-w-0'>
              <div className='flex items-center gap-1.5 flex-wrap'>
                <span className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>
                  {activeScenarioWorkflow ? activeScenarioWorkflow.title : activeBranch.title}
                </span>
                {activeScenarioWorkflow?.isDynamic && (
                  <span className='rounded px-1.5 py-0.5 bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] text-[10px] font-semibold'>
                    Workflow scénario dynamique
                  </span>
                )}
              </div>
              <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>
                {activeSubScenario
                  ? `${activeBranch.code} · ${activeSubScenario.title}`
                  : activeBranch.description}
              </div>
            </div>
          </div>

          <div className='flex items-center gap-1.5 shrink-0'>
            <button
              type='button'
              data-demo-id='btn-talk-workflow-agent'
              onClick={() => handleLaunchWorkflowAgent(false)}
              className='inline-flex items-center gap-1.5 rounded-full cp-accent-btn px-3.5 py-1.5 text-xs font-semibold cursor-pointer shadow-2xs'
            >
              <MessageSquare className='w-3.5 h-3.5' />
              <span>Parler à l’agent workflow</span>
            </button>
            <button
              type='button'
              onClick={() => handleLaunchWorkflowAgent(true)}
              title='Ouvrir en discussion vocale live avec l’agent workflow'
              className='inline-flex items-center gap-1 rounded-full border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] px-2.5 py-1.5 text-xs font-medium text-[var(--cp-text-primary)] cursor-pointer'
            >
              <Radio className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' />
              <span>Live</span>
            </button>
          </div>
        </div>
      )}

      {feedbackWorkflow && (
        <div className='flex items-center justify-between gap-2 text-[11px] text-[var(--cp-text-muted)] pb-2 border-b border-[var(--cp-border-subtle)]'>
          <span>
            Itération en cours avec l’Agent sur « <strong className='text-[var(--cp-text-primary)]'>{feedbackWorkflow.nom}</strong> »
          </span>
          <button
            type='button'
            onClick={() => {
              onClearFeedbackWorkflow();
              setConfirmedTurns({});
              setTasks([]);
              setProposedWorkflow(null);
              setS2SourceChoice(null);
            }}
            className='underline hover:text-[var(--cp-text-primary)] cursor-pointer'
          >
            Démarrer un nouveau parcours
          </button>
        </div>
      )}

      {/* TURN 1 : PROFIL MÉTIER */}
      <div className='space-y-2.5'>
        {renderAssistantBubble(
          'Pour calibrer votre modèle mental d’automatisation, quel est votre profil métier ?',
          isTurnInteractive('profile') ? 'Votre rôle cible.' : undefined
        )}

        {isTurnInteractive('profile') ? (
          <div className='pl-10 space-y-2.5'>
            <div className='flex flex-wrap gap-2'>
              {BUSINESS_PROFILES.map((prof) => {
                const selected = !customProfileLabel && prof.id === businessProfileId;
                return (
                  <button
                    key={prof.id}
                    type='button'
                    title={prof.focus}
                    onClick={() => {
                      setCustomProfileLabel('');
                      onChangeBusinessProfile(prof.id);
                      if (!feedbackWorkflow) setWorkflowName(`Automatisation · ${prof.shortLabel}`);
                      confirmTurn('profile');
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                      selected
                        ? 'border-[var(--cp-accent-bg)] cp-accent-btn font-semibold'
                        : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)]'
                    }`}
                  >
                    <span>{prof.shortLabel}</span>
                  </button>
                );
              })}
            </div>

            <div className='flex items-center gap-2 max-w-md'>
              <input
                type='text'
                value={inlineInput}
                onChange={(e) => setInlineInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && inlineInput.trim()) {
                    e.preventDefault();
                    setCustomProfileLabel(inlineInput.trim());
                    if (!feedbackWorkflow) setWorkflowName(`Automatisation · ${inlineInput.trim()}`);
                    confirmTurn('profile');
                  }
                }}
                placeholder='Autre profil métier (ex: Auditeur IT, Trésorier)...'
                className='flex-1 rounded-full border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-3.5 py-1.5 text-xs text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-muted)] focus:outline-none focus:border-[var(--cp-accent-bg)]'
              />
              <button
                type='button'
                disabled={!inlineInput.trim()}
                onClick={() => {
                  setCustomProfileLabel(inlineInput.trim());
                  if (!feedbackWorkflow) setWorkflowName(`Automatisation · ${inlineInput.trim()}`);
                  confirmTurn('profile');
                }}
                className='inline-flex items-center gap-1 rounded-full cp-accent-btn px-3 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer'
              >
                <Send className='w-3 h-3' />
                <span>Valider</span>
              </button>
            </div>
          </div>
        ) : (
          renderUserBubble(customProfileLabel || activeProfile.shortLabel, 'profile')
        )}
      </div>

      {/* TURN 2 : PÉRIODICITÉ (TYPE DE DOCUMENTS) */}
      {confirmedTurns.profile && (
        <div className='space-y-2.5'>
          {renderAssistantBubble(
            'Sur quelle périodicité souhaitez-vous automatiser vos documents ?',
            isTurnInteractive('periodicity_mode') ? 'Plan périodique ou étapes de mission.' : undefined
          )}

          {isTurnInteractive('periodicity_mode') ? (
            <div className='pl-10 space-y-2.5'>
              <div className='flex flex-wrap gap-2'>
                <button
                  type='button'
                  onClick={() => {
                    setCustomPeriodModeLabel('');
                    onChangePeriodicityMode('ponctuel');
                    onChangePeriodicityDetail('Mensuel');
                    setCustomPeriodDetailInput('');
                    confirmTurn('periodicity_mode');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    !customPeriodModeLabel && periodicityMode === 'ponctuel'
                      ? 'border-[var(--cp-accent-bg)] cp-accent-btn font-semibold'
                      : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)]'
                  }`}
                >
                  <span>Documents ponctuels sur le plan</span>
                </button>
                <button
                  type='button'
                  onClick={() => {
                    setCustomPeriodModeLabel('');
                    onChangePeriodicityMode('mission');
                    onChangePeriodicityDetail('Par Tâches séquentielles');
                    setCustomPeriodDetailInput('');
                    confirmTurn('periodicity_mode');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    !customPeriodModeLabel && periodicityMode === 'mission'
                      ? 'border-[var(--cp-accent-bg)] cp-accent-btn font-semibold'
                      : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)]'
                  }`}
                >
                  <span>Documents d’activités de mission</span>
                </button>
              </div>

              <div className='flex items-center gap-2 max-w-md'>
                <input
                  type='text'
                  value={inlineInput}
                  onChange={(e) => setInlineInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && inlineInput.trim()) {
                      e.preventDefault();
                      setCustomPeriodModeLabel(inlineInput.trim());
                      confirmTurn('periodicity_mode');
                    }
                  }}
                  placeholder='Autre rythme ou cadre documentaire...'
                  className='flex-1 rounded-full border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-3.5 py-1.5 text-xs text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-muted)] focus:outline-none focus:border-[var(--cp-accent-bg)]'
                />
                <button
                  type='button'
                  disabled={!inlineInput.trim()}
                  onClick={() => {
                    setCustomPeriodModeLabel(inlineInput.trim());
                    confirmTurn('periodicity_mode');
                  }}
                  className='inline-flex items-center gap-1 rounded-full cp-accent-btn px-3 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer'
                >
                  <Send className='w-3 h-3' />
                  <span>Valider</span>
                </button>
              </div>
            </div>
          ) : (
            renderUserBubble(
              customPeriodModeLabel ||
                (periodicityMode === 'ponctuel'
                  ? 'Documents ponctuels sur le plan'
                  : 'Documents d’activités de mission'),
              'periodicity_mode'
            )
          )}
        </div>
      )}

      {/* TURN 3 : GRANULARITÉ PÉRIODICITÉ */}
      {confirmedTurns.periodicity_mode && (
        <div className='space-y-2.5'>
          {renderAssistantBubble(
            periodicityMode === 'ponctuel'
              ? 'À quelle fréquence ces documents ponctuels sont-ils produits ?'
              : 'À quel niveau de vos activités de mission souhaitez-vous travailler ?'
          )}

          {isTurnInteractive('periodicity_detail') ? (
            <div className='pl-10 space-y-2.5'>
              <div className='flex flex-wrap gap-2'>
                {(periodicityMode === 'ponctuel' ? PONCTUEL_PERIODICITIES : MISSION_GRANULARITIES).map((item) => {
                  const active = !customPeriodDetailInput && periodicityDetail === item.label;
                  return (
                    <button
                      key={item.id}
                      type='button'
                      title={item.description}
                      onClick={() => {
                        setCustomPeriodDetailInput('');
                        onChangePeriodicityDetail(item.label);
                        confirmTurn('periodicity_detail');
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--cp-accent-bg)] cp-accent-btn font-semibold'
                          : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)]'
                      }`}
                    >
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className='flex items-center gap-2 max-w-md'>
                <input
                  type='text'
                  value={inlineInput}
                  onChange={(e) => setInlineInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && inlineInput.trim()) {
                      e.preventDefault();
                      setCustomPeriodDetailInput(inlineInput.trim());
                      onChangePeriodicityDetail(inlineInput.trim());
                      confirmTurn('periodicity_detail');
                    }
                  }}
                  placeholder='Préciser une autre granularité...'
                  className='flex-1 rounded-full border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-3.5 py-1.5 text-xs text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-muted)] focus:outline-none focus:border-[var(--cp-accent-bg)]'
                />
                <button
                  type='button'
                  disabled={!inlineInput.trim()}
                  onClick={() => {
                    setCustomPeriodDetailInput(inlineInput.trim());
                    onChangePeriodicityDetail(inlineInput.trim());
                    confirmTurn('periodicity_detail');
                  }}
                  className='inline-flex items-center gap-1 rounded-full cp-accent-btn px-3 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer'
                >
                  <Send className='w-3 h-3' />
                  <span>Valider</span>
                </button>
              </div>
            </div>
          ) : (
            renderUserBubble(customPeriodDetailInput || periodicityDetail, 'periodicity_detail')
          )}
        </div>
      )}

      {/* TURN 4 : PIVOT BESOIN -> ROUTAGE DES SCÉNARIOS, SOUS-SCÉNARIOS & WORKFLOWS DE SCÉNARIO */}
      {confirmedTurns.periodicity_detail && (
        <div className='space-y-2.5'>
          {renderAssistantBubble(
            routingConfig.needsQuestionPrompt || 'Que souhaitez-vous faire principalement aujourd’hui ?',
            isTurnInteractive('scenario') ? 'Choisissez un scénario ou lancez un Workflow scénario séquentiel.' : undefined
          )}

          {isTurnInteractive('scenario') ? (
            <div className='pl-10 space-y-3'>
              {/* Scénarios individuels */}
              <div className='flex flex-wrap gap-2'>
                {routingConfig.branches
                  .filter((b) => b.enabled)
                  .map((branch) => {
                    const isSelected = branch.id === selectedScenarioId && confirmedTurns.scenario && !activeScenarioWorkflowId;
                    const subCount = (branch.subScenarios || []).filter((s) => s.enabled).length;
                    return (
                      <button
                        key={branch.id}
                        type='button'
                        title={branch.description}
                        onClick={() => activateScenarioBranch(branch, false)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-[var(--cp-accent-bg)] cp-accent-btn font-semibold'
                            : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)]'
                        }`}
                      >
                        <span>{branch.title}</span>
                        {subCount > 0 && (
                          <span className='text-[10.5px] opacity-75 tabular-nums'>
                            · {subCount} sous-scén.
                          </span>
                        )}
                      </button>
                    );
                  })}
              </div>

              {/* Workflows de scénario (enchaînement séquentiel de scénarios) */}
              {scenarioWorkflows.length > 0 && (
                <div className='space-y-1.5 pt-1'>
                  <div className='text-[11px] font-medium text-[var(--cp-text-muted)]'>
                    Workflows de scénario (enchaînement séquentiel dans l’ordre)
                  </div>
                  <div className='flex flex-wrap gap-2'>
                    {scenarioWorkflows.map((wf) => {
                      const checkedCount = wf.items.filter((i) => i.checked).length;
                      const isActiveWf = wf.id === activeScenarioWorkflowId && confirmedTurns.scenario;
                      return (
                        <button
                          key={wf.id}
                          type='button'
                          title={wf.description}
                          onClick={() => activateScenarioWorkflow(wf)}
                          className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-medium text-left transition-colors cursor-pointer ${
                            isActiveWf
                              ? 'border-[var(--cp-accent-bg)] cp-accent-btn font-semibold'
                              : 'border-[var(--cp-border-strong)] bg-[var(--cp-surface-bg)] text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)]'
                          }`}
                        >
                          <GitBranch className='w-3.5 h-3.5 shrink-0 text-[var(--cp-accent-bg)]' />
                          <span>{wf.title}</span>
                          {wf.isDynamic && (
                            <span className='rounded px-1.5 py-0.5 bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] text-[10px] font-semibold'>
                              Dynamique
                            </span>
                          )}
                          <span className='text-[10.5px] opacity-75 tabular-nums'>
                            · {checkedCount}/{wf.items.length} cochés
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Actions conversationnelles pour créer scénarios / workflows de scénario */}
              {onUpdateRoutingConfig && (
                <div className='flex flex-wrap items-center gap-3 text-[11px] text-[var(--cp-text-muted)] pt-0.5'>
                  <button
                    type='button'
                    onClick={() => {
                      setShowScenarioCreator((v) => !v);
                      setShowWorkflowCreator(false);
                    }}
                    className='inline-flex items-center gap-1 underline hover:text-[var(--cp-text-primary)] cursor-pointer'
                  >
                    <Plus className='w-3 h-3' />
                    <span>Créer un scénario / sous-scénario</span>
                  </button>
                  <button
                    type='button'
                    onClick={() => {
                      const nextMap: Record<string, boolean> = {};
                      routingConfig.branches.forEach((b) => {
                        nextMap[b.id] = true;
                      });
                      setNewWorkflowCheckedMap(nextMap);
                      setShowWorkflowCreator((v) => !v);
                      setShowScenarioCreator(false);
                    }}
                    className='inline-flex items-center gap-1 underline hover:text-[var(--cp-text-primary)] cursor-pointer'
                  >
                    <Layers className='w-3 h-3' />
                    <span>Créer un Workflow scénario</span>
                  </button>
                </div>
              )}

              {/* Créateur inline de Scénario + Sous-scénarios optionnels */}
              {showScenarioCreator && onUpdateRoutingConfig && (
                <div className='rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-3.5 space-y-2.5'>
                  <div className='flex items-center justify-between gap-2'>
                    <span className='text-xs font-semibold text-[var(--cp-text-primary)]'>Nouveau scénario (sous-scénarios optionnels)</span>
                    <button type='button' onClick={() => setShowScenarioCreator(false)} className='text-[11px] text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] cursor-pointer'>
                      Fermer
                    </button>
                  </div>
                  <div className='grid grid-cols-1 sm:grid-cols-2 gap-2'>
                    <input
                      type='text'
                      value={newScenarioTitle}
                      onChange={(e) => setNewScenarioTitle(e.target.value)}
                      placeholder='Titre du scénario (ex: Audit Trésorerie)...'
                      className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs text-[var(--cp-text-primary)]'
                    />
                    <select
                      value={newScenarioBaseMode}
                      onChange={(e) => setNewScenarioBaseMode(e.target.value as ScenarioBaseMode)}
                      className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs text-[var(--cp-text-primary)]'
                    >
                      <option value='scenario_2'>Mode : Automatisation Workflow + Top 100</option>
                      <option value='scenario_1'>Mode : Parcours guidé commandes Démarrer</option>
                      <option value='scenario_3'>Mode : Template Agent Skill Office</option>
                      <option value='custom'>Mode : Étapes séquentielles personnalisées</option>
                    </select>
                  </div>
                  <input
                    type='text'
                    value={newScenarioDesc}
                    onChange={(e) => setNewScenarioDesc(e.target.value)}
                    placeholder='Description rapide (optionnel)...'
                    className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs text-[var(--cp-text-primary)]'
                  />
                  <label className='inline-flex items-center gap-2 text-xs text-[var(--cp-text-primary)] cursor-pointer'>
                    <input
                      type='checkbox'
                      checked={newScenarioHasSub}
                      onChange={(e) => setNewScenarioHasSub(e.target.checked)}
                      className='rounded border-[var(--cp-border-strong)]'
                    />
                    <span>Ajouter des sous-scénarios lorsque ce scénario est activé (décoché = aucun sous-scénario)</span>
                  </label>
                  {newScenarioHasSub && (
                    <textarea
                      rows={2}
                      value={newScenarioSubTitles}
                      onChange={(e) => setNewScenarioSubTitles(e.target.value)}
                      placeholder='Un titre de sous-scénario par ligne (ex: Contrôle caisse&#10;Rapprochement bancaire)...'
                      className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs text-[var(--cp-text-primary)]'
                    />
                  )}
                  <div className='flex justify-end'>
                    <button
                      type='button'
                      disabled={!newScenarioTitle.trim()}
                      onClick={handleCreateCustomScenario}
                      className='inline-flex items-center gap-1 rounded-full cp-accent-btn px-3.5 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer'
                    >
                      <Plus className='w-3.5 h-3.5' />
                      <span>Créer et activer</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Créateur inline de Workflow de scénario avec cases à cocher */}
              {showWorkflowCreator && onUpdateRoutingConfig && (
                <div className='rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-3.5 space-y-2.5'>
                  <div className='flex items-center justify-between gap-2'>
                    <span className='text-xs font-semibold text-[var(--cp-text-primary)]'>Nouveau Workflow scénario · Cocher les étapes séquentielles</span>
                    <button type='button' onClick={() => setShowWorkflowCreator(false)} className='text-[11px] text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] cursor-pointer'>
                      Fermer
                    </button>
                  </div>
                  <input
                    type='text'
                    value={newWorkflowTitle}
                    onChange={(e) => setNewWorkflowTitle(e.target.value)}
                    placeholder='Nom du workflow scénario...'
                    className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs text-[var(--cp-text-primary)]'
                  />
                  <div className='space-y-1 max-h-44 overflow-y-auto'>
                    {routingConfig.branches.map((b, idx) => (
                      <label key={b.id} className='flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--cp-sidebar-hover)] text-xs text-[var(--cp-text-primary)] cursor-pointer'>
                        <input
                          type='checkbox'
                          checked={Boolean(newWorkflowCheckedMap[b.id])}
                          onChange={(e) => setNewWorkflowCheckedMap((prev) => ({ ...prev, [b.id]: e.target.checked }))}
                          className='rounded border-[var(--cp-border-strong)]'
                        />
                        <span className='font-mono text-[11px] text-[var(--cp-text-muted)] tabular-nums'>{idx + 1}.</span>
                        <span className='truncate'>{b.title}</span>
                      </label>
                    ))}
                  </div>
                  <div className='flex justify-end'>
                    <button
                      type='button'
                      disabled={!newWorkflowTitle.trim()}
                      onClick={handleCreateScenarioWorkflow}
                      className='inline-flex items-center gap-1 rounded-full cp-accent-btn px-3.5 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer'
                    >
                      <Check className='w-3.5 h-3.5' />
                      <span>Créer &amp; Lancer le Workflow scénario</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className='space-y-2'>
              {renderUserBubble(
                activeScenarioWorkflow
                  ? `${activeScenarioWorkflow.title} → ${activeBranch.title}`
                  : activeBranch.title,
                'scenario',
                activeScenarioWorkflow ? activeScenarioWorkflow.code : activeBranch.code
              )}

              {/* Tableau/Liste des scénarios du Workflow scénario avec cases à cocher dans l'ordre */}
              {activeScenarioWorkflow && (
                <div className='rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-3.5 space-y-2.5'>
                  <div className='flex flex-wrap items-center justify-between gap-2 border-b border-[var(--cp-border-subtle)] pb-2'>
                    <div className='flex items-center gap-2 min-w-0'>
                      <GitBranch className='w-4 h-4 text-[var(--cp-accent-bg)] shrink-0' />
                      <span className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>
                        {activeScenarioWorkflow.title}
                      </span>
                      <span className='text-[11px] text-[var(--cp-text-muted)] tabular-nums'>
                        · {orderedCheckedWorkflowItems.length}/{activeScenarioWorkflow.items.length} scénarios cochés
                      </span>
                    </div>
                    <button
                      type='button'
                      onClick={() => setActiveScenarioWorkflowId(null)}
                      className='text-[11px] text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] underline cursor-pointer'
                    >
                      Passer en mode scénario simple
                    </button>
                  </div>

                  <div className='space-y-1.5'>
                    {activeScenarioWorkflow.items.map((item) => {
                      const branch = routingConfig.branches.find((b) => b.id === item.scenarioId);
                      if (!branch) return null;
                      const checkedOrderIdx = orderedCheckedWorkflowItems.findIndex((c) => c.scenarioId === item.scenarioId);
                      const isCurrent = branch.id === selectedScenarioId;
                      const isDone = Boolean(completedWorkflowScenarioIds[branch.id]);
                      const branchSubs = (branch.subScenarios || []).filter((s) => s.enabled);

                      return (
                        <div
                          key={branch.id}
                          className={`flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-xl border transition-colors ${
                            isCurrent
                              ? 'border-[var(--cp-accent-bg)] bg-[var(--cp-accent-soft-bg)]/40'
                              : 'border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/60'
                          }`}
                        >
                          <div className='flex items-center gap-2.5 min-w-0 flex-1'>
                            <input
                              type='checkbox'
                              checked={item.checked}
                              onChange={() => handleToggleWorkflowItemCheck(activeScenarioWorkflow.id, branch.id)}
                              title='Cocher pour inclure ce scénario dans l’enchaînement séquentiel'
                              className='rounded border-[var(--cp-border-strong)] cursor-pointer shrink-0'
                            />
                            {item.checked && (
                              <span className='font-mono text-[11px] font-semibold text-[var(--cp-accent-bg)] tabular-nums shrink-0'>
                                {checkedOrderIdx + 1}.
                              </span>
                            )}
                            <button
                              type='button'
                              onClick={() => activateScenarioBranch(branch, true)}
                              className='text-left text-xs font-medium text-[var(--cp-text-primary)] hover:underline truncate cursor-pointer'
                            >
                              {branch.title}
                            </button>
                            {isCurrent && (
                              <span className='text-[11px] font-semibold text-[var(--cp-accent-bg)] shrink-0'>
                                · En cours
                              </span>
                            )}
                            {!isCurrent && isDone && (
                              <span className='inline-flex items-center gap-0.5 text-[11px] text-emerald-600 dark:text-emerald-400 shrink-0'>
                                <Check className='w-3 h-3' />
                                <span>Terminé</span>
                              </span>
                            )}
                          </div>

                          <div className='flex items-center gap-1.5 shrink-0'>
                            {branchSubs.length > 0 && item.checked && (
                              <select
                                value={item.subScenarioId || ''}
                                onChange={(e) => handleUpdateWorkflowItemSubScenario(activeScenarioWorkflow.id, branch.id, e.target.value)}
                                className='rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2 py-1 text-[11px] text-[var(--cp-text-primary)] max-w-[160px]'
                              >
                                <option value=''>Scénario principal</option>
                                {branchSubs.map((sub) => (
                                  <option key={sub.id} value={sub.id}>
                                    {sub.title}
                                  </option>
                                ))}
                              </select>
                            )}
                            {item.checked && (
                              <>
                                <button
                                  type='button'
                                  disabled={checkedOrderIdx <= 0}
                                  onClick={() => handleMoveWorkflowItem(activeScenarioWorkflow.id, branch.id, -1)}
                                  className='p-1 rounded border border-[var(--cp-border-subtle)] disabled:opacity-30 hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'
                                  title='Monter dans l’ordre'
                                >
                                  <ArrowUp className='w-3 h-3' />
                                </button>
                                <button
                                  type='button'
                                  disabled={checkedOrderIdx < 0 || checkedOrderIdx >= orderedCheckedWorkflowItems.length - 1}
                                  onClick={() => handleMoveWorkflowItem(activeScenarioWorkflow.id, branch.id, 1)}
                                  className='p-1 rounded border border-[var(--cp-border-subtle)] disabled:opacity-30 hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'
                                  title='Descendre dans l’ordre'
                                >
                                  <ArrowDown className='w-3 h-3' />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Gestion optionnelle des sous-scénarios du scénario activé */}
              {onUpdateRoutingConfig && (
                <div className='flex flex-col items-end gap-1.5'>
                  <button
                    type='button'
                    onClick={() => setShowSubScenarioManager((v) => !v)}
                    className='inline-flex items-center gap-1 text-[11px] text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] underline cursor-pointer'
                  >
                    <Settings2 className='w-3 h-3' />
                    <span>
                      Sous-scénarios de « {activeBranch.code} » ({enabledSubScenarios.length} actif{enabledSubScenarios.length > 1 ? 's' : ''})
                    </span>
                  </button>

                  {showSubScenarioManager && (
                    <div className='w-full rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-3 space-y-2 text-left'>
                      <div className='flex items-center justify-between text-xs font-semibold text-[var(--cp-text-primary)]'>
                        <span>Sous-scénarios optionnels de {activeBranch.title}</span>
                        <button type='button' onClick={() => setShowSubScenarioManager(false)} className='text-[11px] font-normal text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] cursor-pointer'>
                          Fermer
                        </button>
                      </div>
                      {enabledSubScenarios.length === 0 ? (
                        <div className='text-[11px] text-[var(--cp-text-muted)]'>
                          Aucun sous-scénario configuré (ce scénario s’exécute directement sans sous-scénario).
                        </div>
                      ) : (
                        <div className='space-y-1'>
                          {enabledSubScenarios.map((sub) => (
                            <div key={sub.id} className='flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--cp-canvas-bg)] border border-[var(--cp-border-subtle)] text-xs'>
                              <span className='truncate font-medium text-[var(--cp-text-primary)]'>
                                {sub.code} · {sub.title}
                              </span>
                              <button
                                type='button'
                                onClick={() => handleRemoveSubScenarioFromActive(sub.id)}
                                className='text-[11px] text-red-500 hover:underline cursor-pointer shrink-0'
                              >
                                Retirer
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className='flex flex-wrap items-center gap-2 pt-1'>
                        <input
                          type='text'
                          value={newSubTitle}
                          onChange={(e) => setNewSubTitle(e.target.value)}
                          placeholder='Ajouter un sous-scénario...'
                          className='flex-1 min-w-[160px] rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-2.5 py-1.5 text-xs text-[var(--cp-text-primary)]'
                        />
                        <input
                          type='text'
                          value={newSubDesc}
                          onChange={(e) => setNewSubDesc(e.target.value)}
                          placeholder='Description (optionnel)...'
                          className='flex-1 min-w-[140px] rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-2.5 py-1.5 text-xs text-[var(--cp-text-primary)]'
                        />
                        <button
                          type='button'
                          disabled={!newSubTitle.trim()}
                          onClick={handleAddSubScenarioToActive}
                          className='inline-flex items-center gap-1 rounded-full cp-accent-btn px-3 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer'
                        >
                          <Plus className='w-3 h-3' />
                          <span>Ajouter</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TURN 4B : SOUS-SCÉNARIO OPTIONNEL (AFFICHÉ UNIQUEMENT SI LE SCÉNARIO ACTIVÉ A DES SOUS-SCÉNARIOS) */}
      {confirmedTurns.scenario && enabledSubScenarios.length > 0 && (
        <div className='space-y-2.5'>
          {renderAssistantBubble(
            `Le scénario « ${activeBranch.title} » propose ${enabledSubScenarios.length} sous-scénario(s). Lequel souhaitez-vous activer ?`,
            isTurnInteractive('sub_scenario') ? 'Optionnel : vous pouvez aussi exécuter le scénario principal.' : undefined
          )}

          {isTurnInteractive('sub_scenario') ? (
            <div className='pl-10 flex flex-wrap gap-2'>
              {enabledSubScenarios.map((sub) => {
                const isSelected = selectedSubScenarioId === sub.id;
                return (
                  <button
                    key={sub.id}
                    type='button'
                    title={sub.description}
                    onClick={() => {
                      setSelectedSubScenarioId(sub.id);
                      confirmTurn('sub_scenario');
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium cursor-pointer transition-colors ${
                      isSelected
                        ? 'border-[var(--cp-accent-bg)] cp-accent-btn font-semibold'
                        : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)]'
                    }`}
                  >
                    <span>{sub.code} · {sub.title}</span>
                  </button>
                );
              })}
              <button
                type='button'
                onClick={() => {
                  setSelectedSubScenarioId(null);
                  confirmTurn('sub_scenario');
                }}
                className='inline-flex items-center gap-1.5 rounded-full border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] px-3.5 py-2 text-xs font-medium text-[var(--cp-text-secondary)] cursor-pointer'
              >
                <span>Scénario principal (sans sous-scénario)</span>
              </button>
            </div>
          ) : (
            renderUserBubble(
              activeSubScenario ? `${activeSubScenario.code} · ${activeSubScenario.title}` : 'Scénario principal (sans sous-scénario)',
              'sub_scenario'
            )
          )}
        </div>
      )}

      {/* ═══ BRANCHE SCÉNARIO 2 : AUTOMATISER OU AMÉLIORER UN WORKFLOW ═══ */}
      {confirmedTurns.scenario && (!enabledSubScenarios.length || confirmedTurns.sub_scenario) && effectiveBaseMode === 'scenario_2' && (
        <>
          {/* TURN 5B : CHOIX TOP 100 TREEVIEW OU SAISIE DIRECTE */}
          <div className='space-y-2.5'>
            {renderAssistantBubble(
              'Pour démarrer, souhaitez-vous cocher vos documents cibles dans le Top 100 de votre domaine (validation par arborescence TreeView), ou décrire directement vos tâches séquentielles ?'
            )}

            {isTurnInteractive('s2_source') ? (
              <div className='pl-10 space-y-3'>
                <div className='flex flex-wrap gap-2'>
                  <button
                    type='button'
                    onClick={() => setS2SourceChoice('top100')}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium cursor-pointer transition-colors ${
                      s2SourceChoice === 'top100'
                        ? 'border-[var(--cp-accent-bg)] cp-accent-btn font-semibold'
                        : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)]'
                    }`}
                  >
                    <span>Explorer le Top 100 (TreeView)</span>
                  </button>
                  <button
                    type='button'
                    onClick={() => {
                      setS2SourceChoice('manual');
                      confirmTurn('s2_source');
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium cursor-pointer transition-colors ${
                      s2SourceChoice === 'manual'
                        ? 'border-[var(--cp-accent-bg)] cp-accent-btn font-semibold'
                        : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)]'
                    }`}
                  >
                    <span>Saisir directement mes tâches séquentielles</span>
                  </button>
                </div>

                {s2SourceChoice === 'top100' && (
                  <div className='space-y-2'>
                    <div className='flex items-center justify-between text-[11px] text-[var(--cp-text-muted)]'>
                      <span>Validation massive · Top 100 documents ({visibleTop100Docs.length} affichés)</span>
                      <button
                        type='button'
                        onClick={() => setTop100ProfileOnly((v) => !v)}
                        className='underline hover:text-[var(--cp-text-primary)] cursor-pointer'
                      >
                        {top100ProfileOnly ? 'Afficher tout le Top 100' : 'Filtrer sur mon profil'}
                      </button>
                    </div>

                    <ConversationalTreeValidation
                      title='Top 100 des documents par domaine'
                      nodes={top100Tree}
                      searchable
                      searchPlaceholder='Rechercher un document dans le Top 100...'
                      onChangeNodes={(nextNodes) => {
                        const nextSet = new Set<string>();
                        collectCheckedLeafIds(nextNodes, nextSet);
                        setCheckedTop100Ids(nextSet);
                      }}
                      footerActionLabel={`Valider (${checkedTop100Ids.size} doc)`}
                      confirmDisabled={checkedTop100Ids.size === 0}
                      onConfirmSelection={handleConfirmTop100Tree}
                    />
                  </div>
                )}
              </div>
            ) : (
              renderUserBubble(
                s2SourceChoice === 'top100' && checkedTop100Ids.size > 0
                  ? `${checkedTop100Ids.size} document(s) validé(s) depuis le Top 100`
                  : 'Saisie séquentielle directe',
                's2_source'
              )
            )}
          </div>

          {/* TURN 6B : SAISIE CONVERSATIONNELLE TÂCHES + TREEVIEW VALIDATION */}
          {confirmedTurns.s2_source && (
            <div className='space-y-2.5'>
              {renderAssistantBubble(
                feedbackWorkflow
                  ? `Vous souhaitez actualiser « ${feedbackWorkflow.nom} ». Ajustez l’arborescence des tâches ou saisissez votre consigne d’amélioration pour l’Agent.`
                  : 'Décrivez vos étapes séquentielles (Tâche | Document | Résultat | Rubrique) une par une dans la zone ci-dessous, puis validez l’arborescence pour que l’Agent sélectionne les nodes standards.',
                isTurnInteractive('s2_tasks') ? 'Format rapide ou formulaire détaillé.' : undefined
              )}

              {isTurnInteractive('s2_tasks') ? (
                <div className='pl-10 space-y-3'>
                  {/* Nom du workflow */}
                  <div className='flex items-center gap-2 max-w-md'>
                    <input
                      type='text'
                      value={workflowName}
                      onChange={(e) => setWorkflowName(e.target.value)}
                      placeholder='Nom du workflow automatisé...'
                      className='flex-1 rounded-full border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-3.5 py-1.5 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]'
                    />
                  </div>

                  {/* Quick single-line chat input (matching SOUHAITE) */}
                  <div className='flex items-center gap-2'>
                    <input
                      type='text'
                      value={inlineInput}
                      onChange={(e) => setInlineInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && inlineInput.trim()) {
                          e.preventDefault();
                          handleAddDraftTask(inlineInput);
                        }
                      }}
                      placeholder='Ajouter une étape : Tâche | Document | Résultat | Rubrique...'
                      className='flex-1 rounded-full border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-3.5 py-2 text-xs text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-muted)] focus:outline-none focus:border-[var(--cp-accent-bg)]'
                    />
                    <button
                      type='button'
                      disabled={!inlineInput.trim()}
                      onClick={() => handleAddDraftTask(inlineInput)}
                      className='inline-flex items-center gap-1 rounded-full cp-accent-btn px-3.5 py-2 text-xs font-semibold disabled:opacity-40 cursor-pointer shrink-0'
                    >
                      <Plus className='w-3.5 h-3.5' />
                      <span>Ajouter</span>
                    </button>
                  </div>

                  <div className='flex items-center gap-3 text-[11px] text-[var(--cp-text-muted)]'>
                    <button
                      type='button'
                      onClick={() => setShowDetailedTaskForm((v) => !v)}
                      className='underline hover:text-[var(--cp-text-primary)] cursor-pointer'
                    >
                      {showDetailedTaskForm
                        ? 'Masquer les champs détaillés'
                        : 'Saisir par champs (Tâche, Document, Résultat, Rubrique, Actions/Sous-actions)'}
                    </button>
                  </div>

                  {showDetailedTaskForm && (
                    <div className='rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-3.5 space-y-2.5'>
                      <div className='grid grid-cols-1 sm:grid-cols-2 gap-2'>
                        <input
                          type='text'
                          value={draftTache}
                          onChange={(e) => setDraftTache(e.target.value)}
                          placeholder='Tâche (ex: Extraire paiements > 10M)'
                          className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs text-[var(--cp-text-primary)]'
                        />
                        <input
                          type='text'
                          value={draftDocument}
                          onChange={(e) => setDraftDocument(e.target.value)}
                          placeholder='Document (ex: Grand livre / Balance)'
                          className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs text-[var(--cp-text-primary)]'
                        />
                        <input
                          type='text'
                          value={draftResultat}
                          onChange={(e) => setDraftResultat(e.target.value)}
                          placeholder='Résultat attendu (ex: Tableau anomalies)'
                          className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs text-[var(--cp-text-primary)]'
                        />
                        <input
                          type='text'
                          value={draftRubrique}
                          onChange={(e) => setDraftRubrique(e.target.value)}
                          placeholder='Rubrique (ex: Trésorerie & Dépenses)'
                          className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs text-[var(--cp-text-primary)]'
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={draftActionsText}
                        onChange={(e) => setDraftActionsText(e.target.value)}
                        placeholder='Actions / Sous-actions optionnelles (1 ligne par action : Libellé action : sous-action 1 ; sous-action 2)'
                        className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs text-[var(--cp-text-primary)]'
                      />
                      <div className='flex justify-end'>
                        <button
                          type='button'
                          disabled={!draftTache.trim() && !draftDocument.trim()}
                          onClick={() => handleAddDraftTask()}
                          className='inline-flex items-center gap-1 rounded-full cp-accent-btn px-3.5 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer'
                        >
                          <Plus className='w-3.5 h-3.5' />
                          <span>Ajouter l’étape</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Massive validation TreeView of sequential tasks & actions */}
                  {tasks.length > 0 && (
                    <div className='space-y-1.5'>
                      <ConversationalTreeValidation
                        title={`Séquence des étapes à automatiser (${tasks.length})`}
                        nodes={tasksTree}
                        onChangeNodes={(nextNodes) => {
                          const nextSet = new Set<string>();
                          for (const n of nextNodes) {
                            if (n.checked) nextSet.add(n.id);
                          }
                          setCheckedTaskIds(nextSet);
                        }}
                      />
                      <div className='flex justify-end'>
                        <button
                          type='button'
                          onClick={() => {
                            setTasks([]);
                            setCheckedTaskIds(new Set());
                          }}
                          className='inline-flex items-center gap-1 text-[11px] text-[var(--cp-text-muted)] hover:text-red-500 cursor-pointer'
                        >
                          <Trash2 className='w-3 h-3' />
                          <span>Vider la liste</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Feedback prompt if returning from Workflow Menu */}
                  {feedbackWorkflow && (
                    <input
                      type='text'
                      value={feedbackComment}
                      onChange={(e) => setFeedbackComment(e.target.value)}
                      placeholder='Votre consigne d’amélioration pour l’Agent (ex: Ajouter une étape de contrôle seuil)...'
                      className='w-full rounded-full border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-3.5 py-2 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]'
                    />
                  )}

                  {generationError && (
                    <div className='text-xs text-red-500'>{generationError}</div>
                  )}

                  <div className='flex flex-wrap items-center gap-2'>
                    <button
                      type='button'
                      disabled={isGenerating || checkedTaskIds.size === 0}
                      onClick={() => void handleGenerateWithAgent('gemini')}
                      className='inline-flex items-center gap-1.5 rounded-full cp-accent-btn px-4 py-2 text-xs font-semibold disabled:opacity-40 cursor-pointer'
                    >
                      {isGenerating ? <Loader2 className='w-3.5 h-3.5 animate-spin' /> : <Send className='w-3.5 h-3.5' />}
                      <span>{isGenerating ? 'Matching Agent en cours…' : 'Générer le workflow avec l’Agent'}</span>
                    </button>

                    <button
                      type='button'
                      disabled={isGenerating || checkedTaskIds.size === 0}
                      onClick={() => void handleGenerateWithAgent('standard')}
                      className='inline-flex items-center gap-1.5 rounded-full border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] px-4 py-2 text-xs font-medium text-[var(--cp-text-primary)] disabled:opacity-40 cursor-pointer'
                    >
                      <span>Matching direct Nodes standards</span>
                    </button>
                  </div>
                </div>
              ) : (
                renderUserBubble(
                  `${checkedTaskIds.size} étape(s) séquentielle(s) validée(s) : ${tasks
                    .filter((t) => checkedTaskIds.has(t.id))
                    .slice(0, 3)
                    .map((t) => t.tache || t.document)
                    .join(', ')}${checkedTaskIds.size > 3 ? '…' : ''}`,
                  's2_tasks'
                )
              )}
            </div>
          )}

          {/* TURN 7B : VALIDATION TREEVIEW DU WORKFLOW GÉNÉRÉ PAR L'AGENT */}
          {confirmedTurns.s2_tasks && proposedWorkflow && (
            <div className='space-y-2.5'>
              {renderAssistantBubble(
                `J’ai modélisé le workflow « ${proposedWorkflow.nom} » avec ${proposedWorkflow.nodes.length} node(s) standard(s). Cochez les nodes à valider dans le TreeView puis transférez-le vers 12. Workflow Menu.`
              )}

              <div className='pl-10 space-y-3'>
                <ConversationalTreeValidation
                  title='Validation des nodes du workflow proposé'
                  nodes={generatedWorkflowTree}
                  onChangeNodes={(nextNodes) => {
                    const nextSet = new Set<string>();
                    const root = nextNodes[0];
                    if (root?.children) {
                      for (const nodeItem of root.children) {
                        if (nodeItem.checked) nextSet.add(nodeItem.id);
                      }
                    }
                    setCheckedGeneratedNodeIds(nextSet);
                  }}
                />

                {/* Chat feedback box to ask Agent to refine */}
                <div className='flex items-center gap-2'>
                  <input
                    type='text'
                    value={feedbackComment}
                    onChange={(e) => setFeedbackComment(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && feedbackComment.trim() && !isGenerating) {
                        e.preventDefault();
                        void handleGenerateWithAgent('gemini', feedbackComment);
                      }
                    }}
                    placeholder='Demander un ajustement à l’Agent (ex: Remplacer le 2e node par Excel)...'
                    className='flex-1 rounded-full border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-3.5 py-1.5 text-xs text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-muted)] focus:outline-none focus:border-[var(--cp-accent-bg)]'
                  />
                  <button
                    type='button'
                    disabled={isGenerating || !feedbackComment.trim()}
                    onClick={() => void handleGenerateWithAgent('gemini', feedbackComment)}
                    className='inline-flex items-center gap-1 rounded-full border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] px-3.5 py-1.5 text-xs font-medium text-[var(--cp-text-primary)] disabled:opacity-40 cursor-pointer shrink-0'
                  >
                    {isGenerating ? <Loader2 className='w-3 h-3 animate-spin' /> : <Send className='w-3 h-3' />}
                    <span>Actualiser</span>
                  </button>
                </div>

                {generationError && <div className='text-xs text-red-500'>{generationError}</div>}

                <div className='flex flex-wrap items-center gap-2'>
                  <button
                    type='button'
                    onClick={() => handleConfirmTransferToMenu('menu')}
                    className='inline-flex items-center gap-1.5 rounded-full cp-accent-btn px-4 py-2 text-xs font-semibold cursor-pointer'
                  >
                    <Check className='w-3.5 h-3.5' />
                    <span>Valider &amp; Ouvrir 12. Workflow Menu</span>
                    <ArrowRight className='w-3.5 h-3.5' />
                  </button>
                  <button
                    type='button'
                    onClick={() => handleConfirmTransferToMenu('sequentiel')}
                    className='inline-flex items-center gap-1.5 rounded-full border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] px-4 py-2 text-xs font-medium text-[var(--cp-text-primary)] cursor-pointer'
                  >
                    <span>Tester dans 11. Séquentiel</span>
                  </button>
                </div>
              </div>

              {transferredDone && renderUserBubble('Workflow transféré vers Workflow Menu (en attente de validation)', 's2_review')}
            </div>
          )}
        </>
      )}

      {/* ═══ BRANCHE SCÉNARIO 3 : TEMPLATE AGENT SKILL OFFICE ANTHROPIC ═══ */}
      {confirmedTurns.scenario && (!enabledSubScenarios.length || confirmedTurns.sub_scenario) && effectiveBaseMode === 'scenario_3' && (
        <>
          <input
            ref={officeFileRef}
            type='file'
            accept='.doc,.docx,.xls,.xlsx,.ppt,.pptx,.pdf,.txt,.json,.csv'
            onChange={(e) => void handleUploadExampleDoc(e)}
            className='hidden'
          />

          {/* TURN 5C : CHOIX SKILL OFFICE */}
          <div className='space-y-2.5'>
            {renderAssistantBubble(
              'Quel Agent Skill Office Anthropic (dossier skills/ du projet) souhaitez-vous utiliser pour modéliser votre template ?'
            )}

            {isTurnInteractive('s3_skill') ? (
              <div className='pl-10 flex flex-wrap gap-2'>
                {[
                  'Auto (détecté selon le document exemple)',
                  'docx — Word (skills/docx/SKILL.md)',
                  'xlsx — Excel (cowork-skills/xlsx)',
                  'pptx — PowerPoint (cowork-skills/pptx)',
                  'pdf — Document PDF (cowork-skills/pdf)',
                ].map((opt) => (
                  <button
                    key={opt}
                    type='button'
                    onClick={() => {
                      setSkillChoice(opt);
                      confirmTurn('s3_skill');
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium cursor-pointer transition-colors ${
                      skillChoice === opt
                        ? 'border-[var(--cp-accent-bg)] cp-accent-btn font-semibold'
                        : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)]'
                    }`}
                  >
                    <span>{opt}</span>
                  </button>
                ))}
              </div>
            ) : (
              renderUserBubble(skillChoice, 's3_skill')
            )}
          </div>

          {/* TURN 6C : DOCUMENT EXEMPLE & RUBRIQUE */}
          {confirmedTurns.s3_skill && (
            <div className='space-y-2.5'>
              {renderAssistantBubble(
                'Joignez votre document exemple de référence et précisez la rubrique du livrable attendu.'
              )}

              {isTurnInteractive('s3_example') ? (
                <div className='pl-10 space-y-2.5'>
                  <div className='flex flex-wrap items-center gap-2'>
                    <button
                      type='button'
                      disabled={uploadingAttachment}
                      onClick={() => officeFileRef.current?.click()}
                      className='inline-flex items-center gap-1.5 rounded-full border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] px-3.5 py-2 text-xs font-medium text-[var(--cp-text-primary)] cursor-pointer'
                    >
                      {uploadingAttachment ? <Loader2 className='w-3.5 h-3.5 animate-spin' /> : <Upload className='w-3.5 h-3.5' />}
                      <span>{officeAttachment ? officeAttachment.name : 'Joindre document exemple'}</span>
                    </button>
                    {officeAttachment && (
                      <span className='inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400'>
                        <Paperclip className='w-3.5 h-3.5' />
                        <span>Extrait</span>
                      </span>
                    )}
                  </div>

                  <div className='flex flex-wrap items-center gap-2 max-w-lg'>
                    <input
                      type='text'
                      value={officeRubrique}
                      onChange={(e) => setOfficeRubrique(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          confirmTurn('s3_example');
                        }
                      }}
                      placeholder='Rubrique / nom du livrable (ex: FRAP, Rapport d’audit)...'
                      className='flex-1 rounded-full border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-3.5 py-1.5 text-xs text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-muted)] focus:outline-none focus:border-[var(--cp-accent-bg)]'
                    />
                    <button
                      type='button'
                      onClick={() => confirmTurn('s3_example')}
                      className='inline-flex items-center gap-1 rounded-full cp-accent-btn px-3.5 py-1.5 text-xs font-semibold cursor-pointer'
                    >
                      <Send className='w-3 h-3' />
                      <span>Valider</span>
                    </button>
                  </div>
                </div>
              ) : (
                renderUserBubble(
                  `${officeAttachment ? officeAttachment.name : 'Sans fichier joint'} · ${officeRubrique || 'Template Mission'}`,
                  's3_example'
                )
              )}
            </div>
          )}

          {/* TURN 7C : JSON + CONTEXTE ADDITIONNEL + NODE CONTEXTE DATA */}
          {confirmedTurns.s3_example && (
            <div className='space-y-2.5'>
              {renderAssistantBubble(
                'Indiquez le nom du workflow, vos données JSON d’entrée, le contexte additionnel utilisateur et si le node Contexte Data (Cumul JSON) doit être préfixé.'
              )}

              {isTurnInteractive('s3_payload') ? (
                <div className='pl-10 space-y-2.5'>
                  <div className='flex flex-wrap gap-2'>
                    <button
                      type='button'
                      onClick={() => setIncludeContextDataNode(true)}
                      className={`rounded-full border px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                        includeContextDataNode
                          ? 'border-[var(--cp-accent-bg)] cp-accent-btn font-semibold'
                          : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] text-[var(--cp-text-primary)]'
                      }`}
                    >
                      Avec Contexte Data (Cumul JSON)
                    </button>
                    <button
                      type='button'
                      onClick={() => setIncludeContextDataNode(false)}
                      className={`rounded-full border px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                        !includeContextDataNode
                          ? 'border-[var(--cp-accent-bg)] cp-accent-btn font-semibold'
                          : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] text-[var(--cp-text-primary)]'
                      }`}
                    >
                      Sans Contexte Data
                    </button>
                  </div>

                  <input
                    type='text'
                    value={officeWorkflowName}
                    onChange={(e) => setOfficeWorkflowName(e.target.value)}
                    placeholder='Nom du workflow Skill Office...'
                    className='w-full max-w-md rounded-full border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-3.5 py-1.5 text-xs text-[var(--cp-text-primary)]'
                  />

                  <textarea
                    rows={3}
                    value={officeJsonInput}
                    onChange={(e) => setOfficeJsonInput(e.target.value)}
                    placeholder='Données JSON exemple...'
                    className='w-full rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-3.5 py-2 font-mono text-[11px] text-[var(--cp-text-primary)]'
                  />

                  <div className='flex items-center gap-2'>
                    <input
                      type='text'
                      value={officeUserContext}
                      onChange={(e) => setOfficeUserContext(e.target.value)}
                      placeholder='Contexte additionnel utilisateur...'
                      className='flex-1 rounded-full border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-3.5 py-1.5 text-xs text-[var(--cp-text-primary)]'
                    />
                    <button
                      type='button'
                      onClick={handleGenerateOfficeSkill}
                      className='inline-flex items-center gap-1.5 rounded-full cp-accent-btn px-4 py-1.5 text-xs font-semibold cursor-pointer shrink-0'
                    >
                      <Send className='w-3 h-3' />
                      <span>Générer</span>
                    </button>
                  </div>
                </div>
              ) : (
                renderUserBubble(
                  `${officeWorkflowName} · ${includeContextDataNode ? 'Avec Contexte Data' : 'Direct Skill Office'}`,
                  's3_payload'
                )
              )}
            </div>
          )}

          {/* TURN 8C : VALIDATION TREEVIEW DU WORKFLOW SKILL OFFICE */}
          {confirmedTurns.s3_payload && proposedWorkflow && (
            <div className='space-y-2.5'>
              {renderAssistantBubble(
                `Workflow Skill Office « ${proposedWorkflow.nom} » modélisé. Validez les nodes dans le TreeView ci-dessous puis transférez-le vers 12. Workflow Menu.`
              )}

              <div className='pl-10 space-y-3'>
                <ConversationalTreeValidation
                  title='Validation des nodes Skill Office'
                  nodes={generatedWorkflowTree}
                  onChangeNodes={(nextNodes) => {
                    const nextSet = new Set<string>();
                    const root = nextNodes[0];
                    if (root?.children) {
                      for (const nodeItem of root.children) {
                        if (nodeItem.checked) nextSet.add(nodeItem.id);
                      }
                    }
                    setCheckedGeneratedNodeIds(nextSet);
                  }}
                />

                <div className='flex flex-wrap items-center gap-2'>
                  <button
                    type='button'
                    onClick={() => handleConfirmTransferToMenu('menu')}
                    className='inline-flex items-center gap-1.5 rounded-full cp-accent-btn px-4 py-2 text-xs font-semibold cursor-pointer'
                  >
                    <Check className='w-3.5 h-3.5' />
                    <span>Valider &amp; Ouvrir 12. Workflow Menu</span>
                    <ArrowRight className='w-3.5 h-3.5' />
                  </button>
                  <button
                    type='button'
                    onClick={() => handleConfirmTransferToMenu('sequentiel')}
                    className='inline-flex items-center gap-1.5 rounded-full border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] px-4 py-2 text-xs font-medium text-[var(--cp-text-primary)] cursor-pointer'
                  >
                    <span>Tester dans 11. Séquentiel</span>
                  </button>
                </div>
              </div>

              {transferredDone && renderUserBubble('Template Skill Office transféré vers Workflow Menu', 's3_review')}
            </div>
          )}
        </>
      )}

      {/* ═══ BRANCHE SCÉNARIO PERSONNALISÉ (CUSTOM) ═══ */}
      {confirmedTurns.scenario && (!enabledSubScenarios.length || confirmedTurns.sub_scenario) && effectiveBaseMode === 'custom' && (
        <div className='space-y-2.5'>
          {renderAssistantBubble(
            `Voici les étapes séquentielles de « ${activeSubScenario ? activeSubScenario.title : activeBranch.title} ». Cochez les étapes à exécuter dans l’arborescence :`
          )}

          {isTurnInteractive('custom_steps') ? (
            <div className='pl-10 space-y-3'>
              <ConversationalTreeValidation
                title={`Étapes du scénario · ${activeSubScenario ? activeSubScenario.title : activeBranch.title}`}
                nodes={customStepsTree}
                onChangeNodes={(nextNodes) => {
                  const nextSet = new Set<string>();
                  for (const n of nextNodes) {
                    if (n.checked) nextSet.add(n.id);
                  }
                  setCheckedCustomStepIds(nextSet);
                }}
              />
              <div className='flex items-center gap-2'>
                <input
                  type='text'
                  value={customStepNotes}
                  onChange={(e) => setCustomStepNotes(e.target.value)}
                  placeholder='Précisions ou contexte pour ce scénario...'
                  className='flex-1 rounded-full border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-3.5 py-1.5 text-xs text-[var(--cp-text-primary)]'
                />
                <button
                  type='button'
                  disabled={checkedCustomStepIds.size === 0}
                  onClick={() => {
                    const sourceSteps = (activeSubScenario?.steps && activeSubScenario.steps.length > 0 ? activeSubScenario.steps : activeBranch.steps).filter((s) =>
                      checkedCustomStepIds.has(s.id)
                    );
                    const mappedTasks: AutomationTaskInput[] = sourceSteps.map((st, idx) => ({
                      id: nextWorkflowNodeId('auto_task'),
                      stepOrder: idx + 1,
                      tache: st.title,
                      document: st.description,
                      resultat: st.conditionNote || 'Livrable validé',
                      rubrique: activeBranch.title,
                      actions: [],
                    }));
                    if (mappedTasks.length > 0) {
                      const plan = buildDeterministicPlanFromTasks({
                        workflowName: activeSubScenario ? `${activeBranch.code} · ${activeSubScenario.title}` : activeBranch.title,
                        businessProfile: customProfileLabel || activeProfile.label,
                        periodicityDetail: customPeriodDetailInput || periodicityDetail,
                        tasks: mappedTasks,
                      });
                      const hydrated = hydrateSequentialWorkflowFromPlan({
                        plan,
                        originScenario: activeBranch.id,
                        businessProfile: customProfileLabel || activeProfile.label,
                        periodicityMode,
                        periodicityDetail: customPeriodDetailInput || periodicityDetail,
                        tasks: mappedTasks,
                        feedbackMessage: customStepNotes.trim() || undefined,
                      });
                      setProposedWorkflow(hydrated);
                      onWorkflowTransferredToMenu({ ...hydrated, validationStatus: 'en_attente_validation', applied: false });
                    }
                    confirmTurn('custom_steps');
                  }}
                  className='inline-flex items-center gap-1.5 rounded-full cp-accent-btn px-4 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer shrink-0'
                >
                  <Check className='w-3.5 h-3.5' />
                  <span>Valider les étapes</span>
                </button>
              </div>
            </div>
          ) : (
            renderUserBubble(
              `${checkedCustomStepIds.size} étape(s) validée(s) pour ${activeSubScenario ? activeSubScenario.title : activeBranch.title}`,
              'custom_steps'
            )
          )}
        </div>
      )}

      {/* BOUTON DE TRANSITION VERS LE SCÉNARIO SUIVANT OU L'AGENT WORKFLOW */}
      {((activeScenarioWorkflow && nextScenarioInWorkflow && confirmedTurns.scenario) ||
        (onTalkToWorkflowAgent && confirmedTurns.scenario)) && (
        <div className='pl-10 pt-1 flex flex-wrap items-center gap-2'>
          {activeScenarioWorkflow && nextScenarioInWorkflow && confirmedTurns.scenario && (
            <button
              type='button'
              onClick={() => onAdvanceWorkflowScenario?.()}
              className='inline-flex items-center gap-2 rounded-full border border-[var(--cp-accent-bg)] bg-[var(--cp-accent-soft-bg)] hover:bg-[var(--cp-accent-bg)] hover:text-white px-4 py-2 text-xs font-semibold text-[var(--cp-text-primary)] transition-colors cursor-pointer'
            >
              <GitBranch className='w-3.5 h-3.5' />
              <span>Scénario suivant du Workflow scénario : {nextScenarioInWorkflow.title}</span>
              <ArrowRight className='w-3.5 h-3.5' />
            </button>
          )}
          {onTalkToWorkflowAgent && confirmedTurns.scenario && (
            <button
              type='button'
              onClick={() => handleLaunchWorkflowAgent(false)}
              className='inline-flex items-center gap-1.5 rounded-full border border-[var(--cp-border-strong)] bg-[var(--cp-surface-bg)] hover:border-[var(--cp-accent-bg)] px-3.5 py-2 text-xs font-semibold text-[var(--cp-text-primary)] transition-colors cursor-pointer'
            >
              <MessageSquare className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' />
              <span>Poser une question à l’agent workflow</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default AutomationScenarioBuilderPanel;
