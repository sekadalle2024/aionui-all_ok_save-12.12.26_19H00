import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronRight,
  Cpu,
  Layers,
  Loader2,
  Lock,
  MessageSquare,
  PanelRightClose,
  Play,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Workflow,
} from 'lucide-react';
import type {
  ClientIntegratedCommand,
  SequentialWorkflowDefinition,
} from '../types/clientWorkflow';
import { WORKFLOW_DATA_CATALOG, type WorkflowDataCatalogItem } from '../utils/workflowDataNodes';
import type { CommandUserPreset } from './DemarrerMenu';
import WorkflowDataIcon from './WorkflowDataIcon';

export interface AgentAuthorizedWorkflowsSlideProps {
  open: boolean;
  onToggleOpen: (open: boolean) => void;
  agentLabel: string;
  workflows: SequentialWorkflowDefinition[];
  authorizedIds: string[];
  commandBuilders: ClientIntegratedCommand[];
  commandUserPresets: CommandUserPreset[];
  executingWorkflowId: string | null;
  onToggleAuthorize: (workflowId: string) => void;
  onExecuteWorkflow: (workflow: SequentialWorkflowDefinition) => Promise<void>;
  onSelectPipelineWorkflow: (workflowId: string) => void;
  onDiscussWorkflow: (workflow: SequentialWorkflowDefinition) => void;
  onExecuteCommandBuilder: (cmd: ClientIntegratedCommand) => Promise<void>;
  onExecuteCommandUser: (preset: CommandUserPreset) => Promise<void>;
  onExecuteAgentNode: (item: WorkflowDataCatalogItem) => Promise<void>;
  onAddCommandBuilderToPipeline: (cmd: ClientIntegratedCommand) => void;
  onAddCommandUserToPipeline: (preset: CommandUserPreset) => void;
  onAddAgentNodeToPipeline: (item: WorkflowDataCatalogItem) => void;
  onPromptAgent: (promptText: string) => void;
}

