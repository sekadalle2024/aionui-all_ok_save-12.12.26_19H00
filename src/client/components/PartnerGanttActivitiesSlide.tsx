import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarRange, ChevronLeft, Copy, GanttChart, Loader2, PanelRightClose, Pencil, Play, Plus, Search, Trash2, X } from 'lucide-react';
import type { PartnerActivityPeriodicity, PartnerActivityStatus, PartnerScheduledActivity, SequentialWorkflowDefinition } from '../types/clientWorkflow';
import { PARTNER_STATUS_LABELS, PERIODICITY_LABELS } from '../utils/agentWorkspaceEngine';

export interface PartnerGanttActivitiesSlideProps {
  open: boolean;
  onToggleOpen: (open: boolean) => void;
  activities: PartnerScheduledActivity[];
  workflows: SequentialWorkflowDefinition[];
  executingWorkflowId: string | null;
  onCreateActivity: (activity: PartnerScheduledActivity) => void;
  onUpdateActivity: (activity: PartnerScheduledActivity) => void;
  onDuplicateActivity: (activity: PartnerScheduledActivity) => void;
  onDeleteActivity: (activityId: string) => void;
  onExecuteActivity: (activity: PartnerScheduledActivity) => Promise<void>;
}

type PeriodicityFilter = 'all' | PartnerActivityPeriodicity;

const PERIODICITY_OPTIONS: Array<{ id: PeriodicityFilter; label: string }> = [
  { id: 'all', label: 'Tous' },
  { id: 'annuel', label: 'Annuel' },
  { id: 'mensuel', label: 'Mensuel' },
  { id: 'hebdomadaire', label: 'Hebdo' },
  { id: 'journalier', label: 'Journalier' },
];

const GANTT_COLUMNS: Record<PeriodicityFilter, string[]> = {
  all: ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jun', 'Jul', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'],
  annuel: ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jun', 'Jul', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'],
  mensuel: ['Semaine 1', 'Semaine 2', 'Semaine 3', 'Semaine 4'],
  hebdomadaire: ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'],
  journalier: ['06h', '09h', '12h', '15h', '18h', '21h'],
};

function computeGanttBarBounds(act: PartnerScheduledActivity, viewFilter: PeriodicityFilter): { leftPct: number; widthPct: number } {
  const start = new Date(act.dateDebut || new Date().toISOString().slice(0, 10));
  const end = new Date(act.dateFin || act.dateDebut || new Date().toISOString().slice(0, 10));
  const validStart = Number.isNaN(start.getTime()) ? new Date() : start;
  const validEnd = Number.isNaN(end.getTime()) || end < validStart ? validStart : end;

  if (viewFilter === 'journalier') {
    const [hhStr] = (act.heureExecution || '09:00').split(':');
    const hh = Math.min(21, Math.max(6, Number(hhStr) || 9));
    const left = ((hh - 6) / 15) * 100;
    return { leftPct: Math.min(82, Math.max(2, left)), widthPct: 16 };
  }

  if (viewFilter === 'hebdomadaire') {
    const raw = (act.joursSemaine || '').toLowerCase();
    const dayMap: Array<[string, number]> = [
      ['lun', 0],
      ['mar', 1],
      ['mer', 2],
      ['jeu', 3],
      ['ven', 4],
      ['sam', 5],
      ['dim', 6],
    ];
    const matchedIndices = dayMap.filter(([k]) => raw.includes(k)).map(([, idx]) => idx);
    if (matchedIndices.length > 0) {
      const minIdx = Math.min(...matchedIndices);
      const maxIdx = Math.max(...matchedIndices);
      return {
        leftPct: (minIdx / 7) * 100,
        widthPct: Math.max(14, ((maxIdx - minIdx + 1) / 7) * 100),
      };
    }
    const startDay = (validStart.getDay() + 6) % 7;
    return { leftPct: (startDay / 7) * 100, widthPct: 24 };
  }

  if (viewFilter === 'mensuel') {
    const startDom = Math.min(28, Math.max(1, act.jourMois || validStart.getDate()));
    const endDom = Math.min(31, Math.max(startDom + 2, validEnd.getDate()));
    const leftPct = ((startDom - 1) / 31) * 100;
    const widthPct = Math.max(14, ((endDom - startDom + 1) / 31) * 100);
    return { leftPct: Math.min(86, leftPct), widthPct: Math.min(100 - Math.min(86, leftPct), widthPct) };
  }

  // Annuel or Tous (12 months)
  if (act.periodicite === 'journalier' || act.periodicite === 'hebdomadaire' || act.periodicite === 'mensuel') {
    const startM = validStart.getMonth();
    const span = act.periodicite === 'journalier' ? 12 : act.periodicite === 'hebdomadaire' ? 9 : 6;
    const leftPct = act.periodicite === 'journalier' ? 0 : (startM / 12) * 100;
    const widthPct = Math.min(100 - leftPct, (span / 12) * 100);
    return { leftPct, widthPct: Math.max(16, widthPct) };
  }

  const mStart = validStart.getMonth();
  const mEnd = Math.max(mStart, validEnd.getMonth());
  return {
    leftPct: (mStart / 12) * 100,
    widthPct: Math.max(10, ((mEnd - mStart + 1) / 12) * 100),
  };
}

