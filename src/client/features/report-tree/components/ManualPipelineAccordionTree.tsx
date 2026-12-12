import React, { useMemo, useState } from 'react';
import { CheckSquare, ChevronDown, ChevronRight, FolderTree, Plus, Search, Square } from 'lucide-react';
import type { ManualPipelineGroup, ManualPipelineTreeItem } from '../types';

export interface ManualPipelineAccordionTreeProps {
  groups: ManualPipelineGroup[];
  title?: string;
  subtitle?: string;
  actionLabel?: string;
  onAddSingleItem: (item: ManualPipelineTreeItem) => void;
  onAddSelectedItems: (items: ManualPipelineTreeItem[]) => void;
  compact?: boolean;
}

export const ManualPipelineAccordionTree: React.FC<ManualPipelineAccordionTreeProps> = ({
  groups,
  title = 'Pipeline manuel · Menu dépliant & TreeView',
  subtitle = 'Dépliez les dossiers, cochez les nodes FRAP ou Modélisateur, puis injectez-les en séquence.',
  actionLabel = 'Injecter la sélection',
  onAddSingleItem,
  onAddSelectedItems,
  compact = false,
}) => {
  const [search, setSearch] = useState('');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    groups.forEach((g, idx) => {
      initial[g.id] = idx === 0;
    });
    return initial;
  });
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return groups;
    return groups
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (item) =>
            item.label.toLowerCase().includes(q) ||
            item.description.toLowerCase().includes(q) ||
            (item.ref || '').toLowerCase().includes(q)
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [groups, search]);

  const allFlatItems = useMemo(() => groups.flatMap((g) => g.items), [groups]);

  const selectedItems = useMemo(
    () => allFlatItems.filter((item) => selectedIds[item.id]),
    [allFlatItems, selectedIds]
  );

  const toggleGroup = (id: string) => {
    setExpandedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleWholeGroup = (group: ManualPipelineGroup) => {
    const allChecked = group.items.every((i) => selectedIds[i.id]);
    setSelectedIds((prev) => {
      const next = { ...prev };
      group.items.forEach((item) => {
        next[item.id] = !allChecked;
      });
      return next;
    });
  };

  const expandAll = () => {
    const next: Record<string, boolean> = {};
    groups.forEach((g) => {
      next[g.id] = true;
    });
    setExpandedGroups(next);
  };

  const collapseAll = () => {
    const next: Record<string, boolean> = {};
    groups.forEach((g) => {
      next[g.id] = false;
    });
    setExpandedGroups(next);
  };

  return (
    <div className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/60 flex flex-col min-h-0 overflow-hidden'>
      <div className='px-3 py-2.5 border-b border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-wrap items-center justify-between gap-2'>
        <div className='flex items-center gap-2 min-w-0'>
          <FolderTree className='w-4 h-4 text-[var(--cp-accent-bg)] shrink-0' />
          <div className='min-w-0'>
            <div className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>{title}</div>
            {!compact && <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>{subtitle}</div>}
          </div>
        </div>

        <div className='flex items-center gap-1.5 shrink-0'>
          <button
            type='button'
            onClick={expandAll}
            className='px-2 py-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[11px] font-medium text-[var(--cp-text-secondary)] cursor-pointer'
          >
            Tout déplier
          </button>
          <button
            type='button'
            onClick={collapseAll}
            className='px-2 py-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[11px] font-medium text-[var(--cp-text-secondary)] cursor-pointer'
          >
            Tout replier
          </button>
          <button
            type='button'
            disabled={selectedItems.length === 0}
            onClick={() => {
              onAddSelectedItems(selectedItems);
              setSelectedIds({});
            }}
            className='inline-flex items-center gap-1 px-2.5 py-1 rounded-lg cp-accent-btn text-[11px] font-semibold cursor-pointer disabled:opacity-40 whitespace-nowrap'
          >
            <Plus className='w-3 h-3' />
            <span>
              {actionLabel} ({selectedItems.length})
            </span>
          </button>
        </div>
      </div>

      <div className='px-3 py-2 border-b border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)]/60'>
        <div className='flex items-center gap-2 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-2.5 py-1.5'>
          <Search className='w-3.5 h-3.5 text-[var(--cp-text-muted)] shrink-0' />
          <input
            type='text'
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder='Filtrer les nodes FRAP ou composants du modélisateur…'
            className='flex-1 bg-transparent text-xs text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-muted)] focus:outline-none'
          />
        </div>
      </div>

      <div className='p-2.5 space-y-2 overflow-y-auto max-h-[340px]'>
        {filteredGroups.length === 0 ? (
          <div className='py-6 text-center text-xs text-[var(--cp-text-muted)]'>Aucun élément trouvé.</div>
        ) : (
          filteredGroups.map((group) => {
            const isOpen = Boolean(expandedGroups[group.id]) || search.trim().length > 0;
            const groupCheckedCount = group.items.filter((i) => selectedIds[i.id]).length;
            const allGroupChecked = group.items.length > 0 && groupCheckedCount === group.items.length;

            return (
              <div
                key={group.id}
                className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] overflow-hidden'
              >
                <div className='px-2.5 py-2 flex items-center justify-between gap-2 hover:bg-[var(--cp-sidebar-hover)]/45 transition-colors'>
                  <button
                    type='button'
                    onClick={() => toggleGroup(group.id)}
                    className='flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer'
                  >
                    {isOpen ? (
                      <ChevronDown className='w-3.5 h-3.5 text-[var(--cp-accent-bg)] shrink-0' />
                    ) : (
                      <ChevronRight className='w-3.5 h-3.5 text-[var(--cp-text-muted)] shrink-0' />
                    )}
                    <div className='min-w-0'>
                      <div className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>{group.label}</div>
                      {!compact && <div className='text-[10.5px] text-[var(--cp-text-muted)] truncate'>{group.subtitle}</div>}
                    </div>
                  </button>

                  <div className='flex items-center gap-2 shrink-0'>
                    <span className='text-[10.5px] font-mono tabular-nums text-[var(--cp-text-muted)]'>
                      {groupCheckedCount}/{group.items.length}
                    </span>
                    <button
                      type='button'
                      onClick={() => toggleWholeGroup(group)}
                      className='p-1 rounded hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-accent-bg)] cursor-pointer'
                      title={allGroupChecked ? 'Tout décocher dans ce groupe' : 'Tout cocher dans ce groupe'}
                    >
                      {allGroupChecked ? <CheckSquare className='w-3.5 h-3.5' /> : <Square className='w-3.5 h-3.5' />}
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className='border-t border-[var(--cp-border-subtle)] pl-5 pr-2 py-1.5 space-y-1 bg-[var(--cp-canvas-bg)]/40'>
                    {group.items.map((item) => {
                      const checked = Boolean(selectedIds[item.id]);
                      const kindLabel =
                        item.kind === 'frap_command'
                          ? 'Node FRAP'
                          : item.kind === 'report_component'
                            ? 'Composant'
                            : item.kind === 'report_chapter'
                              ? 'Chapitre'
                              : 'Commentaire';

                      return (
                        <div
                          key={item.id}
                          className={`flex items-start justify-between gap-2 px-2 py-1.5 rounded-lg border transition-colors ${
                            checked
                              ? 'border-[var(--cp-accent-bg)]/50 bg-[var(--cp-accent-soft-bg)]/20'
                              : 'border-transparent hover:bg-[var(--cp-surface-bg)]'
                          }`}
                        >
                          <label className='flex items-start gap-2 min-w-0 flex-1 cursor-pointer'>
                            <input
                              type='checkbox'
                              checked={checked}
                              onChange={() => toggleItem(item.id)}
                              className='mt-0.5 rounded cursor-pointer'
                            />
                            <div className='min-w-0 flex-1'>
                              <div className='flex items-center gap-1.5 flex-wrap'>
                                <span className='text-xs font-medium text-[var(--cp-text-primary)] truncate'>
                                  {item.label}
                                </span>
                                <span className='text-[10px] font-mono text-[var(--cp-text-muted)]'>
                                  {kindLabel}
                                  {item.ref ? ` · ${item.ref}` : ''}
                                </span>
                              </div>
                              <div className='text-[11px] text-[var(--cp-text-muted)] line-clamp-1'>
                                {item.description}
                              </div>
                            </div>
                          </label>

                          <button
                            type='button'
                            onClick={() => onAddSingleItem(item)}
                            className='shrink-0 w-6 h-6 rounded-md border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:border-[var(--cp-accent-bg)] hover:text-[var(--cp-accent-bg)] text-[var(--cp-text-secondary)] flex items-center justify-center cursor-pointer'
                            title={`Ajouter « ${item.label} »`}
                          >
                            <Plus className='w-3.5 h-3.5' />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default ManualPipelineAccordionTree;
