import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeftRight, ArrowUp, BookMarked, BookOpen, Check, ChevronDown, ChevronRight, Copy, Eraser, FileDown, FileSpreadsheet, FileText, FileUp, Heading1, Layers, Loader2, Lock, Menu, MessageSquarePlus, MoreVertical, Pencil, Plus, RotateCcw, Search, SeparatorHorizontal, Share2, Sparkles, Table2, Trash2, Type, Wand2, X } from 'lucide-react';
import { buildFormatageDataForNode, extractParsedTableFromDomElement, normalizeWorkflowBaseTables, type ParsedBaseTable } from '../utils/missionStepsFormatData';
import type { DocHeadingLevel, MissionStepDocBlock, MissionStepDocumentData } from '../types/missionStepDocument';
import type { ClientSessionConfig, WorkflowTreeNode } from '../types/workflow';
import { getStepDocumentFromSqlite, getStepTablesFromSqlite, importMissionStepFromDocFile, importMissionStepFromDocReportFile, importMissionStepFromExcelFile, loadEAuditSqliteDb, type SqliteMessageRow, tablesToMarkdown, updateStepDocumentInSqlite } from '../utils/eAuditSqliteStore';
import { exportMissionStepToDoc } from '../utils/missionStepDocExporter';
import { exportMissionStepReportToDoc } from '../utils/missionStepDocReportExporter';
import { buildDefaultMissionStepReportDocument, countWordsInDocument, paginateMissionStepDocument, syncDocumentWithTables } from '../utils/missionStepDocumentModel';
import { exportMissionStepToExcel } from '../utils/missionStepExcelExporter';
import type { DesignModelingPresetId, N8nDesignModelingMode } from '../types/tableDesign';
import { applyDesignModelingToTables, buildBodyMergeLookup, DESIGN_MODELING_PRESETS, getEffectiveHeaderRows, hasActiveDesignModeling, resolveCellVisualStyle, stepHasAnyDesignModeling, stripDesignModelingFromTables } from '../utils/tableDesignModeling';
import { buildStarterDesignBlocks, loadSavedN8nDesignConfig, N8N_DESIGN_MODES } from '../utils/n8nDesignModeling';
import { ModelisationDesignPanel } from './ModelisationDesignPanel';
import { getWorkflowTheme, loadSavedWorkflowTheme, type WorkflowThemeId } from '../utils/workflowTheme';

export interface MissionStepTableViewerProps {
  node: WorkflowTreeNode;
  session: ClientSessionConfig;
  isLocked?: boolean;
  externalTables?: ParsedBaseTable[];
  initialDocument?: MissionStepDocumentData | null;
  onExternalTablesChange?: (nextTables: ParsedBaseTable[], reason: string) => void;
  onDocumentStateChange?: (nextTables: ParsedBaseTable[], nextDocument: MissionStepDocumentData | null, reason: string) => void;
  onShareStep?: (node: WorkflowTreeNode, tables: ParsedBaseTable[]) => void;
  hideSendToChat?: boolean;
  refreshKey?: number;
  flushTop?: boolean;
  compactHeader?: boolean;
  embeddedInChat?: boolean;
  wordBodyText?: string;
  requestedViewMode?: { mode: 'tables' | 'document'; nonce: number };
  initialViewMode?: 'tables' | 'document';
  initialN8nDesignMode?: N8nDesignModelingMode | null;
  n8nDesignNonce?: number;
  onSendStepToChat?: (node: WorkflowTreeNode, tables: ParsedBaseTable[]) => void;
  onSqliteSynced?: (detail: string, node?: WorkflowTreeNode, nextTables?: ParsedBaseTable[]) => void;
  onClose?: () => void;
}

