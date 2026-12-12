import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DragEvent } from 'react';
import {
  Braces,
  Check,
  Copy,
  Download,
  Eye,
  FileText,
  FolderTree,
  LayoutGrid,
  ListTree,
  Maximize2,
  Minimize2,
  PanelTopOpen,
  Plus,
  Quote,
  RotateCcw,
  Trash2,
  Undo2,
} from 'lucide-react';
import CollapsibleReportPanel from './components/CollapsibleReportPanel';
import ManualPipelineAccordionTree from './components/ManualPipelineAccordionTree';
import ReportCoverEditor from './components/ReportCoverEditor';
import ReportLivePreview from './components/ReportLivePreview';
import ReportTreeRow, { type DropPos } from './components/ReportTreeRow';
import {
  accepts,
  allNodes,
  computeNumbering,
  computeReportSummary,
  countReportStats,
  createFromLibrary,
  findNode,
  indent,
  insertAt,
  isDescendant,
  makeReportNode,
  moveDown,
  moveNode,
  moveUp,
  outdent,
  removeNode,
  resolveContextualTargetId,
  setAllOpen,
  toExportJson,
  toWordHtmlDocument,
  updateNode,
} from './treeOps';
import type {
  CoverConfig,
  LibraryItem,
  ManualPipelineTreeItem,
  NodeType,
  ReportModelerPreset,
  ReportNode,
  ReportPanelKey,
  ReportTree,
} from './types';

export interface ReportChapterNavItem {
  id: string;
  numero: string;
  title: string;
  depth: number;
}

export interface ReportTreeBuilderProps {
  preset: ReportModelerPreset;
  userId?: string;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void | Promise<void>;
  showManualPipeline?: boolean;
  externalAppendPayload?: {
    nonce: number;
    chapterTitle?: string;
    nodes: Array<{ title: string; text: string; ref?: string }>;
  } | null;
  requestedAction?: {
    nonce: number;
    type: 'focus_node' | 'toggle_panel' | 'open_panel';
    nodeId?: string;
    panelId?: ReportPanelKey;
  } | null;
  onChaptersChange?: (chapters: ReportChapterNavItem[], panelStates: Record<ReportPanelKey, boolean>) => void;
}

const DEFAULT_PANELS: Record<ReportPanelKey, boolean> = {
  A: false,
  B: true,
  P: false,
  C: true,
  S: true,
  E: true,
};

