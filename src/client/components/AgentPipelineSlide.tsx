import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronRight,
  Loader2,
  PanelLeftClose,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Workflow,
  X,
} from 'lucide-react';
import type {
  ClientIntegratedCommand,
  SequentialNodeExecutionResult,
  SequentialNodeSourceKind,
  SequentialWorkflowDefinition,
  SequentialWorkflowNode,
} from '../types/clientWorkflow';
import {
  createNodeFromAgentCatalog,
  createNodeFromCommandBuilder,
  createNodeFromCommandUser,
  createNodeFromSubSequential,
  flattenSequentialExecutableSteps,
  SEQUENTIAL_NODE_MODE_OPTIONS,
} from '../utils/sequentialWorkflowEngine';
import { WORKFLOW_DATA_CATALOG } from '../utils/workflowDataNodes';
import type { CommandUserPreset } from './DemarrerMenu';
import WorkflowDataIcon from './WorkflowDataIcon';

export interface AgentPipelineSlideProps {
  open: boolean;
  onToggleOpen: (open: boolean) => void;
  workflows: SequentialWorkflowDefinition[];
  activeWorkflow: SequentialWorkflowDefinition | null;
  onSelectWorkflow: (workflowId: string) => void;
  commandBuilders: ClientIntegratedCommand[];
  commandUserPresets: CommandUserPreset[];
  stepResults: Record<string, SequentialNodeExecutionResult>;
  isExecuting: boolean;
  onRunPipeline: (startFromNodeId?: string) => Promise<void>;
  onInsertNode: (node: SequentialWorkflowNode, insertAfterId: string | null) => void;
  onMoveNode: (nodeId: string, dir: 'up' | 'down') => void;
  onToggleNodeEnabled: (nodeId: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onOpenExecutionSlide: () => void;
  onInspectNodeResult: (stepKey: string) => void;
}

export const AgentPipelineSlide: React.FC<AgentPipelineSlideProps> = ({
  open,
  onToggleOpen,
  workflows,
  activeWorkflow,
  onSelectWorkflow,
  commandBuilders,
  commandUserPresets,
  stepResults,
  isExecuting,
  onRunPipeline,
  onInsertNode,
  onMoveNode,
  onToggleNodeEnabled,
  onDeleteNode,
  onOpenExecutionSlide,
  onInspectNodeResult,
}) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [insertAfterId, setInsertAfterId] = useState<string | null>(null);
  const [pickerTab, setPickerTab] = useState<SequentialNodeSourceKind>('command_user');
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerLogicielFilter, setPickerLogicielFilter] = useState<string>('all');

  const executableSteps = useMemo(() => {
    if (!activeWorkflow) return [];
    return flattenSequentialExecutableSteps(activeWorkflow, workflows);
  }, [activeWorkflow, workflows]);

  const completedCount = useMemo(
    () => executableSteps.filter((s) => stepResults[s.stepKey]?.status === 'success').length,
    [executableSteps, stepResults]
  );

  const getNodeRuntimeStatus = (node: SequentialWorkflowNode): 'idle' | 'running' | 'success' | 'error' => {
    if (node.sourceKind === 'sequential_subflow') {
      const sub = workflows.find((w) => w.id === node.subSequentialWorkflowId);
      if (!sub || sub.nodes.length === 0) return 'idle';
      const subStatuses = sub.nodes.map((sn) => {
        const matchingStep = executableSteps.find((s) => s.nodeId === sn.id);
        return (matchingStep ? stepResults[matchingStep.stepKey]?.status : undefined) || 'idle';
      });
      if (subStatuses.includes('running')) return 'running';
      if (subStatuses.includes('error')) return 'error';
      if (subStatuses.every((s) => s === 'success')) return 'success';
      return 'idle';
    }
    const matchingStep = executableSteps.find((s) => s.nodeId === node.id);
    if (!matchingStep) return 'idle';
    return stepResults[matchingStep.stepKey]?.status || 'idle';
  };

  const availableLogiciels = useMemo(
    () => Array.from(new Set(commandUserPresets.map((p) => p.logicielLabel))),
    [commandUserPresets]
  );

  const filteredCommandBuilders = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return commandBuilders;
    return commandBuilders.filter(
      (c) =>
        c.etapeName.toLowerCase().includes(q) ||
        c.categoryName.toLowerCase().includes(q) ||
        (c.activite || '').toLowerCase().includes(q) ||
        c.referenceCode.toLowerCase().includes(q)
    );
  }, [commandBuilders, pickerSearch]);

  const filteredCommandUsers = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return commandUserPresets.filter((p) => {
      if (pickerLogicielFilter !== 'all' && p.logicielLabel !== pickerLogicielFilter) return false;
      if (!q) return true;
      return (
        p.label.toLowerCase().includes(q) ||
        p.logicielLabel.toLowerCase().includes(q) ||
        p.phaseLabel.toLowerCase().includes(q) ||
        (p.cycleLabel || '').toLowerCase().includes(q) ||
        p.referenceCode.toLowerCase().includes(q)
      );
    });
  }, [commandUserPresets, pickerLogicielFilter, pickerSearch]);

  const pipelineAgentItems = useMemo(
    () => WORKFLOW_DATA_CATALOG.filter((item) => item.availableInPipelineA),
    []
  );

  const filteredAgentNodes = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return pipelineAgentItems;
    return pipelineAgentItems.filter(
      (item) =>
        item.shortLabel.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
    );
  }, [pickerSearch, pipelineAgentItems]);

  const filteredSubWorkflows = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return workflows.filter((w) => {
      if (activeWorkflow && w.id === activeWorkflow.id) return false;
      if (!q) return true;
      return w.nom.toLowerCase().includes(q) || w.referenceCode.toLowerCase().includes(q);
    });
  }, [activeWorkflow, pickerSearch, workflows]);

  const openPicker = (afterId: string | null) => {
    setInsertAfterId(afterId);
    setPickerOpen(true);
  };

  if (!open) {
    return (
      <aside className='w-11 shrink-0 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col items-center justify-between py-2.5 select-none'>
        <div className='flex flex-col items-center gap-3'>
          <button
            type='button'
            onClick={() => onToggleOpen(true)}
            title='Déplier Pipeline séquentiel'
            className='w-7 h-7 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] flex items-center justify-center text-[var(--cp-text-primary)] cursor-pointer'
          >
            <ChevronRight className='w-3.5 h-3.5' />
          </button>
          <Workflow className='w-4 h-4 text-[var(--cp-accent-bg)]' />
          <span
            className='text-[11px] font-semibold text-[var(--cp-text-secondary)] tracking-wide whitespace-nowrap'
            style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
          >
            Pipeline séquentiel
          </span>
          <span className='w-6 h-6 rounded-full bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] text-[11px] font-mono font-bold tabular-nums flex items-center justify-center'>
            {activeWorkflow?.nodes.length || 0}
          </span>
        </div>

        <button
          type='button'
          onClick={() => openPicker(null)}
          title='Ajouter un node au pipeline'
          className='w-7 h-7 rounded-lg cp-accent-btn flex items-center justify-center cursor-pointer'
        >
          <Plus className='w-3.5 h-3.5' />
        </button>
      </aside>
    );
  }

  return (
    <>
      <aside className='w-[290px] sm:w-[325px] shrink-0 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col min-h-0 overflow-hidden'>
        {/* Header */}
        <div className='shrink-0 px-3.5 py-2.5 border-b border-[var(--cp-border-subtle)] space-y-2'>
          <div className='flex items-center justify-between gap-2'>
            <div className='min-w-0'>
              <div className='flex items-center gap-1.5'>
                <Workflow className='w-3.5 h-3.5 text-[var(--cp-accent-bg)] shrink-0' />
                <span className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>Pipeline séquentiel</span>
                {activeWorkflow?.workflowCategory === 'dynamique' && (
                  <span className='inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9.5px] font-semibold bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] shrink-0'>
                    <Sparkles className='w-2.5 h-2.5' />
                    Dynamique
                  </span>
                )}
              </div>
              <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>
                Début → Nodes → Accordéon / .doc
              </div>
            </div>

            <div className='flex items-center gap-1 shrink-0'>
              <button
                type='button'
                onClick={() => openPicker(null)}
                className='inline-flex items-center gap-1 rounded-lg cp-accent-btn px-2 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap'
              >
                <Plus className='w-3 h-3' />
                <span>Node</span>
              </button>
              <button
                type='button'
                onClick={() => onToggleOpen(false)}
                title='Replier Pipeline séquentiel'
                className='p-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)] cursor-pointer'
              >
                <PanelLeftClose className='w-3.5 h-3.5' />
              </button>
            </div>
          </div>

          {workflows.length > 0 && (
            <select
              aria-label='Workflow actif dans le pipeline'
              value={activeWorkflow?.id || ''}
              onChange={(e) => onSelectWorkflow(e.target.value)}
              className='w-full rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-2.5 py-1.5 text-[11.5px] font-medium text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)] cursor-pointer'
            >
              {workflows.map((wf) => (
                <option key={wf.id} value={wf.id} className='bg-[var(--cp-surface-bg)] text-[var(--cp-text-primary)]'>
                  {wf.workflowCategory === 'dynamique' ? '⚡ ' : ''}
                  {wf.nom} ({wf.referenceCode})
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Vertical Make/n8n Flow Canvas */}
        <div className='flex-1 overflow-y-auto p-3 space-y-0 bg-[var(--cp-canvas-bg)]/45'>
          {/* Début Trigger */}
          <div className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-3 shadow-xs'>
            <div className='flex items-center justify-between gap-2'>
              <div className='flex items-center gap-2 min-w-0'>
                <div className='w-7 h-7 rounded-lg bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] flex items-center justify-center shrink-0'>
                  <Play className='w-3.5 h-3.5' />
                </div>
                <div className='min-w-0'>
                  <div className='text-xs font-semibold text-[var(--cp-text-primary)]'>Début · Déclencheur</div>
                  <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>
                    {activeWorkflow ? activeWorkflow.nom : 'Prêt à orchestrer'}
                  </div>
                </div>
              </div>
              <button
                type='button'
                disabled={!activeWorkflow || executableSteps.length === 0 || isExecuting}
                onClick={() => void onRunPipeline()}
                className='text-[11px] font-semibold text-[var(--cp-accent-bg)] hover:underline disabled:opacity-40 cursor-pointer whitespace-nowrap'
              >
                Lancer
              </button>
            </div>
          </div>

          <div className='flex flex-col items-center py-1'>
            <div className='w-0.5 h-4 bg-[var(--cp-border-strong)]' />
          </div>

          {(!activeWorkflow || activeWorkflow.nodes.length === 0) && (
            <div className='rounded-xl border border-dashed border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-4 text-center space-y-2.5'>
              <p className='text-xs text-[var(--cp-text-muted)]'>
                Aucun node dans ce pipeline. Ajoutez un Command builder, un node classique par logiciel ou demandez à l’Agent de combiner un workflow dynamique.
              </p>
              <button
                type='button'
                onClick={() => openPicker(null)}
                className='inline-flex items-center gap-1.5 rounded-lg cp-accent-btn px-3 py-1.5 text-xs font-semibold cursor-pointer'
              >
                <Plus className='w-3.5 h-3.5' />
                <span>Ajouter un node</span>
              </button>
            </div>
          )}

          {activeWorkflow?.nodes.map((node, idx) => {
            const runtimeStatus = getNodeRuntimeStatus(node);
            const matchingStep = executableSteps.find((s) => s.nodeId === node.id);
            const kindLabel =
              node.sourceKind === 'command_user'
                ? 'Command user'
                : node.sourceKind === 'sequential_subflow'
                  ? 'Séquentiel imbriqué'
                  : node.sourceKind === 'agent_node'
                    ? 'Agent / Node'
                    : 'Command builder';

            return (
              <React.Fragment key={node.id}>
                <div
                  onClick={() => {
                    if (matchingStep && stepResults[matchingStep.stepKey]) {
                      onInspectNodeResult(matchingStep.stepKey);
                    }
                  }}
                  className={`rounded-xl border bg-[var(--cp-surface-bg)] p-3 transition-all shadow-xs ${matchingStep && stepResults[matchingStep.stepKey] ? 'cursor-pointer' : ''} ${!node.enabled ? 'opacity-55' : ''} ${runtimeStatus === 'running' ? 'border-[var(--cp-accent-bg)] ring-2 ring-[var(--cp-accent-bg)]/40 animate-pulse' : 'border-[var(--cp-border-subtle)] hover:border-[var(--cp-border-strong)]'}`}
                >
                  <div className='flex items-start justify-between gap-2'>
                    <div className='flex items-start gap-2.5 min-w-0 flex-1'>
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 font-mono text-[11px] font-bold tabular-nums ${
                          runtimeStatus === 'success'
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : runtimeStatus === 'error'
                              ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                              : runtimeStatus === 'running'
                                ? 'cp-accent-btn'
                                : 'bg-[var(--cp-canvas-bg)] border border-[var(--cp-border-subtle)] text-[var(--cp-text-primary)]'
                        }`}
                      >
                        {runtimeStatus === 'running' ? (
                          <Loader2 className='w-3.5 h-3.5 animate-spin' />
                        ) : runtimeStatus === 'success' ? (
                          <Check className='w-3.5 h-3.5' />
                        ) : runtimeStatus === 'error' ? (
                          <AlertCircle className='w-3.5 h-3.5' />
                        ) : (
                          String(idx + 1).padStart(2, '0')
                        )}
                      </div>

                      <div className='min-w-0 flex-1 space-y-0.5'>
                        <div className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>{node.name}</div>
                        <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>
                          <span>{kindLabel}</span>
                          {node.softwareId && (
                            <>
                              <span aria-hidden='true'> · </span>
                              <span className='font-medium text-[var(--cp-text-secondary)]'>{node.softwareId}</span>
                            </>
                          )}
                          {node.mode && node.mode !== 'normal' && (
                            <>
                              <span aria-hidden='true'> · </span>
                              <span className='text-[var(--cp-accent-bg)]'>
                                {SEQUENTIAL_NODE_MODE_OPTIONS.find((m) => m.id === node.mode)?.label || node.mode}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`text-[10.5px] font-medium shrink-0 ${
                        runtimeStatus === 'success'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : runtimeStatus === 'error'
                            ? 'text-red-600 dark:text-red-400'
                            : runtimeStatus === 'running'
                              ? 'text-[var(--cp-accent-bg)]'
                              : 'text-[var(--cp-text-muted)]'
                      }`}
                    >
                      {runtimeStatus === 'running'
                        ? 'En cours'
                        : runtimeStatus === 'success'
                          ? 'Terminé'
                          : runtimeStatus === 'error'
                            ? 'Erreur'
                            : node.enabled
                              ? 'Prêt'
                              : 'Inactif'}
                    </span>
                  </div>

                  {/* Inline Node Controls */}
                  <div
                    className='mt-2.5 pt-2 border-t border-[var(--cp-border-subtle)] flex items-center justify-between gap-1'
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className='flex items-center gap-0.5'>
                      <button
                        type='button'
                        disabled={idx === 0}
                        onClick={() => onMoveNode(node.id, 'up')}
                        title='Monter'
                        className='p-1 rounded hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] disabled:opacity-30 cursor-pointer'
                      >
                        <ArrowUp className='w-3 h-3' />
                      </button>
                      <button
                        type='button'
                        disabled={idx === activeWorkflow.nodes.length - 1}
                        onClick={() => onMoveNode(node.id, 'down')}
                        title='Descendre'
                        className='p-1 rounded hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] disabled:opacity-30 cursor-pointer'
                      >
                        <ArrowDown className='w-3 h-3' />
                      </button>
                      <button
                        type='button'
                        disabled={isExecuting || !node.enabled}
                        onClick={() => void onRunPipeline(node.id)}
                        title='Exécuter depuis ce node'
                        className='p-1 rounded hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-accent-bg)] disabled:opacity-30 cursor-pointer'
                      >
                        <Play className='w-3 h-3' />
                      </button>
                    </div>

                    <div className='flex items-center gap-1'>
                      <button
                        type='button'
                        onClick={() => onToggleNodeEnabled(node.id)}
                        className='px-1.5 py-0.5 rounded text-[10.5px] font-medium text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'
                      >
                        {node.enabled ? 'Actif' : 'Inactif'}
                      </button>
                      <button
                        type='button'
                        onClick={() => onDeleteNode(node.id)}
                        title='Retirer ce node'
                        className='p-1 rounded hover:bg-red-500/10 text-[var(--cp-text-muted)] hover:text-red-500 cursor-pointer'
                      >
                        <Trash2 className='w-3 h-3' />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Connector + Insert */}
                <div className='flex flex-col items-center py-0.5'>
                  <div className={`w-0.5 h-2.5 ${runtimeStatus === 'running' ? 'bg-[var(--cp-accent-bg)]' : 'bg-[var(--cp-border-strong)]'}`} />
                  <button
                    type='button'
                    onClick={() => openPicker(node.id)}
                    title='Insérer un node ici'
                    className='w-5 h-5 rounded-full border border-[var(--cp-border-strong)] bg-[var(--cp-surface-bg)] hover:border-[var(--cp-accent-bg)] hover:text-[var(--cp-accent-bg)] text-[var(--cp-text-muted)] flex items-center justify-center transition-colors cursor-pointer'
                  >
                    <Plus className='w-3 h-3' />
                  </button>
                  <div className={`w-0.5 h-2.5 ${runtimeStatus === 'running' ? 'bg-[var(--cp-accent-bg)]' : 'bg-[var(--cp-border-strong)]'}`} />
                </div>
              </React.Fragment>
            );
          })}

          {/* Fin Accordéon Node */}
          <div
            onClick={onOpenExecutionSlide}
            className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-3 shadow-xs cursor-pointer hover:border-[var(--cp-border-strong)]'
          >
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
              <span className='text-[11px] font-medium text-[var(--cp-text-secondary)]'>Exécution C</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Add Node Picker Modal */}
      {pickerOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className='fixed inset-0 z-[9995] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4'>
            <div className='w-full max-w-2xl max-h-[82vh] rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col overflow-hidden shadow-2xl'>
              <div className='px-5 py-3.5 border-b border-[var(--cp-border-subtle)] flex items-center justify-between gap-3'>
                <div>
                  <h3 className='text-sm font-semibold text-[var(--cp-text-primary)]'>Ajouter un node au pipeline séquentiel</h3>
                  <p className='text-xs text-[var(--cp-text-muted)]'>
                    Command builder, Nodes classiques par logiciel, Agents &amp; Nodes ou Sous-workflow.
                  </p>
                </div>
                <button
                  type='button'
                  onClick={() => setPickerOpen(false)}
                  className='p-1.5 rounded-lg hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-muted)] cursor-pointer'
                >
                  <X className='w-4 h-4' />
                </button>
              </div>

              <div className='px-5 pt-3 pb-2 border-b border-[var(--cp-border-subtle)] space-y-2.5'>
                <div className='flex flex-wrap items-center gap-1.5'>
                  {(
                    [
                      { id: 'command_user', label: `Nodes par logiciel (${commandUserPresets.length})` },
                      { id: 'command_builder', label: `Command builder (${commandBuilders.length})` },
                      { id: 'agent_node', label: `Agents & Nodes (${pipelineAgentItems.length})` },
                      { id: 'sequential_subflow', label: `Workflow séquentiel (${filteredSubWorkflows.length})` },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type='button'
                      onClick={() => setPickerTab(t.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${pickerTab === t.id ? 'cp-accent-btn' : 'bg-[var(--cp-canvas-bg)] text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'}`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className='flex flex-wrap items-center gap-2'>
                  <div className='flex-1 min-w-[200px] flex items-center gap-2 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5'>
                    <Search className='w-3.5 h-3.5 text-[var(--cp-text-muted)] shrink-0' />
                    <input
                      type='text'
                      value={pickerSearch}
                      onChange={(e) => setPickerSearch(e.target.value)}
                      placeholder='Rechercher un node, logiciel, catégorie…'
                      className='flex-1 bg-transparent text-xs text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-muted)] focus:outline-none'
                    />
                  </div>

                  {pickerTab === 'command_user' && (
                    <select
                      value={pickerLogicielFilter}
                      onChange={(e) => setPickerLogicielFilter(e.target.value)}
                      className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs text-[var(--cp-text-primary)] focus:outline-none cursor-pointer'
                    >
                      <option value='all'>Tous les logiciels</option>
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
                {pickerTab === 'command_builder' &&
                  filteredCommandBuilders.map((cmd) => (
                    <button
                      key={cmd.id}
                      type='button'
                      onClick={() => {
                        onInsertNode(createNodeFromCommandBuilder(cmd), insertAfterId);
                        setPickerOpen(false);
                      }}
                      className='w-full text-left rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/50 hover:border-[var(--cp-accent-bg)] hover:bg-[var(--cp-sidebar-hover)] p-3 transition-colors cursor-pointer flex items-center justify-between gap-3'
                    >
                      <div className='min-w-0 flex-1'>
                        <div className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>{cmd.etapeName}</div>
                        <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>
                          {cmd.categoryName} · <span className='font-mono'>{cmd.referenceCode}</span>
                        </div>
                      </div>
                      <span className='text-xs font-semibold text-[var(--cp-accent-bg)] shrink-0'>Ajouter +</span>
                    </button>
                  ))}

                {pickerTab === 'command_user' &&
                  filteredCommandUsers.slice(0, 80).map((preset) => (
                    <button
                      key={preset.id}
                      type='button'
                      onClick={() => {
                        onInsertNode(createNodeFromCommandUser(preset), insertAfterId);
                        setPickerOpen(false);
                      }}
                      className='w-full text-left rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/50 hover:border-[var(--cp-accent-bg)] hover:bg-[var(--cp-sidebar-hover)] p-3 transition-colors cursor-pointer flex items-center justify-between gap-3'
                    >
                      <div className='min-w-0 flex-1'>
                        <div className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>{preset.label}</div>
                        <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>
                          {preset.logicielLabel} › {preset.phaseLabel}
                          {preset.cycleLabel ? ` › ${preset.cycleLabel}` : ''} · <span className='font-mono'>{preset.referenceCode}</span>
                        </div>
                      </div>
                      <span className='text-xs font-semibold text-[var(--cp-accent-bg)] shrink-0'>Ajouter +</span>
                    </button>
                  ))}

                {pickerTab === 'agent_node' &&
                  filteredAgentNodes.map((item) => (
                    <button
                      key={item.catalogId}
                      type='button'
                      onClick={() => {
                        onInsertNode(createNodeFromAgentCatalog(item), insertAfterId);
                        setPickerOpen(false);
                      }}
                      className='w-full text-left rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/50 hover:border-[var(--cp-accent-bg)] hover:bg-[var(--cp-sidebar-hover)] p-3 transition-colors cursor-pointer flex items-center justify-between gap-3'
                    >
                      <div className='flex items-start gap-2.5 min-w-0 flex-1'>
                        <div className='w-8 h-8 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex items-center justify-center shrink-0 mt-0.5'>
                          <WorkflowDataIcon iconKey={item.iconKey} className='w-4 h-4' />
                        </div>
                        <div className='min-w-0 flex-1'>
                          <div className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>{item.shortLabel}</div>
                          <div className='text-[11px] text-[var(--cp-text-muted)] line-clamp-2 mt-0.5'>{item.description}</div>
                        </div>
                      </div>
                      <span className='text-xs font-semibold text-[var(--cp-accent-bg)] shrink-0'>Ajouter +</span>
                    </button>
                  ))}

                {pickerTab === 'sequential_subflow' &&
                  filteredSubWorkflows.map((sub) => (
                    <button
                      key={sub.id}
                      type='button'
                      onClick={() => {
                        onInsertNode(createNodeFromSubSequential(sub), insertAfterId);
                        setPickerOpen(false);
                      }}
                      className='w-full text-left rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/50 hover:border-[var(--cp-accent-bg)] hover:bg-[var(--cp-sidebar-hover)] p-3 transition-colors cursor-pointer flex items-center justify-between gap-3'
                    >
                      <div className='min-w-0 flex-1'>
                        <div className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>{sub.nom}</div>
                        <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>
                          <span className='font-mono'>{sub.referenceCode}</span> · {sub.nodes.length} node(s)
                        </div>
                      </div>
                      <span className='text-xs font-semibold text-[var(--cp-accent-bg)] shrink-0'>Imbriquer +</span>
                    </button>
                  ))}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

export default AgentPipelineSlide;
