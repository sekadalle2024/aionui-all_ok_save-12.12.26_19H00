import React, { useState, useEffect } from 'react';
import type { DragEvent } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronDown, ChevronRight, X } from 'lucide-react';
import type { ReportNode } from '../types';

export type DropPos = 'before' | 'after' | 'inside';

export interface ReportTreeRowProps {
  node: ReportNode;
  depth: number;
  numbering: Map<string, string>;
  selectedId: string | null;
  dropIndicator: { id: string | null; pos: DropPos } | null;
  onSelect: (id: string) => void;
  onToggleOpen: (id: string) => void;
  onUpdateTitle: (id: string, title: string) => void;
  onUpdateText: (id: string, text: string) => void;
  onMoveUp: (id: string) => void;
  onMoveDown: (id: string) => void;
  onIndent: (id: string) => void;
  onOutdent: (id: string) => void;
  onDelete: (id: string) => void;
  onDragStartNode: (e: DragEvent<HTMLDivElement>, id: string) => void;
  onDragOverRow: (e: DragEvent<HTMLDivElement>, node: ReportNode) => void;
  onDropOnRow: (e: DragEvent<HTMLDivElement>) => void;
  onDragEndAll: () => void;
}

const BADGE_LABEL: Record<ReportNode['type'], string> = {
  chapter: 'Chapitre',
  group: 'Groupe',
  component: 'Graphique',
  comment: 'Texte',
};

const BADGE_CLASS: Record<ReportNode['type'], string> = {
  chapter: 'bg-[#7b1e3a] text-white dark:bg-[#d0587d] dark:text-[#1a0d12]',
  group: 'bg-[#b26a00] text-white dark:bg-[#e0a040] dark:text-[#1a1200]',
  component: 'bg-[#2f6fa8] text-white',
  comment: 'bg-[#2e7d32] text-white dark:bg-[#5fbf65] dark:text-[#06200a]',
};

