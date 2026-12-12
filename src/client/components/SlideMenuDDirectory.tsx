import React, { useMemo, useState } from 'react';
import ReactDOM from 'react-dom';
import { Check, ChevronRight, Download, Eye, FileSpreadsheet, FileText, FolderOpen, PanelRightClose, RefreshCw, Search, Trash2, X } from 'lucide-react';
import type { SequentialNodeExecutionResult, WorkflowGeneratedOfficeDoc } from '../types/clientWorkflow';
import OfficeFileIcon from './OfficeFileIcon';

export interface SlideMenuDDirectoryProps {
  workflowId: string;
  workflowName: string;
  docs: WorkflowGeneratedOfficeDoc[];
  executedResults: SequentialNodeExecutionResult[];
  isGenerating?: boolean;
  onGenerateMissingDocs: (nature?: 'word-report' | 'word-tables' | 'excel') => void;
  onRegenerateDocFormat: (stepKey: string, targetNature: 'word-report' | 'word-tables' | 'excel') => void;
  onDownloadDoc: (doc: WorkflowGeneratedOfficeDoc) => void;
  onDeleteDoc: (docId: string) => void;
  onClearWorkflowDocs: () => void;
  onCollapse: () => void;
}

type NatureFilterTab = 'all' | 'word' | 'excel' | 'autres';
type DateGroupLabel = "Aujourd'hui" | 'La semaine dernière' | 'Le mois dernier' | 'Plus tôt cette année';

const NATURE_TABS: Array<{ id: NatureFilterTab; label: string }> = [
  { id: 'all', label: 'Tous' },
  { id: 'word', label: 'Word' },
  { id: 'excel', label: 'Excel' },
  { id: 'autres', label: 'Autres' },
];

function getDateGroupLabel(timestamp: number): DateGroupLabel {
  const now = new Date();
  const target = new Date(timestamp);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (timestamp >= startOfToday) return "Aujourd'hui";

  const diffDays = (now.getTime() - target.getTime()) / (1000 * 60 * 60 * 24);
  if (diffDays <= 7) return 'La semaine dernière';
  if (diffDays <= 30) return 'Le mois dernier';
  return 'Plus tôt cette année';
}

function formatShortDate(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  } catch {
    return '';
  }
}

function formatSizeKb(bytes: number): string {
  if (!bytes || bytes <= 0) return '1 Ko';
  if (bytes < 1024) return `${bytes} o`;
  return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
}

function resolveDocNatureLabel(doc: WorkflowGeneratedOfficeDoc): string {
  if (doc.stepNature === 'excel' || doc.formatExt === 'xlsx') return 'Excel (.xlsx)';
  if (doc.stepNature === 'word-tables') return 'Word · Tables (.doc)';
  return 'Word · Rapport (.doc)';
}

function resolveDocTab(doc: WorkflowGeneratedOfficeDoc): NatureFilterTab {
  if (doc.formatExt === 'xlsx' || doc.stepNature === 'excel') return 'excel';
  if (doc.formatExt === 'doc' || doc.stepNature === 'word-report' || doc.stepNature === 'word-tables') return 'word';
  return 'autres';
}

