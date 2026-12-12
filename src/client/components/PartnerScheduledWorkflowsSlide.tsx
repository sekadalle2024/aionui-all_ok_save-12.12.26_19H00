import React, { useMemo, useState } from 'react';
import { CalendarClock, ChevronLeft, Clock, Loader2, PanelRightClose, Pause, Play, Workflow } from 'lucide-react';
import type { PartnerActivityPeriodicity, PartnerRunHistoryEntry, PartnerScheduledActivity, SequentialWorkflowDefinition } from '../types/clientWorkflow';
import { computeNextScheduleLabel, PERIODICITY_LABELS } from '../utils/agentWorkspaceEngine';

export interface PartnerScheduledWorkflowsSlideProps {
  open: boolean;
  onToggleOpen: (open: boolean) => void;
  activities: PartnerScheduledActivity[];
  workflows: SequentialWorkflowDefinition[];
  authorizedWorkflowIds: string[];
  runHistory: PartnerRunHistoryEntry[];
  executingWorkflowId: string | null;
  onUpdateActivity: (activity: PartnerScheduledActivity) => void;
  onExecuteActivity: (activity: PartnerScheduledActivity) => Promise<void>;
}

export const PartnerScheduledWorkflowsSlide: React.FC<PartnerScheduledWorkflowsSlideProps> = ({ open, onToggleOpen, activities, workflows, authorizedWorkflowIds, runHistory, executingWorkflowId, onUpdateActivity, onExecuteActivity }) => {
  const [filterPeriod, setFilterPeriod] = useState<'all' | PartnerActivityPeriodicity>('all');
  const authorizedSet = useMemo(() => new Set(authorizedWorkflowIds), [authorizedWorkflowIds]);

  const filtered = useMemo(() => {
    if (filterPeriod === 'all') return activities;
    return activities.filter((a) => a.periodicite === filterPeriod);
  }, [activities, filterPeriod]);

  const activeCount = activities.filter((a) => a.actif).length;

  if (!open) {
    return (
      <aside className='w-11 shrink-0 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col items-center justify-between py-2.5 select-none'>
        <div className='flex flex-col items-center gap-3'>
          <button type='button' onClick={() => onToggleOpen(true)} title='Déplier Activités Schedule & Workflows liés' className='w-7 h-7 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] flex items-center justify-center text-[var(--cp-text-primary)] cursor-pointer'>
            <ChevronLeft className='w-3.5 h-3.5' />
          </button>
          <CalendarClock className='w-4 h-4 text-[var(--cp-accent-bg)]' />
          <span className='text-[11px] font-semibold text-[var(--cp-text-secondary)] tracking-wide whitespace-nowrap' style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>
            Schedule Périodique
          </span>
          <span className='w-6 h-6 rounded-full bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] text-[11px] font-mono font-bold tabular-nums flex items-center justify-center'>{activeCount}</span>
        </div>
      </aside>
    );
  }

  return (
    <aside className='w-[320px] sm:w-[350px] shrink-0 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col min-h-0 overflow-hidden'>
      <div className='shrink-0 px-3.5 py-2.5 border-b border-[var(--cp-border-subtle)] space-y-2.5'>
        <div className='flex items-center justify-between gap-2'>
          <div className='flex items-center gap-2 min-w-0'>
            <CalendarClock className='w-4 h-4 text-[var(--cp-accent-bg)] shrink-0' />
            <div className='min-w-0'>
              <div className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>Activités Schedule &amp; Workflows liés</div>
              <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>{activeCount} planification(s) active(s)</div>
            </div>
          </div>
          <button type='button' onClick={() => onToggleOpen(false)} title='Replier Schedule Périodique' className='p-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)] cursor-pointer'>
            <PanelRightClose className='w-3.5 h-3.5' />
          </button>
        </div>

        <div className='flex items-center gap-1 rounded-xl bg-[var(--cp-canvas-bg)] p-1 border border-[var(--cp-border-subtle)] overflow-x-auto'>
          {(
            [
              { id: 'all', label: 'Tous' },
              { id: 'annuel', label: 'Annuel' },
              { id: 'mensuel', label: 'Mensuel' },
              { id: 'hebdomadaire', label: 'Hebdo' },
              { id: 'journalier', label: 'Jour' },
            ] as const
          ).map((item) => (
            <button key={item.id} type='button' onClick={() => setFilterPeriod(item.id)} className={`flex-1 rounded-lg px-2 py-1 text-[10.5px] font-medium cursor-pointer whitespace-nowrap ${filterPeriod === item.id ? 'cp-accent-btn font-semibold' : 'text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'}`}>
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className='flex-1 min-h-0 overflow-y-auto p-2.5 space-y-2.5 bg-[var(--cp-canvas-bg)]/35'>
        {filtered.length === 0 ? (
          <div className='rounded-xl border border-dashed border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-6 text-center text-xs text-[var(--cp-text-muted)]'>Aucune activité planifiée pour cette périodicité.</div>
        ) : (
          filtered.map((act) => {
            const linkedWf = workflows.find((w) => w.id === act.workflowId);
            const isAuthorized = linkedWf ? authorizedSet.has(linkedWf.id) : false;
            const isRunning = Boolean(linkedWf && executingWorkflowId === linkedWf.id);

            return (
              <div key={act.id} className={`rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-3 space-y-2.5 ${!act.actif ? 'opacity-70' : ''}`}>
                <div className='flex items-start justify-between gap-2'>
                  <div className='min-w-0 flex-1'>
                    <div className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>{act.titre}</div>
                    <div className='flex items-center gap-1.5 text-[10.5px] text-[var(--cp-text-muted)] mt-0.5'>
                      <Clock className='w-3 h-3 shrink-0' />
                      <span className='truncate'>
                        {PERIODICITY_LABELS[act.periodicite]} · {computeNextScheduleLabel(act)}
                      </span>
                    </div>
                  </div>
                  <button
                    type='button'
                    onClick={() => onUpdateActivity({ ...act, actif: !act.actif, statut: !act.actif ? 'planifie' : 'en_pause', updatedAt: Date.now() })}
                    title={act.actif ? 'Mettre en pause la récurrence' : 'Activer la récurrence'}
                    className={`rounded-lg border px-2 py-0.5 text-[10.5px] font-medium cursor-pointer shrink-0 ${act.actif ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] text-[var(--cp-text-muted)]'}`}
                  >
                    {act.actif ? 'Actif' : 'Pause'}
                  </button>
                </div>

                {/* Linked Workflow Selector */}
                <div className='space-y-1'>
                  <label className='flex items-center justify-between text-[10.5px] text-[var(--cp-text-secondary)]'>
                    <span className='inline-flex items-center gap-1 font-medium'>
                      <Workflow className='w-3 h-3 text-[var(--cp-accent-bg)]' />
                      <span>Workflow lié</span>
                    </span>
                    {linkedWf && <span className={`font-medium ${isAuthorized ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>{isAuthorized ? 'Autorisé' : 'Non autorisé'}</span>}
                  </label>
                  <select value={act.workflowId} onChange={(e) => onUpdateActivity({ ...act, workflowId: e.target.value, updatedAt: Date.now() })} className='w-full rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-2.5 py-1.5 text-[11px] text-[var(--cp-text-primary)] focus:outline-none'>
                    <option value=''>Sélectionner un workflow…</option>
                    {workflows.map((wf) => (
                      <option key={wf.id} value={wf.id}>
                        {wf.nom} ({wf.referenceCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div className='flex items-center justify-between gap-2 pt-1 border-t border-[var(--cp-border-subtle)]'>
                  <span className='text-[10.5px] text-[var(--cp-text-muted)] truncate font-mono tabular-nums'>{act.lastRunAt ? `Dernier run : ${new Date(act.lastRunAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : 'Jamais exécuté'}</span>

                  <div className='flex items-center gap-1.5 shrink-0'>
                    <button type='button' onClick={() => onUpdateActivity({ ...act, actif: !act.actif, statut: !act.actif ? 'planifie' : 'en_pause', updatedAt: Date.now() })} className='p-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)] cursor-pointer' title={act.actif ? 'Mettre en pause' : 'Reprendre'}>
                      {act.actif ? <Pause className='w-3 h-3' /> : <Play className='w-3 h-3' />}
                    </button>
                    <button type='button' disabled={!linkedWf || Boolean(executingWorkflowId)} onClick={() => void onExecuteActivity(act)} className='inline-flex items-center gap-1 rounded-lg cp-accent-btn px-2.5 py-1 text-[11px] font-semibold disabled:opacity-40 cursor-pointer'>
                      {isRunning ? <Loader2 className='w-3 h-3 animate-spin' /> : <Play className='w-3 h-3' />}
                      <span>Exécuter</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}

        {/* Recent Scheduled Runs */}
        {runHistory.length > 0 && (
          <div className='pt-2 border-t border-[var(--cp-border-subtle)] space-y-1.5'>
            <div className='px-1 text-[10.5px] font-semibold text-[var(--cp-text-muted)]'>Dernières exécutions planifiées</div>
            {runHistory.slice(0, 5).map((item) => (
              <div key={item.id} className='rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2.5 py-1.5 text-[11px] flex items-center justify-between gap-2'>
                <div className='min-w-0 flex-1'>
                  <div className='font-medium text-[var(--cp-text-primary)] truncate'>{item.activityTitle}</div>
                  <div className='text-[10px] text-[var(--cp-text-muted)] truncate'>
                    {item.workflowName} · {item.stepsCompleted} étape(s) · {item.docsGeneratedCount} .doc
                  </div>
                </div>
                <span className={`font-mono text-[10px] font-semibold shrink-0 ${item.status === 'success' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}`}>{new Date(item.executedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};

export default PartnerScheduledWorkflowsSlide;