export const AgentAuthorizedWorkflowsSlide: React.FC<AgentAuthorizedWorkflowsSlideProps> = ({
  open,
  onToggleOpen,
  agentLabel,
  workflows,
  authorizedIds,
  commandBuilders,
  commandUserPresets,
  executingWorkflowId,
  onToggleAuthorize,
  onExecuteWorkflow,
  onSelectPipelineWorkflow,
  onDiscussWorkflow,
  onExecuteCommandBuilder,
  onExecuteCommandUser,
  onExecuteAgentNode,
  onAddCommandBuilderToPipeline,
  onAddCommandUserToPipeline,
  onAddAgentNodeToPipeline,
  onPromptAgent,
}) => {
  const [catalogTab, setCatalogTab] = useState<'workflows' | 'command_builder' | 'by_software'>('workflows');
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'authorized' | 'all'>('all');
  const [selectedLogiciel, setSelectedLogiciel] = useState<string>('all');
  const [softwareKind, setSoftwareKind] = useState<'classic' | 'agent'>('classic');

  const authorizedSet = useMemo(() => new Set(authorizedIds), [authorizedIds]);

  const availableLogiciels = useMemo(
    () => Array.from(new Set(commandUserPresets.map((p) => p.logicielLabel))),
    [commandUserPresets]
  );

  const filteredWorkflows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workflows.filter((wf) => {
      if (filterMode === 'authorized' && !authorizedSet.has(wf.id)) return false;
      if (!q) return true;
      return (
        wf.nom.toLowerCase().includes(q) ||
        wf.referenceCode.toLowerCase().includes(q) ||
        (wf.description || '').toLowerCase().includes(q)
      );
    });
  }, [authorizedSet, filterMode, search, workflows]);

  const filteredCommandBuilders = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return commandBuilders;
    return commandBuilders.filter(
      (c) =>
        c.etapeName.toLowerCase().includes(q) ||
        c.categoryName.toLowerCase().includes(q) ||
        (c.activite || '').toLowerCase().includes(q) ||
        c.referenceCode.toLowerCase().includes(q)
    );
  }, [commandBuilders, search]);

  const filteredCommandUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return commandUserPresets.filter((p) => {
      if (selectedLogiciel !== 'all' && p.logicielLabel !== selectedLogiciel) return false;
      if (!q) return true;
      return (
        p.label.toLowerCase().includes(q) ||
        p.logicielLabel.toLowerCase().includes(q) ||
        p.phaseLabel.toLowerCase().includes(q) ||
        (p.cycleLabel || '').toLowerCase().includes(q) ||
        p.referenceCode.toLowerCase().includes(q)
      );
    });
  }, [commandUserPresets, search, selectedLogiciel]);

  const agentItems = useMemo(
    () => WORKFLOW_DATA_CATALOG.filter((item) => item.availableInPipelineA),
    []
  );

  const filteredAgentItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return agentItems;
    return agentItems.filter(
      (item) =>
        item.shortLabel.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
    );
  }, [agentItems, search]);

  const authorizedCount = workflows.filter((w) => authorizedSet.has(w.id)).length;

  if (!open) {
    return (
      <aside className='w-11 shrink-0 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col items-center justify-between py-2.5 select-none'>
        <div className='flex flex-col items-center gap-3'>
          <button
            type='button'
            onClick={() => onToggleOpen(true)}
            title='Déplier Workflows & Catalogue par logiciel'
            className='w-7 h-7 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] flex items-center justify-center text-[var(--cp-text-primary)] cursor-pointer'
          >
            <ChevronRight className='w-3.5 h-3.5' />
          </button>
          <ShieldCheck className='w-4 h-4 text-[var(--cp-accent-bg)]' />
          <span
            className='text-[11px] font-semibold text-[var(--cp-text-secondary)] tracking-wide whitespace-nowrap'
            style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
          >
            Workflows &amp; Nodes
          </span>
          <span className='w-6 h-6 rounded-full bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] text-[11px] font-mono font-bold tabular-nums flex items-center justify-center'>
            {authorizedCount}
          </span>
        </div>
      </aside>
    );
  }

  return (
    <aside className='w-[320px] sm:w-[355px] shrink-0 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col min-h-0 overflow-hidden'>
      <div className='shrink-0 px-3.5 py-2.5 border-b border-[var(--cp-border-subtle)] space-y-2'>
        <div className='flex items-center justify-between gap-2'>
          <div className='flex items-center gap-2 min-w-0'>
            <ShieldCheck className='w-4 h-4 text-[var(--cp-accent-bg)] shrink-0' />
            <div className='min-w-0'>
              <div className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>
                Workflows &amp; Catalogue Nodes
              </div>
              <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>
                {authorizedCount} autorisé(s) · {agentLabel}
              </div>
            </div>
          </div>
          <button
            type='button'
            onClick={() => onToggleOpen(false)}
            title='Replier Workflows & Catalogue'
            className='p-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)] cursor-pointer'
          >
            <PanelRightClose className='w-3.5 h-3.5' />
          </button>
        </div>

        {/* 3 Catalog Categories */}
        <div className='flex items-center gap-1 rounded-xl bg-[var(--cp-canvas-bg)] p-1 border border-[var(--cp-border-subtle)]'>
          <button
            type='button'
            onClick={() => setCatalogTab('workflows')}
            className={`flex-1 rounded-lg py-1 px-1.5 text-[10.5px] font-semibold cursor-pointer transition-colors truncate ${catalogTab === 'workflows' ? 'cp-accent-btn' : 'text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'}`}
          >
            Workflows ({workflows.length})
          </button>
          <button
            type='button'
            onClick={() => setCatalogTab('command_builder')}
            className={`flex-1 rounded-lg py-1 px-1.5 text-[10.5px] font-semibold cursor-pointer transition-colors truncate ${catalogTab === 'command_builder' ? 'cp-accent-btn' : 'text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'}`}
          >
            Cmd Builder ({commandBuilders.length})
          </button>
          <button
            type='button'
            onClick={() => setCatalogTab('by_software')}
            className={`flex-1 rounded-lg py-1 px-1.5 text-[10.5px] font-semibold cursor-pointer transition-colors truncate ${catalogTab === 'by_software' ? 'cp-accent-btn' : 'text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'}`}
          >
            Par logiciel
          </button>
        </div>

        {/* Search Input */}
        <div className='flex items-center gap-1.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-2.5 py-1'>
          <Search className='w-3.5 h-3.5 text-[var(--cp-text-muted)] shrink-0' />
          <input
            type='text'
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              catalogTab === 'workflows'
                ? 'Filtrer un workflow…'
                : catalogTab === 'command_builder'
                  ? 'Filtrer un Command Builder…'
                  : 'Rechercher un node par logiciel…'
            }
            className='w-full min-w-0 bg-transparent text-xs text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-muted)] focus:outline-none'
          />
        </div>

        {/* Sub-filters */}
        {catalogTab === 'workflows' && (
          <div className='flex items-center gap-1 rounded-xl bg-[var(--cp-canvas-bg)] p-1 border border-[var(--cp-border-subtle)]'>
            <button
              type='button'
              onClick={() => setFilterMode('all')}
              className={`flex-1 rounded-lg py-1 text-[11px] font-medium cursor-pointer transition-colors ${filterMode === 'all' ? 'cp-accent-btn font-semibold' : 'text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'}`}
            >
              Tous ({workflows.length})
            </button>
            <button
              type='button'
              onClick={() => setFilterMode('authorized')}
              className={`flex-1 rounded-lg py-1 text-[11px] font-medium cursor-pointer transition-colors ${filterMode === 'authorized' ? 'cp-accent-btn font-semibold' : 'text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'}`}
            >
              Autorisés ({authorizedCount})
            </button>
          </div>
        )}

        {catalogTab === 'by_software' && (
          <div className='space-y-1.5'>
            <div className='flex items-center gap-1 rounded-xl bg-[var(--cp-canvas-bg)] p-1 border border-[var(--cp-border-subtle)]'>
              <button
                type='button'
                onClick={() => setSoftwareKind('classic')}
                className={`flex-1 rounded-lg py-1 text-[11px] font-medium cursor-pointer transition-colors ${softwareKind === 'classic' ? 'cp-accent-btn font-semibold' : 'text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'}`}
              >
                Nodes classiques ({commandUserPresets.length})
              </button>
              <button
                type='button'
                onClick={() => setSoftwareKind('agent')}
                className={`flex-1 rounded-lg py-1 text-[11px] font-medium cursor-pointer transition-colors ${softwareKind === 'agent' ? 'cp-accent-btn font-semibold' : 'text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'}`}
              >
                Agents &amp; Nodes ({agentItems.length})
              </button>
            </div>

            {softwareKind === 'classic' && (
              <select
                aria-label='Filtrer par logiciel'
                value={selectedLogiciel}
                onChange={(e) => setSelectedLogiciel(e.target.value)}
                className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--cp-text-primary)] focus:outline-none cursor-pointer'
              >
                <option value='all'>Tous les logiciels ({availableLogiciels.length})</option>
                {availableLogiciels.map((log) => (
                  <option key={log} value={log} className='bg-[var(--cp-surface-bg)] text-[var(--cp-text-primary)]'>
                    {log}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>

      {/* Body List */}
      <div className='flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2 bg-[var(--cp-canvas-bg)]/35'>
        {/* TAB 1: WORKFLOWS */}
        {catalogTab === 'workflows' &&
          (filteredWorkflows.length === 0 ? (
            <div className='rounded-xl border border-dashed border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-6 text-center text-xs text-[var(--cp-text-muted)]'>
              {workflows.length === 0
                ? 'Aucun workflow disponible. Demandez à l’agent d’en composer un dynamiquement.'
                : 'Aucun workflow ne correspond à votre recherche.'}
            </div>
          ) : (
            filteredWorkflows.map((wf) => {
              const isAuthorized = authorizedSet.has(wf.id);
              const isRunning = executingWorkflowId === wf.id;
              const activeNodesCount = wf.nodes.filter((n) => n.enabled).length;

              return (
                <div
                  key={wf.id}
                  className={`rounded-xl border p-3 space-y-2 transition-colors ${isAuthorized ? 'border-[var(--cp-accent-bg)]/55 bg-[var(--cp-surface-bg)]' : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)]/75 opacity-85'}`}
                >
                  <div className='flex items-start justify-between gap-2'>
                    <button
                      type='button'
                      onClick={() => onToggleAuthorize(wf.id)}
                      className='flex items-start gap-2.5 min-w-0 flex-1 text-left cursor-pointer'
                    >
                      <span
                        className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${isAuthorized ? 'bg-[var(--cp-accent-bg)] border-[var(--cp-accent-bg)] text-[var(--cp-accent-text)]' : 'border-[var(--cp-border-strong)] bg-transparent'}`}
                      >
                        {isAuthorized && <Check className='w-3 h-3' strokeWidth={2.75} />}
                      </span>
                      <div className='min-w-0 flex-1'>
                        <div className='flex items-center gap-1.5'>
                          <span className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>{wf.nom}</span>
                          {wf.workflowCategory === 'dynamique' && (
                            <span className='inline-flex items-center gap-0.5 rounded px-1.5 py-0.2 bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] text-[9.5px] font-semibold shrink-0'>
                              <Sparkles className='w-2.5 h-2.5' />
                              Dynamique
                            </span>
                          )}
                        </div>
                        <div className='text-[11px] text-[var(--cp-text-muted)] font-mono truncate'>
                          {wf.referenceCode} · {activeNodesCount} étape(s)
                        </div>
                      </div>
                    </button>

                    <span
                      className={`text-[10.5px] font-medium shrink-0 ${isAuthorized ? 'text-emerald-600 dark:text-emerald-400' : 'text-[var(--cp-text-muted)]'}`}
                    >
                      {isAuthorized ? 'Autorisé' : 'Restreint'}
                    </span>
                  </div>

                  <div className='flex items-center justify-between gap-1 pt-1.5 border-t border-[var(--cp-border-subtle)]'>
                    <button
                      type='button'
                      onClick={() => onToggleAuthorize(wf.id)}
                      className='inline-flex items-center gap-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] px-2 py-1 text-[11px] text-[var(--cp-text-secondary)] cursor-pointer'
                    >
                      {isAuthorized ? <Workflow className='w-3 h-3 text-emerald-500' /> : <Lock className='w-3 h-3' />}
                      <span>{isAuthorized ? 'Retirer' : 'Autoriser'}</span>
                    </button>

                    <div className='flex items-center gap-1'>
                      <button
                        type='button'
                        onClick={() => onSelectPipelineWorkflow(wf.id)}
                        title='Visualiser dans le pipeline'
                        className='inline-flex items-center gap-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] px-2 py-1 text-[11px] font-medium text-[var(--cp-text-primary)] cursor-pointer'
                      >
                        <span>Pipeline</span>
                      </button>

                      <button
                        type='button'
                        onClick={() => onDiscussWorkflow(wf)}
                        title='Analyser avec l’agent'
                        className='p-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-primary)] cursor-pointer'
                      >
                        <MessageSquare className='w-3 h-3' />
                      </button>

                      <button
                        type='button'
                        disabled={!isAuthorized || Boolean(executingWorkflowId)}
                        onClick={() => void onExecuteWorkflow(wf)}
                        title={isAuthorized ? 'Exécuter ce workflow' : 'Autorisez ce workflow pour l’exécuter'}
                        className='inline-flex items-center gap-1 rounded-lg cp-accent-btn px-2.5 py-1 text-[11px] font-semibold disabled:opacity-40 cursor-pointer'
                      >
                        {isRunning ? <Loader2 className='w-3 h-3 animate-spin' /> : <Play className='w-3 h-3' />}
                        <span>Exécuter</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          ))}

        {/* TAB 2: COMMAND BUILDERS */}
        {catalogTab === 'command_builder' &&
          (filteredCommandBuilders.length === 0 ? (
            <div className='rounded-xl border border-dashed border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-6 text-center text-xs text-[var(--cp-text-muted)]'>
              Aucun Command Builder modélisé pour le moment.
            </div>
          ) : (
            filteredCommandBuilders.map((cmd) => (
              <div
                key={cmd.id}
                className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-3 space-y-2'
              >
                <div className='flex items-start gap-2 min-w-0'>
                  <Layers className='w-3.5 h-3.5 text-[var(--cp-accent-bg)] mt-0.5 shrink-0' />
                  <div className='min-w-0 flex-1'>
                    <div className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>{cmd.etapeName}</div>
                    <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>
                      {cmd.categoryName} · <span className='font-mono'>{cmd.referenceCode}</span>
                    </div>
                  </div>
                </div>

                <div className='flex items-center justify-end gap-1 pt-1.5 border-t border-[var(--cp-border-subtle)]'>
                  <button
                    type='button'
                    onClick={() =>
                      onPromptAgent(`Explique ou combine le Command Builder « ${cmd.etapeName} » (${cmd.referenceCode}).`)
                    }
                    className='inline-flex items-center gap-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] px-2 py-1 text-[11px] font-medium text-[var(--cp-text-primary)] cursor-pointer'
                  >
                    <MessageSquare className='w-3 h-3' />
                    <span>Agent</span>
                  </button>

                  <button
                    type='button'
                    onClick={() => onAddCommandBuilderToPipeline(cmd)}
                    title='Ajouter au pipeline actif'
                    className='inline-flex items-center gap-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] px-2 py-1 text-[11px] font-medium text-[var(--cp-text-primary)] cursor-pointer'
                  >
                    <Plus className='w-3 h-3' />
                    <span>Pipeline</span>
                  </button>

                  <button
                    type='button'
                    disabled={Boolean(executingWorkflowId)}
                    onClick={() => void onExecuteCommandBuilder(cmd)}
                    className='inline-flex items-center gap-1 rounded-lg cp-accent-btn px-2.5 py-1 text-[11px] font-semibold disabled:opacity-40 cursor-pointer'
                  >
                    <Play className='w-3 h-3' />
                    <span>Exécuter</span>
                  </button>
                </div>
              </div>
            ))
          ))}

        {/* TAB 3: CLASSIC NODES BY SOFTWARE & AGENT NODES */}
        {catalogTab === 'by_software' &&
          softwareKind === 'classic' &&
          (filteredCommandUsers.length === 0 ? (
            <div className='rounded-xl border border-dashed border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-6 text-center text-xs text-[var(--cp-text-muted)]'>
              Aucun node classique trouvé pour ce logiciel.
            </div>
          ) : (
            filteredCommandUsers.slice(0, 80).map((preset) => (
              <div
                key={preset.id}
                className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-3 space-y-2'
              >
                <div className='min-w-0'>
                  <div className='flex items-center justify-between gap-2'>
                    <div className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>{preset.label}</div>
                    <span className='text-[10px] font-semibold text-[var(--cp-accent-bg)] shrink-0'>
                      {preset.logicielLabel}
                    </span>
                  </div>
                  <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>
                    {preset.phaseLabel}
                    {preset.cycleLabel ? ` › ${preset.cycleLabel}` : ''} · <span className='font-mono'>{preset.referenceCode}</span>
                  </div>
                </div>

                <div className='flex items-center justify-end gap-1 pt-1.5 border-t border-[var(--cp-border-subtle)]'>
                  <button
                    type='button'
                    onClick={() =>
                      onPromptAgent(`Exécute ou combine le node « ${preset.label} » du logiciel ${preset.logicielLabel}.`)
                    }
                    className='inline-flex items-center gap-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] px-2 py-1 text-[11px] font-medium text-[var(--cp-text-primary)] cursor-pointer'
                  >
                    <MessageSquare className='w-3 h-3' />
                    <span>Agent</span>
                  </button>

                  <button
                    type='button'
                    onClick={() => onAddCommandUserToPipeline(preset)}
                    title='Ajouter au pipeline actif'
                    className='inline-flex items-center gap-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] px-2 py-1 text-[11px] font-medium text-[var(--cp-text-primary)] cursor-pointer'
                  >
                    <Plus className='w-3 h-3' />
                    <span>Pipeline</span>
                  </button>

                  <button
                    type='button'
                    disabled={Boolean(executingWorkflowId)}
                    onClick={() => void onExecuteCommandUser(preset)}
                    className='inline-flex items-center gap-1 rounded-lg cp-accent-btn px-2.5 py-1 text-[11px] font-semibold disabled:opacity-40 cursor-pointer'
                  >
                    <Play className='w-3 h-3' />
                    <span>Exécuter</span>
                  </button>
                </div>
              </div>
            ))
          ))}

        {catalogTab === 'by_software' &&
          softwareKind === 'agent' &&
          (filteredAgentItems.length === 0 ? (
            <div className='rounded-xl border border-dashed border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-6 text-center text-xs text-[var(--cp-text-muted)]'>
              Aucun node d’orchestration ne correspond à votre recherche.
            </div>
          ) : (
            filteredAgentItems.map((item) => (
              <div
                key={item.catalogId}
                className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-3 space-y-2'
              >
                <div className='flex items-start gap-2.5 min-w-0'>
                  <div className='w-7 h-7 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] flex items-center justify-center shrink-0 mt-0.5'>
                    <WorkflowDataIcon iconKey={item.iconKey} className='w-3.5 h-3.5' />
                  </div>
                  <div className='min-w-0 flex-1'>
                    <div className='flex items-center gap-1.5'>
                      <Cpu className='w-3 h-3 text-[var(--cp-accent-bg)] shrink-0' />
                      <span className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>{item.shortLabel}</span>
                    </div>
                    <div className='text-[11px] text-[var(--cp-text-muted)] line-clamp-2 mt-0.5'>{item.description}</div>
                  </div>
                </div>

                <div className='flex items-center justify-end gap-1 pt-1.5 border-t border-[var(--cp-border-subtle)]'>
                  <button
                    type='button'
                    onClick={() => onAddAgentNodeToPipeline(item)}
                    className='inline-flex items-center gap-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] px-2 py-1 text-[11px] font-medium text-[var(--cp-text-primary)] cursor-pointer'
                  >
                    <Plus className='w-3 h-3' />
                    <span>Pipeline</span>
                  </button>

                  <button
                    type='button'
                    disabled={Boolean(executingWorkflowId)}
                    onClick={() => void onExecuteAgentNode(item)}
                    className='inline-flex items-center gap-1 rounded-lg cp-accent-btn px-2.5 py-1 text-[11px] font-semibold disabled:opacity-40 cursor-pointer'
                  >
                    <Play className='w-3 h-3' />
                    <span>Exécuter</span>
                  </button>
                </div>
              </div>
            ))
          ))}
      </div>
    </aside>
  );
};

export default AgentAuthorizedWorkflowsSlide;
