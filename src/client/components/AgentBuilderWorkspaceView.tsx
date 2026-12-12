import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  ChevronLeft,
  FolderOpen,
  GanttChart,
  GitBranch,
  Maximize2,
  MessageSquare,
  Minimize2,
  PanelRightClose,
  Radio,
  ShieldCheck,
  Sliders,
  Sparkles,
  Terminal,
  Workflow,
} from 'lucide-react';
import { agentApi, clientApi, workflowApi } from '../api';
import { DEFAULT_ONBOARDING_ROUTING_CONFIG } from '../data/onboardingRouting';
import type { ClientUser } from '../types';
import type {
  AgentBuilderMode,
  AgentDynamicWorkflowPlan,
  AgentSettingsConfig,
  AgentToScenarioNavigationRequest,
  AgentWorkspaceMessage,
  ClientIntegratedCommand,
  OnboardingRoutingConfig,
  PartnerRunHistoryEntry,
  PartnerScheduledActivity,
  ScenarioToAgentLaunchRequest,
  SequentialNodeExecutionResult,
  SequentialWorkflowDefinition,
  SequentialWorkflowNode,
  WorkflowGeneratedOfficeDoc,
} from '../types/clientWorkflow';
import type { ClientSessionConfig } from '../types/workflow';
import {
  createInitialAgentMessages,
  loadAgentChatMessages,
  loadAgentSettings,
  loadAuthorizedWorkflowIds,
  loadPartnerActivities,
  loadPartnerRunHistory,
  saveAgentChatMessages,
  saveAgentSettings,
  saveAuthorizedWorkflowIds,
  savePartnerActivities,
  savePartnerRunHistory,
  stripMarkdownForSpeech,
} from '../utils/agentWorkspaceEngine';
import { generateCollaborativeReference, nextWorkflowNodeId } from '../utils/clientWorkflowEngine';
import {
  buildCumulativeJsonContext,
  createNodeFromAgentCatalog,
  createNodeFromCommandBuilder,
  createNodeFromCommandUser,
  createNodeFromSubSequential,
  ensureUniqueSequentialNodeIds,
  extractRawJsonValueFromExecutionResult,
  flattenSequentialExecutableSteps,
  saveSequentialWorkflowsLocal,
  stripConversationalAgentCommentary,
  summarizeExecutionResultForContext,
  type PrecedingStepHistoryEntry,
} from '../utils/sequentialWorkflowEngine';
import { WORKFLOW_DATA_CATALOG, type WorkflowDataCatalogItem } from '../utils/workflowDataNodes';
import {
  downloadWorkflowOfficeDoc,
  generateOfficeDocFromExecutionResult,
  loadWorkflowOfficeDocsLocal,
  saveWorkflowOfficeDocsLocal,
  WORKFLOW_OFFICE_DOCS_UPDATED_EVENT,
} from '../utils/workflowOfficeGenerator';
import AgentAuthorizedWorkflowsSlide from './AgentAuthorizedWorkflowsSlide';
import AgentChatSlide from './AgentChatSlide';
import AgentExecutionResultsSlide from './AgentExecutionResultsSlide';
import AgentPipelineSlide from './AgentPipelineSlide';
import AgentSettingsSlide from './AgentSettingsSlide';
import AgentVoiceSlide from './AgentVoiceSlide';
import { getPreintegratedCommandUsers, type CommandUserPreset } from './DemarrerMenu';
import PartnerGanttActivitiesSlide from './PartnerGanttActivitiesSlide';
import PartnerScheduledWorkflowsSlide from './PartnerScheduledWorkflowsSlide';
import SlideMenuDDirectory from './SlideMenuDDirectory';
import { WorkflowDocumentaireDemo } from './workflow-demo';

export interface AgentBuilderWorkspaceViewProps {
  mode: AgentBuilderMode;
  user: ClientUser;
  isDark: boolean;
  userSession?: ClientSessionConfig;
  sequentialWorkflows: SequentialWorkflowDefinition[];
  integratedCommands: ClientIntegratedCommand[];
  routingConfig?: OnboardingRoutingConfig;
  onUpdateSequentialWorkflows?: (next: SequentialWorkflowDefinition[]) => void;
  onNavigateToScenario?: (req: AgentToScenarioNavigationRequest) => void;
  scenarioLaunchContext?: ScenarioToAgentLaunchRequest | null;
  onReturnToScenario?: () => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void | Promise<void>;
  onBackToChat?: () => void;
}

