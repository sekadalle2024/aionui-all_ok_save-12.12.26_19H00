import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Minus, Search } from 'lucide-react';

export interface ConversationalTreeItem {
  id: string;
  label: string;
  meta?: string;
  checked?: boolean;
  expanded?: boolean;
  selectable?: boolean;
  children?: ConversationalTreeItem[];
}

export interface ConversationalTreeValidationProps {
  title?: string;
  nodes: ConversationalTreeItem[];
  onChangeNodes: (next: ConversationalTreeItem[]) => void;
  searchable?: boolean;
  searchPlaceholder?: string;
  maxHeightClass?: string;
  footerActionLabel?: string;
  onConfirmSelection?: () => void;
  confirmDisabled?: boolean;
}

function setSubtreeChecked(node: ConversationalTreeItem, checked: boolean): ConversationalTreeItem {
  return {
    ...node,
    checked: node.selectable === false ? node.checked : checked,
    children: node.children?.map((child) => setSubtreeChecked(child, checked)),
  };
}

function toggleNodeCheckInTree(
  nodes: ConversationalTreeItem[],
  targetId: string
): ConversationalTreeItem[] {
  return nodes.map((node) => {
    if (node.id === targetId) {
      const nextChecked = !Boolean(node.checked);
      return setSubtreeChecked(node, nextChecked);
    }
    if (node.children && node.children.length > 0) {
      const nextChildren = toggleNodeCheckInTree(node.children, targetId);
      const selectableChildren = nextChildren.filter((c) => c.selectable !== false);
      const allChecked =
        selectableChildren.length > 0 && selectableChildren.every((c) => Boolean(c.checked));
      return {
        ...node,
        checked: selectableChildren.length > 0 ? allChecked : node.checked,
        children: nextChildren,
      };
    }
    return node;
  });
}

function toggleNodeExpandInTree(
  nodes: ConversationalTreeItem[],
  targetId: string
): ConversationalTreeItem[] {
  return nodes.map((node) => {
    if (node.id === targetId) {
      return { ...node, expanded: !(node.expanded ?? true) };
    }
    if (node.children && node.children.length > 0) {
      return {
        ...node,
        children: toggleNodeExpandInTree(node.children, targetId),
      };
    }
    return node;
  });
}

function countCheckedLeaves(nodes: ConversationalTreeItem[]): number {
  let count = 0;
  for (const n of nodes) {
    if (n.children && n.children.length > 0) {
      count += countCheckedLeaves(n.children);
    } else if (n.selectable !== false && n.checked) {
      count += 1;
    }
  }
  return count;
}

function countTotalLeaves(nodes: ConversationalTreeItem[]): number {
  let count = 0;
  for (const n of nodes) {
    if (n.children && n.children.length > 0) {
      count += countTotalLeaves(n.children);
    } else if (n.selectable !== false) {
      count += 1;
    }
  }
  return count;
}

function filterTreeByQuery(nodes: ConversationalTreeItem[], q: string): ConversationalTreeItem[] {
  if (!q) return nodes;
  const result: ConversationalTreeItem[] = [];
  for (const node of nodes) {
    const matchesSelf = `${node.label} ${node.meta || ''}`.toLowerCase().includes(q);
    const filteredChildren = node.children ? filterTreeByQuery(node.children, q) : [];
    if (matchesSelf) {
      result.push({ ...node, expanded: true });
    } else if (filteredChildren.length > 0) {
      result.push({ ...node, expanded: true, children: filteredChildren });
    }
  }
  return result;
}

function hasIndeterminateChildren(node: ConversationalTreeItem): boolean {
  if (!node.children || node.children.length === 0) return false;
  const selectable = node.children.filter((c) => c.selectable !== false);
  if (selectable.length === 0) return false;
  const checkedCount = selectable.filter((c) => Boolean(c.checked)).length;
  return (checkedCount > 0 && checkedCount < selectable.length) || node.children.some(hasIndeterminateChildren);
}