export const MissionStepTableViewer: React.FC<MissionStepTableViewerProps> = ({ node, session, isLocked = false, externalTables, initialDocument, onExternalTablesChange, onDocumentStateChange, onShareStep, hideSendToChat = false, refreshKey = 0, flushTop = false, compactHeader = false, embeddedInChat = false, wordBodyText, requestedViewMode, initialViewMode, initialN8nDesignMode = null, n8nDesignNonce = 0, onSendStepToChat, onSqliteSynced, onClose }) => {
  const userSig = session.userSignature || 'user_admin_oha';
  const [tables, setTables] = useState<ParsedBaseTable[]>([]);
  const [docData, setDocData] = useState<MissionStepDocumentData | null>(null);
  const [viewMode, setViewMode] = useState<'tables' | 'document'>(initialViewMode ?? 'tables');
  const [activeThemeId, setActiveThemeId] = useState<WorkflowThemeId>(() => loadSavedWorkflowTheme());
  const [_sqliteRow, setSqliteRow] = useState<SqliteMessageRow | null>(null);
  const [editingEnabled, setEditingEnabled] = useState(false);
  const [editingCell, setEditingCell] = useState<{
    tIdx: number;
    rIdx: number;
    cIdx: number;
  } | null>(null);
  const [selectedCell, setSelectedCell] = useState<{
    tIdx: number;
    rIdx: number;
    cIdx: number;
  } | null>(null);
  const [cellDraft, setCellDraft] = useState('');
  const [rowMenu, setRowMenu] = useState<{
    x: number;
    y: number;
    tIdx: number;
    rIdx: number;
    cIdx: number;
    isDocPage?: boolean;
  } | null>(null);
  const [lastSyncNote, setLastSyncNote] = useState<string | null>(null);
  const [importingDoc, setImportingDoc] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [openHeaderSubmenu, setOpenHeaderSubmenu] = useState<'import' | 'export' | 'modelisation-design' | null>(null);
  const [showStepMenuRecherche, setShowStepMenuRecherche] = useState(false);
  const [stepSearchQuery, setStepSearchQuery] = useState('');
  const [openRowSubmenu, setOpenRowSubmenu] = useState<'import' | 'export' | 'modelisation-design' | null>(null);
  const [selectedDesignPreset, setSelectedDesignPreset] = useState<DesignModelingPresetId>('auto');
  const [openN8nDesignPanel, setOpenN8nDesignPanel] = useState<boolean>(Boolean(initialN8nDesignMode));
  const [activeN8nDesignMode, setActiveN8nDesignMode] = useState<N8nDesignModelingMode>(initialN8nDesignMode ?? 'auto');
  const [n8nPanelNonce, setN8nPanelNonce] = useState<number>(n8nDesignNonce);
  const [n8nFocusBlockIndex, setN8nFocusBlockIndex] = useState<number | null>(null);
  const [activeSheetName, setActiveSheetName] = useState<string>('');
  const [renamingSheetName, setRenamingSheetName] = useState<string | null>(null);
  const [sheetRenameDraft, setSheetRenameDraft] = useState<string>('');
  const [domSyncKey, setDomSyncKey] = useState(0);
  const [confirmDeleteModal, setConfirmDeleteModal] = useState<{ kind: 'single' | 'all'; targetTable: HTMLTableElement | null } | null>(null);

  const prevNodeIdRef = useRef<string | null>(null);
  const editingCellRef = useRef(editingCell);
  editingCellRef.current = editingCell;
  const tablesRef = useRef(tables);
  tablesRef.current = tables;
  const docDataRef = useRef(docData);
  docDataRef.current = docData;
  const viewerRootRef = useRef<HTMLDivElement | null>(null);
  const lastContextTargetRef = useRef<{ tableEl: HTMLTableElement | null; cellEl: HTMLTableCellElement | null }>({ tableEl: null, cellEl: null });
  const rowMenuRef = useRef<HTMLDivElement | null>(null);
  const headerMenuWrapRef = useRef<HTMLDivElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);
  const reportDocInputRef = useRef<HTMLInputElement | null>(null);
  const excelInputRef = useRef<HTMLInputElement | null>(null);
  const integraleInputRef = useRef<HTMLInputElement | null>(null);
  const pendingImportOptionsRef = useRef<{
    designMode: 'auto' | 'with-design' | 'without-design';
    designPreset?: DesignModelingPresetId;
  }>({ designMode: 'auto' });

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncTheme = () => setActiveThemeId(loadSavedWorkflowTheme());
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-workflow-theme'],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (initialViewMode) {
      setViewMode(initialViewMode);
    }
  }, [initialViewMode]);

  useEffect(() => {
    if (requestedViewMode) {
      setViewMode(requestedViewMode.mode);
    }
  }, [requestedViewMode]);

  useEffect(() => {
    if (initialN8nDesignMode) {
      setActiveN8nDesignMode(initialN8nDesignMode);
      setOpenN8nDesignPanel(true);
      setN8nPanelNonce((n) => n + 1);
      setN8nFocusBlockIndex(null);
    }
  }, [initialN8nDesignMode, n8nDesignNonce]);

  const contextMenuDesignBlocks = useMemo(() => {
    const saved = loadSavedN8nDesignConfig(node.id, node.label, tables);
    if (saved && saved.blocks.length > 0) return saved.blocks;
    return buildStarterDesignBlocks(activeN8nDesignMode, tables, node.label);
  }, [node.id, node.label, tables, activeN8nDesignMode]);

  const handleOpenN8nDesignMode = (targetMode: N8nDesignModelingMode, focusBlockIdx: number | null = null) => {
    setActiveN8nDesignMode(targetMode);
    setN8nFocusBlockIndex(focusBlockIdx);
    setOpenN8nDesignPanel(true);
    setN8nPanelNonce((n) => n + 1);
    setOpenHeaderSubmenu(null);
    setOpenRowSubmenu(null);
    setRowMenu(null);
  };

  const handleN8nTablesReplaced = (nextTables: ParsedBaseTable[], detail: string) => {
    const normalized = normalizeWorkflowBaseTables(nextTables);
    const baseDoc = docDataRef.current ?? initialDocument ?? buildDefaultMissionStepReportDocument(node, normalized, session.client, wordBodyText);
    const nextDoc = syncDocumentWithTables(baseDoc, normalized);
    setTables(normalized);
    setDocData(nextDoc);
    setLastSyncNote(detail);
    updateStepDocumentInSqlite(node, normalized, nextDoc, userSig, detail, session.client);
    onExternalTablesChange?.(normalized, detail);
    onDocumentStateChange?.(normalized, nextDoc, detail);
    onSqliteSynced?.(detail, node, normalized);
  };

  const formatPayload = useMemo(() => buildFormatageDataForNode(node, session.client, '2026'), [node, session.client]);

  useEffect(() => {
    const isNodeChanged = prevNodeIdRef.current !== node.id;
    prevNodeIdRef.current = node.id;

    if (isNodeChanged) {
      setEditingCell(null);
      setSelectedCell(null);
      setRowMenu(null);
      setLastSyncNote(null);
      setImportError(null);
      setShowStepMenuRecherche(false);
      setStepSearchQuery('');
      setOpenHeaderSubmenu(null);
      setActiveSheetName('');
      setRenamingSheetName(null);
    }

    if (externalTables) {
      const normalizedExternal = normalizeWorkflowBaseTables(externalTables);
      if (!isNodeChanged && editingCellRef.current !== null) {
        return;
      }
      const db = loadEAuditSqliteDb(session);
      const savedDoc = getStepDocumentFromSqlite(db, node);
      const baseDoc = savedDoc ?? initialDocument ?? null;
      const nextDoc = baseDoc ? syncDocumentWithTables(baseDoc, normalizedExternal) : buildDefaultMissionStepReportDocument(node, normalizedExternal, session.client, wordBodyText);
      if (!isNodeChanged && JSON.stringify(normalizedExternal) === JSON.stringify(tablesRef.current)) {
        setDocData((prev) => prev ?? nextDoc);
        return;
      }
      setTables(normalizedExternal);
      setDocData(nextDoc);
      setSqliteRow(null);
      if (isNodeChanged) {
        if (initialViewMode) {
          setViewMode(initialViewMode);
        } else if (baseDoc?.sourceFileName || (initialDocument && initialDocument.blocks.length > 0)) {
          setViewMode('document');
        }
      }
      return;
    }

    if (!isNodeChanged && editingCellRef.current !== null) {
      return;
    }

    const db = loadEAuditSqliteDb(session);
    const loaded = getStepTablesFromSqlite(db, node, session.client);
    const normalizedLoaded = normalizeWorkflowBaseTables(loaded.tables);
    const savedDoc = getStepDocumentFromSqlite(db, node);
    const baseDoc = savedDoc ?? initialDocument ?? null;
    const nextDoc = baseDoc ? syncDocumentWithTables(baseDoc, normalizedLoaded) : buildDefaultMissionStepReportDocument(node, normalizedLoaded, session.client, wordBodyText);

    if (!isNodeChanged && JSON.stringify(normalizedLoaded) === JSON.stringify(tablesRef.current) && refreshKey === 0) {
      setDocData((prev) => prev ?? nextDoc);
      return;
    }
    setTables(normalizedLoaded);
    setDocData(nextDoc);
    setSqliteRow(loaded.messageRow);
    if (isNodeChanged || refreshKey > 0) {
      if (initialViewMode) {
        setViewMode(initialViewMode);
      } else if (isNodeChanged && savedDoc?.sourceFileName) {
        setViewMode('document');
      } else if (isNodeChanged && !savedDoc?.sourceFileName) {
        setViewMode('tables');
      }
    }
  }, [node, session, refreshKey, externalTables, initialDocument, initialViewMode, wordBodyText]);

  useEffect(() => {
    if (!rowMenu && !openHeaderSubmenu) return;
    const handleMouseDown = (e: MouseEvent) => {
      if (rowMenu && rowMenuRef.current && !rowMenuRef.current.contains(e.target as Node)) {
        setRowMenu(null);
        setOpenRowSubmenu(null);
      }
      if (openHeaderSubmenu && headerMenuWrapRef.current && !headerMenuWrapRef.current.contains(e.target as Node)) {
        setOpenHeaderSubmenu(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setRowMenu(null);
        setOpenRowSubmenu(null);
        setOpenHeaderSubmenu(null);
      }
    };
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [rowMenu, openHeaderSubmenu]);

  const openRowContextMenu = (clientX: number, clientY: number, tIdx: number, rIdx: number, cIdx: number, isDocPage = false, sourceEl?: Element | null) => {
    const directTable = (sourceEl?.closest?.('table') as HTMLTableElement | null) || null;
    const fallbackTable = directTable || (viewerRootRef.current?.querySelector(`table[data-viewer-table-index="${tIdx}"]`) as HTMLTableElement | null) || (viewerRootRef.current?.querySelector('table') as HTMLTableElement | null) || null;
    const cellEl = (sourceEl?.closest?.('td, th') as HTMLTableCellElement | null) || null;
    lastContextTargetRef.current = { tableEl: fallbackTable, cellEl };

    const menuWidth = 280;
    const menuHeight = isLocked ? 210 : 420;
    const maxX = typeof window !== 'undefined' ? window.innerWidth - menuWidth - 12 : clientX;
    const maxY = typeof window !== 'undefined' ? window.innerHeight - menuHeight - 12 : clientY;
    setOpenRowSubmenu(null);
    setOpenHeaderSubmenu(null);
    setRowMenu({
      x: Math.max(12, Math.min(clientX, maxX)),
      y: Math.max(12, Math.min(clientY, maxY)),
      tIdx,
      rIdx,
      cIdx,
      isDocPage,
    });
  };

  const handleSwitchToBaseMenu = () => {
    if (!rowMenu) return;
    const snapshot = { ...rowMenu };
    const domTarget = lastContextTargetRef.current;
    const fallbackTable = domTarget.tableEl || (viewerRootRef.current?.querySelector(`table[data-viewer-table-index="${snapshot.tIdx}"]`) as HTMLTableElement | null) || (viewerRootRef.current?.querySelector('table') as HTMLTableElement | null);
    const fallbackCell = domTarget.cellEl || (fallbackTable?.querySelectorAll('tbody tr')[snapshot.rIdx]?.querySelectorAll('td, th')[snapshot.cIdx] as HTMLTableCellElement | null) || null;

    setRowMenu(null);
    setOpenRowSubmenu(null);

    const mgr = (
      window as unknown as {
        contextualMenuManager?: {
          openMenuAt?: (opts: { x: number; y: number; table?: HTMLTableElement | null; cell?: HTMLTableCellElement | null; onSwitchBack?: () => void }) => void;
        };
      }
    ).contextualMenuManager;

    if (mgr && typeof mgr.openMenuAt === 'function') {
      mgr.openMenuAt({
        x: snapshot.x,
        y: snapshot.y,
        table: fallbackTable,
        cell: fallbackCell,
        onSwitchBack: () => {
          openRowContextMenu(snapshot.x, snapshot.y, snapshot.tIdx, snapshot.rIdx, snapshot.cIdx, Boolean(snapshot.isDocPage), fallbackCell || fallbackTable);
        },
      });
    }
  };

  const persistTables = (nextTables: ParsedBaseTable[], reason: string) => {
    setTables(nextTables);
    const baseDoc = docDataRef.current ?? initialDocument ?? buildDefaultMissionStepReportDocument(node, nextTables, session.client, wordBodyText);
    const syncedDoc = syncDocumentWithTables(baseDoc, nextTables);
    setDocData(syncedDoc);

    const { messageRow } = updateStepDocumentInSqlite(node, nextTables, syncedDoc, userSig, reason, session.client);
    setSqliteRow(messageRow);

    if (onExternalTablesChange) {
      onExternalTablesChange(nextTables, reason);
    }
    onDocumentStateChange?.(nextTables, syncedDoc, reason);
    setLastSyncNote(onExternalTablesChange ? 'Synchronisé' : `Sauvegardé (${messageRow.id})`);
    if (!onExternalTablesChange) {
      onSqliteSynced?.(`SQLite mis à jour · ${reason} (${messageRow.id})`, node, nextTables);
    }
  };

  const persistDocumentOnly = (nextDoc: MissionStepDocumentData, reason: string) => {
    const withTs: MissionStepDocumentData = {
      ...nextDoc,
      updatedAt: Date.now(),
    };
    setDocData(withTs);
    const { messageRow } = updateStepDocumentInSqlite(node, tables, withTs, userSig, reason, session.client);
    setSqliteRow(messageRow);
    setLastSyncNote(`Document sauvegardé (${messageRow.id})`);
    onDocumentStateChange?.(tables, withTs, reason);
  };

  const handleUpdateDocHeader = (text: string) => {
    if (!docData || isLocked) return;
    persistDocumentOnly({ ...docData, headerText: text }, 'Modification en-tête document Word');
  };

  const handleUpdateDocFooter = (text: string) => {
    if (!docData || isLocked) return;
    persistDocumentOnly({ ...docData, footerText: text }, 'Modification pied de page document Word');
  };

  const handleUpdateDocBlockText = (blockId: string, nextText: string) => {
    if (!docData || isLocked) return;
    const nextBlocks = docData.blocks.map((b) => (b.id === blockId && (b.type === 'heading' || b.type === 'paragraph') ? { ...b, text: nextText } : b));
    persistDocumentOnly({ ...docData, blocks: nextBlocks }, 'Modification texte rapport Word');
  };

  const handleAddDocBlock = (kind: 'heading-1' | 'heading-2' | 'heading-3' | 'paragraph' | 'page-break') => {
    if (isLocked) return;
    const currentDoc = docData ?? initialDocument ?? buildDefaultMissionStepReportDocument(node, tables, session.client, wordBodyText);
    const id = `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    let newBlock: MissionStepDocBlock;
    if (kind === 'page-break') {
      newBlock = { id, type: 'page-break' };
    } else if (kind.startsWith('heading-')) {
      const level = Number(kind.split('-')[1]) as DocHeadingLevel;
      newBlock = {
        id,
        type: 'heading',
        level,
        text: level === 1 ? 'Nouvelle section principale' : level === 2 ? 'Nouvelle sous-section' : 'Nouveau sous-titre de procédure',
      };
    } else {
      newBlock = {
        id,
        type: 'paragraph',
        text: "Saisissez le texte d'analyse ou les diligences d'audit de cette section...",
      };
    }
    setEditingEnabled(true);
    persistDocumentOnly({ ...currentDoc, blocks: [...currentDoc.blocks, newBlock] }, `Ajout bloc ${kind} dans le rapport Word`);
  };

  const handleDeleteDocBlock = (blockId: string) => {
    if (!docData || isLocked) return;
    const target = docData.blocks.find((b) => b.id === blockId);
    if (!target || target.type === 'table') return;
    persistDocumentOnly({ ...docData, blocks: docData.blocks.filter((b) => b.id !== blockId) }, 'Suppression bloc texte dans le rapport Word');
  };

  const handleStartEditCell = (tIdx: number, rIdx: number, cIdx: number, value: string) => {
    if (isLocked) return;
    setEditingCell({ tIdx, rIdx, cIdx });
    setCellDraft(value);
  };

  const handleCommitCell = () => {
    if (!editingCell) return;
    const { tIdx, rIdx, cIdx } = editingCell;
    const nextTables = tables.map((t, idx) => {
      if (idx !== tIdx) return t;
      const nextRows = t.rows.map((row, ri) => (ri === rIdx ? row.map((cell, ci) => (ci === cIdx ? cellDraft : cell)) : row));
      return { ...t, rows: nextRows };
    });
    setEditingCell(null);
    persistTables(nextTables, `Cellule modifiée (${tables[tIdx]?.title || 'table'})`);
  };

  const makeBlankRow = (table: ParsedBaseTable): string[] => table.headers.map((h, i) => (i === 0 && (h.toLowerCase() === 'no' || h.toLowerCase() === 'n°') ? String(table.rows.length + 1) : '—'));

  const handleInsertRowAt = (tIdx: number, insertIndex: number) => {
    if (isLocked) return;
    const nextTables = tables.map((t, idx) => {
      if (idx !== tIdx) return t;
      const blank = makeBlankRow(t);
      const copy = [...t.rows];
      const clampedIndex = Math.max(0, Math.min(insertIndex, copy.length));
      copy.splice(clampedIndex, 0, blank);
      return { ...t, rows: copy };
    });
    setRowMenu(null);
    persistTables(nextTables, `Ligne ajoutée dans ${tables[tIdx]?.title || 'table'}`);
  };

  const handleDuplicateRow = (tIdx: number, rIdx: number) => {
    if (isLocked) return;
    const target = tables[tIdx];
    const sourceRow = target?.rows[rIdx];
    if (!target || !sourceRow) return;
    const nextTables = tables.map((t, idx) => {
      if (idx !== tIdx) return t;
      const copy = [...t.rows];
      copy.splice(rIdx + 1, 0, [...sourceRow]);
      return { ...t, rows: copy };
    });
    setRowMenu(null);
    persistTables(nextTables, `Ligne dupliquée dans ${target.title}`);
  };

  const handleClearRow = (tIdx: number, rIdx: number) => {
    if (isLocked) return;
    const target = tables[tIdx];
    if (!target) return;
    const nextTables = tables.map((t, idx) => {
      if (idx !== tIdx) return t;
      const cleared = t.headers.map((h, i) => (i === 0 && (h.toLowerCase() === 'no' || h.toLowerCase() === 'n°') ? t.rows[rIdx]?.[0] || String(rIdx + 1) : '—'));
      return {
        ...t,
        rows: t.rows.map((row, ri) => (ri === rIdx ? cleared : row)),
      };
    });
    setRowMenu(null);
    persistTables(nextTables, `Ligne vidée dans ${target.title}`);
  };

  const handleDeleteRow = (tIdx: number, rIdx: number) => {
    if (isLocked) return;
    const target = tables[tIdx];
    if (!target || target.rows.length <= 1) return;
    const nextTables = tables.map((t, idx) => (idx === tIdx ? { ...t, rows: t.rows.filter((_, ri) => ri !== rIdx) } : t));
    setRowMenu(null);
    persistTables(nextTables, `Ligne supprimée dans ${target.title}`);
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setLastSyncNote(label);
    } catch {
      setLastSyncNote(label);
    }
    setRowMenu(null);
  };

  const handleResetStepToDefault = () => {
    if (isLocked) return;
    const fresh = externalTables && externalTables.length > 0 ? normalizeWorkflowBaseTables(externalTables) : normalizeWorkflowBaseTables(formatPayload.baseTables);
    const freshDoc = initialDocument ? syncDocumentWithTables(initialDocument, fresh) : buildDefaultMissionStepReportDocument(node, fresh, session.client, wordBodyText);
    setRowMenu(null);
    setTables(fresh);
    setDocData(freshDoc);
    const { messageRow } = updateStepDocumentInSqlite(node, fresh, freshDoc, userSig, `Réinitialisation modèle (${formatPayload.reference})`, session.client);
    setSqliteRow(messageRow);
    onExternalTablesChange?.(fresh, `Réinitialisation modèle (${formatPayload.reference})`);
    onDocumentStateChange?.(fresh, freshDoc, `Réinitialisation modèle (${formatPayload.reference})`);
    setLastSyncNote(onExternalTablesChange ? 'Réinitialisé' : `Réinitialisé (${messageRow.id})`);
    if (!onExternalTablesChange) {
      onSqliteSynced?.(`Réinitialisation modèle [Formatage data] (${formatPayload.reference}) (${messageRow.id})`, node, fresh);
    }
  };

  const triggerDocImportPicker = (designMode: 'auto' | 'with-design' | 'without-design' = 'without-design', designPreset?: DesignModelingPresetId) => {
    if (isLocked || importingDoc) return;
    pendingImportOptionsRef.current = { designMode, designPreset };
    setRowMenu(null);
    setOpenRowSubmenu(null);
    setOpenHeaderSubmenu(null);
    setImportError(null);
    docInputRef.current?.click();
  };

  const triggerReportDocImportPicker = (designMode: 'auto' | 'with-design' | 'without-design' = 'without-design', designPreset?: DesignModelingPresetId) => {
    if (isLocked || importingDoc) return;
    pendingImportOptionsRef.current = { designMode, designPreset };
    setRowMenu(null);
    setOpenRowSubmenu(null);
    setOpenHeaderSubmenu(null);
    setImportError(null);
    reportDocInputRef.current?.click();
  };

  const triggerExcelImportPicker = (designMode: 'auto' | 'with-design' | 'without-design' = 'without-design', designPreset?: DesignModelingPresetId) => {
    if (isLocked || importingDoc) return;
    pendingImportOptionsRef.current = { designMode, designPreset };
    setRowMenu(null);
    setOpenRowSubmenu(null);
    setOpenHeaderSubmenu(null);
    setImportError(null);
    excelInputRef.current?.click();
  };

  const triggerIntegraleImportPicker = () => {
    if (isLocked || importingDoc) return;
    setRowMenu(null);
    setOpenRowSubmenu(null);
    setOpenHeaderSubmenu(null);
    setImportError(null);
    integraleInputRef.current?.click();
  };

  const handleToggleDesignModeling = (enable: boolean, presetId: DesignModelingPresetId = selectedDesignPreset) => {
    if (isLocked || tables.length === 0) return;
    setSelectedDesignPreset(presetId);
    const nextTables = enable ? applyDesignModelingToTables(tables, presetId) : stripDesignModelingFromTables(tables);
    const presetLabel = DESIGN_MODELING_PRESETS.find((p) => p.id === presetId)?.shortLabel || 'Auto';
    persistTables(nextTables, enable ? `[Modélisation design] activée (${presetLabel})` : 'Mode tableau standard (sans [Modélisation design])');
  };

  const handleDocFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isLocked) return;

    const importOpts = pendingImportOptionsRef.current;
    setImportingDoc(true);
    setImportError(null);
    try {
      const result = await importMissionStepFromDocFile(file, node, session.client, userSig, importOpts);
      setEditingCell(null);
      setSelectedCell(null);
      setTables(result.tables);
      const nextDoc = syncDocumentWithTables(docDataRef.current ?? buildDefaultMissionStepReportDocument(node, result.tables, session.client, wordBodyText), result.tables);
      setDocData(nextDoc);
      setSqliteRow(result.messageRow);
      const modeTag = importOpts.designMode === 'with-design' ? ' · [Modélisation design]' : '';
      const reason = `Import .doc (${file.name} · ${result.tables.length} tables${modeTag})`;
      setLastSyncNote(`Importé (.doc${modeTag}) : ${file.name} (${result.tables.length} tables · SQLite)`);
      onExternalTablesChange?.(result.tables, reason);
      onDocumentStateChange?.(result.tables, nextDoc, reason);
      onSqliteSynced?.(`Étape « ${node.label} » importée depuis « ${file.name} » (${result.tables.length} table(s)${modeTag}) et enregistrée dans SQLite`, node, result.tables);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : `Erreur lors de l'import du fichier « ${file.name} ».`);
    } finally {
      setImportingDoc(false);
    }
  };

  const handleExcelFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isLocked) return;

    const importOpts = pendingImportOptionsRef.current;
    setImportingDoc(true);
    setImportError(null);
    try {
      const result = await importMissionStepFromExcelFile(file, node, session.client, userSig, importOpts);
      setEditingCell(null);
      setSelectedCell(null);
      setTables(result.tables);
      const nextDoc = syncDocumentWithTables(docDataRef.current ?? buildDefaultMissionStepReportDocument(node, result.tables, session.client, wordBodyText), result.tables);
      setDocData(nextDoc);
      setSqliteRow(result.messageRow);
      setViewMode('tables');
      const firstSheet = result.sheets?.[0] || result.tables[0]?.sheetName?.trim() || '';
      if (firstSheet) {
        setActiveSheetName(firstSheet);
      }
      const modeTag = importOpts.designMode === 'with-design' ? ' · [Modélisation design]' : '';
      const sheetCount = result.sheets?.length ?? 0;
      const sheetTag = sheetCount > 1 ? ` · ${sheetCount} onglets` : '';
      const reason = `Import Excel (${file.name} · ${result.tables.length} tables${sheetTag}${modeTag})`;
      setLastSyncNote(`Importé (Excel${sheetTag}${modeTag}) : ${file.name} (${result.tables.length} tables · SQLite)`);
      onExternalTablesChange?.(result.tables, reason);
      onDocumentStateChange?.(result.tables, nextDoc, reason);
      onSqliteSynced?.(`Étape « ${node.label} » importée depuis Excel « ${file.name} » (${result.tables.length} table(s)${sheetTag}${modeTag}) et enregistrée dans SQLite`, node, result.tables);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : `Erreur lors de l'import Excel du fichier « ${file.name} ».`);
    } finally {
      setImportingDoc(false);
    }
  };

  const handleReportDocFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isLocked) return;

    const importOpts = pendingImportOptionsRef.current;
    setImportingDoc(true);
    setImportError(null);
    try {
      const result = await importMissionStepFromDocReportFile(file, node, session.client, userSig, importOpts);
      setEditingCell(null);
      setSelectedCell(null);
      setTables(result.tables);
      const syncedDoc = result.document ? syncDocumentWithTables(result.document, result.tables) : syncDocumentWithTables(docDataRef.current ?? buildDefaultMissionStepReportDocument(node, result.tables, session.client, wordBodyText), result.tables);
      setDocData(syncedDoc);
      setViewMode('document');
      setSqliteRow(result.messageRow);
      const modeTag = importOpts.designMode === 'with-design' ? ' · [Modélisation design]' : '';
      const reason = `Import Rapport Word (${file.name} · ${result.tables.length} tables${modeTag})`;
      setLastSyncNote(`Rapport Word importé${modeTag} : ${file.name} (${result.tables.length} tables · SQLite)`);
      onExternalTablesChange?.(result.tables, reason);
      onDocumentStateChange?.(result.tables, syncedDoc, reason);
      onSqliteSynced?.(`Rapport Word « ${node.label} » importé depuis « ${file.name} » (${result.document?.blocks.length ?? 0} blocs, ${result.tables.length} table(s)${modeTag}) et enregistré dans SQLite`, node, result.tables);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : `Erreur lors de l'import du rapport Word « ${file.name} ».`);
    } finally {
      setImportingDoc(false);
    }
  };

  const handleIntegraleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (files.length === 0 || isLocked) return;

    const importIntegraleApi = window.eauditMissionTemplatesAPI?.importMissionStepsIntegrale;
    if (!importIntegraleApi) {
      setImportError('Import intégral indisponible hors du fil de discussion.');
      return;
    }

    const targetTable = lastContextTargetRef.current.tableEl || viewerRootRef.current?.querySelector('table') || null;
    setImportingDoc(true);
    setImportError(null);
    setLastSyncNote(`Import intégral (${files.length} fichier(s)) en cours...`);
    try {
      const res = await importIntegraleApi(targetTable, files, (idx, total, fileName) => {
        setLastSyncNote(`Import intégral (${idx}/${total}) : ${fileName}`);
      });
      const actionWord = res.createdNewAccordion ? 'créé' : 'enrichi';
      const errNote = res.errors.length > 0 ? ` · ${res.errors.length} ignoré(s)` : '';
      setLastSyncNote(`Import intégral : ${res.importedCount} étape(s) · accordéon ${actionWord} (${res.totalSections})${errNote}`);
      if (res.errors.length > 0) {
        setImportError(`${res.errors.length} fichier(s) non importé(s) : ${res.errors.slice(0, 3).join(' | ')}`);
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Impossible d'effectuer l'import intégral des étapes.");
      setLastSyncNote(null);
    } finally {
      setImportingDoc(false);
    }
  };

  const handleExportStepToDoc = (designMode: 'auto' | 'with-design' | 'without-design' = 'auto', designPreset: DesignModelingPresetId = selectedDesignPreset) => {
    setImportError(null);
    setOpenHeaderSubmenu(null);
    setOpenRowSubmenu(null);
    setRowMenu(null);
    try {
      const result = exportMissionStepToDoc({
        node,
        tables,
        session,
        designMode,
        designPreset,
      });
      setLastSyncNote(`Exporté : ${result.filename}`);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Impossible d'exporter cette étape de mission en .doc.");
    }
  };

  const handleExportStepToDocReport = (designMode: 'auto' | 'with-design' | 'without-design' = 'auto', designPreset: DesignModelingPresetId = selectedDesignPreset) => {
    setImportError(null);
    setOpenHeaderSubmenu(null);
    setOpenRowSubmenu(null);
    setRowMenu(null);
    try {
      const result = exportMissionStepReportToDoc({
        node,
        tables,
        document: docData,
        session,
        designMode,
        designPreset,
      });
      setLastSyncNote(`Export Rapport : ${result.filename}`);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Impossible d'exporter le rapport Word (.doc) de cette étape.");
    }
  };

  const handleExportStepToExcel = async (designMode: 'auto' | 'with-design' | 'without-design' = 'auto', designPreset: DesignModelingPresetId = selectedDesignPreset, forceMultiSheet = false) => {
    setImportError(null);
    setOpenHeaderSubmenu(null);
    setOpenRowSubmenu(null);
    setRowMenu(null);
    setExportingExcel(true);
    try {
      const hasAnySheetName = tables.some((t) => Boolean(t.sheetName?.trim()));
      const explicitMultiSheets = forceMultiSheet && !hasAnySheetName && tables.length > 1 ? tables.map((t, idx) => ({ sheetName: t.title || `Onglet ${idx + 1}`, tables: [t] })) : undefined;
      const result = await exportMissionStepToExcel({
        node,
        tables,
        ...(explicitMultiSheets ? { sheets: explicitMultiSheets } : {}),
        session,
        designMode,
        designPreset,
      });
      setLastSyncNote(`Exporté : ${result.filename}${result.sheetCount > 1 ? ` (${result.sheetCount} onglets)` : ''}`);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Impossible d'exporter cette étape de mission en Excel (.xlsx).");
    } finally {
      setExportingExcel(false);
    }
  };

  const handleExportMissionStepsIntegrale = async () => {
    setImportError(null);
    setOpenHeaderSubmenu(null);
    setOpenRowSubmenu(null);
    setRowMenu(null);
    const exportIntegraleApi = window.eauditMissionTemplatesAPI?.exportMissionStepsIntegrale;
    if (!exportIntegraleApi) {
      setImportError('Export intégral indisponible hors du fil de discussion.');
      return;
    }
    const targetTable = lastContextTargetRef.current.tableEl || viewerRootRef.current?.querySelector('table') || null;
    setExportingExcel(true);
    setLastSyncNote('Export intégral des étapes en cours...');
    try {
      const res = await exportIntegraleApi(targetTable, (idx, total, stepTitle) => {
        setLastSyncNote(`Export intégral (${idx}/${total}) : ${stepTitle}`);
      });
      const skippedNote = res.skippedCount > 0 ? ` · ${res.skippedCount} ignorée(s)` : '';
      setLastSyncNote(`Export intégral : ${res.exportedCount} étape(s) exportée(s)${skippedNote}`);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Impossible d'effectuer l'export intégral des étapes.");
      setLastSyncNote(null);
    } finally {
      setExportingExcel(false);
    }
  };

  const requestDeleteMissionStep = (kind: 'single' | 'all') => {
    if (isLocked) return;
    setOpenHeaderSubmenu(null);
    setOpenRowSubmenu(null);
    setRowMenu(null);
    setImportError(null);
    const targetTable = lastContextTargetRef.current.tableEl || viewerRootRef.current?.querySelector('table') || null;
    setConfirmDeleteModal({ kind, targetTable });
  };

  const handleConfirmDeleteMissionStep = async () => {
    if (!confirmDeleteModal || isLocked) {
      setConfirmDeleteModal(null);
      return;
    }
    const { kind, targetTable } = confirmDeleteModal;
    setConfirmDeleteModal(null);
    setImportError(null);

    if (kind === 'single') {
      const api = window.eauditMissionTemplatesAPI?.deleteMissionStep;
      if (!api) {
        setImportError('Suppression étape indisponible hors du fil de discussion.');
        return;
      }
      setLastSyncNote("Suppression de l'étape en cours...");
      try {
        const res = await api(targetTable);
        setLastSyncNote(`Étape supprimée : ${res.deletedStepTitle}`);
      } catch (err) {
        setImportError(err instanceof Error ? err.message : "Impossible de supprimer l'étape de mission.");
        setLastSyncNote(null);
      }
    } else {
      const api = window.eauditMissionTemplatesAPI?.deleteAllMissionStepsIntegrale;
      if (!api) {
        setImportError('Suppression intégrale indisponible hors du fil de discussion.');
        return;
      }
      setLastSyncNote('Suppression intégrale des étapes en cours...');
      try {
        const res = await api(targetTable);
        setLastSyncNote(`${res.deletedCount} étape(s) supprimée(s) · couverture conservée`);
      } catch (err) {
        setImportError(err instanceof Error ? err.message : 'Impossible de supprimer toutes les étapes de mission.');
        setLastSyncNote(null);
      }
    }
  };

  const hasNamedSheets = useMemo(() => tables.some((t) => Boolean(t.sheetName?.trim())), [tables]);

  const sheetTabs = useMemo(() => {
    if (!hasNamedSheets) {
      return [
        {
          name: node.label || 'Feuille 1',
          indices: tables.map((_, i) => i),
        },
      ];
    }
    const order: string[] = [];
    const bySheet = new Map<string, number[]>();
    const fallbackName = 'Feuille 1';
    tables.forEach((tbl, idx) => {
      const name = tbl.sheetName?.trim() || fallbackName;
      if (!bySheet.has(name)) {
        bySheet.set(name, []);
        order.push(name);
      }
      bySheet.get(name)!.push(idx);
    });
    return order.map((name) => ({
      name,
      indices: bySheet.get(name) || [],
    }));
  }, [tables, hasNamedSheets, node.label]);

  const resolvedActiveSheetName = useMemo(() => {
    if (sheetTabs.some((tab) => tab.name === activeSheetName)) {
      return activeSheetName;
    }
    return sheetTabs[0]?.name ?? '';
  }, [sheetTabs, activeSheetName]);

  const visibleTableEntries = useMemo(() => {
    if (!hasNamedSheets || sheetTabs.length === 0) {
      return tables.map((table, tIdx) => ({ table, tIdx }));
    }
    const activeTab = sheetTabs.find((tab) => tab.name === resolvedActiveSheetName) || sheetTabs[0];
    if (!activeTab) return tables.map((table, tIdx) => ({ table, tIdx }));
    return activeTab.indices.map((tIdx) => ({ table: tables[tIdx], tIdx })).filter((entry) => Boolean(entry.table));
  }, [hasNamedSheets, sheetTabs, resolvedActiveSheetName, tables]);

  const searchMatchCountByTab = useMemo(() => {
    const q = stepSearchQuery.trim().toLowerCase();
    const map = new Map<string, number>();
    if (!q) return map;
    sheetTabs.forEach((tab) => {
      let hits = 0;
      tab.indices.forEach((tIdx) => {
        const tbl = tables[tIdx];
        if (!tbl) return;
        if (tbl.title.toLowerCase().includes(q) || tbl.headers.some((h) => h.toLowerCase().includes(q))) {
          hits++;
        }
        tbl.rows.forEach((r) => {
          if (r.some((c) => (c ?? '').toLowerCase().includes(q))) hits++;
        });
      });
      map.set(tab.name, hits);
    });
    return map;
  }, [stepSearchQuery, sheetTabs, tables]);

  const handleAddExcelSheetTab = () => {
    if (isLocked) return;
    const baseTables = hasNamedSheets
      ? tables
      : tables.map((tbl) => ({
          ...tbl,
          sheetName: 'Onglet 1',
          sheetIndex: 0,
        }));
    const existingNames = new Set(baseTables.map((t) => (t.sheetName || '').trim().toLowerCase()));
    let idx = hasNamedSheets ? sheetTabs.length + 1 : 2;
    let candidate = `Onglet ${idx}`;
    while (existingNames.has(candidate.toLowerCase())) {
      idx += 1;
      candidate = `Onglet ${idx}`;
    }
    const newSheetIndex = hasNamedSheets ? sheetTabs.length : 1;
    const nowId = Date.now().toString(36);
    const metaTable: ParsedBaseTable = {
      id: `sheet-${nowId}-meta`,
      title: 'table 1 · Identification',
      sheetName: candidate,
      sheetIndex: newSheetIndex,
      headers: ['Rubrique', 'Description'],
      rows: [
        ['Etape de mission', candidate],
        ['Client / Exercice', session.client],
        ['Reference', formatPayload.reference],
      ],
    };
    const dataTable: ParsedBaseTable = {
      id: `sheet-${nowId}-data`,
      title: 'table 2 · Données',
      sheetName: candidate,
      sheetIndex: newSheetIndex,
      headers: ['no', 'Rubrique', 'Description', 'Observation'],
      rows: [['1', 'Élément principal', 'À compléter', '—']],
    };
    const nextTables = [...baseTables, metaTable, dataTable];
    setActiveSheetName(candidate);
    setViewMode('tables');
    persistTables(nextTables, `Onglet Excel « ${candidate} » ajouté`);
  };

  const handleAddTableToActiveSheet = () => {
    if (isLocked) return;
    const currentTabIndex = Math.max(
      0,
      sheetTabs.findIndex((t) => t.name === resolvedActiveSheetName)
    );
    const nextNum = visibleTableEntries.length + 1;
    const newTable: ParsedBaseTable = {
      id: `tbl-custom-${Date.now().toString(36)}`,
      title: `table ${nextNum}`,
      ...(hasNamedSheets ? { sheetName: resolvedActiveSheetName, sheetIndex: currentTabIndex } : {}),
      headers: ['no', 'Rubrique', 'Description', 'Statut'],
      rows: [['1', '—', '—', 'Actif']],
    };
    persistTables([...tables, newTable], `Nouvelle table ajoutée (${resolvedActiveSheetName || node.label})`);
  };

  const handleCommitRenameSheetTab = (oldName: string) => {
    const trimmed = sheetRenameDraft.trim();
    setRenamingSheetName(null);
    if (!trimmed || trimmed === oldName || isLocked) return;
    if (sheetTabs.some((t) => t.name.toLowerCase() === trimmed.toLowerCase() && t.name !== oldName)) {
      return;
    }
    const nextTables = tables.map((tbl) => {
      const sName = tbl.sheetName?.trim() || (hasNamedSheets ? 'Feuille 1' : oldName);
      if (sName === oldName) {
        return { ...tbl, sheetName: trimmed };
      }
      return tbl;
    });
    setActiveSheetName(trimmed);
    persistTables(nextTables, `Onglet renommé en « ${trimmed} »`);
  };

  const handleDeleteSheetTab = (targetName: string) => {
    if (isLocked || sheetTabs.length <= 1) return;
    const nextTables = tables.filter((tbl) => (tbl.sheetName?.trim() || 'Feuille 1') !== targetName);
    if (nextTables.length === 0) return;
    const remainingFirst = nextTables.find((t) => t.sheetName?.trim())?.sheetName?.trim() || '';
    if (resolvedActiveSheetName === targetName) {
      setActiveSheetName(remainingFirst);
    }
    persistTables(nextTables, `Onglet « ${targetName} » supprimé`);
  };

  const activeTheme = useMemo(() => getWorkflowTheme(activeThemeId), [activeThemeId]);
  const reportBrandRed = activeTheme.isLight ? '#8B0000' : activeTheme.tableHeadBg;
  const reportBrandDivider = activeTheme.isLight ? '#5C0A0A' : activeTheme.tableHeadDivider;
  const reportTintColBg = activeTheme.id === 'orange' ? '#FFF2E8' : activeTheme.id === 'rose' ? '#FDF0F6' : activeTheme.id === 'marron' ? '#F6EFEA' : '#F5E6EA';

  const resolvedDocument = useMemo(() => {
    const base = docData ?? initialDocument ?? buildDefaultMissionStepReportDocument(node, tables, session.client, wordBodyText);
    return syncDocumentWithTables(base, tables);
  }, [docData, initialDocument, node, tables, session.client, wordBodyText]);

  const paginatedPages = useMemo(() => paginateMissionStepDocument(resolvedDocument, tables), [resolvedDocument, tables]);

  const documentWordCount = useMemo(() => countWordsInDocument(resolvedDocument, tables), [resolvedDocument, tables]);

  const activeMenuTable = rowMenu ? tables[rowMenu.tIdx] : undefined;
  const activeMenuHeader = activeMenuTable && rowMenu ? (activeMenuTable.headers[rowMenu.cIdx] ?? activeMenuTable.headers[0] ?? 'Cellule') : 'Cellule';
  const activeMenuCellVal = activeMenuTable && rowMenu ? (activeMenuTable.rows[rowMenu.rIdx]?.[rowMenu.cIdx] ?? '') : '';

  const triggerShareFallback = () => {
    if (onShareStep) {
      onShareStep(node, tables);
      return;
    }
    void handleCopyText(tablesToMarkdown(tables), 'Tables copiées');
  };

  const triggerSendToChatFallback = () => {
    if (onSendStepToChat) {
      onSendStepToChat(node, tables);
      return;
    }
    void handleCopyText(tablesToMarkdown(tables), 'Markdown copié pour le chat');
  };

  useEffect(() => {
    const handleBaseMenuUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ table?: Element; source?: string }>).detail;
      if (!detail || detail.source !== 'menu' || !(detail.table instanceof HTMLTableElement)) return;
      if (!viewerRootRef.current || !viewerRootRef.current.contains(detail.table)) return;

      const rawIdx = detail.table.getAttribute('data-viewer-table-index');
      const tIdx = rawIdx !== null ? Number.parseInt(rawIdx, 10) : -1;
      const currentTables = tablesRef.current;
      if (Number.isNaN(tIdx) || tIdx < 0 || tIdx >= currentTables.length) return;

      const targetOriginal = currentTables[tIdx];
      const clone = detail.table.cloneNode(true) as HTMLTableElement;
      clone.querySelectorAll('[data-viewer-action-col="true"]').forEach((el) => el.remove());
      const parsed = extractParsedTableFromDomElement(clone, tIdx, targetOriginal.title);

      const mergedTable: ParsedBaseTable = {
        ...parsed,
        id: targetOriginal.id,
        ...(targetOriginal.sheetName !== undefined ? { sheetName: targetOriginal.sheetName } : {}),
        ...(targetOriginal.sheetIndex !== undefined ? { sheetIndex: targetOriginal.sheetIndex } : {}),
      };

      const nextTables = normalizeWorkflowBaseTables(currentTables.map((tbl, idx) => (idx === tIdx ? mergedTable : tbl)));
      setDomSyncKey((k) => k + 1);
      persistTables(nextTables, 'Table modifiée via Menu Table');
    };

    document.addEventListener('claraverse:table:updated', handleBaseMenuUpdated);
    return () => {
      document.removeEventListener('claraverse:table:updated', handleBaseMenuUpdated);
    };
  });

  return (
    <div ref={viewerRootRef} data-mission-doc-viewer='true' data-eaudit-ignore='true' aria-label={`Tables liées à l'étape : ${node.label}`} className={`flex min-h-0 min-w-0 flex-1 flex-col ${embeddedInChat ? 'bg-white' : 'border-b border-slate-700 bg-slate-950 lg:border-b-0'} ${flushTop ? 'p-0' : 'p-3 lg:p-4'}`}>
      <div className={`flex min-h-0 flex-1 flex-col overflow-hidden bg-white text-slate-900 ${flushTop ? 'rounded-none border-0 shadow-none' : 'rounded-lg border border-slate-700 shadow-lg'}`}>
        {/* Barre supérieure sobre 1 ligne : Titre + Menu & Recherche + Fermer */}
        <div className={`flex shrink-0 items-center justify-between gap-3 px-3.5 text-xs ${embeddedInChat ? 'border-b border-slate-200 bg-slate-50/90 text-slate-800 py-1.5' : `wf-step-topbar ${compactHeader ? 'py-2' : 'py-2.5'}`}`}>
          <div className='flex min-w-0 items-center gap-2'>
            <Table2 className={`h-4 w-4 shrink-0 ${embeddedInChat ? 'text-[#7A1C1C]' : 'opacity-90'}`} aria-hidden='true' />
            <div className='min-w-0'>
              {!embeddedInChat && (
                <div className='flex items-center gap-2'>
                  <span className='truncate font-semibold' title={node.label}>
                    {node.label}
                  </span>
                  {isLocked && <Lock className='h-3.5 w-3.5 shrink-0 text-amber-400' aria-label='Verrouillé' />}
                </div>
              )}
              <div className={`flex items-center gap-1.5 text-[10px] ${embeddedInChat ? 'text-slate-600' : 'wf-step-topbar-sub'}`}>
                <span className='truncate font-medium'>{formatPayload.phase}</span>
                {hasNamedSheets && sheetTabs.length > 1 && (
                  <>
                    <span aria-hidden='true'>·</span>
                    <span className='font-mono tabular-nums whitespace-nowrap'>{sheetTabs.length} onglet(s)</span>
                  </>
                )}
                <span aria-hidden='true'>·</span>
                <span className='font-mono tabular-nums whitespace-nowrap'>{tables.length} table(s)</span>
                <span aria-hidden='true'>·</span>
                <span className='font-mono whitespace-nowrap'>{formatPayload.reference}</span>
                {lastSyncNote && (
                  <>
                    <span aria-hidden='true'>·</span>
                    <span className={`truncate font-mono ${embeddedInChat ? 'text-emerald-700' : 'text-emerald-200'}`}>{lastSyncNote}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className='flex shrink-0 items-center gap-1.5'>
            <input ref={docInputRef} type='file' accept='.doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document' className='hidden' onChange={(e) => void handleDocFileChange(e)} />
            <input ref={reportDocInputRef} type='file' accept='.doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document' className='hidden' onChange={(e) => void handleReportDocFileChange(e)} />
            <input ref={excelInputRef} type='file' accept='.xlsx,.xls,.xlsm,.ods,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel' className='hidden' onChange={(e) => void handleExcelFileChange(e)} />
            <input ref={integraleInputRef} type='file' multiple accept='.doc,.docx,.xlsx,.xls,.xlsm,.ods,.csv,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel' className='hidden' onChange={(e) => void handleIntegraleFileChange(e)} />

            <button
              type='button'
              aria-expanded={showStepMenuRecherche}
              onClick={() => {
                setShowStepMenuRecherche((v) => !v);
                setOpenHeaderSubmenu(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${embeddedInChat ? (showStepMenuRecherche || stepSearchQuery.trim().length > 0 || editingEnabled || viewMode === 'document' ? 'border-[#7A1C1C]/40 bg-[#FAF1F0] text-[#7A1C1C]' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100') : showStepMenuRecherche || stepSearchQuery.trim().length > 0 || editingEnabled || viewMode === 'document' ? 'border-white/60 bg-white text-slate-900 shadow-xs' : 'wf-step-topbar-btn border-white/25'}`}
            >
              <Menu className='h-3.5 w-3.5 shrink-0' aria-hidden='true' />
              <span>Menu &amp; Recherche</span>
              {stepSearchQuery.trim().length > 0 && <span className='rounded bg-slate-900/10 px-1 font-mono text-[10px]'>filtre</span>}
              <ChevronDown className={`h-3 w-3 transition-transform ${showStepMenuRecherche ? 'rotate-180' : ''}`} aria-hidden='true' />
            </button>

            {!embeddedInChat && onClose && (
              <button type='button' onClick={onClose} aria-label="Fermer l'aperçu de l'étape de mission" className='wf-step-topbar-btn inline-flex h-7 w-7 items-center justify-center rounded-md cursor-pointer'>
                <X className='h-3.5 w-3.5' aria-hidden='true' />
              </button>
            )}
          </div>
        </div>

        {/* Section rétractable "Menu & Recherche" pour les boutons manuels et la recherche */}
        {showStepMenuRecherche && (
          <div ref={headerMenuWrapRef} className='relative z-30 shrink-0 space-y-2.5 border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-800'>
            {/* Ligne 1 : Recherche + Sélecteur Tables / Document Word */}
            <div className='flex flex-wrap items-center gap-2'>
              <div className='relative min-w-[210px] flex-1'>
                <Search className='pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400' aria-hidden='true' />
                <input type='text' value={stepSearchQuery} onChange={(e) => setStepSearchQuery(e.target.value)} placeholder='Rechercher une rubrique, valeur ou ligne dans cette étape...' aria-label="Rechercher dans les tables de l'étape" className='w-full rounded-md border border-slate-300 bg-white py-1.5 pr-7 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-2 focus:outline-blue-600' />
                {stepSearchQuery && (
                  <button type='button' onClick={() => setStepSearchQuery('')} aria-label='Effacer la recherche' className='absolute top-1/2 right-2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer'>
                    <X className='h-3.5 w-3.5' />
                  </button>
                )}
              </div>

              <div role='tablist' aria-label="Mode d'affichage de l'étape de mission" className='inline-flex items-center rounded-md border border-slate-300 bg-white p-0.5 shrink-0'>
                <button type='button' role='tab' aria-selected={viewMode === 'tables'} onClick={() => setViewMode('tables')} className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${viewMode === 'tables' ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'}`}>
                  <Table2 className='h-3 w-3' aria-hidden='true' />
                  <span>Tables</span>
                </button>
                <button type='button' role='tab' aria-selected={viewMode === 'document'} onClick={() => setViewMode('document')} className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${viewMode === 'document' ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'}`}>
                  <BookOpen className='h-3 w-3' aria-hidden='true' />
                  <span>Document Word ({paginatedPages.length}p.)</span>
                </button>
              </div>
            </div>

            {/* Ligne 2 : Actions manuelles regroupées */}
            <div className='flex flex-wrap items-center gap-1.5'>
              {!isLocked && (
                <div className='relative'>
                  <button type='button' disabled={importingDoc} aria-expanded={openHeaderSubmenu === 'import'} onClick={() => setOpenHeaderSubmenu((prev) => (prev === 'import' ? null : 'import'))} className='inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-medium text-sky-900 hover:bg-sky-100 disabled:opacity-60 whitespace-nowrap cursor-pointer'>
                    {importingDoc ? <Loader2 className='h-3 w-3 animate-spin' aria-hidden='true' /> : <FileUp className='h-3 w-3 text-sky-700' aria-hidden='true' />}
                    <span>{importingDoc ? 'Import en cours...' : 'Importer étape mission'}</span>
                    <ChevronDown className={`h-3 w-3 transition-transform ${openHeaderSubmenu === 'import' ? 'rotate-180' : ''}`} aria-hidden='true' />
                  </button>

                  {openHeaderSubmenu === 'import' && (
                    <div role='menu' aria-label="Sous-menu format d'import étape de mission" className='absolute left-0 top-full z-50 mt-1 w-72 rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-[11px] text-slate-100 shadow-2xl'>
                      <div className='px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400'>Sans [Modélisation design] (Standard)</div>
                      <button type='button' role='menuitem' onClick={() => triggerDocImportPicker('without-design')} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-slate-800 cursor-pointer'>
                        <FileText className='h-3.5 w-3.5 shrink-0 text-sky-400' aria-hidden='true' />
                        <span>Word · Tables (.doc / .docx)</span>
                      </button>
                      <button type='button' role='menuitem' onClick={() => triggerReportDocImportPicker('without-design')} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-slate-800 cursor-pointer'>
                        <BookOpen className='h-3.5 w-3.5 shrink-0 text-rose-400' aria-hidden='true' />
                        <span>Word · Rapport (.doc / .docx)</span>
                      </button>
                      <button type='button' role='menuitem' onClick={() => triggerExcelImportPicker('without-design')} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-slate-800 cursor-pointer'>
                        <FileSpreadsheet className='h-3.5 w-3.5 shrink-0 text-emerald-400' aria-hidden='true' />
                        <span>Excel (.xlsx / .xls)</span>
                      </button>
                      <button type='button' role='menuitem' onClick={() => triggerExcelImportPicker('without-design')} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-slate-800 cursor-pointer'>
                        <FileSpreadsheet className='h-3.5 w-3.5 shrink-0 text-emerald-300' aria-hidden='true' />
                        <span>Excel · Multi-onglets (.xlsx / .xls)</span>
                      </button>

                      <div className='my-1 border-t border-slate-800' />
                      <div className='px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-amber-300'>Avec [Modélisation design] (Multi-niveaux)</div>
                      <button type='button' role='menuitem' onClick={() => triggerDocImportPicker('with-design', selectedDesignPreset)} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-amber-100 hover:bg-slate-800 cursor-pointer'>
                        <FileText className='h-3.5 w-3.5 shrink-0 text-sky-300' aria-hidden='true' />
                        <span>Word · Tables + Design (.doc / .docx)</span>
                      </button>
                      <button type='button' role='menuitem' onClick={() => triggerReportDocImportPicker('with-design', selectedDesignPreset)} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-amber-100 hover:bg-slate-800 cursor-pointer'>
                        <BookOpen className='h-3.5 w-3.5 shrink-0 text-rose-300' aria-hidden='true' />
                        <span>Word · Rapport + Design (.doc / .docx)</span>
                      </button>
                      <button type='button' role='menuitem' onClick={() => triggerExcelImportPicker('with-design', selectedDesignPreset)} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-amber-100 hover:bg-slate-800 cursor-pointer'>
                        <FileSpreadsheet className='h-3.5 w-3.5 shrink-0 text-emerald-300' aria-hidden='true' />
                        <span>Excel + Design (.xlsx / .xls)</span>
                      </button>
                      <button type='button' role='menuitem' onClick={() => triggerExcelImportPicker('with-design', selectedDesignPreset)} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-amber-100 hover:bg-slate-800 cursor-pointer'>
                        <FileSpreadsheet className='h-3.5 w-3.5 shrink-0 text-teal-300' aria-hidden='true' />
                        <span>Excel · Multi-onglets + Design (.xlsx)</span>
                      </button>

                      <div className='my-1 border-t border-slate-800' />
                      <div className='px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-300'>Dossier complet (Accordéon)</div>
                      <button type='button' role='menuitem' onClick={triggerIntegraleImportPicker} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left font-semibold text-emerald-200 hover:bg-slate-800 cursor-pointer'>
                        <Layers className='h-3.5 w-3.5 shrink-0 text-emerald-400' aria-hidden='true' />
                        <span>Import étape mission intégrale</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className='relative'>
                <button type='button' disabled={tables.length === 0 || exportingExcel} aria-expanded={openHeaderSubmenu === 'export'} onClick={() => setOpenHeaderSubmenu((prev) => (prev === 'export' ? null : 'export'))} className='inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap cursor-pointer'>
                  {exportingExcel ? <Loader2 className='h-3 w-3 animate-spin' aria-hidden='true' /> : <FileDown className='h-3 w-3 text-slate-600' aria-hidden='true' />}
                  <span>Exporter étape mission</span>
                  <ChevronDown className={`h-3 w-3 transition-transform ${openHeaderSubmenu === 'export' ? 'rotate-180' : ''}`} aria-hidden='true' />
                </button>

                {openHeaderSubmenu === 'export' && (
                  <div role='menu' aria-label="Sous-menu format d'export étape de mission" className='absolute left-0 top-full z-50 mt-1 w-72 rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-[11px] text-slate-100 shadow-2xl'>
                    <div className='px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400'>Sans [Modélisation design] (Standard)</div>
                    <button type='button' role='menuitem' onClick={() => handleExportStepToDoc('without-design')} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-slate-800 cursor-pointer'>
                      <FileText className='h-3.5 w-3.5 shrink-0 text-sky-400' aria-hidden='true' />
                      <span>Word · Tables (.doc)</span>
                    </button>
                    <button type='button' role='menuitem' onClick={() => handleExportStepToDocReport('without-design')} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-slate-800 cursor-pointer'>
                      <BookOpen className='h-3.5 w-3.5 shrink-0 text-rose-400' aria-hidden='true' />
                      <span>Word · Rapport (.doc)</span>
                    </button>
                    <button type='button' role='menuitem' onClick={() => void handleExportStepToExcel('without-design')} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-slate-800 cursor-pointer'>
                      <FileSpreadsheet className='h-3.5 w-3.5 shrink-0 text-emerald-400' aria-hidden='true' />
                      <span>Excel (.xlsx)</span>
                    </button>
                    <button type='button' role='menuitem' onClick={() => void handleExportStepToExcel('without-design', selectedDesignPreset, true)} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-slate-800 cursor-pointer'>
                      <FileSpreadsheet className='h-3.5 w-3.5 shrink-0 text-emerald-300' aria-hidden='true' />
                      <span>Excel · Multi-onglets (.xlsx)</span>
                    </button>

                    <div className='my-1 border-t border-slate-800' />
                    <div className='px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-amber-300'>Avec [Modélisation design] (Multi-niveaux)</div>
                    <button type='button' role='menuitem' onClick={() => handleExportStepToDoc('with-design', selectedDesignPreset)} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-amber-100 hover:bg-slate-800 cursor-pointer'>
                      <FileText className='h-3.5 w-3.5 shrink-0 text-sky-300' aria-hidden='true' />
                      <span>Word · Tables + Design (.doc)</span>
                    </button>
                    <button type='button' role='menuitem' onClick={() => handleExportStepToDocReport('with-design', selectedDesignPreset)} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-amber-100 hover:bg-slate-800 cursor-pointer'>
                      <BookOpen className='h-3.5 w-3.5 shrink-0 text-rose-300' aria-hidden='true' />
                      <span>Word · Rapport + Design (.doc)</span>
                    </button>
                    <button type='button' role='menuitem' onClick={() => void handleExportStepToExcel('with-design', selectedDesignPreset)} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-amber-100 hover:bg-slate-800 cursor-pointer'>
                      <FileSpreadsheet className='h-3.5 w-3.5 shrink-0 text-emerald-300' aria-hidden='true' />
                      <span>Excel + Design (.xlsx)</span>
                    </button>
                    <button type='button' role='menuitem' onClick={() => void handleExportStepToExcel('with-design', selectedDesignPreset, true)} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-amber-100 hover:bg-slate-800 cursor-pointer'>
                      <FileSpreadsheet className='h-3.5 w-3.5 shrink-0 text-teal-300' aria-hidden='true' />
                      <span>Excel · Multi-onglets + Design (.xlsx)</span>
                    </button>
                    <div className='my-1 border-t border-slate-800' />
                    <div className='px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-300'>Dossier complet (Accordéon)</div>
                    <button type='button' role='menuitem' onClick={() => void handleExportMissionStepsIntegrale()} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left font-semibold text-emerald-200 hover:bg-slate-800 cursor-pointer'>
                      <Layers className='h-3.5 w-3.5 shrink-0 text-emerald-400' aria-hidden='true' />
                      <span>Export étape mission intégrale</span>
                    </button>
                  </div>
                )}
              </div>

              {!isLocked && (
                <div className='relative'>
                  <button type='button' aria-expanded={openHeaderSubmenu === 'modelisation-design'} onClick={() => setOpenHeaderSubmenu((prev) => (prev === 'modelisation-design' ? null : 'modelisation-design'))} className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${openN8nDesignPanel ? 'border-amber-500 bg-amber-100 text-amber-950' : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'}`}>
                    <Layers className='h-3 w-3 text-amber-700' aria-hidden='true' />
                    <span>[Modélisation design]</span>
                    <ChevronDown className='h-3 w-3 opacity-80' aria-hidden='true' />
                  </button>

                  {openHeaderSubmenu === 'modelisation-design' && (
                    <div role='menu' aria-label='Modes de Modélisation design' className='absolute left-0 top-full z-50 mt-1.5 w-64 rounded-xl border border-slate-700 bg-slate-900 p-1.5 text-xs text-slate-100 shadow-2xl'>
                      <div className='px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-amber-300'>Workflow n8n · Modélisation design</div>
                      {N8N_DESIGN_MODES.map((m) => {
                        const ModeIcon = m.id === 'auto' ? Wand2 : m.id === 'manuel' ? Pencil : m.id === 'intelligent' ? Sparkles : BookMarked;
                        return (
                          <button
                            key={m.id}
                            type='button'
                            role='menuitem'
                            onClick={() => {
                              handleOpenN8nDesignMode(m.id);
                              setShowStepMenuRecherche(false);
                            }}
                            className='flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-slate-100 hover:bg-slate-800 cursor-pointer'
                          >
                            <span className='flex items-center gap-2'>
                              <ModeIcon className='h-3.5 w-3.5 text-amber-400' aria-hidden='true' />
                              <span>{m.tag}</span>
                            </span>
                            <ChevronRight className='h-3 w-3 text-slate-400' aria-hidden='true' />
                          </button>
                        );
                      })}
                      <div className='my-1 border-t border-slate-800' />
                      <div className='px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-slate-400'>Blocs en cours ({contextMenuDesignBlocks.length})</div>
                      <div className='max-h-36 space-y-0.5 overflow-y-auto'>
                        {contextMenuDesignBlocks.map((blk, bIdx) => (
                          <button
                            key={blk.id}
                            type='button'
                            role='menuitem'
                            onClick={() => {
                              handleOpenN8nDesignMode(activeN8nDesignMode, bIdx);
                              setShowStepMenuRecherche(false);
                            }}
                            className='flex w-full items-center justify-between gap-2 rounded px-2.5 py-1 text-left text-[11px] text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer'
                          >
                            <span className='truncate'>{blk.title}</span>
                            <span className='shrink-0 text-[9px] text-amber-300'>{blk.colonnesCouvertes.length}c</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {!isLocked && (
                <>
                  <button type='button' onClick={() => requestDeleteMissionStep('single')} title='Supprimer étape de mission' className='inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-800 hover:bg-rose-100 whitespace-nowrap cursor-pointer'>
                    <Trash2 className='h-3 w-3 text-rose-600' aria-hidden='true' />
                    <span>Supprimer étape</span>
                  </button>
                  <button type='button' onClick={() => requestDeleteMissionStep('all')} title='Suppression intégrale des étapes mission (conserver uniquement la couverture)' className='inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-800 hover:bg-red-100 whitespace-nowrap cursor-pointer'>
                    <Trash2 className='h-3 w-3 text-red-600' aria-hidden='true' />
                    <span>Suppression intégrale</span>
                  </button>
                </>
              )}

              {!isLocked && (
                <button
                  type='button'
                  onClick={() => {
                    setEditingEnabled((prev) => !prev);
                    setShowStepMenuRecherche(false);
                  }}
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${editingEnabled ? 'border-amber-500 bg-amber-400 text-slate-950' : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'}`}
                >
                  <Pencil className='h-3 w-3' aria-hidden='true' />
                  <span>{editingEnabled ? 'Édition active' : 'Éditer cellules'}</span>
                </button>
              )}

              <button
                type='button'
                onClick={() => {
                  setShowStepMenuRecherche(false);
                  triggerShareFallback();
                }}
                className='inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 whitespace-nowrap cursor-pointer'
              >
                <Share2 className='h-3 w-3' aria-hidden='true' />
                <span>Partager</span>
              </button>

              {!hideSendToChat && (
                <button
                  type='button'
                  onClick={() => {
                    setShowStepMenuRecherche(false);
                    triggerSendToChatFallback();
                  }}
                  className='inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap cursor-pointer'
                >
                  <MessageSquarePlus className='h-3 w-3' aria-hidden='true' />
                  <span>Envoyer au chat</span>
                </button>
              )}

              {!isLocked && (
                <div className='inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white p-0.5'>
                  <button type='button' onClick={() => handleToggleDesignModeling(false)} className={`rounded px-2 py-0.5 text-[10px] font-medium transition-colors whitespace-nowrap cursor-pointer ${!stepHasAnyDesignModeling(tables) ? 'bg-slate-800 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
                    Standard
                  </button>
                  <button type='button' onClick={() => handleToggleDesignModeling(true, selectedDesignPreset)} className={`rounded px-2 py-0.5 text-[10px] font-medium transition-colors whitespace-nowrap cursor-pointer ${stepHasAnyDesignModeling(tables) ? 'bg-[#8B0000] text-white' : 'text-slate-700 hover:bg-rose-50'}`}>
                    Design
                  </button>
                  <select
                    aria-label='Modèle de [Modélisation design]'
                    value={selectedDesignPreset}
                    onChange={(e) => {
                      const nextPreset = e.target.value as DesignModelingPresetId;
                      setSelectedDesignPreset(nextPreset);
                      if (stepHasAnyDesignModeling(tables)) {
                        handleToggleDesignModeling(true, nextPreset);
                      }
                    }}
                    className='rounded border-0 bg-transparent px-1 py-0.5 text-[10px] font-medium text-slate-700 focus:outline-none cursor-pointer'
                  >
                    {DESIGN_MODELING_PRESETS.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.shortLabel}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {!isLocked && (
                <>
                  <button
                    type='button'
                    onClick={() => {
                      handleAddExcelSheetTab();
                      setShowStepMenuRecherche(false);
                    }}
                    title='Ajouter un onglet Excel multi-tables'
                    className='inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-900 hover:bg-emerald-100 whitespace-nowrap cursor-pointer'
                  >
                    <Plus className='h-3 w-3 text-emerald-700' aria-hidden='true' />
                    <span>Onglet Excel</span>
                  </button>
                  <button
                    type='button'
                    onClick={() => {
                      handleResetStepToDefault();
                      setShowStepMenuRecherche(false);
                    }}
                    title="Restaurer le modèle initial de l'étape"
                    className='inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap cursor-pointer'
                  >
                    <RotateCcw className='h-3 w-3' aria-hidden='true' />
                    <span>Réinitialiser</span>
                  </button>
                </>
              )}

              {viewMode === 'document' && !isLocked && (
                <div className='inline-flex items-center gap-1 border-l border-slate-300 pl-2'>
                  <button
                    type='button'
                    onClick={() => {
                      handleAddDocBlock('heading-1');
                      setShowStepMenuRecherche(false);
                    }}
                    className='inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap cursor-pointer'
                  >
                    <Heading1 className='h-3 w-3' style={{ color: reportBrandRed }} aria-hidden='true' />
                    <span>+ Titre</span>
                  </button>
                  <button
                    type='button'
                    onClick={() => {
                      handleAddDocBlock('paragraph');
                      setShowStepMenuRecherche(false);
                    }}
                    className='inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap cursor-pointer'
                  >
                    <Type className='h-3 w-3 text-slate-600' aria-hidden='true' />
                    <span>+ Paragraphe</span>
                  </button>
                  <button
                    type='button'
                    onClick={() => {
                      handleAddDocBlock('page-break');
                      setShowStepMenuRecherche(false);
                    }}
                    className='inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap cursor-pointer'
                  >
                    <SeparatorHorizontal className='h-3 w-3 text-slate-500' aria-hidden='true' />
                    <span>+ Saut de page</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {importError && (
          <div className='flex items-center justify-between gap-2 border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-800'>
            <span>{importError}</span>
            <button type='button' onClick={() => setImportError(null)} className='rounded px-1.5 py-0.5 text-[11px] font-medium text-red-700 hover:bg-red-100 cursor-pointer'>
              Fermer
            </button>
          </div>
        )}

        {/* Barre d'onglets Excel multi-onglets */}
        {viewMode === 'tables' && (hasNamedSheets || sheetTabs.length > 1) && (
          <div role='tablist' aria-label='Onglets du classeur Excel' className='flex shrink-0 items-end gap-1 overflow-x-auto border-b border-slate-300 bg-slate-100 px-3 pt-1.5 text-[11px]'>
            {sheetTabs.map((tab) => {
              const isActive = tab.name === resolvedActiveSheetName;
              const isRenaming = renamingSheetName === tab.name;
              const searchHits = searchMatchCountByTab.get(tab.name) ?? 0;

              return (
                <div key={tab.name} className={`group inline-flex shrink-0 items-center gap-1.5 rounded-t-md border px-2.5 py-1.5 transition-colors ${isActive ? 'relative -mb-px border-slate-300 border-t-2 border-b-[#F5F6F8] border-t-emerald-600 bg-[#F5F6F8] font-semibold text-slate-900 shadow-xs' : 'border-transparent bg-slate-200/75 text-slate-600 hover:bg-white/80 hover:text-slate-900'}`}>
                  <FileSpreadsheet className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-emerald-600' : 'text-slate-500'}`} aria-hidden='true' />
                  {isRenaming && !isLocked ? (
                    <input
                      type='text'
                      autoFocus
                      value={sheetRenameDraft}
                      onChange={(e) => setSheetRenameDraft(e.target.value)}
                      onBlur={() => handleCommitRenameSheetTab(tab.name)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleCommitRenameSheetTab(tab.name);
                        } else if (e.key === 'Escape') {
                          setRenamingSheetName(null);
                        }
                      }}
                      className='w-32 rounded border border-emerald-500 bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-900 focus:outline-none'
                    />
                  ) : (
                    <button
                      type='button'
                      role='tab'
                      aria-selected={isActive}
                      onClick={() => setActiveSheetName(tab.name)}
                      onDoubleClick={() => {
                        if (isLocked) return;
                        setRenamingSheetName(tab.name);
                        setSheetRenameDraft(tab.name);
                      }}
                      title={isLocked ? tab.name : `${tab.name} (${tab.indices.length} table(s)) · Double-clic pour renommer`}
                      className='inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer'
                    >
                      <span>{tab.name}</span>
                      <span className={`rounded px-1 py-0.5 font-mono text-[9.5px] tabular-nums ${isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-300/60 text-slate-700'}`}>{tab.indices.length}</span>
                      {searchHits > 0 && !isActive && <span className='rounded bg-amber-200 px-1 py-0.5 font-mono text-[9px] font-bold text-amber-900'>{searchHits}</span>}
                    </button>
                  )}
                  {!isLocked && sheetTabs.length > 1 && !isRenaming && (
                    <button
                      type='button'
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteSheetTab(tab.name);
                      }}
                      title={`Supprimer l'onglet ${tab.name}`}
                      aria-label={`Supprimer l'onglet ${tab.name}`}
                      className='ml-0.5 rounded p-0.5 text-slate-400 opacity-0 transition-opacity hover:bg-red-100 hover:text-red-700 group-hover:opacity-100 cursor-pointer'
                    >
                      <X className='h-3 w-3' aria-hidden='true' />
                    </button>
                  )}
                </div>
              );
            })}

            {!isLocked && (
              <div className='ml-1 flex shrink-0 items-center gap-1 pb-1'>
                <button type='button' onClick={handleAddExcelSheetTab} title='Ajouter un nouvel onglet Excel' className='inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[10.5px] font-medium text-emerald-700 hover:border-emerald-400 hover:bg-emerald-50 whitespace-nowrap cursor-pointer'>
                  <Plus className='h-3 w-3' aria-hidden='true' />
                  <span>Onglet</span>
                </button>
                <button type='button' onClick={handleAddTableToActiveSheet} title={`Ajouter une table dans l'onglet « ${resolvedActiveSheetName} »`} className='inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[10.5px] font-medium text-slate-700 hover:border-slate-400 hover:bg-slate-50 whitespace-nowrap cursor-pointer'>
                  <Plus className='h-3 w-3' aria-hidden='true' />
                  <span>Table</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Zone de contenu split : Tables / Document à gauche + Fenêtre [Modélisation design] à droite */}
        <div className='flex min-h-0 flex-1 overflow-hidden'>
          <div onScroll={() => rowMenu && setRowMenu(null)} className={`min-h-0 flex-1 overflow-y-auto ${viewMode === 'document' ? 'bg-[#DDE3EA]' : 'bg-[#F5F6F8]'} ${flushTop ? 'p-4 lg:p-5' : 'max-h-[52vh] min-h-[280px] p-4 lg:max-h-none lg:p-5'}`}>
            {viewMode === 'document' ? (
              <div className='mx-auto max-w-[850px] space-y-6 pb-8'>
                <div className='flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white/95 px-3.5 py-1.5 text-[11px] text-slate-700'>
                  <div className='flex flex-wrap items-center gap-2.5'>
                    <span className='inline-flex items-center gap-1.5 font-semibold text-slate-900'>
                      <BookOpen className='h-3.5 w-3.5' style={{ color: reportBrandRed }} aria-hidden='true' />
                      <span>Mode Page Word A4</span>
                    </span>
                    <span className='text-slate-300'>|</span>
                    <span className='tabular-nums'>
                      <strong className='text-slate-900'>{paginatedPages.length}</strong> page(s)
                    </span>
                    <span className='text-slate-300'>·</span>
                    <span className='tabular-nums'>
                      <strong className='text-slate-900'>{documentWordCount}</strong> mots
                    </span>
                    <span className='text-slate-300'>·</span>
                    <span className='tabular-nums'>
                      <strong className='text-slate-900'>{tables.length}</strong> tableau(x)
                    </span>
                    {resolvedDocument.sourceFileName && (
                      <>
                        <span className='text-slate-300'>·</span>
                        <span className='max-w-[200px] truncate text-[10px] font-medium text-rose-800'>{resolvedDocument.sourceFileName}</span>
                      </>
                    )}
                  </div>
                </div>

                {paginatedPages.map((page) => (
                  <article
                    key={page.pageNumber}
                    aria-label={`Page ${page.pageNumber} sur ${page.totalPages}`}
                    onContextMenu={(e) => {
                      if (e.defaultPrevented) return;
                      e.preventDefault();
                      e.stopPropagation();
                      openRowContextMenu(e.clientX, e.clientY, 0, 0, 0, true, e.target as Element);
                    }}
                    className='relative mx-auto flex min-h-[1040px] w-full max-w-[816px] flex-col justify-between border border-[#C8D0DC] bg-white px-8 py-8 text-slate-900 shadow-[0_6px_22px_rgba(15,23,42,0.16)] sm:px-[60px] sm:py-[50px]'
                  >
                    <span aria-hidden='true' className='pointer-events-none absolute left-5 top-5 h-3.5 w-3.5 border-b border-r border-slate-300 sm:left-[44px] sm:top-[36px]' />
                    <span aria-hidden='true' className='pointer-events-none absolute right-5 top-5 h-3.5 w-3.5 border-b border-l border-slate-300 sm:right-[44px] sm:top-[36px]' />
                    <span aria-hidden='true' className='pointer-events-none absolute bottom-5 left-5 h-3.5 w-3.5 border-r border-t border-slate-300 sm:bottom-[36px] sm:left-[44px]' />
                    <span aria-hidden='true' className='pointer-events-none absolute bottom-5 right-5 h-3.5 w-3.5 border-l border-t border-slate-300 sm:bottom-[36px] sm:right-[44px]' />

                    <div>
                      <header className='mb-5 border-b pb-1.5 text-[11px] font-normal' style={{ borderColor: reportBrandRed, color: reportBrandRed }}>
                        {editingEnabled && !isLocked ? (
                          <input
                            type='text'
                            defaultValue={resolvedDocument.headerText}
                            onBlur={(e) => {
                              if (e.target.value !== resolvedDocument.headerText) {
                                handleUpdateDocHeader(e.target.value);
                              }
                            }}
                            className='w-full bg-transparent text-[11px] focus:bg-rose-50/40 focus:outline-none'
                          />
                        ) : (
                          <span>{resolvedDocument.headerText}</span>
                        )}
                      </header>

                      <div className='space-y-3'>
                        {page.items.map((item) => {
                          const { block, resolvedTable, resolvedTableIndex } = item;

                          if (block.type === 'heading') {
                            const isH1 = block.level === 1;
                            const isH2 = block.level === 2;
                            return (
                              <div key={block.id} className='group relative'>
                                {editingEnabled && !isLocked ? (
                                  <div className='flex items-center gap-1.5'>
                                    <input
                                      type='text'
                                      defaultValue={block.text}
                                      onBlur={(e) => {
                                        if (e.target.value !== block.text) {
                                          handleUpdateDocBlockText(block.id, e.target.value);
                                        }
                                      }}
                                      style={{
                                        color: isH2 ? '#1E293B' : reportBrandRed,
                                        borderColor: isH1 ? reportBrandRed : undefined,
                                      }}
                                      className={`w-full bg-transparent focus:bg-slate-50 focus:outline-none ${isH1 ? 'border-b-2 pb-1.5 pt-2 text-[20px] font-bold tracking-tight' : isH2 ? 'pt-2.5 text-[15.5px] font-bold' : 'pt-1.5 text-[13.5px] font-bold'}`}
                                    />
                                    <button type='button' onClick={() => handleDeleteDocBlock(block.id)} title='Supprimer ce titre' className='rounded p-1 text-slate-400 opacity-0 transition-opacity hover:bg-red-50 hover:text-red-600 group-hover:opacity-100 cursor-pointer'>
                                      <Trash2 className='h-3.5 w-3.5' aria-hidden='true' />
                                    </button>
                                  </div>
                                ) : isH1 ? (
                                  <h1 className='border-b-2 pb-1.5 pt-2 text-[20px] font-bold tracking-tight' style={{ color: reportBrandRed, borderColor: reportBrandRed }}>
                                    {block.text}
                                  </h1>
                                ) : isH2 ? (
                                  <h2 className='pt-2.5 text-[15.5px] font-bold text-[#1E293B]'>{block.text}</h2>
                                ) : (
                                  <h3 className='pt-1.5 text-[13.5px] font-bold' style={{ color: reportBrandRed }}>
                                    {block.text}
                                  </h3>
                                )}
                              </div>
                            );
                          }

                          if (block.type === 'paragraph') {
                            return (
                              <div key={block.id} className='group relative'>
                                {editingEnabled && !isLocked ? (
                                  <div className='flex items-start gap-1.5'>
                                    <textarea
                                      rows={Math.max(2, Math.ceil((block.text?.length || 60) / 86))}
                                      defaultValue={block.text}
                                      onBlur={(e) => {
                                        if (e.target.value !== block.text) {
                                          handleUpdateDocBlockText(block.id, e.target.value);
                                        }
                                      }}
                                      className='w-full rounded border border-dashed border-slate-300 bg-slate-50/40 px-2 py-1 text-[13px] leading-[1.6] text-[#1E293B] focus:border-sky-500 focus:bg-white focus:outline-none'
                                    />
                                    <button type='button' onClick={() => handleDeleteDocBlock(block.id)} title='Supprimer ce paragraphe' className='mt-1 rounded p-1 text-slate-400 opacity-0 transition-opacity hover:bg-red-50 hover:text-red-600 group-hover:opacity-100 cursor-pointer'>
                                      <Trash2 className='h-3.5 w-3.5' aria-hidden='true' />
                                    </button>
                                  </div>
                                ) : block.listType === 'bullet' ? (
                                  <p className='pl-5 text-justify text-[13.5px] leading-[1.6] text-[#1E293B] -indent-3'>
                                    <span aria-hidden='true' className='mr-1.5 font-bold' style={{ color: reportBrandRed }}>
                                      •
                                    </span>
                                    {block.text}
                                  </p>
                                ) : (
                                  <p className='text-justify text-[13.5px] leading-[1.6] text-[#1E293B]'>{block.text}</p>
                                )}
                              </div>
                            );
                          }

                          if (block.type === 'table' && resolvedTable && resolvedTableIndex !== undefined) {
                            const tIdx = resolvedTableIndex;
                            const isRubriqueDescTable = resolvedTable.headers.length === 2 && resolvedTable.headers[0].trim().toLowerCase() === 'rubrique' && resolvedTable.headers[1].trim().toLowerCase() === 'description';
                            const useDesign = hasActiveDesignModeling(resolvedTable);
                            const effectiveHeaderRows = getEffectiveHeaderRows(resolvedTable, useDesign);
                            const isMultiLevelHeader = effectiveHeaderRows.length > 1;
                            const { spanMap, hiddenSet } = buildBodyMergeLookup(resolvedTable, useDesign);

                            return (
                              <div key={`${block.id}-${domSyncKey}`} className='my-3 overflow-x-auto'>
                                <table data-viewer-table-index={tIdx} className='w-full border-collapse border border-[#CBD5E1] text-left text-[12px]'>
                                  <thead>
                                    {effectiveHeaderRows.map((hRow, hrIdx) => (
                                      <tr
                                        key={hrIdx}
                                        className='divide-x font-semibold text-white'
                                        style={{
                                          backgroundColor: reportBrandRed,
                                          borderColor: reportBrandDivider,
                                        }}
                                      >
                                        {hRow.map((hCell, hcIdx) => {
                                          const cSpan = hCell.colSpan && hCell.colSpan > 1 ? hCell.colSpan : 1;
                                          const rSpan = hCell.rowSpan && hCell.rowSpan > 1 ? hCell.rowSpan : 1;
                                          return (
                                            <th
                                              key={`${hrIdx}-${hcIdx}-${hCell.colIndex}`}
                                              colSpan={cSpan > 1 ? cSpan : undefined}
                                              rowSpan={rSpan > 1 ? rSpan : undefined}
                                              style={{
                                                borderColor: reportBrandDivider,
                                                borderBottomWidth: '1px',
                                                borderBottomStyle: 'solid',
                                                backgroundColor: hCell.bgColor || reportBrandRed,
                                              }}
                                              className={`px-2.5 py-2 align-middle ${isRubriqueDescTable || isMultiLevelHeader || cSpan > 1 || rSpan > 1 ? 'text-center' : 'text-left'} ${isRubriqueDescTable && hCell.colIndex === 0 ? 'w-[28%] min-w-[140px]' : ''}`}
                                            >
                                              {hCell.label}
                                            </th>
                                          );
                                        })}
                                        {!isLocked && hrIdx === 0 && (
                                          <th data-viewer-action-col='true' rowSpan={effectiveHeaderRows.length > 1 ? effectiveHeaderRows.length : undefined} style={{ borderColor: reportBrandDivider }} className='w-[1%] whitespace-nowrap px-1.5 py-1 text-right align-middle font-normal'>
                                            <div className='inline-flex items-center gap-0.5'>
                                              <button type='button' onClick={() => handleInsertRowAt(tIdx, resolvedTable.rows.length)} title={`Ajouter une ligne dans ${resolvedTable.title}`} className='rounded bg-white/15 px-1.5 py-0.5 text-[10px] text-white hover:bg-white/25 cursor-pointer'>
                                                +
                                              </button>
                                              <button
                                                type='button'
                                                title={`Options de ${resolvedTable.title}`}
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  const rect = e.currentTarget.getBoundingClientRect();
                                                  openRowContextMenu(rect.right - 220, rect.bottom + 4, tIdx, Math.max(0, resolvedTable.rows.length - 1), 0, false, e.currentTarget);
                                                }}
                                                className='rounded p-0.5 text-white/90 hover:bg-white/20 cursor-pointer'
                                              >
                                                <MoreVertical className='h-3.5 w-3.5' aria-hidden='true' />
                                              </button>
                                            </div>
                                          </th>
                                        )}
                                      </tr>
                                    ))}
                                  </thead>
                                  <tbody className='divide-y divide-[#CBD5E1] bg-white text-[#1E293B]'>
                                    {resolvedTable.rows.map((row, rIdx) => (
                                      <tr
                                        key={rIdx}
                                        onContextMenu={(e) => {
                                          e.preventDefault();
                                          openRowContextMenu(e.clientX, e.clientY, tIdx, rIdx, 0, false, e.target as Element);
                                        }}
                                        className='divide-x divide-[#CBD5E1]'
                                      >
                                        {resolvedTable.headers.map((_, cIdx) => {
                                          const coordKey = `${rIdx}:${cIdx}`;
                                          if (hiddenSet.has(coordKey)) return null;
                                          const merge = spanMap.get(coordKey);
                                          const rSpan = merge && merge.rowSpan > 1 ? merge.rowSpan : 1;
                                          const cSpan = merge && merge.colSpan > 1 ? merge.colSpan : 1;

                                          const cellVal = row[cIdx] ?? '';
                                          const visualStyle = resolveCellVisualStyle(resolvedTable, rIdx, cIdx, cellVal, useDesign);
                                          const isCellEditing = editingCell?.tIdx === tIdx && editingCell?.rIdx === rIdx && editingCell?.cIdx === cIdx;
                                          const isRubriqueCol = isRubriqueDescTable && cIdx === 0;
                                          return (
                                            <td
                                              key={cIdx}
                                              rowSpan={rSpan > 1 ? rSpan : undefined}
                                              colSpan={cSpan > 1 ? cSpan : undefined}
                                              style={{
                                                backgroundColor: isCellEditing ? '#EAF4FF' : visualStyle?.bgColor || (isRubriqueCol ? reportTintColBg : '#FFFFFF'),
                                                color: visualStyle?.textColor || undefined,
                                              }}
                                              onContextMenu={(e) => {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                setSelectedCell({ tIdx, rIdx, cIdx });
                                                openRowContextMenu(e.clientX, e.clientY, tIdx, rIdx, cIdx, false, e.currentTarget);
                                              }}
                                              onClick={() => {
                                                setSelectedCell({ tIdx, rIdx, cIdx });
                                                if (editingEnabled && !isCellEditing && !isLocked) {
                                                  handleStartEditCell(tIdx, rIdx, cIdx, cellVal);
                                                }
                                              }}
                                              onDoubleClick={() => {
                                                setSelectedCell({ tIdx, rIdx, cIdx });
                                                if (!isLocked) {
                                                  handleStartEditCell(tIdx, rIdx, cIdx, cellVal);
                                                }
                                              }}
                                              className={`px-2.5 py-2 whitespace-pre-line leading-relaxed ${rSpan > 1 || visualStyle?.bgColor ? 'align-middle' : 'align-top'} ${visualStyle?.align === 'center' || rSpan > 1 ? 'text-center' : visualStyle?.align === 'right' ? 'text-right' : ''} ${visualStyle?.bold || isRubriqueCol || rSpan > 1 ? 'font-semibold' : ''} ${editingEnabled && !isLocked ? 'cursor-text' : ''}`}
                                            >
                                              {isCellEditing ? (
                                                <div className='flex flex-col gap-1 text-left'>
                                                  <textarea
                                                    rows={Math.min(5, Math.max(2, cellDraft.split('\n').length))}
                                                    autoFocus
                                                    value={cellDraft}
                                                    onChange={(e) => setCellDraft(e.target.value)}
                                                    onKeyDown={(e) => {
                                                      if (e.key === 'Enter' && !e.shiftKey) {
                                                        e.preventDefault();
                                                        handleCommitCell();
                                                      } else if (e.key === 'Escape') {
                                                        setEditingCell(null);
                                                      }
                                                    }}
                                                    className='w-full min-w-[160px] rounded border border-sky-600 bg-white px-2 py-1 text-xs text-slate-900 focus:outline-none'
                                                  />
                                                  <div className='flex items-center gap-1'>
                                                    <button
                                                      type='button'
                                                      onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleCommitCell();
                                                      }}
                                                      className='wf-brand-btn rounded px-2 py-0.5 text-[10px] font-medium cursor-pointer'
                                                    >
                                                      Valider
                                                    </button>
                                                    <button
                                                      type='button'
                                                      onClick={(e) => {
                                                        e.stopPropagation();
                                                        setEditingCell(null);
                                                      }}
                                                      className='rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] text-slate-600 cursor-pointer'
                                                    >
                                                      Annuler
                                                    </button>
                                                  </div>
                                                </div>
                                              ) : (
                                                cellVal || '—'
                                              )}
                                            </td>
                                          );
                                        })}
                                        {!isLocked && (
                                          <td data-viewer-action-col='true' className='w-[1%] whitespace-nowrap px-1 py-1.5 text-right align-top'>
                                            <button
                                              type='button'
                                              title='Menu contextuel de la ligne'
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                const rect = e.currentTarget.getBoundingClientRect();
                                                openRowContextMenu(rect.right - 220, rect.bottom + 4, tIdx, rIdx, 0, false, e.currentTarget);
                                              }}
                                              className='rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer'
                                            >
                                              <MoreVertical className='h-3.5 w-3.5' aria-hidden='true' />
                                            </button>
                                          </td>
                                        )}
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            );
                          }

                          return null;
                        })}
                      </div>
                    </div>

                    <footer className='mt-8 border-t border-slate-200/80 pt-3 text-center text-[11px] text-slate-400'>
                      {editingEnabled && !isLocked ? (
                        <div className='flex items-center justify-center gap-1.5'>
                          <input
                            type='text'
                            defaultValue={resolvedDocument.footerText}
                            onBlur={(e) => {
                              if (e.target.value !== resolvedDocument.footerText) {
                                handleUpdateDocFooter(e.target.value);
                              }
                            }}
                            className='w-full max-w-md bg-transparent text-center text-[11px] text-slate-500 focus:bg-slate-50 focus:outline-none'
                          />
                          <span className='shrink-0 font-medium text-slate-500'>
                            — Page {page.pageNumber} / {page.totalPages}
                          </span>
                        </div>
                      ) : (
                        <span>
                          {resolvedDocument.footerText} — Page {page.pageNumber} / {page.totalPages}
                        </span>
                      )}
                    </footer>
                  </article>
                ))}
              </div>
            ) : (
              <div className='space-y-5'>
                {visibleTableEntries.map(({ table, tIdx }) => {
                  const isRubriqueDescTable = table.headers.length === 2 && table.headers[0].trim().toLowerCase() === 'rubrique' && table.headers[1].trim().toLowerCase() === 'description';
                  const useDesign = hasActiveDesignModeling(table);
                  const effectiveHeaderRows = getEffectiveHeaderRows(table, useDesign);
                  const isMultiLevelHeader = effectiveHeaderRows.length > 1;
                  const { spanMap, hiddenSet } = buildBodyMergeLookup(table, useDesign);

                  return (
                    <div key={`${table.id}-${domSyncKey}`} className='overflow-hidden rounded-lg border border-slate-300/90 bg-white shadow-[0_6px_18px_-3px_rgba(15,23,42,0.22),0_3px_8px_-2px_rgba(15,23,42,0.14)]'>
                      <div className='overflow-x-auto'>
                        <table data-viewer-table-index={tIdx} className='w-full border-collapse text-left text-xs'>
                          <thead>
                            {effectiveHeaderRows.map((hRow, hrIdx) => (
                              <tr key={hrIdx} className='wf-table-head-row divide-x border-b border-white/25 text-[12px] font-semibold'>
                                {hRow.map((hCell, hcIdx) => {
                                  const cSpan = hCell.colSpan && hCell.colSpan > 1 ? hCell.colSpan : 1;
                                  const rSpan = hCell.rowSpan && hCell.rowSpan > 1 ? hCell.rowSpan : 1;
                                  return (
                                    <th key={`${hrIdx}-${hcIdx}-${hCell.colIndex}`} colSpan={cSpan > 1 ? cSpan : undefined} rowSpan={rSpan > 1 ? rSpan : undefined} style={hCell.bgColor ? { backgroundColor: hCell.bgColor } : undefined} className={`px-3 py-2 align-middle ${isMultiLevelHeader || cSpan > 1 || rSpan > 1 ? 'text-center' : 'text-left whitespace-nowrap'} ${isRubriqueDescTable && hCell.colIndex === 0 ? 'w-[28%] min-w-[140px] max-w-[230px]' : ''}`}>
                                      {hCell.label}
                                    </th>
                                  );
                                })}
                                {hrIdx === 0 && (
                                  <th data-viewer-action-col='true' rowSpan={effectiveHeaderRows.length > 1 ? effectiveHeaderRows.length : undefined} title={`${table.title} — Actions`} className='w-[1%] whitespace-nowrap px-2 py-1.5 text-right align-middle font-normal'>
                                    <div className='inline-flex items-center justify-end gap-1'>
                                      {!isLocked && (
                                        <button type='button' onClick={() => handleInsertRowAt(tIdx, table.rows.length)} title={`Ajouter une ligne dans ${table.title}`} className='wf-table-head-btn inline-flex items-center gap-0.5 rounded px-1.5 py-1 text-[10px] font-medium transition-colors cursor-pointer'>
                                          <Plus className='h-3 w-3' aria-hidden='true' />
                                          <span>Ligne</span>
                                        </button>
                                      )}
                                      <button
                                        type='button'
                                        title={`${table.title} — Menu contextuel du tableau`}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          const rect = e.currentTarget.getBoundingClientRect();
                                          openRowContextMenu(rect.right - 220, rect.bottom + 4, tIdx, Math.max(0, table.rows.length - 1), 0, false, e.currentTarget);
                                        }}
                                        className='wf-table-head-btn rounded p-1 transition-colors cursor-pointer'
                                      >
                                        <MoreVertical className='h-3.5 w-3.5' aria-hidden='true' />
                                      </button>
                                    </div>
                                  </th>
                                )}
                              </tr>
                            ))}
                          </thead>
                          <tbody className='divide-y divide-slate-200 bg-white text-slate-800'>
                            {table.rows
                              .map((row, rIdx) => ({ row, rIdx }))
                              .filter(({ row }) => {
                                const q = stepSearchQuery.trim().toLowerCase();
                                if (!q || hiddenSet.size > 0 || spanMap.size > 0) return true;
                                return row.some((c) => (c ?? '').toLowerCase().includes(q));
                              })
                              .map(({ row, rIdx }) => {
                                const q = stepSearchQuery.trim().toLowerCase();
                                const isSearchMatch = q.length > 0 && row.some((c) => (c ?? '').toLowerCase().includes(q));
                                const isNonSatRow = row.some((c) => c === 'Non-satisfaisant');
                                const isRowContextActive = rowMenu?.tIdx === tIdx && rowMenu?.rIdx === rIdx;
                                return (
                                  <tr
                                    key={rIdx}
                                    onContextMenu={(e) => {
                                      e.preventDefault();
                                      openRowContextMenu(e.clientX, e.clientY, tIdx, rIdx, 0, false, e.target as Element);
                                    }}
                                    className={`group divide-x divide-slate-200 ${isRowContextActive ? 'bg-sky-50/50' : isSearchMatch ? 'bg-amber-50/60' : isNonSatRow ? 'bg-red-50/50' : 'bg-white'}`}
                                  >
                                    {table.headers.map((header, cIdx) => {
                                      const coordKey = `${rIdx}:${cIdx}`;
                                      if (hiddenSet.has(coordKey)) return null;
                                      const merge = spanMap.get(coordKey);
                                      const rSpan = merge && merge.rowSpan > 1 ? merge.rowSpan : 1;
                                      const cSpan = merge && merge.colSpan > 1 ? merge.colSpan : 1;

                                      const cellVal = row[cIdx] ?? '';
                                      const visualStyle = resolveCellVisualStyle(table, rIdx, cIdx, cellVal, useDesign);
                                      const isCellEditing = editingCell?.tIdx === tIdx && editingCell?.rIdx === rIdx && editingCell?.cIdx === cIdx;
                                      const isCellSelected = selectedCell?.tIdx === tIdx && selectedCell?.rIdx === rIdx && selectedCell?.cIdx === cIdx;
                                      const isPos = (header === 'Conclusion' && cellVal === 'Satisfaisant') || (header.startsWith('CTR') && cellVal === '+');
                                      const isNeg = (header === 'Conclusion' && cellVal === 'Non-satisfaisant') || (header.startsWith('CTR') && cellVal === '-');
                                      const isNumeric = header === 'no' || header === 'N°' || header.includes('FCFA') || header === 'Ecart' || header.includes('(h)');

                                      return (
                                        <td
                                          key={cIdx}
                                          rowSpan={rSpan > 1 ? rSpan : undefined}
                                          colSpan={cSpan > 1 ? cSpan : undefined}
                                          style={
                                            visualStyle && !isCellEditing && !isCellSelected
                                              ? {
                                                  backgroundColor: visualStyle.bgColor,
                                                  color: visualStyle.textColor,
                                                }
                                              : undefined
                                          }
                                          onContextMenu={(e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            setSelectedCell({ tIdx, rIdx, cIdx });
                                            openRowContextMenu(e.clientX, e.clientY, tIdx, rIdx, cIdx, false, e.currentTarget);
                                          }}
                                          onClick={() => {
                                            setSelectedCell({ tIdx, rIdx, cIdx });
                                            if (editingEnabled && !isCellEditing && !isLocked) {
                                              handleStartEditCell(tIdx, rIdx, cIdx, cellVal);
                                            }
                                          }}
                                          onDoubleClick={() => {
                                            setSelectedCell({ tIdx, rIdx, cIdx });
                                            if (!isLocked) {
                                              handleStartEditCell(tIdx, rIdx, cIdx, cellVal);
                                            }
                                          }}
                                          title={isLocked ? 'Clic droit pour copier' : 'Double-clic pour modifier · Clic droit pour menu contextuel'}
                                          className={`px-3 py-2.5 whitespace-pre-line leading-relaxed transition-colors ${rSpan > 1 || visualStyle?.bgColor ? 'align-middle' : 'align-top'} ${visualStyle?.align === 'center' || rSpan > 1 ? 'text-center' : visualStyle?.align === 'right' ? 'text-right' : ''} ${isNumeric ? 'font-mono tabular-nums' : ''} ${visualStyle?.bold || rSpan > 1 ? 'font-bold' : isRubriqueDescTable && cIdx === 0 ? 'font-medium text-slate-700' : ''} ${!visualStyle?.textColor && isNeg ? 'font-semibold text-red-700' : !visualStyle?.textColor && isPos ? 'font-semibold text-emerald-700' : ''} ${isCellSelected || isCellEditing ? 'bg-[#EAF4FF] ring-1 ring-inset ring-sky-500' : !visualStyle?.bgColor ? 'hover:bg-sky-50/75' : ''} ${editingEnabled && !isLocked ? 'cursor-text' : ''}`}
                                        >
                                          {isCellEditing ? (
                                            <div className='flex flex-col gap-1 text-left'>
                                              <textarea
                                                rows={Math.min(5, Math.max(2, cellDraft.split('\n').length))}
                                                autoFocus
                                                value={cellDraft}
                                                onChange={(e) => setCellDraft(e.target.value)}
                                                onKeyDown={(e) => {
                                                  if (e.key === 'Enter' && !e.shiftKey) {
                                                    e.preventDefault();
                                                    handleCommitCell();
                                                  } else if (e.key === 'Escape') {
                                                    setEditingCell(null);
                                                  }
                                                }}
                                                className='w-full min-w-[160px] rounded border border-sky-600 bg-white px-2 py-1 text-xs text-slate-900 focus:outline-none'
                                              />
                                              <div className='flex items-center gap-1'>
                                                <button
                                                  type='button'
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleCommitCell();
                                                  }}
                                                  className='wf-brand-btn rounded px-2 py-0.5 text-[10px] font-medium cursor-pointer'
                                                >
                                                  Valider
                                                </button>
                                                <button
                                                  type='button'
                                                  onClick={(e) => {
                                                    e.stopPropagation();
                                                    setEditingCell(null);
                                                  }}
                                                  className='rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] text-slate-600 cursor-pointer'
                                                >
                                                  Annuler
                                                </button>
                                              </div>
                                            </div>
                                          ) : (
                                            cellVal || '—'
                                          )}
                                        </td>
                                      );
                                    })}
                                    <td data-viewer-action-col='true' className='w-[1%] whitespace-nowrap px-1.5 py-2 text-right align-top'>
                                      <button
                                        type='button'
                                        title='Menu contextuel de la ligne'
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          const rect = e.currentTarget.getBoundingClientRect();
                                          openRowContextMenu(rect.right - 220, rect.bottom + 4, tIdx, rIdx, 0, false, e.currentTarget);
                                        }}
                                        className='rounded p-1 text-slate-400 opacity-65 transition-opacity hover:bg-slate-100 hover:text-slate-800 group-hover:opacity-100 cursor-pointer'
                                      >
                                        <MoreVertical className='h-3.5 w-3.5' aria-hidden='true' />
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          {openN8nDesignPanel && <ModelisationDesignPanel node={node} tables={tables} session={session} initialMode={activeN8nDesignMode} modeNonce={n8nPanelNonce} initialFocusBlockIndex={n8nFocusBlockIndex} isLocked={isLocked} onTablesReplaced={handleN8nTablesReplaced} onClose={() => setOpenN8nDesignPanel(false)} />}
        </div>
      </div>

      {/* Menu contextuel clic droit / ⋮ sur cellule, ligne ou page document */}
      {rowMenu && (activeMenuTable || rowMenu.isDocPage) && (
        <div ref={rowMenuRef} role='menu' aria-label='Menu contextuel de la table' style={{ left: `${rowMenu.x}px`, top: `${rowMenu.y}px` }} onClick={(e) => e.stopPropagation()} className='fixed z-[95] w-[272px] rounded-xl border border-slate-700 bg-slate-900 p-1.5 text-xs text-slate-100 shadow-2xl'>
          <div className='flex items-center justify-between gap-2 border-b border-slate-800 px-2.5 py-1.5'>
            <div className='min-w-0 flex-1'>
              <div className='truncate font-semibold text-white'>{rowMenu.isDocPage ? `Document Word · ${node.label}` : `${activeMenuTable?.title || 'Table'} · Ligne ${rowMenu.rIdx + 1}`}</div>
              <div className='truncate text-[10px] text-slate-400'>{rowMenu.isDocPage ? `${paginatedPages.length} page(s) · ${documentWordCount} mots` : `Colonne : ${activeMenuHeader}`}</div>
            </div>
            <button type='button' onClick={handleSwitchToBaseMenu} title='Basculer vers le menu contextuel de base (Menu Table)' className='inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-600 bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300 transition-colors hover:border-slate-500 hover:bg-slate-700 cursor-pointer'>
              <ArrowLeftRight className='h-3 w-3' aria-hidden='true' />
              <span>Switch menu</span>
            </button>
          </div>

          <div className='py-1 space-y-0.5'>
            {rowMenu.isDocPage && !isLocked && (
              <>
                <button
                  type='button'
                  role='menuitem'
                  onClick={() => {
                    handleAddDocBlock('heading-1');
                    setRowMenu(null);
                  }}
                  className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-slate-800 cursor-pointer'
                >
                  <Heading1 className='h-3.5 w-3.5 text-rose-400' aria-hidden='true' />
                  <span>+ Ajouter un titre</span>
                </button>
                <button
                  type='button'
                  role='menuitem'
                  onClick={() => {
                    handleAddDocBlock('paragraph');
                    setRowMenu(null);
                  }}
                  className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-slate-800 cursor-pointer'
                >
                  <Type className='h-3.5 w-3.5 text-sky-400' aria-hidden='true' />
                  <span>+ Ajouter un paragraphe</span>
                </button>
                <button
                  type='button'
                  role='menuitem'
                  onClick={() => {
                    handleAddDocBlock('page-break');
                    setRowMenu(null);
                  }}
                  className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-slate-800 cursor-pointer'
                >
                  <SeparatorHorizontal className='h-3.5 w-3.5 text-amber-400' aria-hidden='true' />
                  <span>+ Insérer un saut de page</span>
                </button>
                <button
                  type='button'
                  role='menuitem'
                  onClick={() => {
                    setEditingEnabled((prev) => !prev);
                    setRowMenu(null);
                  }}
                  className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-slate-800 cursor-pointer'
                >
                  <Check className='h-3.5 w-3.5 text-emerald-400' aria-hidden='true' />
                  <span>{editingEnabled ? "Quitter l'édition rapide" : "Activer l'édition rapide"}</span>
                </button>
              </>
            )}

            {!rowMenu.isDocPage && activeMenuTable && (
              <>
                {!isLocked && (
                  <>
                    <button
                      type='button'
                      role='menuitem'
                      onClick={() => {
                        setEditingEnabled(true);
                        handleStartEditCell(rowMenu.tIdx, rowMenu.rIdx, rowMenu.cIdx, activeMenuCellVal);
                        setRowMenu(null);
                      }}
                      className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-slate-800 cursor-pointer'
                    >
                      <Pencil className='h-3.5 w-3.5 text-amber-400' aria-hidden='true' />
                      <span>Modifier « {activeMenuHeader} »</span>
                    </button>
                    <button
                      type='button'
                      role='menuitem'
                      onClick={() => {
                        setEditingEnabled((prev) => !prev);
                        setRowMenu(null);
                      }}
                      className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-slate-800 cursor-pointer'
                    >
                      <Check className='h-3.5 w-3.5 text-sky-400' aria-hidden='true' />
                      <span>{editingEnabled ? "Quitter l'édition rapide" : "Activer l'édition rapide"}</span>
                    </button>

                    <div className='my-1 border-t border-slate-800' />
                    <button type='button' role='menuitem' onClick={() => handleInsertRowAt(rowMenu.tIdx, rowMenu.rIdx)} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-slate-800 cursor-pointer'>
                      <ArrowUp className='h-3.5 w-3.5 text-emerald-400' aria-hidden='true' />
                      <span>Insérer une ligne au-dessus</span>
                    </button>
                    <button type='button' role='menuitem' onClick={() => handleInsertRowAt(rowMenu.tIdx, rowMenu.rIdx + 1)} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-slate-800 cursor-pointer'>
                      <ArrowDown className='h-3.5 w-3.5 text-emerald-400' aria-hidden='true' />
                      <span>Insérer une ligne en dessous</span>
                    </button>
                    <button type='button' role='menuitem' onClick={() => handleDuplicateRow(rowMenu.tIdx, rowMenu.rIdx)} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-slate-800 cursor-pointer'>
                      <Copy className='h-3.5 w-3.5 text-violet-400' aria-hidden='true' />
                      <span>Dupliquer cette ligne</span>
                    </button>
                    <button type='button' role='menuitem' onClick={() => handleClearRow(rowMenu.tIdx, rowMenu.rIdx)} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-amber-200 hover:bg-slate-800 cursor-pointer'>
                      <Eraser className='h-3.5 w-3.5 text-amber-400' aria-hidden='true' />
                      <span>Vider cette ligne</span>
                    </button>
                    <button type='button' role='menuitem' disabled={activeMenuTable.rows.length <= 1} onClick={() => handleDeleteRow(rowMenu.tIdx, rowMenu.rIdx)} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-red-300 hover:bg-red-950/60 disabled:opacity-40 cursor-pointer'>
                      <Trash2 className='h-3.5 w-3.5 text-red-400' aria-hidden='true' />
                      <span>Supprimer cette ligne</span>
                    </button>
                  </>
                )}

                <div className='my-1 border-t border-slate-800' />
                <button type='button' role='menuitem' onClick={() => void handleCopyText(activeMenuCellVal || '—', 'Cellule copiée')} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-slate-200 hover:bg-slate-800 cursor-pointer'>
                  <Copy className='h-3.5 w-3.5 text-slate-400' aria-hidden='true' />
                  <span>Copier cette cellule</span>
                </button>
                <button
                  type='button'
                  role='menuitem'
                  onClick={() => {
                    const rowCells = activeMenuTable.rows[rowMenu.rIdx] || [];
                    void handleCopyText(rowCells.join(' | '), 'Ligne copiée');
                  }}
                  className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-slate-200 hover:bg-slate-800 cursor-pointer'
                >
                  <Copy className='h-3.5 w-3.5 text-slate-400' aria-hidden='true' />
                  <span>Copier toute la ligne</span>
                </button>
                <button type='button' role='menuitem' onClick={() => void handleCopyText(tablesToMarkdown([activeMenuTable]), 'Tableau Markdown copié')} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-slate-200 hover:bg-slate-800 cursor-pointer'>
                  <Table2 className='h-3.5 w-3.5 text-sky-400' aria-hidden='true' />
                  <span>Copier la table (Markdown)</span>
                </button>
              </>
            )}

            {!isLocked && (
              <>
                <div className='my-1 border-t border-slate-800' />
                <div>
                  <button type='button' role='menuitem' aria-expanded={openRowSubmenu === 'modelisation-design'} onClick={() => setOpenRowSubmenu((prev) => (prev === 'modelisation-design' ? null : 'modelisation-design'))} className='flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-amber-300 hover:bg-slate-800 cursor-pointer'>
                    <span className='flex items-center gap-2'>
                      <Layers className='h-3.5 w-3.5 text-amber-400' aria-hidden='true' />
                      <span>[Modélisation design]</span>
                    </span>
                    <ChevronRight className={`h-3.5 w-3.5 text-slate-400 transition-transform ${openRowSubmenu === 'modelisation-design' ? 'rotate-90' : ''}`} aria-hidden='true' />
                  </button>
                  {openRowSubmenu === 'modelisation-design' && (
                    <div role='menu' aria-label='Sous-menu Modélisation design' className='mx-1.5 my-1 space-y-0.5 rounded-lg border border-slate-800 bg-slate-950 p-1'>
                      <div className='px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-amber-300'>Modes Workflow n8n</div>
                      {N8N_DESIGN_MODES.map((m) => {
                        const ModeIcon = m.id === 'auto' ? Wand2 : m.id === 'manuel' ? Pencil : m.id === 'intelligent' ? Sparkles : BookMarked;
                        return (
                          <button key={m.id} type='button' role='menuitem' onClick={() => handleOpenN8nDesignMode(m.id)} className='flex w-full items-center justify-between gap-2 rounded px-2 py-1 text-left text-[11px] text-amber-100 hover:bg-slate-800 cursor-pointer'>
                            <span className='flex items-center gap-2'>
                              <ModeIcon className='h-3 w-3 text-amber-400' aria-hidden='true' />
                              <span>{m.tag}</span>
                            </span>
                            <ChevronRight className='h-3 w-3 text-slate-500' aria-hidden='true' />
                          </button>
                        );
                      })}
                      <div className='my-0.5 border-t border-slate-800' />
                      <div className='px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-slate-400'>Détail des blocs ({contextMenuDesignBlocks.length})</div>
                      {contextMenuDesignBlocks.map((blk, bIdx) => (
                        <button key={blk.id} type='button' role='menuitem' onClick={() => handleOpenN8nDesignMode(activeN8nDesignMode, bIdx)} className='flex w-full items-center justify-between gap-2 rounded px-2 py-1 text-left text-[10px] text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer'>
                          <span className='truncate'>{blk.title}</span>
                          <span className='shrink-0 text-[9px] text-amber-300'>{blk.colonnesCouvertes.length}c</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className='my-1 border-t border-slate-800' />
                <div>
                  <button type='button' role='menuitem' aria-expanded={openRowSubmenu === 'import'} onClick={() => setOpenRowSubmenu((prev) => (prev === 'import' ? null : 'import'))} className='flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sky-300 hover:bg-slate-800 cursor-pointer'>
                    <span className='flex items-center gap-2'>
                      <FileUp className='h-3.5 w-3.5 text-sky-400' aria-hidden='true' />
                      <span>Importer étape mission</span>
                    </span>
                    <ChevronRight className={`h-3.5 w-3.5 text-slate-400 transition-transform ${openRowSubmenu === 'import' ? 'rotate-90' : ''}`} aria-hidden='true' />
                  </button>
                  {openRowSubmenu === 'import' && (
                    <div role='menu' aria-label="Formats d'import" className='mx-1.5 my-1 space-y-0.5 rounded-lg border border-slate-800 bg-slate-950 p-1'>
                      <div className='px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-slate-400'>Standard</div>
                      <button type='button' role='menuitem' onClick={() => triggerDocImportPicker('without-design')} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer'>
                        <FileText className='h-3.5 w-3.5 text-sky-400' aria-hidden='true' />
                        <span>Word · Tables (.doc / .docx)</span>
                      </button>
                      <button type='button' role='menuitem' onClick={() => triggerReportDocImportPicker('without-design')} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer'>
                        <BookOpen className='h-3.5 w-3.5 text-rose-400' aria-hidden='true' />
                        <span>Word · Rapport (.doc / .docx)</span>
                      </button>
                      <button type='button' role='menuitem' onClick={() => triggerExcelImportPicker('without-design')} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer'>
                        <FileSpreadsheet className='h-3.5 w-3.5 text-emerald-400' aria-hidden='true' />
                        <span>Excel (.xlsx / .xls)</span>
                      </button>
                      <button type='button' role='menuitem' onClick={() => triggerExcelImportPicker('without-design')} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer'>
                        <FileSpreadsheet className='h-3.5 w-3.5 text-emerald-300' aria-hidden='true' />
                        <span>Excel · Multi-onglets (.xlsx / .xls)</span>
                      </button>
                      <div className='my-0.5 border-t border-slate-800' />
                      <div className='px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-amber-300'>Avec [Modélisation design]</div>
                      <button type='button' role='menuitem' onClick={() => triggerDocImportPicker('with-design', selectedDesignPreset)} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-amber-100 hover:bg-slate-800 cursor-pointer'>
                        <FileText className='h-3.5 w-3.5 text-sky-300' aria-hidden='true' />
                        <span>Word · Tables + Design</span>
                      </button>
                      <button type='button' role='menuitem' onClick={() => triggerReportDocImportPicker('with-design', selectedDesignPreset)} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-amber-100 hover:bg-slate-800 cursor-pointer'>
                        <BookOpen className='h-3.5 w-3.5 text-rose-300' aria-hidden='true' />
                        <span>Word · Rapport + Design</span>
                      </button>
                      <button type='button' role='menuitem' onClick={() => triggerExcelImportPicker('with-design', selectedDesignPreset)} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-amber-100 hover:bg-slate-800 cursor-pointer'>
                        <FileSpreadsheet className='h-3.5 w-3.5 text-emerald-300' aria-hidden='true' />
                        <span>Excel + Design (.xlsx)</span>
                      </button>
                      <button type='button' role='menuitem' onClick={() => triggerExcelImportPicker('with-design', selectedDesignPreset)} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-amber-100 hover:bg-slate-800 cursor-pointer'>
                        <FileSpreadsheet className='h-3.5 w-3.5 text-teal-300' aria-hidden='true' />
                        <span>Excel · Multi-onglets + Design</span>
                      </button>
                      <div className='my-0.5 border-t border-slate-800' />
                      <div className='px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-emerald-300'>Dossier complet (Accordéon)</div>
                      <button type='button' role='menuitem' onClick={triggerIntegraleImportPicker} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] font-semibold text-emerald-200 hover:bg-slate-800 cursor-pointer'>
                        <Layers className='h-3.5 w-3.5 text-emerald-400' aria-hidden='true' />
                        <span>Import étape mission intégrale</span>
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <button type='button' role='menuitem' aria-expanded={openRowSubmenu === 'export'} onClick={() => setOpenRowSubmenu((prev) => (prev === 'export' ? null : 'export'))} className='flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-rose-300 hover:bg-slate-800 cursor-pointer'>
                    <span className='flex items-center gap-2'>
                      <FileDown className='h-3.5 w-3.5 text-rose-400' aria-hidden='true' />
                      <span>Exporter étape mission</span>
                    </span>
                    <ChevronRight className={`h-3.5 w-3.5 text-slate-400 transition-transform ${openRowSubmenu === 'export' ? 'rotate-90' : ''}`} aria-hidden='true' />
                  </button>
                  {openRowSubmenu === 'export' && (
                    <div role='menu' aria-label="Formats d'export" className='mx-1.5 my-1 space-y-0.5 rounded-lg border border-slate-800 bg-slate-950 p-1'>
                      <div className='px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-slate-400'>Standard</div>
                      <button type='button' role='menuitem' onClick={() => handleExportStepToDoc('without-design')} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer'>
                        <FileText className='h-3.5 w-3.5 text-sky-400' aria-hidden='true' />
                        <span>Word · Tables (.doc)</span>
                      </button>
                      <button type='button' role='menuitem' onClick={() => handleExportStepToDocReport('without-design')} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer'>
                        <BookOpen className='h-3.5 w-3.5 text-rose-400' aria-hidden='true' />
                        <span>Word · Rapport (.doc)</span>
                      </button>
                      <button type='button' role='menuitem' onClick={() => void handleExportStepToExcel('without-design')} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer'>
                        <FileSpreadsheet className='h-3.5 w-3.5 text-emerald-400' aria-hidden='true' />
                        <span>Excel (.xlsx)</span>
                      </button>
                      <button type='button' role='menuitem' onClick={() => void handleExportStepToExcel('without-design', selectedDesignPreset, true)} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer'>
                        <FileSpreadsheet className='h-3.5 w-3.5 text-emerald-300' aria-hidden='true' />
                        <span>Excel · Multi-onglets (.xlsx)</span>
                      </button>
                      <div className='my-0.5 border-t border-slate-800' />
                      <div className='px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-amber-300'>Avec [Modélisation design]</div>
                      <button type='button' role='menuitem' onClick={() => handleExportStepToDoc('with-design', selectedDesignPreset)} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-amber-100 hover:bg-slate-800 cursor-pointer'>
                        <FileText className='h-3.5 w-3.5 text-sky-300' aria-hidden='true' />
                        <span>Word · Tables + Design</span>
                      </button>
                      <button type='button' role='menuitem' onClick={() => handleExportStepToDocReport('with-design', selectedDesignPreset)} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-amber-100 hover:bg-slate-800 cursor-pointer'>
                        <BookOpen className='h-3.5 w-3.5 text-rose-300' aria-hidden='true' />
                        <span>Word · Rapport + Design</span>
                      </button>
                      <button type='button' role='menuitem' onClick={() => void handleExportStepToExcel('with-design', selectedDesignPreset)} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-amber-100 hover:bg-slate-800 cursor-pointer'>
                        <FileSpreadsheet className='h-3.5 w-3.5 text-emerald-300' aria-hidden='true' />
                        <span>Excel + Design (.xlsx)</span>
                      </button>
                      <button type='button' role='menuitem' onClick={() => void handleExportStepToExcel('with-design', selectedDesignPreset, true)} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-amber-100 hover:bg-slate-800 cursor-pointer'>
                        <FileSpreadsheet className='h-3.5 w-3.5 text-teal-300' aria-hidden='true' />
                        <span>Excel · Multi-onglets + Design</span>
                      </button>
                      <div className='my-0.5 border-t border-slate-800' />
                      <div className='px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-emerald-300'>Dossier complet (Accordéon)</div>
                      <button type='button' role='menuitem' onClick={() => void handleExportMissionStepsIntegrale()} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] font-semibold text-emerald-200 hover:bg-slate-800 cursor-pointer'>
                        <Layers className='h-3.5 w-3.5 text-emerald-400' aria-hidden='true' />
                        <span>Export étape mission intégrale</span>
                      </button>
                    </div>
                  )}
                </div>

                <button type='button' role='menuitem' onClick={handleResetStepToDefault} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-slate-300 hover:bg-slate-800 cursor-pointer'>
                  <RotateCcw className='h-3.5 w-3.5 text-slate-400' aria-hidden='true' />
                  <span>Réinitialiser le modèle</span>
                </button>
                <div className='my-1 border-t border-slate-800' />
                <button type='button' role='menuitem' onClick={() => requestDeleteMissionStep('single')} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-rose-300 hover:bg-red-950/60 cursor-pointer'>
                  <Trash2 className='h-3.5 w-3.5 text-rose-400' aria-hidden='true' />
                  <span>Supprimer étape de mission</span>
                </button>
                <button type='button' role='menuitem' onClick={() => requestDeleteMissionStep('all')} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-red-300 hover:bg-red-950/60 cursor-pointer'>
                  <Trash2 className='h-3.5 w-3.5 text-red-400' aria-hidden='true' />
                  <span>Suppression intégrale des étapes mission</span>
                </button>
              </>
            )}
            {isLocked && (
              <>
                <div className='my-1 border-t border-slate-800' />
                <div>
                  <button type='button' role='menuitem' aria-expanded={openRowSubmenu === 'export'} onClick={() => setOpenRowSubmenu((prev) => (prev === 'export' ? null : 'export'))} className='flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-rose-300 hover:bg-slate-800 cursor-pointer'>
                    <span className='flex items-center gap-2'>
                      <FileDown className='h-3.5 w-3.5 text-rose-400' aria-hidden='true' />
                      <span>Exporter étape mission</span>
                    </span>
                    <ChevronRight className={`h-3.5 w-3.5 text-slate-400 transition-transform ${openRowSubmenu === 'export' ? 'rotate-90' : ''}`} aria-hidden='true' />
                  </button>
                  {openRowSubmenu === 'export' && (
                    <div role='menu' aria-label="Formats d'export" className='mx-1.5 my-1 space-y-0.5 rounded-lg border border-slate-800 bg-slate-950 p-1'>
                      <div className='px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-slate-400'>Standard</div>
                      <button type='button' role='menuitem' onClick={() => handleExportStepToDoc('without-design')} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer'>
                        <FileText className='h-3.5 w-3.5 text-sky-400' aria-hidden='true' />
                        <span>Word · Tables (.doc)</span>
                      </button>
                      <button type='button' role='menuitem' onClick={() => handleExportStepToDocReport('without-design')} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer'>
                        <BookOpen className='h-3.5 w-3.5 text-rose-400' aria-hidden='true' />
                        <span>Word · Rapport (.doc)</span>
                      </button>
                      <button type='button' role='menuitem' onClick={() => void handleExportStepToExcel('without-design')} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer'>
                        <FileSpreadsheet className='h-3.5 w-3.5 text-emerald-400' aria-hidden='true' />
                        <span>Excel (.xlsx)</span>
                      </button>
                      <button type='button' role='menuitem' onClick={() => void handleExportStepToExcel('without-design', selectedDesignPreset, true)} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer'>
                        <FileSpreadsheet className='h-3.5 w-3.5 text-emerald-300' aria-hidden='true' />
                        <span>Excel · Multi-onglets (.xlsx)</span>
                      </button>
                      <div className='my-0.5 border-t border-slate-800' />
                      <div className='px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-amber-300'>Avec [Modélisation design]</div>
                      <button type='button' role='menuitem' onClick={() => handleExportStepToDoc('with-design', selectedDesignPreset)} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-amber-100 hover:bg-slate-800 cursor-pointer'>
                        <FileText className='h-3.5 w-3.5 text-sky-300' aria-hidden='true' />
                        <span>Word · Tables + Design</span>
                      </button>
                      <button type='button' role='menuitem' onClick={() => handleExportStepToDocReport('with-design', selectedDesignPreset)} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-amber-100 hover:bg-slate-800 cursor-pointer'>
                        <BookOpen className='h-3.5 w-3.5 text-rose-300' aria-hidden='true' />
                        <span>Word · Rapport + Design</span>
                      </button>
                      <button type='button' role='menuitem' onClick={() => void handleExportStepToExcel('with-design', selectedDesignPreset)} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-amber-100 hover:bg-slate-800 cursor-pointer'>
                        <FileSpreadsheet className='h-3.5 w-3.5 text-emerald-300' aria-hidden='true' />
                        <span>Excel + Design (.xlsx)</span>
                      </button>
                      <button type='button' role='menuitem' onClick={() => void handleExportStepToExcel('with-design', selectedDesignPreset, true)} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-amber-100 hover:bg-slate-800 cursor-pointer'>
                        <FileSpreadsheet className='h-3.5 w-3.5 text-teal-300' aria-hidden='true' />
                        <span>Excel · Multi-onglets + Design</span>
                      </button>
                      <div className='my-0.5 border-t border-slate-800' />
                      <div className='px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-emerald-300'>Dossier complet (Accordéon)</div>
                      <button type='button' role='menuitem' onClick={() => void handleExportMissionStepsIntegrale()} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] font-semibold text-emerald-200 hover:bg-slate-800 cursor-pointer'>
                        <Layers className='h-3.5 w-3.5 text-emerald-400' aria-hidden='true' />
                        <span>Export étape mission intégrale</span>
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {confirmDeleteModal && (
        <div role='dialog' aria-modal='true' aria-label='Confirmation de suppression' onClick={() => setConfirmDeleteModal(null)} className='fixed inset-0 z-[26000] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs'>
          <div onClick={(e) => e.stopPropagation()} className='w-full max-w-md rounded-xl border border-slate-700 bg-slate-900 p-5 text-slate-100 shadow-2xl'>
            <div className='flex items-start gap-3'>
              <div className='flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-950/70 text-red-400'>
                <Trash2 className='h-4 w-4' aria-hidden='true' />
              </div>
              <div className='min-w-0 flex-1'>
                <h3 className='text-sm font-semibold text-white'>{confirmDeleteModal.kind === 'all' ? 'Suppression intégrale des étapes mission' : 'Supprimer étape de mission'}</h3>
                <p className='mt-1.5 text-xs leading-relaxed text-slate-300'>{confirmDeleteModal.kind === 'all' ? 'Voulez-vous supprimer toutes les étapes de mission avec leurs sections et ne laisser que la section couverture ?' : 'Voulez-vous supprimer cette étape de mission ainsi que sa section ?'}</p>
              </div>
            </div>
            <div className='mt-5 flex items-center justify-end gap-2'>
              <button type='button' onClick={() => setConfirmDeleteModal(null)} className='rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer'>
                Annuler
              </button>
              <button type='button' onClick={() => void handleConfirmDeleteMissionStep()} className='rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-500 cursor-pointer'>
                {confirmDeleteModal.kind === 'all' ? 'Tout supprimer' : 'Supprimer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MissionStepTableViewer;
