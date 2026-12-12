import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, ClipboardCheck, Copy, Download, FolderOpen, FolderTree, GitBranch, Layers, Loader2, PanelLeftClose, PanelRightClose, Play, Plus, RefreshCw, RotateCcw, Save, Search, Sliders, Square, Terminal, Trash2, Upload, Workflow, X, AlertCircle } from 'lucide-react';
import { clientApi, workflowApi } from '../api';
import type { ClientUser, StoredMessage } from '../types';
import type { ClientIntegratedCommand, SequentialNodeExecutionResult, SequentialNodeMode, SequentialNodeSourceKind, SequentialWorkflowDefinition, SequentialWorkflowNode, WorkflowCommandBuilderIdentification, WorkflowDataNodeConfig, WorkflowGeneratedOfficeDoc, WorkflowTreeNode } from '../types/clientWorkflow';
import type { ClientSessionConfig } from '../types/workflow';
import { cloneTreeNodeWithNewIds, generateCollaborativeReference, loadBuilderIdentification, nextWorkflowNodeId, saveBuilderIdentification } from '../utils/clientWorkflowEngine';
import { applyModeToSequentialNode, buildAggregatedSequentialAccordionContent, buildCumulativeJsonContext, buildSequentialCollaborativeExportPackage, buildSequentialWorkflowGlobalTree, createEmptySequentialWorkflow, createNodeFromAgentCatalog, createNodeFromCommandBuilder, createNodeFromCommandUser, createNodeFromSubSequential, ensureUniqueSequentialNodeIds, extractCommandTextFromTree, extractRawJsonValueFromExecutionResult, extractStructuredJsonFromExecutionResult, flattenSequentialExecutableSteps, loadSequentialWorkflowsLocal, parseSequentialCollaborativeImportPayload, saveSequentialWorkflowsLocal, SEQUENTIAL_NODE_MODE_OPTIONS, SEQUENTIAL_WORKFLOWS_UPDATED_EVENT, sequentialNodeToClientCommand, summarizeExecutionResultForContext, type PrecedingStepHistoryEntry } from '../utils/sequentialWorkflowEngine';
import { buildDataNodeSummaryValue, cloneDataConfig, WORKFLOW_DATA_CATALOG } from '../utils/workflowDataNodes';
import { downloadWorkflowOfficeDoc, generateOfficeDocFromExecutionResult, loadWorkflowOfficeDocsLocal, saveWorkflowOfficeDocsLocal, WORKFLOW_OFFICE_DOCS_UPDATED_EVENT } from '../utils/workflowOfficeGenerator';
import Case52AccordionRenderer, { type Case52AccordionPayload } from './Case52AccordionRenderer';
import CommandIntegrationTreeView from './CommandIntegrationTreeView';
import { DataNodeInspectorModal } from './DataNodeInspectorModal';
import { getPreintegratedCommandUsers, type CommandUserPreset } from './DemarrerMenu';
import ExecutionMarkdownMessage from './ExecutionMarkdownMessage';
import SlideMenuDDirectory from './SlideMenuDDirectory';
import { WorkflowDocumentaireDemo } from './workflow-demo';
import WorkflowDataIcon from './WorkflowDataIcon';
import WorkflowDataPalette from './WorkflowDataPalette';

export interface SequentialWorkflowBuilderViewProps {
  user: ClientUser;
  isDark: boolean;
  userSession?: ClientSessionConfig;
  integratedCommands: ClientIntegratedCommand[];
  requestedWorkflowId?: string | null;
  onGoToIntegration?: () => void;
  defaultSlideBOpen?: boolean;
  initialSeedWorkflowFactory?: () => SequentialWorkflowDefinition;
  externalNodeInsertRequest?: { nonce: number; nodes: SequentialWorkflowNode[] } | null;
  onSendResultsToReportDoc?: (payload: { workflowName: string; results: SequentialNodeExecutionResult[] }) => void;
}

type SlideCActiveTab = 'final_accordion' | string;
type SlideBTabTarget = 'global_tree' | string;

