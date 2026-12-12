import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeftRight, BookOpen, Check, ChevronRight, Copy, FileDown, FileSpreadsheet, FileText, FileUp, Layers, Loader2, Pencil, Table2, Trash2, X } from 'lucide-react';
import type { TemplateDesignModeKind, TemplateFormatKind } from '../utils/missionTemplatesBridge';
import { extractParsedTableFromDomElement } from '../utils/missionStepsFormatData';
import { tablesToMarkdown } from '../utils/eAuditSqliteStore';

interface SwitchToTemplateEventDetail {
  x?: number;
  y?: number;
  table?: HTMLTableElement | null;
  cell?: HTMLTableCellElement | null;
  row?: number;
  col?: number;
}

interface ActiveTemplateMenuState {
  x: number;
  y: number;
  table: HTMLTableElement | null;
  cell: HTMLTableCellElement | null;
  row: number;
  col: number;
  colHeader: string;
  isLocked: boolean;
}

interface ContextualMenuManagerBridge {
  openMenuAt?: (opts: { x: number; y: number; table?: HTMLTableElement | null; cell?: HTMLTableCellElement | null }) => void;
  enableCellEditing?: () => void;
  disableCellEditing?: () => void;
  insertRowBelow?: () => void;
  duplicateSelectedRow?: () => void;
  deleteSelectedRow?: () => void | Promise<void>;
  showQuickNotification?: (message: string, isWarning?: boolean) => void;
  showAlert?: (message: string) => void;
}

function getMenuManager(): ContextualMenuManagerBridge | undefined {
  return (window as unknown as { contextualMenuManager?: ContextualMenuManagerBridge }).contextualMenuManager;
}

function resolveColumnHeader(table: HTMLTableElement | null, colIdx: number): string {
  if (!table || colIdx < 0) return 'Cellule';
  const headerCells = table.querySelectorAll('thead tr:last-child th, tr:first-child th, tr:first-child td');
  const cell = headerCells[colIdx];
  const txt = cell?.textContent?.trim();
  return txt || `Colonne ${colIdx + 1}`;
}