function getPeriodicityBarColor(periodicite: PartnerActivityPeriodicity): string {
  if (periodicite === 'annuel') return 'bg-indigo-600/85 border-indigo-400/60 text-white';
  if (periodicite === 'mensuel') return 'bg-sky-600/85 border-sky-400/60 text-white';
  if (periodicite === 'hebdomadaire') return 'bg-emerald-600/85 border-emerald-400/60 text-white';
  return 'bg-amber-600/90 border-amber-400/60 text-white';
}

export const PartnerGanttActivitiesSlide: React.FC<PartnerGanttActivitiesSlideProps> = ({ open, onToggleOpen, activities, workflows, executingWorkflowId, onCreateActivity, onUpdateActivity, onDuplicateActivity, onDeleteActivity, onExecuteActivity }) => {
  const [periodFilter, setPeriodFilter] = useState<PeriodicityFilter>('all');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingActivity, setEditingActivity] = useState<PartnerScheduledActivity | null>(null);

  // Form state for Create / Edit modal
  const [formTitre, setFormTitre] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formPeriodicity, setFormPeriodicity] = useState<PartnerActivityPeriodicity>('mensuel');
  const [formDateDebut, setFormDateDebut] = useState(() => new Date().toISOString().slice(0, 10));
  const [formDateFin, setFormDateFin] = useState(() => new Date().toISOString().slice(0, 10));
  const [formHeure, setFormHeure] = useState('08:30');
  const [formJoursSemaine, setFormJoursSemaine] = useState('Lundi');
  const [formJourMois, setFormJourMois] = useState(5);
  const [formWorkflowId, setFormWorkflowId] = useState('');
  const [formResponsable, setFormResponsable] = useState('Équipe Audit');
  const [formStatut, setFormStatut] = useState<PartnerActivityStatus>('planifie');

  const openCreateModal = () => {
    const today = new Date().toISOString().slice(0, 10);
    setEditingActivity(null);
    setFormTitre('');
    setFormDesc('');
    setFormPeriodicity(periodFilter === 'all' ? 'mensuel' : periodFilter);
    setFormDateDebut(today);
    setFormDateFin(today);
    setFormHeure('08:30');
    setFormJoursSemaine('Lundi');
    setFormJourMois(5);
    setFormWorkflowId(workflows[0]?.id || '');
    setFormResponsable('Équipe Audit');
    setFormStatut('planifie');
    setModalOpen(true);
  };

  const openEditModal = (act: PartnerScheduledActivity) => {
    setEditingActivity(act);
    setFormTitre(act.titre);
    setFormDesc(act.description);
    setFormPeriodicity(act.periodicite);
    setFormDateDebut(act.dateDebut);
    setFormDateFin(act.dateFin);
    setFormHeure(act.heureExecution || '08:30');
    setFormJoursSemaine(act.joursSemaine || 'Lundi');
    setFormJourMois(act.jourMois || 5);
    setFormWorkflowId(act.workflowId || '');
    setFormResponsable(act.responsable || '');
    setFormStatut(act.statut);
    setModalOpen(true);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = formTitre.trim();
    if (!cleanTitle) return;
    const now = Date.now();
    if (editingActivity) {
      onUpdateActivity({
        ...editingActivity,
        titre: cleanTitle,
        description: formDesc.trim(),
        periodicite: formPeriodicity,
        dateDebut: formDateDebut,
        dateFin: formDateFin >= formDateDebut ? formDateFin : formDateDebut,
        heureExecution: formHeure,
        joursSemaine: formJoursSemaine.trim(),
        jourMois: formJourMois,
        workflowId: formWorkflowId,
        responsable: formResponsable.trim() || 'Équipe Audit',
        statut: formStatut,
        updatedAt: now,
      });
    } else {
      onCreateActivity({
        id: `partner_act_${now}_${Math.random().toString(36).slice(2, 6)}`,
        titre: cleanTitle,
        description: formDesc.trim(),
        periodicite: formPeriodicity,
        dateDebut: formDateDebut,
        dateFin: formDateFin >= formDateDebut ? formDateFin : formDateDebut,
        heureExecution: formHeure,
        joursSemaine: formJoursSemaine.trim(),
        jourMois: formJourMois,
        workflowId: formWorkflowId,
        responsable: formResponsable.trim() || 'Équipe Audit',
        statut: formStatut,
        actif: true,
        createdAt: now,
        updatedAt: now,
      });
    }
    setModalOpen(false);
  };

  const filteredActivities = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activities.filter((act) => {
      if (periodFilter !== 'all' && act.periodicite !== periodFilter) return false;
      if (!q) return true;
      const wfName = workflows.find((w) => w.id === act.workflowId)?.nom || '';
      return act.titre.toLowerCase().includes(q) || act.description.toLowerCase().includes(q) || wfName.toLowerCase().includes(q) || act.responsable.toLowerCase().includes(q);
    });
  }, [activities, periodFilter, search, workflows]);

  const ganttCols = GANTT_COLUMNS[periodFilter];

  if (!open) {
    return (
      <aside className='w-11 shrink-0 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col items-center justify-between py-2.5 select-none'>
        <div className='flex flex-col items-center gap-3'>
          <button type='button' onClick={() => onToggleOpen(true)} title='Déplier Planning Gantt Activités' className='w-7 h-7 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] flex items-center justify-center text-[var(--cp-text-primary)] cursor-pointer'>
            <ChevronLeft className='w-3.5 h-3.5' />
          </button>
          <GanttChart className='w-4 h-4 text-[var(--cp-accent-bg)]' />
          <span className='text-[11px] font-semibold text-[var(--cp-text-secondary)] tracking-wide whitespace-nowrap' style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>
            Planning Gantt
          </span>
          <span className='w-6 h-6 rounded-full bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] text-[11px] font-mono font-bold tabular-nums flex items-center justify-center'>{activities.length}</span>
        </div>
        <button type='button' onClick={openCreateModal} title='Ajouter une activité' className='w-7 h-7 rounded-lg cp-accent-btn flex items-center justify-center cursor-pointer'>
          <Plus className='w-3.5 h-3.5' />
        </button>
      </aside>
    );
  }

  return (
    <section className='flex-1 min-w-[400px] rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col min-h-0 overflow-hidden'>
      {/* Header */}
      <div className='shrink-0 px-3.5 py-2.5 border-b border-[var(--cp-border-subtle)] space-y-2.5'>
        <div className='flex items-center justify-between gap-2'>
          <div className='flex items-center gap-2 min-w-0'>
            <GanttChart className='w-4 h-4 text-[var(--cp-accent-bg)] shrink-0' />
            <div className='min-w-0'>
              <div className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>Planning Gantt des activités &amp; Workflows</div>
              <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>Annuel, Mensuel, Hebdomadaire &amp; Journalier · CRUD complet</div>
            </div>
          </div>
          <div className='flex items-center gap-1.5 shrink-0'>
            <button type='button' onClick={openCreateModal} className='inline-flex items-center gap-1 rounded-xl cp-accent-btn px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer whitespace-nowrap'>
              <Plus className='w-3.5 h-3.5' />
              <span>Activité</span>
            </button>
            <button type='button' onClick={() => onToggleOpen(false)} title='Replier Planning Gantt' className='p-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)] cursor-pointer'>
              <PanelRightClose className='w-3.5 h-3.5' />
            </button>
          </div>
        </div>

        <div className='flex flex-wrap items-center justify-between gap-2'>
          {/* Periodicity Tabs */}
          <div className='flex items-center gap-1 rounded-xl bg-[var(--cp-canvas-bg)] p-1 border border-[var(--cp-border-subtle)]'>
            {PERIODICITY_OPTIONS.map((opt) => (
              <button key={opt.id} type='button' onClick={() => setPeriodFilter(opt.id)} className={`px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${periodFilter === opt.id ? 'cp-accent-btn font-semibold' : 'text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'}`}>
                {opt.label}
              </button>
            ))}
          </div>

          <div className='flex items-center gap-1.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-2.5 py-1 min-w-[160px]'>
            <Search className='w-3.5 h-3.5 text-[var(--cp-text-muted)] shrink-0' />
            <input type='text' value={search} onChange={(e) => setSearch(e.target.value)} placeholder='Rechercher activité…' className='w-full min-w-0 bg-transparent text-xs text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-muted)] focus:outline-none' />
          </div>
        </div>
      </div>

      {/* Gantt Grid Body */}
      <div className='flex-1 min-h-0 overflow-auto bg-[var(--cp-canvas-bg)]/30'>
        <div className='min-w-[660px]'>
          {/* Timeline Header Row */}
          <div className='sticky top-0 z-10 grid grid-cols-12 border-b border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] text-[10.5px] font-semibold text-[var(--cp-text-secondary)]'>
            <div className='col-span-5 px-3.5 py-2 border-r border-[var(--cp-border-subtle)]'>Activité &amp; Workflow associé</div>
            <div className='col-span-7 grid' style={{ gridTemplateColumns: `repeat(${ganttCols.length}, minmax(0, 1fr))` }}>
              {ganttCols.map((col) => (
                <div key={col} className='px-1 py-2 text-center border-r border-[var(--cp-border-subtle)]/50 last:border-r-0 font-mono tabular-nums truncate'>
                  {col}
                </div>
              ))}
            </div>
          </div>

          {filteredActivities.length === 0 ? (
            <div className='p-8 text-center space-y-2.5'>
              <CalendarRange className='w-8 h-8 mx-auto text-[var(--cp-text-muted)]' />
              <div className='text-xs font-medium text-[var(--cp-text-primary)]'>Aucune activité planifiée sur cette périodicité</div>
              <button type='button' onClick={openCreateModal} className='inline-flex items-center gap-1.5 rounded-xl cp-accent-btn px-3.5 py-1.5 text-xs font-semibold cursor-pointer'>
                <Plus className='w-3.5 h-3.5' />
                <span>Créer une activité</span>
              </button>
            </div>
          ) : (
            filteredActivities.map((act) => {
              const linkedWf = workflows.find((w) => w.id === act.workflowId);
              const { leftPct, widthPct } = computeGanttBarBounds(act, periodFilter);
              const isRunning = Boolean(linkedWf && executingWorkflowId === linkedWf.id);

              return (
                <div key={act.id} className='grid grid-cols-12 border-b border-[var(--cp-border-subtle)] hover:bg-[var(--cp-sidebar-hover)]/35 transition-colors group'>
                  {/* Left Task + CRUD Controls */}
                  <div className='col-span-5 px-3 py-2.5 border-r border-[var(--cp-border-subtle)] flex items-start justify-between gap-2 min-w-0'>
                    <div className='min-w-0 flex-1 space-y-0.5'>
                      <div className='flex items-center gap-1.5 min-w-0'>
                        <button type='button' onClick={() => openEditModal(act)} className='text-xs font-semibold text-[var(--cp-text-primary)] hover:underline truncate text-left cursor-pointer'>
                          {act.titre}
                        </button>
                      </div>
                      <div className='text-[10.5px] text-[var(--cp-text-muted)] truncate'>
                        <span>{PERIODICITY_LABELS[act.periodicite]}</span>
                        <span aria-hidden='true'> · </span>
                        <span>{PARTNER_STATUS_LABELS[act.statut]}</span>
                        {linkedWf && (
                          <>
                            <span aria-hidden='true'> · </span>
                            <span className='text-[var(--cp-accent-bg)] font-medium'>{linkedWf.nom}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className='flex items-center gap-0.5 shrink-0'>
                      {linkedWf && (
                        <button type='button' disabled={Boolean(executingWorkflowId)} onClick={() => void onExecuteActivity(act)} title='Exécuter le workflow associé' className='p-1 rounded hover:bg-[var(--cp-canvas-bg)] text-[var(--cp-accent-bg)] disabled:opacity-40 cursor-pointer'>
                          {isRunning ? <Loader2 className='w-3.5 h-3.5 animate-spin' /> : <Play className='w-3.5 h-3.5' />}
                        </button>
                      )}
                      <button type='button' onClick={() => openEditModal(act)} title='Modifier' className='p-1 rounded hover:bg-[var(--cp-canvas-bg)] text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] cursor-pointer'>
                        <Pencil className='w-3.5 h-3.5' />
                      </button>
                      <button type='button' onClick={() => onDuplicateActivity(act)} title='Dupliquer' className='p-1 rounded hover:bg-[var(--cp-canvas-bg)] text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] cursor-pointer'>
                        <Copy className='w-3.5 h-3.5' />
                      </button>
                      <button type='button' onClick={() => onDeleteActivity(act.id)} title='Supprimer' className='p-1 rounded hover:bg-red-500/10 text-[var(--cp-text-muted)] hover:text-red-500 cursor-pointer'>
                        <Trash2 className='w-3.5 h-3.5' />
                      </button>
                    </div>
                  </div>

                  {/* Right Gantt Bar Track */}
                  <div className='col-span-7 relative flex items-center px-1 py-2'>
                    {/* Vertical Grid Hairlines */}
                    <div className='absolute inset-0 grid pointer-events-none' style={{ gridTemplateColumns: `repeat(${ganttCols.length}, minmax(0, 1fr))` }}>
                      {ganttCols.map((col) => (
                        <div key={col} className='border-r border-[var(--cp-border-subtle)]/35 last:border-r-0 h-full' />
                      ))}
                    </div>

                    {/* Gantt Horizontal Bar */}
                    <button
                      type='button'
                      onClick={() => openEditModal(act)}
                      title={`${act.titre} (${act.dateDebut} → ${act.dateFin} · ${act.heureExecution})${linkedWf ? ` · Workflow : ${linkedWf.nom}` : ''}`}
                      className={`relative z-10 h-6 rounded-md border px-2 flex items-center justify-between gap-1.5 text-[10.5px] font-medium shadow-xs cursor-pointer transition-opacity ${getPeriodicityBarColor(act.periodicite)} ${!act.actif ? 'opacity-45' : 'hover:opacity-95'}`}
                      style={{
                        marginLeft: `${leftPct}%`,
                        width: `${widthPct}%`,
                        minWidth: '52px',
                      }}
                    >
                      <span className='truncate'>{linkedWf ? linkedWf.nom : act.heureExecution}</span>
                      <span className='font-mono text-[9.5px] opacity-90 shrink-0 tabular-nums'>{act.heureExecution}</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* CRUD Create / Edit Activity Modal */}
      {modalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className='fixed inset-0 z-[9995] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4' onClick={() => setModalOpen(false)}>
            <form onSubmit={handleSaveForm} onClick={(e) => e.stopPropagation()} className='w-full max-w-lg rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]'>
              <div className='px-5 py-3.5 border-b border-[var(--cp-border-subtle)] flex items-center justify-between'>
                <h3 className='text-sm font-semibold text-[var(--cp-text-primary)]'>{editingActivity ? 'Modifier l’activité planifiée' : 'Nouvelle activité périodique (Gantt)'}</h3>
                <button type='button' onClick={() => setModalOpen(false)} className='p-1 rounded-lg hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-muted)] cursor-pointer'>
                  <X className='w-4 h-4' />
                </button>
              </div>

              <div className='p-5 space-y-3.5 overflow-y-auto text-xs'>
                <div>
                  <label className='block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1'>Titre de l’activité *</label>
                  <input type='text' required value={formTitre} onChange={(e) => setFormTitre(e.target.value)} placeholder='Ex. : Revue mensuelle trésorerie & rapprochements' className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-2 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                </div>

                <div>
                  <label className='block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1'>Description</label>
                  <textarea rows={2} value={formDesc} onChange={(e) => setFormDesc(e.target.value)} placeholder='Objectifs et livrables attendus…' className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-2 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                </div>

                <div className='grid grid-cols-2 gap-3'>
                  <div>
                    <label className='block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1'>Périodicité</label>
                    <select value={formPeriodicity} onChange={(e) => setFormPeriodicity(e.target.value as PartnerActivityPeriodicity)} className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-2 text-xs text-[var(--cp-text-primary)] focus:outline-none'>
                      <option value='annuel'>Annuel</option>
                      <option value='mensuel'>Mensuel</option>
                      <option value='hebdomadaire'>Hebdomadaire</option>
                      <option value='journalier'>Journalier</option>
                    </select>
                  </div>

                  <div>
                    <label className='block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1'>Heure d’exécution</label>
                    <input type='time' value={formHeure} onChange={(e) => setFormHeure(e.target.value)} className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-2 text-xs text-[var(--cp-text-primary)] focus:outline-none' />
                  </div>
                </div>

                <div className='grid grid-cols-2 gap-3'>
                  <div>
                    <label className='block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1'>Date début</label>
                    <input type='date' value={formDateDebut} onChange={(e) => setFormDateDebut(e.target.value)} className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-2 text-xs text-[var(--cp-text-primary)] focus:outline-none' />
                  </div>

                  <div>
                    <label className='block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1'>Date fin</label>
                    <input type='date' value={formDateFin} onChange={(e) => setFormDateFin(e.target.value)} className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-2 text-xs text-[var(--cp-text-primary)] focus:outline-none' />
                  </div>
                </div>

                {formPeriodicity === 'hebdomadaire' && (
                  <div>
                    <label className='block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1'>Jours de la semaine</label>
                    <input type='text' value={formJoursSemaine} onChange={(e) => setFormJoursSemaine(e.target.value)} placeholder='Ex. : Lundi, Jeudi' className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-2 text-xs text-[var(--cp-text-primary)] focus:outline-none' />
                  </div>
                )}

                {formPeriodicity === 'mensuel' && (
                  <div>
                    <label className='block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1'>Jour du mois (1–28)</label>
                    <input type='number' min={1} max={28} value={formJourMois} onChange={(e) => setFormJourMois(Number(e.target.value) || 1)} className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-2 text-xs text-[var(--cp-text-primary)] focus:outline-none' />
                  </div>
                )}

                <div>
                  <label className='block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1'>Workflow associé à exécuter</label>
                  <select value={formWorkflowId} onChange={(e) => setFormWorkflowId(e.target.value)} className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-2 text-xs text-[var(--cp-text-primary)] focus:outline-none'>
                    <option value=''>Aucun workflow associé</option>
                    {workflows.map((wf) => (
                      <option key={wf.id} value={wf.id}>
                        {wf.nom} ({wf.referenceCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div className='grid grid-cols-2 gap-3'>
                  <div>
                    <label className='block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1'>Responsable</label>
                    <input type='text' value={formResponsable} onChange={(e) => setFormResponsable(e.target.value)} className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-2 text-xs text-[var(--cp-text-primary)] focus:outline-none' />
                  </div>

                  <div>
                    <label className='block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1'>Statut</label>
                    <select value={formStatut} onChange={(e) => setFormStatut(e.target.value as PartnerActivityStatus)} className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-2 text-xs text-[var(--cp-text-primary)] focus:outline-none'>
                      <option value='planifie'>Planifié</option>
                      <option value='en_cours'>En cours</option>
                      <option value='termine'>Terminé</option>
                      <option value='en_pause'>En pause</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className='px-5 py-3 border-t border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/50 flex items-center justify-end gap-2'>
                <button type='button' onClick={() => setModalOpen(false)} className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-4 py-2 text-xs font-medium text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
                  Annuler
                </button>
                <button type='submit' className='rounded-xl cp-accent-btn px-4 py-2 text-xs font-semibold cursor-pointer'>
                  {editingActivity ? 'Enregistrer' : 'Créer l’activité'}
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}
    </section>
  );
};

export default PartnerGanttActivitiesSlide;
