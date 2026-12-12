import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  BarChart3,
  CalendarRange,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  ClipboardCheck,
  CornerLeftUp,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderOpen,
  Layers,
  Link2,
  ListTodo,
  Lock,
  Maximize2,
  Menu,
  MessageSquareWarning,
  Minus,
  Monitor,
  MoreVertical,
  Move,
  Palette,
  PanelRight,
  Search,
  Share2,
  ShieldCheck,
  Table2,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_DEMO_EXPANDED_IDS,
  FROZEN_WORKFLOW_DEMO_TREES,
} from '../data/frozenWorkflowDemoData';
import type {
  WorkflowDemoCheckState,
  WorkflowDemoContextMenuState,
  WorkflowDemoDocumentProps,
  WorkflowDemoThemeId,
  WorkflowDemoTreeNode,
  WorkflowDemoViewMode,
} from '../types/workflowDemo';
import {
  WORKFLOW_DEMO_THEMES,
  getWorkflowDemoTheme,
  getWorkflowDemoThemeStyleVars,
} from '../utils/workflowDemoThemes';
import {
  WORKFLOW_DEMO_STATUS_LABELS,
  collectDemoAllNodeIds,
  collectDemoExpandableIds,
  collectDemoLeafIds,
  collectDemoSubtreeExpandableIds,
  countDemoDocumentsInNode,
  demoNodeMatchesSearch,
  getDemoCheckState,
} from '../utils/workflowDemoTreeOps';
import { WorkflowDemoContextMenu } from './WorkflowDemoContextMenu';
import '../styles/workflowDemo.css';

const DemoTriCheckbox: React.FC<{
  state: WorkflowDemoCheckState;
  onChange: () => void;
  ariaLabel: string;
}> = ({ state, onChange, ariaLabel }) => (
  <button
    type="button"
    role="checkbox"
    aria-checked={state === 'indeterminate' ? 'mixed' : state === 'checked'}
    aria-label={ariaLabel}
    onClick={(e) => {
      e.stopPropagation();
      onChange();
    }}
    className="flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors cursor-pointer"
    style={{
      backgroundColor:
        state !== 'unchecked' ? 'var(--wfd-primary)' : 'var(--wfd-panel-elevated)',
      borderColor:
        state !== 'unchecked'
          ? 'var(--wfd-primary-border)'
          : 'var(--wfd-panel-border)',
      color: 'var(--wfd-primary-text)',
    }}
  >
    {state === 'checked' && <Check className="h-3 w-3 stroke-[3]" />}
    {state === 'indeterminate' && <Minus className="h-3 w-3 stroke-[3]" />}
  </button>
);