export const AgentBuilderWorkspaceView: React.FC<AgentBuilderWorkspaceViewProps> = ({
  mode,
  user,
  isDark,
  userSession,
  sequentialWorkflows,
  integratedCommands,
  routingConfig,
  onUpdateSequentialWorkflows,
  onNavigateToScenario,
  scenarioLaunchContext,
  onReturnToScenario,
  isFullscreen,
  onToggleFullscreen,
  onBackToChat,
}) => {
  const effectiveRoutingConfig = routingConfig || DEFAULT_ONBOARDING_ROUTING_CONFIG;
  const isPartner = mode === 'partner';
  const commandUserPresets = useMemo<CommandUserPreset[]>(() => getPreintegratedCommandUsers(), []);
  const agentCatalogItems = useMemo<WorkflowDataCatalogItem[]>(
    () => WORKFLOW_DATA_CATALOG.filter((i) => i.availableInPipelineA),
    []
  );

  // Retractable Slide Menu States
  const [chatOpen, setChatOpen] = useState(true);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [authorizedOpen, setAuthorizedOpen] = useState(!isPartner);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [ganttOpen, setGanttOpen] = useState(isPartner);
  const [scheduleOpen, setScheduleOpen] = useState(isPartner);
  const [pipelineOpen, setPipelineOpen] = useState(true);
  const [executionOpen, setExecutionOpen] = useState(true);
  const [docsOpen, setDocsOpen] = useState(false);
  const [workflowDocOpen, setWorkflowDocOpen] = useState(false);

  // Domain State
  const [authorizedIds, setAuthorizedIds] = useState<string[]>(() =>
    loadAuthorizedWorkflowIds(user.id, mode, sequentialWorkflows)
  );
  const [agentSettings, setAgentSettings] = useState<AgentSettingsConfig>(() =>
    loadAgentSettings(user.id, mode, effectiveRoutingConfig)
  );
  const [serverGeminiConfigured, setServerGeminiConfigured] = useState<boolean | undefined>(undefined);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [settingsSaveFeedback, setSettingsSaveFeedback] = useState<string | null>(null);
  const [messages, setMessages] = useState<AgentWorkspaceMessage[]>(() => loadAgentChatMessages(user.id, mode));
  const [activities, setActivities] = useState<PartnerScheduledActivity[]>(() =>
    loadPartnerActivities(user.id, sequentialWorkflows)
  );
  const [runHistory, setRunHistory] = useState<PartnerRunHistoryEntry[]>(() => loadPartnerRunHistory(user.id));
  const [officeDocs, setOfficeDocs] = useState<WorkflowGeneratedOfficeDoc[]>(() => loadWorkflowOfficeDocsLocal(user.id));

  // Pipeline & Multi-Endpoint Execution Visualization State
  const [selectedPipelineWfId, setSelectedPipelineWfId] = useState<string>(() => sequentialWorkflows[0]?.id || '');
  const [adHocPipelineWorkflow, setAdHocPipelineWorkflow] = useState<SequentialWorkflowDefinition | null>(null);
  const [stepResults, setStepResults] = useState<Record<string, SequentialNodeExecutionResult>>({});
  const [executionTab, setExecutionTab] = useState<string>('final_accordion');
  const [runningStepIndex, setRunningStepIndex] = useState<number | null>(null);
  const [stepResultsByWf, setStepResultsByWf] = useState<Record<string, SequentialNodeExecutionResult[]>>({});

  const [isSendingChat, setIsSendingChat] = useState(false);
  const [executingWorkflowId, setExecutingWorkflowId] = useState<string | null>(null);
  const [isGeneratingDocs, setIsGeneratingDocs] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const cancelExecutionRef = useRef(false);
  const lastHandledLaunchNonceRef = useRef<number>(0);

  // Sync user/mode & Office docs cross-tab/cross-view updates
  useEffect(() => {
    setAuthorizedIds(loadAuthorizedWorkflowIds(user.id, mode, sequentialWorkflows));
    setMessages(loadAgentChatMessages(user.id, mode));
    setActivities(loadPartnerActivities(user.id, sequentialWorkflows));
    setRunHistory(loadPartnerRunHistory(user.id));
    setOfficeDocs(loadWorkflowOfficeDocsLocal(user.id));
    const localSettings = loadAgentSettings(user.id, mode, effectiveRoutingConfig);
    setAgentSettings(localSettings);

    let cancelled = false;
    agentApi
      .getSettings(mode)
      .then((res) => {
        if (cancelled) return;
        if (typeof res.serverGeminiConfigured === 'boolean') {
          setServerGeminiConfigured(res.serverGeminiConfigured);
        }
        if (res.settings) {
          const merged: AgentSettingsConfig = {
            ...localSettings,
            ...res.settings,
            allowedScenarioIds: Array.isArray(res.settings.allowedScenarioIds)
              ? res.settings.allowedScenarioIds
              : localSettings.allowedScenarioIds,
            allowedScenarioWorkflowIds: Array.isArray(res.settings.allowedScenarioWorkflowIds)
              ? res.settings.allowedScenarioWorkflowIds
              : localSettings.allowedScenarioWorkflowIds,
          };
          setAgentSettings(merged);
          saveAgentSettings(user.id, mode, merged);
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [effectiveRoutingConfig, mode, sequentialWorkflows, user.id]);

  useEffect(() => {
    if (!adHocPipelineWorkflow && sequentialWorkflows.length > 0) {
      setSelectedPipelineWfId((prev) =>
        sequentialWorkflows.some((w) => w.id === prev) ? prev : sequentialWorkflows[0].id
      );
    }
  }, [adHocPipelineWorkflow, sequentialWorkflows]);

  useEffect(() => {
    const onDocsUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ docs?: WorkflowGeneratedOfficeDoc[] }>).detail;
      if (detail && Array.isArray(detail.docs)) {
        setOfficeDocs(detail.docs);
      }
    };
    window.addEventListener(WORKFLOW_OFFICE_DOCS_UPDATED_EVENT, onDocsUpdated);
    return () => window.removeEventListener(WORKFLOW_OFFICE_DOCS_UPDATED_EVENT, onDocsUpdated);
  }, []);

  const authorizedWorkflows = useMemo(() => {
    const set = new Set(authorizedIds);
    return sequentialWorkflows.filter((w) => set.has(w.id));
  }, [authorizedIds, sequentialWorkflows]);

  const activePipelineWorkflow = useMemo<SequentialWorkflowDefinition | null>(() => {
    if (adHocPipelineWorkflow && selectedPipelineWfId === adHocPipelineWorkflow.id) {
      return adHocPipelineWorkflow;
    }
    return sequentialWorkflows.find((w) => w.id === selectedPipelineWfId) || sequentialWorkflows[0] || adHocPipelineWorkflow;
  }, [adHocPipelineWorkflow, selectedPipelineWfId, sequentialWorkflows]);

  const allAvailablePipelineWorkflows = useMemo(() => {
    if (!adHocPipelineWorkflow) return sequentialWorkflows;
    return [adHocPipelineWorkflow, ...sequentialWorkflows.filter((w) => w.id !== adHocPipelineWorkflow.id)];
  }, [adHocPipelineWorkflow, sequentialWorkflows]);

  const persistWorkflowCollection = useCallback(
    (rawNext: SequentialWorkflowDefinition[]) => {
      const deduped = ensureUniqueSequentialNodeIds(rawNext);
      onUpdateSequentialWorkflows?.(deduped);
      saveSequentialWorkflowsLocal(user.id, deduped);
      void clientApi.saveSequentialWorkflows(deduped).catch(() => undefined);
      return deduped;
    },
    [onUpdateSequentialWorkflows, user.id]
  );

  const handleToggleAuthorize = useCallback(
    (workflowId: string) => {
      setAuthorizedIds((prev) => {
        const exists = prev.includes(workflowId);
        const next = exists ? prev.filter((id) => id !== workflowId) : [...prev, workflowId];
        saveAuthorizedWorkflowIds(user.id, mode, next);
        return next;
      });
    },
    [mode, user.id]
  );

  const handleSaveAgentSettings = useCallback(
    async (nextOverride?: AgentSettingsConfig) => {
      const target: AgentSettingsConfig = { ...(nextOverride || agentSettings) };
      setAgentSettings(target);
      saveAgentSettings(user.id, mode, target);
      setIsSavingSettings(true);
      try {
        const res = await agentApi.saveSettings(mode, target);
        if (typeof res.serverGeminiConfigured === 'boolean') {
          setServerGeminiConfigured(res.serverGeminiConfigured);
        }
        setSettingsSaveFeedback('Paramètres enregistrés.');
      } catch {
        setSettingsSaveFeedback('Paramètres enregistrés localement.');
      } finally {
        setIsSavingSettings(false);
        window.setTimeout(() => {
          setSettingsSaveFeedback(null);
        }, 2600);
      }
    },
    [agentSettings, mode, user.id]
  );

  const appendMessage = useCallback(
    (msg: AgentWorkspaceMessage) => {
      setMessages((prev) => {
        const next = [...prev, msg];
        saveAgentChatMessages(user.id, mode, next);
        return next;
      });
    },
    [mode, user.id]
  );

  const buildNodeFromCatalogRef = useCallback(
    (
      sourceKind: AgentDynamicWorkflowPlan['steps'][number]['sourceKind'],
      targetId: string,
      overrideLabel?: string,
      reasoning?: string
    ): SequentialWorkflowNode | null => {
      if (sourceKind === 'sequential_subflow') {
        const sub = sequentialWorkflows.find((w) => w.id === targetId);
        if (!sub) return null;
        const node = createNodeFromSubSequential(sub);
        return { ...node, name: overrideLabel || node.name, matchedReasoning: reasoning };
      }
      if (sourceKind === 'command_builder') {
        const cmd = integratedCommands.find((c) => c.id === targetId);
        if (!cmd) return null;
        const node = createNodeFromCommandBuilder(cmd);
        return { ...node, name: overrideLabel || node.name, matchedReasoning: reasoning };
      }
      if (sourceKind === 'command_user') {
        const preset = commandUserPresets.find((p) => p.id === targetId);
        if (!preset) return null;
        const node = createNodeFromCommandUser(preset);
        return { ...node, name: overrideLabel || node.name, matchedReasoning: reasoning };
      }
      if (sourceKind === 'agent_node') {
        const item = WORKFLOW_DATA_CATALOG.find((a) => a.catalogId === targetId);
        if (!item) return null;
        const node = createNodeFromAgentCatalog(item);
        return { ...node, name: overrideLabel || node.name, matchedReasoning: reasoning };
      }
      return null;
    },
    [commandUserPresets, integratedCommands, sequentialWorkflows]
  );

  const handleExecuteWorkflow = useCallback(
    async (
      workflow: SequentialWorkflowDefinition,
      sourceActivity?: PartnerScheduledActivity,
      startFromNodeId?: string
    ) => {
      if (executingWorkflowId) return;
      const steps = flattenSequentialExecutableSteps(workflow, allAvailablePipelineWorkflows);
      if (steps.length === 0) {
        setStatusMessage(`Le workflow « ${workflow.nom} » ne contient aucune étape active.`);
        return;
      }

      cancelExecutionRef.current = false;
      setSelectedPipelineWfId(workflow.id);
      setPipelineOpen(true);
      setExecutionOpen(true);
      setExecutingWorkflowId(workflow.id);
      setStatusMessage(`Exécution de « ${workflow.nom} » (${steps.length} étape(s)) en cours…`);

      let startIdx = 0;
      if (startFromNodeId) {
        const idx = steps.findIndex((s) => s.nodeId === startFromNodeId);
        if (idx >= 0) startIdx = idx;
      }

      const initialStepResults: Record<string, SequentialNodeExecutionResult> = startIdx > 0 ? { ...stepResults } : {};
      for (let i = startIdx; i < steps.length; i += 1) {
        const s = steps[i];
        initialStepResults[s.stepKey] = {
          stepKey: s.stepKey,
          nodeId: s.nodeId,
          stepIndex: s.stepIndex,
          label: s.label,
          sourceKind: s.sourceKind,
          mode: s.mode,
          status: 'idle',
          commandSent: s.commandText,
          startedAt: Date.now(),
        };
      }
      setStepResults(initialStepResults);
      setExecutionTab('final_accordion');

      const results: SequentialNodeExecutionResult[] = [];
      const history: PrecedingStepHistoryEntry[] = [];
      let prevSummary = sourceActivity
        ? `Activité planifiée (${sourceActivity.periodicite}) : ${sourceActivity.titre}`
        : `Exécution pilotée par l’Agent ${isPartner ? 'Partner' : 'Intelligent'}`;
      let prevRawJson: unknown = undefined;
      let docsCreated = 0;
      let hadError = false;

      if (startIdx > 0) {
        for (let h = 0; h < startIdx; h += 1) {
          const histStep = steps[h];
          const histRes = histStep ? stepResults[histStep.stepKey] : undefined;
          if (histRes) results.push(histRes);
          if (histRes?.status === 'success') {
            const histRawJson =
              histRes.rawJson !== undefined
                ? histRes.rawJson
                : extractRawJsonValueFromExecutionResult(histRes.content, histRes.metadata, histStep.label);
            const histSummary = summarizeExecutionResultForContext(histRes.content);
            history.push({
              stepKey: histStep.stepKey,
              nodeId: histStep.nodeId,
              stepIndex: histStep.stepIndex,
              label: histStep.label,
              json: histRawJson,
              markdownSummary: histSummary,
            });
            prevSummary = histSummary;
            prevRawJson = histRawJson;
          }
        }
      }

      try {
        for (let i = startIdx; i < steps.length; i += 1) {
          if (cancelExecutionRef.current) break;
          const step = steps[i];
          setRunningStepIndex(step.stepIndex);

          const matchingNode = workflow.nodes.find((n) => n.id === step.nodeId);
          const catalogId = step.agentCatalogId || matchingNode?.agentCatalogId;
          const isCumulative = catalogId === 'node_contexte_data' && history.length > 0;
          const cumulativePayload = isCumulative ? buildCumulativeJsonContext(history) : undefined;
          const prevCtx = cumulativePayload
            ? JSON.stringify(cumulativePayload, null, 2)
            : step.waitPreviousContext
              ? prevSummary
              : '';
          const stepPrevJson = cumulativePayload ?? (step.waitPreviousContext ? prevRawJson : undefined);

          const runningStartedAt = Date.now();
          setStepResults((prev) => ({
            ...prev,
            [step.stepKey]: {
              stepKey: step.stepKey,
              nodeId: step.nodeId,
              stepIndex: step.stepIndex,
              label: step.label,
              sourceKind: step.sourceKind,
              mode: step.mode,
              status: 'running',
              commandSent: step.commandText,
              startedAt: runningStartedAt,
            },
          }));

          try {
            const resp = await workflowApi.executeNode({
              nodeId: step.nodeId,
              nodeName: step.label,
              sourceKind: step.sourceKind,
              agentCatalogId: catalogId,
              mode: step.mode || 'normal',
              commandText: step.commandText,
              previousContext: prevCtx,
              previousJson: stepPrevJson,
              attachments: step.attachments.length > 0 ? step.attachments : undefined,
              softwareId: step.softwareId,
            });

            const content = stripConversationalAgentCommentary(resp.content || '');
            const status: 'success' | 'error' = resp.ok && resp.metadata?.format !== 'error' ? 'success' : 'error';
            if (status === 'error') hadError = true;

            const resultItem: SequentialNodeExecutionResult = {
              stepKey: step.stepKey,
              nodeId: step.nodeId,
              stepIndex: step.stepIndex,
              label: step.label,
              sourceKind: step.sourceKind,
              mode: step.mode,
              status,
              commandSent: resp.routedCommand || step.commandText,
              startedAt: runningStartedAt,
              finishedAt: Date.now(),
              caseName: resp.metadata?.caseName,
              routeKey: resp.metadata?.routeKey,
              endpoint: resp.metadata?.endpoint,
              content,
              rawJson:
                resp.metadata?.jsonResult ??
                extractRawJsonValueFromExecutionResult(content, resp.metadata, step.label),
              metadata: resp.metadata as Record<string, unknown> | undefined,
            };
            results.push(resultItem);
            setStepResults((prev) => ({ ...prev, [step.stepKey]: resultItem }));

            if (status === 'success' && content.trim()) {
              prevSummary = summarizeExecutionResultForContext(content);
              prevRawJson = resultItem.rawJson;
              history.push({
                stepKey: step.stepKey,
                nodeId: step.nodeId,
                stepIndex: step.stepIndex,
                label: step.label,
                json: prevRawJson,
                markdownSummary: prevSummary,
              });

              const doc = await generateOfficeDocFromExecutionResult({
                workflowId: workflow.id,
                workflowName: workflow.nom,
                result: resultItem,
                clientName: userSession?.client || 'E-AUDIT PRO',
                userSignature: userSession?.userSignature || 'AUD-1',
                agentCatalogId: matchingNode?.agentCatalogId,
              });
              if (doc) {
                docsCreated += 1;
                setOfficeDocs((prev) => {
                  const next = [doc, ...prev.filter((d) => d.id !== doc.id)];
                  saveWorkflowOfficeDocsLocal(user.id, next);
                  return next;
                });
              }
            }
          } catch (stepErr) {
            hadError = true;
            const errItem: SequentialNodeExecutionResult = {
              stepKey: step.stepKey,
              nodeId: step.nodeId,
              stepIndex: step.stepIndex,
              label: step.label,
              sourceKind: step.sourceKind,
              mode: step.mode,
              status: 'error',
              commandSent: step.commandText,
              startedAt: runningStartedAt,
              finishedAt: Date.now(),
              error: stepErr instanceof Error ? stepErr.message : 'Erreur étape',
              content: '',
            };
            results.push(errItem);
            setStepResults((prev) => ({ ...prev, [step.stepKey]: errItem }));
          }
        }

        setStepResultsByWf((prev) => ({ ...prev, [workflow.id]: results }));

        if (sourceActivity) {
          const now = Date.now();
          setActivities((prev) => {
            const next = prev.map((a) =>
              a.id === sourceActivity.id
                ? {
                    ...a,
                    lastRunAt: now,
                    lastRunStatus: (hadError ? 'error' : 'success') as 'success' | 'error',
                    statut: (hadError ? a.statut : 'termine') as PartnerScheduledActivity['statut'],
                    updatedAt: now,
                  }
                : a
            );
            savePartnerActivities(user.id, next);
            return next;
          });

          const historyItem: PartnerRunHistoryEntry = {
            id: `run_${now}`,
            activityId: sourceActivity.id,
            activityTitle: sourceActivity.titre,
            workflowId: workflow.id,
            workflowName: workflow.nom,
            periodicite: sourceActivity.periodicite,
            executedAt: now,
            status: hadError ? 'error' : 'success',
            stepsCompleted: results.filter((r) => r.status === 'success').length,
            docsGeneratedCount: docsCreated,
          };
          setRunHistory((prev) => {
            const next = [historyItem, ...prev];
            savePartnerRunHistory(user.id, next);
            return next;
          });
        }

        const okSteps = results.filter((r) => r.status === 'success').length;
        const summaryContent = [
          `### Exécution terminée : ${workflow.nom}`,
          sourceActivity ? `**Activité planifiée :** ${sourceActivity.titre} (${sourceActivity.periodicite})` : null,
          `- **Étapes réussies :** ${okSteps}/${results.length}`,
          `- **Livrables Office générés (.doc / .xlsx) :** ${docsCreated} document(s) dans le Répertoire Office`,
          '',
          ...results
            .slice(0, 4)
            .map((r) => `- **${r.label}** : ${r.status === 'success' ? 'Terminé' : r.error || 'Erreur'}`),
        ]
          .filter(Boolean)
          .join('\n');

        appendMessage({
          id: `msg_wf_${Date.now()}`,
          role: 'assistant',
          content: summaryContent,
          createdAt: Date.now(),
          source: 'workflow',
          linkedWorkflowId: workflow.id,
          linkedWorkflowName: workflow.nom,
          isDynamicWorkflow: workflow.workflowCategory === 'dynamique',
          dynamicStepsCount: workflow.nodes.length,
        });

        setStatusMessage(
          cancelExecutionRef.current
            ? `Exécution de « ${workflow.nom} » interrompue.`
            : `« ${workflow.nom} » exécuté (${okSteps}/${results.length} étape(s), ${docsCreated} livrable(s) dans Répertoire Office).`
        );
      } finally {
        setRunningStepIndex(null);
        setExecutingWorkflowId(null);
      }
    },
    [
      allAvailablePipelineWorkflows,
      appendMessage,
      executingWorkflowId,
      isPartner,
      stepResults,
      user.id,
      userSession?.client,
      userSession?.userSignature,
    ]
  );

  // Execute a single ad-hoc Command Builder, Classic Software Node, or Agent Node cleanly inside Pipeline & Exécution C
  const executeAdHocSingleNode = useCallback(
    async (node: SequentialWorkflowNode, categoryTag: string) => {
      if (executingWorkflowId) return;
      const ref = generateCollaborativeReference();
      const adHocWf: SequentialWorkflowDefinition = {
        id: `adhoc_${Date.now().toString(36)}`,
        sectionName: 'Modélisation client',
        subSectionName: 'Workflow séquentiel',
        nom: `${node.name} (${categoryTag})`,
        description: `Exécution unitaire à la demande depuis l’Agent ${isPartner ? 'Partner' : 'Intelligent'}.`,
        referenceCode: ref.reference,
        codeAlpha: ref.codeAlpha,
        codeNumerique: ref.codeNumerique,
        dateHeure: ref.dateHeure,
        nodes: [node],
        createdAt: ref.dateHeure,
        updatedAt: Date.now(),
        applied: false,
      };
      setAdHocPipelineWorkflow(adHocWf);
      setSelectedPipelineWfId(adHocWf.id);
      await handleExecuteWorkflow(adHocWf);
    },
    [executingWorkflowId, handleExecuteWorkflow, isPartner]
  );

  const handleExecuteCommandBuilder = useCallback(
    async (cmd: ClientIntegratedCommand) => {
      const node = createNodeFromCommandBuilder(cmd);
      await executeAdHocSingleNode(node, 'Command Builder');
    },
    [executeAdHocSingleNode]
  );

  const handleExecuteCommandUser = useCallback(
    async (preset: CommandUserPreset) => {
      const node = createNodeFromCommandUser(preset);
      await executeAdHocSingleNode(node, preset.logicielLabel);
    },
    [executeAdHocSingleNode]
  );

  const handleExecuteAgentNode = useCallback(
    async (item: WorkflowDataCatalogItem) => {
      const node = createNodeFromAgentCatalog(item);
      await executeAdHocSingleNode(node, 'Agents & Nodes');
    },
    [executeAdHocSingleNode]
  );

  // Materialize a dynamic multi-node workflow requested by the user and save it into Workflows dynamiques (Workflow Menu)
  const materializeDynamicWorkflow = useCallback(
    (plan: AgentDynamicWorkflowPlan, originPrompt: string): SequentialWorkflowDefinition | null => {
      const nodes: SequentialWorkflowNode[] = plan.steps
        .map((step) => buildNodeFromCatalogRef(step.sourceKind, step.targetId, step.label, step.reasoning))
        .filter((n): n is SequentialWorkflowNode => Boolean(n));

      if (nodes.length === 0) return null;

      const ref = generateCollaborativeReference();
      const newDynamicWf: SequentialWorkflowDefinition = {
        id: nextWorkflowNodeId('seq_dyn'),
        sectionName: 'Modélisation client',
        subSectionName: 'Workflow séquentiel',
        nom: plan.nom || `Dynamique · ${originPrompt.slice(0, 42)}`,
        description:
          plan.description ||
          `Workflow dynamique généré par l’Agent ${isPartner ? 'Partner' : 'Intelligent'} à partir d’une combinaison de nodes.`,
        referenceCode: ref.reference,
        codeAlpha: ref.codeAlpha,
        codeNumerique: ref.codeNumerique,
        dateHeure: ref.dateHeure,
        nodes,
        createdAt: ref.dateHeure,
        updatedAt: Date.now(),
        applied: false,
        validationStatus: 'en_attente_validation',
        workflowCategory: 'dynamique',
        createdByAgentMode: mode,
        originPrompt,
      };

      persistWorkflowCollection([newDynamicWf, ...sequentialWorkflows]);
      setAuthorizedIds((prev) => {
        const next = prev.includes(newDynamicWf.id) ? prev : [newDynamicWf.id, ...prev];
        saveAuthorizedWorkflowIds(user.id, mode, next);
        return next;
      });
      setSelectedPipelineWfId(newDynamicWf.id);
      setPipelineOpen(true);
      setStatusMessage(
        `Workflow dynamique « ${newDynamicWf.nom} » (${nodes.length} nodes) enregistré dans « Workflows dynamiques » (Workflow Menu).`
      );
      return newDynamicWf;
    },
    [buildNodeFromCatalogRef, isPartner, mode, persistWorkflowCollection, sequentialWorkflows, user.id]
  );

  // Chat with Agent (including dynamic workflow composition & Command builder / software node execution)
  const handleSendAgentPrompt = useCallback(
    async (text: string, source: 'chat' | 'voice' = 'chat'): Promise<string> => {
      const clean = text.trim();
      if (!clean) return '';

      const userMsg: AgentWorkspaceMessage = {
        id: `msg_u_${Date.now()}`,
        role: 'user',
        content: clean,
        createdAt: Date.now(),
        source,
      };
      appendMessage(userMsg);
      setIsSendingChat(true);

      try {
        const allowedScenarioSet = new Set(agentSettings.allowedScenarioIds);
        const allowedWorkflowSet = new Set(agentSettings.allowedScenarioWorkflowIds);

        const invokableScenarios = effectiveRoutingConfig.branches
          .filter((b) => b.enabled && allowedScenarioSet.has(b.id))
          .map((b) => ({
            id: b.id,
            code: b.code,
            title: b.title,
            optionLabel: b.optionLabel,
            description: b.description,
            subScenarios: (b.subScenarios || [])
              .filter((s) => s.enabled)
              .map((s) => ({ id: s.id, code: s.code, title: s.title })),
          }));

        const invokableScenarioWorkflows = (effectiveRoutingConfig.scenarioWorkflows || [])
          .filter((w) => w.enabled && allowedWorkflowSet.has(w.id))
          .map((w) => ({
            id: w.id,
            code: w.code,
            title: w.title,
            description: w.description,
            items: w.items,
          }));

        const res = await agentApi.chat({
          mode,
          message: clean,
          history: messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
          agentSettings: {
            systemPrompt: agentSettings.systemPrompt,
            apiKeyStatus: agentSettings.apiKeyStatus,
          },
          authorizedWorkflows: authorizedWorkflows.map((w) => ({
            id: w.id,
            nom: w.nom,
            referenceCode: w.referenceCode,
            nodesCount: w.nodes.filter((n) => n.enabled).length,
            stepsPreview: w.nodes
              .filter((n) => n.enabled)
              .slice(0, 5)
              .map((n) => n.name)
              .join(' -> '),
          })),
          commandBuilders: integratedCommands.slice(0, 60).map((c) => ({
            id: c.id,
            name: c.etapeName || c.nom || 'Command builder',
            category: c.categoryName || 'Command builder',
            referenceCode: c.referenceCode,
          })),
          commandUsers: commandUserPresets.slice(0, 120).map((p) => ({
            id: p.id,
            label: p.label,
            logicielId: p.logicielId,
            logicielLabel: p.logicielLabel,
            phaseLabel: p.phaseLabel,
            referenceCode: p.referenceCode,
          })),
          agentNodes: agentCatalogItems.map((a) => ({
            catalogId: a.catalogId,
            shortLabel: a.shortLabel,
            name: a.name,
            categoryId: a.categoryId,
            description: a.description,
          })),
          activities: isPartner
            ? activities.map((a) => ({
                id: a.id,
                titre: a.titre,
                periodicite: a.periodicite,
                workflowId: a.workflowId,
                statut: a.statut,
                heureExecution: a.heureExecution,
              }))
            : undefined,
          scenarios: invokableScenarios,
          scenarioWorkflows: invokableScenarioWorkflows,
        });

        const replyText = res.reply || 'Réponse reçue.';
        const ragUsed = Array.isArray(res.toolCallsExecuted) && res.toolCallsExecuted.length > 0;

        // 1. Dynamic multi-node workflow created by the agent
        if (res.actionType === 'compose_dynamic_workflow' && res.dynamicWorkflowPlan) {
          const dynamicWf = materializeDynamicWorkflow(res.dynamicWorkflowPlan, clean);
          appendMessage({
            id: `msg_a_${Date.now()}`,
            role: 'assistant',
            content: replyText,
            createdAt: Date.now(),
            source,
            linkedWorkflowId: dynamicWf?.id,
            linkedWorkflowName: dynamicWf?.nom,
            isDynamicWorkflow: Boolean(dynamicWf),
            dynamicStepsCount: dynamicWf?.nodes.length,
            redirectScenario: res.redirectScenario || undefined,
            redirectScenarioWorkflow: res.redirectScenarioWorkflow || undefined,
            dynamicScenarioWorkflow: res.dynamicScenarioWorkflow || undefined,
            ragUsed,
          });
          if (dynamicWf && (res.dynamicWorkflowPlan.autoExecute || res.autoExecute)) {
            void handleExecuteWorkflow(dynamicWf);
          }
          return stripMarkdownForSpeech(replyText);
        }

        // 2. Single existing workflow, node execution, or Scenario / Dynamic Scenario Workflow redirect
        let requestedNodeLabel: string | undefined;
        let requestedLogiciel: string | undefined;
        if (res.targetNodeKind === 'command_builder' && res.targetNodeId) {
          const cmd = integratedCommands.find((c) => c.id === res.targetNodeId);
          if (cmd) {
            requestedNodeLabel = cmd.etapeName;
            requestedLogiciel = 'Command Builder';
          }
        } else if (res.targetNodeKind === 'command_user' && res.targetNodeId) {
          const preset = commandUserPresets.find((p) => p.id === res.targetNodeId);
          if (preset) {
            requestedNodeLabel = preset.label;
            requestedLogiciel = preset.logicielLabel;
          }
        } else if (res.targetNodeKind === 'agent_node' && res.targetNodeId) {
          const item = agentCatalogItems.find((a) => a.catalogId === res.targetNodeId);
          if (item) {
            requestedNodeLabel = item.shortLabel;
            requestedLogiciel = 'Agents & Nodes';
          }
        }

        const suggestedWf = res.suggestedWorkflowId
          ? sequentialWorkflows.find((w) => w.id === res.suggestedWorkflowId)
          : undefined;

        appendMessage({
          id: `msg_a_${Date.now()}`,
          role: 'assistant',
          content: replyText,
          createdAt: Date.now(),
          source,
          linkedWorkflowId: suggestedWf?.id,
          linkedWorkflowName: suggestedWf?.nom,
          isDynamicWorkflow: suggestedWf?.workflowCategory === 'dynamique',
          requestedNodeKind: res.targetNodeKind,
          requestedNodeId: res.targetNodeId || undefined,
          requestedNodeLabel,
          requestedLogiciel,
          redirectScenario: res.redirectScenario || undefined,
          redirectScenarioWorkflow: res.redirectScenarioWorkflow || undefined,
          dynamicScenarioWorkflow: res.dynamicScenarioWorkflow || undefined,
          ragUsed,
        });

        if (res.autoExecute) {
          if (suggestedWf) {
            void handleExecuteWorkflow(suggestedWf);
          } else if (res.targetNodeKind === 'command_builder' && res.targetNodeId) {
            const cmd = integratedCommands.find((c) => c.id === res.targetNodeId);
            if (cmd) void handleExecuteCommandBuilder(cmd);
          } else if (res.targetNodeKind === 'command_user' && res.targetNodeId) {
            const preset = commandUserPresets.find((p) => p.id === res.targetNodeId);
            if (preset) void handleExecuteCommandUser(preset);
          } else if (res.targetNodeKind === 'agent_node' && res.targetNodeId) {
            const item = agentCatalogItems.find((a) => a.catalogId === res.targetNodeId);
            if (item) void handleExecuteAgentNode(item);
          }
        }

        return stripMarkdownForSpeech(replyText);
      } catch (err) {
        const fallbackMsg = err instanceof Error ? err.message : 'Erreur de communication avec l’agent.';
        appendMessage({
          id: `msg_err_${Date.now()}`,
          role: 'assistant',
          content: `⚠️ ${fallbackMsg}`,
          createdAt: Date.now(),
          source,
        });
        return fallbackMsg;
      } finally {
        setIsSendingChat(false);
      }
    },
    [
      activities,
      agentCatalogItems,
      agentSettings.allowedScenarioIds,
      agentSettings.allowedScenarioWorkflowIds,
      agentSettings.apiKeyStatus,
      agentSettings.systemPrompt,
      appendMessage,
      authorizedWorkflows,
      commandUserPresets,
      effectiveRoutingConfig.branches,
      effectiveRoutingConfig.scenarioWorkflows,
      handleExecuteAgentNode,
      handleExecuteCommandBuilder,
      handleExecuteCommandUser,
      handleExecuteWorkflow,
      integratedCommands,
      isPartner,
      materializeDynamicWorkflow,
      messages,
      mode,
      sequentialWorkflows,
    ]
  );

  // Handle inbound redirection from Scenarios -> Agent ("Parler à l'agent workflow")
  useEffect(() => {
    if (!scenarioLaunchContext || scenarioLaunchContext.nonce === lastHandledLaunchNonceRef.current) return;
    if (scenarioLaunchContext.targetMode !== mode) return;
    lastHandledLaunchNonceRef.current = scenarioLaunchContext.nonce;
    setChatOpen(true);
    if (scenarioLaunchContext.openVoice) {
      setVoiceOpen(true);
    }

    const introParts = [
      `Contexte actif : **${scenarioLaunchContext.scenarioTitle}**`,
      scenarioLaunchContext.subScenarioTitle ? `Sous-scénario : **${scenarioLaunchContext.subScenarioTitle}**` : null,
      scenarioLaunchContext.scenarioWorkflowTitle
        ? `Workflow de scénario : **${scenarioLaunchContext.scenarioWorkflowTitle}**`
        : null,
      '',
      'Je suis prêt pour répondre en direct à vos questions sur ce scénario, interroger le RAG E-audit ou vous proposer un Workflow de scénario dynamique.',
    ].filter((x) => x !== null);

    appendMessage({
      id: `msg_sc_ctx_${Date.now()}`,
      role: 'assistant',
      content: introParts.join('\n'),
      createdAt: Date.now(),
      source: 'chat',
      redirectScenario: {
        scenarioId: scenarioLaunchContext.scenarioId,
        subScenarioId: scenarioLaunchContext.subScenarioId ?? null,
        label: `Revenir à ${scenarioLaunchContext.scenarioTitle}`,
      },
    });

    if (scenarioLaunchContext.initialPrompt?.trim()) {
      void handleSendAgentPrompt(scenarioLaunchContext.initialPrompt, 'chat');
    }
  }, [appendMessage, handleSendAgentPrompt, mode, scenarioLaunchContext]);

  const handleExecuteRequestedNodeFromMsg = useCallback(
    async (msg: AgentWorkspaceMessage) => {
      if (!msg.requestedNodeKind || !msg.requestedNodeId) return;
      if (msg.requestedNodeKind === 'command_builder') {
        const cmd = integratedCommands.find((c) => c.id === msg.requestedNodeId);
        if (cmd) await handleExecuteCommandBuilder(cmd);
      } else if (msg.requestedNodeKind === 'command_user') {
        const preset = commandUserPresets.find((p) => p.id === msg.requestedNodeId);
        if (preset) await handleExecuteCommandUser(preset);
      } else if (msg.requestedNodeKind === 'agent_node') {
        const item = agentCatalogItems.find((a) => a.catalogId === msg.requestedNodeId);
        if (item) await handleExecuteAgentNode(item);
      }
    },
    [
      agentCatalogItems,
      commandUserPresets,
      handleExecuteAgentNode,
      handleExecuteCommandBuilder,
      handleExecuteCommandUser,
      integratedCommands,
    ]
  );

  // Mutate active pipeline nodes (saved or ad-hoc)
  const mutateActivePipeline = useCallback(
    (updater: (wf: SequentialWorkflowDefinition) => SequentialWorkflowDefinition) => {
      if (!activePipelineWorkflow) {
        const ref = generateCollaborativeReference();
        const created: SequentialWorkflowDefinition = {
          id: nextWorkflowNodeId('seq_dyn'),
          sectionName: 'Modélisation client',
          subSectionName: 'Workflow séquentiel',
          nom: `Dynamique · ${isPartner ? 'Partner' : 'Intelligent'}`,
          description: 'Pipeline assemblé dans l’espace Agent.',
          referenceCode: ref.reference,
          codeAlpha: ref.codeAlpha,
          codeNumerique: ref.codeNumerique,
          dateHeure: ref.dateHeure,
          nodes: [],
          createdAt: ref.dateHeure,
          updatedAt: Date.now(),
          applied: false,
          validationStatus: 'en_attente_validation',
          workflowCategory: 'dynamique',
          createdByAgentMode: mode,
        };
        const updated = updater(created);
        persistWorkflowCollection([updated, ...sequentialWorkflows]);
        setSelectedPipelineWfId(updated.id);
        return;
      }

      if (adHocPipelineWorkflow && activePipelineWorkflow.id === adHocPipelineWorkflow.id) {
        setAdHocPipelineWorkflow((prev) => (prev ? updater(prev) : prev));
        return;
      }

      const nextList = sequentialWorkflows.map((w) =>
        w.id === activePipelineWorkflow.id ? { ...updater(w), updatedAt: Date.now() } : w
      );
      persistWorkflowCollection(nextList);
    },
    [
      activePipelineWorkflow,
      adHocPipelineWorkflow,
      isPartner,
      mode,
      persistWorkflowCollection,
      sequentialWorkflows,
    ]
  );

  const handleInsertNodeIntoPipeline = useCallback(
    (node: SequentialWorkflowNode, insertAfterId: string | null) => {
      setPipelineOpen(true);
      mutateActivePipeline((wf) => {
        if (!insertAfterId) {
          return { ...wf, nodes: [...wf.nodes, node] };
        }
        const idx = wf.nodes.findIndex((n) => n.id === insertAfterId);
        if (idx < 0) return { ...wf, nodes: [...wf.nodes, node] };
        const nextNodes = [...wf.nodes.slice(0, idx + 1), node, ...wf.nodes.slice(idx + 1)];
        return { ...wf, nodes: nextNodes };
      });
    },
    [mutateActivePipeline]
  );

  const handleMovePipelineNode = useCallback(
    (nodeId: string, dir: 'up' | 'down') => {
      mutateActivePipeline((wf) => {
        const idx = wf.nodes.findIndex((n) => n.id === nodeId);
        if (idx < 0) return wf;
        const targetIdx = dir === 'up' ? idx - 1 : idx + 1;
        if (targetIdx < 0 || targetIdx >= wf.nodes.length) return wf;
        const copy = [...wf.nodes];
        const [moved] = copy.splice(idx, 1);
        copy.splice(targetIdx, 0, moved);
        return { ...wf, nodes: copy };
      });
    },
    [mutateActivePipeline]
  );

  const handleTogglePipelineNodeEnabled = useCallback(
    (nodeId: string) => {
      mutateActivePipeline((wf) => ({
        ...wf,
        nodes: wf.nodes.map((n) => (n.id === nodeId ? { ...n, enabled: !n.enabled } : n)),
      }));
    },
    [mutateActivePipeline]
  );

  const handleDeletePipelineNode = useCallback(
    (nodeId: string) => {
      mutateActivePipeline((wf) => ({
        ...wf,
        nodes: wf.nodes.filter((n) => n.id !== nodeId),
      }));
    },
    [mutateActivePipeline]
  );

  // Activity CRUD handlers for Partner
  const handleCreateActivity = useCallback(
    (act: PartnerScheduledActivity) => {
      setActivities((prev) => {
        const next = [act, ...prev];
        savePartnerActivities(user.id, next);
        return next;
      });
      setStatusMessage(`Activité « ${act.titre} » ajoutée au planning Gantt.`);
    },
    [user.id]
  );

  const handleUpdateActivity = useCallback(
    (act: PartnerScheduledActivity) => {
      setActivities((prev) => {
        const next = prev.map((item) => (item.id === act.id ? act : item));
        savePartnerActivities(user.id, next);
        return next;
      });
    },
    [user.id]
  );

  const handleDuplicateActivity = useCallback(
    (act: PartnerScheduledActivity) => {
      const now = Date.now();
      const copy: PartnerScheduledActivity = {
        ...act,
        id: `partner_act_${now}_${Math.random().toString(36).slice(2, 6)}`,
        titre: `${act.titre} (copie)`,
        createdAt: now,
        updatedAt: now,
      };
      setActivities((prev) => {
        const next = [copy, ...prev];
        savePartnerActivities(user.id, next);
        return next;
      });
    },
    [user.id]
  );

  const handleDeleteActivity = useCallback(
    (activityId: string) => {
      setActivities((prev) => {
        const next = prev.filter((item) => item.id !== activityId);
        savePartnerActivities(user.id, next);
        return next;
      });
    },
    [user.id]
  );

  const handleExecuteActivity = useCallback(
    async (act: PartnerScheduledActivity) => {
      const wf = sequentialWorkflows.find((w) => w.id === act.workflowId);
      if (!wf) {
        setStatusMessage(`Aucun workflow associé à l’activité « ${act.titre} ».`);
        return;
      }
      await handleExecuteWorkflow(wf, act);
    },
    [handleExecuteWorkflow, sequentialWorkflows]
  );

  // Office Directory handlers (shared Slide Menu D component)
  const activeFocusWf = activePipelineWorkflow || authorizedWorkflows[0] || sequentialWorkflows[0];
  const executedResultsForD = useMemo(() => {
    if (!activeFocusWf) return Object.values(stepResultsByWf).flat();
    return stepResultsByWf[activeFocusWf.id] || Object.values(stepResultsByWf).flat();
  }, [activeFocusWf, stepResultsByWf]);

  const handleGenerateMissingDocs = useCallback(
    async (overrideNature?: 'word-report' | 'word-tables' | 'excel') => {
      if (!activeFocusWf || executedResultsForD.length === 0) return;
      setIsGeneratingDocs(true);
      try {
        for (const r of executedResultsForD) {
          if (r.status !== 'success') continue;
          const doc = await generateOfficeDocFromExecutionResult({
            workflowId: activeFocusWf.id,
            workflowName: activeFocusWf.nom,
            result: r,
            overrideNature,
            clientName: userSession?.client || 'E-AUDIT PRO',
            userSignature: userSession?.userSignature || 'AUD-1',
          });
          if (doc) {
            setOfficeDocs((prev) => {
              const next = [doc, ...prev.filter((d) => d.id !== doc.id)];
              saveWorkflowOfficeDocsLocal(user.id, next);
              return next;
            });
          }
        }
      } finally {
        setIsGeneratingDocs(false);
      }
    },
    [activeFocusWf, executedResultsForD, user.id, userSession?.client, userSession?.userSignature]
  );

  const handleRegenerateDocFormat = useCallback(
    async (stepKey: string, targetNature: 'word-report' | 'word-tables' | 'excel') => {
      const resItem = executedResultsForD.find((r) => r.stepKey === stepKey);
      if (!resItem || !activeFocusWf) return;
      setIsGeneratingDocs(true);
      try {
        const doc = await generateOfficeDocFromExecutionResult({
          workflowId: activeFocusWf.id,
          workflowName: activeFocusWf.nom,
          result: resItem,
          overrideNature: targetNature,
          clientName: userSession?.client || 'E-AUDIT PRO',
          userSignature: userSession?.userSignature || 'AUD-1',
        });
        if (doc) {
          setOfficeDocs((prev) => {
            const next = [doc, ...prev.filter((d) => d.id !== doc.id)];
            saveWorkflowOfficeDocsLocal(user.id, next);
            return next;
          });
        }
      } finally {
        setIsGeneratingDocs(false);
      }
    },
    [activeFocusWf, executedResultsForD, user.id, userSession?.client, userSession?.userSignature]
  );

  const handleDeleteOfficeDoc = useCallback(
    (docId: string) => {
      setOfficeDocs((prev) => {
        const next = prev.filter((d) => d.id !== docId);
        saveWorkflowOfficeDocsLocal(user.id, next);
        return next;
      });
    },
    [user.id]
  );

  const handleClearWorkflowDocs = useCallback(() => {
    if (!activeFocusWf) return;
    setOfficeDocs((prev) => {
      const next = prev.filter((d) => d.workflowId !== activeFocusWf.id);
      saveWorkflowOfficeDocsLocal(user.id, next);
      return next;
    });
  }, [activeFocusWf, user.id]);

  const lastAssistantPlainReply = useMemo(() => {
    const last = [...messages].reverse().find((m) => m.role === 'assistant');
    return last ? stripMarkdownForSpeech(last.content) : '';
  }, [messages]);

  const slideToggleButtons = useMemo(() => {
    const base = [
      { id: 'chat', label: 'Chat', Icon: MessageSquare, open: chatOpen, toggle: () => setChatOpen((v) => !v) },
      { id: 'voice', label: 'Voix', Icon: Radio, open: voiceOpen, toggle: () => setVoiceOpen((v) => !v) },
      {
        id: 'authorized',
        label: `Workflows & Nodes (${authorizedWorkflows.length})`,
        Icon: ShieldCheck,
        open: authorizedOpen,
        toggle: () => setAuthorizedOpen((v) => !v),
      },
    ];
    if (isPartner) {
      base.push(
        {
          id: 'gantt',
          label: `Planning Gantt (${activities.length})`,
          Icon: GanttChart,
          open: ganttOpen,
          toggle: () => setGanttOpen((v) => !v),
        },
        {
          id: 'schedule',
          label: 'Schedule',
          Icon: CalendarClock,
          open: scheduleOpen,
          toggle: () => setScheduleOpen((v) => !v),
        }
      );
    }
    base.push(
      {
        id: 'settings',
        label: 'Paramètres',
        Icon: Sliders,
        open: settingsOpen,
        toggle: () => setSettingsOpen((v) => !v),
      },
      {
        id: 'pipeline',
        label: 'Pipeline séquentiel',
        Icon: Workflow,
        open: pipelineOpen,
        toggle: () => setPipelineOpen((v) => !v),
      },
      {
        id: 'execution',
        label: 'Exécution C',
        Icon: Terminal,
        open: executionOpen,
        toggle: () => setExecutionOpen((v) => !v),
      },
      {
        id: 'docs',
        label: `Répertoire Office (${officeDocs.length})`,
        Icon: FolderOpen,
        open: docsOpen,
        toggle: () => setDocsOpen((v) => !v),
      },
      {
        id: 'wfdoc',
        label: 'Workflow Doc',
        Icon: Workflow,
        open: workflowDocOpen,
        toggle: () => setWorkflowDocOpen((v) => !v),
      }
    );
    return base;
  }, [
    activities.length,
    authorizedOpen,
    authorizedWorkflows.length,
    chatOpen,
    docsOpen,
    executionOpen,
    ganttOpen,
    isPartner,
    officeDocs.length,
    pipelineOpen,
    scheduleOpen,
    settingsOpen,
    voiceOpen,
    workflowDocOpen,
  ]);

  return (
    <div className='flex-1 flex flex-col min-h-0 overflow-hidden bg-[var(--cp-canvas-bg)]'>
      {/* Top Workspace Header Bar */}
      <div className='shrink-0 border-b border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3'>
        <div className='flex items-center gap-2.5 min-w-0'>
          <Sparkles className='w-4 h-4 text-[var(--cp-accent-bg)] shrink-0' />
          <div className='min-w-0'>
            <div className='text-xs sm:text-sm font-semibold text-[var(--cp-text-primary)] truncate'>
              {isPartner
                ? 'Workflow builder — Partner (Pilotage, Planification & Orchestration)'
                : 'Workflow builder — Intelligent (Chat, Voix & Orchestration dynamique)'}
            </div>
            <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>
              {authorizedWorkflows.length} workflow(s) autorisé(s) · {agentSettings.allowedScenarioIds.length} scénario(s) · API{' '}
              {agentSettings.apiKeyStatus === 'actif' ? 'Actif' : 'Inactif'}
              {isPartner ? ` · ${activities.length} activité(s) Gantt` : ''}
            </div>
          </div>
        </div>

        <div className='flex flex-wrap items-center gap-2'>
          {/* Slide Menu Visibility Switchers */}
          <div className='flex flex-wrap items-center gap-1 rounded-xl bg-[var(--cp-canvas-bg)] p-1 border border-[var(--cp-border-subtle)]'>
            {slideToggleButtons.map((btn) => (
              <button
                key={btn.id}
                type='button'
                onClick={btn.toggle}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors ${btn.open ? 'cp-accent-btn font-semibold' : 'text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'}`}
              >
                <btn.Icon className='w-3 h-3 shrink-0' />
                <span>{btn.label}</span>
              </button>
            ))}
          </div>

          {onReturnToScenario && (
            <button
              type='button'
              onClick={onReturnToScenario}
              className='inline-flex items-center gap-1.5 rounded-xl border border-[var(--cp-accent-bg)] bg-[var(--cp-accent-soft-bg)] hover:bg-[var(--cp-accent-bg)] hover:text-white px-3 py-1.5 text-xs font-semibold text-[var(--cp-text-primary)] cursor-pointer transition-colors whitespace-nowrap'
              title='Aller aux Scénarios d’onboarding et d’automatisation'
            >
              <GitBranch className='w-3.5 h-3.5' />
              <span>Scénarios</span>
            </button>
          )}

          {onBackToChat && (
            <button
              type='button'
              onClick={onBackToChat}
              className='inline-flex items-center gap-1.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] px-3 py-1.5 text-xs font-medium text-[var(--cp-text-primary)] cursor-pointer transition-colors whitespace-nowrap'
              title='Revenir au chat principal'
            >
              <ArrowLeft className='w-3.5 h-3.5' />
              <span>Revenir au chat</span>
            </button>
          )}

          {onToggleFullscreen && (
            <button
              type='button'
              onClick={() => void onToggleFullscreen()}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${isFullscreen ? 'border-[var(--cp-accent-bg)] bg-[var(--cp-accent-soft-bg)] text-[var(--cp-text-primary)]' : 'border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)]'}`}
              title={isFullscreen ? 'Quitter le plein écran' : 'Mettre en plein écran'}
            >
              {isFullscreen ? <Minimize2 className='w-3.5 h-3.5' /> : <Maximize2 className='w-3.5 h-3.5' />}
              <span>{isFullscreen ? 'Quitter plein écran' : 'Plein écran'}</span>
            </button>
          )}
        </div>
      </div>

      {statusMessage && (
        <div className='shrink-0 mx-3 mt-2.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-3.5 py-2 text-xs text-[var(--cp-text-primary)] flex items-center justify-between gap-2'>
          <span className='truncate'>{statusMessage}</span>
          <button
            type='button'
            onClick={() => setStatusMessage(null)}
            className='text-[11px] text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] cursor-pointer shrink-0'
          >
            Fermer
          </button>
        </div>
      )}

      {/* Retractable Slide Menus Workspace */}
      <div className='flex-1 flex min-h-0 overflow-x-auto overflow-y-hidden p-2.5 sm:p-3 gap-2.5'>
        {/* SLIDE 1 : Chat avec Agent */}
        <AgentChatSlide
          open={chatOpen}
          onToggleOpen={setChatOpen}
          title={isPartner ? 'Chat Agent Partner' : 'Chat Agent Intelligent'}
          subtitle={`${authorizedWorkflows.length} workflow(s) · ${agentSettings.allowedScenarioIds.length} scénario(s)`}
          isDark={isDark}
          userSession={userSession}
          messages={messages}
          allWorkflows={allAvailablePipelineWorkflows}
          authorizedWorkflows={authorizedWorkflows}
          scenarioBranches={effectiveRoutingConfig.branches}
          apiKeyStatus={agentSettings.apiKeyStatus}
          isSending={isSendingChat}
          executingWorkflowId={executingWorkflowId}
          onSendMessage={async (text) => {
            await handleSendAgentPrompt(text, 'chat');
          }}
          onExecuteWorkflow={(wf) => handleExecuteWorkflow(wf)}
          onOpenInPipeline={(wfId) => {
            setSelectedPipelineWfId(wfId);
            setPipelineOpen(true);
            setExecutionOpen(true);
          }}
          onExecuteRequestedNode={handleExecuteRequestedNodeFromMsg}
          onNavigateToScenario={onNavigateToScenario}
          onOpenSettings={() => setSettingsOpen(true)}
          onClearChat={() => {
            const reset = createInitialAgentMessages(mode);
            setMessages(reset);
            saveAgentChatMessages(user.id, mode, reset);
          }}
        />

        {/* SLIDE 2 : Discussion Vocale (Style ChatGPT Voice + Grande Étoile Filante + Ondes) */}
        <AgentVoiceSlide
          open={voiceOpen}
          onToggleOpen={setVoiceOpen}
          agentTitle={isPartner ? 'Voix Partner' : 'Voix Intelligente'}
          isBusy={isSendingChat || Boolean(executingWorkflowId)}
          lastAgentReply={lastAssistantPlainReply}
          onSubmitVoicePrompt={(text) => handleSendAgentPrompt(text, 'voice')}
        />

        {/* SLIDE 3 : Workflows autorisés, Command Builders & Nodes classiques par logiciel */}
        <AgentAuthorizedWorkflowsSlide
          open={authorizedOpen}
          onToggleOpen={setAuthorizedOpen}
          agentLabel={isPartner ? 'l’Agent Partner' : 'l’Agent Intelligent'}
          workflows={sequentialWorkflows}
          authorizedIds={authorizedIds}
          commandBuilders={integratedCommands}
          commandUserPresets={commandUserPresets}
          executingWorkflowId={executingWorkflowId}
          onToggleAuthorize={handleToggleAuthorize}
          onExecuteWorkflow={(wf) => handleExecuteWorkflow(wf)}
          onSelectPipelineWorkflow={(wfId) => {
            setSelectedPipelineWfId(wfId);
            setPipelineOpen(true);
          }}
          onDiscussWorkflow={(wf) => {
            setChatOpen(true);
            void handleSendAgentPrompt(
              `Présente-moi le rôle et les étapes du workflow « ${wf.nom} » (${wf.referenceCode}).`,
              'chat'
            );
          }}
          onExecuteCommandBuilder={handleExecuteCommandBuilder}
          onExecuteCommandUser={handleExecuteCommandUser}
          onExecuteAgentNode={handleExecuteAgentNode}
          onAddCommandBuilderToPipeline={(cmd) =>
            handleInsertNodeIntoPipeline(createNodeFromCommandBuilder(cmd), null)
          }
          onAddCommandUserToPipeline={(preset) =>
            handleInsertNodeIntoPipeline(createNodeFromCommandUser(preset), null)
          }
          onAddAgentNodeToPipeline={(item) =>
            handleInsertNodeIntoPipeline(createNodeFromAgentCatalog(item), null)
          }
          onPromptAgent={(promptText) => {
            setChatOpen(true);
            void handleSendAgentPrompt(promptText, 'chat');
          }}
        />

        {/* SLIDE PARAMÈTRES AGENT (Prompt système, Statut API clé, Scénarios & Workflows de scénario invocables) */}
        <AgentSettingsSlide
          open={settingsOpen}
          onToggleOpen={setSettingsOpen}
          mode={mode}
          settings={agentSettings}
          routingConfig={effectiveRoutingConfig}
          serverGeminiConfigured={serverGeminiConfigured}
          isSaving={isSavingSettings}
          saveFeedback={settingsSaveFeedback}
          onChangeSettings={(next) => {
            setAgentSettings(next);
            saveAgentSettings(user.id, mode, next);
          }}
          onSaveSettings={(next) => {
            void handleSaveAgentSettings(next);
          }}
          onOpenScenario={(req) => {
            onNavigateToScenario?.(req);
          }}
        />

        {/* SLIDE 4 (Partner only) : Planning Gantt des activités périodiques + CRUD + Liaison Workflow */}
        {isPartner && (
          <PartnerGanttActivitiesSlide
            open={ganttOpen}
            onToggleOpen={setGanttOpen}
            activities={activities}
            workflows={sequentialWorkflows}
            executingWorkflowId={executingWorkflowId}
            onCreateActivity={handleCreateActivity}
            onUpdateActivity={handleUpdateActivity}
            onDuplicateActivity={handleDuplicateActivity}
            onDeleteActivity={handleDeleteActivity}
            onExecuteActivity={handleExecuteActivity}
          />
        )}

        {/* SLIDE 5 (Partner only) : Activités Schedule périodiques & Workflows liés */}
        {isPartner && (
          <PartnerScheduledWorkflowsSlide
            open={scheduleOpen}
            onToggleOpen={setScheduleOpen}
            activities={activities}
            workflows={sequentialWorkflows}
            authorizedWorkflowIds={authorizedIds}
            runHistory={runHistory}
            executingWorkflowId={executingWorkflowId}
            onUpdateActivity={handleUpdateActivity}
            onExecuteActivity={handleExecuteActivity}
          />
        )}

        {/* SLIDE PIPELINE SÉQUENTIEL (Visualisation Make/n8n pour les deux agents) */}
        <AgentPipelineSlide
          open={pipelineOpen}
          onToggleOpen={setPipelineOpen}
          workflows={allAvailablePipelineWorkflows}
          activeWorkflow={activePipelineWorkflow}
          onSelectWorkflow={(wfId) => {
            setSelectedPipelineWfId(wfId);
            setStepResults({});
            setExecutionTab('final_accordion');
          }}
          commandBuilders={integratedCommands}
          commandUserPresets={commandUserPresets}
          stepResults={stepResults}
          isExecuting={Boolean(executingWorkflowId)}
          onRunPipeline={async (startNodeId) => {
            if (activePipelineWorkflow) {
              await handleExecuteWorkflow(activePipelineWorkflow, undefined, startNodeId);
            }
          }}
          onInsertNode={handleInsertNodeIntoPipeline}
          onMoveNode={handleMovePipelineNode}
          onToggleNodeEnabled={handleTogglePipelineNodeEnabled}
          onDeleteNode={handleDeletePipelineNode}
          onOpenExecutionSlide={() => {
            setExecutionTab('final_accordion');
            setExecutionOpen(true);
          }}
          onInspectNodeResult={(stepKey) => {
            setExecutionTab(stepKey);
            setExecutionOpen(true);
          }}
        />

        {/* SLIDE EXÉCUTION SÉQUENTIELLE MULTI-ENDPOINTS (Visualisation des résultats pour les deux agents) */}
        <AgentExecutionResultsSlide
          open={executionOpen}
          onToggleOpen={setExecutionOpen}
          activeTab={executionTab}
          onChangeTab={setExecutionTab}
          isDark={isDark}
          userSession={userSession}
          workflows={allAvailablePipelineWorkflows}
          activeWorkflow={activePipelineWorkflow}
          stepResults={stepResults}
          isExecuting={Boolean(executingWorkflowId)}
          runningStepIndex={runningStepIndex}
          officeDocsCount={officeDocs.length}
          onRunPipeline={async () => {
            if (activePipelineWorkflow) {
              await handleExecuteWorkflow(activePipelineWorkflow);
            }
          }}
          onStopExecution={() => {
            cancelExecutionRef.current = true;
          }}
          onResetResults={() => {
            setStepResults({});
            setRunningStepIndex(null);
            setExecutionTab('final_accordion');
          }}
          onOpenOfficeDocs={() => setDocsOpen(true)}
        />

        {/* SLIDE RÉPERTOIRE OFFICE (Slide D réutilisé depuis le Workflow Builder Séquentiel) */}
        {!docsOpen ? (
          <aside className='w-11 shrink-0 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col items-center justify-between py-2.5 select-none'>
            <div className='flex flex-col items-center gap-3'>
              <button
                type='button'
                onClick={() => setDocsOpen(true)}
                title='Déplier Répertoire Office (Slide D)'
                className='w-7 h-7 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] flex items-center justify-center text-[var(--cp-text-primary)] cursor-pointer'
              >
                <ChevronLeft className='w-3.5 h-3.5' />
              </button>
              <FolderOpen className='w-4 h-4 text-[var(--cp-accent-bg)]' />
              <span
                className='text-[11px] font-semibold text-[var(--cp-text-secondary)] tracking-wide whitespace-nowrap'
                style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
              >
                Répertoire Office
              </span>
              <span className='w-6 h-6 rounded-full bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] text-[11px] font-mono font-bold tabular-nums flex items-center justify-center'>
                {officeDocs.length}
              </span>
            </div>
          </aside>
        ) : (
          <SlideMenuDDirectory
            workflowId={activeFocusWf?.id || 'default'}
            workflowName={activeFocusWf?.nom || 'Répertoire Office'}
            docs={officeDocs}
            executedResults={executedResultsForD}
            isGenerating={isGeneratingDocs}
            onGenerateMissingDocs={(nat) => void handleGenerateMissingDocs(nat)}
            onRegenerateDocFormat={(stepKey, nat) => void handleRegenerateDocFormat(stepKey, nat)}
            onDownloadDoc={downloadWorkflowOfficeDoc}
            onDeleteDoc={handleDeleteOfficeDoc}
            onClearWorkflowDocs={handleClearWorkflowDocs}
            onCollapse={() => setDocsOpen(false)}
          />
        )}

        {/* SLIDE WORKFLOW DOCUMENTAIRE (composant démo réutilisé depuis Slide E) */}
        {!workflowDocOpen ? (
          <aside className='w-11 shrink-0 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col items-center justify-between py-2.5 select-none'>
            <div className='flex flex-col items-center gap-3'>
              <button
                type='button'
                onClick={() => setWorkflowDocOpen(true)}
                title='Déplier Workflow documentaire'
                className='w-7 h-7 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] flex items-center justify-center text-[var(--cp-text-primary)] cursor-pointer'
              >
                <ChevronLeft className='w-3.5 h-3.5' />
              </button>
              <Workflow className='w-4 h-4 text-[var(--cp-accent-bg)]' />
              <span
                className='text-[11px] font-semibold text-[var(--cp-text-secondary)] tracking-wide whitespace-nowrap'
                style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
              >
                Workflow Documentaire
              </span>
            </div>
          </aside>
        ) : (
          <aside className='w-[360px] sm:w-[440px] shrink-0 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col min-h-0 overflow-hidden'>
            <div className='shrink-0 px-3.5 py-2.5 border-b border-[var(--cp-border-subtle)] flex items-center justify-between gap-2'>
              <div className='flex items-center gap-2 min-w-0'>
                <Workflow className='w-4 h-4 text-[var(--cp-accent-bg)] shrink-0' />
                <div className='min-w-0'>
                  <div className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>Workflow documentaire</div>
                  <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>Navigation &amp; Menu contextuel</div>
                </div>
              </div>
              <button
                type='button'
                onClick={() => setWorkflowDocOpen(false)}
                title='Replier Workflow documentaire'
                className='p-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)] cursor-pointer'
              >
                <PanelRightClose className='w-3.5 h-3.5' />
              </button>
            </div>
            <div className='flex-1 min-h-0 p-2 flex flex-col'>
              <WorkflowDocumentaireDemo defaultThemeId={isDark ? 'slide-menu-e' : 'blanc'} showDemoActionNotice={true} />
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};

export default AgentBuilderWorkspaceView;
