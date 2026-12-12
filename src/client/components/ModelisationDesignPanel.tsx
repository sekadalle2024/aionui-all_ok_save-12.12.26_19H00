import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookMarked, Check, ChevronDown, ChevronRight, Code2, CopyPlus, GripVertical, Layers, Loader2, MoreVertical, Pencil, Play, Plus, RotateCcw, Sparkles, Trash2, Wand2, X } from 'lucide-react';
import type { ParsedBaseTable } from '../utils/missionStepsFormatData';
import type { N8nDesignBlock, N8nDesignModelingMode } from '../types/tableDesign';
import type { ClientSessionConfig, WorkflowTreeNode } from '../types/workflow';
import { applyDesignBlocksToTables, buildN8nUserMessagePayload, buildStarterDesignBlocks, cloneDesignBlock, createDesignBlockId, DESIGN_LIBRARY_BLOCKS, loadSavedN8nDesignConfig, N8N_DESIGN_MODES, N8N_MODELISATION_WEBHOOK_URL, saveN8nDesignConfig } from '../utils/n8nDesignModeling';
import { runN8nModelisationDesignOnStep, updateStepTablesInSqlite } from '../utils/eAuditSqliteStore';

interface ModelisationDesignPanelProps {
  node: WorkflowTreeNode;
  tables: ParsedBaseTable[];
  session: ClientSessionConfig;
  initialMode: N8nDesignModelingMode;
  modeNonce?: number;
  initialFocusBlockIndex?: number | null;
  isLocked?: boolean;
  onTablesReplaced: (nextTables: ParsedBaseTable[], detail: string) => void;
  onClose: () => void;
}

