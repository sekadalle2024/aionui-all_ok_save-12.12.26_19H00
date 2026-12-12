import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronRight, CornerDownLeft, FolderOpen, Search, Trash2, Upload, Workflow, X } from 'lucide-react';
import type { ClaraAttachmentPayload } from '../types';
import { resolveDocumentNatureLabel, resolveDocumentNatureTab, type DocumentNatureTab, type DocumentSourceCategory, type UploadedDocumentHistoryItem } from '../utils/documentHistory';
import OfficeFileIcon from './OfficeFileIcon';

interface DocumentPickerModalProps {
  open: boolean;
  history: UploadedDocumentHistoryItem[];
  currentAttachments: ClaraAttachmentPayload[];
  onClose: () => void;
  onTriggerUploadFromComputer: () => void;
  onTriggerUploadWorkflowService?: () => void;
  onTriggerUploadWorkflowIntelligent?: () => void;
  onAttachSelected: (docs: ClaraAttachmentPayload[]) => void;
  onRemoveFromHistory?: (key: string) => void;
}

const NATURE_TABS: { id: DocumentNatureTab; label: string }[] = [
  { id: 'all', label: 'Tous' },
  { id: 'word', label: 'Word' },
  { id: 'excel', label: 'Excel' },
  { id: 'pdf', label: 'PDF' },
  { id: 'autres', label: 'Autres' },
];

type DateGroupLabel = "Aujourd'hui" | 'La semaine dernière' | 'Le mois dernier' | 'Plus tôt cette année';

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