export const ConversationalTreeValidation: React.FC<ConversationalTreeValidationProps> = ({
  title,
  nodes,
  onChangeNodes,
  searchable = false,
  searchPlaceholder = 'Filtrer les options...',
  maxHeightClass = 'max-h-72',
  footerActionLabel,
  onConfirmSelection,
  confirmDisabled = false,
}) => {
  const [query, setQuery] = useState('');

  const filteredNodes = useMemo(
    () => filterTreeByQuery(nodes, query.trim().toLowerCase()),
    [nodes, query]
  );

  const checkedCount = useMemo(() => countCheckedLeaves(nodes), [nodes]);
  const totalCount = useMemo(() => countTotalLeaves(nodes), [nodes]);

  const handleToggleAll = (checked: boolean) => {
    onChangeNodes(nodes.map((n) => setSubtreeChecked(n, checked)));
  };

  const renderNode = (node: ConversationalTreeItem, depth = 0): React.ReactNode => {
    const hasChildren = Boolean(node.children && node.children.length > 0);
    const isExpanded = node.expanded ?? depth === 0;
    const isChecked = Boolean(node.checked);
    const indeterminate = !isChecked && hasIndeterminateChildren(node);

    return (
      <div key={node.id} className='select-none'>
        <div
          className='flex items-start gap-2 py-1.5 px-2 rounded-lg hover:bg-[var(--cp-sidebar-hover)]/70 transition-colors'
          style={{ paddingLeft: `${depth * 18 + 8}px` }}
        >
          {hasChildren ? (
            <button
              type='button'
              onClick={() => onChangeNodes(toggleNodeExpandInTree(nodes, node.id))}
              className='mt-0.5 w-4 h-4 flex items-center justify-center text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] cursor-pointer shrink-0'
              aria-label={isExpanded ? 'Replier' : 'Déplier'}
            >
              {isExpanded ? <ChevronDown className='w-3.5 h-3.5' /> : <ChevronRight className='w-3.5 h-3.5' />}
            </button>
          ) : (
            <span className='w-4 shrink-0' />
          )}

          {node.selectable !== false && (
            <button
              type='button'
              onClick={() => onChangeNodes(toggleNodeCheckInTree(nodes, node.id))}
              aria-pressed={isChecked}
              className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                isChecked || indeterminate
                  ? 'cp-accent-btn border-transparent'
                  : 'border-[var(--cp-border-strong)] bg-[var(--cp-canvas-bg)]'
              }`}
            >
              {isChecked ? (
                <Check className='w-3 h-3' />
              ) : indeterminate ? (
                <Minus className='w-3 h-3' />
              ) : null}
            </button>
          )}

          <button
            type='button'
            onClick={() => {
              if (node.selectable !== false) {
                onChangeNodes(toggleNodeCheckInTree(nodes, node.id));
              } else if (hasChildren) {
                onChangeNodes(toggleNodeExpandInTree(nodes, node.id));
              }
            }}
            className='flex-1 min-w-0 text-left cursor-pointer'
          >
            <div className={`text-xs leading-snug ${hasChildren ? 'font-semibold text-[var(--cp-text-primary)]' : 'font-medium text-[var(--cp-text-primary)]'}`}>
              {node.label}
            </div>
            {node.meta && (
              <div className='text-[11px] text-[var(--cp-text-muted)] leading-snug truncate'>
                {node.meta}
              </div>
            )}
          </button>
        </div>

        {hasChildren && isExpanded && (
          <div className='border-l border-[var(--cp-border-subtle)] ml-4'>
            {node.children!.map((child) => renderNode(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className='rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] overflow-hidden'>
      {(title || searchable) && (
        <div className='px-3.5 py-2.5 border-b border-[var(--cp-border-subtle)] flex flex-wrap items-center justify-between gap-2'>
          <div className='text-xs text-[var(--cp-text-secondary)]'>
            {title && <span className='font-semibold text-[var(--cp-text-primary)]'>{title}</span>}
            {totalCount > 0 && (
              <span className='ml-2 font-mono text-[11px] text-[var(--cp-text-muted)] tabular-nums'>
                {checkedCount}/{totalCount} validé(s)
              </span>
            )}
          </div>

          <div className='flex items-center gap-2 text-[11px]'>
            {totalCount > 0 && (
              <>
                <button
                  type='button'
                  onClick={() => handleToggleAll(true)}
                  className='text-[var(--cp-accent-bg)] hover:underline cursor-pointer'
                >
                  Tout cocher
                </button>
                <span aria-hidden='true' className='text-[var(--cp-text-muted)]'>·</span>
                <button
                  type='button'
                  onClick={() => handleToggleAll(false)}
                  className='text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:underline cursor-pointer'
                >
                  Tout décocher
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {searchable && (
        <div className='px-3 py-2 border-b border-[var(--cp-border-subtle)] flex items-center gap-2 bg-[var(--cp-canvas-bg)]/50'>
          <Search className='w-3.5 h-3.5 text-[var(--cp-text-muted)] shrink-0' />
          <input
            type='text'
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={searchPlaceholder}
            className='w-full bg-transparent text-xs text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-muted)] focus:outline-none'
          />
        </div>
      )}

      <div className={`${maxHeightClass} overflow-y-auto p-1.5 space-y-0.5`}>
        {filteredNodes.length === 0 ? (
          <div className='py-6 text-center text-xs text-[var(--cp-text-muted)]'>
            Aucun élément correspondant.
          </div>
        ) : (
          filteredNodes.map((node) => renderNode(node, 0))
        )}
      </div>

      {footerActionLabel && onConfirmSelection && (
        <div className='px-3.5 py-2.5 border-t border-[var(--cp-border-subtle)] flex items-center justify-between gap-2 bg-[var(--cp-canvas-bg)]/40'>
          <span className='text-[11px] text-[var(--cp-text-muted)] tabular-nums'>
            {checkedCount} élément(s) sélectionné(s)
          </span>
          <button
            type='button'
            disabled={confirmDisabled}
            onClick={onConfirmSelection}
            className='inline-flex items-center gap-1.5 rounded-full cp-accent-btn px-4 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer'
          >
            <Check className='w-3.5 h-3.5' />
            <span>{footerActionLabel}</span>
          </button>
        </div>
      )}
    </div>
  );
};

export default ConversationalTreeValidation;