export const TemplateChatContextMenu: React.FC = () => {
  const [menu, setMenu] = useState<ActiveTemplateMenuState | null>(null);
  const [openSubmenu, setOpenSubmenu] = useState<'import' | 'export' | null>(null);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ kind: 'single' | 'all'; targetTable: HTMLTableElement | null } | null>(null);

  const menuRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const integraleInputRef = useRef<HTMLInputElement | null>(null);
  const integraleTargetTableRef = useRef<HTMLTableElement | null>(null);
  const pendingImportRef = useRef<{
    table: HTMLTableElement | null;
    format: TemplateFormatKind;
    designMode: TemplateDesignModeKind;
  } | null>(null);

  useEffect(() => {
    const handleSwitchEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<SwitchToTemplateEventDetail>).detail || {};
      const table = detail.table || null;
      const cell = detail.cell || null;
      const row = typeof detail.row === 'number' && detail.row >= 0 ? detail.row : 0;
      const col = typeof detail.col === 'number' && detail.col >= 0 ? detail.col : 0;
      const rawX = typeof detail.x === 'number' ? detail.x : 120;
      const rawY = typeof detail.y === 'number' ? detail.y : 120;
      const isLocked = Boolean(window.eauditMissionTemplatesAPI?.isStepLocked?.(table));

      const menuW = 280;
      const menuH = 420;
      const clampedX = Math.max(8, Math.min(rawX, window.innerWidth - menuW - 10));
      const clampedY = Math.max(8, Math.min(rawY, window.innerHeight - menuH - 10));

      setOpenSubmenu(null);
      setMenu({
        x: clampedX,
        y: clampedY,
        table,
        cell,
        row,
        col,
        colHeader: resolveColumnHeader(table, col),
        isLocked,
      });
    };

    window.addEventListener('eaudit:switch-to-template-menu', handleSwitchEvent);
    return () => {
      window.removeEventListener('eaudit:switch-to-template-menu', handleSwitchEvent);
    };
  }, []);

  useEffect(() => {
    if (!menu) return;
    const handleMouseDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenu(null);
        setOpenSubmenu(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenu(null);
        setOpenSubmenu(null);
      }
    };
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menu]);

  const handleSwitchBackToBase = () => {
    if (!menu) return;
    const snapshot = menu;
    setMenu(null);
    setOpenSubmenu(null);
    const mgr = getMenuManager();
    mgr?.openMenuAt?.({
      x: snapshot.x,
      y: snapshot.y,
      table: snapshot.table,
      cell: snapshot.cell,
    });
  };

  const handleCopyText = async (text: string, label: string) => {
    setMenu(null);
    setOpenSubmenu(null);
    try {
      await navigator.clipboard?.writeText(text);
      getMenuManager()?.showQuickNotification?.(`✅ ${label}`);
    } catch {
      getMenuManager()?.showAlert?.('⚠️ Impossible de copier dans le presse-papiers.');
    }
  };

  const triggerImportPicker = (format: TemplateFormatKind, designMode: TemplateDesignModeKind) => {
    if (!menu) return;
    if (menu.isLocked) {
      getMenuManager()?.showAlert?.("🔒 Étape verrouillée : l'importation est désactivée.");
      return;
    }
    const targetTable = menu.table;
    pendingImportRef.current = { table: targetTable, format, designMode };
    setMenu(null);
    setOpenSubmenu(null);
    if (fileInputRef.current) {
      fileInputRef.current.accept = format === 'word-tables' || format === 'word-report' ? '.doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document' : '.xlsx,.xls,.xlsm,.ods,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel';
      fileInputRef.current.click();
    }
  };

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const pending = pendingImportRef.current;
    pendingImportRef.current = null;
    if (!file || !pending || !window.eauditMissionTemplatesAPI) return;

    setBusyMessage(`Importation ${file.name}...`);
    try {
      const res = await window.eauditMissionTemplatesAPI.importToTable(pending.table, file, pending.format, pending.designMode);
      const sheetInfo = typeof res.sheetCount === 'number' && res.sheetCount > 1 ? ` · ${res.sheetCount} onglet(s)` : '';
      getMenuManager()?.showQuickNotification?.(`✅ Importé : ${res.fileName} (${res.tableCount} table(s)${sheetInfo})`);
    } catch (err) {
      getMenuManager()?.showAlert?.(`❌ Erreur d'importation : ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusyMessage(null);
    }
  };

  const triggerIntegraleImportPicker = () => {
    if (!menu) return;
    if (menu.isLocked) {
      getMenuManager()?.showAlert?.("🔒 Étape verrouillée : l'importation est désactivée.");
      return;
    }
    integraleTargetTableRef.current = menu.table;
    setMenu(null);
    setOpenSubmenu(null);
    integraleInputRef.current?.click();
  };

  const handleIntegraleFilesPicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    const targetTable = integraleTargetTableRef.current;
    integraleTargetTableRef.current = null;
    if (files.length === 0) return;
    if (!window.eauditMissionTemplatesAPI?.importMissionStepsIntegrale) {
      getMenuManager()?.showAlert?.('❌ Module Import intégral non initialisé.');
      return;
    }

    setBusyMessage(`Import intégral (${files.length} fichier(s)) en cours...`);
    try {
      const res = await window.eauditMissionTemplatesAPI.importMissionStepsIntegrale(targetTable, files, (idx, total, fileName) => {
        setBusyMessage(`Import intégral (${idx}/${total}) : ${fileName}`);
      });
      const actionWord = res.createdNewAccordion ? 'créé' : 'enrichi';
      const errNote = res.errors.length > 0 ? ` · ${res.errors.length} ignoré(s)` : '';
      getMenuManager()?.showQuickNotification?.(`✅ Import intégral : ${res.importedCount} étape(s) ajoutée(s) · accordéon ${actionWord} (${res.totalSections} étape(s))${errNote}`);
      if (res.errors.length > 0) {
        getMenuManager()?.showAlert?.(`⚠️ ${res.errors.length} fichier(s) non importé(s) :\n${res.errors.slice(0, 4).join('\n')}`);
      }
    } catch (err) {
      getMenuManager()?.showAlert?.(`❌ Erreur import intégral : ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusyMessage(null);
    }
  };

  const handleExport = async (format: TemplateFormatKind, designMode: TemplateDesignModeKind) => {
    if (!menu || !window.eauditMissionTemplatesAPI) return;
    const targetTable = menu.table;
    setMenu(null);
    setOpenSubmenu(null);
    setBusyMessage('Exportation étape mission...');
    try {
      const res = await window.eauditMissionTemplatesAPI.exportFromTable(targetTable, format, designMode);
      const sheetInfo = typeof res.sheetCount === 'number' && res.sheetCount > 1 ? ` · ${res.sheetCount} onglet(s)` : '';
      getMenuManager()?.showQuickNotification?.(`✅ Exporté : ${res.filename} (${res.tableCount} table(s)${sheetInfo})`);
    } catch (err) {
      getMenuManager()?.showAlert?.(`❌ Erreur d'exportation : ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusyMessage(null);
    }
  };

  const handleExportIntegrale = async () => {
    if (!menu || !window.eauditMissionTemplatesAPI?.exportMissionStepsIntegrale) {
      getMenuManager()?.showAlert?.('❌ Module Export intégral non initialisé.');
      return;
    }
    const targetTable = menu.table;
    setMenu(null);
    setOpenSubmenu(null);
    setBusyMessage("Préparation de l'export intégral des étapes...");
    try {
      const res = await window.eauditMissionTemplatesAPI.exportMissionStepsIntegrale(targetTable, (idx, total, stepTitle) => {
        setBusyMessage(`Export intégral (${idx}/${total}) : ${stepTitle}`);
      });
      const skippedNote = res.skippedCount > 0 ? ` (${res.skippedCount} ignorée(s))` : '';
      getMenuManager()?.showQuickNotification?.(`✅ Export intégral terminé : ${res.exportedCount} étape(s) exportée(s)${skippedNote}`);
    } catch (err) {
      getMenuManager()?.showAlert?.(`❌ Erreur export intégral : ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusyMessage(null);
    }
  };

  const requestDeleteStep = (kind: 'single' | 'all') => {
    if (!menu) return;
    if (menu.isLocked) {
      getMenuManager()?.showAlert?.('🔒 Étape verrouillée : suppression désactivée.');
      return;
    }
    const targetTable = menu.table;
    setMenu(null);
    setOpenSubmenu(null);
    setConfirmDelete({ kind, targetTable });
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    const { kind, targetTable } = confirmDelete;
    setConfirmDelete(null);

    if (kind === 'single') {
      if (!window.eauditMissionTemplatesAPI?.deleteMissionStep) {
        getMenuManager()?.showAlert?.('❌ Module Suppression non initialisé.');
        return;
      }
      setBusyMessage("Suppression de l'étape de mission...");
      try {
        const res = await window.eauditMissionTemplatesAPI.deleteMissionStep(targetTable);
        getMenuManager()?.showQuickNotification?.(`🗑️ Étape supprimée : ${res.deletedStepTitle}`);
      } catch (err) {
        getMenuManager()?.showAlert?.(`❌ Erreur suppression : ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        setBusyMessage(null);
      }
    } else {
      if (!window.eauditMissionTemplatesAPI?.deleteAllMissionStepsIntegrale) {
        getMenuManager()?.showAlert?.('❌ Module Suppression intégrale non initialisé.');
        return;
      }
      setBusyMessage('Suppression intégrale des étapes de mission...');
      try {
        const res = await window.eauditMissionTemplatesAPI.deleteAllMissionStepsIntegrale(targetTable);
        getMenuManager()?.showQuickNotification?.(`🗑️ ${res.deletedCount} étape(s) supprimée(s) · section couverture conservée`);
      } catch (err) {
        getMenuManager()?.showAlert?.(`❌ Erreur suppression intégrale : ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        setBusyMessage(null);
      }
    }
  };

  const runBaseQuickAction = (fn?: () => void | Promise<void>) => {
    setMenu(null);
    setOpenSubmenu(null);
    if (fn) {
      void Promise.resolve(fn()).catch((err) => {
        getMenuManager()?.showAlert?.(`❌ Erreur : ${err instanceof Error ? err.message : String(err)}`);
      });
    }
  };

  return (
    <>
      <input ref={fileInputRef} type='file' hidden className='hidden' onChange={(e) => void handleFilePicked(e)} />
      <input ref={integraleInputRef} type='file' multiple hidden accept='.doc,.docx,.xlsx,.xls,.xlsm,.ods,.csv,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel' className='hidden' onChange={(e) => void handleIntegraleFilesPicked(e)} />

      {busyMessage && (
        <div className='fixed right-5 top-5 z-[25500] flex items-center gap-2.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-2xl'>
          <Loader2 className='h-4 w-4 animate-spin text-sky-400' aria-hidden='true' />
          <span>{busyMessage}</span>
        </div>
      )}

      {menu && (
        <div ref={menuRef} role='menu' aria-label='Menu contextuel Templates' style={{ left: `${menu.x}px`, top: `${menu.y}px` }} onClick={(e) => e.stopPropagation()} className='fixed z-[15000] w-[276px] rounded-xl border border-slate-700 bg-slate-900 p-1.5 text-xs text-slate-100 shadow-2xl'>
          <div className='flex items-center justify-between gap-2 border-b border-slate-800 px-2.5 py-1.5'>
            <div className='min-w-0 flex-1'>
              <div className='truncate font-semibold text-white'>Templates · Ligne {menu.row + 1}</div>
              <div className='truncate text-[10px] text-slate-400'>Colonne : {menu.colHeader}</div>
            </div>
            <div className='flex shrink-0 items-center gap-1'>
              <button type='button' onClick={handleSwitchBackToBase} title='Basculer vers le menu contextuel de base (Menu Table)' className='inline-flex items-center gap-1 rounded-md border border-slate-600 bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300 transition-colors hover:border-slate-500 hover:bg-slate-700 cursor-pointer'>
                <ArrowLeftRight className='h-3 w-3' aria-hidden='true' />
                <span>Switch menu</span>
              </button>
              <button
                type='button'
                onClick={() => {
                  setMenu(null);
                  setOpenSubmenu(null);
                }}
                title='Fermer'
                className='rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer'
              >
                <X className='h-3.5 w-3.5' aria-hidden='true' />
              </button>
            </div>
          </div>

          <div className='space-y-0.5 py-1'>
            {!menu.isLocked && (
              <>
                <button type='button' role='menuitem' onClick={() => runBaseQuickAction(() => getMenuManager()?.enableCellEditing?.())} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-slate-800 cursor-pointer'>
                  <Pencil className='h-3.5 w-3.5 text-amber-400' aria-hidden='true' />
                  <span>Activer l&apos;édition rapide</span>
                </button>
                <button type='button' role='menuitem' onClick={() => runBaseQuickAction(() => getMenuManager()?.disableCellEditing?.())} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-slate-800 cursor-pointer'>
                  <Check className='h-3.5 w-3.5 text-sky-400' aria-hidden='true' />
                  <span>Terminer l&apos;édition</span>
                </button>

                <div className='my-1 border-t border-slate-800' />
                <button type='button' role='menuitem' onClick={() => runBaseQuickAction(() => getMenuManager()?.insertRowBelow?.())} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-slate-800 cursor-pointer'>
                  <ArrowDown className='h-3.5 w-3.5 text-emerald-400' aria-hidden='true' />
                  <span>Insérer une ligne en dessous</span>
                </button>
                <button type='button' role='menuitem' onClick={() => runBaseQuickAction(() => getMenuManager()?.duplicateSelectedRow?.())} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left hover:bg-slate-800 cursor-pointer'>
                  <Copy className='h-3.5 w-3.5 text-violet-400' aria-hidden='true' />
                  <span>Dupliquer cette ligne</span>
                </button>
                <button type='button' role='menuitem' onClick={() => runBaseQuickAction(() => getMenuManager()?.deleteSelectedRow?.())} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-red-300 hover:bg-red-950/60 cursor-pointer'>
                  <Trash2 className='h-3.5 w-3.5 text-red-400' aria-hidden='true' />
                  <span>Supprimer cette ligne</span>
                </button>
              </>
            )}

            <div className='my-1 border-t border-slate-800' />
            <button type='button' role='menuitem' onClick={() => void handleCopyText(menu.cell?.textContent?.trim() || '—', 'Cellule copiée')} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-slate-200 hover:bg-slate-800 cursor-pointer'>
              <Copy className='h-3.5 w-3.5 text-slate-400' aria-hidden='true' />
              <span>Copier cette cellule</span>
            </button>
            <button
              type='button'
              role='menuitem'
              onClick={() => {
                const tr = menu.cell?.closest('tr') || menu.table?.querySelectorAll('tr')[menu.row];
                const cells = tr ? Array.from(tr.querySelectorAll('td, th')).map((c) => c.textContent?.trim() || '') : [];
                void handleCopyText(cells.join(' | '), 'Ligne copiée');
              }}
              className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-slate-200 hover:bg-slate-800 cursor-pointer'
            >
              <Copy className='h-3.5 w-3.5 text-slate-400' aria-hidden='true' />
              <span>Copier toute la ligne</span>
            </button>
            <button
              type='button'
              role='menuitem'
              onClick={() => {
                if (!menu.table) return;
                const parsed = extractParsedTableFromDomElement(menu.table, 0);
                void handleCopyText(tablesToMarkdown([parsed]), 'Tableau Markdown copié');
              }}
              className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-slate-200 hover:bg-slate-800 cursor-pointer'
            >
              <Table2 className='h-3.5 w-3.5 text-sky-400' aria-hidden='true' />
              <span>Copier la table (Markdown)</span>
            </button>

            <div className='my-1 border-t border-slate-800' />

            {!menu.isLocked && (
              <div>
                <button type='button' role='menuitem' aria-expanded={openSubmenu === 'import'} onClick={() => setOpenSubmenu((prev) => (prev === 'import' ? null : 'import'))} className='flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sky-300 hover:bg-slate-800 cursor-pointer'>
                  <span className='flex items-center gap-2'>
                    <FileUp className='h-3.5 w-3.5 text-sky-400' aria-hidden='true' />
                    <span>Importer étape mission</span>
                  </span>
                  <ChevronRight className={`h-3.5 w-3.5 text-slate-400 transition-transform ${openSubmenu === 'import' ? 'rotate-90' : ''}`} aria-hidden='true' />
                </button>
                {openSubmenu === 'import' && (
                  <div role='menu' aria-label="Formats d'import" className='mx-1.5 my-1 space-y-0.5 rounded-lg border border-slate-800 bg-slate-950 p-1'>
                    <div className='px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-slate-400'>Standard</div>
                    <button type='button' role='menuitem' onClick={() => triggerImportPicker('word-tables', 'without-design')} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer'>
                      <FileText className='h-3.5 w-3.5 text-sky-400' aria-hidden='true' />
                      <span>Word · Tables (.doc / .docx)</span>
                    </button>
                    <button type='button' role='menuitem' onClick={() => triggerImportPicker('word-report', 'without-design')} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer'>
                      <BookOpen className='h-3.5 w-3.5 text-rose-400' aria-hidden='true' />
                      <span>Word · Rapport (.doc / .docx)</span>
                    </button>
                    <button type='button' role='menuitem' onClick={() => triggerImportPicker('excel', 'without-design')} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer'>
                      <FileSpreadsheet className='h-3.5 w-3.5 text-emerald-400' aria-hidden='true' />
                      <span>Excel (.xlsx / .xls)</span>
                    </button>
                    <button type='button' role='menuitem' onClick={() => triggerImportPicker('excel-multi', 'without-design')} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer'>
                      <FileSpreadsheet className='h-3.5 w-3.5 text-emerald-300' aria-hidden='true' />
                      <span>Excel · Multi-onglets (.xlsx / .xls)</span>
                    </button>
                    <div className='my-0.5 border-t border-slate-800' />
                    <div className='px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-amber-300'>Avec [Modélisation design]</div>
                    <button type='button' role='menuitem' onClick={() => triggerImportPicker('word-tables', 'with-design')} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-amber-100 hover:bg-slate-800 cursor-pointer'>
                      <FileText className='h-3.5 w-3.5 text-sky-300' aria-hidden='true' />
                      <span>Word · Tables + Design</span>
                    </button>
                    <button type='button' role='menuitem' onClick={() => triggerImportPicker('word-report', 'with-design')} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-amber-100 hover:bg-slate-800 cursor-pointer'>
                      <BookOpen className='h-3.5 w-3.5 text-rose-300' aria-hidden='true' />
                      <span>Word · Rapport + Design</span>
                    </button>
                    <button type='button' role='menuitem' onClick={() => triggerImportPicker('excel', 'with-design')} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-amber-100 hover:bg-slate-800 cursor-pointer'>
                      <FileSpreadsheet className='h-3.5 w-3.5 text-emerald-300' aria-hidden='true' />
                      <span>Excel + Design (.xlsx)</span>
                    </button>
                    <button type='button' role='menuitem' onClick={() => triggerImportPicker('excel-multi', 'with-design')} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-amber-100 hover:bg-slate-800 cursor-pointer'>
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
            )}

            <div>
              <button type='button' role='menuitem' aria-expanded={openSubmenu === 'export'} onClick={() => setOpenSubmenu((prev) => (prev === 'export' ? null : 'export'))} className='flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-rose-300 hover:bg-slate-800 cursor-pointer'>
                <span className='flex items-center gap-2'>
                  <FileDown className='h-3.5 w-3.5 text-rose-400' aria-hidden='true' />
                  <span>Exporter étape mission</span>
                </span>
                <ChevronRight className={`h-3.5 w-3.5 text-slate-400 transition-transform ${openSubmenu === 'export' ? 'rotate-90' : ''}`} aria-hidden='true' />
              </button>
              {openSubmenu === 'export' && (
                <div role='menu' aria-label="Formats d'export" className='mx-1.5 my-1 space-y-0.5 rounded-lg border border-slate-800 bg-slate-950 p-1'>
                  <div className='px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-slate-400'>Standard</div>
                  <button type='button' role='menuitem' onClick={() => void handleExport('word-tables', 'without-design')} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer'>
                    <FileText className='h-3.5 w-3.5 text-sky-400' aria-hidden='true' />
                    <span>Word · Tables (.doc)</span>
                  </button>
                  <button type='button' role='menuitem' onClick={() => void handleExport('word-report', 'without-design')} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer'>
                    <BookOpen className='h-3.5 w-3.5 text-rose-400' aria-hidden='true' />
                    <span>Word · Rapport (.doc)</span>
                  </button>
                  <button type='button' role='menuitem' onClick={() => void handleExport('excel', 'without-design')} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer'>
                    <FileSpreadsheet className='h-3.5 w-3.5 text-emerald-400' aria-hidden='true' />
                    <span>Excel (.xlsx)</span>
                  </button>
                  <button type='button' role='menuitem' onClick={() => void handleExport('excel-multi', 'without-design')} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer'>
                    <FileSpreadsheet className='h-3.5 w-3.5 text-emerald-300' aria-hidden='true' />
                    <span>Excel · Multi-onglets (.xlsx)</span>
                  </button>
                  <div className='my-0.5 border-t border-slate-800' />
                  <div className='px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-amber-300'>Avec [Modélisation design]</div>
                  <button type='button' role='menuitem' onClick={() => void handleExport('word-tables', 'with-design')} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-amber-100 hover:bg-slate-800 cursor-pointer'>
                    <FileText className='h-3.5 w-3.5 text-sky-300' aria-hidden='true' />
                    <span>Word · Tables + Design</span>
                  </button>
                  <button type='button' role='menuitem' onClick={() => void handleExport('word-report', 'with-design')} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-amber-100 hover:bg-slate-800 cursor-pointer'>
                    <BookOpen className='h-3.5 w-3.5 text-rose-300' aria-hidden='true' />
                    <span>Word · Rapport + Design</span>
                  </button>
                  <button type='button' role='menuitem' onClick={() => void handleExport('excel', 'with-design')} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-amber-100 hover:bg-slate-800 cursor-pointer'>
                    <FileSpreadsheet className='h-3.5 w-3.5 text-emerald-300' aria-hidden='true' />
                    <span>Excel + Design (.xlsx)</span>
                  </button>
                  <button type='button' role='menuitem' onClick={() => void handleExport('excel-multi', 'with-design')} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] text-amber-100 hover:bg-slate-800 cursor-pointer'>
                    <FileSpreadsheet className='h-3.5 w-3.5 text-teal-300' aria-hidden='true' />
                    <span>Excel · Multi-onglets + Design</span>
                  </button>
                  <div className='my-0.5 border-t border-slate-800' />
                  <div className='px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-emerald-300'>Dossier complet (Accordéon)</div>
                  <button type='button' role='menuitem' onClick={() => void handleExportIntegrale()} className='flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] font-semibold text-emerald-200 hover:bg-slate-800 cursor-pointer'>
                    <Layers className='h-3.5 w-3.5 text-emerald-400' aria-hidden='true' />
                    <span>Export étape mission intégrale</span>
                  </button>
                </div>
              )}
            </div>

            {!menu.isLocked && (
              <>
                <div className='my-1 border-t border-slate-800' />
                <button type='button' role='menuitem' onClick={() => requestDeleteStep('single')} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-rose-300 hover:bg-red-950/60 cursor-pointer'>
                  <Trash2 className='h-3.5 w-3.5 text-rose-400' aria-hidden='true' />
                  <span>Supprimer étape de mission</span>
                </button>
                <button type='button' role='menuitem' onClick={() => requestDeleteStep('all')} className='flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-red-300 hover:bg-red-950/60 cursor-pointer'>
                  <Trash2 className='h-3.5 w-3.5 text-red-400' aria-hidden='true' />
                  <span>Suppression intégrale des étapes mission</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {confirmDelete && (
        <div role='dialog' aria-modal='true' aria-label='Confirmation de suppression' onClick={() => setConfirmDelete(null)} className='fixed inset-0 z-[26000] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs'>
          <div onClick={(e) => e.stopPropagation()} className='w-full max-w-md rounded-xl border border-slate-700 bg-slate-900 p-5 text-slate-100 shadow-2xl'>
            <div className='flex items-start gap-3'>
              <div className='flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-950/70 text-red-400'>
                <Trash2 className='h-4 w-4' aria-hidden='true' />
              </div>
              <div className='min-w-0 flex-1'>
                <h3 className='text-sm font-semibold text-white'>{confirmDelete.kind === 'all' ? 'Suppression intégrale des étapes mission' : 'Supprimer étape de mission'}</h3>
                <p className='mt-1.5 text-xs leading-relaxed text-slate-300'>{confirmDelete.kind === 'all' ? 'Voulez-vous supprimer toutes les étapes de mission avec leurs sections et ne laisser que la section couverture ?' : 'Voulez-vous supprimer cette étape de mission ainsi que sa section ?'}</p>
              </div>
            </div>
            <div className='mt-5 flex items-center justify-end gap-2'>
              <button type='button' onClick={() => setConfirmDelete(null)} className='rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer'>
                Annuler
              </button>
              <button type='button' onClick={() => void handleConfirmDelete()} className='rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-500 cursor-pointer'>
                {confirmDelete.kind === 'all' ? 'Tout supprimer' : 'Supprimer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default TemplateChatContextMenu;