export const ModelisationDesignPanel: React.FC<ModelisationDesignPanelProps> = ({ node, tables, session, initialMode, modeNonce = 0, initialFocusBlockIndex = null, isLocked = false, onTablesReplaced, onClose }) => {
  const [mode, setMode] = useState<N8nDesignModelingMode>(initialMode);
  const [stepTitle, setStepTitle] = useState<string>(`Etape mission - ${node.label}`);
  const [nbLignes, setNbLignes] = useState<number>(20);
  const [blocks, setBlocks] = useState<N8nDesignBlock[]>(() => {
    const saved = loadSavedN8nDesignConfig(node.id, node.label, tables);
    if (saved && saved.mode === initialMode && saved.blocks.length > 0) {
      return saved.blocks;
    }
    return buildStarterDesignBlocks(initialMode, tables, node.label);
  });
  const [expandedBlockIds, setExpandedBlockIds] = useState<Record<string, boolean>>({});
  const [openBlockMenuId, setOpenBlockMenuId] = useState<string | null>(null);
  const [showLibraryDrawer, setShowLibraryDrawer] = useState<boolean>(initialMode === 'librairie');
  const [insertAfterBlockId, setInsertAfterBlockId] = useState<string | null>(null);
  const [showPayloadPreview, setShowPayloadPreview] = useState(false);
  const [isSendingN8n, setIsSendingN8n] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [draggedBlockId, setDraggedBlockId] = useState<string | null>(null);
  const [dragOverBlockId, setDragOverBlockId] = useState<string | null>(null);
  const [dragOverPosition, setDragOverPosition] = useState<'before' | 'after'>('before');

  const [newN2Draft, setNewN2Draft] = useState<Record<string, string>>({});
  const [newN3Draft, setNewN3Draft] = useState<Record<string, string>>({});

  const prevNodeIdRef = useRef<string>(node.id);
  const prevNonceRef = useRef<number>(modeNonce);

  useEffect(() => {
    const nodeChanged = prevNodeIdRef.current !== node.id;
    const modeTriggered = prevNonceRef.current !== modeNonce;
    prevNodeIdRef.current = node.id;
    prevNonceRef.current = modeNonce;

    if (!nodeChanged && !modeTriggered) return;

    const saved = loadSavedN8nDesignConfig(node.id, node.label, tables);
    setMode(initialMode);
    setShowLibraryDrawer(initialMode === 'librairie');
    setStatusBanner(null);

    let nextBlocks: N8nDesignBlock[];
    if (saved && saved.mode === initialMode && saved.blocks.length > 0) {
      setStepTitle(saved.stepTitle);
      setNbLignes(saved.nbLignes);
      nextBlocks = saved.blocks;
    } else {
      setStepTitle(`Etape mission - ${node.label}`);
      setNbLignes(20);
      nextBlocks = buildStarterDesignBlocks(initialMode, tables, node.label);
    }
    setBlocks(nextBlocks);

    const expanded: Record<string, boolean> = {};
    if (typeof initialFocusBlockIndex === 'number' && nextBlocks[initialFocusBlockIndex]) {
      expanded[nextBlocks[initialFocusBlockIndex].id] = true;
    } else if (nextBlocks[0]) {
      expanded[nextBlocks[0].id] = true;
    }
    setExpandedBlockIds(expanded);
  }, [node.id, node.label, initialMode, modeNonce, initialFocusBlockIndex, tables]);

  useEffect(() => {
    if (blocks.length > 0 && Object.keys(expandedBlockIds).length === 0) {
      const target = typeof initialFocusBlockIndex === 'number' && blocks[initialFocusBlockIndex] ? blocks[initialFocusBlockIndex] : blocks[0];
      setExpandedBlockIds({ [target.id]: true });
    }
  }, []);

  useEffect(() => {
    saveN8nDesignConfig(node.id, {
      stepTitle,
      mode,
      nbLignes,
      blocks,
      updatedAt: Date.now(),
    });
  }, [node.id, stepTitle, mode, nbLignes, blocks]);

  const availableTableColumns = useMemo(() => {
    const seen = new Set<string>();
    const cols: string[] = [];
    const candidateTables = tables.filter((t, idx) => !(idx === 0 && t.headers.length === 2 && t.headers[0]?.toLowerCase() === 'rubrique'));
    (candidateTables.length > 0 ? candidateTables : tables).forEach((t) => {
      t.headers.forEach((h) => {
        const clean = (h || '').trim();
        if (clean && !seen.has(clean)) {
          seen.add(clean);
          cols.push(clean);
        }
      });
    });
    return cols;
  }, [tables]);

  const payloadPreview = useMemo(
    () =>
      buildN8nUserMessagePayload({
        stepTitle,
        mode,
        blocks,
        tables,
        nbLignes,
        nodeId: node.id,
        client: session.client,
      }),
    [stepTitle, mode, blocks, tables, nbLignes, node.id, session.client]
  );

  const activeModeInfo = N8N_DESIGN_MODES.find((m) => m.id === mode) || N8N_DESIGN_MODES[0];

  const switchMode = (nextMode: N8nDesignModelingMode) => {
    setMode(nextMode);
    setShowLibraryDrawer(nextMode === 'librairie');
    setStatusBanner(null);
    const saved = loadSavedN8nDesignConfig(node.id, node.label, tables);
    if (saved && saved.mode === nextMode && saved.blocks.length > 0) {
      setBlocks(saved.blocks);
      setExpandedBlockIds(saved.blocks[0] ? { [saved.blocks[0].id]: true } : {});
    } else {
      const fresh = buildStarterDesignBlocks(nextMode, tables, node.label);
      setBlocks(fresh);
      setExpandedBlockIds(fresh[0] ? { [fresh[0].id]: true } : {});
    }
  };

  const handleResetModeStarter = () => {
    const fresh = buildStarterDesignBlocks(mode, tables, node.label);
    setBlocks(fresh);
    setExpandedBlockIds(fresh[0] ? { [fresh[0].id]: true } : {});
    setStatusBanner({
      type: 'success',
      text: `Les 3 blocs initiaux du ${activeModeInfo.tag} ont été réinitialisés.`,
    });
  };

  const updateBlock = (blockId: string, updater: (prev: N8nDesignBlock) => N8nDesignBlock) => {
    setBlocks((prev) => prev.map((b) => (b.id === blockId ? updater(b) : b)));
  };

  const handleAddBlock = (afterId?: string) => {
    const nextIdx = blocks.length + 1;
    const newBlock: N8nDesignBlock = {
      id: createDesignBlockId('blk'),
      title: `Design ${nextIdx} - Nouveau bloc`,
      niveau1: mode === 'manuel' ? '' : `Bloc ${nextIdx}`,
      niveau2: [],
      niveau3: {},
      colonnesCouvertes: [],
    };
    setBlocks((prev) => {
      if (!afterId) return [...prev, newBlock];
      const idx = prev.findIndex((b) => b.id === afterId);
      if (idx === -1) return [...prev, newBlock];
      const copy = [...prev];
      copy.splice(idx + 1, 0, newBlock);
      return copy;
    });
    setExpandedBlockIds((prev) => ({ ...prev, [newBlock.id]: true }));
    setOpenBlockMenuId(null);
  };

  const handleDuplicateBlock = (blockId: string) => {
    const target = blocks.find((b) => b.id === blockId);
    if (!target) return;
    const duplicated = cloneDesignBlock(target, `${target.title} (copie)`);
    setBlocks((prev) => {
      const idx = prev.findIndex((b) => b.id === blockId);
      if (idx === -1) return [...prev, duplicated];
      const copy = [...prev];
      copy.splice(idx + 1, 0, duplicated);
      return copy;
    });
    setExpandedBlockIds((prev) => ({ ...prev, [duplicated.id]: true }));
    setOpenBlockMenuId(null);
  };

  const handleDeleteBlock = (blockId: string) => {
    setBlocks((prev) => prev.filter((b) => b.id !== blockId));
    setOpenBlockMenuId(null);
  };

  const handleIntegrateLibraryBlock = (libBlock: Omit<N8nDesignBlock, 'id'>, replaceOrAfterId?: string | null) => {
    const inserted = cloneDesignBlock(libBlock);
    setBlocks((prev) => {
      if (!replaceOrAfterId) {
        return [...prev, inserted];
      }
      const idx = prev.findIndex((b) => b.id === replaceOrAfterId);
      if (idx === -1) return [...prev, inserted];
      const copy = [...prev];
      copy.splice(idx + 1, 0, inserted);
      return copy;
    });
    setExpandedBlockIds((prev) => ({ ...prev, [inserted.id]: true }));
    setInsertAfterBlockId(null);
    setOpenBlockMenuId(null);
    setStatusBanner({
      type: 'success',
      text: `Bloc librairie « ${libBlock.title} » intégré dans la modélisation en cours.`,
    });
  };

  const handleMoveBlock = (blockId: string, direction: -1 | 1) => {
    setBlocks((prev) => {
      const idx = prev.findIndex((b) => b.id === blockId);
      if (idx === -1) return prev;
      const targetIdx = idx + direction;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, moved);
      return copy;
    });
  };

  const handleDropOnBlock = (targetBlockId: string) => {
    if (!draggedBlockId || draggedBlockId === targetBlockId) {
      setDraggedBlockId(null);
      setDragOverBlockId(null);
      return;
    }
    setBlocks((prev) => {
      const fromIdx = prev.findIndex((b) => b.id === draggedBlockId);
      const toIdx = prev.findIndex((b) => b.id === targetBlockId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(fromIdx, 1);
      const adjustedTo = fromIdx < toIdx ? (dragOverPosition === 'before' ? toIdx - 1 : toIdx) : dragOverPosition === 'before' ? toIdx : toIdx + 1;
      copy.splice(Math.max(0, Math.min(copy.length, adjustedTo)), 0, moved);
      return copy;
    });
    setDraggedBlockId(null);
    setDragOverBlockId(null);
  };

  const toggleColumnCovered = (blockId: string, colName: string) => {
    updateBlock(blockId, (b) => {
      const exists = b.colonnesCouvertes.includes(colName);
      const nextCovered = exists ? b.colonnesCouvertes.filter((c) => c !== colName) : [...b.colonnesCouvertes, colName];
      const hasN3 = Object.keys(b.niveau3).length > 0;
      return {
        ...b,
        colonnesCouvertes: nextCovered,
        niveau2: !hasN3 ? (exists ? b.niveau2.filter((n) => n !== colName) : b.niveau2.includes(colName) ? b.niveau2 : [...b.niveau2, colName]) : b.niveau2,
      };
    });
  };

  const handleApplyLocally = () => {
    if (isLocked) return;
    const nextTables = applyDesignBlocksToTables(tables, blocks);
    updateStepTablesInSqlite(node, nextTables, session.userSignature, `Application locale [Modélisation design · ${activeModeInfo.tag}]`, session.client);
    onTablesReplaced(nextTables, `Blocs [${activeModeInfo.label}] appliqués aux en-têtes multi-niveaux et enregistrés.`);
    setStatusBanner({
      type: 'success',
      text: 'Blocs appliqués aux tableaux de l’étape et persistés dans aionui.db.',
    });
  };

  const handleSendToN8n = async () => {
    if (isLocked || isSendingN8n) return;
    setIsSendingN8n(true);
    setStatusBanner(null);

    try {
      const res = await runN8nModelisationDesignOnStep({
        node,
        tables,
        mode,
        blocks,
        stepTitle,
        nbLignes,
        clientName: session.client,
        userId: session.userSignature,
      });

      if (res.blocks.length > 0) {
        setBlocks(res.blocks);
        saveN8nDesignConfig(node.id, {
          stepTitle: res.stepTitle || stepTitle,
          mode,
          nbLignes,
          blocks: res.blocks,
          updatedAt: Date.now(),
        });
      }

      onTablesReplaced(res.tables, `Workflow n8n (${activeModeInfo.label}) : ${res.tables.length} table(s) modélisées et enregistrées dans SQLite.`);
      setStatusBanner({
        type: 'success',
        text: `Workflow n8n exécuté (${activeModeInfo.label}) — ${res.tables.length} table(s) générées et sauvegardées.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors de la communication avec le workflow n8n.';
      setStatusBanner({ type: 'error', text: msg });
    } finally {
      setIsSendingN8n(false);
    }
  };

  return (
    <aside aria-label='Fenêtre Modélisation design n8n' className='flex h-full min-h-0 w-full flex-col border-l border-slate-300 bg-slate-50 text-slate-900 lg:w-[440px] xl:w-[480px] shrink-0'>
      <div className='wf-step-topbar flex shrink-0 items-center justify-between gap-2 px-3.5 py-2.5 text-white'>
        <div className='min-w-0 flex-1'>
          <div className='flex items-center gap-1.5 text-xs font-semibold'>
            <Layers className='h-3.5 w-3.5 shrink-0' aria-hidden='true' />
            <span className='truncate'>[Modélisation design] · n8n</span>
            <span className='rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-medium'>{activeModeInfo.tag}</span>
          </div>
          <p className='mt-0.5 truncate text-[10px] opacity-85'>
            {node.label} · {blocks.length} bloc(s)
          </p>
        </div>
        <button type='button' onClick={onClose} aria-label='Fermer le panneau Modélisation design' className='wf-step-topbar-btn rounded p-1 cursor-pointer'>
          <X className='h-3.5 w-3.5' aria-hidden='true' />
        </button>
      </div>

      <div className='shrink-0 border-b border-slate-200 bg-white px-3 py-2'>
        <div className='grid grid-cols-4 gap-1'>
          {N8N_DESIGN_MODES.map((m) => {
            const active = m.id === mode;
            const Icon = m.id === 'auto' ? Wand2 : m.id === 'manuel' ? Pencil : m.id === 'intelligent' ? Sparkles : BookMarked;
            return (
              <button key={m.id} type='button' onClick={() => switchMode(m.id)} className={`flex items-center justify-center gap-1 rounded px-1.5 py-1.5 text-[10px] font-semibold transition-colors cursor-pointer ${active ? 'bg-[#8B0000] text-white shadow-xs' : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'}`}>
                <Icon className='h-3 w-3 shrink-0' aria-hidden='true' />
                <span className='truncate'>{m.label.replace('Mode ', '')}</span>
              </button>
            );
          })}
        </div>
        <p className='mt-1.5 text-[10px] leading-snug text-slate-600'>{activeModeInfo.shortDesc}</p>
      </div>

      <div className='shrink-0 space-y-2 border-b border-slate-200 bg-slate-100/80 px-3 py-2.5 text-xs'>
        <div className='grid grid-cols-[1fr_76px] gap-2'>
          <div>
            <label htmlFor='n8n-step-design-title' className='mb-0.5 block text-[10px] font-semibold uppercase tracking-wide text-slate-500'>
              Titre Modélisation (Étape)
            </label>
            <input id='n8n-step-design-title' type='text' disabled={isLocked} value={stepTitle} onChange={(e) => setStepTitle(e.target.value)} className='w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800 focus:border-[#8B0000] focus:outline-none disabled:bg-slate-100' />
          </div>
          <div>
            <label htmlFor='n8n-nb-lignes' className='mb-0.5 block text-[10px] font-semibold uppercase tracking-wide text-slate-500'>
              Nb lignes
            </label>
            <input id='n8n-nb-lignes' type='number' min={1} max={100} disabled={isLocked} value={nbLignes} onChange={(e) => setNbLignes(Math.max(1, Math.min(100, Number(e.target.value) || 20)))} className='w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800 focus:border-[#8B0000] focus:outline-none disabled:bg-slate-100' />
          </div>
        </div>

        <div className='flex flex-wrap items-center justify-between gap-1.5'>
          <div className='flex flex-wrap items-center gap-1.5'>
            {!isLocked && (
              <button type='button' onClick={() => handleAddBlock()} className='inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer'>
                <Plus className='h-3 w-3 text-[#8B0000]' aria-hidden='true' />
                <span>Ajouter bloc</span>
              </button>
            )}
            <button
              type='button'
              onClick={() => {
                setInsertAfterBlockId(null);
                setShowLibraryDrawer((prev) => !prev);
              }}
              className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${showLibraryDrawer ? 'border-[#8B0000] bg-rose-50 text-[#8B0000]' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}
            >
              <BookMarked className='h-3 w-3' aria-hidden='true' />
              <span>Librairie</span>
            </button>
          </div>
          <div className='flex items-center gap-1'>
            {!isLocked && (
              <button type='button' onClick={handleResetModeStarter} title='Réinitialiser les 3 blocs de base du mode' className='inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer'>
                <RotateCcw className='h-3 w-3' aria-hidden='true' />
                <span>3 blocs</span>
              </button>
            )}
            <button type='button' onClick={() => setShowPayloadPreview((prev) => !prev)} title='Aperçu JSON [Contexte] et [User_message]' className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[10px] font-medium cursor-pointer ${showPayloadPreview ? 'border-sky-600 bg-sky-50 text-sky-800' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'}`}>
              <Code2 className='h-3 w-3' aria-hidden='true' />
              <span>JSON</span>
            </button>
          </div>
        </div>
      </div>

      {statusBanner && (
        <div role='status' className={`flex shrink-0 items-start justify-between gap-2 border-b px-3 py-2 text-[11px] ${statusBanner.type === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-rose-200 bg-rose-50 text-rose-900'}`}>
          <span>{statusBanner.text}</span>
          <button type='button' onClick={() => setStatusBanner(null)} className='rounded p-0.5 opacity-70 hover:opacity-100 cursor-pointer'>
            <X className='h-3 w-3' />
          </button>
        </div>
      )}

      <div className='min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3'>
        {showLibraryDrawer && (
          <div className='rounded-lg border border-amber-300 bg-amber-50/70 p-2.5 shadow-xs'>
            <div className='mb-2 flex items-center justify-between gap-2'>
              <span className='text-[11px] font-bold text-amber-950'>Librairie des blocs [Modélisation design]</span>
              <button
                type='button'
                onClick={() => {
                  setShowLibraryDrawer(false);
                  setInsertAfterBlockId(null);
                }}
                className='rounded p-0.5 text-amber-800 hover:bg-amber-200/60 cursor-pointer'
              >
                <X className='h-3.5 w-3.5' />
              </button>
            </div>
            <div className='space-y-1.5'>
              {DESIGN_LIBRARY_BLOCKS.map((item) => (
                <div key={item.libraryId} className='flex items-center justify-between gap-2 rounded border border-amber-200 bg-white px-2.5 py-1.5'>
                  <div className='min-w-0 flex-1'>
                    <div className='truncate text-[11px] font-semibold text-slate-900'>{item.block.title}</div>
                    <div className='truncate text-[10px] text-slate-500'>
                      {item.category} · N1: {item.block.niveau1} · {item.block.colonnesCouvertes.length} col.
                    </div>
                  </div>
                  {!isLocked && (
                    <button type='button' onClick={() => handleIntegrateLibraryBlock(item.block, insertAfterBlockId)} className='shrink-0 rounded bg-[#8B0000] px-2 py-1 text-[10px] font-semibold text-white hover:bg-[#700000] cursor-pointer'>
                      Intégrer
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {showPayloadPreview && (
          <div className='rounded-lg border border-slate-300 bg-slate-900 p-2.5 text-[10px] text-slate-100'>
            <div className='mb-1 flex items-center justify-between font-mono text-sky-300'>
              <span>Webhook : {N8N_MODELISATION_WEBHOOK_URL}</span>
            </div>
            <pre className='max-h-48 overflow-auto whitespace-pre-wrap font-mono text-[10px] leading-relaxed text-slate-200'>{payloadPreview.userMessage}</pre>
          </div>
        )}

        {blocks.length === 0 ? (
          <div className='rounded-lg border border-dashed border-slate-300 bg-white p-5 text-center text-xs text-slate-500'>Aucun bloc de modélisation. Cliquez sur « Ajouter bloc » ou « Librairie · Intégrer ».</div>
        ) : (
          <div className='space-y-2'>
            {blocks.map((block, bIdx) => {
              const isExpanded = Boolean(expandedBlockIds[block.id]);
              const isMenuOpen = openBlockMenuId === block.id;
              const isDragTarget = dragOverBlockId === block.id && draggedBlockId !== block.id;
              const n3Keys = Object.keys(block.niveau3 || {});

              return (
                <div
                  key={block.id}
                  draggable={!isLocked}
                  onDragStart={(e) => {
                    setDraggedBlockId(block.id);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', block.id);
                  }}
                  onDragOver={(e) => {
                    if (!draggedBlockId || draggedBlockId === block.id) return;
                    e.preventDefault();
                    const rect = e.currentTarget.getBoundingClientRect();
                    const pos = e.clientY - rect.top < rect.height / 2 ? 'before' : 'after';
                    setDragOverBlockId(block.id);
                    setDragOverPosition(pos);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleDropOnBlock(block.id);
                  }}
                  onDragEnd={() => {
                    setDraggedBlockId(null);
                    setDragOverBlockId(null);
                  }}
                  className={`relative rounded-lg border bg-white shadow-xs transition-all ${isDragTarget ? (dragOverPosition === 'before' ? 'border-t-2 border-t-[#8B0000] border-slate-300' : 'border-b-2 border-b-[#8B0000] border-slate-300') : 'border-slate-300'} ${draggedBlockId === block.id ? 'opacity-50' : ''}`}
                >
                  <div className='flex items-center justify-between gap-1.5 rounded-t-lg bg-slate-100/90 px-2.5 py-2'>
                    <div className='flex min-w-0 flex-1 items-center gap-1.5'>
                      {!isLocked && (
                        <span title='Glisser-déposer pour réordonner ce bloc avant ou après un autre bloc' className='cursor-grab text-slate-400 hover:text-slate-700 active:cursor-grabbing'>
                          <GripVertical className='h-3.5 w-3.5' aria-hidden='true' />
                        </span>
                      )}
                      <button
                        type='button'
                        onClick={() =>
                          setExpandedBlockIds((prev) => ({
                            ...prev,
                            [block.id]: !prev[block.id],
                          }))
                        }
                        className='flex min-w-0 flex-1 items-center gap-1.5 text-left cursor-pointer'
                      >
                        {isExpanded ? <ChevronDown className='h-3.5 w-3.5 shrink-0 text-[#8B0000]' /> : <ChevronRight className='h-3.5 w-3.5 shrink-0 text-slate-500' />}
                        <span className='truncate text-xs font-bold text-slate-900'>{block.title || `Design ${bIdx + 1}`}</span>
                      </button>
                    </div>

                    <div className='flex shrink-0 items-center gap-1'>
                      <span className='rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-[#8B0000]'>{block.colonnesCouvertes.length} col.</span>
                      {!isLocked && (
                        <div className='relative'>
                          <button type='button' onClick={() => setOpenBlockMenuId((prev) => (prev === block.id ? null : block.id))} aria-label={`Actions sur ${block.title}`} className='rounded p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-900 cursor-pointer'>
                            <MoreVertical className='h-3.5 w-3.5' aria-hidden='true' />
                          </button>

                          {isMenuOpen && (
                            <div role='menu' className='absolute right-0 top-full z-30 mt-1 w-48 rounded-lg border border-slate-700 bg-slate-900 p-1 text-[11px] text-slate-100 shadow-xl'>
                              <button
                                type='button'
                                role='menuitem'
                                onClick={() => {
                                  setExpandedBlockIds((prev) => ({ ...prev, [block.id]: true }));
                                  setOpenBlockMenuId(null);
                                }}
                                className='flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-slate-800 cursor-pointer'
                              >
                                <Pencil className='h-3 w-3 text-sky-400' />
                                <span>Modifier les niveaux</span>
                              </button>
                              <button type='button' role='menuitem' onClick={() => handleAddBlock(block.id)} className='flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-slate-800 cursor-pointer'>
                                <Plus className='h-3 w-3 text-emerald-400' />
                                <span>Ajouter un bloc après</span>
                              </button>
                              <button type='button' role='menuitem' onClick={() => handleDuplicateBlock(block.id)} className='flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-slate-800 cursor-pointer'>
                                <CopyPlus className='h-3 w-3 text-violet-400' />
                                <span>Dupliquer ce bloc</span>
                              </button>
                              <button
                                type='button'
                                role='menuitem'
                                onClick={() => {
                                  setInsertAfterBlockId(block.id);
                                  setShowLibraryDrawer(true);
                                  setOpenBlockMenuId(null);
                                }}
                                className='flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-amber-200 hover:bg-slate-800 cursor-pointer'
                              >
                                <BookMarked className='h-3 w-3 text-amber-400' />
                                <span>Intégrer (Librairie)</span>
                              </button>
                              <div className='my-1 border-t border-slate-800' />
                              <button
                                type='button'
                                role='menuitem'
                                disabled={bIdx === 0}
                                onClick={() => {
                                  handleMoveBlock(block.id, -1);
                                  setOpenBlockMenuId(null);
                                }}
                                className='flex w-full items-center gap-2 rounded px-2 py-1 text-left hover:bg-slate-800 disabled:opacity-40 cursor-pointer'
                              >
                                <span>Monter avant</span>
                              </button>
                              <button
                                type='button'
                                role='menuitem'
                                disabled={bIdx === blocks.length - 1}
                                onClick={() => {
                                  handleMoveBlock(block.id, 1);
                                  setOpenBlockMenuId(null);
                                }}
                                className='flex w-full items-center gap-2 rounded px-2 py-1 text-left hover:bg-slate-800 disabled:opacity-40 cursor-pointer'
                              >
                                <span>Descendre après</span>
                              </button>
                              <div className='my-1 border-t border-slate-800' />
                              <button type='button' role='menuitem' onClick={() => handleDeleteBlock(block.id)} className='flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-rose-300 hover:bg-rose-950/60 cursor-pointer'>
                                <Trash2 className='h-3 w-3 text-rose-400' />
                                <span>Supprimer ce bloc</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className='space-y-3 border-t border-slate-200 p-3 text-xs'>
                      <div className='grid grid-cols-1 gap-2 sm:grid-cols-2'>
                        <div>
                          <label className='mb-0.5 block text-[10px] font-semibold uppercase text-slate-500'>Titre du bloc</label>
                          <input type='text' disabled={isLocked} value={block.title} onChange={(e) => updateBlock(block.id, (b) => ({ ...b, title: e.target.value }))} placeholder='Design 1 - Cadrage' className='w-full rounded border border-slate-300 px-2 py-1 text-xs focus:border-[#8B0000] focus:outline-none disabled:bg-slate-100' />
                        </div>
                        <div>
                          <label className='mb-0.5 block text-[10px] font-semibold uppercase text-slate-500'>[Niveau 1] (En-tête principal)</label>
                          <input type='text' disabled={isLocked} value={block.niveau1} onChange={(e) => updateBlock(block.id, (b) => ({ ...b, niveau1: e.target.value }))} placeholder='Ex : Logique de contrôle' className='w-full rounded border border-slate-300 px-2 py-1 text-xs font-semibold text-[#8B0000] focus:border-[#8B0000] focus:outline-none disabled:bg-slate-100' />
                        </div>
                      </div>

                      <div>
                        <div className='mb-1 flex items-center justify-between'>
                          <label className='text-[10px] font-semibold uppercase text-slate-500'>[Niveau 2] (Sous-groupes ou colonnes)</label>
                        </div>
                        <div className='flex flex-wrap gap-1.5'>
                          {block.niveau2.map((n2Item, n2Idx) => (
                            <span key={`${n2Item}-${n2Idx}`} className='inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-900'>
                              <span>{n2Item}</span>
                              {!isLocked && (
                                <button
                                  type='button'
                                  onClick={() =>
                                    updateBlock(block.id, (b) => {
                                      const nextN2 = b.niveau2.filter((_, idx) => idx !== n2Idx);
                                      const nextN3 = { ...b.niveau3 };
                                      delete nextN3[n2Item];
                                      return { ...b, niveau2: nextN2, niveau3: nextN3 };
                                    })
                                  }
                                  className='text-rose-500 hover:text-rose-800 cursor-pointer'
                                  aria-label={`Retirer ${n2Item}`}
                                >
                                  <X className='h-3 w-3' />
                                </button>
                              )}
                            </span>
                          ))}
                        </div>
                        {!isLocked && (
                          <div className='mt-1.5 flex gap-1'>
                            <input
                              type='text'
                              value={newN2Draft[block.id] || ''}
                              onChange={(e) =>
                                setNewN2Draft((prev) => ({
                                  ...prev,
                                  [block.id]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  const val = (newN2Draft[block.id] || '').trim();
                                  if (!val) return;
                                  updateBlock(block.id, (b) => ({
                                    ...b,
                                    niveau2: b.niveau2.includes(val) ? b.niveau2 : [...b.niveau2, val],
                                  }));
                                  setNewN2Draft((prev) => ({ ...prev, [block.id]: '' }));
                                }
                              }}
                              placeholder='Ajouter [Niveau 2] (Entrée)'
                              className='flex-1 rounded border border-slate-300 px-2 py-1 text-[11px] focus:border-[#8B0000] focus:outline-none'
                            />
                            <button
                              type='button'
                              onClick={() => {
                                const val = (newN2Draft[block.id] || '').trim();
                                if (!val) return;
                                updateBlock(block.id, (b) => ({
                                  ...b,
                                  niveau2: b.niveau2.includes(val) ? b.niveau2 : [...b.niveau2, val],
                                }));
                                setNewN2Draft((prev) => ({ ...prev, [block.id]: '' }));
                              }}
                              className='rounded border border-slate-300 bg-slate-100 px-2 py-1 text-[11px] font-semibold hover:bg-slate-200 cursor-pointer'
                            >
                              +
                            </button>
                          </div>
                        )}
                      </div>

                      {block.niveau2.length > 0 && (
                        <div className='space-y-1.5 rounded border border-slate-200 bg-slate-50 p-2'>
                          <div className='text-[10px] font-semibold uppercase text-slate-500'>[Niveau 3] (Colonnes détaillées par sous-groupe · optionnel)</div>
                          {block.niveau2.map((n2Item) => {
                            const children = block.niveau3[n2Item] || [];
                            const n3Key = `${block.id}::${n2Item}`;
                            return (
                              <div key={n2Item} className='space-y-1'>
                                <div className='text-[11px] font-semibold text-slate-700'>{n2Item}</div>
                                <div className='flex flex-wrap gap-1'>
                                  {children.map((colLbl, cIdx) => (
                                    <span key={`${colLbl}-${cIdx}`} className='inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] text-slate-800'>
                                      <span>{colLbl}</span>
                                      {!isLocked && (
                                        <button
                                          type='button'
                                          onClick={() =>
                                            updateBlock(block.id, (b) => {
                                              const nextList = (b.niveau3[n2Item] || []).filter((_, i) => i !== cIdx);
                                              const nextN3 = { ...b.niveau3 };
                                              if (nextList.length > 0) {
                                                nextN3[n2Item] = nextList;
                                              } else {
                                                delete nextN3[n2Item];
                                              }
                                              return { ...b, niveau3: nextN3 };
                                            })
                                          }
                                          className='text-slate-400 hover:text-rose-700 cursor-pointer'
                                        >
                                          <X className='h-2.5 w-2.5' />
                                        </button>
                                      )}
                                    </span>
                                  ))}
                                </div>
                                {!isLocked && (
                                  <div className='flex gap-1'>
                                    <input
                                      type='text'
                                      value={newN3Draft[n3Key] || ''}
                                      onChange={(e) =>
                                        setNewN3Draft((prev) => ({
                                          ...prev,
                                          [n3Key]: e.target.value,
                                        }))
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          const val = (newN3Draft[n3Key] || '').trim();
                                          if (!val) return;
                                          updateBlock(block.id, (b) => {
                                            const cur = b.niveau3[n2Item] || [];
                                            const nextCovered = b.colonnesCouvertes.includes(val) ? b.colonnesCouvertes : [...b.colonnesCouvertes, val];
                                            return {
                                              ...b,
                                              niveau3: {
                                                ...b.niveau3,
                                                [n2Item]: cur.includes(val) ? cur : [...cur, val],
                                              },
                                              colonnesCouvertes: nextCovered,
                                            };
                                          });
                                          setNewN3Draft((prev) => ({ ...prev, [n3Key]: '' }));
                                        }
                                      }}
                                      placeholder={`Colonne [Niveau 3] sous ${n2Item}...`}
                                      className='flex-1 rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] focus:border-[#8B0000] focus:outline-none'
                                    />
                                    <button
                                      type='button'
                                      onClick={() => {
                                        const val = (newN3Draft[n3Key] || '').trim();
                                        if (!val) return;
                                        updateBlock(block.id, (b) => {
                                          const cur = b.niveau3[n2Item] || [];
                                          const nextCovered = b.colonnesCouvertes.includes(val) ? b.colonnesCouvertes : [...b.colonnesCouvertes, val];
                                          return {
                                            ...b,
                                            niveau3: {
                                              ...b.niveau3,
                                              [n2Item]: cur.includes(val) ? cur : [...cur, val],
                                            },
                                            colonnesCouvertes: nextCovered,
                                          };
                                        });
                                        setNewN3Draft((prev) => ({ ...prev, [n3Key]: '' }));
                                      }}
                                      className='rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-semibold hover:bg-slate-100 cursor-pointer'
                                    >
                                      +
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                          {n3Keys.length === 0 && <div className='text-[10px] italic text-slate-400'>Sans sous-niveau 3, ce bloc s’affiche sur 2 niveaux.</div>}
                        </div>
                      )}

                      <div>
                        <div className='mb-1 text-[10px] font-semibold uppercase text-slate-500'>Colonnes couvertes ({block.colonnesCouvertes.length})</div>
                        <div className='flex flex-wrap gap-1'>
                          {availableTableColumns.map((col) => {
                            const selected = block.colonnesCouvertes.includes(col);
                            return (
                              <button key={col} type='button' disabled={isLocked} onClick={() => toggleColumnCovered(block.id, col)} className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] transition-colors cursor-pointer disabled:cursor-not-allowed ${selected ? 'border-[#8B0000] bg-[#8B0000] text-white font-semibold' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-100'}`}>
                                {selected && <Check className='h-2.5 w-2.5' aria-hidden='true' />}
                                <span>{col}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {!isLocked && (
        <div className='flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-3 py-2.5'>
          <button type='button' onClick={handleApplyLocally} className='inline-flex items-center gap-1.5 rounded border border-slate-300 bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-200 cursor-pointer'>
            <Check className='h-3.5 w-3.5 text-emerald-700' aria-hidden='true' />
            <span>Appliquer aux en-têtes</span>
          </button>
          <button type='button' disabled={isSendingN8n} onClick={() => void handleSendToN8n()} className='inline-flex items-center gap-1.5 rounded bg-[#8B0000] px-3 py-1.5 text-[11px] font-semibold text-white shadow-xs hover:bg-[#700000] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer'>
            {isSendingN8n ? <Loader2 className='h-3.5 w-3.5 animate-spin' aria-hidden='true' /> : <Play className='h-3.5 w-3.5' aria-hidden='true' />}
            <span>{isSendingN8n ? 'Modélisation n8n...' : 'Exécuter Workflow n8n'}</span>
          </button>
        </div>
      )}
    </aside>
  );
};