const DocumentPickerModal: React.FC<DocumentPickerModalProps> = ({ open, history, currentAttachments, onClose, onTriggerUploadFromComputer, onTriggerUploadWorkflowService, onTriggerUploadWorkflowIntelligent, onAttachSelected, onRemoveFromHistory }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<DocumentNatureTab>('all');
  const [activeCategory, setActiveCategory] = useState<'all' | Exclude<DocumentSourceCategory, 'computer'>>('all');
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setSearchQuery('');
      setActiveTab('all');
      setActiveCategory('all');
      setSelectedKeys([]);
      setHighlightedIndex(0);
      window.setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }, [open]);

  const top20History = useMemo(() => history.slice(0, 20), [history]);

  const workflowServiceCount = useMemo(() => top20History.filter((item) => item.category === 'workflow_service').length, [top20History]);
  const workflowIntelligentCount = useMemo(() => top20History.filter((item) => item.category === 'workflow_intelligent').length, [top20History]);

  const categoryScopedHistory = useMemo(() => {
    if (activeCategory === 'all') return top20History;
    return top20History.filter((item) => item.category === activeCategory);
  }, [activeCategory, top20History]);

  const tabCounts = useMemo(() => {
    const counts: Record<DocumentNatureTab, number> = {
      all: categoryScopedHistory.length,
      word: 0,
      excel: 0,
      pdf: 0,
      autres: 0,
    };
    for (const item of categoryScopedHistory) {
      counts[resolveDocumentNatureTab(item.attachment)] += 1;
    }
    return counts;
  }, [categoryScopedHistory]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return categoryScopedHistory.filter((item) => {
      if (activeTab !== 'all' && resolveDocumentNatureTab(item.attachment) !== activeTab) {
        return false;
      }
      if (!q) return true;
      const label = resolveDocumentNatureLabel(item.attachment).toLowerCase();
      return item.attachment.name.toLowerCase().includes(q) || label.includes(q);
    });
  }, [categoryScopedHistory, activeTab, searchQuery]);

  const groupedItems = useMemo(() => {
    const order: DateGroupLabel[] = ["Aujourd'hui", 'La semaine dernière', 'Le mois dernier', 'Plus tôt cette année'];
    const groups = new Map<DateGroupLabel, { item: UploadedDocumentHistoryItem; flatIndex: number }[]>();
    filteredItems.forEach((item, flatIndex) => {
      const grp = getDateGroupLabel(item.uploadedAt);
      const list = groups.get(grp) || [];
      list.push({ item, flatIndex });
      groups.set(grp, list);
    });
    return order
      .filter((label) => (groups.get(label)?.length || 0) > 0)
      .map((label) => ({
        label,
        entries: groups.get(label)!,
      }));
  }, [filteredItems]);

  const toggleSelectKey = (key: string) => {
    setSelectedKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const handleConfirmAttach = () => {
    if (selectedKeys.length === 0) return;
    const selectedSet = new Set(selectedKeys);
    const docs = top20History.filter((it) => selectedSet.has(it.key)).map((it) => it.attachment);
    if (docs.length > 0) {
      onAttachSelected(docs);
      onClose();
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIndex((idx) => (filteredItems.length === 0 ? 0 : (idx + 1) % filteredItems.length));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIndex((idx) => (filteredItems.length === 0 ? 0 : (idx - 1 + filteredItems.length) % filteredItems.length));
        return;
      }
      if (e.key === 'Tab' && !e.shiftKey && document.activeElement === searchInputRef.current) {
        e.preventDefault();
        const curIdx = NATURE_TABS.findIndex((t) => t.id === activeTab);
        const nextTab = NATURE_TABS[(curIdx + 1) % NATURE_TABS.length];
        setActiveTab(nextTab.id);
        return;
      }
      if (e.key === 'Enter' && selectedKeys.length > 0) {
        e.preventDefault();
        handleConfirmAttach();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!open) return null;

  const isAlreadyInComposer = (doc: ClaraAttachmentPayload): boolean => {
    return currentAttachments.some((cur) => (cur.id && doc.id ? cur.id === doc.id : cur.name === doc.name && cur.size === doc.size));
  };

  return (
    <div role='dialog' aria-modal='true' aria-label='Importer ou sélectionner un document récent' onClick={onClose} className='fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4'>
      <div onClick={(e) => e.stopPropagation()} className='w-full max-w-[600px] max-h-[82vh] flex flex-col rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-elevated)] text-[var(--cp-text-primary)] shadow-2xl overflow-hidden'>
        {/* Search Header (Anthropic-style) */}
        <div className='flex items-center gap-2.5 px-4 pt-3.5 pb-2.5'>
          <Search className='w-4 h-4 text-[var(--cp-text-muted)] shrink-0' />
          <input ref={searchInputRef} type='text' value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder={activeCategory === 'workflow_service' ? 'Rechercher dans Workflow du service...' : activeCategory === 'workflow_intelligent' ? 'Rechercher dans Dossier Workflow intelligent...' : 'Rechercher dans vos documents importés...'} className='flex-1 bg-transparent text-sm text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-muted)] focus:outline-none' />
          <button type='button' onClick={onClose} aria-label='Fermer' className='p-1 rounded-lg text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] transition-colors cursor-pointer'>
            <X className='w-4 h-4' />
          </button>
        </div>

        {/* Single Mode Badge + Nature Filter Tabs */}
        <div className='px-4 pb-3 border-b border-[var(--cp-border-subtle)] space-y-2.5'>
          <div className='flex items-center justify-between gap-2'>
            <div className='flex items-center gap-2 min-w-0'>
              {activeCategory !== 'all' && (
                <button
                  type='button'
                  onClick={() => {
                    setActiveCategory('all');
                    setActiveTab('all');
                    setHighlightedIndex(0);
                  }}
                  className='inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-xs font-medium text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] transition-colors cursor-pointer shrink-0'
                >
                  <ArrowLeft className='w-3.5 h-3.5' />
                  <span>Retour</span>
                </button>
              )}
              <span className='inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--cp-sidebar-active)] text-[var(--cp-text-primary)] text-xs font-semibold truncate'>
                {activeCategory === 'workflow_service' ? <Workflow className='w-3.5 h-3.5 shrink-0' /> : activeCategory === 'workflow_intelligent' ? <FolderOpen className='w-3.5 h-3.5 shrink-0' /> : <Upload className='w-3.5 h-3.5 shrink-0' />}
                <span className='truncate'>{activeCategory === 'workflow_service' ? 'Importer Workflow du service' : activeCategory === 'workflow_intelligent' ? 'Dossier Workflow intelligent' : 'Importer'}</span>
              </span>
            </div>
            <span className='text-[11px] text-[var(--cp-text-muted)] shrink-0'>{activeCategory === 'all' ? `Top ${top20History.length} / 20 documents récents` : `${categoryScopedHistory.length} document(s)`}</span>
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

        {/* Scrollable Body: Actions + Chronological Top 20 Uploaded History */}
        <div className='flex-1 overflow-y-auto px-2 py-2.5 space-y-3'>
          {/* Actions Section */}
          <div>
            <div className='px-2.5 pb-1 text-[11px] font-medium text-[var(--cp-text-muted)]'>Actions</div>
            {activeCategory === 'all' ? (
              <div className='space-y-0.5'>
                <button
                  type='button'
                  onClick={() => {
                    onClose();
                    onTriggerUploadFromComputer();
                  }}
                  className='w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-[13px] font-medium text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] transition-colors cursor-pointer text-left'
                >
                  <Upload className='w-4 h-4 text-[var(--cp-text-secondary)] shrink-0' />
                  <span className='flex-1 truncate'>Importer depuis l&apos;ordinateur</span>
                </button>

                <button
                  type='button'
                  onClick={() => {
                    setActiveCategory('workflow_service');
                    setActiveTab('all');
                    setHighlightedIndex(0);
                  }}
                  className='w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-[13px] font-medium text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] transition-colors cursor-pointer text-left'
                >
                  <Workflow className='w-4 h-4 text-[var(--cp-text-secondary)] shrink-0' />
                  <span className='flex-1 truncate'>Importer Workflow du service</span>
                  <span className='flex items-center gap-1 text-[11px] text-[var(--cp-text-muted)] shrink-0'>
                    {workflowServiceCount > 0 && <span>{workflowServiceCount}</span>}
                    <ChevronRight className='w-3.5 h-3.5' />
                  </span>
                </button>

                <button
                  type='button'
                  onClick={() => {
                    setActiveCategory('workflow_intelligent');
                    setActiveTab('all');
                    setHighlightedIndex(0);
                  }}
                  className='w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-[13px] font-medium text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] transition-colors cursor-pointer text-left'
                >
                  <FolderOpen className='w-4 h-4 text-[var(--cp-text-secondary)] shrink-0' />
                  <span className='flex-1 truncate'>Dossier Workflow intelligent</span>
                  <span className='flex items-center gap-1 text-[11px] text-[var(--cp-text-muted)] shrink-0'>
                    {workflowIntelligentCount > 0 && <span>{workflowIntelligentCount}</span>}
                    <ChevronRight className='w-3.5 h-3.5' />
                  </span>
                </button>
              </div>
            ) : activeCategory === 'workflow_service' ? (
              <button
                type='button'
                onClick={() => {
                  onClose();
                  if (onTriggerUploadWorkflowService) {
                    onTriggerUploadWorkflowService();
                  } else {
                    onTriggerUploadFromComputer();
                  }
                }}
                className='w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-[13px] font-medium text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] transition-colors cursor-pointer text-left'
              >
                <Upload className='w-4 h-4 text-[var(--cp-text-secondary)] shrink-0' />
                <span>Importer un Workflow du service depuis l&apos;ordinateur</span>
              </button>
            ) : (
              <button
                type='button'
                onClick={() => {
                  onClose();
                  if (onTriggerUploadWorkflowIntelligent) {
                    onTriggerUploadWorkflowIntelligent();
                  } else {
                    onTriggerUploadFromComputer();
                  }
                }}
                className='w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-[13px] font-medium text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] transition-colors cursor-pointer text-left'
              >
                <Upload className='w-4 h-4 text-[var(--cp-text-secondary)] shrink-0' />
                <span>Importer dans le Dossier Workflow intelligent</span>
              </button>
            )}
          </div>

          {/* Chronological Top 20 History */}
          {filteredItems.length === 0 ? (
            <div className='px-4 py-8 text-center text-xs text-[var(--cp-text-muted)]'>{categoryScopedHistory.length === 0 ? (activeCategory === 'workflow_service' ? 'Aucun Workflow du service importé pour le moment. Utilisez l’action ci-dessus pour charger vos fichiers ou workflows JSON.' : activeCategory === 'workflow_intelligent' ? 'Aucun document dans le Dossier Workflow intelligent pour le moment. Utilisez l’action ci-dessus pour y ajouter des documents.' : "Aucun document importé pour le moment. Utilisez « Importer depuis l'ordinateur » pour charger votre premier fichier.") : 'Aucun document ne correspond à votre filtre.'}</div>
          ) : (
            groupedItems.map((group) => (
              <div key={group.label} className='space-y-0.5'>
                <div className='px-2.5 pb-1 text-[11px] font-medium text-[var(--cp-text-muted)]'>{group.label}</div>
                {group.entries.map(({ item, flatIndex }) => {
                  const isChecked = selectedKeys.includes(item.key);
                  const isHighlighted = highlightedIndex === flatIndex;
                  const alreadyAttached = isAlreadyInComposer(item.attachment);
                  const natureLabel = resolveDocumentNatureLabel(item.attachment);
                  const dateLabel = formatShortDate(item.uploadedAt);
                  const categoryBadge = activeCategory === 'all' ? (item.category === 'workflow_service' ? 'Workflow service' : item.category === 'workflow_intelligent' ? 'Workflow intelligent' : null) : null;

                  return (
                    <div key={item.key} onMouseEnter={() => setHighlightedIndex(flatIndex)} onClick={() => toggleSelectKey(item.key)} className={`group flex items-center gap-3 px-2.5 py-2 rounded-xl transition-colors cursor-pointer ${isHighlighted || isChecked ? 'bg-[var(--cp-sidebar-hover)]' : 'hover:bg-[var(--cp-sidebar-hover)]/70'}`}>
                      {/* Checkbox */}
                      <span role='checkbox' aria-checked={isChecked} className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${isChecked ? 'bg-[var(--cp-accent-bg)] border-[var(--cp-accent-bg)] text-[var(--cp-accent-text)]' : 'border-[var(--cp-border-strong)] bg-transparent group-hover:border-[var(--cp-text-secondary)]'}`}>
                        {isChecked && <Check className='w-3 h-3' strokeWidth={2.75} />}
                      </span>

                      {/* Document Name + Date */}
                      <div className='flex-1 min-w-0 flex items-center gap-1.5'>
                        <span className='text-[13px] font-medium text-[var(--cp-text-primary)] truncate'>{item.attachment.name}</span>
                        {dateLabel && <span className='text-[11.5px] text-[var(--cp-text-muted)] shrink-0'>· {dateLabel}</span>}
                        {categoryBadge && <span className='text-[10px] px-1.5 py-0.5 rounded border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] text-[var(--cp-text-secondary)] shrink-0'>{categoryBadge}</span>}
                        {alreadyAttached && <span className='text-[10.5px] px-1.5 py-0.5 rounded bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] shrink-0'>En contexte</span>}
                      </div>

                      {/* Right Nature Label + Icon + Optional Remove */}
                      <div className='flex items-center gap-2 shrink-0'>
                        {isHighlighted && <CornerDownLeft className='w-3.5 h-3.5 text-[var(--cp-text-muted)] hidden sm:inline' />}
                        <span className='text-[11.5px] text-[var(--cp-text-muted)]'>{natureLabel}</span>
                        <OfficeFileIcon fileName={item.attachment.name} fileType={item.attachment.type} size={16} />
                        {onRemoveFromHistory && (
                          <button
                            type='button'
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedKeys((prev) => prev.filter((k) => k !== item.key));
                              onRemoveFromHistory(item.key);
                            }}
                            title="Retirer de l'historique"
                            aria-label={`Retirer ${item.attachment.name} de l'historique`}
                            className='opacity-0 group-hover:opacity-100 p-1 rounded text-[var(--cp-text-muted)] hover:text-red-600 transition-opacity cursor-pointer'
                          >
                            <Trash2 className='w-3.5 h-3.5' />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* Footer Bar */}
        <div className='px-4 py-2.5 border-t border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/60 flex items-center justify-between gap-3 shrink-0'>
          <div className='text-[11px] text-[var(--cp-text-muted)] flex items-center gap-3 flex-wrap'>
            <span className='hidden sm:inline'>Naviguer ↑↓</span>
            <span className='hidden sm:inline'>Filtrer Tab</span>
            <span>{selectedKeys.length > 0 ? `${selectedKeys.length} document(s) sélectionné(s)` : 'Cochez des documents pour les renvoyer en contexte'}</span>
          </div>

          <div className='flex items-center gap-2 shrink-0'>
            <button type='button' onClick={onClose} className='px-3 py-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-xs font-medium text-[var(--cp-text-secondary)] cursor-pointer transition-colors'>
              Annuler
            </button>
            <button type='button' disabled={selectedKeys.length === 0} onClick={handleConfirmAttach} className='px-3.5 py-1.5 rounded-lg cp-accent-btn disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold cursor-pointer'>
              {selectedKeys.length > 0 ? `Ajouter au contexte (${selectedKeys.length})` : 'Ajouter au contexte'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DocumentPickerModal;
