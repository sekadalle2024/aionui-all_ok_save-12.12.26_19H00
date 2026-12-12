import React, { useMemo } from 'react';
import {
  AlertCircle,
  Check,
  ChevronRight,
  FolderOpen,
  Loader2,
  PanelRightClose,
  Play,
  RotateCcw,
  Square,
  Terminal,
  Workflow,
} from 'lucide-react';
import type { StoredMessage } from '../types';
import type {
  SequentialNodeExecutionResult,
  SequentialWorkflowDefinition,
} from '../types/clientWorkflow';
import type { ClientSessionConfig } from '../types/workflow';
import {
  buildAggregatedSequentialAccordionContent,
  flattenSequentialExecutableSteps,
  stripConversationalAgentCommentary,
} from '../utils/sequentialWorkflowEngine';
import Case52AccordionRenderer, { type Case52AccordionPayload } from './Case52AccordionRenderer';
import ExecutionMarkdownMessage from './ExecutionMarkdownMessage';

export interface AgentExecutionResultsSlideProps {
  open: boolean;
  onToggleOpen: (open: boolean) => void;
  activeTab: string;
  onChangeTab: (tab: string) => void;
  isDark: boolean;
  userSession?: ClientSessionConfig;
  workflows: SequentialWorkflowDefinition[];
  activeWorkflow: SequentialWorkflowDefinition | null;
  stepResults: Record<string, SequentialNodeExecutionResult>;
  isExecuting: boolean;
  runningStepIndex: number | null;
  officeDocsCount: number;
  onRunPipeline: () => Promise<void>;
  onStopExecution: () => void;
  onResetResults: () => void;
  onOpenOfficeDocs: () => void;
}