export const WorkflowDocumentaireDemo: React.FC<WorkflowDemoDocumentProps> = ({
  initialTrees = FROZEN_WORKFLOW_DEMO_TREES,
  defaultExpandedIds = DEFAULT_DEMO_EXPANDED_IDS,
  defaultThemeId = 'slide-menu-e',
  showDemoActionNotice = true,
  onSelectNode,
  onDemoActionAttempt,
  onClose,
  className = '',
}) => {
  const [trees] = useState<WorkflowDemoTreeNode[]>(initialTrees);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(
    () => new Set(defaultExpandedIds)
  );
  const [checkedIds, setCheckedIds] = useState<Set<string>>(() => new Set());
  const [highlightedNodeId, setHighlightedNodeId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [themeId, setThemeId] = useState<WorkflowDemoThemeId>(defaultThemeId);
  const [viewMode] = useState<WorkflowDemoViewMode>('standard');

  useEffect(() => {
    setThemeId(defaultThemeId);
  }, [defaultThemeId]);

  // Menu "Menu & Recherche"
  const [showHeaderDropdown, setShowHeaderDropdown] = useState(false);
  const [showDropdownThemes, setShowDropdownThemes] = useState(false);
  const [showDropdownViewMode, setShowDropdownViewMode] = useState(false);
  const headerMenuRef = useRef<HTMLDivElement>(null);

  // Menu contextuel droit
  const [contextMenu, setContextMenu] =
    useState<WorkflowDemoContextMenuState | null>(null);

  // Bandeau discret lorsqu'une action non fonctionnelle est cliquée
  const [demoNotice, setDemoNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const activeTheme = useMemo(() => getWorkflowDemoTheme(themeId), [themeId]);
  const themeVars = useMemo(
    () => getWorkflowDemoThemeStyleVars(activeTheme),
    [activeTheme]
  );

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        headerMenuRef.current &&
        !headerMenuRef.current.contains(e.target as Node)
      ) {
        setShowHeaderDropdown(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const triggerDemoAction = (
    actionLabel: string,
    node: WorkflowDemoTreeNode | null = null
  ) => {
    onDemoActionAttempt?.(actionLabel, node);
    if (!showDemoActionNotice) return;
    setDemoNotice(
      `Mode démo · « ${actionLabel} » non actif (navigation seule)`
    );
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setDemoNotice(null);
    }, 2600);
  };

  const handleToggleExpand = (nodeId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  };

  const handleExpandBranch = (node: WorkflowDemoTreeNode) => {
    const branchIds = collectDemoSubtreeExpandableIds(node);
    setExpandedIds((prev) => {
      const next = new Set(prev);
      branchIds.forEach((id) => next.add(id));
      return next;
    });
  };

  const handleCollapseBranch = (node: WorkflowDemoTreeNode) => {
    const branchIds = new Set(collectDemoSubtreeExpandableIds(node));
    setExpandedIds((prev) => {
      const next = new Set(prev);
      branchIds.forEach((id) => next.delete(id));
      return next;
    });
  };

  const handleExpandAll = () => {
    setExpandedIds(new Set(collectDemoExpandableIds(trees)));
  };

  const handleCollapseAll = () => {
    setExpandedIds(new Set());
  };

  const handleToggleCheck = (node: WorkflowDemoTreeNode) => {
    const leaves = collectDemoLeafIds(node);
    const currentState = getDemoCheckState(node, checkedIds);
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (currentState === 'checked') {
        leaves.forEach((id) => next.delete(id));
        next.delete(node.id);
      } else {
        leaves.forEach((id) => next.add(id));
        if (!node.children || node.children.length === 0) {
          next.add(node.id);
        }
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    setCheckedIds(new Set(collectDemoAllNodeIds(trees)));
  };

  const handleClearChecked = () => {
    setCheckedIds(new Set());
  };

  const openContextMenuAt = (
    x: number,
    y: number,
    node: WorkflowDemoTreeNode | null
  ) => {
    setShowHeaderDropdown(false);
    setContextMenu({ x, y, node });
  };

  const isSearching = searchQuery.trim().length > 0;
  const visibleRoots = useMemo(
    () =>
      trees.filter((root) =>
        isSearching ? demoNodeMatchesSearch(root, searchQuery) : true
      ),
    [trees, isSearching, searchQuery]
  );

  const renderNode = (
    node: WorkflowDemoTreeNode,
    level: number,
    ancestorLocked = false
  ): React.ReactNode => {
    if (isSearching && !demoNodeMatchesSearch(node, searchQuery)) return null;

    const hasChildren = Boolean(node.children && node.children.length > 0);
    const isExpanded = isSearching ? true : expandedIds.has(node.id);
    const checkState = getDemoCheckState(node, checkedIds);
    const isHighlighted = highlightedNodeId === node.id;
    const isContextTarget = contextMenu?.node?.id === node.id;
    const effectivelyLocked = ancestorLocked || Boolean(node.locked);
    const collectionDocCount =
      node.nodeType === 'collection' ? countDemoDocumentsInNode(node) : 0;

    const accentIconStyle: React.CSSProperties = {
      color: 'var(--wfd-primary-border)',
    };
    const mutedIconStyle: React.CSSProperties = {
      color: 'var(--wfd-panel-muted)',
    };

    const renderNodeIcon = () => {
      if (node.nodeType === 'root') {
        if (node.id === 'demo-root-team') {
          return (
            <Users
              className="h-4 w-4 shrink-0"
              style={accentIconStyle}
              aria-hidden="true"
            />
          );
        }
        if (node.id === 'demo-root-service-audit') {
          return (
            <ShieldCheck
              className="h-4 w-4 shrink-0"
              style={accentIconStyle}
              aria-hidden="true"
            />
          );
        }
        return (
          <FolderOpen
            className="h-4 w-4 shrink-0"
            style={accentIconStyle}
            aria-hidden="true"
          />
        );
      }
      if (node.nodeType === 'signature') {
        return null;
      }
      if (node.nodeType === 'collection') {
        return (
          <Layers
            className="h-4 w-4 shrink-0"
            style={accentIconStyle}
            aria-hidden="true"
          />
        );
      }
      if (node.nodeType === 'document') {
        return (
          <FileText
            className="h-4 w-4 shrink-0"
            style={mutedIconStyle}
            aria-hidden="true"
          />
        );
      }
      return isExpanded ? (
        <FolderOpen
          className="h-4 w-4 shrink-0"
          style={accentIconStyle}
          aria-hidden="true"
        />
      ) : (
        <Folder
          className="h-4 w-4 shrink-0"
          style={mutedIconStyle}
          aria-hidden="true"
        />
      );
    };

    return (
      <div key={node.id} className="select-none">
        <div
          role="treeitem"
          aria-expanded={hasChildren ? isExpanded : undefined}
          aria-selected={checkState === 'checked'}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setHighlightedNodeId(node.id);
            openContextMenuAt(e.clientX, e.clientY, node);
          }}
          style={{
            paddingLeft: `${level * 14 + 6}px`,
            ...(isContextTarget || isHighlighted
              ? {
                  backgroundColor: 'var(--wfd-tree-active)',
                  boxShadow: 'inset 0 0 0 1px var(--wfd-primary-border)',
                }
              : undefined),
          }}
          className="group flex w-full items-center gap-1.5 rounded-md py-1 pr-1.5 text-[12.5px] transition-colors hover:bg-[var(--wfd-tree-hover)]"
        >
          {/* Chevron Déplier / Replier */}
          <button
            type="button"
            disabled={!hasChildren}
            onClick={(e) => {
              e.stopPropagation();
              if (hasChildren) handleToggleExpand(node.id);
            }}
            aria-label={
              hasChildren
                ? `${isExpanded ? 'Replier' : 'Déplier'} ${node.label}`
                : undefined
            }
            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded ${
              hasChildren
                ? 'cursor-pointer hover:bg-[var(--wfd-tree-active)]'
                : 'cursor-default'
            }`}
            style={{ color: 'var(--wfd-panel-muted)' }}
          >
            {hasChildren ? (
              isExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              )
            ) : (
              <span
                className="h-1 w-1 rounded-full"
                style={{ backgroundColor: 'var(--wfd-panel-border)' }}
                aria-hidden="true"
              />
            )}
          </button>

          {/* Case à cocher */}
          <DemoTriCheckbox
            state={checkState}
            onChange={() => handleToggleCheck(node)}
            ariaLabel={`Sélectionner ${node.label}`}
          />

          {/* Libellé cliquable pour naviguer */}
          <button
            type="button"
            onClick={() => {
              setHighlightedNodeId(node.id);
              onSelectNode?.(node);
              if (hasChildren) {
                handleToggleExpand(node.id);
              }
            }}
            className="flex min-w-0 flex-1 items-center gap-1.5 rounded text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--wfd-primary-border)]"
          >
            {renderNodeIcon()}
            <span
              className={`min-w-0 flex-1 truncate ${
                node.nodeType === 'root' || node.nodeType === 'exercice'
                  ? 'font-semibold'
                  : node.nodeType === 'collection' || node.nodeType === 'nature'
                  ? 'font-medium'
                  : node.nodeType === 'signature'
                  ? 'font-mono text-[11px] font-semibold'
                  : ''
              }`}
              style={
                node.nodeType === 'signature'
                  ? { color: 'var(--wfd-panel-muted)' }
                  : undefined
              }
              title={
                node.nodeType === 'signature' ? `[${node.label}]` : node.label
              }
            >
              {node.nodeType === 'signature' ? `[${node.label}]` : node.label}
            </span>

            {node.nodeType === 'collection' && (
              <span
                title={`${collectionDocCount} document(s)`}
                className="shrink-0 rounded border border-violet-500/40 bg-violet-950/70 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-violet-200 tabular-nums"
              >
                {collectionDocCount} doc
              </span>
            )}

            {node.status && (
              <span
                title={`Statut : ${WORKFLOW_DEMO_STATUS_LABELS[node.status]}`}
                className={`h-2 w-2 shrink-0 rounded-full ${
                  node.status === 'validated'
                    ? 'bg-emerald-400'
                    : node.status === 'in-review'
                    ? 'bg-amber-400'
                    : node.status === 'in-progress'
                    ? 'bg-sky-400'
                    : 'bg-slate-500'
                }`}
              />
            )}

            {(node.roleTag || node.dueDate) && (
              <span
                className="hidden shrink-0 font-mono text-[10px] sm:inline"
                style={{ color: 'var(--wfd-panel-muted)' }}
              >
                {node.roleTag ? `@${node.roleTag}` : ''}
                {node.roleTag && node.dueDate ? ' · ' : ''}
                {node.dueDate ? node.dueDate.slice(5) : ''}
              </span>
            )}

            {Boolean(node.reviewNotesCount) && (
              <span
                title={`${node.reviewNotesCount} note(s) de revue`}
                className="inline-flex shrink-0 items-center gap-0.5 text-amber-400"
              >
                <MessageSquareWarning className="h-3 w-3" aria-hidden="true" />
                <span className="font-mono text-[10px] tabular-nums">
                  {node.reviewNotesCount}
                </span>
              </span>
            )}

            {Boolean(node.todoTotalCount) && (
              <span
                title={`To-do : ${node.todoDoneCount ?? 0}/${node.todoTotalCount}`}
                className="inline-flex shrink-0 items-center gap-0.5 rounded border border-teal-700/60 bg-teal-950/50 px-1 py-0.5 font-mono text-[10px] text-teal-300 tabular-nums"
              >
                <ListTodo className="h-2.5 w-2.5" aria-hidden="true" />
                <span>
                  {node.todoDoneCount ?? 0}/{node.todoTotalCount}
                </span>
              </span>
            )}

            {node.managerReviewed && (
              <span
                title="Revue manager effectuée"
                className="inline-flex shrink-0 items-center text-emerald-400"
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
              </span>
            )}

            {effectivelyLocked && (
              <span
                title="Verrouillé"
                className="inline-flex shrink-0 items-center text-amber-400"
              >
                <Lock className="h-3 w-3" />
              </span>
            )}
          </button>

          {/* Badges visuels rapides (non actifs en démo) */}
          {node.natureId === 'plan-audit' &&
            (node.nodeType === 'nature' || Boolean(node.isPlanMission)) && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  triggerDemoAction(
                    node.isPlanMission ? 'Gantt mission' : 'Plan annuel 2026',
                    node
                  );
                }}
                className="hidden shrink-0 items-center gap-1 rounded border border-teal-700/70 bg-teal-950/70 px-1.5 py-0.5 text-[10px] font-semibold text-teal-300 hover:bg-teal-900/70 sm:inline-flex cursor-pointer"
              >
                <CalendarRange className="h-2.5 w-2.5" aria-hidden="true" />
                <span>{node.isPlanMission ? 'Gantt' : 'Plan'}</span>
              </button>
            )}

          {Boolean(node.crossRefsCount) && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                triggerDemoAction('Cross-référence enfant', node);
              }}
              className="inline-flex shrink-0 items-center gap-0.5 rounded border border-indigo-700/60 bg-indigo-950/70 px-1 py-0.5 text-indigo-300 cursor-pointer"
            >
              <Link2 className="h-2.5 w-2.5" />
              <ArrowDownRight className="h-2.5 w-2.5" />
              <span className="font-mono text-[10px] tabular-nums">
                {node.crossRefsCount}
              </span>
            </button>
          )}

          {Boolean(node.parentCrossRefsCount) && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                triggerDemoAction('Parent référent', node);
              }}
              className="inline-flex shrink-0 items-center gap-0.5 rounded border border-cyan-700/60 bg-cyan-950/70 px-1 py-0.5 text-cyan-300 cursor-pointer"
            >
              <CornerLeftUp className="h-2.5 w-2.5" />
              <span className="font-mono text-[10px] tabular-nums">
                {node.parentCrossRefsCount}
              </span>
            </button>
          )}

          {/* Bouton ⋮ pour ouvrir le menu contextuel aussi au clic simple */}
          <button
            type="button"
            aria-label={`Menu contextuel pour ${node.label}`}
            onClick={(e) => {
              e.stopPropagation();
              const rect = e.currentTarget.getBoundingClientRect();
              setHighlightedNodeId(node.id);
              openContextMenuAt(rect.right - 260, rect.bottom + 4, node);
            }}
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100 hover:bg-[var(--wfd-tree-active)] cursor-pointer"
            style={{ color: 'var(--wfd-panel-muted)' }}
          >
            <MoreVertical className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {hasChildren && isExpanded && (
          <div role="group">
            {node.children!.map((child) =>
              renderNode(child, level + 1, effectivelyLocked)
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      style={themeVars}
      className={`wfd-root relative flex h-full w-full min-h-0 flex-col overflow-hidden rounded-lg border text-xs ${className}`}
    >
      {/* Barre supérieure compacte "Menu & Recherche" */}
      <div
        className="relative shrink-0 border-b px-3 py-2"
        style={{
          borderColor: 'var(--wfd-panel-border)',
          backgroundColor: 'var(--wfd-panel-elevated)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div ref={headerMenuRef} className="relative flex items-center gap-2">
            <button
              type="button"
              aria-expanded={showHeaderDropdown}
              onClick={() => setShowHeaderDropdown((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors hover:bg-[var(--wfd-tree-active)] cursor-pointer"
              style={{
                borderColor:
                  showHeaderDropdown || isSearching
                    ? 'var(--wfd-primary-border)'
                    : 'var(--wfd-panel-border)',
                backgroundColor:
                  showHeaderDropdown || isSearching
                    ? 'var(--wfd-tree-active)'
                    : 'var(--wfd-tree-hover)',
                color: 'var(--wfd-panel-text)',
              }}
            >
              <Menu
                className="h-3.5 w-3.5"
                style={{ color: 'var(--wfd-primary-border)' }}
                aria-hidden="true"
              />
              <span>Menu &amp; Recherche</span>
              {isSearching && (
                <span
                  className="rounded px-1 font-mono text-[10px]"
                  style={{
                    backgroundColor: 'var(--wfd-badge-bg)',
                    color: 'var(--wfd-badge-text)',
                  }}
                >
                  filtre
                </span>
              )}
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${
                  showHeaderDropdown ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {showHeaderDropdown && (
              <div
                role="menu"
                aria-label="Menu et recherche Workflow Documentaire"
                className="absolute left-0 top-full z-50 mt-1.5 w-[min(295px,calc(100vw-2rem))] overflow-hidden rounded-xl border shadow-2xl"
                style={{
                  borderColor: 'var(--wfd-panel-border)',
                  backgroundColor: 'var(--wfd-panel-bg)',
                  color: 'var(--wfd-panel-text)',
                }}
              >
                {/* Recherche */}
                <div
                  className="space-y-2 border-b p-2.5"
                  style={{
                    borderColor: 'var(--wfd-panel-border)',
                    backgroundColor: 'var(--wfd-panel-elevated)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-medium">Workflows documentaires</span>
                    <span
                      className="rounded px-1.5 py-0.5 font-mono text-[9.5px]"
                      style={{
                        backgroundColor: 'var(--wfd-badge-bg)',
                        color: 'var(--wfd-badge-text)',
                      }}
                    >
                      Version Démo
                    </span>
                  </div>

                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2"
                      style={{ color: 'var(--wfd-panel-muted)' }}
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      autoFocus
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Rechercher un dossier, étape, doc..."
                      className="w-full rounded-md border py-1.5 pr-7 pl-8 text-xs focus:outline-2 focus:outline-[var(--wfd-primary-border)]"
                      style={{
                        borderColor: 'var(--wfd-panel-border)',
                        backgroundColor: 'var(--wfd-panel-bg)',
                        color: 'var(--wfd-panel-text)',
                      }}
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Effacer la recherche"
                        className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer"
                        style={{ color: 'var(--wfd-panel-muted)' }}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Contrôles de navigation + actions inactives */}
                <div
                  className="wfd-scroll max-h-[380px] divide-y overflow-y-auto"
                  style={{ borderColor: 'var(--wfd-panel-border)' }}
                >
                  <div className="py-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        handleExpandAll();
                        setShowHeaderDropdown(false);
                      }}
                      className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left hover:bg-[var(--wfd-tree-hover)] cursor-pointer"
                    >
                      <ChevronsUpDown
                        className="h-3.5 w-3.5 shrink-0"
                        style={{ color: 'var(--wfd-primary-border)' }}
                      />
                      <span>Tout déplier</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        handleCollapseAll();
                        setShowHeaderDropdown(false);
                      }}
                      className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left hover:bg-[var(--wfd-tree-hover)] cursor-pointer"
                    >
                      <ChevronsDownUp
                        className="h-3.5 w-3.5 shrink-0"
                        style={{ color: 'var(--wfd-primary-border)' }}
                      />
                      <span>Tout replier</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        if (checkedIds.size > 0) handleClearChecked();
                        else handleSelectAll();
                        setShowHeaderDropdown(false);
                      }}
                      className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left hover:bg-[var(--wfd-tree-hover)] cursor-pointer"
                    >
                      <Check
                        className="h-3.5 w-3.5 shrink-0"
                        style={{ color: 'var(--wfd-primary-border)' }}
                      />
                      <span>
                        {checkedIds.size > 0 ? 'Tout décocher' : 'Tout cocher'}
                      </span>
                    </button>
                  </div>

                  {/* Raccourcis métier (non actifs en mode démo) */}
                  <div className="py-1">
                    {[
                      { label: 'Partager', Icon: Share2 },
                      { label: 'Analytics Recos', Icon: BarChart3 },
                      { label: "Plan d'audit (8h/j)", Icon: ListTodo },
                      { label: 'Stats & Gantt', Icon: BarChart3 },
                      { label: 'Tableau Recos', Icon: Table2 },
                    ].map(({ label, Icon }) => (
                      <button
                        key={label}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setShowHeaderDropdown(false);
                          triggerDemoAction(label, null);
                        }}
                        className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left hover:bg-[var(--wfd-tree-hover)] cursor-pointer"
                      >
                        <Icon
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: 'var(--wfd-primary-border)' }}
                        />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>

                  {/* Section Thèmes */}
                  <div className="py-1">
                    <button
                      type="button"
                      aria-expanded={showDropdownThemes}
                      onClick={() => setShowDropdownThemes((v) => !v)}
                      className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-[var(--wfd-tree-hover)] cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <Palette
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: 'var(--wfd-primary-border)' }}
                        />
                        <span>Thèmes</span>
                      </span>
                      <span
                        className="inline-flex items-center gap-1.5 text-[11px]"
                        style={{ color: 'var(--wfd-panel-muted)' }}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full border"
                          style={{
                            backgroundColor: activeTheme.swatchHex,
                            borderColor: activeTheme.swatchBorderHex,
                          }}
                        />
                        <span className="max-w-[100px] truncate">
                          {activeTheme.label}
                        </span>
                        <ChevronDown
                          className={`h-3 w-3 transition-transform ${
                            showDropdownThemes ? 'rotate-180' : ''
                          }`}
                        />
                      </span>
                    </button>

                    {showDropdownThemes && (
                      <div
                        className="border-t py-1"
                        style={{
                          borderColor: 'var(--wfd-panel-border)',
                          backgroundColor: 'var(--wfd-panel-elevated)',
                        }}
                      >
                        {WORKFLOW_DEMO_THEMES.map((theme) => {
                          const selected = theme.id === activeTheme.id;
                          return (
                            <button
                              key={theme.id}
                              type="button"
                              role="menuitemradio"
                              aria-checked={selected}
                              onClick={() => setThemeId(theme.id)}
                              className="flex w-full items-center justify-between gap-2 px-4 py-1 text-left text-[11px] hover:bg-[var(--wfd-tree-hover)] cursor-pointer"
                              style={
                                selected
                                  ? {
                                      backgroundColor: 'var(--wfd-tree-active)',
                                      fontWeight: 600,
                                    }
                                  : { color: 'var(--wfd-panel-muted)' }
                              }
                            >
                              <span className="flex items-center gap-2">
                                <span
                                  className="h-2.5 w-2.5 rounded-full border"
                                  style={{
                                    backgroundColor: theme.swatchHex,
                                    borderColor: theme.swatchBorderHex,
                                  }}
                                />
                                <span>{theme.label}</span>
                              </span>
                              {selected && (
                                <Check
                                  className="h-3 w-3"
                                  style={{ color: 'var(--wfd-primary-border)' }}
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Section Mode view */}
                  <div className="py-1">
                    <button
                      type="button"
                      aria-expanded={showDropdownViewMode}
                      onClick={() => setShowDropdownViewMode((v) => !v)}
                      className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-[var(--wfd-tree-hover)] cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <Monitor
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: 'var(--wfd-primary-border)' }}
                        />
                        <span>Mode view</span>
                      </span>
                      <ChevronDown
                        className={`h-3 w-3 transition-transform ${
                          showDropdownViewMode ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {showDropdownViewMode && (
                      <div
                        className="border-t py-1"
                        style={{
                          borderColor: 'var(--wfd-panel-border)',
                          backgroundColor: 'var(--wfd-panel-elevated)',
                        }}
                      >
                        {(
                          [
                            { id: 'standard', label: 'View standard', Icon: PanelRight },
                            { id: 'fullscreen', label: 'View full screen', Icon: Maximize2 },
                            { id: 'transposable', label: 'View transposable', Icon: Move },
                          ] as const
                        ).map(({ id, label, Icon }) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => {
                              setShowHeaderDropdown(false);
                              triggerDemoAction(`Mode view · ${label}`, null);
                            }}
                            className="flex w-full items-center justify-between gap-2 px-4 py-1 text-left text-[11px] hover:bg-[var(--wfd-tree-hover)] cursor-pointer"
                          >
                            <span className="flex items-center gap-2">
                              <Icon
                                className="h-3 w-3"
                                style={{ color: 'var(--wfd-primary-border)' }}
                              />
                              <span>{label}</span>
                            </span>
                            {viewMode === id && (
                              <Check
                                className="h-3 w-3"
                                style={{ color: 'var(--wfd-primary-border)' }}
                              />
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span
              className="hidden text-[10.5px] sm:inline"
              style={{ color: 'var(--wfd-panel-muted)' }}
            >
              Clic droit
            </span>
            <span
              className="font-mono text-[11px] tabular-nums"
              style={{ color: 'var(--wfd-panel-muted)' }}
            >
              {checkedIds.size} coché{checkedIds.size > 1 ? 's' : ''}
            </span>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer le panneau Workflow"
                className="inline-flex h-6 w-6 items-center justify-center rounded border hover:bg-[var(--wfd-tree-active)] cursor-pointer"
                style={{
                  borderColor: 'var(--wfd-panel-border)',
                  backgroundColor: 'var(--wfd-tree-hover)',
                  color: 'var(--wfd-panel-text)',
                }}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Barre de recherche rapide inline si un filtre est saisi */}
        {isSearching && (
          <div className="mt-2 flex items-center gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-3 w-3 -translate-y-1/2"
                style={{ color: 'var(--wfd-panel-muted)' }}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrer l'arborescence..."
                className="w-full rounded border py-1 pr-6 pl-7 text-[11px] focus:outline-none"
                style={{
                  borderColor: 'var(--wfd-primary-border)',
                  backgroundColor: 'var(--wfd-panel-bg)',
                  color: 'var(--wfd-panel-text)',
                }}
              />
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute top-1/2 right-1.5 -translate-y-1/2 cursor-pointer"
                style={{ color: 'var(--wfd-panel-muted)' }}
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Arborescence TreeView */}
      <div
        role="tree"
        aria-label="Arborescence Workflow Documentaire Démo"
        onScroll={() => contextMenu && setContextMenu(null)}
        onContextMenu={(e) => {
          e.preventDefault();
          openContextMenuAt(e.clientX, e.clientY, null);
        }}
        className="wfd-scroll min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2.5 py-2.5"
      >
        {visibleRoots.length === 0 ? (
          <div
            className="rounded-lg border border-dashed p-5 text-center text-xs"
            style={{
              borderColor: 'var(--wfd-panel-border)',
              color: 'var(--wfd-panel-muted)',
            }}
          >
            Aucun élément ne correspond à « {searchQuery} ».
          </div>
        ) : (
          visibleRoots.map((root) => renderNode(root, 0))
        )}
      </div>

      {/* Info discrète lorsqu'un bouton d'action démo est cliqué */}
      {demoNotice && (
        <div
          role="status"
          aria-live="polite"
          className="mx-2.5 mb-2.5 flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-[11px]"
          style={{
            borderColor: 'var(--wfd-primary-border)',
            backgroundColor: 'var(--wfd-tree-active)',
            color: 'var(--wfd-panel-text)',
          }}
        >
          <span className="truncate">{demoNotice}</span>
          <button
            type="button"
            onClick={() => setDemoNotice(null)}
            aria-label="Fermer la notification démo"
            className="shrink-0 cursor-pointer opacity-75 hover:opacity-100"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Menu contextuel droit */}
      {contextMenu && (
        <WorkflowDemoContextMenu
          contextMenu={contextMenu}
          trees={trees}
          checkedCount={checkedIds.size}
          activeThemeId={themeId}
          activeViewMode={viewMode}
          onClose={() => setContextMenu(null)}
          onExpandBranch={handleExpandBranch}
          onCollapseBranch={handleCollapseBranch}
          onExpandAll={handleExpandAll}
          onCollapseAll={handleCollapseAll}
          onSelectAll={handleSelectAll}
          onClearChecked={handleClearChecked}
          onSelectTheme={setThemeId}
          onDemoAction={triggerDemoAction}
        />
      )}
    </div>
  );
};