export const SlideMenuDDirectory: React.FC<SlideMenuDDirectoryProps> = ({ workflowId, workflowName, docs, executedResults, isGenerating = false, onGenerateMissingDocs, onRegenerateDocFormat, onDownloadDoc, onDeleteDoc, onClearWorkflowDocs, onCollapse }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<NatureFilterTab>('all');
  const [scopeCurrentWorkflow, setScopeCurrentWorkflow] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<WorkflowGeneratedOfficeDoc | null>(null);

  const scopedDocs = useMemo(() => {
    const sorted = [...docs].sort((a, b) => b.createdAt - a.createdAt);
    return scopeCurrentWorkflow ? sorted.filter((d) => d.workflowId === workflowId) : sorted;
  }, [docs, scopeCurrentWorkflow, workflowId]);

  const tabCounts = useMemo(() => {
    const counts: Record<NatureFilterTab, number> = {
      all: scopedDocs.length,
      word: 0,
      excel: 0,
      autres: 0,
    };
    for (const d of scopedDocs) {
      counts[resolveDocTab(d)] += 1;
    }
    return counts;
  }, [scopedDocs]);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedDocs.filter((doc) => {
      if (activeTab !== 'all' && resolveDocTab(doc) !== activeTab) return false;
      if (!q) return true;
      return doc.filename.toLowerCase().includes(q) || doc.stepTitle.toLowerCase().includes(q) || doc.workflowName.toLowerCase().includes(q) || resolveDocNatureLabel(doc).toLowerCase().includes(q);
    });
  }, [activeTab, scopedDocs, searchQuery]);

  const groupedDocs = useMemo(() => {
    const order: DateGroupLabel[] = ["Aujourd'hui", 'La semaine dernière', 'Le mois dernier', 'Plus tôt cette année'];
    const map = new Map<DateGroupLabel, WorkflowGeneratedOfficeDoc[]>();
    for (const doc of filteredDocs) {
      const grp = getDateGroupLabel(doc.createdAt);
      const list = map.get(grp) || [];
      list.push(doc);
      map.set(grp, list);
    }
    return order.filter((label) => (map.get(label)?.length || 0) > 0).map((label) => ({ label, entries: map.get(label)! }));
  }, [filteredDocs]);

  const completedStepsCount = useMemo(() => executedResults.filter((r) => r.status === 'success' && Boolean(r.content?.trim())).length, [executedResults]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleDownloadSelected = () => {
    const targets = selectedIds.length > 0 ? scopedDocs.filter((d) => selectedIds.includes(d.id)) : filteredDocs.slice(0, 1);
    targets.forEach((doc, idx) => {
      window.setTimeout(() => onDownloadDoc(doc), idx * 140);
    });
  };

  return (
    <aside className='w-[360px] sm:w-[430px] shrink-0 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-elevated)] text-[var(--cp-text-primary)] shadow-sm flex flex-col min-h-0 overflow-hidden'>
      {/* Search Header (Design identique à "Ajouter du contenu") */}
      <div className='shrink-0 flex items-center gap-2.5 px-4 pt-3.5 pb-2.5'>
        <Search className='w-4 h-4 text-[var(--cp-text-muted)] shrink-0' />
        <input type='text' value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder='Rechercher dans les documents générés (.doc, .xlsx)...' className='flex-1 bg-transparent text-[13px] text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-muted)] focus:outline-none min-w-0' />
        <button type='button' onClick={onCollapse} title='Replier Slide Menu D' className='p-1 rounded-lg text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] transition-colors cursor-pointer shrink-0'>
          <PanelRightClose className='w-4 h-4' />
        </button>
      </div>

      {/* Mode Badge + Nature Filter Tabs */}
      <div className='shrink-0 px-4 pb-3 border-b border-[var(--cp-border-subtle)] space-y-2.5'>
        <div className='flex items-center justify-between gap-2'>
          <div className='flex items-center gap-2 min-w-0'>
            <span className='inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--cp-sidebar-active)] text-[var(--cp-text-primary)] text-xs font-semibold truncate'>
              <FolderOpen className='w-3.5 h-3.5 shrink-0 text-[var(--cp-accent-bg)]' />
              <span className='truncate'>Répertoire Office (Slide D)</span>
            </span>
          </div>

          <button type='button' onClick={() => setScopeCurrentWorkflow((v) => !v)} className='text-[11px] font-medium text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] cursor-pointer shrink-0' title='Basculer entre ce workflow et tous les workflows'>
            {scopeCurrentWorkflow ? `Ce workflow (${scopedDocs.length})` : `Tous (${scopedDocs.length})`}
          </button>
        </div>

        <div className='flex items-center gap-1 flex-wrap'>
          {NATURE_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            const count = tabCounts[tab.id];
            return (
              <button key={tab.id} type='button' onClick={() => setActiveTab(tab.id)} className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${isActive ? 'bg-[var(--cp-sidebar-active)] text-[var(--cp-text-primary)] border border-[var(--cp-border-strong)]' : 'text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] border border-transparent'}`}>
                <span>{tab.label}</span>
                {count > 0 && <span className='text-[10.5px] text-[var(--cp-text-muted)]'>{count}</span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Body: Actions + Chronological Office Directory */}
      <div className='flex-1 overflow-y-auto px-2 py-2.5 space-y-3'>
        {/* Actions Section (same layout & visual rhythm as DocumentPickerModal) */}
        <div>
          <div className='px-2.5 pb-1 flex items-center justify-between'>
            <span className='text-[11px] font-medium text-[var(--cp-text-muted)]'>Actions de modélisation Office (.doc natif)</span>
            {scopedDocs.length > 0 && (
              <button type='button' onClick={onClearWorkflowDocs} className='text-[11px] text-[var(--cp-text-muted)] hover:text-red-500 cursor-pointer'>
                Vider
              </button>
            )}
          </div>

          <div className='space-y-0.5'>
            <button type='button' disabled={completedStepsCount === 0 || isGenerating} onClick={() => onGenerateMissingDocs()} className='w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-[13px] font-medium text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] disabled:opacity-45 transition-colors cursor-pointer text-left'>
              <RefreshCw className={`w-4 h-4 text-[var(--cp-accent-bg)] shrink-0 ${isGenerating ? 'animate-spin' : ''}`} />
              <span className='flex-1 truncate'>Modéliser les étapes en .doc natif ({completedStepsCount})</span>
              <ChevronRight className='w-3.5 h-3.5 text-[var(--cp-text-muted)] shrink-0' />
            </button>

            <button type='button' disabled={completedStepsCount === 0 || isGenerating} onClick={() => onGenerateMissingDocs('word-tables')} className='w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-[13px] font-medium text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] disabled:opacity-45 transition-colors cursor-pointer text-left'>
              <FileText className='w-4 h-4 text-sky-500 shrink-0' />
              <span className='flex-1 truncate'>Exporter en Word · Tables (.doc)</span>
              <ChevronRight className='w-3.5 h-3.5 text-[var(--cp-text-muted)] shrink-0' />
            </button>

            <button type='button' disabled={completedStepsCount === 0 || isGenerating} onClick={() => onGenerateMissingDocs('excel')} className='w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-[13px] font-medium text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] disabled:opacity-45 transition-colors cursor-pointer text-left'>
              <FileSpreadsheet className='w-4 h-4 text-emerald-500 shrink-0' />
              <span className='flex-1 truncate'>Exporter en Excel · Tableaux (.xlsx)</span>
              <ChevronRight className='w-3.5 h-3.5 text-[var(--cp-text-muted)] shrink-0' />
            </button>
          </div>
        </div>

        {/* Chronological Directory Groups */}
        {filteredDocs.length === 0 ? (
          <div className='px-4 py-8 text-center text-xs text-[var(--cp-text-muted)] leading-relaxed'>{scopedDocs.length === 0 ? `Aucun document Office modélisé pour « ${workflowName} ». Exécutez votre workflow séquentiel pour générer automatiquement chaque étape au format natif .doc.` : 'Aucun document ne correspond à votre filtre.'}</div>
        ) : (
          groupedDocs.map((group) => (
            <div key={group.label} className='space-y-0.5'>
              <div className='px-2.5 pb-1 text-[11px] font-medium text-[var(--cp-text-muted)]'>{group.label}</div>
              {group.entries.map((doc) => {
                const isChecked = selectedIds.includes(doc.id);
                const isHighlighted = highlightedId === doc.id;
                const natureLabel = resolveDocNatureLabel(doc);
                const dateLabel = formatShortDate(doc.createdAt);

                return (
                  <div key={doc.id} onMouseEnter={() => setHighlightedId(doc.id)} onClick={() => toggleSelect(doc.id)} className={`group flex items-center gap-2.5 px-2.5 py-2 rounded-xl transition-colors cursor-pointer ${isHighlighted || isChecked ? 'bg-[var(--cp-sidebar-hover)]' : 'hover:bg-[var(--cp-sidebar-hover)]/70'}`}>
                    {/* Checkbox */}
                    <span role='checkbox' aria-checked={isChecked} className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${isChecked ? 'bg-[var(--cp-accent-bg)] border-[var(--cp-accent-bg)] text-[var(--cp-accent-text)]' : 'border-[var(--cp-border-strong)] bg-transparent group-hover:border-[var(--cp-text-secondary)]'}`}>
                      {isChecked && <Check className='w-3 h-3' strokeWidth={2.75} />}
                    </span>

                    {/* Document Name + Metadata */}
                    <div className='flex-1 min-w-0'>
                      <div className='flex items-center gap-1.5 min-w-0'>
                        <span className='text-[13px] font-medium text-[var(--cp-text-primary)] truncate'>{doc.filename}</span>
                      </div>
                      <div className='flex items-center gap-1.5 text-[11px] text-[var(--cp-text-muted)] truncate'>
                        <span>{doc.stepTitle}</span>
                        {dateLabel && <span>· {dateLabel}</span>}
                        <span>· {formatSizeKb(doc.sizeBytes)}</span>
                      </div>
                    </div>

                    {/* Right Controls: Format badge + Icon + Quick Actions */}
                    <div className='flex items-center gap-1 shrink-0' onClick={(e) => e.stopPropagation()}>
                      <span className='hidden sm:inline text-[11px] text-[var(--cp-text-muted)] mr-0.5'>{natureLabel}</span>
                      <OfficeFileIcon fileName={doc.filename} fileType={doc.formatExt === 'xlsx' ? 'excel' : 'word'} size={16} />

                      {doc.formatExt === 'doc' && doc.contentText && (
                        <button type='button' onClick={() => setPreviewDoc(doc)} title='Aperçu du document Word (.doc)' className='p-1 rounded text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-canvas-bg)] cursor-pointer'>
                          <Eye className='w-3.5 h-3.5' />
                        </button>
                      )}

                      <button type='button' onClick={() => onRegenerateDocFormat(doc.stepKey, doc.formatExt === 'xlsx' ? 'word-report' : doc.stepNature === 'word-report' ? 'word-tables' : 'excel')} title={doc.formatExt === 'xlsx' ? 'Convertir en Word (.doc)' : doc.stepNature === 'word-report' ? 'Passer en Word Tables (.doc)' : 'Convertir en Excel (.xlsx)'} className='p-1 rounded text-[var(--cp-text-muted)] hover:text-[var(--cp-accent-bg)] hover:bg-[var(--cp-canvas-bg)] cursor-pointer'>
                        <RefreshCw className='w-3 h-3' />
                      </button>

                      <button type='button' onClick={() => onDownloadDoc(doc)} title={`Télécharger ${doc.filename}`} className='p-1 rounded text-[var(--cp-text-muted)] hover:text-[var(--cp-accent-bg)] hover:bg-[var(--cp-canvas-bg)] cursor-pointer'>
                        <Download className='w-3.5 h-3.5' />
                      </button>

                      <button
                        type='button'
                        onClick={() => {
                          setSelectedIds((prev) => prev.filter((id) => id !== doc.id));
                          onDeleteDoc(doc.id);
                        }}
                        title='Supprimer ce document généré'
                        className='opacity-0 group-hover:opacity-100 p-1 rounded text-[var(--cp-text-muted)] hover:text-red-500 transition-opacity cursor-pointer'
                      >
                        <Trash2 className='w-3.5 h-3.5' />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>

      {/* Footer Bar (Design identique à DocumentPickerModal) */}
      <div className='shrink-0 px-4 py-2.5 border-t border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/60 flex items-center justify-between gap-2'>
        <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>{selectedIds.length > 0 ? `${selectedIds.length} document(s) sélectionné(s)` : `${filteredDocs.length} livrable(s) Office`}</div>

        <button type='button' disabled={filteredDocs.length === 0} onClick={handleDownloadSelected} className='inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cp-accent-btn disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold cursor-pointer shrink-0'>
          <Download className='w-3.5 h-3.5' />
          <span>{selectedIds.length > 0 ? `Télécharger (${selectedIds.length})` : 'Télécharger (.doc)'}</span>
        </button>
      </div>

      {/* Aperçu HTML Word (.doc) Modal */}
      {previewDoc &&
        ReactDOM.createPortal(
          <div className='fixed inset-0 z-[10040] flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4' onClick={() => setPreviewDoc(null)}>
            <div onClick={(e) => e.stopPropagation()} className='w-full max-w-4xl h-[85vh] rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col overflow-hidden shadow-2xl'>
              <div className='shrink-0 px-5 py-3 border-b border-[var(--cp-border-subtle)] flex items-center justify-between gap-3'>
                <div className='flex items-center gap-2.5 min-w-0'>
                  <OfficeFileIcon fileName={previewDoc.filename} fileType='word' size={18} />
                  <div className='min-w-0'>
                    <div className='text-sm font-semibold text-[var(--cp-text-primary)] truncate'>{previewDoc.filename}</div>
                    <div className='text-[11px] text-[var(--cp-text-muted)]'>
                      {resolveDocNatureLabel(previewDoc)} · {previewDoc.tableCount} tableau(x)
                    </div>
                  </div>
                </div>
                <div className='flex items-center gap-2 shrink-0'>
                  <button type='button' onClick={() => onDownloadDoc(previewDoc)} className='inline-flex items-center gap-1.5 rounded-xl cp-accent-btn px-3 py-1.5 text-xs font-semibold cursor-pointer'>
                    <Download className='w-3.5 h-3.5' />
                    <span>Télécharger .doc</span>
                  </button>
                  <button type='button' onClick={() => setPreviewDoc(null)} className='p-1.5 rounded-lg hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-muted)] cursor-pointer'>
                    <X className='w-4 h-4' />
                  </button>
                </div>
              </div>
              <iframe title={previewDoc.filename} srcDoc={previewDoc.contentText || ''} className='flex-1 w-full bg-white border-0' sandbox='allow-same-origin' />
            </div>
          </div>,
          document.body
        )}
    </aside>
  );
};

export default SlideMenuDDirectory;