export const ReportTreeBuilder: React.FC<ReportTreeBuilderProps> = ({
  preset,
  userId,
  isFullscreen,
  onToggleFullscreen,
  showManualPipeline = false,
  externalAppendPayload,
  requestedAction,
  onChaptersChange,
}) => {
  const treeStorageKey = `${preset.storageKeyPrefix}:${userId || 'default'}`;
  const coverStorageKey = `${preset.storageKeyPrefix}:cover:${userId || 'default'}`;
  const panelsStorageKey = `${preset.storageKeyPrefix}:panels:${userId || 'default'}`;

  const [tree, setTree] = useState<ReportTree>(() => {
    try {
      const raw = localStorage.getItem(treeStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) return parsed as ReportTree;
      }
    } catch {
      // ignore storage errors
    }
    return preset.createDefaultTree();
  });

  const [cover, setCover] = useState<CoverConfig>(() => {
    try {
      const raw = localStorage.getItem(coverStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as CoverConfig;
        if (parsed && Array.isArray(parsed.blocks) && Array.isArray(parsed.rows)) {
          return parsed;
        }
      }
    } catch {
      // ignore storage errors
    }
    return preset.createDefaultCover();
  });

  const [panelsCollapsed, setPanelsCollapsed] = useState<Record<ReportPanelKey, boolean>>(() => {
    try {
      const raw = localStorage.getItem(panelsStorageKey);
      if (raw) {
        return { ...DEFAULT_PANELS, ...(JSON.parse(raw) as Partial<Record<ReportPanelKey, boolean>>) };
      }
    } catch {
      // ignore
    }
    return { ...DEFAULT_PANELS };
  });

  const [savedFocusPanels, setSavedFocusPanels] = useState<Record<ReportPanelKey, boolean> | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [history, setHistory] = useState<ReportTree[]>([]);
  const [copiedJson, setCopiedJson] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [manualPipelineDrawerOpen, setManualPipelineDrawerOpen] = useState(false);
  const [dropIndicator, setDropIndicator] = useState<{ id: string | null; pos: DropPos } | null>(null);

  const dragPayloadRef = useRef<{ kind: 'node'; id: string } | { kind: 'lib'; ref: string } | null>(null);
  const treeContainerRef = useRef<HTMLDivElement | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const lastExternalNonceRef = useRef<number>(0);
  const lastActionNonceRef = useRef<number>(0);

  // Persist tree, cover, and panel collapsed states
  useEffect(() => {
    try {
      localStorage.setItem(treeStorageKey, JSON.stringify(tree));
    } catch {
      // ignore
    }
  }, [tree, treeStorageKey]);

  useEffect(() => {
    try {
      localStorage.setItem(coverStorageKey, JSON.stringify(cover));
    } catch {
      // ignore
    }
  }, [cover, coverStorageKey]);

  useEffect(() => {
    try {
      localStorage.setItem(panelsStorageKey, JSON.stringify(panelsCollapsed));
    } catch {
      // ignore
    }
  }, [panelsCollapsed, panelsStorageKey]);

  // Close export popover on outside click
  useEffect(() => {
    if (!exportMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [exportMenuOpen]);

  // Derived data (never stored in state)
  const numbering = useMemo(() => computeNumbering(tree), [tree]);
  const summary = useMemo(() => computeReportSummary(tree, numbering), [tree, numbering]);
  const stats = useMemo(() => countReportStats(tree), [tree]);
  const exportJsonObj = useMemo(() => toExportJson(tree, cover), [tree, cover]);
  const exportJsonText = useMemo(() => JSON.stringify(exportJsonObj, null, 2), [exportJsonObj]);

  const flatNodes = useMemo(() => allNodes(tree), [tree]);
  const usedRefs = useMemo(() => new Set(flatNodes.map((n) => n.ref).filter(Boolean) as string[]), [flatNodes]);

  const componentItems = useMemo(() => preset.library.filter((i) => i.kind === 'component'), [preset.library]);
  const commentItems = useMemo(() => preset.library.filter((i) => i.kind === 'comment'), [preset.library]);

  const unusedComponentsCount = useMemo(
    () => componentItems.filter((i) => !usedRefs.has(i.ref)).length,
    [componentItems, usedRefs]
  );
  const unusedCommentsCount = useMemo(
    () => commentItems.filter((i) => !usedRefs.has(i.ref)).length,
    [commentItems, usedRefs]
  );

  const pageCount = useMemo(() => {
    let count = 1; // Cover
    if (cover.opts.fiche) count += 1;
    if (cover.opts.sommaire) count += 1;
    let hasLoose = false;
    for (const node of tree) {
      if (node.type === 'chapter') {
        if (hasLoose) {
          count += 1;
          hasLoose = false;
        }
        count += 1;
      } else {
        hasLoose = true;
      }
    }
    if (hasLoose) count += 1;
    return count;
  }, [cover.opts.fiche, cover.opts.sommaire, tree]);

  const activeCoverBlockCount = useMemo(() => cover.blocks.filter((b) => b.on).length, [cover.blocks]);

  // Inform workspace navigation bar about current chapters & panel state
  useEffect(() => {
    if (!onChaptersChange) return;
    onChaptersChange(
      summary.map((s) => ({ id: s.id, numero: s.numero, title: s.title, depth: s.depth })),
      panelsCollapsed
    );
  }, [onChaptersChange, panelsCollapsed, summary]);

  const commitStructural = useCallback(
    (updater: (prev: ReportTree) => ReportTree) => {
      setTree((prev) => {
        const next = updater(prev);
        if (next === prev) return prev;
        setHistory((h) => [...h.slice(-39), prev]);
        return next;
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const previous = h[h.length - 1];
      setTree(previous);
      return h.slice(0, -1);
    });
  }, []);

  const handleTogglePanel = useCallback((id: ReportPanelKey) => {
    setSavedFocusPanels(null);
    setPanelsCollapsed((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const handleToggleFocusMode = useCallback(() => {
    if (!savedFocusPanels) {
      setSavedFocusPanels({ ...panelsCollapsed });
      setPanelsCollapsed({ A: true, B: true, P: true, C: true, S: true, E: true });
    } else {
      setPanelsCollapsed(savedFocusPanels);
      setSavedFocusPanels(null);
    }
  }, [panelsCollapsed, savedFocusPanels]);

  // Keyboard shortcuts (Undo Ctrl/Cmd+Z and A/B/P/C/S/E panels when not typing)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName || '';
      const isEditing = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !isEditing) {
        e.preventDefault();
        handleUndo();
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey || isEditing) return;
      const upper = e.key.toUpperCase() as ReportPanelKey;
      if (upper === 'A' || upper === 'B' || upper === 'P' || upper === 'C' || upper === 'S' || upper === 'E') {
        e.preventDefault();
        handleTogglePanel(upper);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTogglePanel, handleUndo]);

  const scrollToRow = useCallback((id: string) => {
    setSelectedId(id);
    window.requestAnimationFrame(() => {
      const el = treeContainerRef.current?.querySelector(`[data-report-row-id="${id}"]`);
      if (el) {
        el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    });
  }, []);

  // External action from parent Navigation component
  useEffect(() => {
    if (!requestedAction || requestedAction.nonce === lastActionNonceRef.current) return;
    lastActionNonceRef.current = requestedAction.nonce;

    if (requestedAction.type === 'focus_node' && requestedAction.nodeId) {
      scrollToRow(requestedAction.nodeId);
    } else if (requestedAction.type === 'toggle_panel' && requestedAction.panelId) {
      handleTogglePanel(requestedAction.panelId);
    } else if (requestedAction.type === 'open_panel' && requestedAction.panelId) {
      setSavedFocusPanels(null);
      setPanelsCollapsed((prev) => ({ ...prev, [requestedAction.panelId!]: false }));
    }
  }, [handleTogglePanel, requestedAction, scrollToRow]);

  // External append from FRAP Sequential Execution Slides -> Version Doc des FRAP
  useEffect(() => {
    if (!externalAppendPayload || externalAppendPayload.nonce === lastExternalNonceRef.current) return;
    lastExternalNonceRef.current = externalAppendPayload.nonce;
    if (!externalAppendPayload.nodes || externalAppendPayload.nodes.length === 0) return;

    const newChapter = makeReportNode(
      'chapter',
      externalAppendPayload.chapterTitle || 'FRAP exécutées depuis le pipeline séquentiel',
      {
        children: externalAppendPayload.nodes.map((n) =>
          makeReportNode('comment', n.title, {
            ref: n.ref,
            text: n.text,
          })
        ),
      }
    );

    commitStructural((prev) => [...prev, newChapter]);
    setSelectedId(newChapter.id);
  }, [commitStructural, externalAppendPayload]);

  const addContextualNode = useCallback(
    (node: ReportNode) => {
      commitStructural((prev) => {
        const targetId = resolveContextualTargetId(prev, selectedId, node.type);
        return insertAt(prev, node, targetId, 'inside');
      });
      setSelectedId(node.id);
    },
    [commitStructural, selectedId]
  );

  const handleAddEmptyNode = useCallback(
    (type: Exclude<NodeType, 'component'>) => {
      const defaultTitle =
        type === 'chapter' ? 'Nouveau chapitre' : type === 'group' ? 'Nouveau groupe' : 'Commentaire';
      addContextualNode(makeReportNode(type, defaultTitle, type === 'comment' ? { text: '' } : {}));
    },
    [addContextualNode]
  );

  const handleAddFromLibrary = useCallback(
    (item: LibraryItem) => {
      addContextualNode(createFromLibrary(item));
    },
    [addContextualNode]
  );

  const buildNodeFromManualPipelineItem = useCallback(
    (item: ManualPipelineTreeItem): ReportNode => {
      if (item.kind === 'report_chapter') {
        return makeReportNode('chapter', item.label);
      }
      if (item.kind === 'report_component') {
        const libMatch = preset.library.find((l) => l.ref === item.ref);
        if (libMatch) return createFromLibrary(libMatch);
        return makeReportNode('component', item.label, { ref: item.ref || 'COMP' });
      }
      if (item.kind === 'report_comment') {
        const libMatch = preset.library.find((l) => l.ref === item.ref);
        if (libMatch) return createFromLibrary(libMatch);
        return makeReportNode('comment', item.label, {
          ref: item.ref,
          text: item.defaultText || item.description,
        });
      }
      // frap_command -> inserted as structured FRAP comment block
      return makeReportNode('comment', item.label, {
        ref: item.ref || 'FRAP',
        text: `${item.description}${item.norme ? ` · Norme ${item.norme}` : ''}`,
      });
    },
    [preset.library]
  );

  const handleAddSingleManualItem = useCallback(
    (item: ManualPipelineTreeItem) => {
      addContextualNode(buildNodeFromManualPipelineItem(item));
    },
    [addContextualNode, buildNodeFromManualPipelineItem]
  );

  const handleAddSelectedManualItems = useCallback(
    (items: ManualPipelineTreeItem[]) => {
      if (items.length === 0) return;
      const newNodes = items.map(buildNodeFromManualPipelineItem);
      commitStructural((prev) => {
        let next = prev;
        let currentTarget = resolveContextualTargetId(prev, selectedId, newNodes[0].type);
        for (const node of newNodes) {
          if (node.type === 'chapter') {
            next = insertAt(next, node, null, 'inside');
            currentTarget = node.id;
          } else {
            const safeTarget = resolveContextualTargetId(next, currentTarget || selectedId, node.type);
            next = insertAt(next, node, safeTarget, 'inside');
          }
        }
        return next;
      });
      setSelectedId(newNodes[newNodes.length - 1].id);
    },
    [buildNodeFromManualPipelineItem, commitStructural, selectedId]
  );

  // Inline title / text updates do NOT create undo snapshots (focus stays intact)
  const handleUpdateTitle = useCallback((id: string, title: string) => {
    setTree((prev) => updateNode(prev, id, { title }));
  }, []);

  const handleUpdateText = useCallback((id: string, text: string) => {
    setTree((prev) => updateNode(prev, id, { text }));
  }, []);

  const handleToggleOpen = useCallback((id: string) => {
    setTree((prev) => {
      const f = findNode(prev, id);
      if (!f) return prev;
      return updateNode(prev, id, { open: !f.node.open });
    });
  }, []);

  const handleMoveUpNode = useCallback((id: string) => commitStructural((prev) => moveUp(prev, id)), [commitStructural]);
  const handleMoveDownNode = useCallback(
    (id: string) => commitStructural((prev) => moveDown(prev, id)),
    [commitStructural]
  );
  const handleIndentNode = useCallback((id: string) => commitStructural((prev) => indent(prev, id)), [commitStructural]);
  const handleOutdentNode = useCallback(
    (id: string) => commitStructural((prev) => outdent(prev, id)),
    [commitStructural]
  );
  const handleDeleteNode = useCallback(
    (id: string) => {
      commitStructural((prev) => removeNode(prev, id));
      setSelectedId((curr) => (curr === id ? null : curr));
    },
    [commitStructural]
  );

  // HTML5 Drag & Drop handlers (ref payload so dragover never triggers unnecessary re-renders)
  const handleDragStartNode = useCallback((e: DragEvent<HTMLDivElement>, id: string) => {
    e.stopPropagation();
    dragPayloadRef.current = { kind: 'node', id };
    e.dataTransfer.setData('text/plain', id);
    e.dataTransfer.effectAllowed = 'move';
  }, []);

  const handleDragStartLib = useCallback((e: DragEvent<HTMLDivElement>, ref: string) => {
    dragPayloadRef.current = { kind: 'lib', ref };
    e.dataTransfer.setData('text/plain', ref);
    e.dataTransfer.effectAllowed = 'copyMove';
  }, []);

  const handleDragEndAll = useCallback(() => {
    dragPayloadRef.current = null;
    setDropIndicator(null);
  }, []);

  const resolveDraggedType = useCallback(
    (payload: { kind: 'node'; id: string } | { kind: 'lib'; ref: string }): NodeType | null => {
      if (payload.kind === 'lib') {
        return preset.library.find((l) => l.ref === payload.ref)?.kind || null;
      }
      return findNode(tree, payload.id)?.node.type || null;
    },
    [preset.library, tree]
  );

  const handleDragOverRow = useCallback(
    (e: DragEvent<HTMLDivElement>, targetNode: ReportNode) => {
      e.stopPropagation();
      const payload = dragPayloadRef.current;
      if (!payload) return;

      const draggedType = resolveDraggedType(payload);
      if (!draggedType) return;

      if (payload.kind === 'node') {
        const src = findNode(tree, payload.id);
        if (!src || src.node.id === targetNode.id || isDescendant(src.node, targetNode.id)) {
          return;
        }
      }

      const rect = e.currentTarget.getBoundingClientRect();
      const yRatio = rect.height > 0 ? (e.clientY - rect.top) / rect.height : 0.5;
      const isContainer = targetNode.type === 'chapter' || targetNode.type === 'group';
      const pos: DropPos = isContainer && yRatio > 0.28 && yRatio < 0.72 ? 'inside' : yRatio < 0.5 ? 'before' : 'after';

      const targetInfo = findNode(tree, targetNode.id);
      const allowed =
        pos === 'inside'
          ? accepts(targetNode, draggedType)
          : accepts(targetInfo?.parent ?? null, draggedType);

      if (!allowed) return;

      e.preventDefault();
      setDropIndicator((curr) =>
        curr && curr.id === targetNode.id && curr.pos === pos ? curr : { id: targetNode.id, pos }
      );
    },
    [resolveDraggedType, tree]
  );

  const handleDragOverEmptyTree = useCallback((e: DragEvent<HTMLDivElement>) => {
    if (!dragPayloadRef.current) return;
    if ((e.target as HTMLElement).closest('[data-report-row-id]')) return;
    e.preventDefault();
    setDropIndicator((curr) => (curr && curr.id === null ? curr : { id: null, pos: 'inside' }));
  }, []);

  const handleDropAction = useCallback(
    (e: DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      const payload = dragPayloadRef.current;
      const indicator = dropIndicator;
      dragPayloadRef.current = null;
      setDropIndicator(null);
      if (!payload) return;

      const targetId = indicator ? indicator.id : null;
      const pos = indicator ? indicator.pos : 'inside';

      if (payload.kind === 'lib') {
        const libItem = preset.library.find((l) => l.ref === payload.ref);
        if (!libItem) return;
        const created = createFromLibrary(libItem);
        commitStructural((prev) => insertAt(prev, created, targetId, pos));
        setSelectedId(created.id);
      } else {
        commitStructural((prev) => moveNode(prev, payload.id, targetId, pos));
        setSelectedId(payload.id);
      }
    },
    [commitStructural, dropIndicator, preset.library]
  );

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(exportJsonText);
      setCopiedJson(true);
      window.setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([exportJsonText], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${preset.id}_rapport_structure.json`;
    a.click();
    URL.revokeObjectURL(url);
    setExportMenuOpen(false);
  };

  const handleDownloadWord = () => {
    const html = toWordHtmlDocument(tree, cover, preset.footerLabel);
    const blob = new Blob([html], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${preset.id}_rapport_genere.doc`;
    a.click();
    URL.revokeObjectURL(url);
    setExportMenuOpen(false);
  };

  return (
    <div className='flex-1 flex flex-col min-h-0 overflow-hidden bg-[var(--cp-canvas-bg)]'>
      {/* Modeler Header Bar (matches rapp_0a995de1.png) */}
      <div className='shrink-0 px-4 py-2 border-b border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-wrap items-center justify-between gap-2'>
        <div className='min-w-0'>
          <div className='text-[15px] font-bold text-[var(--cp-text-primary)] leading-tight truncate'>
            {preset.headerTitle}
          </div>
          <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>{preset.headerSubtitle}</div>
        </div>

        <div className='flex flex-wrap items-center gap-1.5 shrink-0'>
          {onToggleFullscreen && (
            <button
              type='button'
              onClick={() => void onToggleFullscreen()}
              className='inline-flex items-center gap-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:border-[var(--cp-accent-bg)] px-2.5 py-1 text-xs font-medium text-[var(--cp-text-primary)] cursor-pointer whitespace-nowrap'
            >
              {isFullscreen ? <Minimize2 className='w-3.5 h-3.5' /> : <Maximize2 className='w-3.5 h-3.5' />}
              <span>{isFullscreen ? 'Mode normal' : 'Plein écran'}</span>
            </button>
          )}

          <button
            type='button'
            onClick={handleToggleFocusMode}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer whitespace-nowrap ${
              savedFocusPanels
                ? 'border-[var(--cp-accent-bg)] bg-[var(--cp-accent-soft-bg)] text-[var(--cp-text-primary)]'
                : 'border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:border-[var(--cp-accent-bg)] text-[var(--cp-text-primary)]'
            }`}
          >
            <span>{savedFocusPanels ? 'Quitter le focus' : 'Mode focus'}</span>
          </button>

          <button
            type='button'
            disabled={history.length === 0}
            onClick={handleUndo}
            className='inline-flex items-center gap-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:border-[var(--cp-accent-bg)] disabled:opacity-40 px-2.5 py-1 text-xs font-medium text-[var(--cp-text-primary)] cursor-pointer disabled:cursor-not-allowed whitespace-nowrap'
          >
            <Undo2 className='w-3.5 h-3.5' />
            <span>Annuler</span>
          </button>

          <button
            type='button'
            onClick={() => {
              commitStructural(() => preset.createDefaultTree());
              setSelectedId(null);
            }}
            className='inline-flex items-center gap-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:border-[var(--cp-accent-bg)] px-2.5 py-1 text-xs font-medium text-[var(--cp-text-primary)] cursor-pointer whitespace-nowrap'
          >
            <RotateCcw className='w-3.5 h-3.5' />
            <span>Structure par défaut</span>
          </button>

          <button
            type='button'
            onClick={() => {
              commitStructural(() => []);
              setSelectedId(null);
            }}
            className='inline-flex items-center gap-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:border-red-500/60 px-2.5 py-1 text-xs font-medium text-[var(--cp-text-primary)] cursor-pointer whitespace-nowrap'
          >
            <Trash2 className='w-3.5 h-3.5' />
            <span>Tout vider</span>
          </button>

          <div ref={exportMenuRef} className='relative'>
            <button
              type='button'
              onClick={() => setExportMenuOpen((v) => !v)}
              className='inline-flex items-center gap-1.5 rounded-lg cp-accent-btn px-3 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap'
            >
              <Download className='w-3.5 h-3.5' />
              <span>Exporter</span>
            </button>

            {exportMenuOpen && (
              <div className='absolute right-0 top-full mt-1.5 w-52 rounded-2xl cp-popover py-1.5 z-50 shadow-xl'>
                <button
                  type='button'
                  onClick={handleDownloadJson}
                  className='w-full px-3.5 py-2 text-left text-xs flex items-center gap-2 hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-primary)] cursor-pointer'
                >
                  <Braces className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' />
                  <span>Télécharger JSON (.json)</span>
                </button>
                <button
                  type='button'
                  onClick={handleDownloadWord}
                  className='w-full px-3.5 py-2 text-left text-xs flex items-center gap-2 hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-primary)] cursor-pointer'
                >
                  <FileText className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' />
                  <span>Télécharger Word (.doc)</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Flex Row: [A] [B] [Structure du rapport] [P] [C] [S] [E] */}
      <div className='flex-1 flex min-h-0 overflow-x-auto overflow-y-hidden p-3 gap-2.5'>
        {/* Panel A : Composants */}
        <CollapsibleReportPanel
          id='A'
          side='left'
          title='Composants'
          icon={<LayoutGrid className='w-4 h-4' />}
          badge={unusedComponentsCount}
          collapsed={panelsCollapsed.A}
          onToggle={handleTogglePanel}
          expandedWidthClass='w-[275px]'
        >
          <div className='flex-1 overflow-y-auto p-2.5 space-y-1.5'>
            <p className='text-[11.5px] text-[var(--cp-text-muted)] px-1 pb-1 leading-snug'>
              Glissez un graphique dans la structure ou cliquez sur +. Grisé : déjà utilisé.
            </p>
            {componentItems.map((item) => {
              const used = usedRefs.has(item.ref);
              return (
                <div
                  key={item.ref}
                  draggable
                  onDragStart={(e) => handleDragStartLib(e, item.ref)}
                  onDragEnd={handleDragEndAll}
                  className={`flex items-start gap-2 px-2.5 py-2 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] cursor-grab transition-opacity ${
                    used ? 'opacity-55' : 'hover:border-[var(--cp-accent-bg)]'
                  }`}
                >
                  <div className='min-w-0 flex-1'>
                    <div className='text-[12.5px] font-semibold text-[var(--cp-text-primary)] leading-snug'>
                      {item.title}
                    </div>
                    <div className='text-[11px] text-[var(--cp-text-muted)] mt-0.5'>
                      {item.tag || item.ref}
                    </div>
                  </div>
                  <button
                    type='button'
                    onClick={() => handleAddFromLibrary(item)}
                    aria-label={`Ajouter ${item.title}`}
                    title='Ajouter au rapport'
                    className='w-6 h-6 rounded-md border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:border-[var(--cp-accent-bg)] hover:text-[var(--cp-accent-bg)] flex items-center justify-center shrink-0 cursor-pointer'
                  >
                    <Plus className='w-3.5 h-3.5' />
                  </button>
                </div>
              );
            })}
          </div>
        </CollapsibleReportPanel>

        {/* Panel B : Commentaires */}
        <CollapsibleReportPanel
          id='B'
          side='left'
          title='Commentaires'
          icon={<Quote className='w-4 h-4' />}
          badge={unusedCommentsCount}
          collapsed={panelsCollapsed.B}
          onToggle={handleTogglePanel}
          expandedWidthClass='w-[275px]'
        >
          <div className='flex-1 overflow-y-auto p-2.5 space-y-1.5'>
            <p className='text-[11.5px] text-[var(--cp-text-muted)] px-1 pb-1 leading-snug'>
              Commentaires prêts à l’emploi, modifiables après insertion.
            </p>
            {commentItems.map((item) => {
              const used = usedRefs.has(item.ref);
              return (
                <div
                  key={item.ref}
                  draggable
                  onDragStart={(e) => handleDragStartLib(e, item.ref)}
                  onDragEnd={handleDragEndAll}
                  className={`flex items-start gap-2 px-2.5 py-2 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] cursor-grab transition-opacity ${
                    used ? 'opacity-55' : 'hover:border-[var(--cp-accent-bg)]'
                  }`}
                >
                  <div className='min-w-0 flex-1'>
                    <div className='text-[12.5px] font-semibold text-[var(--cp-text-primary)] leading-snug'>
                      {item.title}
                    </div>
                    <div className='text-[11px] text-[var(--cp-text-muted)] mt-0.5 line-clamp-2'>
                      {item.text || item.tag}
                    </div>
                  </div>
                  <button
                    type='button'
                    onClick={() => handleAddFromLibrary(item)}
                    aria-label={`Ajouter ${item.title}`}
                    title='Ajouter au rapport'
                    className='w-6 h-6 rounded-md border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:border-[var(--cp-accent-bg)] hover:text-[var(--cp-accent-bg)] flex items-center justify-center shrink-0 cursor-pointer'
                  >
                    <Plus className='w-3.5 h-3.5' />
                  </button>
                </div>
              );
            })}
          </div>
        </CollapsibleReportPanel>

        {/* Central Zone : Structure du rapport */}
        <section className='flex-1 min-w-[340px] rounded-[18px] border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col min-h-0 overflow-hidden'>
          <div className='shrink-0 px-3.5 py-2.5 border-b border-[var(--cp-border-subtle)] flex items-center justify-between gap-2'>
            <h2 className='text-[13.5px] font-semibold text-[var(--cp-text-primary)] truncate'>
              Structure du rapport
            </h2>

            {showManualPipeline && preset.manualPipelineGroups && (
              <button
                type='button'
                onClick={() => setManualPipelineDrawerOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                  manualPipelineDrawerOpen
                    ? 'cp-accent-btn border-transparent'
                    : 'border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:border-[var(--cp-accent-bg)] text-[var(--cp-text-primary)]'
                }`}
              >
                <FolderTree className='w-3.5 h-3.5' />
                <span>Pipeline manuel (TreeView FRAP)</span>
              </button>
            )}
          </div>

          <div className='shrink-0 px-2.5 py-2 border-b border-[var(--cp-border-subtle)] flex flex-wrap items-center gap-1.5'>
            <button
              type='button'
              onClick={() => handleAddEmptyNode('chapter')}
              className='inline-flex items-center gap-1 rounded-lg cp-accent-btn px-2.5 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap'
            >
              + Chapitre
            </button>
            <button
              type='button'
              onClick={() => handleAddEmptyNode('group')}
              className='inline-flex items-center gap-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:border-[var(--cp-accent-bg)] px-2.5 py-1 text-xs font-medium text-[var(--cp-text-primary)] cursor-pointer whitespace-nowrap'
            >
              + Groupe de composants
            </button>
            <button
              type='button'
              onClick={() => handleAddEmptyNode('comment')}
              className='inline-flex items-center gap-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:border-[var(--cp-accent-bg)] px-2.5 py-1 text-xs font-medium text-[var(--cp-text-primary)] cursor-pointer whitespace-nowrap'
            >
              + Commentaire libre
            </button>
            <button
              type='button'
              onClick={() => setTree((prev) => setAllOpen(prev, true))}
              className='rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:border-[var(--cp-accent-bg)] px-2.5 py-1 text-xs font-medium text-[var(--cp-text-secondary)] cursor-pointer whitespace-nowrap'
            >
              Tout déplier
            </button>
            <button
              type='button'
              onClick={() => setTree((prev) => setAllOpen(prev, false))}
              className='rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:border-[var(--cp-accent-bg)] px-2.5 py-1 text-xs font-medium text-[var(--cp-text-secondary)] cursor-pointer whitespace-nowrap'
            >
              Tout replier
            </button>
          </div>

          {showManualPipeline && preset.manualPipelineGroups && manualPipelineDrawerOpen && (
            <div className='shrink-0 p-2.5 border-b border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/50'>
              <ManualPipelineAccordionTree
                groups={preset.manualPipelineGroups}
                actionLabel='Ajouter au doc FRAP'
                onAddSingleItem={handleAddSingleManualItem}
                onAddSelectedItems={handleAddSelectedManualItems}
                compact
              />
            </div>
          )}

          <div
            ref={treeContainerRef}
            role='tree'
            aria-label='Structure du rapport'
            onDragOver={handleDragOverEmptyTree}
            onDrop={handleDropAction}
            className='flex-1 overflow-y-auto p-2.5'
          >
            {tree.length === 0 ? (
              <div className='text-xs text-[var(--cp-text-muted)] p-4 rounded-xl border border-dashed border-[var(--cp-border-subtle)] text-center'>
                Rapport vide. Ajoutez un chapitre ou glissez un élément de la bibliothèque.
              </div>
            ) : (
              tree.map((node) => (
                <ReportTreeRow
                  key={node.id}
                  node={node}
                  depth={0}
                  numbering={numbering}
                  selectedId={selectedId}
                  dropIndicator={dropIndicator}
                  onSelect={setSelectedId}
                  onToggleOpen={handleToggleOpen}
                  onUpdateTitle={handleUpdateTitle}
                  onUpdateText={handleUpdateText}
                  onMoveUp={handleMoveUpNode}
                  onMoveDown={handleMoveDownNode}
                  onIndent={handleIndentNode}
                  onOutdent={handleOutdentNode}
                  onDelete={handleDeleteNode}
                  onDragStartNode={handleDragStartNode}
                  onDragOverRow={handleDragOverRow}
                  onDropOnRow={handleDropAction}
                  onDragEndAll={handleDragEndAll}
                />
              ))
            )}
          </div>

          <div className='shrink-0 px-3 py-1.5 border-t border-[var(--cp-border-subtle)] text-xs text-[var(--cp-text-muted)] tabular-nums'>
            {stats.chapters} chapitres · {stats.groups} groupes · {stats.components} graphiques · {stats.comments}{' '}
            commentaires
          </div>
        </section>

        {/* Panel P : Aperçu en direct */}
        <CollapsibleReportPanel
          id='P'
          side='right'
          title='Aperçu en direct'
          icon={<Eye className='w-4 h-4' />}
          badge={pageCount}
          collapsed={panelsCollapsed.P}
          onToggle={handleTogglePanel}
          expandedWidthClass='w-[440px] xl:w-[470px]'
        >
          <ReportLivePreview
            tree={tree}
            cover={cover}
            numbering={numbering}
            selectedId={selectedId}
            footerLabel={preset.footerLabel}
            onSelectNode={scrollToRow}
          />
        </CollapsibleReportPanel>

        {/* Panel C : Couverture */}
        <CollapsibleReportPanel
          id='C'
          side='right'
          title='Couverture'
          icon={<PanelTopOpen className='w-4 h-4' />}
          badge={activeCoverBlockCount}
          collapsed={panelsCollapsed.C}
          onToggle={handleTogglePanel}
          expandedWidthClass='w-[350px]'
        >
          <ReportCoverEditor
            cover={cover}
            onChange={(updater) => setCover((prev) => updater(prev))}
            onResetDefault={() => setCover(preset.createDefaultCover())}
          />
        </CollapsibleReportPanel>

        {/* Panel S : Sommaire */}
        <CollapsibleReportPanel
          id='S'
          side='right'
          title='Sommaire'
          icon={<ListTree className='w-4 h-4' />}
          badge={stats.chapters}
          collapsed={panelsCollapsed.S}
          onToggle={handleTogglePanel}
          expandedWidthClass='w-[290px]'
        >
          <div className='flex-1 overflow-y-auto p-3 space-y-2'>
            {summary.length === 0 ? (
              <div className='text-xs text-[var(--cp-text-muted)] p-3 rounded-lg border border-dashed border-[var(--cp-border-subtle)] text-center'>
                Aucun chapitre.
              </div>
            ) : (
              summary.map((entry) => (
                <div
                  key={entry.id}
                  onClick={() => scrollToRow(entry.id)}
                  style={{ marginLeft: `${entry.depth * 10}px` }}
                  className='pb-2 border-b border-[var(--cp-border-subtle)] cursor-pointer hover:bg-[var(--cp-sidebar-hover)]/40 rounded px-1.5 py-1 transition-colors'
                >
                  <div className='text-[13px] font-medium text-[var(--cp-text-primary)] leading-snug'>
                    <strong className='text-[var(--cp-accent-bg)] mr-1.5 tabular-nums'>{entry.numero}</strong>
                    <span>{entry.title}</span>
                  </div>
                  {entry.chips.length > 0 && (
                    <div className='flex flex-wrap gap-1 mt-1.5'>
                      {entry.chips.map((chip, cIdx) => (
                        <span
                          key={cIdx}
                          className={`text-[10.5px] rounded-full border px-2 py-0.5 leading-tight ${
                            chip.isGroup
                              ? 'border-[#b26a00] text-[#b26a00] dark:border-[#e0a040] dark:text-[#e0a040]'
                              : 'border-[var(--cp-border-subtle)] text-[var(--cp-text-muted)]'
                          }`}
                        >
                          {chip.label}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </CollapsibleReportPanel>

        {/* Panel E : Export JSON */}
        <CollapsibleReportPanel
          id='E'
          side='right'
          title='Export JSON'
          icon={<Braces className='w-4 h-4' />}
          badge='{ }'
          collapsed={panelsCollapsed.E}
          onToggle={handleTogglePanel}
          expandedWidthClass='w-[290px]'
        >
          <div className='flex-1 overflow-y-auto p-3 flex flex-col gap-2.5'>
            <p className='text-[11.5px] text-[var(--cp-text-muted)] leading-snug'>
              Structure ordonnée à transmettre au générateur de rapport.
            </p>
            <textarea
              readOnly
              aria-label='Structure JSON'
              value={exportJsonText}
              className='w-full h-[260px] flex-1 font-mono text-[11px] leading-relaxed rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] p-2.5 text-[var(--cp-text-primary)] resize-y focus:outline-none focus:border-[var(--cp-accent-bg)]'
            />
            <div className='flex items-center gap-2 shrink-0'>
              <button
                type='button'
                onClick={() => void handleCopyJson()}
                className='inline-flex items-center gap-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:border-[var(--cp-accent-bg)] px-3 py-1.5 text-xs font-medium text-[var(--cp-text-primary)] cursor-pointer'
              >
                {copiedJson ? <Check className='w-3.5 h-3.5 text-emerald-500' /> : <Copy className='w-3.5 h-3.5' />}
                <span>{copiedJson ? 'Copié' : 'Copier le JSON'}</span>
              </button>
              <button
                type='button'
                onClick={handleDownloadJson}
                className='inline-flex items-center gap-1.5 rounded-lg cp-accent-btn px-3 py-1.5 text-xs font-semibold cursor-pointer'
              >
                <Download className='w-3.5 h-3.5' />
                <span>.json</span>
              </button>
            </div>
          </div>
        </CollapsibleReportPanel>
      </div>
    </div>
  );
};

export default ReportTreeBuilder;
