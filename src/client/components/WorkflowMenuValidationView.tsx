import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  Layers,
  MessageSquarePlus,
  Play,
  ShieldCheck,
  Sparkles,
  Trash2,
  Workflow,
} from 'lucide-react';
import { clientApi } from '../api';
import type { ClientUser } from '../types';
import type {
  SequentialWorkflowDefinition,
  SequentialWorkflowNode,
  WorkflowValidationStatus,
} from '../types/clientWorkflow';
import { cloneTreeNodeWithNewIds, generateCollaborativeReference, nextWorkflowNodeId } from '../utils/clientWorkflowEngine';
import { ensureUniqueSequentialNodeIds, saveSequentialWorkflowsLocal } from '../utils/sequentialWorkflowEngine';
import { cloneDataConfig } from '../utils/workflowDataNodes';
import ConversationalTreeValidation, { type ConversationalTreeItem } from './ConversationalTreeValidation';

export interface WorkflowMenuValidationViewProps {
  user: ClientUser;
  sequentialWorkflows: SequentialWorkflowDefinition[];
  onUpdateWorkflows: (next: SequentialWorkflowDefinition[]) => void;
  onTestInSequential: (workflowId: string) => void;
  onReturnToAgent: (workflow: SequentialWorkflowDefinition) => void;
  onGoToOnboarding: () => void;
}

function getEffectiveWorkflowStatus(wf: SequentialWorkflowDefinition): WorkflowValidationStatus {
  if (wf.validationStatus === 'valide' || wf.applied) return 'valide';
  return 'en_attente_validation';
}

function getEffectiveNodeStatus(
  node: SequentialWorkflowNode,
  wfStatus: WorkflowValidationStatus
): WorkflowValidationStatus {
  if (node.validationStatus) return node.validationStatus;
  return wfStatus;
}

function formatScenarioBadge(wf: SequentialWorkflowDefinition): string {
  if (wf.workflowCategory === 'dynamique') {
    return wf.createdByAgentMode === 'partner' ? 'Workflow dynamique · Partner' : 'Workflow dynamique · Intelligent';
  }
  if (wf.originScenario === 'scenario_3') return 'Scénario 3 · Skill Office';
  if (wf.originScenario === 'scenario_2') return 'Scénario 2 · Automatisation';
  if (wf.originScenario === 'scenario_1') return 'Scénario 1 · Menu Démarrer';
  return 'Workflow Séquentiel';
}

