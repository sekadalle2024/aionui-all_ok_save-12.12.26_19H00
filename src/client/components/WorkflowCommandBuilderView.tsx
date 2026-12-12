import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, BookOpen, Check, ChevronDown, ChevronRight, Clock, Copy, Download, ExternalLink, Eye, FolderTree, GitBranch, Layers, MapPin, Maximize2, MessageSquare, Minimize2, Paperclip, Pencil, Play, Plus, RefreshCw, RotateCcw, Send, Share2, Shield, Sparkles, Terminal, Trash2, Upload } from 'lucide-react';
import { adminApi, clientApi, onboardingApi, shareApi } from '../api';
import { DEFAULT_ONBOARDING_ROUTING_CONFIG, inferScenarioBaseMode, loadOnboardingRoutingLocal, normalizeOnboardingRoutingConfig, saveOnboardingRoutingLocal, syncWorkflowItemsWithBranches } from '../data/onboardingRouting';
import { ONBOARDING_SCENARIO, type ScenarioQuestion } from '../data/onboardingScenario';
import type { ClientUser, MissionShareSummary } from '../types';
import type { ClientIntegratedCommand, OnboardingRoutingConfig, OnboardingScenarioId, PeriodicityKind, ScenarioBaseMode, ScenarioToAgentLaunchRequest, ScenarioWorkflowConfig, SequentialWorkflowDefinition, WorkflowCommandBuilderIdentification, WorkflowTreeNode, AgentToScenarioNavigationRequest } from '../types/clientWorkflow';
import type { ClientSessionConfig } from '../types/workflow';
import { appendThreeEmptyVariableLines, buildCollaborativeExportPackage, buildIntegratedCommandFromGenerated, CLIENT_WORKFLOWS_UPDATED_EVENT, createDocumentGroupNode, createEmptyClientCommand, extractCommandLinesAndResources, generateAllModesFromCommand, generateCollaborativeReference, loadBuilderIdentification, loadClientWorkflowsLocal, nextWorkflowNodeId, parseCollaborativeImportPayload, saveBuilderIdentification, saveClientWorkflowsLocal, syncTreeHierarchyLabels } from '../utils/clientWorkflowEngine';
import { buildSummaryIntro, clearMemoryStore, formatAnswerDisplay, generateCommandChain, hasAnswerValue, loadMemoryStore, loadProfileMeta, saveMemoryKey, saveProfileMeta, type AnswersMap, type GeneratedCommand, type MemoryStore, type QuestionAnswer } from '../utils/commandGenerator';
import { ensureUniqueSequentialNodeIds, loadSequentialWorkflowsLocal, saveSequentialWorkflowsLocal, SEQUENTIAL_WORKFLOWS_UPDATED_EVENT } from '../utils/sequentialWorkflowEngine';
import AgentBuilderWorkspaceView from './AgentBuilderWorkspaceView';
import AutomationScenarioBuilderPanel, { type ScenarioJumpDirective } from './AutomationScenarioBuilderPanel';
import CommandExecutionView from './CommandExecutionView';
import CommandIntegrationTreeView from './CommandIntegrationTreeView';
import CommandUpdateView from './CommandUpdateView';
import LogoShootingStar from './LogoShootingStar';
import SequentialWorkflowBuilderView from './SequentialWorkflowBuilderView';
import WorkflowDataPalette from './WorkflowDataPalette';
import WorkflowMenuValidationView from './WorkflowMenuValidationView';

export type OnboardingStepTab = 'cartographie' | 'database' | 'profil' | 'besoins' | 'etude' | 'documents' | 'commandes' | 'execution' | 'integration' | 'update' | 'sequentiel' | 'menu' | 'partages' | 'intelligent' | 'partner';

export interface WorkflowCommandBuilderViewProps {
  user: ClientUser;
  isDark: boolean;
  userSession?: ClientSessionConfig;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void | Promise<void>;
  requestedTab?: OnboardingStepTab | null;
  requestedTabNonce?: number;
  onActiveTabChange?: (tab: OnboardingStepTab) => void;
  onBackToChat: () => void;
  onOpenAdmin?: () => void;
  onPreviewShare?: (shareToken: string) => void;
}

const STEP_TABS: Array<{ id: OnboardingStepTab; num: string; label: string; badge: string }> = [
  { id: 'cartographie', num: '01', label: 'Workflow builder - cartographie des lignes de defenses', badge: 'Cartographie des lignes de défense' },
  { id: 'database', num: '02', label: 'Workflow builder - database service', badge: 'Database service' },
  { id: 'profil', num: '03', label: 'Profil', badge: 'Présentation' },
  { id: 'besoins', num: '04', label: 'Besoins', badge: 'Parcours Onboarding' },
  { id: 'etude', num: '05', label: 'Étude de cas', badge: 'Étude de cas' },
  { id: 'documents', num: '06', label: 'Documents', badge: 'Documents entrants' },
  { id: 'commandes', num: '07', label: 'Commandes', badge: 'Synthèse & Commandes' },
  { id: 'execution', num: '08', label: 'Exécution', badge: 'Atelier pratique' },
  { id: 'integration', num: '09', label: 'Intégration des commandes', badge: 'Intégration des commandes' },
  { id: 'update', num: '10', label: 'Workflow builder - update des commandes', badge: 'Update des commandes' },
  { id: 'sequentiel', num: '11', label: 'Workflow builder - séquentiel', badge: 'Séquentiel' },
  { id: 'menu', num: '12', label: 'Workflow builder - Menu', badge: 'Menu' },
  { id: 'partages', num: '13', label: 'Workflow builder - partagés', badge: 'Partagés' },
  { id: 'intelligent', num: '14', label: 'Workflow builder - intelligent', badge: 'Intelligent' },
  { id: 'partner', num: '15', label: 'Workflow builder - partner', badge: 'Partner' },
];

const EMPTY_PLACEHOLDER_TABS: ReadonlySet<OnboardingStepTab> = new Set(['cartographie', 'database']);

const EMPTY_ANSWER: QuestionAnswer = {
  selectedIds: [],
  selectedLabels: [],
  otherText: '',
};

const BESOINS_QUESTION_IDS = ['fonction', 'secteur', 'pain_points', 'etapes', 'processus'];