export const ReportTreeRow: React.FC<ReportTreeRowProps> = React.memo(
  ({
    node,
    depth,
    numbering,
    selectedId,
    dropIndicator,
    onSelect,
    onToggleOpen,
    onUpdateTitle,
    onUpdateText,
    onMoveUp,
    onMoveDown,
    onIndent,
    onOutdent,
    onDelete,
    onDragStartNode,
    onDragOverRow,
    onDropOnRow,
    onDragEndAll,
  }) => {
    const isContainer = node.type === 'chapter' || node.type === 'group';
    const isSelected = selectedId === node.id;
    const chapterNum = node.type === 'chapter' ? numbering.get(node.id) : undefined;
    const isDropTarget = dropIndicator && dropIndicator.id === node.id;

    const [localTitle, setLocalTitle] = useState(node.title);
    const [localText, setLocalText] = useState(node.text || '');

    useEffect(() => {
      setLocalTitle(node.title);
    }, [node.title]);

    useEffect(() => {
      setLocalText(node.text || '');
    }, [node.text]);

    const dropRingClass =
      isDropTarget && dropIndicator.pos === 'before'
        ? 'shadow-[0_-3px_0_var(--cp-accent-bg)]'
        : isDropTarget && dropIndicator.pos === 'after'
          ? 'shadow-[0_3px_0_var(--cp-accent-bg)]'
          : isDropTarget && dropIndicator.pos === 'inside'
            ? 'bg-[var(--cp-accent-soft-bg)]/45 border-[var(--cp-accent-bg)]'
            : '';

    return (
      <div className={node.type === 'group' ? 'group-node' : undefined}>
        <div
          role='treeitem'
          aria-level={depth + 1}
          aria-expanded={isContainer ? node.open : undefined}
          aria-selected={isSelected}
          tabIndex={0}
          data-report-row-id={node.id}
          draggable
          onClick={(e) => {
            if ((e.target as HTMLElement).tagName === 'INPUT') return;
            onSelect(node.id);
          }}
          onFocus={() => onSelect(node.id)}
          onKeyDown={(e) => {
            const tag = (e.target as HTMLElement).tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA') return;
            if (e.altKey && e.key === 'ArrowUp') {
              e.preventDefault();
              onMoveUp(node.id);
            } else if (e.altKey && e.key === 'ArrowDown') {
              e.preventDefault();
              onMoveDown(node.id);
            } else if (e.key === 'Delete') {
              e.preventDefault();
              onDelete(node.id);
            } else if (isContainer && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
              e.preventDefault();
              if ((e.key === 'ArrowRight' && !node.open) || (e.key === 'ArrowLeft' && node.open)) {
                onToggleOpen(node.id);
              }
            }
          }}
          onDragStart={(e) => onDragStartNode(e, node.id)}
          onDragOver={(e) => onDragOverRow(e, node)}
          onDrop={onDropOnRow}
          onDragEnd={onDragEndAll}
          className={`group flex items-center gap-1.5 px-2 py-1.5 rounded-lg border my-0.5 transition-colors cursor-grab ${
            isSelected
              ? 'border-[var(--cp-accent-bg)] bg-[var(--cp-accent-soft-bg)]/20'
              : 'border-transparent hover:bg-[var(--cp-sidebar-hover)]/70'
          } ${dropRingClass}`}
        >
          <button
            type='button'
            onClick={(e) => {
              e.stopPropagation();
              if (isContainer) onToggleOpen(node.id);
            }}
            aria-label={isContainer ? (node.open ? 'Replier' : 'Déplier') : undefined}
            className={`w-5 h-5 flex items-center justify-center rounded text-[var(--cp-text-muted)] shrink-0 ${
              isContainer ? 'hover:text-[var(--cp-text-primary)] cursor-pointer' : 'pointer-events-none opacity-0'
            }`}
          >
            {isContainer && (node.open ? <ChevronDown className='w-3.5 h-3.5' /> : <ChevronRight className='w-3.5 h-3.5' />)}
          </button>

          <span className={`px-1.5 py-0.5 rounded text-[10.5px] font-bold shrink-0 ${BADGE_CLASS[node.type]}`}>
            {BADGE_LABEL[node.type]}
          </span>

          {chapterNum && (
            <span className='font-bold text-xs text-[var(--cp-accent-bg)] tabular-nums shrink-0'>
              {chapterNum}
            </span>
          )}

          {node.ref && (
            <span className='text-[10.5px] font-mono text-[var(--cp-text-muted)] shrink-0'>{node.ref}</span>
          )}

          <input
            type='text'
            aria-label='Titre du nœud'
            value={localTitle}
            onChange={(e) => {
              const next = e.target.value;
              setLocalTitle(next);
              onUpdateTitle(node.id, next);
            }}
            className={`flex-1 min-w-0 bg-transparent border border-transparent hover:border-[var(--cp-border-subtle)] focus:border-[var(--cp-accent-bg)] focus:bg-[var(--cp-surface-bg)] rounded px-1.5 py-0.5 text-[var(--cp-text-primary)] focus:outline-none ${
              node.type === 'chapter' ? 'text-[14px] font-bold' : 'text-[13px] font-medium'
            }`}
          />

          <div className='flex items-center gap-0.5 shrink-0 opacity-30 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity'>
            <button
              type='button'
              onClick={(e) => {
                e.stopPropagation();
                onMoveUp(node.id);
              }}
              title='Monter'
              aria-label='Monter'
              className='w-6 h-6 rounded hover:bg-[var(--cp-border-subtle)] text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] flex items-center justify-center cursor-pointer'
            >
              <ArrowUp className='w-3 h-3' />
            </button>
            <button
              type='button'
              onClick={(e) => {
                e.stopPropagation();
                onMoveDown(node.id);
              }}
              title='Descendre'
              aria-label='Descendre'
              className='w-6 h-6 rounded hover:bg-[var(--cp-border-subtle)] text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] flex items-center justify-center cursor-pointer'
            >
              <ArrowDown className='w-3 h-3' />
            </button>
            <button
              type='button'
              onClick={(e) => {
                e.stopPropagation();
                onIndent(node.id);
              }}
              title='Placer dans l’élément précédent'
              aria-label='Indenter'
              className='w-6 h-6 rounded hover:bg-[var(--cp-border-subtle)] text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] flex items-center justify-center cursor-pointer'
            >
              <ArrowRight className='w-3 h-3' />
            </button>
            <button
              type='button'
              onClick={(e) => {
                e.stopPropagation();
                onOutdent(node.id);
              }}
              title='Sortir du parent'
              aria-label='Désindenter'
              className='w-6 h-6 rounded hover:bg-[var(--cp-border-subtle)] text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] flex items-center justify-center cursor-pointer'
            >
              <ArrowLeft className='w-3 h-3' />
            </button>
            <button
              type='button'
              onClick={(e) => {
                e.stopPropagation();
                onDelete(node.id);
              }}
              title='Supprimer'
              aria-label='Supprimer'
              className='w-6 h-6 rounded hover:bg-red-500/15 text-[var(--cp-text-muted)] hover:text-red-500 flex items-center justify-center cursor-pointer'
            >
              <X className='w-3 h-3' />
            </button>
          </div>
        </div>

        {node.type === 'comment' && (
          <textarea
            value={localText}
            onChange={(e) => {
              const next = e.target.value;
              setLocalText(next);
              onUpdateText(node.id, next);
            }}
            placeholder='Saisir le commentaire…'
            aria-label={`Commentaire : ${node.title}`}
            className='w-[calc(100%-28px)] ml-7 mb-1.5 min-h-[54px] resize-y rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-2.5 py-1.5 text-xs text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-muted)] focus:outline-none focus:border-[var(--cp-accent-bg)]'
          />
        )}

        {isContainer && node.open && (
          <div
            className={`ml-5 pl-2.5 border-l border-dashed ${
              node.type === 'group'
                ? 'border-[#b26a00] dark:border-[#e0a040] grid grid-cols-1 xl:grid-cols-2 gap-x-2'
                : 'border-[var(--cp-border-strong)]'
            }`}
          >
            {node.children.length === 0 ? (
              <div className='col-span-full text-[12px] text-[var(--cp-text-muted)] px-2.5 py-2 my-1 rounded-lg border border-dashed border-[var(--cp-border-subtle)]'>
                Glissez ici un graphique ou un commentaire.
              </div>
            ) : (
              node.children.map((child) => (
                <ReportTreeRow
                  key={child.id}
                  node={child}
                  depth={depth + 1}
                  numbering={numbering}
                  selectedId={selectedId}
                  dropIndicator={dropIndicator}
                  onSelect={onSelect}
                  onToggleOpen={onToggleOpen}
                  onUpdateTitle={onUpdateTitle}
                  onUpdateText={onUpdateText}
                  onMoveUp={onMoveUp}
                  onMoveDown={onMoveDown}
                  onIndent={onIndent}
                  onOutdent={onOutdent}
                  onDelete={onDelete}
                  onDragStartNode={onDragStartNode}
                  onDragOverRow={onDragOverRow}
                  onDropOnRow={onDropOnRow}
                  onDragEndAll={onDragEndAll}
                />
              ))
            )}
          </div>
        )}
      </div>
    );
  }
);

ReportTreeRow.displayName = 'ReportTreeRow';

export default ReportTreeRow;