export const WorkflowMenuValidationView: React.FC<WorkflowMenuValidationViewProps> = ({
  user,
  sequentialWorkflows,
  onUpdateWorkflows,
  onTestInSequential,
  onReturnToAgent,
  onGoToOnboarding,
}) => {
  const [categoryTab, setCategoryTab] = useState<'pending' | 'validated' | 'dynamic'>('pending');
  const [nodesViewMode, setNodesViewMode] = useState<'treeview' | 'cards'>('treeview');
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string>(() => {
    const firstPending = sequentialWorkflows.find((w) => getEffectiveWorkflowStatus(w) === 'en_attente_validation');
    return firstPending?.id || sequentialWorkflows[0]?.id || '';
  });
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const pendingWorkflows = useMemo(
    () => sequentialWorkflows.filter((w) => getEffectiveWorkflowStatus(w) === 'en_attente_validation'),
    [sequentialWorkflows]
  );

  const validatedWorkflows = useMemo(
    () => sequentialWorkflows.filter((w) => getEffectiveWorkflowStatus(w) === 'valide'),
    [sequentialWorkflows]
  );

  const dynamicWorkflows = useMemo(
    () => sequentialWorkflows.filter((w) => w.workflowCategory === 'dynamique'),
    [sequentialWorkflows]
  );

  const visibleList = categoryTab === 'pending' ? pendingWorkflows : categoryTab === 'validated' ? validatedWorkflows : dynamicWorkflows;

  useEffect(() => {
    if (visibleList.length > 0 && !visibleList.some((w) => w.id === selectedWorkflowId)) {
      setSelectedWorkflowId(visibleList[0].id);
    } else if (visibleList.length === 0) {
      const otherList = categoryTab === 'pending' ? validatedWorkflows : pendingWorkflows;
      if (otherList.length > 0 && !sequentialWorkflows.some((w) => w.id === selectedWorkflowId)) {
        setSelectedWorkflowId(otherList[0].id);
      }
    }
  }, [categoryTab, dynamicWorkflows, pendingWorkflows, selectedWorkflowId, sequentialWorkflows, validatedWorkflows, visibleList]);

  const selectedWorkflow = useMemo(
    () => visibleList.find((w) => w.id === selectedWorkflowId) || sequentialWorkflows.find((w) => w.id === selectedWorkflowId) || visibleList[0] || sequentialWorkflows[0] || null,
    [selectedWorkflowId, sequentialWorkflows, visibleList]
  );

  const persistWorkflowList = async (rawNext: SequentialWorkflowDefinition[], successMessage: string) => {
    const deduped = ensureUniqueSequentialNodeIds(rawNext);
    onUpdateWorkflows(deduped);
    saveSequentialWorkflowsLocal(user.id, deduped);
    setSyncing(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await clientApi.saveSequentialWorkflows(deduped);
      if (res.success && Array.isArray(res.sequentialWorkflows)) {
        const serverDeduped = ensureUniqueSequentialNodeIds(res.sequentialWorkflows);
        onUpdateWorkflows(serverDeduped);
        saveSequentialWorkflowsLocal(user.id, serverDeduped);
      }
      setFeedback(successMessage);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sauvegarde locale effectuée (serveur indisponible).');
    } finally {
      setSyncing(false);
    }
  };

  const handleToggleWorkflowValidation = async (wf: SequentialWorkflowDefinition) => {
    const current = getEffectiveWorkflowStatus(wf);
    const nextStatus: WorkflowValidationStatus = current === 'valide' ? 'en_attente_validation' : 'valide';
    const nextApplied = nextStatus === 'valide';

    const nextList = sequentialWorkflows.map((item) =>
      item.id === wf.id
        ? {
            ...item,
            applied: nextApplied,
            validationStatus: nextStatus,
            updatedAt: Date.now(),
            nodes: item.nodes.map((n) => ({
              ...n,
              validationStatus: nextStatus === 'valide' ? 'valide' : n.validationStatus || 'en_attente_validation',
            })),
          }
        : item
    );

    await persistWorkflowList(
      nextList,
      nextStatus === 'valide'
        ? `Workflow « ${wf.nom} » et ses nodes validés et publiés dans la liste des workflows actifs.`
        : `Workflow « ${wf.nom} » repassé en attente de validation.`
    );
    if (nextStatus === 'valide') {
      setCategoryTab('validated');
      setSelectedWorkflowId(wf.id);
    } else {
      setCategoryTab('pending');
      setSelectedWorkflowId(wf.id);
    }
  };

  const handleToggleNodeValidation = async (wf: SequentialWorkflowDefinition, node: SequentialWorkflowNode) => {
    const wfStatus = getEffectiveWorkflowStatus(wf);
    const currentNodeStatus = getEffectiveNodeStatus(node, wfStatus);
    const nextNodeStatus: WorkflowValidationStatus =
      currentNodeStatus === 'valide' ? 'en_attente_validation' : 'valide';

    const nextList = sequentialWorkflows.map((item) => {
      if (item.id !== wf.id) return item;
      const updatedNodes = item.nodes.map((n) =>
        n.id === node.id ? { ...n, validationStatus: nextNodeStatus } : n
      );
      return {
        ...item,
        nodes: updatedNodes,
        updatedAt: Date.now(),
      };
    });

    await persistWorkflowList(
      nextList,
      nextNodeStatus === 'valide'
        ? `Node « ${node.name} » validé comme actif.`
        : `Node « ${node.name} » remis en attente de validation.`
    );
  };

  const handleDuplicateWorkflow = async (wf: SequentialWorkflowDefinition) => {
    const ref = generateCollaborativeReference();
    const clonedNodes = wf.nodes.map((n) => ({
      ...n,
      id: nextWorkflowNodeId('seq_node'),
      tree: n.tree ? cloneTreeNodeWithNewIds(n.tree) : n.tree,
      dataConfig: n.dataConfig ? cloneDataConfig(n.dataConfig) : undefined,
      validationStatus: 'en_attente_validation' as WorkflowValidationStatus,
    }));
    const copyWf: SequentialWorkflowDefinition = {
      ...wf,
      id: nextWorkflowNodeId('seq_wf'),
      nom: `${wf.nom} (copie)`,
      referenceCode: ref.reference,
      codeAlpha: ref.codeAlpha,
      codeNumerique: ref.codeNumerique,
      dateHeure: ref.dateHeure,
      nodes: clonedNodes,
      createdAt: ref.dateHeure,
      updatedAt: Date.now(),
      applied: false,
      validationStatus: 'en_attente_validation',
    };
    await persistWorkflowList([copyWf, ...sequentialWorkflows], `Workflow « ${copyWf.nom} » dupliqué en attente de validation.`);
    setCategoryTab('pending');
    setSelectedWorkflowId(copyWf.id);
  };

  const handleDeleteWorkflow = async (wf: SequentialWorkflowDefinition) => {
    const remaining = sequentialWorkflows.filter((item) => item.id !== wf.id);
    await persistWorkflowList(remaining, `Workflow « ${wf.nom} » supprimé.`);
  };

  const selectedStatus = selectedWorkflow ? getEffectiveWorkflowStatus(selectedWorkflow) : 'en_attente_validation';
  const validatedNodesCount = selectedWorkflow
    ? selectedWorkflow.nodes.filter((n) => getEffectiveNodeStatus(n, selectedStatus) === 'valide').length
    : 0;

  return (
    <div className='flex-1 flex flex-col min-h-0 overflow-hidden bg-[var(--cp-canvas-bg)]'>
      {/* Header Banner */}
      <div className='shrink-0 border-b border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-4 sm:px-6 py-3.5'>
        <div className='mx-auto max-w-6xl flex flex-wrap items-center justify-between gap-3'>
          <div className='space-y-0.5'>
            <div className='flex items-center gap-2'>
              <Layers className='w-4 h-4 text-[var(--cp-accent-bg)]' />
              <h2 className='text-sm sm:text-base font-semibold text-[var(--cp-text-primary)]'>
                12. Workflow builder - Menu · Validation &amp; Activation
              </h2>
            </div>
            <p className='text-xs text-[var(--cp-text-muted)]'>
              Retrouvez ici les workflows générés par l’Agent, testez-les dans le pipeline séquentiel, repartez voir l’Agent pour itérer, puis validez chaque workflow et chaque node pour les activer.
            </p>
          </div>

          <div className='flex flex-wrap items-center gap-2'>
            <button
              type='button'
              onClick={onGoToOnboarding}
              className='inline-flex items-center gap-1.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] px-3 py-1.5 text-xs font-medium text-[var(--cp-text-primary)] cursor-pointer'
            >
              <Sparkles className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' />
              <span>Nouvel onboarding / automatisation</span>
            </button>
          </div>
        </div>
      </div>

      {/* Category Switcher + Feedback */}
      <div className='shrink-0 border-b border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-4 sm:px-6 py-2.5'>
        <div className='mx-auto max-w-6xl flex flex-wrap items-center justify-between gap-3'>
          <div className='inline-flex flex-wrap items-center rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-1 gap-1'>
            <button
              type='button'
              onClick={() => setCategoryTab('pending')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${categoryTab === 'pending' ? 'cp-accent-btn' : 'text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'}`}
            >
              <Clock className='w-3.5 h-3.5' />
              <span>Workflows en attente de validation</span>
              <span className='rounded-md bg-black/15 dark:bg-white/15 px-1.5 py-0.5 text-[10.5px] font-mono tabular-nums'>
                {pendingWorkflows.length}
              </span>
            </button>

            <button
              type='button'
              onClick={() => setCategoryTab('validated')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${categoryTab === 'validated' ? 'cp-accent-btn' : 'text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'}`}
            >
              <ShieldCheck className='w-3.5 h-3.5' />
              <span>Workflows validés (Actifs)</span>
              <span className='rounded-md bg-black/15 dark:bg-white/15 px-1.5 py-0.5 text-[10.5px] font-mono tabular-nums'>
                {validatedWorkflows.length}
              </span>
            </button>

            <button
              type='button'
              onClick={() => setCategoryTab('dynamic')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${categoryTab === 'dynamic' ? 'cp-accent-btn' : 'text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'}`}
            >
              <Sparkles className='w-3.5 h-3.5' />
              <span>Workflows dynamiques</span>
              <span className='rounded-md bg-black/15 dark:bg-white/15 px-1.5 py-0.5 text-[10.5px] font-mono tabular-nums'>
                {dynamicWorkflows.length}
              </span>
            </button>
          </div>

          <div className='text-[11px] text-[var(--cp-text-muted)]'>
            {syncing ? 'Synchronisation en cours…' : `${sequentialWorkflows.length} workflow(s) séquentiel(s) au total`}
          </div>
        </div>
      </div>

      {/* Main Split Body */}
      <div className='flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5'>
        <div className='mx-auto max-w-6xl space-y-4'>
          {feedback && (
            <div className='rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2'>
              <span>{feedback}</span>
              {selectedWorkflow && (
                <button
                  type='button'
                  onClick={() => onTestInSequential(selectedWorkflow.id)}
                  className='underline font-semibold cursor-pointer whitespace-nowrap'
                >
                  Ouvrir dans Séquentiel →
                </button>
              )}
            </div>
          )}

          {errorMsg && (
            <div className='rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-2.5 text-xs font-medium text-red-600 dark:text-red-300'>
              {errorMsg}
            </div>
          )}

          <div className='grid grid-cols-1 lg:grid-cols-12 gap-4 items-start'>
            {/* Left Column: Workflow Cards List */}
            <div className='lg:col-span-5 space-y-2.5'>
              <div className='flex items-center justify-between text-xs font-semibold text-[var(--cp-text-secondary)] px-1'>
                <span>
                  {categoryTab === 'pending'
                    ? 'À tester / ajuster avec l’Agent avant validation'
                    : categoryTab === 'validated'
                      ? 'Workflows actifs visibles dans Démarrer & Séquentiel'
                      : 'Combinaisons de nodes générées à la volée par les Agents'}
                </span>
                <span className='font-mono text-[11px] tabular-nums'>{visibleList.length}</span>
              </div>

              {visibleList.length === 0 ? (
                <div className='rounded-2xl border border-dashed border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-6 text-center space-y-3'>
                  <p className='text-xs text-[var(--cp-text-muted)]'>
                    {categoryTab === 'pending'
                      ? 'Aucun workflow en attente de validation. Modélisez un scénario dans 04. Besoins pour en générer un.'
                      : categoryTab === 'validated'
                        ? 'Aucun workflow validé pour le moment. Sélectionnez un workflow en attente et cliquez sur Valider.'
                        : 'Aucun workflow dynamique créé pour le moment. Demandez à l’Agent Intelligent ou Partner de combiner plusieurs nodes/logiciels à la volée.'}
                  </p>
                  {categoryTab !== 'dynamic' && (
                    <button
                      type='button'
                      onClick={categoryTab === 'pending' ? onGoToOnboarding : () => setCategoryTab('pending')}
                      className='inline-flex items-center gap-1.5 rounded-full cp-accent-btn px-4 py-2 text-xs font-semibold cursor-pointer'
                    >
                      <span>
                        {categoryTab === 'pending' ? 'Créer via 04. Besoins' : 'Voir les workflows en attente'}
                      </span>
                      <ArrowRight className='w-3.5 h-3.5' />
                    </button>
                  )}
                </div>
              ) : (
                visibleList.map((wf) => {
                  const status = getEffectiveWorkflowStatus(wf);
                  const isSelected = selectedWorkflow?.id === wf.id;
                  const activeNodesCount = wf.nodes.filter(
                    (n) => getEffectiveNodeStatus(n, status) === 'valide'
                  ).length;

                  return (
                    <button
                      key={wf.id}
                      type='button'
                      onClick={() => setSelectedWorkflowId(wf.id)}
                      className={`w-full text-left rounded-2xl border p-3.5 space-y-2 transition-all cursor-pointer ${isSelected ? 'border-[var(--cp-accent-bg)] bg-[var(--cp-surface-bg)] ring-1 ring-[var(--cp-accent-bg)] shadow-xs' : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:border-[var(--cp-border-strong)]'}`}
                    >
                      <div className='flex items-start justify-between gap-2'>
                        <div className='min-w-0 flex-1'>
                          <div className='flex items-center gap-2'>
                            <Workflow className='w-3.5 h-3.5 text-[var(--cp-accent-bg)] shrink-0' />
                            <span className='text-xs sm:text-sm font-semibold text-[var(--cp-text-primary)] truncate'>
                              {wf.nom}
                            </span>
                          </div>
                          <div className='mt-0.5 text-[11px] font-mono text-[var(--cp-text-muted)]'>
                            {wf.referenceCode} · {wf.nodes.length} node(s)
                          </div>
                        </div>

                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-semibold shrink-0 ${status === 'valide' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'}`}
                        >
                          {status === 'valide' ? 'Validé · Actif' : 'En attente'}
                        </span>
                      </div>

                      <div className='flex flex-wrap items-center gap-1.5 text-[10.5px] text-[var(--cp-text-secondary)]'>
                        <span className='rounded-md border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-2 py-0.5'>
                          {formatScenarioBadge(wf)}
                        </span>
                        {wf.businessProfile && (
                          <span className='rounded-md border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-2 py-0.5 truncate max-w-[180px]'>
                            {wf.businessProfile}
                          </span>
                        )}
                        <span className='text-[var(--cp-text-muted)] ml-auto'>
                          {activeNodesCount}/{wf.nodes.length} node(s) validé(s)
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Right Column: Selected Workflow Actions & Node Validation Inspector */}
            <div className='lg:col-span-7'>
              {selectedWorkflow ? (
                <div className='rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-4 sm:p-5 space-y-5 shadow-xs'>
                  {/* Workflow Detail Header */}
                  <div className='flex flex-wrap items-start justify-between gap-3 border-b border-[var(--cp-border-subtle)] pb-4'>
                    <div className='space-y-1 min-w-0 flex-1'>
                      <div className='flex flex-wrap items-center gap-2'>
                        <span className='font-mono text-[11px] font-semibold text-[var(--cp-accent-bg)]'>
                          {selectedWorkflow.referenceCode}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10.5px] font-semibold ${selectedStatus === 'valide' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'}`}
                        >
                          {selectedStatus === 'valide' ? 'Workflow validé (Actif)' : 'En attente de validation'}
                        </span>
                      </div>
                      <h3 className='text-sm sm:text-base font-bold text-[var(--cp-text-primary)]'>
                        {selectedWorkflow.nom}
                      </h3>
                      {selectedWorkflow.description && (
                        <p className='text-xs text-[var(--cp-text-muted)] leading-relaxed'>
                          {selectedWorkflow.description}
                        </p>
                      )}
                      <div className='flex flex-wrap gap-2 pt-1 text-[11px] text-[var(--cp-text-secondary)]'>
                        <span>{formatScenarioBadge(selectedWorkflow)}</span>
                        {selectedWorkflow.businessProfile && <span>· Profil : {selectedWorkflow.businessProfile}</span>}
                        {selectedWorkflow.periodicityDetail && (
                          <span>
                            · Périodicité : {selectedWorkflow.periodicityMode === 'ponctuel' ? 'Plan' : 'Mission'} (
                            {selectedWorkflow.periodicityDetail})
                          </span>
                        )}
                      </div>
                      {selectedWorkflow.originPrompt && (
                        <div className='mt-2 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-2 text-[11px] text-[var(--cp-text-secondary)]'>
                          <strong className='text-[var(--cp-text-primary)]'>Demande initiale :</strong> {selectedWorkflow.originPrompt}
                        </div>
                      )}
                    </div>

                    <div className='flex items-center gap-1.5 shrink-0'>
                      <button
                        type='button'
                        onClick={() => void handleDuplicateWorkflow(selectedWorkflow)}
                        title='Dupliquer ce workflow'
                        className='rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] p-1.5 text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'
                      >
                        <Copy className='w-3.5 h-3.5' />
                      </button>
                      <button
                        type='button'
                        onClick={() => void handleDeleteWorkflow(selectedWorkflow)}
                        title='Supprimer ce workflow'
                        className='rounded-lg border border-red-500/25 bg-red-500/10 p-1.5 text-red-500 hover:bg-red-500/20 cursor-pointer'
                      >
                        <Trash2 className='w-3.5 h-3.5' />
                      </button>
                    </div>
                  </div>

                  {/* Primary Action Bar (Tester / Retour Agent / Valider) */}
                  <div className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/70 p-3.5 space-y-2.5'>
                    <div className='text-[11px] font-semibold text-[var(--cp-text-secondary)] uppercase tracking-wide'>
                      Actions sur ce workflow
                    </div>
                    <div className='flex flex-wrap items-center gap-2'>
                      <button
                        type='button'
                        onClick={() => onTestInSequential(selectedWorkflow.id)}
                        className='inline-flex items-center gap-1.5 rounded-xl border border-[var(--cp-border-strong)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] px-3.5 py-2 text-xs font-semibold text-[var(--cp-text-primary)] cursor-pointer'
                      >
                        <Play className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' />
                        <span>1. Tester dans Workflow séquentiel</span>
                      </button>

                      <button
                        type='button'
                        onClick={() => onReturnToAgent(selectedWorkflow)}
                        className='inline-flex items-center gap-1.5 rounded-xl border border-[var(--cp-border-strong)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] px-3.5 py-2 text-xs font-semibold text-[var(--cp-text-primary)] cursor-pointer'
                      >
                        <MessageSquarePlus className='w-3.5 h-3.5 text-amber-500' />
                        <span>2. Repartir voir l’Agent (Retour / Actualiser)</span>
                      </button>

                      <button
                        type='button'
                        disabled={syncing}
                        onClick={() => void handleToggleWorkflowValidation(selectedWorkflow)}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer ${selectedStatus === 'valide' ? 'border border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300' : 'cp-accent-btn shadow-xs'}`}
                      >
                        <CheckCircle2 className='w-3.5 h-3.5' />
                        <span>
                          {selectedStatus === 'valide'
                            ? 'Repasser en attente'
                            : '3. Valider le workflow (Actif)'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Feedback History if iterated with Agent */}
                  {selectedWorkflow.feedbackHistory && selectedWorkflow.feedbackHistory.length > 0 && (
                    <div className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] p-3 space-y-1.5'>
                      <div className='text-[11px] font-semibold text-[var(--cp-text-secondary)]'>
                        Historique des retours avec l’Agent ({selectedWorkflow.feedbackHistory.length})
                      </div>
                      <div className='space-y-1 max-h-28 overflow-y-auto'>
                        {selectedWorkflow.feedbackHistory.map((fb) => (
                          <div key={fb.id} className='text-[11px] text-[var(--cp-text-muted)]'>
                            • {fb.message}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Per-Node Validation Section (TreeView par défaut pour validations massives) */}
                  <div className='space-y-2.5'>
                    <div className='flex flex-wrap items-center justify-between gap-2'>
                      <div>
                        <h4 className='text-xs sm:text-sm font-semibold text-[var(--cp-text-primary)]'>
                          Nodes séquentiels associés ({validatedNodesCount}/{selectedWorkflow.nodes.length} validé(s))
                        </h4>
                        <p className='text-[11px] text-[var(--cp-text-muted)]'>
                          Cochez les nodes dans le TreeView pour les valider collectivement ou individuellement dans les workflows actifs.
                        </p>
                      </div>

                      {selectedWorkflow.nodes.length > 0 && (
                        <div className='inline-flex items-center rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] p-0.5 text-[11px]'>
                          <button
                            type='button'
                            onClick={() => setNodesViewMode('treeview')}
                            className={`px-2.5 py-1 rounded-md cursor-pointer ${nodesViewMode === 'treeview' ? 'cp-accent-btn font-semibold' : 'text-[var(--cp-text-secondary)]'}`}
                          >
                            TreeView
                          </button>
                          <button
                            type='button'
                            onClick={() => setNodesViewMode('cards')}
                            className={`px-2.5 py-1 rounded-md cursor-pointer ${nodesViewMode === 'cards' ? 'cp-accent-btn font-semibold' : 'text-[var(--cp-text-secondary)]'}`}
                          >
                            Détail
                          </button>
                        </div>
                      )}
                    </div>

                    {selectedWorkflow.nodes.length === 0 ? (
                      <div className='rounded-xl border border-dashed border-[var(--cp-border-subtle)] p-4 text-xs text-[var(--cp-text-muted)] text-center'>
                        Ce workflow ne contient encore aucun node séquentiel.
                      </div>
                    ) : nodesViewMode === 'treeview' ? (
                      (() => {
                        const treeItems: ConversationalTreeItem[] = [
                          {
                            id: `wf_tree_${selectedWorkflow.id}`,
                            label: `${selectedWorkflow.nom} (${selectedWorkflow.nodes.length} nodes)`,
                            meta: selectedWorkflow.businessProfile || 'Pipeline séquentiel',
                            expanded: true,
                            selectable: true,
                            checked:
                              selectedWorkflow.nodes.length > 0 &&
                              selectedWorkflow.nodes.every(
                                (n) => getEffectiveNodeStatus(n, selectedStatus) === 'valide'
                              ),
                            children: selectedWorkflow.nodes.map((node, idx) => {
                              const nodeValid = getEffectiveNodeStatus(node, selectedStatus) === 'valide';
                              const detailLeaves: ConversationalTreeItem[] = [];
                              if (node.taskMeta) {
                                detailLeaves.push({
                                  id: `${node.id}_meta`,
                                  label: node.taskMeta.tache || node.name,
                                  meta: `Doc: ${node.taskMeta.document || '—'} · Résultat: ${node.taskMeta.resultat || '—'} · Rubrique: ${node.taskMeta.rubrique || '—'}`,
                                  selectable: false,
                                });
                              }
                              if (node.dataConfig && node.dataConfig.variables.length > 0) {
                                detailLeaves.push({
                                  id: `${node.id}_vars`,
                                  label: `Variables (${node.dataConfig.variables.length})`,
                                  meta: node.dataConfig.variables
                                    .slice(0, 4)
                                    .map((v) => `${v.key}: ${v.value || 'auto'}`)
                                    .join(' · '),
                                  selectable: false,
                                });
                              }
                              return {
                                id: node.id,
                                label: `${String(idx + 1).padStart(2, '0')}. ${node.name}`,
                                meta: `${nodeValid ? 'Validé (Actif)' : 'En attente'} · ${node.matchedReasoning || node.commandUserId || node.agentCatalogId || node.sourceKind}`,
                                checked: nodeValid,
                                expanded: false,
                                selectable: true,
                                children: detailLeaves,
                              };
                            }),
                          },
                        ];

                        return (
                          <ConversationalTreeValidation
                            title='Arborescence de validation des nodes'
                            nodes={treeItems}
                            searchable={selectedWorkflow.nodes.length > 5}
                            searchPlaceholder='Filtrer un node...'
                            maxHeightClass='max-h-96'
                            onChangeNodes={(nextTree) => {
                              const root = nextTree[0];
                              const checkedMap = new Map<string, boolean>();
                              for (const child of root?.children || []) {
                                checkedMap.set(child.id, Boolean(child.checked));
                              }
                              const nextList = sequentialWorkflows.map((item) => {
                                if (item.id !== selectedWorkflow.id) return item;
                                return {
                                  ...item,
                                  updatedAt: Date.now(),
                                  nodes: item.nodes.map((n) => ({
                                    ...n,
                                    validationStatus: checkedMap.get(n.id) ? ('valide' as WorkflowValidationStatus) : ('en_attente_validation' as WorkflowValidationStatus),
                                  })),
                                };
                              });
                              void persistWorkflowList(nextList, 'Statut de validation des nodes mis à jour.');
                            }}
                          />
                        );
                      })()
                    ) : (
                      <div className='space-y-2'>
                        {selectedWorkflow.nodes.map((node, idx) => {
                          const nodeStatus = getEffectiveNodeStatus(node, selectedStatus);
                          const isNodeValid = nodeStatus === 'valide';

                          return (
                            <div
                              key={node.id}
                              className={`rounded-xl border p-3 space-y-2 transition-colors ${isNodeValid ? 'border-emerald-500/35 bg-emerald-500/5' : 'border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/60'}`}
                            >
                              <div className='flex flex-wrap items-start justify-between gap-2'>
                                <div className='flex items-start gap-2.5 min-w-0 flex-1'>
                                  <span className='w-6 h-6 rounded-lg bg-[var(--cp-surface-bg)] border border-[var(--cp-border-subtle)] flex items-center justify-center font-mono text-[11px] font-bold shrink-0'>
                                    {String(idx + 1).padStart(2, '0')}
                                  </span>
                                  <div className='min-w-0 flex-1 space-y-0.5'>
                                    <div className='flex flex-wrap items-center gap-1.5'>
                                      <span className='text-xs font-semibold text-[var(--cp-text-primary)]'>
                                        {node.name}
                                      </span>
                                      <span className='rounded bg-[var(--cp-surface-bg)] border border-[var(--cp-border-subtle)] px-1.5 py-0.5 text-[10px] font-mono text-[var(--cp-text-muted)]'>
                                        {node.sourceKind === 'agent_node'
                                          ? node.agentCatalogId || 'agent_node'
                                          : node.commandUserId || node.sourceKind}
                                      </span>
                                    </div>
                                    {node.matchedReasoning && (
                                      <div className='text-[11px] text-[var(--cp-text-secondary)] flex items-start gap-1'>
                                        <Bot className='w-3 h-3 mt-0.5 text-[var(--cp-accent-bg)] shrink-0' />
                                        <span>{node.matchedReasoning}</span>
                                      </div>
                                    )}
                                  </div>
                                </div>

                                <button
                                  type='button'
                                  disabled={syncing}
                                  onClick={() => void handleToggleNodeValidation(selectedWorkflow, node)}
                                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer shrink-0 transition-colors ${isNodeValid ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35' : 'border border-[var(--cp-border-strong)] bg-[var(--cp-surface-bg)] text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)]'}`}
                                >
                                  <Check className='w-3 h-3' />
                                  <span>{isNodeValid ? 'Node validé (Actif)' : 'Valider ce node'}</span>
                                </button>
                              </div>

                              {node.taskMeta && (
                                <div className='grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1.5 border-t border-[var(--cp-border-subtle)] text-[10.5px] text-[var(--cp-text-muted)]'>
                                  <div>
                                    <strong className='text-[var(--cp-text-secondary)]'>Tâche :</strong>{' '}
                                    {node.taskMeta.tache || '—'}
                                  </div>
                                  <div>
                                    <strong className='text-[var(--cp-text-secondary)]'>Document :</strong>{' '}
                                    {node.taskMeta.document || '—'}
                                  </div>
                                  <div>
                                    <strong className='text-[var(--cp-text-secondary)]'>Résultat :</strong>{' '}
                                    {node.taskMeta.resultat || '—'}
                                  </div>
                                  <div>
                                    <strong className='text-[var(--cp-text-secondary)]'>Rubrique :</strong>{' '}
                                    {node.taskMeta.rubrique || '—'}
                                  </div>
                                  {node.taskMeta.actions && node.taskMeta.actions.length > 0 && (
                                    <div className='sm:col-span-2 flex items-center gap-1 text-[var(--cp-accent-bg)]'>
                                      <FileText className='w-3 h-3 shrink-0' />
                                      <span>
                                        {node.taskMeta.actions.length} action(s) détaillée(s) rattachée(s)
                                      </span>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className='rounded-2xl border border-dashed border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-8 text-center text-xs text-[var(--cp-text-muted)]'>
                  Sélectionnez un workflow dans la liste de gauche pour consulter ses nodes, le tester ou le valider.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WorkflowMenuValidationView;