export const SequentialWorkflowBuilderView: React.FC<SequentialWorkflowBuilderViewProps> = ({
  user,
  isDark,
  userSession,
  integratedCommands,
  requestedWorkflowId,
  onGoToIntegration,
  defaultSlideBOpen = false,
  initialSeedWorkflowFactory,
  externalNodeInsertRequest,
  onSendResultsToReportDoc,
}) => {
  const commandUserPresets = useMemo<CommandUserPreset[]>(() => getPreintegratedCommandUsers(), []);

  const [sequentialWorkflows, setSequentialWorkflows] = useState<SequentialWorkflowDefinition[]>(() => {
    const local = loadSequentialWorkflowsLocal(user.id);
    if (initialSeedWorkflowFactory) {
      const seeded = initialSeedWorkflowFactory();
      if (!local.some((w) => w.id === seeded.id || w.nom === seeded.nom)) {
        return ensureUniqueSequentialNodeIds([seeded, ...local]);
      }
      return local;
    }
    if (local.length > 0) return local;
    return [createEmptySequentialWorkflow(0)];
  });
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string>(() => {
    const local = loadSequentialWorkflowsLocal(user.id);
    if (initialSeedWorkflowFactory) {
      const seeded = initialSeedWorkflowFactory();
      const match = local.find((w) => w.id === seeded.id || w.nom === seeded.nom);
      if (match) return match.id;
      return seeded.id;
    }
    return local[0]?.id || '';
  });
  const [builderId, setBuilderId] = useState<WorkflowCommandBuilderIdentification>(() => loadBuilderIdentification(user.id));

  // 5 Slide Menus open/collapse state (Slide A, B, C, D, E)
  const [slideAOpen, setSlideAOpen] = useState(true);
  const [slideBOpen, setSlideBOpen] = useState(defaultSlideBOpen);
  const [slideCOpen, setSlideCOpen] = useState(true);
  const [slideDOpen, setSlideDOpen] = useState(false);
  const [slideEOpen, setSlideEOpen] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedTreeTargetId, setSelectedTreeTargetId] = useState<string | null>(null);
  const [slideBTab, setSlideBTab] = useState<SlideBTabTarget>('global_tree');
  const [slideBSections, setSlideBSections] = useState({
    globalTree: true,
    nodeSettings: true,
    subflow: true,
    agentParams: true,
    treeView: true,
    commandPreview: true,
  });
  const toggleSlideBSection = useCallback((key: 'globalTree' | 'nodeSettings' | 'subflow' | 'agentParams' | 'treeView' | 'commandPreview') => {
    setSlideBSections((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);
  const [slideCTab, setSlideCTab] = useState<SlideCActiveTab>('final_accordion');
  const [agentInspectorOpen, setAgentInspectorOpen] = useState(false);

  // Slide Menu D : Generated Native Office Documents (.doc default + .xlsx)
  const [officeDocs, setOfficeDocs] = useState<WorkflowGeneratedOfficeDoc[]>(() => loadWorkflowOfficeDocsLocal(user.id));
  const [isGeneratingDocs, setIsGeneratingDocs] = useState(false);

  // Add Node Picker Modal state
  const [nodePickerOpen, setNodePickerOpen] = useState(false);
  const [nodePickerInsertAfterId, setNodePickerInsertAfterId] = useState<string | null>(null);
  const [nodePickerTab, setNodePickerTab] = useState<SequentialNodeSourceKind>('command_builder');
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerLogicielFilter, setPickerLogicielFilter] = useState<string>('all');

  // Execution state
  const [isExecuting, setIsExecuting] = useState(false);
  const [runningStepIndex, setRunningStepIndex] = useState<number | null>(null);
  const [stepResults, setStepResults] = useState<Record<string, SequentialNodeExecutionResult>>({});
  const [initialContextPrompt, setInitialContextPrompt] = useState('');
  const [customWebhookUrl, setCustomWebhookUrl] = useState('');
  const [showAdvancedExec, setShowAdvancedExec] = useState(false);

  // Save / Import / Export feedback
  const [saving, setSaving] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);

  const importFileRef = useRef<HTMLInputElement | null>(null);
  const actionsMenuRef = useRef<HTMLDivElement | null>(null);
  const cancelExecutionRef = useRef(false);

  useEffect(() => {
    if (!actionsMenuOpen) return;
    const handleClickOutside = (ev: MouseEvent) => {
      if (actionsMenuRef.current && !actionsMenuRef.current.contains(ev.target as Node)) {
        setActionsMenuOpen(false);
      }
    };
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setActionsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [actionsMenuOpen]);

  // Persist seeded workflow locally outside render if provided
  useEffect(() => {
    if (!initialSeedWorkflowFactory) return;
    const seeded = initialSeedWorkflowFactory();
    const local = loadSequentialWorkflowsLocal(user.id);
    if (!local.some((w) => w.id === seeded.id || w.nom === seeded.nom)) {
      const merged = ensureUniqueSequentialNodeIds([seeded, ...local]);
      saveSequentialWorkflowsLocal(user.id, merged);
    }
  }, [initialSeedWorkflowFactory, user.id]);

  // Sync sequential workflows & generated office docs from server/storage on mount/user switch
  useEffect(() => {
    setBuilderId(loadBuilderIdentification(user.id));
    setOfficeDocs(loadWorkflowOfficeDocsLocal(user.id));
    let cancelled = false;
    clientApi
      .getSequentialWorkflows()
      .then((res) => {
        if (cancelled) return;
        if (res.success && Array.isArray(res.sequentialWorkflows) && res.sequentialWorkflows.length > 0) {
          let deduped = ensureUniqueSequentialNodeIds(res.sequentialWorkflows);
          if (initialSeedWorkflowFactory) {
            const seeded = initialSeedWorkflowFactory();
            if (!deduped.some((w) => w.id === seeded.id || w.nom === seeded.nom)) {
              deduped = ensureUniqueSequentialNodeIds([seeded, ...deduped]);
            }
          }
          setSequentialWorkflows(deduped);
          saveSequentialWorkflowsLocal(user.id, deduped);
          setSelectedWorkflowId((prev) => (deduped.some((w) => w.id === prev) ? prev : deduped[0].id));
        }
      })
      .catch(() => undefined);

    const onUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ sequentialWorkflows?: SequentialWorkflowDefinition[] }>).detail;
      if (detail && Array.isArray(detail.sequentialWorkflows) && detail.sequentialWorkflows.length > 0) {
        setSequentialWorkflows(ensureUniqueSequentialNodeIds(detail.sequentialWorkflows));
      }
    };
    const onDocsUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ docs?: WorkflowGeneratedOfficeDoc[] }>).detail;
      if (detail && Array.isArray(detail.docs)) {
        setOfficeDocs(detail.docs);
      }
    };
    window.addEventListener(SEQUENTIAL_WORKFLOWS_UPDATED_EVENT, onUpdated);
    window.addEventListener(WORKFLOW_OFFICE_DOCS_UPDATED_EVENT, onDocsUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener(SEQUENTIAL_WORKFLOWS_UPDATED_EVENT, onUpdated);
      window.removeEventListener(WORKFLOW_OFFICE_DOCS_UPDATED_EVENT, onDocsUpdated);
    };
  }, [user.id]);

  // Select workflow requested from 04. Besoins or 12. Workflow Menu
  const lastRequestedWfIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!requestedWorkflowId || requestedWorkflowId === lastRequestedWfIdRef.current) return;
    if (sequentialWorkflows.some((w) => w.id === requestedWorkflowId)) {
      lastRequestedWfIdRef.current = requestedWorkflowId;
      setSelectedWorkflowId(requestedWorkflowId);
      setSelectedNodeId(null);
      setSlideBTab('global_tree');
      setStepResults({});
    }
  }, [requestedWorkflowId, sequentialWorkflows]);

  const lastExternalInsertNonceRef = useRef<number>(0);
  useEffect(() => {
    if (!externalNodeInsertRequest || externalNodeInsertRequest.nonce === lastExternalInsertNonceRef.current) return;
    lastExternalInsertNonceRef.current = externalNodeInsertRequest.nonce;
    if (!externalNodeInsertRequest.nodes || externalNodeInsertRequest.nodes.length === 0) return;

    const inserted = externalNodeInsertRequest.nodes;
    setSequentialWorkflows((prev) => {
      const targetId = prev.some((w) => w.id === selectedWorkflowId) ? selectedWorkflowId : prev[0]?.id;
      const next = ensureUniqueSequentialNodeIds(
        prev.map((w) => (w.id === targetId ? { ...w, nodes: [...w.nodes, ...inserted], updatedAt: Date.now() } : w))
      );
      saveSequentialWorkflowsLocal(user.id, next);
      return next;
    });
    const lastNode = inserted[inserted.length - 1];
    if (lastNode) {
      setSelectedNodeId(lastNode.id);
      setSlideBTab(lastNode.id);
      setSlideBOpen(true);
    }
    setFeedbackMsg(`${inserted.length} node(s) ajouté(s) au pipeline séquentiel depuis le Pipeline manuel.`);
  }, [externalNodeInsertRequest, selectedWorkflowId, user.id]);

  // Ensure selectedWorkflowId stays valid
  const activeWorkflow = useMemo<SequentialWorkflowDefinition>(() => {
    return sequentialWorkflows.find((w) => w.id === selectedWorkflowId) || sequentialWorkflows[0];
  }, [selectedWorkflowId, sequentialWorkflows]);

  useEffect(() => {
    if (activeWorkflow && selectedWorkflowId !== activeWorkflow.id) {
      setSelectedWorkflowId(activeWorkflow.id);
    }
  }, [activeWorkflow, selectedWorkflowId]);

  const updateActiveWorkflow = useCallback(
    (updater: (wf: SequentialWorkflowDefinition) => SequentialWorkflowDefinition) => {
      if (!activeWorkflow) return;
      setSequentialWorkflows((prev) => {
        const next = ensureUniqueSequentialNodeIds(prev.map((w) => (w.id === activeWorkflow.id ? { ...updater(w), updatedAt: Date.now() } : w)));
        saveSequentialWorkflowsLocal(user.id, next);
        return next;
      });
      setFeedbackMsg(null);
    },
    [activeWorkflow, user.id]
  );

  // Flattened executable steps (recursively resolves nested sequential subflows)
  const executableSteps = useMemo(() => {
    if (!activeWorkflow) return [];
    return flattenSequentialExecutableSteps(activeWorkflow, sequentialWorkflows);
  }, [activeWorkflow, sequentialWorkflows]);

  // Global TreeView of active sequential workflow
  const activeGlobalTree = useMemo<WorkflowTreeNode>(() => {
    if (!activeWorkflow) {
      return {
        id: 'empty_root',
        name: 'Workflow séquentiel',
        value: '',
        kind: 'root',
        checked: true,
        expanded: true,
        children: [],
      };
    }
    return buildSequentialWorkflowGlobalTree(activeWorkflow, sequentialWorkflows);
  }, [activeWorkflow, sequentialWorkflows]);

  const activeSelectedNode = useMemo<SequentialWorkflowNode | null>(() => {
    if (!activeWorkflow) return null;
    if (slideBTab !== 'global_tree') {
      const match = activeWorkflow.nodes.find((n) => n.id === slideBTab);
      if (match) return match;
    }
    if (selectedNodeId) {
      return activeWorkflow.nodes.find((n) => n.id === selectedNodeId) || null;
    }
    return activeWorkflow.nodes[0] || null;
  }, [activeWorkflow, selectedNodeId, slideBTab]);

  const precedingNodesForInspector = useMemo(() => {
    if (!activeWorkflow || !activeSelectedNode) return [];
    const idx = activeWorkflow.nodes.findIndex((n) => n.id === activeSelectedNode.id);
    if (idx <= 0) return [];
    return activeWorkflow.nodes.slice(0, idx).map((n, nIdx) => ({
      id: n.id,
      label: n.name,
      stepIndex: nIdx + 1,
    }));
  }, [activeSelectedNode, activeWorkflow]);

  // Nested sub-nodes if the selected node in Slide B is a sequential_subflow
  const nestedSubWorkflow = useMemo<SequentialWorkflowDefinition | null>(() => {
    if (!activeSelectedNode || activeSelectedNode.sourceKind !== 'sequential_subflow' || !activeSelectedNode.subSequentialWorkflowId) {
      return null;
    }
    return sequentialWorkflows.find((w) => w.id === activeSelectedNode.subSequentialWorkflowId) || null;
  }, [activeSelectedNode, sequentialWorkflows]);

  // Node status helper for Slide Menu A visual badges
  const getNodeRuntimeStatus = useCallback(
    (node: SequentialWorkflowNode): 'idle' | 'running' | 'success' | 'error' => {
      if (node.sourceKind === 'sequential_subflow') {
        const sub = sequentialWorkflows.find((w) => w.id === node.subSequentialWorkflowId);
        if (!sub || sub.nodes.length === 0) return 'idle';
        const subStatuses = sub.nodes.map((sn) => {
          const direct = stepResults[sn.id];
          if (direct) return direct.status;
          const matchingStep = executableSteps.find((s) => s.nodeId === sn.id);
          return (matchingStep ? stepResults[matchingStep.stepKey]?.status : undefined) || 'idle';
        });
        if (subStatuses.includes('running')) return 'running';
        if (subStatuses.includes('error')) return 'error';
        if (subStatuses.every((s) => s === 'success') && subStatuses.length > 0) return 'success';
        return 'idle';
      }
      return stepResults[node.id]?.status || 'idle';
    },
    [executableSteps, sequentialWorkflows, stepResults]
  );

  // Handlers for Workflow CRUD
  const handleCreateNewSequentialWorkflow = useCallback(() => {
    const created = createEmptySequentialWorkflow(sequentialWorkflows.length);
    setSequentialWorkflows((prev) => {
      const next = ensureUniqueSequentialNodeIds([...prev, created]);
      saveSequentialWorkflowsLocal(user.id, next);
      return next;
    });
    setSelectedWorkflowId(created.id);
    setSelectedNodeId(null);
    setSlideBTab('global_tree');
    setStepResults({});
    setFeedbackMsg(`Nouveau workflow séquentiel créé (${created.referenceCode}).`);
  }, [sequentialWorkflows.length, user.id]);

  const handleDeleteSequentialWorkflow = useCallback(() => {
    if (!activeWorkflow || sequentialWorkflows.length <= 1) return;
    setSequentialWorkflows((prev) => {
      const next = prev.filter((w) => w.id !== activeWorkflow.id);
      saveSequentialWorkflowsLocal(user.id, next);
      if (next[0]) setSelectedWorkflowId(next[0].id);
      return next;
    });
    setSelectedNodeId(null);
    setStepResults({});
    setFeedbackMsg('Workflow séquentiel supprimé.');
  }, [activeWorkflow, sequentialWorkflows.length, user.id]);

  const handleDuplicateSequentialWorkflow = useCallback(() => {
    if (!activeWorkflow) return;
    const ref = generateCollaborativeReference();
    const clonedNodes: SequentialWorkflowNode[] = activeWorkflow.nodes.map((n) => ({
      ...n,
      id: nextWorkflowNodeId('seq_node'),
      tree: n.tree ? cloneTreeNodeWithNewIds(n.tree) : n.tree,
      dataConfig: n.dataConfig ? cloneDataConfig(n.dataConfig) : undefined,
      availableModes: n.availableModes ? n.availableModes.map((m) => ({ ...m })) : undefined,
    }));
    const duplicated: SequentialWorkflowDefinition = {
      ...activeWorkflow,
      id: nextWorkflowNodeId('seq_wf'),
      nom: `${activeWorkflow.nom || 'Workflow séquentiel'} (copie)`,
      referenceCode: ref.reference,
      codeAlpha: ref.codeAlpha,
      codeNumerique: ref.codeNumerique,
      dateHeure: ref.dateHeure,
      nodes: clonedNodes,
      createdAt: ref.dateHeure,
      updatedAt: Date.now(),
      applied: false,
    };
    setSequentialWorkflows((prev) => {
      const idx = prev.findIndex((w) => w.id === activeWorkflow.id);
      const nextRaw = [...prev];
      if (idx >= 0) {
        nextRaw.splice(idx + 1, 0, duplicated);
      } else {
        nextRaw.push(duplicated);
      }
      const next = ensureUniqueSequentialNodeIds(nextRaw);
      saveSequentialWorkflowsLocal(user.id, next);
      return next;
    });
    setSelectedWorkflowId(duplicated.id);
    setSelectedNodeId(duplicated.nodes[0]?.id || null);
    setSlideBTab('global_tree');
    setStepResults({});
    setFeedbackMsg(`Workflow « ${activeWorkflow.nom} » dupliqué (${duplicated.referenceCode}).`);
  }, [activeWorkflow, user.id]);

  const handleRegenerateReference = useCallback(() => {
    const gen = generateCollaborativeReference();
    updateActiveWorkflow((wf) => ({
      ...wf,
      referenceCode: gen.reference,
      codeAlpha: gen.codeAlpha,
      codeNumerique: gen.codeNumerique,
      dateHeure: gen.dateHeure,
    }));
    setBuilderId((prev) => {
      const next = { ...prev, reference: gen.reference, codeAlpha: gen.codeAlpha, codeNumerique: gen.codeNumerique, dateHeure: gen.dateHeure };
      saveBuilderIdentification(user.id, next);
      return next;
    });
    setFeedbackMsg(`Référence unique mise à jour : ${gen.reference}`);
  }, [updateActiveWorkflow, user.id]);

  const handleSaveToServer = useCallback(async () => {
    setSaving(true);
    setErrorMsg(null);
    setFeedbackMsg(null);
    const stamped = sequentialWorkflows.map((w) => ({ ...w, applied: true, updatedAt: Date.now() }));
    setSequentialWorkflows(stamped);
    saveSequentialWorkflowsLocal(user.id, stamped);
    try {
      const res = await clientApi.saveSequentialWorkflows(stamped);
      if (res.success && Array.isArray(res.sequentialWorkflows)) {
        const deduped = ensureUniqueSequentialNodeIds(res.sequentialWorkflows);
        setSequentialWorkflows(deduped);
        saveSequentialWorkflowsLocal(user.id, deduped);
      }
      setFeedbackMsg(`${stamped.length} workflow(s) séquentiel(s) sauvegardé(s) et synchronisé(s) sur le serveur.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sauvegarde serveur indisponible — enregistré localement.');
    } finally {
      setSaving(false);
    }
  }, [sequentialWorkflows, user.id]);

  // JSON Export (Full Collection or Single) & Import
  const handleExportCollectionJson = useCallback(() => {
    const pkg = buildSequentialCollaborativeExportPackage(sequentialWorkflows, builderId);
    const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `workflow_sequentiel_collection_${builderId.reference}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedbackMsg(`Collection de ${sequentialWorkflows.length} workflow(s) séquentiel(s) exportée en JSON.`);
  }, [builderId, sequentialWorkflows]);

  const handleExportSingleJson = useCallback(() => {
    if (!activeWorkflow) return;
    const pkg = buildSequentialCollaborativeExportPackage([activeWorkflow], builderId);
    const slug = activeWorkflow.nom
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '_')
      .replace(/^_+|_+$/g, '');
    const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug || 'sequentiel'}_${activeWorkflow.referenceCode}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedbackMsg(`Workflow « ${activeWorkflow.nom} » exporté (${activeWorkflow.referenceCode}).`);
  }, [activeWorkflow, builderId]);

  const handleImportJsonFile = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      setErrorMsg(null);
      try {
        const text = await file.text();
        const { sequentialWorkflows: imported, identification } = parseSequentialCollaborativeImportPayload(text, sequentialWorkflows.length);
        if (identification) {
          setBuilderId((prev) => {
            const next = {
              nom: typeof identification.nom === 'string' && identification.nom.trim() ? identification.nom.trim() : prev.nom,
              reference: typeof identification.reference === 'string' && identification.reference.trim() ? identification.reference.trim() : prev.reference,
              codeAlpha: typeof identification.codeAlpha === 'string' && identification.codeAlpha.trim() ? identification.codeAlpha.trim() : prev.codeAlpha,
              codeNumerique: typeof identification.codeNumerique === 'string' && identification.codeNumerique.trim() ? identification.codeNumerique.trim() : prev.codeNumerique,
              dateHeure: typeof identification.dateHeure === 'string' && identification.dateHeure.trim() ? identification.dateHeure.trim() : prev.dateHeure,
            };
            saveBuilderIdentification(user.id, next);
            return next;
          });
        }

        let added = 0;
        let updated = 0;
        setSequentialWorkflows((prev) => {
          const next = [...prev];
          for (const imp of imported) {
            const idx = next.findIndex((w) => w.id === imp.id || (imp.referenceCode && w.referenceCode === imp.referenceCode));
            if (idx >= 0) {
              next[idx] = { ...imp, id: next[idx].id };
              updated += 1;
            } else {
              next.push(imp);
              added += 1;
            }
          }
          const deduped = ensureUniqueSequentialNodeIds(next);
          saveSequentialWorkflowsLocal(user.id, deduped);
          return deduped;
        });

        if (imported[0]) {
          setSelectedWorkflowId(imported[0].id);
          setSelectedNodeId(imported[0].nodes[0]?.id || null);
        }
        setFeedbackMsg(`${imported.length} workflow(s) séquentiel(s) importé(s) (${added} ajouté(s), ${updated} mis à jour).`);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Impossible d’importer le fichier JSON séquentiel.');
      }
    },
    [sequentialWorkflows.length, user.id]
  );

  // Node CRUD inside Active Sequential Workflow
  const insertNodeIntoActive = useCallback(
    (newNode: SequentialWorkflowNode, afterNodeId: string | null) => {
      updateActiveWorkflow((wf) => {
        const nextNodes = [...wf.nodes];
        if (afterNodeId) {
          const idx = nextNodes.findIndex((n) => n.id === afterNodeId);
          if (idx >= 0) {
            nextNodes.splice(idx + 1, 0, newNode);
          } else {
            nextNodes.push(newNode);
          }
        } else {
          nextNodes.push(newNode);
        }
        return { ...wf, nodes: nextNodes };
      });
      setSelectedNodeId(newNode.id);
      setSlideBTab(newNode.id);
      setSlideBOpen(true);
      setNodePickerOpen(false);
    },
    [updateActiveWorkflow]
  );

  const handleOpenPicker = useCallback((afterId: string | null, defaultTab: SequentialNodeSourceKind = 'command_builder') => {
    setNodePickerInsertAfterId(afterId);
    setNodePickerTab(defaultTab);
    setPickerSearch('');
    setNodePickerOpen(true);
  }, []);

  const handleMoveNode = useCallback(
    (nodeId: string, dir: 'up' | 'down') => {
      updateActiveWorkflow((wf) => {
        const idx = wf.nodes.findIndex((n) => n.id === nodeId);
        if (idx < 0) return wf;
        const swapIdx = dir === 'up' ? idx - 1 : idx + 1;
        if (swapIdx < 0 || swapIdx >= wf.nodes.length) return wf;
        const copy = [...wf.nodes];
        const tmp = copy[idx];
        copy[idx] = copy[swapIdx];
        copy[swapIdx] = tmp;
        return { ...wf, nodes: copy };
      });
    },
    [updateActiveWorkflow]
  );

  const handleDuplicateNode = useCallback(
    (node: SequentialWorkflowNode) => {
      const basePrefix = node.id.replace(/_copy_[a-z0-9_]+$/i, '');
      const cloned: SequentialWorkflowNode = {
        ...node,
        id: nextWorkflowNodeId(`${basePrefix}_copy`),
        name: `${node.name} (copie)`,
        tree: node.tree ? cloneTreeNodeWithNewIds(node.tree) : node.tree,
      };
      insertNodeIntoActive(cloned, node.id);
    },
    [insertNodeIntoActive]
  );

  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      updateActiveWorkflow((wf) => ({
        ...wf,
        nodes: wf.nodes.filter((n) => n.id !== nodeId),
      }));
      if (selectedNodeId === nodeId) {
        setSelectedNodeId(null);
        setSlideBTab('global_tree');
      }
    },
    [selectedNodeId, updateActiveWorkflow]
  );

  const handleUpdateNodeTree = useCallback(
    (nodeId: string, nextTree: WorkflowTreeNode) => {
      const findPrimaryDataConfig = (tNode: WorkflowTreeNode): WorkflowDataNodeConfig | undefined => {
        if (tNode.kind === 'data_node' && tNode.dataConfig) {
          return cloneDataConfig(tNode.dataConfig);
        }
        for (const child of tNode.children || []) {
          const found = findPrimaryDataConfig(child);
          if (found) return found;
        }
        return undefined;
      };

      updateActiveWorkflow((wf) => ({
        ...wf,
        nodes: wf.nodes.map((n) => {
          if (n.id !== nodeId) return n;
          const syncedDataConfig = n.sourceKind === 'agent_node' ? findPrimaryDataConfig(nextTree) || n.dataConfig : n.dataConfig;
          return {
            ...n,
            tree: nextTree,
            dataConfig: syncedDataConfig,
            commandText: extractCommandTextFromTree(nextTree, false),
          };
        }),
      }));
    },
    [updateActiveWorkflow]
  );

  const handleChangeNodeMode = useCallback(
    (nodeId: string, nextMode: SequentialNodeMode) => {
      updateActiveWorkflow((wf) => ({
        ...wf,
        nodes: wf.nodes.map((n) => (n.id === nodeId ? applyModeToSequentialNode(n, nextMode) : n)),
      }));
    },
    [updateActiveWorkflow]
  );

  const handleUpdateAgentDataConfig = useCallback(
    (nodeId: string, nextConfig: WorkflowDataNodeConfig) => {
      const cloned = cloneDataConfig(nextConfig);
      if (!cloned) return;
      const patchDataNodeInTree = (tNode: WorkflowTreeNode): WorkflowTreeNode => ({
        ...tNode,
        value: tNode.kind === 'data_node' ? buildDataNodeSummaryValue(cloned) : tNode.value,
        dataConfig: tNode.kind === 'data_node' ? cloned : tNode.dataConfig,
        children: (tNode.children || []).map(patchDataNodeInTree),
      });

      updateActiveWorkflow((wf) => ({
        ...wf,
        nodes: wf.nodes.map((n) => {
          if (n.id !== nodeId) return n;
          const nextTree = patchDataNodeInTree(n.tree);
          return {
            ...n,
            dataConfig: cloned,
            tree: nextTree,
            commandText: extractCommandTextFromTree(nextTree, false),
          };
        }),
      }));
    },
    [updateActiveWorkflow]
  );

  const upsertOfficeDocForResult = useCallback(
    async (resObj: SequentialNodeExecutionResult, overrideNature?: 'word-report' | 'word-tables' | 'excel', agentCatalogId?: string) => {
      if (!activeWorkflow) return;
      try {
        const generated = await generateOfficeDocFromExecutionResult({
          workflowId: activeWorkflow.id,
          workflowName: activeWorkflow.nom,
          result: resObj,
          clientName: userSession?.client || 'E-audit Client',
          userSignature: userSession?.userSignature || '',
          overrideNature,
          designMode: 'with-design',
          agentCatalogId,
        });
        setOfficeDocs((prev) => {
          const filtered = prev.filter((d) => !(d.workflowId === generated.workflowId && d.stepKey === generated.stepKey && d.stepNature === generated.stepNature));
          const next = [generated, ...filtered];
          saveWorkflowOfficeDocsLocal(user.id, next);
          return next;
        });
      } catch {
        // Non-blocking Office doc generation error
      }
    },
    [activeWorkflow, user.id, userSession?.client, userSession?.userSignature]
  );

  const handleGenerateMissingDocs = useCallback(
    async (overrideNature?: 'word-report' | 'word-tables' | 'excel') => {
      if (!activeWorkflow || isGeneratingDocs) return;
      const resultsList = executableSteps.map((s) => stepResults[s.stepKey]).filter((r): r is SequentialNodeExecutionResult => Boolean(r) && r.status === 'success' && Boolean(r.content?.trim()));
      if (resultsList.length === 0) return;

      setIsGeneratingDocs(true);
      try {
        for (const r of resultsList) {
          const matchingNode = activeWorkflow.nodes.find((n) => n.id === r.nodeId);
          await upsertOfficeDocForResult(r, overrideNature, matchingNode?.agentCatalogId);
        }
        setFeedbackMsg(`${resultsList.length} document(s) Office (${overrideNature === 'excel' ? '.xlsx' : '.doc'}) généré(s) dans Slide Menu D.`);
      } finally {
        setIsGeneratingDocs(false);
      }
    },
    [activeWorkflow, executableSteps, isGeneratingDocs, stepResults, upsertOfficeDocForResult]
  );

  const handleRegenerateDocFormat = useCallback(
    async (stepKey: string, targetNature: 'word-report' | 'word-tables' | 'excel') => {
      if (!activeWorkflow) return;
      const resObj = stepResults[stepKey];
      if (!resObj || resObj.status !== 'success') {
        setErrorMsg('Ré-exécutez cette étape pour convertir son format Office.');
        return;
      }
      setIsGeneratingDocs(true);
      try {
        const matchingNode = activeWorkflow.nodes.find((n) => n.id === resObj.nodeId);
        await upsertOfficeDocForResult(resObj, targetNature, matchingNode?.agentCatalogId);
        setFeedbackMsg(`Livrable « ${resObj.label} » converti (${targetNature === 'excel' ? '.xlsx' : '.doc'}).`);
      } finally {
        setIsGeneratingDocs(false);
      }
    },
    [activeWorkflow, stepResults, upsertOfficeDocForResult]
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
    if (!activeWorkflow) return;
    setOfficeDocs((prev) => {
      const next = prev.filter((d) => d.workflowId !== activeWorkflow.id);
      saveWorkflowOfficeDocsLocal(user.id, next);
      return next;
    });
  }, [activeWorkflow, user.id]);

  const handleSelectNodeInSlideA = useCallback((node: SequentialWorkflowNode) => {
    setSelectedNodeId(node.id);
    setSlideBTab(node.id);
    setSlideBOpen(true);
  }, []);

  // Sequential Execution via general server.ts endpoint (/api/workflow/execute-node -> 53-case switch router)
  const handleRunSequence = useCallback(
    async (startFromNodeId?: string) => {
      if (!activeWorkflow || isExecuting) return;
      if (executableSteps.length === 0) {
        setErrorMsg('Ajoutez au moins un node actif dans le pipeline séquentiel avant d’exécuter.');
        return;
      }

      cancelExecutionRef.current = false;
      setIsExecuting(true);
      setErrorMsg(null);
      setFeedbackMsg(null);

      let startIdx = 0;
      if (startFromNodeId) {
        const found = executableSteps.findIndex((s) => s.nodeId === startFromNodeId);
        if (found >= 0) startIdx = found;
      }

      const initialResults: Record<string, SequentialNodeExecutionResult> = startIdx > 0 ? { ...stepResults } : {};
      for (let i = startIdx; i < executableSteps.length; i += 1) {
        const step = executableSteps[i];
        initialResults[step.stepKey] = {
          stepKey: step.stepKey,
          nodeId: step.nodeId,
          stepIndex: step.stepIndex,
          label: step.label,
          sourceKind: step.sourceKind,
          mode: step.mode,
          status: 'idle',
          commandSent: step.commandText,
          startedAt: Date.now(),
        };
      }
      setStepResults(initialResults);
      setSlideCTab('final_accordion');

      let previousSummary = initialContextPrompt.trim();
      let previousStepJson = '';
      let previousRawJson: unknown = undefined;
      const stepHistory: PrecedingStepHistoryEntry[] = [];

      if (startIdx > 0) {
        for (let h = 0; h < startIdx; h += 1) {
          const histStep = executableSteps[h];
          const histRes = histStep ? stepResults[histStep.stepKey] : undefined;
          if (histRes?.status === 'success') {
            const histRawJson = histRes.rawJson !== undefined ? histRes.rawJson : extractRawJsonValueFromExecutionResult(histRes.content, histRes.metadata, histStep.label);
            const histSummary = summarizeExecutionResultForContext(histRes.content);
            stepHistory.push({
              stepKey: histStep.stepKey,
              nodeId: histStep.nodeId,
              stepIndex: histStep.stepIndex,
              label: histStep.label,
              json: histRawJson,
              markdownSummary: histSummary,
            });
            previousSummary = histSummary;
            previousStepJson = extractStructuredJsonFromExecutionResult(histRes.content, histRes.metadata, histStep.label);
            previousRawJson = histRawJson;
          }
        }
      }
      let hadError = false;

      for (let i = startIdx; i < executableSteps.length; i += 1) {
        if (cancelExecutionRef.current) break;
        const step = executableSteps[i];
        setRunningStepIndex(step.stepIndex);

        const matchingNode = activeWorkflow.nodes.find((n) => n.id === step.nodeId);
        const catalogId = step.agentCatalogId || matchingNode?.agentCatalogId;
        const isJsonAwareNode = catalogId === 'node_agent_skill_office' || catalogId === 'node_code_js' || catalogId === 'node_agent_dashboard' || catalogId === 'node_dossier_partage' || catalogId === 'node_http_request';

        let stepPreviousJson: unknown = step.waitPreviousContext ? previousRawJson : undefined;
        let prevContextForStep = '';

        if (catalogId === 'node_contexte_data') {
          const modeVal = (matchingNode?.dataConfig?.variables.find((v) => v.key === 'Mode_cumul')?.value || '').toLowerCase();
          const idsFromVar = (matchingNode?.dataConfig?.variables.find((v) => v.key === 'Noeuds_selectionnes')?.value || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          const includeAll = matchingNode?.dataConfig?.includeAllPrecedingNodes !== undefined ? matchingNode.dataConfig.includeAllPrecedingNodes : !modeVal.includes('sélection') && !modeVal.includes('selection');
          const selectedNodeIds = matchingNode?.dataConfig?.selectedSourceNodeIds && matchingNode.dataConfig.selectedSourceNodeIds.length > 0 ? matchingNode.dataConfig.selectedSourceNodeIds : idsFromVar;
          const wrapperKey = (matchingNode?.dataConfig?.variables.find((v) => v.key === 'Cle_enveloppe')?.value || 'cumulativeSteps').trim() || 'cumulativeSteps';

          const cumulativePayload = buildCumulativeJsonContext(stepHistory, {
            includeAll,
            selectedNodeIds,
            wrapperKey,
          });
          stepPreviousJson = cumulativePayload;
          prevContextForStep = JSON.stringify(cumulativePayload, null, 2);
        } else {
          const rawPrevPayload = isJsonAwareNode ? previousStepJson || previousSummary : previousSummary;
          prevContextForStep = step.waitPreviousContext && rawPrevPayload ? rawPrevPayload : '';
        }

        const previewCommand = prevContextForStep ? `${step.commandText}\n[Contexte étape précédente] = ${prevContextForStep}` : step.commandText;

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
            commandSent: previewCommand,
            startedAt: Date.now(),
          },
        }));

        try {
          const response = await workflowApi.executeNode({
            nodeId: step.nodeId,
            nodeName: step.label,
            sourceKind: step.sourceKind,
            agentCatalogId: catalogId,
            mode: step.mode,
            commandText: step.commandText,
            previousContext: prevContextForStep || undefined,
            previousJson: stepPreviousJson,
            attachments: step.attachments.length > 0 ? step.attachments : undefined,
            softwareId: step.softwareId,
            baseUrl: customWebhookUrl.trim() || undefined,
          });

          const rawContent = (response.content || '').trim();
          const isWorkflowErr = response.metadata?.format === 'error' || response.metadata?.format === 'subscription_required' || response.metadata?.format === 'subscription_blocked';
          const stepRawJson = response.metadata?.rawN8nJson !== undefined && response.metadata?.rawN8nJson !== null ? response.metadata.rawN8nJson : extractRawJsonValueFromExecutionResult(rawContent, response.metadata, step.label);

          const finishedResult: SequentialNodeExecutionResult = {
            stepKey: step.stepKey,
            nodeId: step.nodeId,
            stepIndex: step.stepIndex,
            label: step.label,
            sourceKind: step.sourceKind,
            mode: step.mode,
            status: isWorkflowErr ? 'error' : 'success',
            commandSent: (typeof response.metadata?.routedCommand === 'string' && response.metadata.routedCommand) || response.routedCommand || previewCommand,
            startedAt: Date.now(),
            finishedAt: Date.now(),
            caseName: typeof response.metadata?.caseName === 'string' ? response.metadata.caseName : undefined,
            routeKey: typeof response.metadata?.routeKey === 'string' ? response.metadata.routeKey : undefined,
            endpoint: typeof response.metadata?.endpoint === 'string' ? response.metadata.endpoint : undefined,
            content: rawContent,
            rawJson: stepRawJson,
            error: isWorkflowErr ? (typeof response.metadata?.error === 'string' ? response.metadata.error : 'Exécution bloquée ou en erreur') : undefined,
            metadata: response.metadata,
          };

          setStepResults((prev) => ({
            ...prev,
            [step.stepKey]: {
              ...finishedResult,
              startedAt: prev[step.stepKey]?.startedAt || finishedResult.startedAt,
            },
          }));

          if (!isWorkflowErr && (rawContent || stepRawJson !== null)) {
            previousSummary = summarizeExecutionResultForContext(rawContent);
            previousStepJson = extractStructuredJsonFromExecutionResult(rawContent, response.metadata, step.label);
            previousRawJson = stepRawJson;
            stepHistory.push({
              stepKey: step.stepKey,
              nodeId: step.nodeId,
              stepIndex: step.stepIndex,
              label: step.label,
              json: stepRawJson,
              markdownSummary: previousSummary,
            });
            let overrideOfficeNature: 'word-report' | 'word-tables' | 'excel' | undefined;
            if (matchingNode?.agentCatalogId === 'node_agent_skill_office') {
              const skillChoice = (matchingNode.dataConfig?.variables.find((v) => v.key === 'Skill_office_anthropic')?.value || '').toLowerCase();
              const hasExcelAttachment = step.attachments.some((a) => a.type === 'excel' || /\.(xlsx?|xlsm|xlsb|csv)$/i.test(a.name || ''));
              if (skillChoice.startsWith('xlsx') || (skillChoice.startsWith('auto') && hasExcelAttachment)) {
                overrideOfficeNature = 'excel';
              }
            }
            void upsertOfficeDocForResult(finishedResult, overrideOfficeNature, matchingNode?.agentCatalogId);
          }
          if (isWorkflowErr) hadError = true;
        } catch (err) {
          hadError = true;
          const errMessage = err instanceof Error ? err.message : 'Erreur d’exécution serveur';
          setStepResults((prev) => ({
            ...prev,
            [step.stepKey]: {
              stepKey: step.stepKey,
              nodeId: step.nodeId,
              stepIndex: step.stepIndex,
              label: step.label,
              sourceKind: step.sourceKind,
              mode: step.mode,
              status: 'error',
              commandSent: previewCommand,
              startedAt: prev[step.stepKey]?.startedAt || Date.now(),
              finishedAt: Date.now(),
              error: errMessage,
              content: '',
            },
          }));
        }
      }

      setRunningStepIndex(null);
      setIsExecuting(false);
      if (cancelExecutionRef.current) {
        setFeedbackMsg('Exécution séquentielle interrompue par l’utilisateur.');
      } else if (hadError) {
        setFeedbackMsg('Exécution séquentielle terminée avec des avertissements. Consultez chaque onglet node.');
      } else {
        setFeedbackMsg(`Exécution séquentielle complète réussie (${executableSteps.length - startIdx} étape(s)) — livrables .doc modélisés dans Slide Menu D.`);
      }
    },
    [activeWorkflow, customWebhookUrl, executableSteps, initialContextPrompt, isExecuting, stepResults, upsertOfficeDocForResult]
  );

  const handleStopSequence = useCallback(() => {
    cancelExecutionRef.current = true;
  }, []);

  const handleResetResults = useCallback(() => {
    setStepResults({});
    setRunningStepIndex(null);
    setSlideCTab('final_accordion');
    setFeedbackMsg(null);
    setErrorMsg(null);
  }, []);

  // Aggregated Final Accordion Payload for Slide Menu C
  const aggregatedAccordionPayload = useMemo<Case52AccordionPayload | null>(() => {
    const orderedResults = executableSteps.map((s) => stepResults[s.stepKey]).filter((r): r is SequentialNodeExecutionResult => Boolean(r) && r.status !== 'idle');

    if (orderedResults.length === 0) return null;
    const rawAccordion = buildAggregatedSequentialAccordionContent(activeWorkflow?.nom || 'Workflow séquentiel', orderedResults);
    try {
      return JSON.parse(rawAccordion.slice('__CASE52_ACCORDION__'.length)) as Case52AccordionPayload;
    } catch {
      return null;
    }
  }, [activeWorkflow?.nom, executableSteps, stepResults]);

  // Filtered items inside Node Picker Modal
  const availableLogiciels = useMemo(() => {
    return Array.from(new Set(commandUserPresets.map((p) => p.logicielLabel)));
  }, [commandUserPresets]);

  const filteredCommandBuilders = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return integratedCommands;
    return integratedCommands.filter((c) => c.etapeName.toLowerCase().includes(q) || c.categoryName.toLowerCase().includes(q) || (c.activite || '').toLowerCase().includes(q) || c.referenceCode.toLowerCase().includes(q));
  }, [integratedCommands, pickerSearch]);

  const filteredCommandUsers = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return commandUserPresets.filter((p) => {
      if (pickerLogicielFilter !== 'all' && p.logicielLabel !== pickerLogicielFilter) return false;
      if (!q) return true;
      return p.label.toLowerCase().includes(q) || p.logicielLabel.toLowerCase().includes(q) || p.phaseLabel.toLowerCase().includes(q) || (p.cycleLabel || '').toLowerCase().includes(q) || p.referenceCode.toLowerCase().includes(q);
    });
  }, [commandUserPresets, pickerLogicielFilter, pickerSearch]);

  const filteredSubWorkflows = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return sequentialWorkflows.filter((w) => {
      if (!activeWorkflow || w.id === activeWorkflow.id) return false;
      if (!q) return true;
      return w.nom.toLowerCase().includes(q) || w.referenceCode.toLowerCase().includes(q);
    });
  }, [activeWorkflow, pickerSearch, sequentialWorkflows]);

  const pipelineAgentCatalogItems = useMemo(() => {
    return WORKFLOW_DATA_CATALOG.filter((item) => item.availableInPipelineA);
  }, []);

  const filteredAgentNodes = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return pipelineAgentCatalogItems;
    return pipelineAgentCatalogItems.filter((item) => item.shortLabel.toLowerCase().includes(q) || item.name.toLowerCase().includes(q) || item.description.toLowerCase().includes(q));
  }, [pickerSearch, pipelineAgentCatalogItems]);

  const activeWorkflowOfficeDocsCount = useMemo(() => {
    if (!activeWorkflow) return officeDocs.length;
    return officeDocs.filter((d) => d.workflowId === activeWorkflow.id).length;
  }, [activeWorkflow, officeDocs]);

  const completedCount = useMemo(() => executableSteps.filter((s) => stepResults[s.stepKey]?.status === 'success').length, [executableSteps, stepResults]);

  const selectedSlideCResult = useMemo(() => {
    if (slideCTab === 'final_accordion') return null;
    return stepResults[slideCTab] || null;
  }, [slideCTab, stepResults]);

  const selectedSlideCCase52 = useMemo<Case52AccordionPayload | null>(() => {
    const content = selectedSlideCResult?.content || '';
    if (!content.startsWith('__CASE52_ACCORDION__')) return null;
    try {
      return JSON.parse(content.slice('__CASE52_ACCORDION__'.length)) as Case52AccordionPayload;
    } catch {
      return null;
    }
  }, [selectedSlideCResult]);

  return (
    <div className='flex-1 flex flex-col min-h-0 overflow-hidden bg-[var(--cp-canvas-bg)]'>
      <input ref={importFileRef} type='file' accept='.json,application/json' onChange={(e) => void handleImportJsonFile(e)} className='hidden' />

      {/* TOP WORKSPACE TOOLBAR (Single-line: Selector + Nouveau + Identity + Actions Menu + Save) */}
      <div className='shrink-0 border-b border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-3 sm:px-5 py-2 space-y-2'>
        <div className='flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 min-w-0'>
          <div className='flex flex-wrap lg:flex-nowrap items-center gap-1.5 min-w-0 flex-1'>
            <div className='inline-flex items-center gap-1.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-2.5 py-1.5 shrink-0'>
              <Workflow className='w-3.5 h-3.5 text-[var(--cp-accent-bg)] shrink-0' />
              <select
                aria-label='Sélectionner un workflow séquentiel'
                value={activeWorkflow?.id || ''}
                onChange={(e) => {
                  setSelectedWorkflowId(e.target.value);
                  setSelectedNodeId(null);
                  setSlideBTab('global_tree');
                  setStepResults({});
                }}
                className='bg-transparent text-xs font-semibold text-[var(--cp-text-primary)] focus:outline-none cursor-pointer max-w-[160px] xl:max-w-[200px]'
              >
                {sequentialWorkflows.map((wf, idx) => (
                  <option key={wf.id} value={wf.id} className='bg-[var(--cp-surface-bg)] text-[var(--cp-text-primary)]'>
                    {idx + 1}. {wf.nom} ({wf.referenceCode})
                  </option>
                ))}
              </select>
            </div>

            <button type='button' onClick={handleCreateNewSequentialWorkflow} className='inline-flex items-center gap-1 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] px-2.5 py-1.5 text-xs font-medium text-[var(--cp-text-primary)] cursor-pointer whitespace-nowrap shrink-0'>
              <Plus className='w-3.5 h-3.5' />
              <span>Nouveau</span>
            </button>

            {activeWorkflow && (
              <>
                <input
                  type='text'
                  aria-label='Nom du workflow séquentiel'
                  value={activeWorkflow.nom}
                  onChange={(e) => updateActiveWorkflow((wf) => ({ ...wf, nom: e.target.value }))}
                  placeholder='Nom du workflow séquentiel'
                  className='min-w-[120px] flex-1 max-w-[220px] rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]'
                />

                <div className='flex items-center gap-1 shrink-0'>
                  <input
                    type='text'
                    readOnly
                    aria-label='Référence collaborative unique'
                    value={activeWorkflow.referenceCode}
                    title={`Référence collaborative unique (${activeWorkflow.dateHeure})`}
                    className='w-[172px] xl:w-[194px] rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[var(--cp-accent-bg)] tabular-nums focus:outline-none'
                  />
                  <button type='button' onClick={handleRegenerateReference} title='Régénérer une référence unique' className='shrink-0 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] p-1.5 text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
                    <RefreshCw className='w-3.5 h-3.5' />
                  </button>
                </div>

                <span className='hidden 2xl:inline font-mono text-[11px] text-[var(--cp-text-muted)] tabular-nums whitespace-nowrap shrink-0'>{activeWorkflow.dateHeure}</span>

                <span className='hidden xl:inline text-[11px] text-[var(--cp-text-muted)] tabular-nums whitespace-nowrap shrink-0'>
                  {activeWorkflow.nodes.length} node(s) · {executableSteps.length} étape(s) active(s)
                </span>

                <button
                  type='button'
                  onClick={() => {
                    const isValid = activeWorkflow.validationStatus === 'valide' || activeWorkflow.applied;
                    const nextStatus = isValid ? 'en_attente_validation' : 'valide';
                    updateActiveWorkflow((wf) => ({
                      ...wf,
                      applied: !isValid,
                      validationStatus: nextStatus,
                      nodes: wf.nodes.map((n) => ({
                        ...n,
                        validationStatus: !isValid ? 'valide' : n.validationStatus || 'en_attente_validation',
                      })),
                    }));
                  }}
                  title={activeWorkflow.validationStatus === 'valide' || activeWorkflow.applied ? 'Workflow validé (actif dans Démarrer & Menu). Cliquer pour repasser en attente.' : 'Cliquer pour valider et activer ce workflow.'}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10.5px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${activeWorkflow.validationStatus === 'valide' || activeWorkflow.applied ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/35'}`}
                >
                  <CheckCircle2 className='w-3 h-3' />
                  <span>{activeWorkflow.validationStatus === 'valide' || activeWorkflow.applied ? 'Validé · Actif' : 'En attente'}</span>
                </button>
              </>
            )}
          </div>

          <div className='flex items-center gap-1.5 shrink-0'>
            <div ref={actionsMenuRef} className='relative'>
              <button
                type='button'
                aria-haspopup='menu'
                aria-expanded={actionsMenuOpen}
                onClick={() => setActionsMenuOpen((prev) => !prev)}
                className='inline-flex items-center gap-1.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] px-2.5 py-1.5 text-xs font-medium text-[var(--cp-text-primary)] cursor-pointer whitespace-nowrap'
              >
                <span>Actions</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${actionsMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {actionsMenuOpen && (
                <div role='menu' aria-label='Actions du workflow séquentiel' className='absolute right-0 top-full mt-1.5 w-56 rounded-2xl cp-popover py-1.5 z-50 shadow-xl'>
                  <button
                    type='button'
                    role='menuitem'
                    onClick={() => {
                      setActionsMenuOpen(false);
                      importFileRef.current?.click();
                    }}
                    className='w-full px-3.5 py-2 text-left text-xs flex items-center gap-2.5 text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'
                  >
                    <Upload className='w-3.5 h-3.5 text-[var(--cp-text-secondary)] shrink-0' />
                    <span>Importer JSON</span>
                  </button>

                  <button
                    type='button'
                    role='menuitem'
                    disabled={!activeWorkflow}
                    onClick={() => {
                      setActionsMenuOpen(false);
                      handleExportSingleJson();
                    }}
                    className='w-full px-3.5 py-2 text-left text-xs flex items-center gap-2.5 text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed'
                  >
                    <Download className='w-3.5 h-3.5 text-[var(--cp-text-secondary)] shrink-0' />
                    <span>Exporter workflow</span>
                  </button>

                  <button
                    type='button'
                    role='menuitem'
                    disabled={sequentialWorkflows.length === 0}
                    onClick={() => {
                      setActionsMenuOpen(false);
                      handleExportCollectionJson();
                    }}
                    className='w-full px-3.5 py-2 text-left text-xs flex items-center gap-2.5 text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed'
                  >
                    <Layers className='w-3.5 h-3.5 text-[var(--cp-text-secondary)] shrink-0' />
                    <span>Exporter collection ({sequentialWorkflows.length})</span>
                  </button>

                  <div className='my-1 border-t border-[var(--cp-border-subtle)]' />

                  <button
                    type='button'
                    role='menuitem'
                    disabled={!activeWorkflow}
                    onClick={() => {
                      setActionsMenuOpen(false);
                      handleDuplicateSequentialWorkflow();
                    }}
                    className='w-full px-3.5 py-2 text-left text-xs flex items-center gap-2.5 text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed'
                  >
                    <Copy className='w-3.5 h-3.5 text-[var(--cp-text-secondary)] shrink-0' />
                    <span>Dupliquer</span>
                  </button>

                  <button
                    type='button'
                    role='menuitem'
                    disabled={!activeWorkflow || sequentialWorkflows.length <= 1}
                    onClick={() => {
                      setActionsMenuOpen(false);
                      handleDeleteSequentialWorkflow();
                    }}
                    className='w-full px-3.5 py-2 text-left text-xs flex items-center gap-2.5 text-red-500 hover:bg-red-500/10 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed'
                  >
                    <Trash2 className='w-3.5 h-3.5 shrink-0' />
                    <span>Supprimer</span>
                  </button>
                </div>
              )}
            </div>

            <button type='button' onClick={() => void handleSaveToServer()} disabled={saving} className='inline-flex items-center gap-1.5 rounded-xl cp-accent-btn px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50'>
              <Save className='w-3.5 h-3.5' />
              <span>{saving ? 'Sauvegarde…' : 'Enregistrer'}</span>
            </button>
          </div>
        </div>

        {(feedbackMsg || errorMsg) && (
          <div className='flex flex-wrap items-center justify-between gap-2'>
            {feedbackMsg && <div className='text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-lg px-3 py-1.5 flex-1'>{feedbackMsg}</div>}
            {errorMsg && <div className='text-xs font-medium text-red-600 dark:text-red-300 bg-red-500/10 border border-red-500/25 rounded-lg px-3 py-1.5 flex-1'>{errorMsg}</div>}
          </div>
        )}
      </div>

      {/* 5 SLIDE MENUS WORKSPACE (Slide A · Slide B · Slide C · Slide D · Slide E) */}
      <div className='flex-1 flex min-h-0 overflow-x-auto overflow-y-hidden p-2.5 sm:p-3 gap-2.5'>
        {/* ═══ SLIDE MENU A : PIPELINE VERTICAL MAKE / N8N ═══ */}
        {!slideAOpen ? (
          <aside className='w-11 shrink-0 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col items-center justify-between py-2.5 select-none'>
            <div className='flex flex-col items-center gap-3'>
              <button type='button' onClick={() => setSlideAOpen(true)} title='Déplier Slide Menu A (Pipeline séquentiel)' className='w-7 h-7 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] flex items-center justify-center text-[var(--cp-text-primary)] cursor-pointer'>
                <ChevronRight className='w-3.5 h-3.5' />
              </button>
              <Workflow className='w-4 h-4 text-[var(--cp-accent-bg)]' />
              <span className='text-[11px] font-semibold text-[var(--cp-text-secondary)] tracking-wide whitespace-nowrap' style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>
                Séquentiel
              </span>
              <span className='w-6 h-6 rounded-full bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] text-[11px] font-mono font-bold tabular-nums flex items-center justify-center'>{activeWorkflow?.nodes.length || 0}</span>
            </div>

            <button type='button' onClick={() => handleOpenPicker(null)} title='Ajouter un node séquentiel' className='w-7 h-7 rounded-lg cp-accent-btn flex items-center justify-center cursor-pointer'>
              <Plus className='w-3.5 h-3.5' />
            </button>
          </aside>
        ) : (
          <aside className='w-[290px] sm:w-[320px] shrink-0 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col min-h-0 overflow-hidden'>
            {/* Slide A Header */}
            <div className='shrink-0 px-3.5 py-2.5 border-b border-[var(--cp-border-subtle)] flex items-center justify-between gap-2'>
              <div className='min-w-0'>
                <div className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>Pipeline séquentiel</div>
                <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>Début → Nodes → Accordéon / .doc</div>
              </div>
              <div className='flex items-center gap-1.5 shrink-0'>
                <button type='button' onClick={() => handleOpenPicker(null)} className='inline-flex items-center gap-1 rounded-lg cp-accent-btn px-2.5 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap'>
                  <Plus className='w-3 h-3' />
                  <span>Node</span>
                </button>
                <button type='button' onClick={() => setSlideAOpen(false)} title='Replier Slide Menu A' className='p-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)] cursor-pointer'>
                  <PanelLeftClose className='w-3.5 h-3.5' />
                </button>
              </div>
            </div>

            {/* Vertical Make/n8n Flow Canvas */}
            <div className='flex-1 overflow-y-auto p-3 space-y-0 bg-[var(--cp-canvas-bg)]/45'>
              {/* DÉBUT Trigger Node */}
              <div className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-3 shadow-xs'>
                <div className='flex items-center justify-between gap-2'>
                  <div className='flex items-center gap-2 min-w-0'>
                    <div className='w-7 h-7 rounded-lg bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] flex items-center justify-center shrink-0'>
                      <Play className='w-3.5 h-3.5' />
                    </div>
                    <div className='min-w-0'>
                      <div className='text-xs font-semibold text-[var(--cp-text-primary)]'>Début · Déclencheur</div>
                      <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>Contexte initial de la séquence</div>
                    </div>
                  </div>
                  <button
                    type='button'
                    onClick={() => {
                      setSlideBTab('global_tree');
                      setSlideBOpen(true);
                    }}
                    className='text-[11px] font-medium text-[var(--cp-accent-bg)] hover:underline cursor-pointer whitespace-nowrap'
                  >
                    Arbre
                  </button>
                </div>
              </div>

              {/* Vertical Connector after Début */}
              <div className='flex flex-col items-center py-1'>
                <div className='w-0.5 h-4 bg-[var(--cp-border-strong)]' />
              </div>

              {/* Empty state when no nodes */}
              {(!activeWorkflow || activeWorkflow.nodes.length === 0) && (
                <div className='rounded-xl border border-dashed border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-4 text-center space-y-2.5'>
                  <p className='text-xs text-[var(--cp-text-muted)]'>Ajoutez des nodes (Command builder, Command user, Agents &amp; Nodes ou Séquentiel imbriqué) pour construire votre chaîne.</p>
                  <button type='button' onClick={() => handleOpenPicker(null)} className='inline-flex items-center gap-1.5 rounded-lg cp-accent-btn px-3 py-1.5 text-xs font-semibold cursor-pointer'>
                    <Plus className='w-3.5 h-3.5' />
                    <span>Ajouter le premier node</span>
                  </button>
                </div>
              )}

              {/* Sequential Nodes Stack */}
              {activeWorkflow?.nodes.map((node, idx) => {
                const isSelected = selectedNodeId === node.id || (slideBOpen && slideBTab === node.id);
                const runtimeStatus = getNodeRuntimeStatus(node);
                const kindLabel = node.sourceKind === 'command_user' ? 'Command user' : node.sourceKind === 'sequential_subflow' ? 'Séquentiel imbriqué' : node.sourceKind === 'agent_node' ? 'Agent / Node' : 'Command builder';

                return (
                  <React.Fragment key={node.id}>
                    <div onClick={() => handleSelectNodeInSlideA(node)} className={`group rounded-xl border bg-[var(--cp-surface-bg)] p-3 transition-all cursor-pointer shadow-xs ${!node.enabled ? 'opacity-55' : ''} ${runtimeStatus === 'running' ? 'border-[var(--cp-accent-bg)] ring-2 ring-[var(--cp-accent-bg)]/40 animate-pulse' : isSelected ? 'border-[var(--cp-accent-bg)] ring-1 ring-[var(--cp-accent-bg)]' : 'border-[var(--cp-border-subtle)] hover:border-[var(--cp-border-strong)]'}`}>
                      <div className='flex items-start justify-between gap-2'>
                        <div className='flex items-start gap-2.5 min-w-0 flex-1'>
                          <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 font-mono text-[11px] font-bold tabular-nums ${runtimeStatus === 'success' ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : runtimeStatus === 'error' ? 'bg-red-500/15 text-red-600 dark:text-red-400' : runtimeStatus === 'running' ? 'cp-accent-btn' : 'bg-[var(--cp-canvas-bg)] border border-[var(--cp-border-subtle)] text-[var(--cp-text-primary)]'}`}>
                            {runtimeStatus === 'running' ? <Loader2 className='w-3.5 h-3.5 animate-spin' /> : runtimeStatus === 'success' ? <Check className='w-3.5 h-3.5' /> : runtimeStatus === 'error' ? <AlertCircle className='w-3.5 h-3.5' /> : String(idx + 1).padStart(2, '0')}
                          </div>

                          <div className='min-w-0 flex-1 space-y-0.5'>
                            <div className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>{node.name}</div>
                            <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>
                              <span>{kindLabel}</span>
                              {node.mode && node.mode !== 'normal' && (
                                <>
                                  <span aria-hidden='true'> · </span>
                                  <span className='text-[var(--cp-accent-bg)] font-medium'>{SEQUENTIAL_NODE_MODE_OPTIONS.find((m) => m.id === node.mode)?.label || node.mode}</span>
                                </>
                              )}
                              {node.referenceCode ? (
                                <>
                                  <span aria-hidden='true'> · </span>
                                  <span className='font-mono tabular-nums'>{node.referenceCode}</span>
                                </>
                              ) : null}
                            </div>
                          </div>
                        </div>

                        {/* Status Text Label + Node Validation Pill */}
                        <div className='flex flex-col items-end gap-0.5 shrink-0'>
                          <span className={`text-[10.5px] font-medium ${runtimeStatus === 'success' ? 'text-emerald-600 dark:text-emerald-400' : runtimeStatus === 'error' ? 'text-red-600 dark:text-red-400' : runtimeStatus === 'running' ? 'text-[var(--cp-accent-bg)]' : 'text-[var(--cp-text-muted)]'}`}>{runtimeStatus === 'running' ? 'En cours' : runtimeStatus === 'success' ? 'Terminé' : runtimeStatus === 'error' ? 'Erreur' : node.enabled ? 'Prêt' : 'Inactif'}</span>
                          {node.validationStatus && (
                            <span className={`text-[9.5px] font-semibold px-1.5 py-0.2 rounded ${node.validationStatus === 'valide' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'}`}>
                              {node.validationStatus === 'valide' ? 'Validé' : 'En attente'}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Inline Action Controls */}
                      <div className='mt-2.5 pt-2 border-t border-[var(--cp-border-subtle)] flex items-center justify-between gap-1' onClick={(e) => e.stopPropagation()}>
                        <div className='flex items-center gap-0.5'>
                          <button type='button' disabled={idx === 0} onClick={() => handleMoveNode(node.id, 'up')} title='Monter' className='p-1 rounded hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] disabled:opacity-30 cursor-pointer'>
                            <ArrowUp className='w-3 h-3' />
                          </button>
                          <button type='button' disabled={idx === activeWorkflow.nodes.length - 1} onClick={() => handleMoveNode(node.id, 'down')} title='Descendre' className='p-1 rounded hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] disabled:opacity-30 cursor-pointer'>
                            <ArrowDown className='w-3 h-3' />
                          </button>
                          <button type='button' onClick={() => handleDuplicateNode(node)} title='Dupliquer ce node' className='p-1 rounded hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] cursor-pointer'>
                            <Copy className='w-3 h-3' />
                          </button>
                          <button type='button' onClick={() => void handleRunSequence(node.id)} disabled={isExecuting || !node.enabled} title='Exécuter depuis ce node' className='p-1 rounded hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-accent-bg)] disabled:opacity-30 cursor-pointer'>
                            <Play className='w-3 h-3' />
                          </button>
                        </div>

                        <div className='flex items-center gap-1'>
                          <button type='button' onClick={() => handleSelectNodeInSlideA(node)} className='px-2 py-0.5 rounded text-[11px] font-medium text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] hover:text-[var(--cp-text-primary)] cursor-pointer'>
                            TreeView
                          </button>
                          <button type='button' onClick={() => handleDeleteNode(node.id)} title='Supprimer ce node' className='p-1 rounded hover:bg-red-500/10 text-[var(--cp-text-muted)] hover:text-red-500 cursor-pointer'>
                            <Trash2 className='w-3 h-3' />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Vertical Connector + Insert Node Button */}
                    <div className='flex flex-col items-center py-0.5'>
                      <div className={`w-0.5 h-3 ${runtimeStatus === 'running' ? 'bg-[var(--cp-accent-bg)]' : 'bg-[var(--cp-border-strong)]'}`} />
                      <button type='button' onClick={() => handleOpenPicker(node.id)} title='Insérer un node ici' className='w-5 h-5 rounded-full border border-[var(--cp-border-strong)] bg-[var(--cp-surface-bg)] hover:border-[var(--cp-accent-bg)] hover:text-[var(--cp-accent-bg)] text-[var(--cp-text-muted)] flex items-center justify-center transition-colors cursor-pointer'>
                        <Plus className='w-3 h-3' />
                      </button>
                      <div className={`w-0.5 h-3 ${runtimeStatus === 'running' ? 'bg-[var(--cp-accent-bg)]' : 'bg-[var(--cp-border-strong)]'}`} />
                    </div>
                  </React.Fragment>
                );
              })}

              {/* FIN Terminal Output Node */}
              <div onClick={() => setSlideCTab('final_accordion')} className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-3 shadow-xs cursor-pointer hover:border-[var(--cp-border-strong)]'>
                <div className='flex items-center justify-between gap-2'>
                  <div className='flex items-center gap-2 min-w-0'>
                    <div className='w-7 h-7 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0'>
                      <CheckCircle2 className='w-3.5 h-3.5' />
                    </div>
                    <div className='min-w-0'>
                      <div className='text-xs font-semibold text-[var(--cp-text-primary)]'>Fin · Accordéon final</div>
                      <div className='text-[11px] text-[var(--cp-text-muted)] tabular-nums truncate'>
                        {completedCount} / {executableSteps.length} étape(s) complétée(s)
                      </div>
                    </div>
                  </div>
                  <span className='text-[11px] font-medium text-[var(--cp-text-secondary)]'>Slide C</span>
                </div>
              </div>
            </div>
          </aside>
        )}

        {/* ═══ SLIDE MENU B : INSPECTEUR TREEVIEW MULTI-ONGLETS ═══ */}
        {!slideBOpen ? (
          <aside className='w-11 shrink-0 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col items-center justify-between py-2.5 select-none'>
            <div className='flex flex-col items-center gap-3'>
              <button type='button' onClick={() => setSlideBOpen(true)} title='Déplier Slide Menu B (TreeView & Onglets)' className='w-7 h-7 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] flex items-center justify-center text-[var(--cp-text-primary)] cursor-pointer'>
                <ChevronRight className='w-3.5 h-3.5' />
              </button>
              <FolderTree className='w-4 h-4 text-[var(--cp-accent-bg)]' />
              <span className='text-[11px] font-semibold text-[var(--cp-text-secondary)] tracking-wide whitespace-nowrap' style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>
                TreeView Nodes
              </span>
            </div>
          </aside>
        ) : (
          <aside className='w-[360px] sm:w-[420px] shrink-0 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col min-h-0 overflow-hidden'>
            {/* Slide B Header */}
            <div className='shrink-0 px-3.5 py-2.5 border-b border-[var(--cp-border-subtle)] space-y-2'>
              <div className='flex items-center justify-between gap-2'>
                <div className='flex items-center gap-2 min-w-0'>
                  <FolderTree className='w-4 h-4 text-[var(--cp-accent-bg)] shrink-0' />
                  <div className='min-w-0'>
                    <div className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>TreeView du node</div>
                    <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>Édition hiérarchique &amp; ressources</div>
                  </div>
                </div>
                <button type='button' onClick={() => setSlideBOpen(false)} title='Replier Slide Menu B' className='p-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)] cursor-pointer'>
                  <ChevronLeft className='w-3.5 h-3.5' />
                </button>
              </div>

              {/* Multi-Tab Selector inside Slide Menu B Header (Arbre Global + Chaque Node) */}
              <div className='flex items-center gap-1 overflow-x-auto pb-0.5'>
                <button type='button' onClick={() => setSlideBTab('global_tree')} className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${slideBTab === 'global_tree' ? 'cp-accent-btn' : 'bg-[var(--cp-canvas-bg)] text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'}`}>
                  Arbre global
                </button>
                {activeWorkflow?.nodes.map((n, idx) => {
                  const isTabActive = slideBTab === n.id;
                  return (
                    <button
                      key={n.id}
                      type='button'
                      onClick={() => {
                        setSelectedNodeId(n.id);
                        setSlideBTab(n.id);
                      }}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 max-w-[140px] truncate cursor-pointer transition-colors ${isTabActive ? 'cp-accent-btn font-semibold' : 'bg-[var(--cp-canvas-bg)] text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'}`}
                    >
                      {String(idx + 1).padStart(2, '0')}. {n.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Slide B Body : TreeView Content (Toutes sections rétractables) */}
            <div className='flex-1 overflow-y-auto p-3.5 space-y-3'>
              {slideBTab === 'global_tree' ? (
                <div className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/60 overflow-hidden'>
                  <button type='button' onClick={() => toggleSlideBSection('globalTree')} className='w-full px-3 py-2.5 bg-[var(--cp-surface-bg)] flex items-center justify-between gap-2 text-left border-b border-[var(--cp-border-subtle)] cursor-pointer hover:bg-[var(--cp-sidebar-hover)]/40'>
                    <span className='flex items-center gap-2 min-w-0'>
                      {slideBSections.globalTree ? <ChevronDown className='h-3.5 w-3.5 text-[var(--cp-accent-bg)] shrink-0' /> : <ChevronRight className='h-3.5 w-3.5 text-[var(--cp-text-muted)] shrink-0' />}
                      <FolderTree className='h-3.5 w-3.5 text-[var(--cp-accent-bg)] shrink-0' />
                      <span className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>Arbre global du workflow</span>
                    </span>
                    <span className='rounded-md bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums shrink-0'>{activeWorkflow?.nodes.length || 0} node(s)</span>
                  </button>
                  {slideBSections.globalTree && (
                    <div className='p-3 space-y-3'>
                      <div className='text-xs text-[var(--cp-text-muted)] leading-relaxed'>
                        Vue hiérarchique complète de votre <strong className='text-[var(--cp-text-primary)]'>Workflow command builder séquentiel</strong> et de ses sous-workflows imbriqués.
                      </div>
                      <CommandIntegrationTreeView
                        command={{
                          id: activeWorkflow?.id || 'global',
                          sectionName: 'Modélisation client',
                          subSectionName: 'Workflow client',
                          categoryName: 'Workflow séquentiel',
                          etapeName: activeWorkflow?.nom || 'Séquentiel',
                          phaseName: 'Global',
                          referenceCode: activeWorkflow?.referenceCode || 'SEQ',
                          processus: 'Séquence complète',
                          tree: activeGlobalTree,
                          updatedAt: Date.now(),
                          applied: false,
                        }}
                        onChangeTree={() => undefined}
                      />
                    </div>
                  )}
                </div>
              ) : activeSelectedNode ? (
                <div className='space-y-3'>
                  {/* Section 1 : Paramètres généraux du node */}
                  <div className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/60 overflow-hidden'>
                    <button type='button' onClick={() => toggleSlideBSection('nodeSettings')} className='w-full px-3 py-2.5 bg-[var(--cp-surface-bg)] flex items-center justify-between gap-2 text-left border-b border-[var(--cp-border-subtle)] cursor-pointer hover:bg-[var(--cp-sidebar-hover)]/40'>
                      <span className='flex items-center gap-2 min-w-0'>
                        {slideBSections.nodeSettings ? <ChevronDown className='h-3.5 w-3.5 text-[var(--cp-accent-bg)] shrink-0' /> : <ChevronRight className='h-3.5 w-3.5 text-[var(--cp-text-muted)] shrink-0' />}
                        <Sliders className='h-3.5 w-3.5 text-[var(--cp-accent-bg)] shrink-0' />
                        <span className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>Paramètres généraux du node</span>
                      </span>
                      <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold shrink-0 ${activeSelectedNode.enabled ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-[var(--cp-canvas-bg)] text-[var(--cp-text-muted)]'}`}>{activeSelectedNode.enabled ? 'Actif' : 'Inactif'}</span>
                    </button>

                    {slideBSections.nodeSettings && (
                      <div className='grid grid-cols-1 gap-2 p-3'>
                        <div>
                          <label className='block text-[10.5px] font-medium text-[var(--cp-text-secondary)] mb-1'>Nom du node</label>
                          <input
                            type='text'
                            value={activeSelectedNode.name}
                            onChange={(e) => {
                              const val = e.target.value;
                              updateActiveWorkflow((wf) => ({
                                ...wf,
                                nodes: wf.nodes.map((n) => (n.id === activeSelectedNode.id ? { ...n, name: val } : n)),
                              }));
                            }}
                            className='w-full rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2.5 py-1.5 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]'
                          />
                        </div>

                        {activeSelectedNode.sourceKind !== 'sequential_subflow' && (
                          <div>
                            <label className='block text-[10.5px] font-medium text-[var(--cp-text-secondary)] mb-1'>Mode de routage (server.ts)</label>
                            <select value={activeSelectedNode.mode || 'normal'} onChange={(e) => handleChangeNodeMode(activeSelectedNode.id, e.target.value as SequentialNodeMode)} className='w-full rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)] cursor-pointer'>
                              {SEQUENTIAL_NODE_MODE_OPTIONS.map((opt) => (
                                <option key={opt.id} value={opt.id} className='bg-[var(--cp-surface-bg)] text-[var(--cp-text-primary)]'>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div className='flex flex-wrap items-center justify-between gap-2 pt-1 text-xs'>
                          <label className='inline-flex items-center gap-1.5 text-[var(--cp-text-secondary)] cursor-pointer'>
                            <input
                              type='checkbox'
                              checked={activeSelectedNode.enabled}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                updateActiveWorkflow((wf) => ({
                                  ...wf,
                                  nodes: wf.nodes.map((n) => (n.id === activeSelectedNode.id ? { ...n, enabled: checked } : n)),
                                }));
                              }}
                              className='rounded cursor-pointer'
                            />
                            <span>Node actif</span>
                          </label>

                          <label className='inline-flex items-center gap-1.5 text-[var(--cp-text-secondary)] cursor-pointer'>
                            <input
                              type='checkbox'
                              checked={activeSelectedNode.waitPreviousContext}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                updateActiveWorkflow((wf) => ({
                                  ...wf,
                                  nodes: wf.nodes.map((n) => (n.id === activeSelectedNode.id ? { ...n, waitPreviousContext: checked } : n)),
                                }));
                              }}
                              className='rounded cursor-pointer'
                            />
                            <span>Chaîner sortie précédente</span>
                          </label>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Section 2 : Sous-nodes imbriqués */}
                  {nestedSubWorkflow && (
                    <div className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/60 overflow-hidden'>
                      <div className='px-3 py-2.5 bg-[var(--cp-surface-bg)] flex items-center justify-between gap-2 border-b border-[var(--cp-border-subtle)]'>
                        <button type='button' onClick={() => toggleSlideBSection('subflow')} className='flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer'>
                          {slideBSections.subflow ? <ChevronDown className='h-3.5 w-3.5 text-[var(--cp-accent-bg)] shrink-0' /> : <ChevronRight className='h-3.5 w-3.5 text-[var(--cp-text-muted)] shrink-0' />}
                          <GitBranch className='w-3.5 h-3.5 text-[var(--cp-accent-bg)] shrink-0' />
                          <span className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>Sous-nodes imbriqués</span>
                          <span className='rounded-md bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums shrink-0'>{nestedSubWorkflow.nodes.length}</span>
                        </button>
                        <button type='button' onClick={() => setSelectedWorkflowId(nestedSubWorkflow.id)} className='text-[11px] font-medium text-[var(--cp-accent-bg)] hover:underline cursor-pointer shrink-0'>
                          Ouvrir →
                        </button>
                      </div>
                      {slideBSections.subflow && (
                        <div className='p-3 space-y-1'>
                          {nestedSubWorkflow.nodes.map((sn, sIdx) => (
                            <div key={sn.id} className='flex items-center justify-between gap-2 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2.5 py-1.5 text-xs'>
                              <span className='truncate font-medium text-[var(--cp-text-primary)]'>
                                {sIdx + 1}. {sn.name}
                              </span>
                              <span className='text-[10.5px] text-[var(--cp-text-muted)] shrink-0'>{sn.sourceKind === 'command_user' ? 'Command user' : 'Command builder'}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Section 3 : Paramètres & Variables Agent / Node */}
                  {activeSelectedNode.sourceKind === 'agent_node' && activeSelectedNode.dataConfig && (
                    <div className='rounded-xl border border-[var(--cp-accent-bg)]/35 bg-[var(--cp-accent-soft-bg)]/15 overflow-hidden'>
                      <div className='px-3 py-2.5 bg-[var(--cp-surface-bg)] flex items-center justify-between gap-2 border-b border-[var(--cp-border-subtle)]'>
                        <button type='button' onClick={() => toggleSlideBSection('agentParams')} className='flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer'>
                          {slideBSections.agentParams ? <ChevronDown className='h-3.5 w-3.5 text-[var(--cp-accent-bg)] shrink-0' /> : <ChevronRight className='h-3.5 w-3.5 text-[var(--cp-text-muted)] shrink-0' />}
                          <WorkflowDataIcon iconKey={activeSelectedNode.dataConfig.iconKey} className='w-3.5 h-3.5 shrink-0' />
                          <span className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>Variables {activeSelectedNode.name}</span>
                          <span className='rounded-md bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums shrink-0'>{activeSelectedNode.dataConfig.variables.length}</span>
                        </button>
                        <button type='button' onClick={() => setAgentInspectorOpen(true)} className='inline-flex items-center gap-1 rounded-lg cp-accent-btn px-2 py-1 text-[10.5px] font-semibold cursor-pointer shrink-0'>
                          {activeSelectedNode.dataConfig.checklistItems ? <ClipboardCheck className='w-3 h-3' /> : <Sliders className='w-3 h-3' />}
                          <span>{activeSelectedNode.dataConfig.checklistItems ? 'Checklist & Variables' : 'Configurer'}</span>
                        </button>
                      </div>
                      {slideBSections.agentParams && (
                        <div className='p-3 space-y-1.5 text-[11px] text-[var(--cp-text-secondary)]'>
                          <div className='text-[11px] text-[var(--cp-text-muted)]'>{activeSelectedNode.dataConfig.description}</div>
                          <div className='flex flex-wrap gap-1.5 pt-0.5'>
                            {activeSelectedNode.dataConfig.variables.slice(0, 5).map((v) => (
                              <span key={v.key} className='rounded-md border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2 py-0.5 text-[10px] font-mono text-[var(--cp-text-primary)] truncate max-w-[180px]'>
                                {v.key}: {v.value ? v.value.slice(0, 22) : '—'}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Section 4 : Arborescence TreeView & Ressources */}
                  <div className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/60 overflow-hidden'>
                    <button type='button' onClick={() => toggleSlideBSection('treeView')} className='w-full px-3 py-2.5 bg-[var(--cp-surface-bg)] flex items-center justify-between gap-2 text-left border-b border-[var(--cp-border-subtle)] cursor-pointer hover:bg-[var(--cp-sidebar-hover)]/40'>
                      <span className='flex items-center gap-2 min-w-0'>
                        {slideBSections.treeView ? <ChevronDown className='h-3.5 w-3.5 text-[var(--cp-accent-bg)] shrink-0' /> : <ChevronRight className='h-3.5 w-3.5 text-[var(--cp-text-muted)] shrink-0' />}
                        <FolderTree className='h-3.5 w-3.5 text-[var(--cp-accent-bg)] shrink-0' />
                        <span className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>Arborescence TreeView &amp; Ressources</span>
                      </span>
                      <span className='rounded-md bg-[var(--cp-canvas-bg)] border border-[var(--cp-border-subtle)] text-[var(--cp-text-secondary)] px-1.5 py-0.5 text-[10px] font-medium shrink-0'>{activeSelectedNode.tree?.children?.length || 0} bloc(s)</span>
                    </button>
                    {slideBSections.treeView && (
                      <div className='p-2.5'>
                        <CommandIntegrationTreeView command={sequentialNodeToClientCommand(activeSelectedNode, activeWorkflow?.nom)} selectedNodeId={selectedTreeTargetId} onSelectNode={setSelectedTreeTargetId} onChangeTree={(nextTree) => handleUpdateNodeTree(activeSelectedNode.id, nextTree)} />
                      </div>
                    )}
                  </div>

                  {/* Section 5 : [DATA] Context Engineering & Operations Palette inside Slide Menu B */}
                  <WorkflowDataPalette compact defaultOpen tree={activeSelectedNode.tree} selectedTargetId={selectedTreeTargetId} onSelectTargetId={setSelectedTreeTargetId} onChangeTree={(nextTree) => handleUpdateNodeTree(activeSelectedNode.id, nextTree)} title='Opérations [DATA] du node (Slide B)' />

                  {/* Section 6 : Command Preview */}
                  <div className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/60 overflow-hidden'>
                    <button type='button' onClick={() => toggleSlideBSection('commandPreview')} className='w-full px-3 py-2.5 bg-[var(--cp-surface-bg)] border-b border-[var(--cp-border-subtle)] flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[var(--cp-sidebar-hover)]/40'>
                      <span className='flex items-center gap-2 min-w-0'>
                        {slideBSections.commandPreview ? <ChevronDown className='h-3.5 w-3.5 text-[var(--cp-accent-bg)] shrink-0' /> : <ChevronRight className='h-3.5 w-3.5 text-[var(--cp-text-muted)] shrink-0' />}
                        <Terminal className='h-3.5 w-3.5 text-[var(--cp-accent-bg)] shrink-0' />
                        <span className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>Commande envoyée au routeur server.ts</span>
                      </span>
                      <span className='font-mono text-[10px] text-[var(--cp-accent-bg)] shrink-0'>{SEQUENTIAL_NODE_MODE_OPTIONS.find((m) => m.id === (activeSelectedNode.mode || 'normal'))?.label || 'Normal'}</span>
                    </button>
                    {slideBSections.commandPreview && <pre className='p-3 font-mono text-[11px] leading-relaxed text-[var(--cp-text-primary)] whitespace-pre-wrap overflow-x-auto'>{extractCommandTextFromTree(activeSelectedNode.tree, false) || activeSelectedNode.commandText}</pre>}
                  </div>
                </div>
              ) : (
                <div className='text-center py-8 text-xs text-[var(--cp-text-muted)]'>Sélectionnez un node dans Slide Menu A pour inspecter et modifier son TreeView.</div>
              )}
            </div>
          </aside>
        )}

        {/* ═══ SLIDE MENU C : EXECUTION SEQUENTIELLE & RESULTAT ACCORDEON (Rétractable) ═══ */}
        {!slideCOpen ? (
          <aside className='w-11 shrink-0 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col items-center justify-between py-2.5 select-none'>
            <div className='flex flex-col items-center gap-3'>
              <button type='button' onClick={() => setSlideCOpen(true)} title='Déplier Slide Menu C (Exécution & Accordéon)' className='w-7 h-7 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] flex items-center justify-center text-[var(--cp-text-primary)] cursor-pointer'>
                <ChevronRight className='w-3.5 h-3.5' />
              </button>
              <Terminal className='w-4 h-4 text-[var(--cp-accent-bg)]' />
              <span className='text-[11px] font-semibold text-[var(--cp-text-secondary)] tracking-wide whitespace-nowrap' style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>
                Exécution C
              </span>
              <span className='px-1 py-0.5 rounded-md bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] text-[10px] font-mono font-bold tabular-nums'>
                {completedCount}/{executableSteps.length}
              </span>
            </div>
            <button type='button' disabled={executableSteps.length === 0 || isExecuting} onClick={() => void handleRunSequence()} title='Exécuter en séquence' className='w-7 h-7 rounded-lg cp-accent-btn disabled:opacity-40 flex items-center justify-center cursor-pointer'>
              <Play className='w-3.5 h-3.5' />
            </button>
          </aside>
        ) : (
          <section className='flex-1 min-w-[280px] rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col min-h-0 overflow-hidden'>
            {/* Slide C Header Controls */}
            <div className='shrink-0 px-3.5 py-2.5 border-b border-[var(--cp-border-subtle)] space-y-2'>
              <div className='flex items-center justify-between gap-2 min-w-0'>
                <div className='flex items-center gap-2 min-w-0 flex-1'>
                  <button type='button' onClick={() => setSlideCOpen(false)} title='Replier Slide Menu C (Exécution séquentielle)' aria-label='Replier Slide Menu C' className='p-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)] cursor-pointer shrink-0'>
                    <ChevronLeft className='w-3.5 h-3.5' />
                  </button>
                  <Terminal className='w-4 h-4 text-[var(--cp-accent-bg)] shrink-0' />
                  <div className='min-w-0'>
                    <h2 className='text-xs sm:text-sm font-semibold text-[var(--cp-text-primary)] truncate'>Exécution séquentielle multi-endpoints (Switch Router 53 cas)</h2>
                    <p className='text-[11px] text-[var(--cp-text-muted)] truncate'>{isExecuting && runningStepIndex ? `Exécution en cours : Étape ${runningStepIndex} sur ${executableSteps.length}…` : `${executableSteps.length} étape(s) prête(s) · ${completedCount} exécutée(s)`}</p>
                  </div>
                </div>
                <button type='button' onClick={() => setSlideCOpen(false)} title='Replier Slide Menu C' aria-label='Replier Slide Menu C' className='p-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)] cursor-pointer shrink-0'>
                  <PanelRightClose className='w-3.5 h-3.5' />
                </button>
              </div>

              <div className='flex flex-wrap items-center gap-1.5'>
                <button type='button' onClick={() => setSlideDOpen(true)} className='inline-flex items-center gap-1 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] px-2.5 py-1.5 text-xs font-medium text-[var(--cp-text-primary)] cursor-pointer whitespace-nowrap' title='Ouvrir Slide Menu D (.doc générés)'>
                  <FolderOpen className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' />
                  <span>Docs ({activeWorkflowOfficeDocsCount})</span>
                </button>

                <button type='button' onClick={() => setShowAdvancedExec((v) => !v)} className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] px-2.5 py-1.5 text-xs font-medium text-[var(--cp-text-secondary)] cursor-pointer whitespace-nowrap'>
                  Options
                </button>

                {Object.keys(stepResults).length > 0 && !isExecuting && (
                  <button type='button' onClick={handleResetResults} className='inline-flex items-center gap-1 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] px-2.5 py-1.5 text-xs font-medium text-[var(--cp-text-primary)] cursor-pointer whitespace-nowrap'>
                    <RotateCcw className='w-3.5 h-3.5' />
                    <span>Réinitialiser</span>
                  </button>
                )}

                {isExecuting ? (
                  <button type='button' onClick={handleStopSequence} className='inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white px-3.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap'>
                    <Square className='w-3.5 h-3.5' />
                    <span>Arrêter</span>
                  </button>
                ) : (
                  <button type='button' disabled={executableSteps.length === 0} onClick={() => void handleRunSequence()} className='inline-flex items-center gap-1.5 rounded-xl cp-accent-btn px-3.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-40 whitespace-nowrap'>
                    <Play className='w-3.5 h-3.5' />
                    <span>Exécuter</span>
                  </button>
                )}

                {onSendResultsToReportDoc && completedCount > 0 && !isExecuting && (
                  <button
                    type='button'
                    onClick={() =>
                      onSendResultsToReportDoc({
                        workflowName: activeWorkflow?.nom || 'Exécution FRAP',
                        results: executableSteps
                          .map((s) => stepResults[s.stepKey])
                          .filter((r): r is SequentialNodeExecutionResult => Boolean(r) && r.status === 'success'),
                      })
                    }
                    className='inline-flex items-center gap-1.5 rounded-xl border border-[var(--cp-accent-bg)] bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] hover:opacity-90 px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap'
                    title='Insérer les résultats FRAP exécutés dans Version Doc des FRAP'
                  >
                    <Copy className='w-3.5 h-3.5' />
                    <span>Transférer vers Doc FRAP</span>
                  </button>
                )}
              </div>

              {showAdvancedExec && (
                <div className='grid grid-cols-1 sm:grid-cols-12 gap-2.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/60 p-3'>
                  <div className='sm:col-span-5'>
                    <label className='block text-[10.5px] font-medium text-[var(--cp-text-secondary)] mb-1'>Contexte initial transmis au Node 1 (optionnel)</label>
                    <input type='text' value={initialContextPrompt} onChange={(e) => setInitialContextPrompt(e.target.value)} placeholder='Ex. : Mission Audit Trésorerie — Exercice 2026' className='w-full rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2.5 py-1.5 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                  </div>
                  <div className='sm:col-span-4'>
                    <label className='block text-[10.5px] font-medium text-[var(--cp-text-secondary)] mb-1'>Base URL webhook n8n (optionnel)</label>
                    <input type='url' value={customWebhookUrl} onChange={(e) => setCustomWebhookUrl(e.target.value)} placeholder='Par défaut : serveur n8n configuré' className='w-full rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2.5 py-1.5 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                  </div>
                  <div className='sm:col-span-3 flex items-end pb-1'>
                    <div className='text-[11px] text-[var(--cp-text-muted)] leading-snug'>
                      Routage général via <span className='font-mono text-[var(--cp-text-secondary)]'>/api/workflow/execute-node</span> (mode + contenu).
                    </div>
                  </div>
                </div>
              )}

              {/* Multi-Tab Header Bar inside Slide Menu C (Résultat Final Accordéon + Each Node Output Tab) */}
              <div className='flex items-center gap-1 overflow-x-auto pb-0.5'>
                <button type='button' onClick={() => setSlideCTab('final_accordion')} className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${slideCTab === 'final_accordion' ? 'cp-accent-btn' : 'bg-[var(--cp-canvas-bg)] text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'}`}>
                  Résultat final (Accordéon)
                </button>

                {executableSteps.map((step) => {
                  const res = stepResults[step.stepKey];
                  const active = slideCTab === step.stepKey;
                  return (
                    <button key={step.stepKey} type='button' onClick={() => setSlideCTab(step.stepKey)} className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 max-w-[180px] cursor-pointer transition-colors ${active ? 'cp-accent-btn font-semibold' : 'bg-[var(--cp-canvas-bg)] text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'}`}>
                      {res?.status === 'running' && <Loader2 className='w-3 h-3 animate-spin shrink-0' />}
                      {res?.status === 'success' && <Check className='w-3 h-3 text-emerald-500 shrink-0' />}
                      {res?.status === 'error' && <AlertCircle className='w-3 h-3 text-red-500 shrink-0' />}
                      <span className='truncate'>
                        {String(step.stepIndex).padStart(2, '0')}. {step.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Slide C Body */}
            <div className='flex-1 overflow-y-auto p-4 sm:p-5'>
              {slideCTab === 'final_accordion' ? (
                aggregatedAccordionPayload ? (
                  <Case52AccordionRenderer data={aggregatedAccordionPayload} isDark={isDark} messageId={`seq_final_${activeWorkflow?.id || 'default'}`} userSession={userSession} />
                ) : (
                  <div className='h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-3 py-10'>
                    <div className='w-12 h-12 rounded-2xl bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] flex items-center justify-center'>
                      <Workflow className='w-6 h-6' />
                    </div>
                    <h3 className='text-sm font-semibold text-[var(--cp-text-primary)]'>Prêt pour l’exécution séquentielle</h3>
                    <p className='text-xs text-[var(--cp-text-muted)] leading-relaxed'>
                      Composez vos nodes dans <strong>Slide Menu A</strong>, inspectez ou personnalisez leur TreeView dans <strong>Slide Menu B</strong>, puis cliquez sur <strong>Exécuter en séquence</strong> pour générer les résultats dans le menu accordéon.
                    </p>
                    {executableSteps.length > 0 && (
                      <button type='button' onClick={() => void handleRunSequence()} className='inline-flex items-center gap-1.5 rounded-xl cp-accent-btn px-4 py-2 text-xs font-semibold cursor-pointer'>
                        <Play className='w-3.5 h-3.5' />
                        <span>
                          Lancer la séquence ({executableSteps.length} étape{executableSteps.length > 1 ? 's' : ''})
                        </span>
                      </button>
                    )}
                  </div>
                )
              ) : selectedSlideCResult ? (
                <div className='space-y-4'>
                  <div className='flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--cp-border-subtle)]'>
                    <div>
                      <div className='text-sm font-semibold text-[var(--cp-text-primary)]'>
                        Étape {selectedSlideCResult.stepIndex} · {selectedSlideCResult.label}
                      </div>
                      <div className='text-xs text-[var(--cp-text-muted)] font-mono tabular-nums'>
                        {selectedSlideCResult.caseName || 'Routage serveur'}
                        {selectedSlideCResult.routeKey ? ` · ${selectedSlideCResult.routeKey}` : ''}
                        {selectedSlideCResult.mode ? ` · mode:${selectedSlideCResult.mode}` : ''}
                        {selectedSlideCResult.finishedAt ? ` · ${((selectedSlideCResult.finishedAt - selectedSlideCResult.startedAt) / 1000).toFixed(1)} s` : ''}
                      </div>
                    </div>
                    <span className={`text-xs font-semibold ${selectedSlideCResult.status === 'success' ? 'text-emerald-600 dark:text-emerald-400' : selectedSlideCResult.status === 'error' ? 'text-red-600 dark:text-red-400' : 'text-[var(--cp-accent-bg)]'}`}>{selectedSlideCResult.status === 'running' ? 'Exécution en cours…' : selectedSlideCResult.status === 'success' ? 'Terminé' : selectedSlideCResult.status === 'error' ? 'Erreur' : 'En attente'}</span>
                  </div>

                  <details className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/50'>
                    <summary className='px-3.5 py-2 text-xs font-medium text-[var(--cp-text-secondary)] cursor-pointer'>Voir la commande routée par server.ts</summary>
                    <pre className='px-3.5 pb-3 font-mono text-[11px] leading-relaxed text-[var(--cp-text-primary)] whitespace-pre-wrap overflow-x-auto'>{selectedSlideCResult.commandSent}</pre>
                  </details>

                  {selectedSlideCResult.rawJson !== undefined && selectedSlideCResult.rawJson !== null && (
                    <details className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/50'>
                      <summary className='px-3.5 py-2 text-xs font-medium text-[var(--cp-accent-bg)] cursor-pointer'>Voir le JSON brut reçu / transmis (n8n · API · Agent)</summary>
                      <pre className='px-3.5 pb-3 font-mono text-[11px] leading-relaxed text-[var(--cp-text-primary)] whitespace-pre-wrap overflow-x-auto max-h-80'>{JSON.stringify(selectedSlideCResult.rawJson, null, 2)}</pre>
                    </details>
                  )}

                  {selectedSlideCResult.status === 'running' ? (
                    <div className='flex items-center gap-2.5 py-8 justify-center text-xs text-[var(--cp-text-secondary)]'>
                      <Loader2 className='w-4 h-4 animate-spin text-[var(--cp-accent-bg)]' />
                      <span>Traitement de l’étape via server.ts en cours…</span>
                    </div>
                  ) : selectedSlideCCase52 ? (
                    <Case52AccordionRenderer data={selectedSlideCCase52} isDark={isDark} messageId={`seq_step_${selectedSlideCResult.nodeId}`} userSession={userSession} />
                  ) : selectedSlideCResult.content ? (
                    <ExecutionMarkdownMessage content={selectedSlideCResult.content} isDark={isDark} messageId={`seq_md_${selectedSlideCResult.nodeId}`} metadata={selectedSlideCResult.metadata as StoredMessage['metadata']} userSession={userSession} />
                  ) : selectedSlideCResult.error ? (
                    <div className='rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-600 dark:text-red-300'>{selectedSlideCResult.error}</div>
                  ) : (
                    <div className='text-xs text-[var(--cp-text-muted)] py-6 text-center'>Aucune sortie disponible pour cette étape.</div>
                  )}
                </div>
              ) : (
                <div className='text-xs text-[var(--cp-text-muted)] py-10 text-center'>
                  Cette étape n’a pas encore été exécutée. Cliquez sur <strong>Exécuter en séquence</strong> pour obtenir son résultat.
                </div>
              )}
            </div>
          </section>
        )}

        {/* ═══ SLIDE MENU D : RÉPERTOIRE OFFICE NATIF (.doc / .xlsx) (Rétractable) ═══ */}
        {!slideDOpen ? (
          <aside className='w-11 shrink-0 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col items-center justify-between py-2.5 select-none'>
            <div className='flex flex-col items-center gap-3'>
              <button type='button' onClick={() => setSlideDOpen(true)} title='Déplier Slide Menu D (Répertoire Office .doc)' className='w-7 h-7 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] flex items-center justify-center text-[var(--cp-text-primary)] cursor-pointer'>
                <ChevronLeft className='w-3.5 h-3.5' />
              </button>
              <FolderOpen className='w-4 h-4 text-[var(--cp-accent-bg)]' />
              <span className='text-[11px] font-semibold text-[var(--cp-text-secondary)] tracking-wide whitespace-nowrap' style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>
                Docs Office (D)
              </span>
              <span className='w-6 h-6 rounded-full bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] text-[11px] font-mono font-bold tabular-nums flex items-center justify-center'>{activeWorkflowOfficeDocsCount}</span>
            </div>
          </aside>
        ) : (
          <SlideMenuDDirectory workflowId={activeWorkflow?.id || 'default'} workflowName={activeWorkflow?.nom || 'Workflow séquentiel'} docs={officeDocs} executedResults={executableSteps.map((s) => stepResults[s.stepKey]).filter((r): r is SequentialNodeExecutionResult => Boolean(r))} isGenerating={isGeneratingDocs} onGenerateMissingDocs={(nat) => void handleGenerateMissingDocs(nat)} onRegenerateDocFormat={(stepKey, nat) => void handleRegenerateDocFormat(stepKey, nat)} onDownloadDoc={downloadWorkflowOfficeDoc} onDeleteDoc={handleDeleteOfficeDoc} onClearWorkflowDocs={handleClearWorkflowDocs} onCollapse={() => setSlideDOpen(false)} />
        )}

        {/* ═══ SLIDE MENU E : WORKFLOW DOCUMENTAIRE DÉMO (Rétractable) ═══ */}
        {!slideEOpen ? (
          <aside className='w-11 shrink-0 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col items-center justify-between py-2.5 select-none'>
            <div className='flex flex-col items-center gap-3'>
              <button type='button' onClick={() => setSlideEOpen(true)} title='Déplier Slide Menu E (Workflow documentaire)' className='w-7 h-7 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] flex items-center justify-center text-[var(--cp-text-primary)] cursor-pointer'>
                <ChevronLeft className='w-3.5 h-3.5' />
              </button>
              <Workflow className='w-4 h-4 text-[var(--cp-accent-bg)]' />
              <span className='text-[11px] font-semibold text-[var(--cp-text-secondary)] tracking-wide whitespace-nowrap' style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>
                Workflow (E)
              </span>
            </div>
          </aside>
        ) : (
          <aside className='w-[360px] sm:w-[440px] shrink-0 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col min-h-0 overflow-hidden'>
            <div className='shrink-0 px-3.5 py-2.5 border-b border-[var(--cp-border-subtle)] flex items-center justify-between gap-2'>
              <div className='flex items-center gap-2 min-w-0'>
                <Workflow className='w-4 h-4 text-[var(--cp-accent-bg)] shrink-0' />
                <div className='min-w-0'>
                  <div className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>Workflow</div>
                  <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>Slide Menu E</div>
                </div>
              </div>
              <button type='button' onClick={() => setSlideEOpen(false)} title='Replier Slide Menu E' className='p-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)] cursor-pointer'>
                <PanelRightClose className='w-3.5 h-3.5' />
              </button>
            </div>
            <div className='flex-1 min-h-0 p-2 flex flex-col'>
              <WorkflowDocumentaireDemo defaultThemeId={isDark ? 'slide-menu-e' : 'blanc'} showDemoActionNotice={true} />
            </div>
          </aside>
        )}
      </div>

      {/* ADD NODE PICKER MODAL ([Command builder] | [Command user] | [Agents & Nodes] | [Workflow séquentiel]) */}
      {nodePickerOpen && (
        <div className='fixed inset-0 z-[9995] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4'>
          <div className='w-full max-w-2xl max-h-[82vh] rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col overflow-hidden shadow-2xl'>
            <div className='px-5 py-3.5 border-b border-[var(--cp-border-subtle)] flex items-center justify-between gap-3'>
              <div>
                <h3 className='text-sm font-semibold text-[var(--cp-text-primary)]'>Ajouter un node au workflow séquentiel</h3>
                <p className='text-xs text-[var(--cp-text-muted)]'>Sélectionnez un [Command builder], un [Command user], un Agent/Trigger ou un [Workflow séquentiel].</p>
              </div>
              <button type='button' onClick={() => setNodePickerOpen(false)} className='p-1.5 rounded-lg hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-muted)] cursor-pointer'>
                <X className='w-4 h-4' />
              </button>
            </div>

            <div className='px-5 pt-3 pb-2 border-b border-[var(--cp-border-subtle)] space-y-2.5'>
              <div className='flex flex-wrap items-center gap-1.5'>
                {(
                  [
                    { id: 'command_builder', label: `Command builder (${integratedCommands.length})` },
                    { id: 'command_user', label: `Command user (${commandUserPresets.length})` },
                    { id: 'agent_node', label: `Agents & Nodes (${pipelineAgentCatalogItems.length})` },
                    { id: 'sequential_subflow', label: `Workflow séquentiel (${Math.max(0, sequentialWorkflows.length - 1)})` },
                  ] as const
                ).map((t) => (
                  <button key={t.id} type='button' onClick={() => setNodePickerTab(t.id)} className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${nodePickerTab === t.id ? 'cp-accent-btn' : 'bg-[var(--cp-canvas-bg)] text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'}`}>
                    {t.label}
                  </button>
                ))}
              </div>

              <div className='flex flex-wrap items-center gap-2'>
                <div className='flex-1 min-w-[200px] flex items-center gap-2 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5'>
                  <Search className='w-3.5 h-3.5 text-[var(--cp-text-muted)] shrink-0' />
                  <input type='text' value={pickerSearch} onChange={(e) => setPickerSearch(e.target.value)} placeholder='Rechercher un node, agent, catégorie, référence…' className='flex-1 bg-transparent text-xs text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-muted)] focus:outline-none' />
                </div>

                {nodePickerTab === 'command_user' && (
                  <select value={pickerLogicielFilter} onChange={(e) => setPickerLogicielFilter(e.target.value)} className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs text-[var(--cp-text-primary)] focus:outline-none cursor-pointer'>
                    <option value='all'>Tous les modules E-audit</option>
                    {availableLogiciels.map((log) => (
                      <option key={log} value={log}>
                        {log}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className='flex-1 overflow-y-auto p-4 space-y-2'>
              {nodePickerTab === 'command_builder' &&
                (filteredCommandBuilders.length === 0 ? (
                  <div className='py-10 text-center space-y-2.5'>
                    <p className='text-xs text-[var(--cp-text-muted)]'>Aucun [Command builder] disponible pour l’instant.</p>
                    {onGoToIntegration && (
                      <button
                        type='button'
                        onClick={() => {
                          setNodePickerOpen(false);
                          onGoToIntegration();
                        }}
                        className='inline-flex items-center gap-1.5 rounded-xl cp-accent-btn px-3.5 py-2 text-xs font-semibold cursor-pointer'
                      >
                        <span>Modéliser dans Intégration des commandes</span>
                      </button>
                    )}
                  </div>
                ) : (
                  filteredCommandBuilders.map((cmd) => (
                    <button key={cmd.id} type='button' onClick={() => insertNodeIntoActive(createNodeFromCommandBuilder(cmd), nodePickerInsertAfterId)} className='w-full text-left rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/50 hover:border-[var(--cp-accent-bg)] hover:bg-[var(--cp-sidebar-hover)] p-3 transition-colors cursor-pointer flex items-center justify-between gap-3'>
                      <div className='min-w-0 flex-1'>
                        <div className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>{cmd.etapeName}</div>
                        <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>
                          {cmd.categoryName}
                          {cmd.activite?.trim() ? ` · ${cmd.activite}` : ''} · <span className='font-mono'>{cmd.referenceCode}</span>
                        </div>
                      </div>
                      <span className='text-xs font-semibold text-[var(--cp-accent-bg)] shrink-0'>Ajouter +</span>
                    </button>
                  ))
                ))}

              {nodePickerTab === 'command_user' &&
                (filteredCommandUsers.length === 0 ? (
                  <div className='py-10 text-center text-xs text-[var(--cp-text-muted)]'>Aucune commande Démarrer ne correspond à votre recherche.</div>
                ) : (
                  filteredCommandUsers.slice(0, 80).map((preset) => (
                    <button key={preset.id} type='button' onClick={() => insertNodeIntoActive(createNodeFromCommandUser(preset), nodePickerInsertAfterId)} className='w-full text-left rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/50 hover:border-[var(--cp-accent-bg)] hover:bg-[var(--cp-sidebar-hover)] p-3 transition-colors cursor-pointer flex items-center justify-between gap-3'>
                      <div className='min-w-0 flex-1'>
                        <div className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>{preset.label}</div>
                        <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>
                          {preset.logicielLabel} › {preset.phaseLabel}
                          {preset.cycleLabel ? ` › ${preset.cycleLabel}` : ''} · <span className='font-mono'>{preset.referenceCode}</span>
                        </div>
                      </div>
                      <span className='text-xs font-semibold text-[var(--cp-accent-bg)] shrink-0'>Ajouter +</span>
                    </button>
                  ))
                ))}

              {nodePickerTab === 'agent_node' &&
                (filteredAgentNodes.length === 0 ? (
                  <div className='py-10 text-center text-xs text-[var(--cp-text-muted)]'>Aucun agent ou node d’orchestration ne correspond à votre recherche.</div>
                ) : (
                  filteredAgentNodes.map((item) => (
                    <button key={item.catalogId} type='button' onClick={() => insertNodeIntoActive(createNodeFromAgentCatalog(item), nodePickerInsertAfterId)} className='w-full text-left rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/50 hover:border-[var(--cp-accent-bg)] hover:bg-[var(--cp-sidebar-hover)] p-3 transition-colors cursor-pointer flex items-center justify-between gap-3'>
                      <div className='flex items-start gap-2.5 min-w-0 flex-1'>
                        <div className='w-8 h-8 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex items-center justify-center shrink-0 mt-0.5'>
                          <WorkflowDataIcon iconKey={item.iconKey} className='w-4 h-4' />
                        </div>
                        <div className='min-w-0 flex-1'>
                          <div className='flex items-center gap-2'>
                            <span className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>{item.shortLabel}</span>
                            <span className='font-mono text-[10px] text-[var(--cp-text-muted)]'>{item.name}</span>
                          </div>
                          <div className='text-[11px] text-[var(--cp-text-muted)] line-clamp-2 mt-0.5'>{item.description}</div>
                        </div>
                      </div>
                      <span className='text-xs font-semibold text-[var(--cp-accent-bg)] shrink-0'>Ajouter +</span>
                    </button>
                  ))
                ))}

              {nodePickerTab === 'sequential_subflow' &&
                (filteredSubWorkflows.length === 0 ? (
                  <div className='py-10 text-center text-xs text-[var(--cp-text-muted)]'>Créez un second workflow séquentiel pour pouvoir l’imbriquer comme sous-workflow.</div>
                ) : (
                  filteredSubWorkflows.map((sub) => (
                    <button key={sub.id} type='button' onClick={() => insertNodeIntoActive(createNodeFromSubSequential(sub), nodePickerInsertAfterId)} className='w-full text-left rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/50 hover:border-[var(--cp-accent-bg)] hover:bg-[var(--cp-sidebar-hover)] p-3 transition-colors cursor-pointer flex items-center justify-between gap-3'>
                      <div className='min-w-0 flex-1'>
                        <div className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>{sub.nom}</div>
                        <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>
                          <span className='font-mono'>{sub.referenceCode}</span> · {sub.nodes.length} node(s)
                        </div>
                      </div>
                      <span className='text-xs font-semibold text-[var(--cp-accent-bg)] shrink-0'>Imbriquer +</span>
                    </button>
                  ))
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Agent Node Inspector Modal (Variables + Checklist à respecter + cURL + Contexte Data + Drive) */}
      {agentInspectorOpen && activeSelectedNode?.sourceKind === 'agent_node' && activeSelectedNode.dataConfig && <DataNodeInspectorModal open={agentInspectorOpen} nodeName={activeSelectedNode.name} config={activeSelectedNode.dataConfig} targetLabel={`Slide Menu B · ${activeSelectedNode.name}`} precedingNodes={precedingNodesForInspector} onClose={() => setAgentInspectorOpen(false)} onSave={(nextCfg) => handleUpdateAgentDataConfig(activeSelectedNode.id, nextCfg)} />}
    </div>
  );
};

export default SequentialWorkflowBuilderView;