export const WorkflowCommandBuilderView: React.FC<WorkflowCommandBuilderViewProps> = ({ user, isDark, userSession, isFullscreen: propIsFullscreen, onToggleFullscreen, requestedTab, requestedTabNonce, onActiveTabChange, onBackToChat, onOpenAdmin, onPreviewShare }) => {
  const questions = ONBOARDING_SCENARIO.questions;
  const caseStudy = ONBOARDING_SCENARIO.caseStudy;

  const [internalFullscreen, setInternalFullscreen] = useState<boolean>(() => Boolean(typeof document !== 'undefined' && document.fullscreenElement));
  const [activeTab, setActiveTab] = useState<OnboardingStepTab>(() => requestedTab || 'profil');
  const [navMenuOpen, setNavMenuOpen] = useState(false);
  const [memory, setMemory] = useState<MemoryStore>(() => loadMemoryStore());
  const [answers, setAnswers] = useState<AnswersMap>({});
  const [confirmedQuestions, setConfirmedQuestions] = useState<Record<string, boolean>>({});
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [customInputText, setCustomInputText] = useState('');
  const [profileOrg, setProfileOrg] = useState(() => loadProfileMeta().organization || 'DAI');
  const [profileEmail, setProfileEmail] = useState(() => loadProfileMeta().email || user.email || '');
  const [copiedCmdIdx, setCopiedCmdIdx] = useState<number | null>(null);
  const [customCommands, setCustomCommands] = useState<GeneratedCommand[] | null>(null);
  const [integratedCommands, setIntegratedCommands] = useState<ClientIntegratedCommand[]>(() => loadClientWorkflowsLocal(user.id));
  const [openAccordionIds, setOpenAccordionIds] = useState<Record<string, boolean>>({});
  const [previewModeByCmd, setPreviewModeByCmd] = useState<Record<string, 'normal' | 'avance' | 'demo' | 'guideCommandes'>>({});
  const [applyingIntegration, setApplyingIntegration] = useState(false);
  const [integrationFeedback, setIntegrationFeedback] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [serverWorkflowsLoaded, setServerWorkflowsLoaded] = useState(false);
  const [builderId, setBuilderId] = useState<WorkflowCommandBuilderIdentification>(() => loadBuilderIdentification(user.id));
  const [myShares, setMyShares] = useState<MissionShareSummary[]>([]);
  const [sharesLoading, setSharesLoading] = useState(false);
  const [sharesError, setSharesError] = useState<string | null>(null);
  const [copiedShareToken, setCopiedShareToken] = useState<string | null>(null);
  const [selectedTreeTargetByCmd, setSelectedTreeTargetByCmd] = useState<Record<string, string | null>>({});
  const [manualDocTargetId, setManualDocTargetId] = useState<string | null>(null);
  const [routingConfig, setRoutingConfig] = useState<OnboardingRoutingConfig>(() => loadOnboardingRoutingLocal(user.id) || DEFAULT_ONBOARDING_ROUTING_CONFIG);
  const [selectedScenarioId, setSelectedScenarioId] = useState<OnboardingScenarioId>('scenario_1');
  const [selectedSubScenarioId, setSelectedSubScenarioId] = useState<string | null>(null);
  const [activeScenarioWorkflowId, setActiveScenarioWorkflowId] = useState<string | null>(null);
  const [completedWorkflowScenarioIds, setCompletedWorkflowScenarioIds] = useState<Record<string, boolean>>({});
  const [resolvedScenarioBaseMode, setResolvedScenarioBaseMode] = useState<ScenarioBaseMode>('scenario_1');
  const [scenarioJumpDirective, setScenarioJumpDirective] = useState<ScenarioJumpDirective | null>(null);
  const [scenarioNavMenuOpen, setScenarioNavMenuOpen] = useState(false);
  const [workflowNavMenuOpen, setWorkflowNavMenuOpen] = useState(false);
  const [activeScenarioStepId, setActiveScenarioStepId] = useState<string | null>(null);
  const [businessProfileId, setBusinessProfileId] = useState<string>('auditeur_interne');
  const [periodicityMode, setPeriodicityMode] = useState<PeriodicityKind>('mission');
  const [periodicityDetail, setPeriodicityDetail] = useState<string>('Par Tâches séquentielles');
  const [feedbackWorkflow, setFeedbackWorkflow] = useState<SequentialWorkflowDefinition | null>(null);
  const [requestedSequentialWfId, setRequestedSequentialWfId] = useState<string | null>(null);
  const [sequentialWorkflows, setSequentialWorkflows] = useState<SequentialWorkflowDefinition[]>(() => loadSequentialWorkflowsLocal(user.id));
  const [scenarioPivotConfirmed, setScenarioPivotConfirmed] = useState(false);
  const [automationResetNonce, setAutomationResetNonce] = useState(0);
  const [scenarioToAgentLaunch, setScenarioToAgentLaunch] = useState<ScenarioToAgentLaunchRequest | null>(null);
  const [manualDocTree, setManualDocTree] = useState<WorkflowTreeNode>(() => {
    try {
      const saved = localStorage.getItem(`eaudit_doc_step_manuel_v1_${user.id || 'default'}`);
      if (saved) {
        const parsed = JSON.parse(saved) as WorkflowTreeNode;
        if (parsed && parsed.kind === 'root') return parsed;
      }
    } catch {
      // Fallback
    }
    return {
      id: nextWorkflowNodeId('doc_manuel_root'),
      name: 'Document étape manuel',
      value: 'Collecte & Context Engineering [DATA]',
      kind: 'root',
      checked: true,
      expanded: true,
      children: [createDocumentGroupNode()],
    };
  });

  const navMenuRef = useRef<HTMLDivElement | null>(null);
  const scenarioNavMenuRef = useRef<HTMLDivElement | null>(null);
  const workflowNavMenuRef = useRef<HTMLDivElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const importFileInputRef = useRef<HTMLInputElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    try {
      localStorage.setItem(`eaudit_doc_step_manuel_v1_${user.id || 'default'}`, JSON.stringify(manualDocTree));
    } catch {
      // Ignore storage quota errors
    }
  }, [manualDocTree, user.id]);

  const refreshMyShares = useCallback(async () => {
    setSharesLoading(true);
    setSharesError(null);
    try {
      const res = await shareApi.listMyShares();
      setMyShares(Array.isArray(res.shares) ? res.shares : []);
    } catch (err) {
      setSharesError(err instanceof Error ? err.message : 'Impossible de charger les partages collaboratifs.');
    } finally {
      setSharesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof propIsFullscreen === 'boolean') return undefined;
    const onFullscreenChange = () => {
      setInternalFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, [propIsFullscreen]);

  const effectiveIsFullscreen = typeof propIsFullscreen === 'boolean' ? propIsFullscreen : internalFullscreen;

  const handleFullscreenClick = useCallback(async () => {
    if (onToggleFullscreen) {
      await onToggleFullscreen();
      return;
    }
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if fullscreen is blocked by browser or iframe permissions
    }
  }, [onToggleFullscreen]);

  useEffect(() => {
    if (activeTab === 'partages') {
      void refreshMyShares();
    }
  }, [activeTab, refreshMyShares]);

  // Sync external requested tab (from Sidebar Workflow command builder popover)
  useEffect(() => {
    if (requestedTab) {
      setEditingQuestionId(null);
      setActiveTab(requestedTab);
    }
  }, [requestedTab, requestedTabNonce]);

  // Notify parent when active tab changes & auto-scroll active tab into view
  useEffect(() => {
    onActiveTabChange?.(activeTab);
    const btn = tabRefs.current[activeTab];
    if (btn) {
      btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  }, [activeTab, onActiveTabChange]);

  // Close navigation popovers on outside click
  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (navMenuOpen && navMenuRef.current && !navMenuRef.current.contains(e.target as Node)) {
        setNavMenuOpen(false);
      }
      if (scenarioNavMenuOpen && scenarioNavMenuRef.current && !scenarioNavMenuRef.current.contains(e.target as Node)) {
        setScenarioNavMenuOpen(false);
      }
      if (workflowNavMenuOpen && workflowNavMenuRef.current && !workflowNavMenuRef.current.contains(e.target as Node)) {
        setWorkflowNavMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [navMenuOpen, scenarioNavMenuOpen, workflowNavMenuOpen]);

  // Persist optional profile fields
  useEffect(() => {
    saveProfileMeta({ organization: profileOrg, email: profileEmail });
  }, [profileOrg, profileEmail]);

  // Prefill remembered answers from localStorage and mark them confirmed
  useEffect(() => {
    const rememberedUpdates: AnswersMap = {};
    const confirmedUpdates: Record<string, boolean> = {};
    for (const q of questions) {
      if (q.memoire_cle && memory[q.memoire_cle] && hasAnswerValue(memory[q.memoire_cle])) {
        rememberedUpdates[q.id] = {
          ...memory[q.memoire_cle],
          fromMemory: true,
        };
        confirmedUpdates[q.id] = true;
      }
    }
    if (Object.keys(rememberedUpdates).length > 0) {
      setAnswers((prev) => {
        const next = { ...prev };
        let changed = false;
        for (const [qId, val] of Object.entries(rememberedUpdates)) {
          if (!next[qId]) {
            next[qId] = val;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
      setConfirmedQuestions((prev) => {
        const next = { ...prev };
        let changed = false;
        for (const qId of Object.keys(confirmedUpdates)) {
          if (!next[qId]) {
            next[qId] = true;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }
  }, [memory, questions]);

  // Scroll conversational onboarding thread down smoothly when switching steps or confirming answers
  useEffect(() => {
    if (activeTab === 'besoins' || activeTab === 'documents' || activeTab === 'commandes') {
      const t = window.setTimeout(() => {
        if (chatScrollRef.current) {
          chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
        }
      }, 60);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [activeTab, confirmedQuestions, editingQuestionId]);

  const generatedChain = useMemo(() => generateCommandChain(answers), [answers]);
  const activeCommands = customCommands ?? generatedChain.steps;

  // Load persisted custom client workflows from server on mount/user switch
  useEffect(() => {
    setBuilderId(loadBuilderIdentification(user.id));
    let cancelled = false;
    setServerWorkflowsLoaded(false);
    clientApi
      .getCustomWorkflows()
      .then((res) => {
        if (cancelled) return;
        if (res.success && Array.isArray(res.workflows) && res.workflows.length > 0) {
          setIntegratedCommands(res.workflows);
          saveClientWorkflowsLocal(user.id, res.workflows);
        }
        setServerWorkflowsLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setServerWorkflowsLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [user.id]);

  // Persist collaborative builder identification whenever updated
  useEffect(() => {
    saveBuilderIdentification(user.id, builderId);
  }, [user.id, builderId]);

  // Load onboarding conditional routing & sequential workflows for Menu / Automation scenarios
  useEffect(() => {
    const localCfg = loadOnboardingRoutingLocal(user.id);
    if (localCfg) {
      setRoutingConfig(localCfg);
    }
    onboardingApi
      .getRouting()
      .then((res) => {
        if (res.success && res.routingConfig) {
          const normalized = normalizeOnboardingRoutingConfig(res.routingConfig);
          // Merge local user-added scenarios/workflows if local version is newer
          if (localCfg && localCfg.updatedAt > normalized.updatedAt) {
            setRoutingConfig(localCfg);
          } else {
            setRoutingConfig(normalized);
            saveOnboardingRoutingLocal(user.id, normalized);
          }
        }
      })
      .catch(() => undefined);
  }, [user.id]);

  const handleUpdateRoutingConfig = useCallback(
    (nextConfig: OnboardingRoutingConfig) => {
      const normalized = normalizeOnboardingRoutingConfig(nextConfig);
      setRoutingConfig(normalized);
      saveOnboardingRoutingLocal(user.id, normalized);
      if (user.role === 'admin') {
        void adminApi.updateOnboardingRouting(normalized).catch(() => undefined);
      }
    },
    [user.id, user.role]
  );

  const activeScenarioBranch = useMemo(
    () => routingConfig.branches.find((b) => b.id === selectedScenarioId) || routingConfig.branches[0],
    [routingConfig.branches, selectedScenarioId]
  );

  const getScenarioNavLabel = useCallback((branch?: { title: string; code: string; optionLabel?: string } | null, fallbackIdx = 0) => {
    if (!branch) return `Scénario ${fallbackIdx + 1}`;
    const explicitMatch = branch.title.match(/^(Scénario\s+\d+)/i);
    if (explicitMatch) return explicitMatch[1];
    const codeDigits = parseInt(branch.code.replace(/\D/g, ''), 10);
    if (!Number.isNaN(codeDigits) && codeDigits > 0) {
      return `Scénario ${codeDigits}`;
    }
    return branch.optionLabel || branch.title;
  }, []);

  const activeScenarioNavLabel = useMemo(() => {
    const idx = routingConfig.branches.findIndex((b) => b.id === activeScenarioBranch?.id);
    return getScenarioNavLabel(activeScenarioBranch, idx >= 0 ? idx : 0);
  }, [activeScenarioBranch, getScenarioNavLabel, routingConfig.branches]);

  const activeScenarioWorkflow: ScenarioWorkflowConfig | null = useMemo(
    () => (routingConfig.scenarioWorkflows || []).find((w) => w.id === activeScenarioWorkflowId && w.enabled) || null,
    [activeScenarioWorkflowId, routingConfig.scenarioWorkflows]
  );

  const orderedCheckedWorkflowItems = useMemo(() => {
    if (!activeScenarioWorkflow) return [];
    return [...activeScenarioWorkflow.items].filter((i) => i.checked).sort((a, b) => a.order - b.order);
  }, [activeScenarioWorkflow]);

  const handleToggleScenarioWorkflowItem = useCallback(
    (wfId: string, scenarioId: string) => {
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
      handleUpdateRoutingConfig({
        ...routingConfig,
        updatedAt: Date.now(),
        scenarioWorkflows: nextWorkflows,
      });
    },
    [handleUpdateRoutingConfig, routingConfig]
  );

  const handleMoveScenarioWorkflowItem = useCallback(
    (wfId: string, scenarioId: string, direction: -1 | 1) => {
      const nextWorkflows = (routingConfig.scenarioWorkflows || []).map((wf) => {
        if (wf.id !== wfId) return wf;
        const checked = [...wf.items].filter((i) => i.checked).sort((a, b) => a.order - b.order);
        const unchecked = wf.items.filter((i) => !i.checked);
        const idx = checked.findIndex((i) => i.scenarioId === scenarioId);
        const target = idx + direction;
        if (idx < 0 || target < 0 || target >= checked.length) return wf;
        const [moved] = checked.splice(idx, 1);
        checked.splice(target, 0, moved);
        return {
          ...wf,
          items: [...checked, ...unchecked].map((it, i) => ({ ...it, order: i + 1 })),
        };
      });
      handleUpdateRoutingConfig({
        ...routingConfig,
        updatedAt: Date.now(),
        scenarioWorkflows: nextWorkflows,
      });
    },
    [handleUpdateRoutingConfig, routingConfig]
  );

  const handleJumpToScenarioStep = useCallback(
    (params: {
      scenarioId: OnboardingScenarioId;
      subScenarioId?: string | null;
      stepId?: string;
      targetTab?: string;
      scenarioWorkflowId?: string | null;
    }) => {
      const targetBranch = routingConfig.branches.find((b) => b.id === params.scenarioId);
      if (!targetBranch) return;
      const baseMode = inferScenarioBaseMode(targetBranch);

      let stepTurn: ScenarioJumpDirective['stepTurn'];
      if (params.stepId === 's1_1') stepTurn = 'sub_scenario';
      else if (params.stepId === 's2_1') stepTurn = 's2_source';
      else if (params.stepId === 's2_2' || params.stepId === 's2_3') stepTurn = 's2_tasks';
      else if (params.stepId === 's3_1') stepTurn = 's3_skill';
      else if (params.stepId === 's3_2') stepTurn = 's3_example';
      else if (baseMode === 'custom') stepTurn = 'custom_steps';
      else if (baseMode === 'scenario_2') stepTurn = 's2_source';
      else if (baseMode === 'scenario_3') stepTurn = 's3_skill';
      else stepTurn = 'scenario';

      setScenarioJumpDirective({
        scenarioId: targetBranch.id,
        subScenarioId: params.subScenarioId,
        stepTurn,
        scenarioWorkflowId: params.scenarioWorkflowId,
        nonce: Date.now() + Math.random(),
      });

      setActiveScenarioStepId(params.stepId || targetBranch.steps[0]?.id || null);

      const validTabs = new Set<OnboardingStepTab>(STEP_TABS.map((t) => t.id));
      const destTab = (params.targetTab && validTabs.has(params.targetTab as OnboardingStepTab) ? params.targetTab : 'besoins') as OnboardingStepTab;
      setActiveTab(destTab);
      setScenarioNavMenuOpen(false);
      setWorkflowNavMenuOpen(false);
    },
    [routingConfig.branches]
  );

  const handleAdvanceWorkflowScenario = useCallback(() => {
    if (!activeScenarioWorkflow) return;
    setCompletedWorkflowScenarioIds((prev) => ({ ...prev, [selectedScenarioId]: true }));
    const idx = orderedCheckedWorkflowItems.findIndex((i) => i.scenarioId === selectedScenarioId);
    if (idx < 0 || idx + 1 >= orderedCheckedWorkflowItems.length) return;
    const nextItem = orderedCheckedWorkflowItems[idx + 1];
    handleJumpToScenarioStep({
      scenarioId: nextItem.scenarioId,
      subScenarioId: nextItem.subScenarioId ?? null,
      targetTab: 'besoins',
      scenarioWorkflowId: activeScenarioWorkflow.id,
    });
  }, [activeScenarioWorkflow, handleJumpToScenarioStep, orderedCheckedWorkflowItems, selectedScenarioId]);

  const handleNavigateFromAgentToScenario = useCallback(
    (req: AgentToScenarioNavigationRequest) => {
      if (req.dynamicScenarioWorkflow) {
        const syncedItems = syncWorkflowItemsWithBranches(
          req.dynamicScenarioWorkflow.items,
          routingConfig.branches,
          false
        );
        const dynamicWf: ScenarioWorkflowConfig = {
          ...req.dynamicScenarioWorkflow,
          enabled: true,
          isDynamic: true,
          items: syncedItems,
        };
        const existingList = routingConfig.scenarioWorkflows || [];
        const exists = existingList.some((w) => w.id === dynamicWf.id);
        const nextWorkflows = exists
          ? existingList.map((w) => (w.id === dynamicWf.id ? dynamicWf : w))
          : [dynamicWf, ...existingList];

        handleUpdateRoutingConfig({
          ...routingConfig,
          updatedAt: Date.now(),
          scenarioWorkflows: nextWorkflows,
        });

        const checkedOrdered = [...syncedItems]
          .filter((i) => i.checked)
          .sort((a, b) => a.order - b.order);
        const firstItem = checkedOrdered[0] || syncedItems[0];
        const firstScenarioId = firstItem?.scenarioId || routingConfig.branches[0]?.id || 'scenario_2';

        handleJumpToScenarioStep({
          scenarioId: firstScenarioId,
          subScenarioId: firstItem?.subScenarioId ?? null,
          stepId: routingConfig.branches.find((b) => b.id === firstScenarioId)?.steps[0]?.id,
          targetTab: 'besoins',
          scenarioWorkflowId: dynamicWf.id,
        });
        return;
      }

      if (req.scenarioWorkflowId) {
        const wf = (routingConfig.scenarioWorkflows || []).find((w) => w.id === req.scenarioWorkflowId);
        if (wf) {
          const checkedOrdered = [...wf.items]
            .filter((i) => i.checked)
            .sort((a, b) => a.order - b.order);
          const firstItem = checkedOrdered[0] || wf.items[0];
          const firstScenarioId = firstItem?.scenarioId || routingConfig.branches[0]?.id || 'scenario_1';
          handleJumpToScenarioStep({
            scenarioId: firstScenarioId,
            subScenarioId: firstItem?.subScenarioId ?? null,
            stepId: routingConfig.branches.find((b) => b.id === firstScenarioId)?.steps[0]?.id,
            targetTab: 'besoins',
            scenarioWorkflowId: wf.id,
          });
          return;
        }
      }

      if (req.scenarioId) {
        const branch = routingConfig.branches.find((b) => b.id === req.scenarioId);
        handleJumpToScenarioStep({
          scenarioId: branch ? branch.id : routingConfig.branches[0]?.id || 'scenario_1',
          subScenarioId: req.subScenarioId ?? null,
          stepId: branch?.steps[0]?.id,
          targetTab: 'besoins',
          scenarioWorkflowId: req.scenarioWorkflowId ?? null,
        });
      }
    },
    [handleJumpToScenarioStep, handleUpdateRoutingConfig, routingConfig]
  );

  const handleTalkToWorkflowAgent = useCallback(
    (ctx?: {
      scenarioId?: OnboardingScenarioId;
      scenarioTitle?: string;
      subScenarioId?: string | null;
      subScenarioTitle?: string | null;
      scenarioWorkflowId?: string | null;
      scenarioWorkflowTitle?: string | null;
      openVoice?: boolean;
      targetMode?: 'intelligent' | 'partner';
    }) => {
      const targetBranch =
        routingConfig.branches.find((b) => b.id === (ctx?.scenarioId || selectedScenarioId)) ||
        activeScenarioBranch;
      const resolvedSub =
        ctx?.subScenarioId !== undefined
          ? targetBranch?.subScenarios?.find((s) => s.id === ctx.subScenarioId) || null
          : targetBranch?.subScenarios?.find((s) => s.id === selectedSubScenarioId) || null;
      const resolvedWf =
        ctx?.scenarioWorkflowId !== undefined
          ? (routingConfig.scenarioWorkflows || []).find((w) => w.id === ctx.scenarioWorkflowId) || null
          : activeScenarioWorkflow;

      setScenarioToAgentLaunch({
        nonce: Date.now() + Math.random(),
        targetMode: ctx?.targetMode || 'intelligent',
        scenarioId: (targetBranch?.id || selectedScenarioId || 'scenario_1') as OnboardingScenarioId,
        scenarioTitle: ctx?.scenarioTitle || targetBranch?.title || 'Scénario E-audit',
        subScenarioId: ctx?.subScenarioId ?? resolvedSub?.id ?? null,
        subScenarioTitle: ctx?.subScenarioTitle ?? resolvedSub?.title ?? null,
        scenarioWorkflowId: ctx?.scenarioWorkflowId ?? resolvedWf?.id ?? null,
        scenarioWorkflowTitle: ctx?.scenarioWorkflowTitle ?? resolvedWf?.title ?? null,
        openVoice: Boolean(ctx?.openVoice),
      });
      setActiveTab(ctx?.targetMode === 'partner' ? 'partner' : 'intelligent');
    },
    [activeScenarioBranch, activeScenarioWorkflow, routingConfig.branches, routingConfig.scenarioWorkflows, selectedScenarioId, selectedSubScenarioId]
  );

  useEffect(() => {
    setSequentialWorkflows(loadSequentialWorkflowsLocal(user.id));
    clientApi
      .getSequentialWorkflows()
      .then((res) => {
        if (res.success && Array.isArray(res.sequentialWorkflows) && res.sequentialWorkflows.length > 0) {
          const deduped = ensureUniqueSequentialNodeIds(res.sequentialWorkflows);
          setSequentialWorkflows(deduped);
          saveSequentialWorkflowsLocal(user.id, deduped);
        }
      })
      .catch(() => undefined);

    const onSeqUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ sequentialWorkflows?: SequentialWorkflowDefinition[] }>).detail;
      if (detail && Array.isArray(detail.sequentialWorkflows)) {
        setSequentialWorkflows(ensureUniqueSequentialNodeIds(detail.sequentialWorkflows));
      }
    };
    window.addEventListener(SEQUENTIAL_WORKFLOWS_UPDATED_EVENT, onSeqUpdated);
    return () => window.removeEventListener(SEQUENTIAL_WORKFLOWS_UPDATED_EVENT, onSeqUpdated);
  }, [user.id]);

  const handleWorkflowTransferredToMenu = useCallback(
    (wf: SequentialWorkflowDefinition) => {
      setSequentialWorkflows((prev) => {
        const idx = prev.findIndex((item) => item.id === wf.id);
        const rawNext = idx >= 0 ? prev.map((item) => (item.id === wf.id ? wf : item)) : [wf, ...prev];
        const next = ensureUniqueSequentialNodeIds(rawNext);
        saveSequentialWorkflowsLocal(user.id, next);
        void clientApi.saveSequentialWorkflows(next).catch(() => undefined);
        return next;
      });
      setRequestedSequentialWfId(wf.id);
      setFeedbackWorkflow(null);
    },
    [user.id]
  );

  // Keep synchronized when CommandUpdateView updates custom client workflows
  useEffect(() => {
    const onWorkflowsUpdated = (event: Event) => {
      const custom = event as CustomEvent<{ workflows?: ClientIntegratedCommand[] }>;
      const updated = custom.detail?.workflows;
      if (Array.isArray(updated)) {
        setIntegratedCommands((prev) => (prev === updated ? prev : updated));
      }
    };
    window.addEventListener(CLIENT_WORKFLOWS_UPDATED_EVENT, onWorkflowsUpdated);
    return () => window.removeEventListener(CLIENT_WORKFLOWS_UPDATED_EVENT, onWorkflowsUpdated);
  }, []);

  // Synchronize onboarding activeCommands into Step 07 without overwriting existing modeled commands/docs
  useEffect(() => {
    if (!serverWorkflowsLoaded) return;
    setIntegratedCommands((prev) => {
      let changed = false;
      const next = [...prev];
      activeCommands.forEach((cmd, idx) => {
        const expectedId = `client_cmd_${cmd.stepId}_${idx + 1}`;
        const alreadyExists = next.some((item) => item.id === expectedId || item.etapeName.toLowerCase() === cmd.title.toLowerCase());
        if (!alreadyExists) {
          next.push(buildIntegratedCommandFromGenerated(cmd, idx));
          changed = true;
        }
      });
      if (changed && next.length > 0) {
        setOpenAccordionIds((openPrev) => ({ ...openPrev, [next[0].id]: true }));
      }
      return changed ? next : prev;
    });
  }, [activeCommands, serverWorkflowsLoaded]);

  const handleCollectedCase53Commands = useCallback((collected: GeneratedCommand[]) => {
    const stepCommands = collected.filter((cmd) => cmd.source !== 'Data_documents_entrants');
    if (stepCommands.length === 0) return;

    setIntegratedCommands((prev) => {
      let changed = false;
      const next = [...prev];
      stepCommands.forEach((cmd, idx) => {
        const expectedId = `client_cmd_${cmd.stepId}_${idx + 1}`;
        const alreadyIdx = next.findIndex((item) => item.id === expectedId || item.etapeName.toLowerCase() === cmd.title.toLowerCase());
        const built = buildIntegratedCommandFromGenerated(cmd, idx);
        if (cmd.phase) built.phaseName = cmd.phase;
        if (alreadyIdx === -1) {
          next.push(built);
          changed = true;
        } else if (!next[alreadyIdx].applied) {
          next[alreadyIdx] = { ...built, id: next[alreadyIdx].id, referenceCode: next[alreadyIdx].referenceCode };
          changed = true;
        }
      });
      if (changed && next.length > 0) {
        setOpenAccordionIds((openPrev) => ({ ...openPrev, [next[0].id]: true }));
      }
      return changed ? next : prev;
    });
  }, []);

  const handleUpdateIntegratedCommand = useCallback((cmdId: string, updater: (cmd: ClientIntegratedCommand) => ClientIntegratedCommand) => {
    setIntegratedCommands((prev) => prev.map((c) => (c.id === cmdId ? { ...updater(c), updatedAt: Date.now() } : c)));
    setIntegrationFeedback(null);
  }, []);

  const handleUpdateCommandTree = useCallback(
    (cmdId: string, nextTree: WorkflowTreeNode) => {
      handleUpdateIntegratedCommand(cmdId, (c) => ({ ...c, tree: nextTree }));
    },
    [handleUpdateIntegratedCommand]
  );

  const handleAddCustomIntegratedCommand = useCallback(() => {
    setIntegratedCommands((prev) => {
      const created = createEmptyClientCommand(prev.length);
      setOpenAccordionIds((openPrev) => ({ ...openPrev, [created.id]: true }));
      return [...prev, created];
    });
    setIntegrationFeedback(null);
  }, []);

  const handleDeleteIntegratedCommand = useCallback((cmdId: string) => {
    setIntegratedCommands((prev) => prev.filter((c) => c.id !== cmdId));
    setIntegrationFeedback(null);
  }, []);

  const handleApplyIntegration = useCallback(async () => {
    setApplyingIntegration(true);
    setIntegrationFeedback(null);
    const stamped = integratedCommands.map((c) => ({ ...c, applied: true, updatedAt: Date.now() }));
    setIntegratedCommands(stamped);
    saveClientWorkflowsLocal(user.id, stamped);
    try {
      const res = await clientApi.saveCustomWorkflows(stamped);
      if (res.success && Array.isArray(res.workflows)) {
        setIntegratedCommands(res.workflows);
        saveClientWorkflowsLocal(user.id, res.workflows);
      }
      setIntegrationFeedback(`${stamped.length} commande(s) intégrée(s) dans « Modélisation client > Workflow client » du menu Démarrer (Route 52).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sauvegarde serveur indisponible — intégration locale active.';
      setIntegrationFeedback(`Enregistré localement (${msg}).`);
    } finally {
      setApplyingIntegration(false);
    }
  }, [integratedCommands, user.id]);

  const handleRegenerateBuilderRef = useCallback(() => {
    const gen = generateCollaborativeReference();
    setBuilderId((prev) => ({
      ...prev,
      reference: gen.reference,
      codeAlpha: gen.codeAlpha,
      codeNumerique: gen.codeNumerique,
      dateHeure: gen.dateHeure,
    }));
    setIntegrationFeedback(`Nouvelle référence collaborative générée : ${gen.reference}`);
  }, []);

  const handleExportCommandsJson = useCallback(() => {
    const pkg = buildCollaborativeExportPackage(integratedCommands, builderId);
    const safeName = (builderId.nom || 'workflow_command_builder')
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '_')
      .replace(/^_+|_+$/g, '');
    const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName || 'wcb'}_${builderId.reference}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setImportError(null);
    setIntegrationFeedback(`${pkg.commands.length} commande(s) exportée(s) au format JSON collaboratif (${builderId.reference}).`);
  }, [builderId, integratedCommands]);

  const handleExportSingleCommandJson = useCallback(
    (cmd: ClientIntegratedCommand) => {
      const pkg = buildCollaborativeExportPackage([cmd], builderId);
      const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `commande_${cmd.referenceCode || cmd.id}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setImportError(null);
      setIntegrationFeedback(`Commande « ${cmd.etapeName} » exportée (${cmd.referenceCode}).`);
    },
    [builderId]
  );

  const handleImportCommandsFile = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      setImportError(null);
      try {
        const rawText = await file.text();
        const { commands: importedList, identification } = parseCollaborativeImportPayload(rawText, integratedCommands.length);
        if (identification) {
          setBuilderId((prev) => ({
            nom: typeof identification.nom === 'string' && identification.nom.trim() ? identification.nom.trim() : prev.nom,
            reference: typeof identification.reference === 'string' && identification.reference.trim() ? identification.reference.trim() : prev.reference,
            codeAlpha: typeof identification.codeAlpha === 'string' && identification.codeAlpha.trim() ? identification.codeAlpha.trim() : prev.codeAlpha,
            codeNumerique: typeof identification.codeNumerique === 'string' && identification.codeNumerique.trim() ? identification.codeNumerique.trim() : prev.codeNumerique,
            dateHeure: typeof identification.dateHeure === 'string' && identification.dateHeure.trim() ? identification.dateHeure.trim() : prev.dateHeure,
          }));
        }

        let addedCount = 0;
        let updatedCount = 0;
        setIntegratedCommands((prev) => {
          const next = [...prev];
          for (const imp of importedList) {
            const matchIdx = next.findIndex((c) => c.id === imp.id || (imp.referenceCode && c.referenceCode === imp.referenceCode));
            if (matchIdx >= 0) {
              next[matchIdx] = { ...imp, id: next[matchIdx].id };
              updatedCount += 1;
            } else {
              next.push(imp);
              addedCount += 1;
            }
          }
          saveClientWorkflowsLocal(user.id, next);
          return next;
        });

        setOpenAccordionIds((prev) => {
          const nextOpen = { ...prev };
          for (const imp of importedList) {
            nextOpen[imp.id] = true;
          }
          return nextOpen;
        });

        setIntegrationFeedback(`${importedList.length} commande(s) importée(s) (${addedCount} ajoutée(s), ${updatedCount} mise(s) à jour). Cliquez sur Appliquer pour synchroniser.`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Impossible d’importer ce fichier JSON.';
        setImportError(msg);
      }
    },
    [integratedCommands.length, user.id]
  );

  const existingCategories = useMemo(() => {
    return Array.from(new Set(integratedCommands.map((c) => c.categoryName.trim()).filter(Boolean)));
  }, [integratedCommands]);

  const existingActivites = useMemo(() => {
    return Array.from(new Set(integratedCommands.map((c) => (c.activite || '').trim()).filter(Boolean)));
  }, [integratedCommands]);

  // Determine which question in 'besoins' is currently waiting for user answer (or being edited)
  const activeBesoinsQuestion = useMemo(() => {
    if (editingQuestionId && BESOINS_QUESTION_IDS.includes(editingQuestionId)) {
      return questions.find((q) => q.id === editingQuestionId) || null;
    }
    for (const qId of BESOINS_QUESTION_IDS) {
      const q = questions.find((item) => item.id === qId);
      if (!q) continue;
      if (!confirmedQuestions[q.id]) {
        return q;
      }
    }
    return null;
  }, [confirmedQuestions, editingQuestionId, questions]);

  const documentsQuestion = useMemo(() => questions.find((q) => q.id === 'documents') || null, [questions]);
  const demoQuestion = useMemo(() => questions.find((q) => q.id === 'demo') || null, [questions]);

  const besoinsCompleted = useMemo(() => {
    return BESOINS_QUESTION_IDS.every((qId) => Boolean(confirmedQuestions[qId]));
  }, [confirmedQuestions]);

  const documentsCompleted = Boolean(confirmedQuestions.documents);
  const demoCompleted = Boolean(confirmedQuestions.demo);

  const handleSelectSingleOption = useCallback(
    (question: ScenarioQuestion, optionId: string, optionLabel: string) => {
      setCustomCommands(null);
      const updated: QuestionAnswer = {
        selectedIds: [optionId],
        selectedLabels: [optionLabel],
        otherText: '',
        skipped: false,
        fromMemory: false,
      };

      setAnswers((prev) => ({
        ...prev,
        [question.id]: updated,
      }));
      setConfirmedQuestions((prev) => ({
        ...prev,
        [question.id]: true,
      }));

      if (question.memoire_cle) {
        setMemory(saveMemoryKey(question.memoire_cle, updated));
      }

      if (editingQuestionId === question.id) {
        setEditingQuestionId(null);
      }
      setCustomInputText('');
    },
    [editingQuestionId]
  );

  const handleToggleMultiOption = useCallback((question: ScenarioQuestion, optionId: string, optionLabel: string, isExclusive?: boolean) => {
    setCustomCommands(null);
    setAnswers((prev) => {
      const existing = prev[question.id] || EMPTY_ANSWER;
      let nextIds: string[];
      let nextLabels: string[];

      if (isExclusive) {
        const already = existing.selectedIds.includes(optionId);
        nextIds = already ? [] : [optionId];
        nextLabels = already ? [] : [optionLabel];
      } else {
        const exclusiveIds = new Set(question.options.filter((o) => o.exclusif).map((o) => o.id));
        const paired = existing.selectedIds.map((id, idx) => ({ id, label: existing.selectedLabels[idx] || '' })).filter((item) => !exclusiveIds.has(item.id));

        const foundIdx = paired.findIndex((item) => item.id === optionId);
        if (foundIdx >= 0) {
          paired.splice(foundIdx, 1);
        } else {
          paired.push({ id: optionId, label: optionLabel });
        }
        nextIds = paired.map((p) => p.id);
        nextLabels = paired.map((p) => p.label);
      }

      const updated: QuestionAnswer = {
        selectedIds: nextIds,
        selectedLabels: nextLabels,
        otherText: existing.otherText,
        skipped: false,
        fromMemory: false,
      };

      if (question.memoire_cle && hasAnswerValue(updated)) {
        setMemory(saveMemoryKey(question.memoire_cle, updated));
      }

      return {
        ...prev,
        [question.id]: updated,
      };
    });
  }, []);

  const handleConfirmMultiQuestion = useCallback(
    (question: ScenarioQuestion | null) => {
      if (!question) return;
      const ans = answers[question.id];
      if (question.memoire_cle && ans && hasAnswerValue(ans)) {
        setMemory(saveMemoryKey(question.memoire_cle, ans));
      }
      setConfirmedQuestions((prev) => ({
        ...prev,
        [question.id]: true,
      }));
      if (editingQuestionId === question.id) {
        setEditingQuestionId(null);
      }
      setCustomInputText('');
      if (question.id === 'documents') {
        setActiveTab('commandes');
      }
    },
    [answers, editingQuestionId]
  );

  const handleSubmitCustomText = useCallback(
    (question: ScenarioQuestion) => {
      const trimmed = customInputText.trim();
      if (!trimmed) return;
      setCustomCommands(null);
      const existing = answers[question.id] || EMPTY_ANSWER;
      const updated: QuestionAnswer = question.multiSelect
        ? {
            selectedIds: existing.selectedIds,
            selectedLabels: existing.selectedLabels,
            otherText: trimmed,
            skipped: false,
            fromMemory: false,
          }
        : {
            selectedIds: [],
            selectedLabels: [],
            otherText: trimmed,
            skipped: false,
            fromMemory: false,
          };

      setAnswers((prev) => ({
        ...prev,
        [question.id]: updated,
      }));
      setConfirmedQuestions((prev) => ({
        ...prev,
        [question.id]: true,
      }));

      if (question.memoire_cle) {
        setMemory(saveMemoryKey(question.memoire_cle, updated));
      }

      setCustomInputText('');
      if (editingQuestionId === question.id) {
        setEditingQuestionId(null);
      }
      if (question.id === 'documents') {
        setActiveTab('commandes');
      }
    },
    [answers, customInputText, editingQuestionId]
  );

  const handleSkipActiveQuestion = useCallback(
    (question: ScenarioQuestion | null) => {
      if (!question) return;
      setCustomCommands(null);
      setAnswers((prev) => ({
        ...prev,
        [question.id]: {
          selectedIds: [],
          selectedLabels: [],
          otherText: '',
          skipped: true,
        },
      }));
      setConfirmedQuestions((prev) => ({
        ...prev,
        [question.id]: true,
      }));
      if (editingQuestionId === question.id) {
        setEditingQuestionId(null);
      }
      if (question.id === 'documents') {
        setActiveTab('commandes');
      }
    },
    [editingQuestionId]
  );

  const handleResetAll = useCallback(() => {
    setAnswers({});
    setConfirmedQuestions({});
    setCustomCommands(null);
    setEditingQuestionId(null);
    setCustomInputText('');
    setFeedbackWorkflow(null);
    setScenarioPivotConfirmed(false);
    setSelectedSubScenarioId(null);
    setActiveScenarioWorkflowId(null);
    setCompletedWorkflowScenarioIds({});
    setAutomationResetNonce((n) => n + 1);
    setActiveTab('besoins');
  }, []);

  const handleResetMemory = useCallback(() => {
    const cleared = clearMemoryStore();
    setMemory(cleared);
    setAnswers({});
    setConfirmedQuestions({});
  }, []);

  const handleCopyCommand = async (cmdText: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(cmdText);
      setCopiedCmdIdx(idx);
      window.setTimeout(() => setCopiedCmdIdx(null), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleStartEditQuestion = (q: ScenarioQuestion) => {
    setEditingQuestionId(q.id);
    setCustomInputText(answers[q.id]?.otherText || '');
    if (q.section === 'besoins') setActiveTab('besoins');
    else if (q.section === 'documents') setActiveTab('documents');
    else setActiveTab('commandes');
  };

  const memoryKeyCount = Object.keys(memory).length;
  const activeStepMeta = STEP_TABS.find((t) => t.id === activeTab) || STEP_TABS[0];

  // Visible conversational questions in Steps 02, 04, 05
  const visibleConversationQuestions = useMemo(() => {
    const list: ScenarioQuestion[] = [];
    for (const q of questions) {
      if (activeTab === 'besoins') {
        if (q.section !== 'besoins') break;
        list.push(q);
        if (activeBesoinsQuestion && activeBesoinsQuestion.id === q.id && !editingQuestionId) {
          break;
        }
      } else if (activeTab === 'documents') {
        if (q.section === 'besoins') {
          if (confirmedQuestions[q.id]) list.push(q);
        } else if (q.id === 'documents') {
          list.push(q);
        }
      } else if (activeTab === 'commandes') {
        if (q.id === 'demo') {
          list.push(q);
        } else if (confirmedQuestions[q.id]) {
          list.push(q);
        }
      }
    }
    return list;
  }, [activeBesoinsQuestion, activeTab, confirmedQuestions, editingQuestionId, questions]);

  const isQuestionInteractive = useCallback(
    (q: ScenarioQuestion): boolean => {
      if (editingQuestionId === q.id) return true;
      if (activeTab === 'besoins' && activeBesoinsQuestion?.id === q.id) return true;
      if (activeTab === 'documents' && q.id === 'documents' && !documentsCompleted) return true;
      if (activeTab === 'commandes' && q.id === 'demo' && !demoCompleted) return true;
      return false;
    },
    [activeBesoinsQuestion, activeTab, demoCompleted, documentsCompleted, editingQuestionId]
  );

  const selectedCommandStepTitles = useMemo(() => {
    return activeCommands.map((cmd) => cmd.title);
  }, [activeCommands]);

  return (
    <main data-demo-id='page-workflow-command-builder' className='flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-[var(--cp-canvas-bg)]'>
      {/* FROZEN TOP BAR (Ligne figée au-dessus des questionnaires — 01. Profil .. 06. Exécution) */}
      <header className='h-14 bg-[var(--cp-topbar-bg)] border-b border-[var(--cp-border-subtle)] px-3 sm:px-6 flex items-center justify-between gap-3 shrink-0 z-20'>
        <div className='flex items-center gap-2.5 shrink-0'>
          <div className='flex items-center gap-2'>
            <img src='/logo.png' alt='E-audit' className='w-6 h-6 rounded object-contain shrink-0' />
            <span className='font-semibold text-[14px] text-[var(--cp-text-primary)] hidden md:inline whitespace-nowrap'>E-audit</span>
          </div>
          <button type='button' onClick={onBackToChat} className='inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-xs font-medium text-[var(--cp-text-primary)] transition-colors cursor-pointer whitespace-nowrap' title='Revenir au chat principal'>
            <ArrowLeft className='w-3.5 h-3.5' />
            <span className='hidden sm:inline'>Revenir au chat</span>
          </button>
        </div>

        {/* Progressive Onboarding Steps */}
        <nav className='flex-1 min-w-0 flex items-center gap-3 sm:gap-4 overflow-x-auto h-full px-1' aria-label="Étapes d'onboarding">
          {STEP_TABS.map((step) => {
            const isActive = step.id === activeTab;
            return (
              <button
                key={step.id}
                ref={(el) => {
                  tabRefs.current[step.id] = el;
                }}
                type='button'
                onClick={() => {
                  setEditingQuestionId(null);
                  setActiveTab(step.id);
                }}
                className={`relative h-full shrink-0 inline-flex items-center gap-1.5 text-xs sm:text-[13px] whitespace-nowrap transition-colors cursor-pointer px-0.5 ${isActive ? 'font-semibold text-[var(--cp-text-primary)]' : 'text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)]'}`}
              >
                <span className='font-mono text-[11px] opacity-75 tabular-nums'>{step.num}.</span>
                <span>{step.label}</span>
                {isActive && <span className='absolute inset-x-0 bottom-0 h-0.5 bg-[var(--cp-accent-bg)] rounded-full' />}
              </button>
            );
          })}
        </nav>

        {/* Right Top Action: Démarrer / Recommencer + Plein écran + Admin */}
        <div className='flex items-center gap-2 shrink-0'>
          <button type='button' onClick={() => void handleFullscreenClick()} className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${effectiveIsFullscreen ? 'border-[var(--cp-accent-bg)] bg-[var(--cp-accent-soft-bg)] text-[var(--cp-text-primary)]' : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)]'}`} title={effectiveIsFullscreen ? 'Quitter le plein écran' : 'Mettre en plein écran'} aria-label={effectiveIsFullscreen ? 'Quitter le plein écran' : 'Mettre en plein écran'}>
            {effectiveIsFullscreen ? <Minimize2 className='w-3.5 h-3.5' /> : <Maximize2 className='w-3.5 h-3.5' />}
            <span className='hidden xl:inline'>{effectiveIsFullscreen ? 'Quitter plein écran' : 'Plein écran'}</span>
          </button>

          {activeTab === 'profil' ? (
            <button type='button' onClick={() => setActiveTab('besoins')} className='inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl cp-accent-btn text-xs font-semibold cursor-pointer whitespace-nowrap'>
              <span>Démarrer</span>
            </button>
          ) : (
            <button type='button' onClick={handleResetAll} className='inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl cp-accent-btn text-xs font-semibold cursor-pointer whitespace-nowrap' title='Recommencer le parcours'>
              <RotateCcw className='w-3.5 h-3.5' />
              <span className='hidden sm:inline'>Recommencer</span>
            </button>
          )}

          {user.role === 'admin' && onOpenAdmin && (
            <button type='button' onClick={onOpenAdmin} className='hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-xs font-semibold text-[var(--cp-text-primary)] cursor-pointer transition-colors whitespace-nowrap'>
              <Shield className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' />
              <span>Admin</span>
            </button>
          )}
        </div>
      </header>

      {/* FROZEN SUB-BAR (Présentation / Parcours Onboarding / Atelier pratique + Navigation + Navigation scénarios) */}
      <div className='shrink-0 bg-[var(--cp-canvas-bg)] border-b border-[var(--cp-border-subtle)] px-4 sm:px-8 py-2 flex flex-wrap items-center justify-between gap-2 z-10'>
        <div className='flex flex-wrap items-center gap-2'>
          <div ref={navMenuRef} className='relative inline-flex items-center rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-0.5 shadow-2xs'>
            <span className='inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--cp-sidebar-active)] text-xs font-semibold text-[var(--cp-text-primary)] whitespace-nowrap'>
              <Terminal className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' />
              <span>{activeStepMeta.badge}</span>
            </span>
            <button
              type='button'
              onClick={() => {
                setNavMenuOpen((v) => !v);
                setScenarioNavMenuOpen(false);
                setWorkflowNavMenuOpen(false);
              }}
              className='inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] cursor-pointer whitespace-nowrap'
            >
              <span>Navigation</span>
              <ChevronDown className='w-3.5 h-3.5' />
            </button>

            {navMenuOpen && (
              <div className='absolute left-0 top-full mt-1.5 w-80 max-h-[70vh] overflow-y-auto rounded-2xl cp-popover py-1.5 z-50'>
                <div className='px-3.5 py-1.5 text-[11px] font-semibold text-[var(--cp-text-muted)] border-b border-[var(--cp-border-subtle)]'>Aller à l’étape</div>
                {STEP_TABS.map((step) => {
                  const isCurrent = step.id === activeTab;
                  return (
                    <button
                      key={step.id}
                      type='button'
                      onClick={() => {
                        setEditingQuestionId(null);
                        setActiveTab(step.id);
                        setNavMenuOpen(false);
                      }}
                      className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-[var(--cp-sidebar-hover)] cursor-pointer ${isCurrent ? 'font-semibold text-[var(--cp-text-primary)] bg-[var(--cp-sidebar-active)]/60' : 'text-[var(--cp-text-secondary)]'}`}
                    >
                      <span className='truncate'>
                        {step.num}. {step.label}
                      </span>
                      {isCurrent && <Check className='w-3.5 h-3.5 shrink-0 text-[var(--cp-accent-bg)]' />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Navbar 1 : Navigation Scénario (Scénario | Scénario X) — style identique à Parcours Onboarding, étapes sans détail de question */}
          <div ref={scenarioNavMenuRef} className='relative inline-flex items-center rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-0.5 shadow-2xs'>
            <span className='inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--cp-sidebar-active)] text-xs font-semibold text-[var(--cp-text-primary)] whitespace-nowrap'>
              <GitBranch className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' />
              <span>Scénario</span>
            </span>
            <button
              type='button'
              data-demo-id='btn-scenario-navigation'
              onClick={() => {
                setScenarioNavMenuOpen((v) => !v);
                setNavMenuOpen(false);
                setWorkflowNavMenuOpen(false);
              }}
              className='inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] cursor-pointer whitespace-nowrap'
              title={activeScenarioBranch?.title || 'Naviguer dans les étapes du scénario'}
            >
              <span>{activeScenarioNavLabel}</span>
              <ChevronDown className='w-3.5 h-3.5' />
            </button>

            {scenarioNavMenuOpen && (
              <div className='absolute left-0 top-full mt-1.5 w-80 max-w-[calc(100vw-2rem)] max-h-[70vh] overflow-y-auto rounded-2xl cp-popover py-1.5 z-50'>
                <div className='px-3.5 py-1.5 text-[11px] font-semibold text-[var(--cp-text-muted)] border-b border-[var(--cp-border-subtle)]'>
                  Étapes · {activeScenarioNavLabel}
                </div>

                {(activeScenarioBranch?.steps || []).map((st, stIdx) => {
                  const isStepCurrent = activeScenarioStepId ? activeScenarioStepId === st.id : stIdx === 0 && activeTab === st.targetTab;
                  return (
                    <button
                      key={st.id}
                      type='button'
                      onClick={() =>
                        handleJumpToScenarioStep({
                          scenarioId: activeScenarioBranch.id,
                          subScenarioId: selectedSubScenarioId,
                          stepId: st.id,
                          targetTab: st.targetTab,
                          scenarioWorkflowId: activeScenarioWorkflowId,
                        })
                      }
                      className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-[var(--cp-sidebar-hover)] cursor-pointer ${
                        isStepCurrent ? 'font-semibold text-[var(--cp-text-primary)] bg-[var(--cp-sidebar-active)]/60' : 'text-[var(--cp-text-secondary)]'
                      }`}
                    >
                      <span className='truncate'>
                        {String(stIdx + 1).padStart(2, '0')}. {st.title}
                      </span>
                      {isStepCurrent && <Check className='w-3.5 h-3.5 shrink-0 text-[var(--cp-accent-bg)]' />}
                    </button>
                  );
                })}

                {(activeScenarioBranch?.subScenarios || []).filter((s) => s.enabled).length > 0 && (
                  <>
                    <div className='px-3.5 pt-2 pb-1 text-[11px] font-semibold text-[var(--cp-text-muted)] border-t border-[var(--cp-border-subtle)] mt-1'>
                      Sous-scénarios
                    </div>
                    {(activeScenarioBranch?.subScenarios || [])
                      .filter((s) => s.enabled)
                      .map((sub) => {
                        const isSubCurrent = selectedSubScenarioId === sub.id;
                        return (
                          <button
                            key={sub.id}
                            type='button'
                            onClick={() =>
                              handleJumpToScenarioStep({
                                scenarioId: activeScenarioBranch.id,
                                subScenarioId: sub.id,
                                targetTab: 'besoins',
                                scenarioWorkflowId: activeScenarioWorkflowId,
                              })
                            }
                            className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-[var(--cp-sidebar-hover)] cursor-pointer ${
                              isSubCurrent ? 'font-semibold text-[var(--cp-text-primary)] bg-[var(--cp-sidebar-active)]/60' : 'text-[var(--cp-text-secondary)]'
                            }`}
                          >
                            <span className='truncate'>
                              {sub.code} · {sub.title}
                            </span>
                            {isSubCurrent && <Check className='w-3.5 h-3.5 shrink-0 text-[var(--cp-accent-bg)]' />}
                          </button>
                        );
                      })}
                  </>
                )}

                <div className='px-3.5 pt-2 pb-1 text-[11px] font-semibold text-[var(--cp-text-muted)] border-t border-[var(--cp-border-subtle)] mt-1'>
                  Scénarios
                </div>
                {routingConfig.branches
                  .filter((b) => b.enabled)
                  .map((branch, bIdx) => {
                    const isBranchCurrent = branch.id === selectedScenarioId;
                    const shortLabel = getScenarioNavLabel(branch, bIdx);
                    return (
                      <button
                        key={branch.id}
                        type='button'
                        onClick={() =>
                          handleJumpToScenarioStep({
                            scenarioId: branch.id,
                            subScenarioId: null,
                            stepId: branch.steps[0]?.id,
                            targetTab: branch.entryTab || 'besoins',
                            scenarioWorkflowId: activeScenarioWorkflowId,
                          })
                        }
                        className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-[var(--cp-sidebar-hover)] cursor-pointer ${
                          isBranchCurrent ? 'font-semibold text-[var(--cp-text-primary)] bg-[var(--cp-sidebar-active)]/60' : 'text-[var(--cp-text-secondary)]'
                        }`}
                      >
                        <span className='truncate'>{shortLabel}</span>
                        {isBranchCurrent && <Check className='w-3.5 h-3.5 shrink-0 text-[var(--cp-accent-bg)]' />}
                      </button>
                    );
                  })}

                {(routingConfig.scenarioWorkflows || []).filter((wf) => wf.enabled).length > 0 && (
                  <>
                    <div className='px-3.5 pt-2 pb-1 text-[11px] font-semibold text-[var(--cp-text-muted)] border-t border-[var(--cp-border-subtle)] mt-1'>
                      Workflows de scénario
                    </div>
                    {(routingConfig.scenarioWorkflows || [])
                      .filter((wf) => wf.enabled)
                      .map((wf) => {
                        const checkedItems = [...wf.items].filter((i) => i.checked).sort((a, b) => a.order - b.order);
                        const first = checkedItems[0] || wf.items[0];
                        const isWfActive = wf.id === activeScenarioWorkflowId;
                        return (
                          <button
                            key={wf.id}
                            type='button'
                            onClick={() => {
                              if (first) {
                                handleJumpToScenarioStep({
                                  scenarioId: first.scenarioId,
                                  subScenarioId: first.subScenarioId ?? null,
                                  stepId: routingConfig.branches.find((b) => b.id === first.scenarioId)?.steps[0]?.id,
                                  targetTab: 'besoins',
                                  scenarioWorkflowId: wf.id,
                                });
                              }
                            }}
                            className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-[var(--cp-sidebar-hover)] cursor-pointer ${
                              isWfActive ? 'font-semibold text-[var(--cp-text-primary)] bg-[var(--cp-sidebar-active)]/60' : 'text-[var(--cp-text-secondary)]'
                            }`}
                          >
                            <span className='truncate'>{wf.title}</span>
                            {isWfActive && <Check className='w-3.5 h-3.5 shrink-0 text-[var(--cp-accent-bg)]' />}
                          </button>
                        );
                      })}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Navbar 2 : Seconde navigation visible uniquement dans un Workflow de scénario (Workflow scénario | Scénario X) */}
          {activeScenarioWorkflow && (
            <div ref={workflowNavMenuRef} className='relative inline-flex items-center rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-0.5 shadow-2xs'>
              <span className='inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--cp-sidebar-active)] text-xs font-semibold text-[var(--cp-text-primary)] whitespace-nowrap'>
                <Layers className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' />
                <span>Workflow scénario</span>
              </span>
              <button
                type='button'
                data-demo-id='btn-workflow-scenario-navigation'
                onClick={() => {
                  setWorkflowNavMenuOpen((v) => !v);
                  setScenarioNavMenuOpen(false);
                  setNavMenuOpen(false);
                }}
                className='inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] cursor-pointer whitespace-nowrap'
                title={activeScenarioWorkflow.title}
              >
                <span>{activeScenarioNavLabel}</span>
                <ChevronDown className='w-3.5 h-3.5' />
              </button>

              {workflowNavMenuOpen && (
                <div className='absolute left-0 top-full mt-1.5 w-80 max-w-[calc(100vw-2rem)] max-h-[70vh] overflow-y-auto rounded-2xl cp-popover py-1.5 z-50'>
                  <div className='px-3.5 py-1.5 text-[11px] font-semibold text-[var(--cp-text-muted)] border-b border-[var(--cp-border-subtle)] flex items-center justify-between gap-2'>
                    <span className='truncate'>{activeScenarioWorkflow.title}</span>
                    <span className='font-mono tabular-nums shrink-0'>
                      {orderedCheckedWorkflowItems.length}/{activeScenarioWorkflow.items.length}
                    </span>
                  </div>

                  {activeScenarioWorkflow.items.map((item, rawIdx) => {
                    const branch = routingConfig.branches.find((b) => b.id === item.scenarioId);
                    if (!branch) return null;
                    const orderIdx = orderedCheckedWorkflowItems.findIndex((c) => c.scenarioId === item.scenarioId);
                    const isCurrent = branch.id === selectedScenarioId;
                    const shortLabel = getScenarioNavLabel(branch, rawIdx);
                    return (
                      <div
                        key={branch.id}
                        className={`w-full px-3.5 py-2 text-xs flex items-center justify-between gap-2 hover:bg-[var(--cp-sidebar-hover)] ${
                          isCurrent ? 'font-semibold text-[var(--cp-text-primary)] bg-[var(--cp-sidebar-active)]/60' : 'text-[var(--cp-text-secondary)]'
                        }`}
                      >
                        <div className='flex items-center gap-2 min-w-0 flex-1'>
                          <input
                            type='checkbox'
                            checked={item.checked}
                            onChange={() => handleToggleScenarioWorkflowItem(activeScenarioWorkflow.id, branch.id)}
                            className='rounded border-[var(--cp-border-strong)] cursor-pointer shrink-0'
                            title='Cocher pour sélectionner cette étape séquentielle'
                          />
                          <button
                            type='button'
                            onClick={() =>
                              handleJumpToScenarioStep({
                                scenarioId: branch.id,
                                subScenarioId: item.subScenarioId ?? null,
                                stepId: branch.steps[0]?.id,
                                targetTab: 'besoins',
                                scenarioWorkflowId: activeScenarioWorkflow.id,
                              })
                            }
                            className='text-left truncate cursor-pointer flex-1'
                          >
                            {item.checked ? `${String(orderIdx + 1).padStart(2, '0')}. ` : ''}
                            {shortLabel}
                          </button>
                        </div>

                        <div className='flex items-center gap-1 shrink-0'>
                          {item.checked && (
                            <>
                              <button
                                type='button'
                                disabled={orderIdx <= 0}
                                onClick={() => handleMoveScenarioWorkflowItem(activeScenarioWorkflow.id, branch.id, -1)}
                                className='p-0.5 rounded hover:bg-[var(--cp-canvas-bg)] disabled:opacity-30 cursor-pointer'
                                title='Monter'
                              >
                                <ArrowUp className='w-3 h-3' />
                              </button>
                              <button
                                type='button'
                                disabled={orderIdx < 0 || orderIdx >= orderedCheckedWorkflowItems.length - 1}
                                onClick={() => handleMoveScenarioWorkflowItem(activeScenarioWorkflow.id, branch.id, 1)}
                                className='p-0.5 rounded hover:bg-[var(--cp-canvas-bg)] disabled:opacity-30 cursor-pointer'
                                title='Descendre'
                              >
                                <ArrowDown className='w-3 h-3' />
                              </button>
                            </>
                          )}
                          {isCurrent && <Check className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' />}
                        </div>
                      </div>
                    );
                  })}

                  <div className='px-3.5 pt-2 pb-1 mt-1 border-t border-[var(--cp-border-subtle)] flex items-center justify-between gap-2 text-xs'>
                    {orderedCheckedWorkflowItems.findIndex((i) => i.scenarioId === selectedScenarioId) >= 0 &&
                    orderedCheckedWorkflowItems.findIndex((i) => i.scenarioId === selectedScenarioId) < orderedCheckedWorkflowItems.length - 1 ? (
                      <button
                        type='button'
                        onClick={handleAdvanceWorkflowScenario}
                        className='inline-flex items-center gap-1 font-semibold text-[var(--cp-accent-bg)] hover:underline cursor-pointer'
                      >
                        <span>Étape suivante</span>
                        <ArrowRight className='w-3 h-3' />
                      </button>
                    ) : (
                      <span />
                    )}
                    <button
                      type='button'
                      onClick={() => {
                        setActiveScenarioWorkflowId(null);
                        setWorkflowNavMenuOpen(false);
                      }}
                      className='text-[11px] text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] underline cursor-pointer'
                    >
                      Quitter
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab !== 'intelligent' && activeTab !== 'partner' && (
            <button
              type='button'
              data-demo-id='btn-subbar-talk-workflow-agent'
              onClick={() => handleTalkToWorkflowAgent()}
              className='inline-flex items-center gap-1.5 rounded-xl cp-accent-btn px-3 py-1.5 text-xs font-semibold cursor-pointer shadow-2xs whitespace-nowrap'
              title='Ouvrir l’Agent Workflow pour poser vos questions en direct sur les scénarios'
            >
              <MessageSquare className='w-3.5 h-3.5' />
              <span>Parler à l’agent workflow</span>
            </button>
          )}

          <button type='button' data-demo-id='btn-onboarding-fullscreen' onClick={() => void handleFullscreenClick()} className={`inline-flex items-center justify-center px-2.5 py-1.5 rounded-xl border transition-colors cursor-pointer shadow-2xs ${effectiveIsFullscreen ? 'border-[var(--cp-accent-bg)] bg-[var(--cp-accent-soft-bg)] text-[var(--cp-text-primary)]' : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)]'}`} title={effectiveIsFullscreen ? 'Quitter le plein écran' : 'Mettre en plein écran'} aria-label={effectiveIsFullscreen ? 'Quitter le plein écran' : 'Mettre en plein écran'}>
            {effectiveIsFullscreen ? <Minimize2 className='w-4 h-4' /> : <Maximize2 className='w-4 h-4' />}
          </button>

          <span className='text-[11px] font-mono text-[var(--cp-text-muted)] hidden sm:inline tabular-nums whitespace-nowrap'>Scénario E-Audit v1.0 · 2dl3ntnj.rpcld.co</span>
        </div>
      </div>

      {/* BANDEAU WORKFLOW DE SCÉNARIO ACTIF (PRÉSENTE TOUS LES SCÉNARIOS AVEC CASE À COCHER SÉQUENTIELLE) */}
      {activeScenarioWorkflow && (
        <div className='shrink-0 bg-[var(--cp-surface-bg)] border-b border-[var(--cp-border-subtle)] px-4 sm:px-8 py-2 flex flex-wrap items-center justify-between gap-2'>
          <div className='flex items-center gap-2 overflow-x-auto min-w-0 flex-1'>
            <span className='inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--cp-text-primary)] whitespace-nowrap shrink-0'>
              <GitBranch className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' />
              <span>{activeScenarioWorkflow.code} :</span>
            </span>
            {activeScenarioWorkflow.items.map((item) => {
              const branch = routingConfig.branches.find((b) => b.id === item.scenarioId);
              if (!branch) return null;
              const orderIdx = orderedCheckedWorkflowItems.findIndex((c) => c.scenarioId === item.scenarioId);
              const isCurrent = branch.id === selectedScenarioId;
              const isCompleted = Boolean(completedWorkflowScenarioIds[branch.id]);
              return (
                <div
                  key={branch.id}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs whitespace-nowrap shrink-0 transition-colors ${
                    isCurrent
                      ? 'border-[var(--cp-accent-bg)] bg-[var(--cp-accent-soft-bg)] font-semibold text-[var(--cp-text-primary)]'
                      : 'border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] text-[var(--cp-text-secondary)]'
                  }`}
                >
                  <input
                    type='checkbox'
                    checked={item.checked}
                    onChange={() => handleToggleScenarioWorkflowItem(activeScenarioWorkflow.id, branch.id)}
                    className='rounded border-[var(--cp-border-strong)] cursor-pointer'
                    title='Cocher pour sélectionner cette étape séquentielle du Workflow scénario'
                  />
                  {item.checked && (
                    <span className='font-mono text-[10.5px] font-bold text-[var(--cp-accent-bg)] tabular-nums'>
                      {orderIdx + 1}.
                    </span>
                  )}
                  <button
                    type='button'
                    onClick={() =>
                      handleJumpToScenarioStep({
                        scenarioId: branch.id,
                        subScenarioId: item.subScenarioId ?? null,
                        targetTab: 'besoins',
                        scenarioWorkflowId: activeScenarioWorkflow.id,
                      })
                    }
                    className='hover:underline cursor-pointer'
                  >
                    {branch.code} · {branch.optionLabel || branch.title}
                  </button>
                  {isCompleted && !isCurrent && <Check className='w-3 h-3 text-emerald-600 dark:text-emerald-400' />}
                </div>
              );
            })}
          </div>

          <div className='flex items-center gap-2 shrink-0'>
            {orderedCheckedWorkflowItems.findIndex((i) => i.scenarioId === selectedScenarioId) >= 0 &&
              orderedCheckedWorkflowItems.findIndex((i) => i.scenarioId === selectedScenarioId) < orderedCheckedWorkflowItems.length - 1 && (
                <button
                  type='button'
                  onClick={handleAdvanceWorkflowScenario}
                  className='inline-flex items-center gap-1 px-2.5 py-1 rounded-lg cp-accent-btn text-xs font-semibold cursor-pointer whitespace-nowrap'
                >
                  <span>Étape suivante</span>
                  <ArrowRight className='w-3 h-3' />
                </button>
              )}
            <button
              type='button'
              onClick={() => setActiveScenarioWorkflowId(null)}
              className='text-[11px] text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] underline cursor-pointer whitespace-nowrap'
            >
              Quitter
            </button>
          </div>
        </div>
      )}

      {/* 01. PROFIL (Hero Onboarding Screen — matches V1 & V2) */}
      <div className={activeTab === 'profil' ? 'flex-1 overflow-y-auto px-4 sm:px-6 py-8 sm:py-10' : 'hidden'}>
        <div className='mx-auto max-w-xl space-y-7'>
          <div className='space-y-3'>
            <div className='inline-flex items-center gap-2.5'>
              <LogoShootingStar size='md' />
              <span className='text-sm font-semibold text-[var(--cp-text-primary)]'>E-audit</span>
            </div>
            <h1 className='text-2xl sm:text-[32px] font-bold tracking-tight leading-tight text-[var(--cp-text-primary)]'>Un assistant qui automatise vos missions d’audit.</h1>
          </div>

          <div className='divide-y divide-[var(--cp-border-subtle)] border-y border-[var(--cp-border-subtle)]'>
            {[
              {
                num: '01.',
                title: 'Choisit les bonnes commandes',
                desc: 'Répondez à quelques questions, E-audit compose les commandes à envoyer dans le chat.',
              },
              {
                num: '02.',
                title: 'Enchaîne vos étapes de mission',
                desc: 'Cartographie, programme de travail, feuille de couverture, FRAP : dans le bon ordre.',
              },
              {
                num: '03.',
                title: 'Réutilise vos documents',
                desc: 'Manuel de procédures, fiches de poste, balance : injectés en contexte.',
              },
              {
                num: '04.',
                title: 'Vous gardez le contrôle',
                desc: 'Vous validez ou revenez en arrière à chaque étape. Mode Démo pour vous entraîner.',
              },
            ].map((item) => (
              <div key={item.num} className='py-4 flex items-start gap-4'>
                <span className='font-mono text-xs font-semibold text-[var(--cp-accent-bg)] pt-0.5 tabular-nums shrink-0'>{item.num}</span>
                <div className='space-y-0.5'>
                  <h2 className='text-sm font-semibold text-[var(--cp-text-primary)]'>{item.title}</h2>
                  <p className='text-xs text-[var(--cp-text-muted)] leading-relaxed'>{item.desc}</p>
                </div>
              </div>
            ))}
          </div>

          <div className='grid grid-cols-1 sm:grid-cols-2 gap-3'>
            <div>
              <label className='block text-xs font-medium text-[var(--cp-text-secondary)] mb-1.5'>Nom / Organisation (optionnel)</label>
              <input type='text' value={profileOrg} onChange={(e) => setProfileOrg(e.target.value)} placeholder='Ex. : DAI' className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-3.5 py-2.5 text-sm text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-muted)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
            </div>
            <div>
              <label className='block text-xs font-medium text-[var(--cp-text-secondary)] mb-1.5'>Email professionnel (optionnel)</label>
              <input type='email' value={profileEmail} onChange={(e) => setProfileEmail(e.target.value)} placeholder='Ex. : audit@entreprise.com' className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-3.5 py-2.5 text-sm text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-muted)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
            </div>
          </div>

          <div className='flex flex-wrap items-center gap-4 pt-1'>
            <button type='button' onClick={() => setActiveTab('besoins')} className='inline-flex items-center gap-2 rounded-full cp-accent-btn px-6 py-2.5 text-sm font-semibold cursor-pointer shadow-xs'>
              <span>Commencer</span>
              <ArrowRight className='w-4 h-4' />
            </button>

            {memoryKeyCount > 0 && (
              <button type='button' onClick={handleResetMemory} className='inline-flex items-center gap-1.5 text-xs font-medium text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] underline underline-offset-4 cursor-pointer'>
                <Trash2 className='w-3.5 h-3.5' />
                <span>Réinitialiser le profil mémorisé ({memoryKeyCount})</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 03. ÉTUDE DE CAS (Africa Financial Bank - Plateau — matches V4) */}
      <div className={activeTab === 'etude' ? 'flex-1 flex flex-col min-h-0 overflow-hidden' : 'hidden'}>
        <div className='flex-1 overflow-y-auto px-4 sm:px-6 py-6'>
          <div className='mx-auto max-w-2xl space-y-5'>
            <div className='flex items-start gap-3'>
              <LogoShootingStar size='sm' className='mt-0.5 shrink-0' />
              <div className='rounded-2xl rounded-tl-sm border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-4 py-3 text-sm text-[var(--cp-text-primary)] max-w-xl'>{caseStudy.introBubble}</div>
            </div>

            <div className='rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] overflow-hidden shadow-xs'>
              <div className='flex items-start justify-between gap-3 px-5 py-4 border-b border-[var(--cp-border-subtle)]'>
                <div className='space-y-0.5'>
                  <div className='flex items-center gap-2'>
                    <BookOpen className='w-4 h-4 text-[var(--cp-accent-bg)] shrink-0' />
                    <h2 className='text-sm font-semibold text-[var(--cp-text-primary)]'>{caseStudy.title}</h2>
                  </div>
                  <p className='text-xs text-[var(--cp-text-muted)]'>{caseStudy.subtitle}</p>
                </div>
                <span className='px-2.5 py-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] text-[11px] font-medium text-[var(--cp-text-secondary)] shrink-0'>{caseStudy.badge}</span>
              </div>

              <div className='p-5 space-y-5'>
                {caseStudy.scenes.map((scene, sIdx) => (
                  <div key={`${scene.timeLabel}-${sIdx}`} className='space-y-3'>
                    <div className='flex flex-wrap items-center gap-3 text-xs'>
                      <span className='inline-flex items-center gap-1 font-semibold text-[var(--cp-accent-bg)]'>
                        <Clock className='w-3.5 h-3.5' />
                        <span>{scene.timeLabel}</span>
                      </span>
                      <span className='inline-flex items-center gap-1 text-[var(--cp-text-muted)]'>
                        <MapPin className='w-3.5 h-3.5' />
                        <span>{scene.locationLabel}</span>
                      </span>
                    </div>

                    {scene.narrationBefore && <p className='text-xs italic text-[var(--cp-text-secondary)] leading-relaxed'>{scene.narrationBefore}</p>}

                    {scene.dialogue && (
                      <div className={`rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-4 py-3 border-l-4 ${scene.dialogue.accent === 'primary' ? 'border-l-[var(--cp-accent-bg)]' : 'border-l-[var(--cp-border-strong)]'}`}>
                        <span className='inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] mb-1.5'>{scene.dialogue.speaker}</span>
                        <p className='text-xs text-[var(--cp-text-primary)] leading-relaxed'>{scene.dialogue.text}</p>
                      </div>
                    )}

                    {scene.narrationAfter && <p className='text-xs italic text-[var(--cp-text-secondary)] leading-relaxed'>{scene.narrationAfter}</p>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className='shrink-0 border-t border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-4 sm:px-6 py-3'>
          <div className='mx-auto max-w-2xl flex items-center justify-between gap-3'>
            <button type='button' onClick={() => setActiveTab('besoins')} className='inline-flex items-center gap-1.5 text-xs font-medium text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] cursor-pointer'>
              <ArrowLeft className='w-3.5 h-3.5' />
              <span>Retour</span>
            </button>

            <button type='button' onClick={() => setActiveTab('documents')} className='inline-flex items-center gap-1.5 rounded-full cp-accent-btn px-5 py-2 text-xs font-semibold cursor-pointer'>
              <span>Continuer</span>
              <ArrowRight className='w-3.5 h-3.5' />
            </button>
          </div>
        </div>
      </div>

      {/* 02. BESOINS + 04. DOCUMENTS + 05. COMMANDES (Conversational Timeline — matches V3, V5, V6, V8) */}
      <div className={activeTab === 'besoins' || activeTab === 'documents' || activeTab === 'commandes' ? 'flex-1 flex flex-col min-h-0 overflow-hidden' : 'hidden'}>
        <div ref={chatScrollRef} className='flex-1 overflow-y-auto px-4 sm:px-6 py-6'>
          <div className='mx-auto max-w-2xl space-y-4'>
            {activeTab === 'besoins' && (
              <AutomationScenarioBuilderPanel
                routingConfig={routingConfig}
                onUpdateRoutingConfig={handleUpdateRoutingConfig}
                selectedScenarioId={selectedScenarioId}
                onSelectScenario={setSelectedScenarioId}
                selectedSubScenarioId={selectedSubScenarioId}
                onSelectSubScenario={setSelectedSubScenarioId}
                activeScenarioWorkflowId={activeScenarioWorkflowId}
                onSelectScenarioWorkflow={setActiveScenarioWorkflowId}
                completedWorkflowScenarioIds={completedWorkflowScenarioIds}
                onAdvanceWorkflowScenario={handleAdvanceWorkflowScenario}
                jumpDirective={scenarioJumpDirective}
                businessProfileId={businessProfileId}
                onChangeBusinessProfile={setBusinessProfileId}
                periodicityMode={periodicityMode}
                onChangePeriodicityMode={setPeriodicityMode}
                periodicityDetail={periodicityDetail}
                onChangePeriodicityDetail={setPeriodicityDetail}
                feedbackWorkflow={feedbackWorkflow}
                onClearFeedbackWorkflow={() => setFeedbackWorkflow(null)}
                onWorkflowTransferredToMenu={handleWorkflowTransferredToMenu}
                onGoToMenu={() => setActiveTab('menu')}
                onTestInSequential={(wfId) => {
                  setRequestedSequentialWfId(wfId);
                  setActiveTab('sequentiel');
                }}
                onScenarioConfirmedChange={setScenarioPivotConfirmed}
                onResolvedBaseModeChange={setResolvedScenarioBaseMode}
                onTalkToWorkflowAgent={(ctx) => handleTalkToWorkflowAgent(ctx)}
                resetNonce={automationResetNonce}
                onThreadAdvance={() => {
                  window.setTimeout(() => {
                    if (chatScrollRef.current) {
                      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
                    }
                  }, 60);
                }}
              />
            )}

            {(activeTab !== 'besoins' || (scenarioPivotConfirmed && resolvedScenarioBaseMode === 'scenario_1')) &&
              visibleConversationQuestions.map((q) => {
                const ans = answers[q.id];
                const displayValue = formatAnswerDisplay(ans);
                const interactive = isQuestionInteractive(q);

                return (
                  <div key={q.id} className='space-y-2.5'>
                  {/* Assistant Question Bubble */}
                  <div className='flex items-start gap-3'>
                    <LogoShootingStar size='sm' className='mt-0.5 shrink-0' />
                    <div className='rounded-2xl rounded-tl-sm border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-4 py-2.5 text-[13.5px] text-[var(--cp-text-primary)] max-w-xl'>
                      <span>{q.question}</span>
                      {q.aide && interactive && <span className='ml-1.5 text-xs text-[var(--cp-text-muted)]'>{q.aide}</span>}
                    </div>
                  </div>

                  {/* Interactive Choices when active or being edited */}
                  {interactive ? (
                    <div className='pl-10 space-y-2.5'>
                      <div className='flex flex-wrap gap-2'>
                        {q.options.map((opt) => {
                          const selected = Boolean(ans?.selectedIds.includes(opt.id));
                          if (q.multiSelect) {
                            return (
                              <button key={opt.id} type='button' onClick={() => handleToggleMultiOption(q, opt.id, opt.label, opt.exclusif)} className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${selected ? 'border-[var(--cp-accent-bg)] bg-[var(--cp-accent-soft-bg)] text-[var(--cp-text-primary)] font-semibold' : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)]'}`}>
                                <span className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${selected ? 'cp-accent-btn border-transparent' : 'border-[var(--cp-border-strong)] bg-[var(--cp-canvas-bg)]'}`}>{selected && <Check className='w-3 h-3' />}</span>
                                <span>{opt.label}</span>
                              </button>
                            );
                          }

                          return (
                            <button key={opt.id} type='button' onClick={() => handleSelectSingleOption(q, opt.id, opt.label)} className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${selected ? 'border-[var(--cp-accent-bg)] cp-accent-btn font-semibold' : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)]'}`}>
                              <span>{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      {q.allowOther && (
                        <div className='flex items-center gap-2 max-w-md'>
                          <input
                            type='text'
                            value={customInputText}
                            onChange={(e) => setCustomInputText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleSubmitCustomText(q);
                              }
                            }}
                            placeholder={q.otherPlaceholder || 'Autre réponse...'}
                            className='flex-1 rounded-full border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-3.5 py-1.5 text-xs text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-muted)] focus:outline-none focus:border-[var(--cp-accent-bg)]'
                          />
                          <button type='button' disabled={!customInputText.trim()} onClick={() => handleSubmitCustomText(q)} className='inline-flex items-center gap-1 rounded-full cp-accent-btn px-3 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer'>
                            <Send className='w-3 h-3' />
                            <span>Valider</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Completed Answer Bubble on the right */
                    (displayValue || ans?.skipped) && (
                      <div className='flex flex-col items-end gap-1'>
                        <div
                          className='rounded-2xl rounded-tr-sm border px-4 py-2 text-[13px] font-medium max-w-md'
                          style={{
                            backgroundColor: 'var(--cp-user-bubble-bg)',
                            color: 'var(--cp-user-bubble-text)',
                            borderColor: 'var(--cp-user-bubble-border)',
                          }}
                        >
                          {displayValue || 'Étape ignorée'}
                        </div>
                        <div className='flex items-center gap-1.5 text-[11px] text-[var(--cp-text-muted)]'>
                          {ans?.fromMemory && <span>Pré-rempli depuis la mémoire ·</span>}
                          <button type='button' onClick={() => handleStartEditQuestion(q)} className='inline-flex items-center gap-1 hover:text-[var(--cp-text-primary)] underline underline-offset-2 cursor-pointer'>
                            <Pencil className='w-2.5 h-2.5' />
                            <span>Modifier</span>
                          </button>
                        </div>
                      </div>
                    )
                  )}
                </div>
              );
            })}

            {/* Step 05 Commandes Summary & Generated Command Cards (visible once Demo question answered — matches V8) */}
            {activeTab === 'commandes' && demoCompleted && (
              <div className='space-y-4 pt-2'>
                <div className='flex items-start gap-3'>
                  <LogoShootingStar size='sm' className='mt-0.5 shrink-0' />
                  <div className='space-y-2.5 max-w-xl'>
                    <div className='rounded-2xl rounded-tl-sm border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-4 py-3 text-[13.5px] text-[var(--cp-text-primary)] leading-relaxed'>{buildSummaryIntro(answers)}</div>
                    <div className='flex flex-wrap gap-1.5'>
                      {selectedCommandStepTitles.map((title) => (
                        <span key={title} className='inline-flex items-center rounded-lg cp-accent-btn px-3 py-1 text-xs font-semibold'>
                          {title}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className='flex items-start gap-3'>
                  <LogoShootingStar size='sm' className='mt-0.5 shrink-0' />
                  <div className='rounded-2xl rounded-tl-sm border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-4 py-3 text-[13.5px] text-[var(--cp-text-primary)] max-w-xl'>{ONBOARDING_SCENARIO.libelles.resume_suite}</div>
                </div>

                <div className='pl-10 space-y-3'>
                  {activeCommands.map((cmd, idx) => (
                    <div key={`${cmd.stepId}-${idx}`} className='rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] overflow-hidden shadow-2xs'>
                      <div className='flex items-center justify-between gap-2 border-b border-[var(--cp-border-subtle)] px-4 py-2.5'>
                        <span className='text-xs font-semibold text-[var(--cp-text-primary)]'>
                          Étape {idx + 1} · {cmd.title}
                        </span>
                        <button type='button' onClick={() => void handleCopyCommand(cmd.commandText, idx)} className='inline-flex items-center gap-1.5 rounded-lg cp-accent-btn px-3 py-1.5 text-xs font-semibold cursor-pointer'>
                          {copiedCmdIdx === idx ? <Check className='w-3.5 h-3.5' /> : <Copy className='w-3.5 h-3.5' />}
                          <span>{copiedCmdIdx === idx ? 'Copié' : 'Copier'}</span>
                        </button>
                      </div>
                      <pre className='px-4 py-3 font-mono text-xs leading-relaxed text-[var(--cp-text-primary)] whitespace-pre-wrap overflow-x-auto bg-[var(--cp-canvas-bg)]/50'>{cmd.commandText}</pre>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {/* Step 06 Document étape manuel : Dossiers, Collections documentaires & [DATA] */}
            {activeTab === 'documents' && (
              <div className='pt-3 space-y-3 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-4 shadow-2xs'>
                <div className='flex flex-wrap items-center justify-between gap-2 border-b border-[var(--cp-border-subtle)] pb-2.5'>
                  <div>
                    <h3 className='text-xs sm:text-sm font-semibold text-[var(--cp-text-primary)]'>Document étape manuel · Dossiers, Collections &amp; Opérations [DATA]</h3>
                    <p className='text-[11px] text-[var(--cp-text-muted)]'>Préparez vos pièces manuelles (Document, Dossier, Collection documentaire) et configurez les nœuds [DATA] avant de modéliser vos commandes.</p>
                  </div>
                  <button
                    type='button'
                    onClick={() => {
                      const docsCount = extractCommandLinesAndResources(manualDocTree).attachedDocuments.length;
                      const created = createEmptyClientCommand(integratedCommands.length, 'Document étape manuel', `Collecte manuelle (${docsCount} pièce${docsCount > 1 ? 's' : ''})`, 'Collecte documentaire');
                      created.tree = {
                        ...created.tree,
                        children: created.tree.children.map((phaseNode) => ({
                          ...phaseNode,
                          children: phaseNode.children.map((etapeNode) =>
                            etapeNode.kind === 'etape'
                              ? {
                                  ...etapeNode,
                                  children: [...etapeNode.children.filter((c) => c.kind !== 'documents_group'), ...manualDocTree.children],
                                }
                              : etapeNode
                          ),
                        })),
                      };
                      setIntegratedCommands((prev) => [created, ...prev]);
                      setOpenAccordionIds((prev) => ({ ...prev, [created.id]: true }));
                      setActiveTab('integration');
                    }}
                    className='inline-flex items-center gap-1.5 rounded-xl cp-accent-btn px-3 py-1.5 text-[11px] font-semibold cursor-pointer whitespace-nowrap'
                  >
                    <Plus className='h-3.5 w-3.5' />
                    <span>Créer commande depuis ce lot</span>
                  </button>
                </div>

                <CommandIntegrationTreeView
                  command={{
                    id: 'manual_doc_step',
                    sectionName: 'Modélisation client',
                    subSectionName: 'Workflow client',
                    categoryName: 'Documents entrants',
                    etapeName: 'Document étape manuel',
                    phaseName: 'Préparation',
                    referenceCode: builderId.reference,
                    processus: 'Collecte manuelle',
                    tree: manualDocTree,
                    updatedAt: Date.now(),
                    applied: false,
                  }}
                  selectedNodeId={manualDocTargetId}
                  onSelectNode={setManualDocTargetId}
                  onChangeTree={setManualDocTree}
                />

                <WorkflowDataPalette tree={manualDocTree} selectedTargetId={manualDocTargetId} onSelectTargetId={setManualDocTargetId} onChangeTree={setManualDocTree} defaultOpen title='Catégories [DATA] pour Document étape manuel' />
              </div>
            )}
          </div>
        </div>

        {/* Sticky Bottom Footer Bar inside 02 / 04 / 05 (matches V3, V5, V6, V8) */}
        <div className='shrink-0 border-t border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-4 sm:px-6 py-3'>
          <div className='mx-auto max-w-2xl flex items-center justify-between gap-3'>
            <button
              type='button'
              onClick={() => {
                setEditingQuestionId(null);
                if (activeTab === 'besoins') setActiveTab('profil');
                else if (activeTab === 'documents') setActiveTab('etude');
                else setActiveTab('documents');
              }}
              className='inline-flex items-center gap-1.5 text-xs font-medium text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] cursor-pointer'
            >
              <ArrowLeft className='w-3.5 h-3.5' />
              <span>Retour</span>
            </button>

            <div className='flex items-center gap-3'>
              {activeTab === 'besoins' && scenarioPivotConfirmed && resolvedScenarioBaseMode !== 'scenario_1' && (
                <button type='button' onClick={() => setActiveTab('menu')} className='inline-flex items-center gap-1.5 rounded-full cp-accent-btn px-5 py-2 text-xs font-semibold cursor-pointer'>
                  <Layers className='w-3.5 h-3.5' />
                  <span>Ouvrir 12. Workflow Menu (Validation)</span>
                  <ArrowRight className='w-3.5 h-3.5' />
                </button>
              )}

              {activeTab === 'besoins' && scenarioPivotConfirmed && resolvedScenarioBaseMode === 'scenario_1' && activeBesoinsQuestion && (
                <>
                  <button type='button' onClick={() => handleSkipActiveQuestion(activeBesoinsQuestion)} className='text-xs font-medium text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] cursor-pointer'>
                    Pas maintenant
                  </button>
                  {(activeBesoinsQuestion.multiSelect || editingQuestionId === activeBesoinsQuestion.id) && (
                    <button type='button' disabled={!hasAnswerValue(answers[activeBesoinsQuestion.id])} onClick={() => handleConfirmMultiQuestion(activeBesoinsQuestion)} className='inline-flex items-center gap-1.5 rounded-full cp-accent-btn px-5 py-2 text-xs font-semibold disabled:opacity-40 cursor-pointer'>
                      <span>Continuer</span>
                      <ArrowRight className='w-3.5 h-3.5' />
                    </button>
                  )}
                </>
              )}

              {activeTab === 'besoins' && scenarioPivotConfirmed && resolvedScenarioBaseMode === 'scenario_1' && besoinsCompleted && !activeBesoinsQuestion && (
                <button type='button' onClick={() => setActiveTab('etude')} className='inline-flex items-center gap-1.5 rounded-full cp-accent-btn px-5 py-2 text-xs font-semibold cursor-pointer'>
                  <span>Continuer</span>
                  <ArrowRight className='w-3.5 h-3.5' />
                </button>
              )}

              {activeTab === 'documents' && (
                <>
                  <button type='button' onClick={() => handleSkipActiveQuestion(documentsQuestion)} className='text-xs font-medium text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] cursor-pointer'>
                    Pas maintenant
                  </button>
                  <button type='button' disabled={!documentsCompleted && !hasAnswerValue(answers.documents)} onClick={() => handleConfirmMultiQuestion(documentsQuestion)} className='inline-flex items-center gap-1.5 rounded-full cp-accent-btn px-5 py-2 text-xs font-semibold disabled:opacity-40 cursor-pointer'>
                    <span>Continuer</span>
                    <ArrowRight className='w-3.5 h-3.5' />
                  </button>
                </>
              )}

              {activeTab === 'commandes' && (!demoCompleted || editingQuestionId === 'demo') && (
                <button type='button' onClick={() => handleSkipActiveQuestion(demoQuestion)} className='text-xs font-medium text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] cursor-pointer'>
                  Pas maintenant
                </button>
              )}

              {activeTab === 'commandes' && demoCompleted && editingQuestionId !== 'demo' && (
                <>
                  <button type='button' onClick={handleResetAll} className='inline-flex items-center gap-1.5 rounded-full border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-4 py-2 text-xs font-medium text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
                    <RotateCcw className='w-3.5 h-3.5' />
                    <span>Recommencer</span>
                  </button>
                  <button type='button' onClick={() => setActiveTab('execution')} className='inline-flex items-center gap-1.5 rounded-full cp-accent-btn px-5 py-2 text-xs font-semibold cursor-pointer'>
                    <Play className='w-3.5 h-3.5' />
                    <span>Exécuter les commandes dans le chat</span>
                    <ArrowRight className='w-3.5 h-3.5' />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 06. EXÉCUTION — Atelier pratique 3-part split (NEVER unmounted so chat & menu.js DOM edits persist) */}
      <div className={activeTab === 'execution' ? 'flex-1 flex flex-col min-h-0 overflow-hidden' : 'hidden'}>
        <div className='flex-1 flex min-h-0 p-3 sm:p-4 overflow-hidden'>
          <CommandExecutionView commands={activeCommands} isDark={Boolean(isDark)} softwareAccess={user.softwareAccess} isAdmin={user.role === 'admin'} userId={user.id} userSession={userSession} onBackToCommands={() => setActiveTab('commandes')} onCollectedCommands={handleCollectedCase53Commands} />
        </div>
        <div className='shrink-0 border-t border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3'>
          <span className='text-xs text-[var(--cp-text-muted)]'>Étape suivante : personnalisez et intégrez ces commandes dans le bouton Démarrer.</span>
          <button type='button' onClick={() => setActiveTab('integration')} className='inline-flex items-center gap-1.5 rounded-full cp-accent-btn px-4 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap'>
            <FolderTree className='w-3.5 h-3.5' />
            <span>Intégration des commandes</span>
            <ArrowRight className='w-3.5 h-3.5' />
          </button>
        </div>
      </div>

      {/* 07. INTÉGRATION DES COMMANDES — Accordéon + TreeView + Clic droit + Modes auto + Bouton Appliquer */}
      <div className={activeTab === 'integration' ? 'flex-1 flex flex-col min-h-0 overflow-hidden' : 'hidden'}>
        <div className='flex-1 overflow-y-auto px-4 sm:px-6 py-6'>
          <div className='mx-auto max-w-4xl space-y-5'>
            <input ref={importFileInputRef} type='file' accept='.json,application/json' onChange={(e) => void handleImportCommandsFile(e)} className='hidden' />

            <div className='rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-4 sm:p-5 space-y-4 shadow-xs'>
              <div className='flex flex-wrap items-start justify-between gap-3'>
                <div className='space-y-1 min-w-0 flex-1'>
                  <div className='flex items-center gap-2'>
                    <Layers className='w-4 h-4 text-[var(--cp-accent-bg)] shrink-0' />
                    <h2 className='text-sm sm:text-base font-semibold text-[var(--cp-text-primary)]'>Modélisation client → Workflow client</h2>
                    <span className='rounded-md bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] px-2 py-0.5 text-[11px] font-semibold'>Route 52</span>
                  </div>
                  <p className='text-xs text-[var(--cp-text-muted)] leading-relaxed'>
                    Affectez chaque commande à une Catégorie X, une Activité et une Étape de mission Y, éditez l’arborescence (« Integration mode normal »), importez ou exportez vos commandes au format JSON collaboratif, puis cliquez sur <strong>Appliquer</strong>.
                  </p>
                </div>

                <div className='flex flex-wrap items-center gap-2 shrink-0'>
                  <button type='button' onClick={() => importFileInputRef.current?.click()} className='inline-flex items-center gap-1.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs font-medium text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
                    <Upload className='w-3.5 h-3.5' />
                    <span>Importer commande</span>
                  </button>
                  <button type='button' onClick={handleExportCommandsJson} disabled={integratedCommands.length === 0} className='inline-flex items-center gap-1.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs font-medium text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] disabled:opacity-45 cursor-pointer'>
                    <Download className='w-3.5 h-3.5' />
                    <span>Exporter commandes</span>
                  </button>
                  <button type='button' onClick={handleAddCustomIntegratedCommand} className='inline-flex items-center gap-1.5 rounded-xl cp-accent-btn px-3.5 py-1.5 text-xs font-semibold cursor-pointer'>
                    <Plus className='w-3.5 h-3.5' />
                    <span>Nouvelle commande</span>
                  </button>
                </div>
              </div>

              {/* Collaborative Identification Bar (Nom + Référence 4 lettres / 4 chiffres / Date & Heure) */}
              <div className='grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-3 border-t border-[var(--cp-border-subtle)]'>
                <div className='sm:col-span-5'>
                  <label className='block text-[10.5px] font-medium text-[var(--cp-text-secondary)] mb-1'>Nom du Workflow command builder</label>
                  <input type='text' value={builderId.nom} onChange={(e) => setBuilderId((prev) => ({ ...prev, nom: e.target.value }))} placeholder='Ex. : Workflow Audit Achats Équipe' className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                </div>
                <div className='sm:col-span-4'>
                  <label className='block text-[10.5px] font-medium text-[var(--cp-text-secondary)] mb-1'>Référence unique (4 lettres · 4 chiffres · date/heure)</label>
                  <div className='flex items-center gap-1.5'>
                    <input type='text' readOnly value={builderId.reference} className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 font-mono text-[11px] font-semibold text-[var(--cp-accent-bg)] focus:outline-none' />
                    <button type='button' onClick={handleRegenerateBuilderRef} title='Générer une nouvelle référence collaborative' className='shrink-0 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] p-1.5 text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] hover:text-[var(--cp-text-primary)] cursor-pointer'>
                      <RefreshCw className='w-3.5 h-3.5' />
                    </button>
                  </div>
                </div>
                <div className='sm:col-span-3'>
                  <label className='block text-[10.5px] font-medium text-[var(--cp-text-secondary)] mb-1'>Date &amp; Heure du jour</label>
                  <div className='flex items-center gap-1.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 font-mono text-[11px] text-[var(--cp-text-secondary)]'>
                    <Clock className='w-3 h-3 shrink-0 text-[var(--cp-text-muted)]' />
                    <span className='truncate'>{builderId.dateHeure}</span>
                  </div>
                </div>
              </div>
            </div>

            {importError && <div className='rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs font-medium text-red-600 dark:text-red-300'>{importError}</div>}

            {integrationFeedback && (
              <div className='rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-3'>
                <span>{integrationFeedback}</span>
                <button type='button' onClick={() => setActiveTab('execution')} className='underline font-semibold cursor-pointer whitespace-nowrap'>
                  Tester dans Démarrer →
                </button>
              </div>
            )}

            <datalist id='workflow-client-categories'>
              {existingCategories.map((cat) => (
                <option key={cat} value={cat} />
              ))}
            </datalist>
            <datalist id='workflow-client-activites'>
              {existingActivites.map((act) => (
                <option key={act} value={act} />
              ))}
            </datalist>

            <div className='space-y-3'>
              {integratedCommands.length === 0 ? (
                <div className='rounded-2xl border border-dashed border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-8 text-center space-y-3'>
                  <p className='text-xs text-[var(--cp-text-muted)]'>Aucune commande à intégrer pour l’instant. Ajoutez une commande, importez un fichier JSON ou complétez les étapes précédentes.</p>
                  <div className='flex flex-wrap items-center justify-center gap-2'>
                    <button type='button' onClick={() => importFileInputRef.current?.click()} className='inline-flex items-center gap-1.5 rounded-full border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-4 py-2 text-xs font-medium text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
                      <Upload className='w-3.5 h-3.5' />
                      <span>Importer commande</span>
                    </button>
                    <button type='button' onClick={handleAddCustomIntegratedCommand} className='inline-flex items-center gap-1.5 rounded-full cp-accent-btn px-4 py-2 text-xs font-semibold cursor-pointer'>
                      <Plus className='w-3.5 h-3.5' />
                      <span>Créer une commande client</span>
                    </button>
                  </div>
                </div>
              ) : (
                integratedCommands.map((cmd, idx) => {
                  const isOpen = openAccordionIds[cmd.id] ?? idx === 0;
                  const modes = generateAllModesFromCommand(cmd);
                  const resources = extractCommandLinesAndResources(cmd.tree);
                  const activePreviewKey = previewModeByCmd[cmd.id] || 'normal';
                  const previewRaw = modes[activePreviewKey];
                  const previewWithEmptyVars = appendThreeEmptyVariableLines(previewRaw);

                  return (
                    <div key={cmd.id} className='rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] overflow-hidden shadow-2xs'>
                      {/* Accordion Header */}
                      <div className='flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-[var(--cp-canvas-bg)]/50 border-b border-[var(--cp-border-subtle)]'>
                        <button type='button' onClick={() => setOpenAccordionIds((prev) => ({ ...prev, [cmd.id]: !isOpen }))} className='flex flex-1 items-center gap-2.5 text-left min-w-0 cursor-pointer'>
                          {isOpen ? <ChevronDown className='w-4 h-4 text-[var(--cp-accent-bg)] shrink-0' /> : <ChevronRight className='w-4 h-4 text-[var(--cp-text-muted)] shrink-0' />}
                          <span className='font-mono text-[11px] font-semibold text-[var(--cp-accent-bg)] shrink-0'>{cmd.referenceCode}</span>
                          <span className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>
                            {cmd.categoryName}
                            {cmd.activite?.trim() ? ` → ${cmd.activite.trim()}` : ''} → {cmd.etapeName}
                          </span>
                        </button>

                        <div className='flex items-center gap-2 shrink-0'>
                          {resources.attachedDocuments.length > 0 && (
                            <span className='inline-flex items-center gap-1 rounded-md bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 text-[10.5px] font-medium text-emerald-700 dark:text-emerald-300'>
                              <Paperclip className='w-2.5 h-2.5' />
                              <span>{resources.attachedDocuments.length} doc(s)</span>
                            </span>
                          )}
                          {resources.referenceExamples.length > 0 && (
                            <span className='inline-flex items-center gap-1 rounded-md bg-amber-500/10 border border-amber-500/25 px-2 py-0.5 text-[10.5px] font-medium text-amber-700 dark:text-amber-300'>
                              <Sparkles className='w-2.5 h-2.5' />
                              <span>{resources.referenceExamples.length} ex. LLM</span>
                            </span>
                          )}
                          {cmd.applied && <span className='rounded-md bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] px-2 py-0.5 text-[10.5px] font-semibold'>Appliquée</span>}
                          <button type='button' onClick={() => handleExportSingleCommandJson(cmd)} className='rounded-lg p-1.5 text-[var(--cp-text-muted)] hover:bg-[var(--cp-sidebar-hover)] hover:text-[var(--cp-text-primary)] cursor-pointer' title='Exporter cette commande en JSON'>
                            <Download className='w-3.5 h-3.5' />
                          </button>
                          <button type='button' onClick={() => handleDeleteIntegratedCommand(cmd.id)} className='rounded-lg p-1.5 text-[var(--cp-text-muted)] hover:bg-red-500/10 hover:text-red-500 cursor-pointer' title='Supprimer cette commande'>
                            <Trash2 className='w-3.5 h-3.5' />
                          </button>
                        </div>
                      </div>

                      {/* Accordion Body */}
                      {isOpen && (
                        <div className='p-4 sm:p-5 space-y-5'>
                          {/* Affectation Catégorie X → Activité → Étape Y → Phase X */}
                          <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3'>
                            <div>
                              <label className='block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1'>Catégorie X (sous « Workflow client »)</label>
                              <input type='text' list='workflow-client-categories' value={cmd.categoryName} onChange={(e) => handleUpdateIntegratedCommand(cmd.id, (c) => ({ ...c, categoryName: e.target.value }))} placeholder='Ex. : Audit Trésorerie' className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-2 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                            </div>
                            <div>
                              <label className='block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1'>Activité</label>
                              <input type='text' list='workflow-client-activites' value={cmd.activite || ''} onChange={(e) => handleUpdateIntegratedCommand(cmd.id, (c) => ({ ...c, activite: e.target.value }))} placeholder='Ex. : Contrôle fournisseurs' className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-2 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                            </div>
                            <div>
                              <label className='block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1'>Nom de l’étape de mission (Étape Y)</label>
                              <input
                                type='text'
                                value={cmd.etapeName}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  handleUpdateIntegratedCommand(cmd.id, (c) => ({
                                    ...c,
                                    etapeName: val,
                                    nom: val,
                                    tree: syncTreeHierarchyLabels(c.tree, c.phaseName, val),
                                  }));
                                }}
                                placeholder='Ex. : Matrice de surveillance'
                                className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-2 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]'
                              />
                            </div>
                            <div>
                              <label className='block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1'>Phase X (dans l’arbre TreeView)</label>
                              <input
                                type='text'
                                value={cmd.phaseName}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  handleUpdateIntegratedCommand(cmd.id, (c) => ({
                                    ...c,
                                    phaseName: val,
                                    tree: syncTreeHierarchyLabels(c.tree, val, c.etapeName),
                                  }));
                                }}
                                placeholder='Ex. : Phase X'
                                className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-2 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]'
                              />
                            </div>
                          </div>

                          {/* TreeView avec clic droit, Documents joints (1..3), Dossiers, Collections & [DATA] */}
                          <CommandIntegrationTreeView command={cmd} selectedNodeId={selectedTreeTargetByCmd[cmd.id] || null} onSelectNode={(nodeId) => setSelectedTreeTargetByCmd((prev) => ({ ...prev, [cmd.id]: nodeId }))} onChangeTree={(nextTree) => handleUpdateCommandTree(cmd.id, nextTree)} />

                          {/* Palette [DATA] Context Engineering (catégories repliables, icônes Variables/Restrictions, cases à cocher) */}
                          <WorkflowDataPalette tree={cmd.tree} selectedTargetId={selectedTreeTargetByCmd[cmd.id] || null} onSelectTargetId={(nodeId) => setSelectedTreeTargetByCmd((prev) => ({ ...prev, [cmd.id]: nodeId }))} onChangeTree={(nextTree) => handleUpdateCommandTree(cmd.id, nextTree)} title='Opérations [DATA] & Collections documentaires' />

                          {/* Auto-generated Modes Preview (Normal, Avancé, Démo, Guide des commandes + 3 lignes vides) */}
                          <div className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/60 overflow-hidden'>
                            <div className='flex flex-wrap items-center justify-between gap-2 border-b border-[var(--cp-border-subtle)] px-3 py-2 bg-[var(--cp-surface-bg)]'>
                              <span className='text-[11px] font-semibold text-[var(--cp-text-secondary)]'>Modes créés automatiquement dans Démarrer (avec 3 variables vides en zone de saisie)</span>
                              <div className='flex flex-wrap items-center gap-1'>
                                {(
                                  [
                                    { key: 'normal', label: 'Normal' },
                                    { key: 'demo', label: 'Demo' },
                                    { key: 'avance', label: 'Avancé' },
                                    { key: 'guideCommandes', label: 'Guide des commandes' },
                                  ] as const
                                ).map((tab) => (
                                  <button key={tab.key} type='button' onClick={() => setPreviewModeByCmd((prev) => ({ ...prev, [cmd.id]: tab.key }))} className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${activePreviewKey === tab.key ? 'cp-accent-btn font-semibold' : 'text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)]'}`}>
                                    {tab.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <pre className='px-3.5 py-2.5 font-mono text-[11px] leading-relaxed text-[var(--cp-text-primary)] whitespace-pre-wrap overflow-x-auto'>{previewWithEmptyVars}</pre>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Sticky Footer inside Intégration des commandes */}
        <div className='shrink-0 border-t border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-4 sm:px-6 py-3'>
          <div className='mx-auto max-w-4xl flex flex-wrap items-center justify-between gap-3'>
            <button type='button' onClick={() => setActiveTab('execution')} className='inline-flex items-center gap-1.5 text-xs font-medium text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] cursor-pointer'>
              <ArrowLeft className='w-3.5 h-3.5' />
              <span>Retour à l’exécution</span>
            </button>

            <div className='flex items-center gap-2.5'>
              <button type='button' disabled={applyingIntegration || integratedCommands.length === 0} onClick={() => void handleApplyIntegration()} className='inline-flex items-center gap-2 rounded-full cp-accent-btn px-5 py-2 text-xs font-semibold disabled:opacity-45 cursor-pointer shadow-xs'>
                <Check className='w-3.5 h-3.5' />
                <span>{applyingIntegration ? 'Application en cours…' : 'Appliquer au Menu Démarrer & Workflows'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 10. WORKFLOW BUILDER - UPDATE DES COMMANDES (Déjà modélisé — CommandUpdateView intégré) */}
      {activeTab === 'update' && (
        <div className='flex-1 flex flex-col min-h-0 overflow-hidden'>
          <CommandUpdateView user={user} embedded isFullscreen={effectiveIsFullscreen} onToggleFullscreen={handleFullscreenClick} onBackToChat={onBackToChat} onOpenBuilder={() => setActiveTab('integration')} />
        </div>
      )}

      {/* 11. WORKFLOW BUILDER - SÉQUENTIEL (Pipeline Make/n8n 3 Slide Menus + Node 62/Case 52 — persistent container) */}
      <div className={activeTab === 'sequentiel' ? 'flex-1 flex flex-col min-h-0 overflow-hidden' : 'hidden'}>
        <SequentialWorkflowBuilderView
          user={user}
          isDark={Boolean(isDark)}
          userSession={userSession}
          integratedCommands={integratedCommands}
          requestedWorkflowId={requestedSequentialWfId}
          onGoToIntegration={() => setActiveTab('integration')}
        />
      </div>

      {/* 12. WORKFLOW BUILDER - MENU (Validation Workflows & Nodes, Test Séquentiel, Retour Agent) */}
      {activeTab === 'menu' && (
        <WorkflowMenuValidationView
          user={user}
          sequentialWorkflows={sequentialWorkflows}
          onUpdateWorkflows={setSequentialWorkflows}
          onTestInSequential={(wfId) => {
            setRequestedSequentialWfId(wfId);
            setActiveTab('sequentiel');
          }}
          onReturnToAgent={(wf) => {
            if (wf.workflowCategory === 'dynamique' && (wf.createdByAgentMode === 'intelligent' || wf.createdByAgentMode === 'partner')) {
              setActiveTab(wf.createdByAgentMode);
              return;
            }
            setFeedbackWorkflow(wf);
            setSelectedScenarioId(wf.originScenario === 'scenario_3' ? 'scenario_3' : 'scenario_2');
            setActiveTab('besoins');
          }}
          onGoToOnboarding={() => {
            setFeedbackWorkflow(null);
            setActiveTab('besoins');
          }}
        />
      )}

      {/* 13. WORKFLOW BUILDER - PARTAGÉS (Gestion des liens collaboratifs en direct) */}
      {activeTab === 'partages' && (
        <div className='flex-1 flex flex-col min-h-0 overflow-hidden'>
          <div className='flex-1 overflow-y-auto px-4 sm:px-6 py-6'>
            <div className='mx-auto max-w-4xl space-y-5'>
              <div className='rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-5 flex flex-wrap items-center justify-between gap-3'>
                <div className='space-y-1'>
                  <div className='flex items-center gap-2'>
                    <Share2 className='w-4 h-4 text-[var(--cp-accent-bg)]' />
                    <h2 className='text-sm sm:text-base font-semibold text-[var(--cp-text-primary)]'>Missions partagées en direct</h2>
                  </div>
                  <p className='text-xs text-[var(--cp-text-muted)]'>Retrouvez ici vos sessions de chat collaboratives partagées avec vos collègues, managers ou clients, copiez leurs liens ou révoquez l’accès à tout moment.</p>
                </div>

                <div className='flex items-center gap-2'>
                  <button type='button' onClick={() => void refreshMyShares()} disabled={sharesLoading} className='inline-flex items-center gap-1.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs font-medium text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] disabled:opacity-50 cursor-pointer'>
                    <RefreshCw className={`w-3.5 h-3.5 ${sharesLoading ? 'animate-spin' : ''}`} />
                    <span>Actualiser</span>
                  </button>
                  <button type='button' onClick={onBackToChat} className='inline-flex items-center gap-1.5 rounded-xl cp-accent-btn px-3.5 py-1.5 text-xs font-semibold cursor-pointer'>
                    <ArrowLeft className='w-3.5 h-3.5' />
                    <span>Partager depuis le Chat</span>
                  </button>
                </div>
              </div>

              {sharesError && <div className='rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-600 dark:text-red-300'>{sharesError}</div>}

              {myShares.filter((s) => s.isActive).length === 0 ? (
                <div className='rounded-2xl border border-dashed border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-8 text-center space-y-3'>
                  <p className='text-xs text-[var(--cp-text-muted)]'>Aucun partage collaboratif actif pour le moment. Ouvrez une mission dans le chat et cliquez sur « Partager » dans la barre supérieure.</p>
                  <button type='button' onClick={onBackToChat} className='inline-flex items-center gap-1.5 rounded-full cp-accent-btn px-4 py-2 text-xs font-semibold cursor-pointer'>
                    <ArrowLeft className='w-3.5 h-3.5' />
                    <span>Aller au Chat</span>
                  </button>
                </div>
              ) : (
                <div className='space-y-3'>
                  {myShares
                    .filter((s) => s.isActive)
                    .map((s) => {
                      const shareUrl = `${window.location.origin}/?share=${encodeURIComponent(s.shareToken)}`;
                      return (
                        <div key={s.id} className='rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-4 flex flex-wrap items-center justify-between gap-3'>
                          <div className='min-w-0 flex-1 space-y-1'>
                            <div className='flex items-center gap-2'>
                              <span className='w-2 h-2 rounded-full bg-emerald-500 shrink-0' />
                              <h3 className='text-xs sm:text-sm font-semibold text-[var(--cp-text-primary)] truncate'>{s.title || s.conversationTitle}</h3>
                              <span className='inline-flex items-center gap-1 rounded-md bg-[var(--cp-canvas-bg)] border border-[var(--cp-border-subtle)] px-2 py-0.5 text-[10.5px] text-[var(--cp-text-secondary)]'>
                                <MessageSquare className='w-2.5 h-2.5' />
                                <span>{s.commentsCount}</span>
                              </span>
                            </div>
                            <p className='font-mono text-[11px] text-[var(--cp-text-muted)] truncate'>{shareUrl}</p>
                          </div>

                          <div className='flex items-center gap-2 shrink-0'>
                            <button
                              type='button'
                              onClick={() => {
                                void navigator.clipboard.writeText(shareUrl).then(() => {
                                  setCopiedShareToken(s.shareToken);
                                  window.setTimeout(() => setCopiedShareToken(null), 1600);
                                });
                              }}
                              className='inline-flex items-center gap-1.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'
                            >
                              {copiedShareToken === s.shareToken ? <Check className='w-3.5 h-3.5 text-emerald-600' /> : <Copy className='w-3.5 h-3.5' />}
                              <span>{copiedShareToken === s.shareToken ? 'Copié' : 'Copier'}</span>
                            </button>
                            {onPreviewShare && (
                              <button type='button' onClick={() => onPreviewShare(s.shareToken)} className='inline-flex items-center gap-1.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
                                <Eye className='w-3.5 h-3.5' />
                                <span>Ouvrir</span>
                              </button>
                            )}
                            <a href={shareUrl} target='_blank' rel='noopener noreferrer' className='inline-flex items-center gap-1.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--cp-sidebar-hover)]' title='Ouvrir dans un nouvel onglet'>
                              <ExternalLink className='w-3.5 h-3.5' />
                              {!onPreviewShare && <span>Ouvrir</span>}
                            </a>
                            <button
                              type='button'
                              onClick={() => {
                                void shareApi.revokeConversationShare(s.conversationId).then(() => {
                                  setMyShares((prev) => prev.filter((item) => item.id !== s.id));
                                });
                              }}
                              className='inline-flex items-center gap-1 rounded-xl border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-xs font-medium text-red-600 dark:text-red-300 hover:bg-red-500/20 cursor-pointer'
                              title='Révoquer le lien'
                            >
                              <Trash2 className='w-3.5 h-3.5' />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 14. WORKFLOW BUILDER - INTELLIGENT (Chat agent, Discussion vocale, Workflows & Catalogue, Pipeline séquentiel, Exécution multi-endpoints, Répertoire Office, Workflow documentaire) */}
      {activeTab === 'intelligent' && (
        <div className='flex-1 flex flex-col min-h-0 overflow-hidden'>
          <AgentBuilderWorkspaceView
            key='builder-intelligent'
            mode='intelligent'
            user={user}
            isDark={Boolean(isDark)}
            userSession={userSession}
            sequentialWorkflows={sequentialWorkflows}
            integratedCommands={integratedCommands}
            routingConfig={routingConfig}
            onUpdateSequentialWorkflows={setSequentialWorkflows}
            onNavigateToScenario={handleNavigateFromAgentToScenario}
            scenarioLaunchContext={scenarioToAgentLaunch}
            onReturnToScenario={() => setActiveTab('besoins')}
            isFullscreen={effectiveIsFullscreen}
            onToggleFullscreen={handleFullscreenClick}
            onBackToChat={onBackToChat}
          />
        </div>
      )}

      {/* 15. WORKFLOW BUILDER - PARTNER (Chat agent, Discussion vocale, Workflows & Catalogue, Gantt Périodique CRUD, Schedules, Pipeline séquentiel, Exécution multi-endpoints, Répertoire Office, Workflow documentaire) */}
      {activeTab === 'partner' && (
        <div className='flex-1 flex flex-col min-h-0 overflow-hidden'>
          <AgentBuilderWorkspaceView
            key='builder-partner'
            mode='partner'
            user={user}
            isDark={Boolean(isDark)}
            userSession={userSession}
            sequentialWorkflows={sequentialWorkflows}
            integratedCommands={integratedCommands}
            routingConfig={routingConfig}
            onUpdateSequentialWorkflows={setSequentialWorkflows}
            onNavigateToScenario={handleNavigateFromAgentToScenario}
            scenarioLaunchContext={scenarioToAgentLaunch}
            onReturnToScenario={() => setActiveTab('besoins')}
            isFullscreen={effectiveIsFullscreen}
            onToggleFullscreen={handleFullscreenClick}
            onBackToChat={onBackToChat}
          />
        </div>
      )}

      {/* PAGES VIDES EN COURS DE DÉFINITION (01, 02) */}
      {EMPTY_PLACEHOLDER_TABS.has(activeTab) &&
        (() => {
          const currentIdx = STEP_TABS.findIndex((s) => s.id === activeTab);
          const prevStep = currentIdx > 0 ? STEP_TABS[currentIdx - 1] : null;
          const nextStep = currentIdx >= 0 && currentIdx < STEP_TABS.length - 1 ? STEP_TABS[currentIdx + 1] : null;
          return (
            <div className='flex-1 flex flex-col min-h-0 overflow-hidden'>
              <div className='flex-1 flex items-center justify-center p-6'>
                <div className='max-w-lg w-full rounded-2xl border border-dashed border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-8 text-center space-y-2.5'>
                  <span className='inline-block font-mono text-[11px] font-semibold text-[var(--cp-accent-bg)]'>Étape {activeStepMeta.num}</span>
                  <h2 className='text-base font-semibold text-[var(--cp-text-primary)]'>{activeStepMeta.label}</h2>
                  <p className='text-xs text-[var(--cp-text-muted)]'>Cette section est prête dans l’architecture progressive et sera définie prochainement.</p>
                </div>
              </div>

              <div className='shrink-0 border-t border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-4 sm:px-6 py-3'>
                <div className='mx-auto max-w-4xl flex items-center justify-between gap-3'>
                  {prevStep ? (
                    <button type='button' onClick={() => setActiveTab(prevStep.id)} className='inline-flex items-center gap-1.5 text-xs font-medium text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] cursor-pointer'>
                      <ArrowLeft className='w-3.5 h-3.5' />
                      <span>{prevStep.label}</span>
                    </button>
                  ) : (
                    <div />
                  )}

                  {nextStep && (
                    <button type='button' onClick={() => setActiveTab(nextStep.id)} className='inline-flex items-center gap-1.5 rounded-full cp-accent-btn px-5 py-2 text-xs font-semibold cursor-pointer'>
                      <span>{nextStep.label}</span>
                      <ArrowRight className='w-3.5 h-3.5' />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })()}
    </main>
  );
};

export default WorkflowCommandBuilderView;