export const AgentExecutionResultsSlide: React.FC<AgentExecutionResultsSlideProps> = ({
  open,
  onToggleOpen,
  activeTab,
  onChangeTab,
  isDark,
  userSession,
  workflows,
  activeWorkflow,
  stepResults,
  isExecuting,
  runningStepIndex,
  officeDocsCount,
  onRunPipeline,
  onStopExecution,
  onResetResults,
  onOpenOfficeDocs,
}) => {
  const executableSteps = useMemo(() => {
    if (!activeWorkflow) return [];
    return flattenSequentialExecutableSteps(activeWorkflow, workflows);
  }, [activeWorkflow, workflows]);

  const completedCount = useMemo(
    () => executableSteps.filter((s) => stepResults[s.stepKey]?.status === 'success').length,
    [executableSteps, stepResults]
  );

  const aggregatedAccordionPayload = useMemo<Case52AccordionPayload | null>(() => {
    const orderedResults = executableSteps
      .map((s) => stepResults[s.stepKey])
      .filter((r): r is SequentialNodeExecutionResult => Boolean(r) && r.status !== 'idle');
    if (orderedResults.length === 0) return null;
    const rawAccordion = buildAggregatedSequentialAccordionContent(
      activeWorkflow?.nom || 'Exécution séquentielle',
      orderedResults
    );
    try {
      return JSON.parse(rawAccordion.slice('__CASE52_ACCORDION__'.length)) as Case52AccordionPayload;
    } catch {
      return null;
    }
  }, [activeWorkflow?.nom, executableSteps, stepResults]);

  const selectedResult = useMemo(() => {
    if (activeTab === 'final_accordion') return null;
    return stepResults[activeTab] || null;
  }, [activeTab, stepResults]);

  const selectedCase52 = useMemo<Case52AccordionPayload | null>(() => {
    const content = selectedResult?.content || '';
    if (!content.startsWith('__CASE52_ACCORDION__')) return null;
    try {
      return JSON.parse(content.slice('__CASE52_ACCORDION__'.length)) as Case52AccordionPayload;
    } catch {
      return null;
    }
  }, [selectedResult]);

  if (!open) {
    return (
      <aside className='w-11 shrink-0 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col items-center justify-between py-2.5 select-none'>
        <div className='flex flex-col items-center gap-3'>
          <button
            type='button'
            onClick={() => onToggleOpen(true)}
            title='Déplier Exécution séquentielle multi-endpoints'
            className='w-7 h-7 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] flex items-center justify-center text-[var(--cp-text-primary)] cursor-pointer'
          >
            <ChevronRight className='w-3.5 h-3.5' />
          </button>
          <Terminal className='w-4 h-4 text-[var(--cp-accent-bg)]' />
          <span
            className='text-[11px] font-semibold text-[var(--cp-text-secondary)] tracking-wide whitespace-nowrap'
            style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
          >
            Exécution C
          </span>
          <span className='px-1 py-0.5 rounded-md bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] text-[10px] font-mono font-bold tabular-nums'>
            {completedCount}/{executableSteps.length}
          </span>
        </div>

        <button
          type='button'
          disabled={executableSteps.length === 0 || isExecuting}
          onClick={() => void onRunPipeline()}
          title='Exécuter en séquence'
          className='w-7 h-7 rounded-lg cp-accent-btn disabled:opacity-40 flex items-center justify-center cursor-pointer'
        >
          <Play className='w-3.5 h-3.5' />
        </button>
      </aside>
    );
  }

  return (
    <section className='flex-1 min-w-[300px] rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col min-h-0 overflow-hidden'>
      {/* Header Controls */}
      <div className='shrink-0 px-3.5 py-2.5 border-b border-[var(--cp-border-subtle)] space-y-2'>
        <div className='flex items-center justify-between gap-2 min-w-0'>
          <div className='flex items-center gap-2 min-w-0 flex-1'>
            <Terminal className='w-4 h-4 text-[var(--cp-accent-bg)] shrink-0' />
            <div className='min-w-0'>
              <h2 className='text-xs sm:text-sm font-semibold text-[var(--cp-text-primary)] truncate'>
                Exécution séquentielle multi-endpoints
              </h2>
              <p className='text-[11px] text-[var(--cp-text-muted)] truncate tabular-nums'>
                {isExecuting && runningStepIndex
                  ? `Exécution en cours : Étape ${runningStepIndex} sur ${executableSteps.length}…`
                  : `${executableSteps.length} étape(s) prête(s) · ${completedCount} exécutée(s)`}
              </p>
            </div>
          </div>

          <button
            type='button'
            onClick={() => onToggleOpen(false)}
            title='Replier Exécution séquentielle'
            className='p-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)] cursor-pointer shrink-0'
          >
            <PanelRightClose className='w-3.5 h-3.5' />
          </button>
        </div>

        <div className='flex flex-wrap items-center gap-1.5'>
          <button
            type='button'
            onClick={onOpenOfficeDocs}
            className='inline-flex items-center gap-1 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] px-2.5 py-1.5 text-xs font-medium text-[var(--cp-text-primary)] cursor-pointer whitespace-nowrap'
          >
            <FolderOpen className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' />
            <span>Docs ({officeDocsCount})</span>
          </button>

          {Object.keys(stepResults).length > 0 && !isExecuting && (
            <button
              type='button'
              onClick={onResetResults}
              className='inline-flex items-center gap-1 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] px-2.5 py-1.5 text-xs font-medium text-[var(--cp-text-primary)] cursor-pointer whitespace-nowrap'
            >
              <RotateCcw className='w-3.5 h-3.5' />
              <span>Réinitialiser</span>
            </button>
          )}

          {isExecuting ? (
            <button
              type='button'
              onClick={onStopExecution}
              className='inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white px-3.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap'
            >
              <Square className='w-3.5 h-3.5' />
              <span>Arrêter</span>
            </button>
          ) : (
            <button
              type='button'
              disabled={executableSteps.length === 0}
              onClick={() => void onRunPipeline()}
              className='inline-flex items-center gap-1.5 rounded-xl cp-accent-btn px-3.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-40 whitespace-nowrap'
            >
              <Play className='w-3.5 h-3.5' />
              <span>Exécuter</span>
            </button>
          )}
        </div>

        {/* Multi-Tab Selector */}
        <div className='flex items-center gap-1 overflow-x-auto pb-0.5'>
          <button
            type='button'
            onClick={() => onChangeTab('final_accordion')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${activeTab === 'final_accordion' ? 'cp-accent-btn' : 'bg-[var(--cp-canvas-bg)] text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'}`}
          >
            Résultat final (Accordéon)
          </button>

          {executableSteps.map((step) => {
            const res = stepResults[step.stepKey];
            const active = activeTab === step.stepKey;
            return (
              <button
                key={step.stepKey}
                type='button'
                onClick={() => onChangeTab(step.stepKey)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 max-w-[180px] cursor-pointer transition-colors ${active ? 'cp-accent-btn font-semibold' : 'bg-[var(--cp-canvas-bg)] text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'}`}
              >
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

      {/* Body */}
      <div className='flex-1 overflow-y-auto p-4 sm:p-5'>
        {activeTab === 'final_accordion' ? (
          aggregatedAccordionPayload ? (
            <Case52AccordionRenderer
              data={aggregatedAccordionPayload}
              isDark={isDark}
              messageId={`agent_seq_final_${activeWorkflow?.id || 'default'}`}
              userSession={userSession}
            />
          ) : (
            <div className='h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-3 py-10'>
              <div className='w-12 h-12 rounded-2xl bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] flex items-center justify-center'>
                <Workflow className='w-6 h-6' />
              </div>
              <h3 className='text-sm font-semibold text-[var(--cp-text-primary)]'>
                Prêt pour l’exécution multi-endpoints
              </h3>
              <p className='text-xs text-[var(--cp-text-muted)] leading-relaxed'>
                Lancez un workflow, un Command builder, un node classique par logiciel ou une combinaison dynamique : visualisez ici chaque étape et l’accordéon consolidé.
              </p>
              {executableSteps.length > 0 && (
                <button
                  type='button'
                  onClick={() => void onRunPipeline()}
                  className='inline-flex items-center gap-1.5 rounded-xl cp-accent-btn px-4 py-2 text-xs font-semibold cursor-pointer'
                >
                  <Play className='w-3.5 h-3.5' />
                  <span>
                    Lancer la séquence ({executableSteps.length} étape{executableSteps.length > 1 ? 's' : ''})
                  </span>
                </button>
              )}
            </div>
          )
        ) : selectedResult ? (
          <div className='space-y-4'>
            <div className='flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--cp-border-subtle)]'>
              <div>
                <div className='text-sm font-semibold text-[var(--cp-text-primary)]'>
                  Étape {selectedResult.stepIndex} · {selectedResult.label}
                </div>
                <div className='text-xs text-[var(--cp-text-muted)] font-mono tabular-nums'>
                  {selectedResult.caseName || 'Routage serveur'}
                  {selectedResult.routeKey ? ` · ${selectedResult.routeKey}` : ''}
                  {selectedResult.mode ? ` · mode:${selectedResult.mode}` : ''}
                  {selectedResult.finishedAt
                    ? ` · ${((selectedResult.finishedAt - selectedResult.startedAt) / 1000).toFixed(1)} s`
                    : ''}
                </div>
              </div>
              <span
                className={`text-xs font-semibold ${
                  selectedResult.status === 'success'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : selectedResult.status === 'error'
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-[var(--cp-accent-bg)]'
                }`}
              >
                {selectedResult.status === 'running'
                  ? 'Exécution en cours…'
                  : selectedResult.status === 'success'
                    ? 'Terminé'
                    : selectedResult.status === 'error'
                      ? 'Erreur'
                      : 'En attente'}
              </span>
            </div>

            <details className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/50'>
              <summary className='px-3.5 py-2 text-xs font-medium text-[var(--cp-text-secondary)] cursor-pointer'>
                Voir la commande routée par server.ts
              </summary>
              <pre className='px-3.5 pb-3 font-mono text-[11px] leading-relaxed text-[var(--cp-text-primary)] whitespace-pre-wrap overflow-x-auto'>
                {selectedResult.commandSent}
              </pre>
            </details>

            {selectedResult.rawJson !== undefined && selectedResult.rawJson !== null && (
              <details className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/50'>
                <summary className='px-3.5 py-2 text-xs font-medium text-[var(--cp-accent-bg)] cursor-pointer'>
                  Voir le JSON brut reçu / transmis (n8n · API · Agent)
                </summary>
                <pre className='px-3.5 pb-3 font-mono text-[11px] leading-relaxed text-[var(--cp-text-primary)] whitespace-pre-wrap overflow-x-auto max-h-80'>
                  {JSON.stringify(selectedResult.rawJson, null, 2)}
                </pre>
              </details>
            )}

            {selectedResult.status === 'running' ? (
              <div className='flex items-center gap-2.5 py-8 justify-center text-xs text-[var(--cp-text-secondary)]'>
                <Loader2 className='w-4 h-4 animate-spin text-[var(--cp-accent-bg)]' />
                <span>Traitement de l’étape via server.ts en cours…</span>
              </div>
            ) : selectedCase52 ? (
              <Case52AccordionRenderer
                data={selectedCase52}
                isDark={isDark}
                messageId={`agent_seq_step_${selectedResult.nodeId}`}
                userSession={userSession}
              />
            ) : selectedResult.content ? (
              <ExecutionMarkdownMessage
                content={stripConversationalAgentCommentary(selectedResult.content)}
                isDark={isDark}
                messageId={`agent_seq_md_${selectedResult.nodeId}`}
                metadata={selectedResult.metadata as StoredMessage['metadata']}
                userSession={userSession}
              />
            ) : selectedResult.error ? (
              <div className='rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-600 dark:text-red-300'>
                {selectedResult.error}
              </div>
            ) : (
              <div className='text-xs text-[var(--cp-text-muted)] py-6 text-center'>
                Aucune sortie disponible pour cette étape.
              </div>
            )}
          </div>
        ) : (
          <div className='text-xs text-[var(--cp-text-muted)] py-10 text-center'>
            Cette étape n’a pas encore été exécutée. Cliquez sur <strong>Exécuter</strong> pour obtenir son résultat.
          </div>
        )}
      </div>
    </section>
  );
};

export default AgentExecutionResultsSlide;
