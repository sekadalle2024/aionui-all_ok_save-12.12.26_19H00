import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Archive,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  ArrowUp,
  BarChart3,
  BookMarked,
  BookOpen,
  CalendarPlus,
  CalendarRange,
  Check,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  ClipboardCheck,
  ClipboardCopy,
  ClipboardList,
  Clock,
  CopyPlus,
  Database,
  Dices,
  Download,
  FileDown,
  FileSpreadsheet,
  FileText,
  FileUp,
  Filter,
  FolderKanban,
  FolderUp,
  GanttChart,
  Hash,
  History,
  Info,
  Layers,
  Link2,
  ListTodo,
  Lock,
  Mail,
  Maximize2,
  MessageSquareWarning,
  Monitor,
  Move,
  Palette,
  PanelRight,
  Pencil,
  PenLine,
  Plus,
  Redo2,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  SquarePen,
  Table2,
  Trash2,
  Undo2,
  Unlock,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { WORKFLOW_DEMO_NATURE_CATALOG } from '../data/frozenWorkflowDemoData';
import type {
  WorkflowDemoContextMenuState,
  WorkflowDemoNodeStatus,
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
  collectDemoDocumentDescendants,
  findDemoNodePath,
} from '../utils/workflowDemoTreeOps';

interface WorkflowDemoContextMenuProps {
  contextMenu: WorkflowDemoContextMenuState;
  trees: WorkflowDemoTreeNode[];
  checkedCount: number;
  activeThemeId: WorkflowDemoThemeId;
  activeViewMode: WorkflowDemoViewMode;
  onClose: () => void;
  onExpandBranch: (node: WorkflowDemoTreeNode) => void;
  onCollapseBranch: (node: WorkflowDemoTreeNode) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  onSelectAll: () => void;
  onClearChecked: () => void;
  onSelectTheme: (themeId: WorkflowDemoThemeId) => void;
  onDemoAction: (actionLabel: string, node: WorkflowDemoTreeNode | null) => void;
}

export const WorkflowDemoContextMenu: React.FC<WorkflowDemoContextMenuProps> = ({
  contextMenu,
  trees,
  checkedCount,
  activeThemeId,
  activeViewMode,
  onClose,
  onExpandBranch,
  onCollapseBranch,
  onExpandAll,
  onCollapseAll,
  onSelectAll,
  onClearChecked,
  onSelectTheme,
  onDemoAction,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number }>({
    left: contextMenu.x,
    top: contextMenu.y,
  });

  // Sous-menus accordéon navigables dans le menu contextuel
  const [showCollectionSubmenu, setShowCollectionSubmenu] = useState(false);
  const [showExportEtatSubmenu, setShowExportEtatSubmenu] = useState(false);
  const [showModeViewSubmenu, setShowModeViewSubmenu] = useState(false);
  const [showThemeSubmenu, setShowThemeSubmenu] = useState(false);
  const [showSuiviRecosSubmenu, setShowSuiviRecosSubmenu] = useState(false);
  const [showPlanAuditSubmenu, setShowPlanAuditSubmenu] = useState(false);
  const [showRiskMgmtSubmenu, setShowRiskMgmtSubmenu] = useState(false);
  const [showMissionAuditSubmenu, setShowMissionAuditSubmenu] = useState(false);
  const [showStepImportSubmenu, setShowStepImportSubmenu] = useState(false);
  const [showStepExportSubmenu, setShowStepExportSubmenu] = useState(false);
  const [showStepDesignSubmenu, setShowStepDesignSubmenu] = useState(false);
  const [showServiceAuditSubmenu, setShowServiceAuditSubmenu] = useState(false);
  const [showStatusSubmenu, setShowStatusSubmenu] = useState(false);
  const [showNatureSubmenu, setShowNatureSubmenu] = useState(false);

  const activeTheme = getWorkflowDemoTheme(activeThemeId);
  const themeVars = getWorkflowDemoThemeStyleVars(activeTheme);

  const closeAllAccordions = () => {
    setShowCollectionSubmenu(false);
    setShowExportEtatSubmenu(false);
    setShowModeViewSubmenu(false);
    setShowThemeSubmenu(false);
    setShowSuiviRecosSubmenu(false);
    setShowPlanAuditSubmenu(false);
    setShowRiskMgmtSubmenu(false);
    setShowMissionAuditSubmenu(false);
    setShowServiceAuditSubmenu(false);
  };

  // Repositionnement automatique dans la fenêtre pour éviter tout débordement à droite ou en bas
  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const margin = 8;
    const maxLeft = Math.max(margin, window.innerWidth - rect.width - margin);
    const maxTop = Math.max(margin, window.innerHeight - rect.height - margin);
    setPosition({
      left: Math.min(Math.max(margin, contextMenu.x), maxLeft),
      top: Math.min(Math.max(margin, contextMenu.y), maxTop),
    });
  }, [
    contextMenu.x,
    contextMenu.y,
    showCollectionSubmenu,
    showExportEtatSubmenu,
    showModeViewSubmenu,
    showThemeSubmenu,
    showSuiviRecosSubmenu,
    showPlanAuditSubmenu,
    showRiskMgmtSubmenu,
    showMissionAuditSubmenu,
    showStepImportSubmenu,
    showStepExportSubmenu,
    showStepDesignSubmenu,
    showServiceAuditSubmenu,
    showStatusSubmenu,
    showNatureSubmenu,
  ]);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const ctxNode = contextMenu.node;
  const path = ctxNode ? findDemoNodePath(trees, ctxNode.id) : null;
  const ctxRootId = path?.[0]?.id;

  const showSuiviRecosWf =
    !ctxNode ||
    ctxNode.natureId === 'suivi-recos' ||
    Boolean(ctxNode.isRecoItem) ||
    ctxNode.nodeType === 'root' ||
    ctxNode.nodeType === 'exercice';

  const showPlanAuditWf =
    !ctxNode ||
    ctxNode.natureId === 'plan-audit' ||
    Boolean(ctxNode.isPlanMission) ||
    ctxNode.nodeType === 'exercice' ||
    ctxNode.nodeType === 'root';

  const showRiskMgmtWf =
    !ctxNode ||
    ctxNode.natureId === 'risk-management' ||
    Boolean(ctxNode.isRiskItem) ||
    ctxNode.nodeType === 'root' ||
    ctxNode.nodeType === 'exercice';

  const hasDescendantSteps = Boolean(
    ctxNode &&
      ctxNode.nodeType !== 'document' &&
      ctxNode.nodeType !== 'root' &&
      collectDemoDocumentDescendants(ctxNode).some((d) => Boolean(d.isMissionStep))
  );

  const showMissionAuditWf = Boolean(
    ctxNode &&
      ctxNode.nodeType !== 'root' &&
      (ctxNode.isMissionStep || ctxNode.nodeType === 'document' || hasDescendantSteps)
  );

  const showServiceAuditWf =
    !ctxNode ||
    ctxRootId === 'demo-root-service-audit' ||
    ctxNode.id === 'demo-root-service-audit' ||
    ctxNode.natureId === 'service-audit';

  const triggerInertAction = (label: string) => {
    onDemoAction(label, ctxNode);
    onClose();
  };

  const rowClass =
    'flex w-full items-center gap-2.5 px-3 py-1.5 text-left transition-colors hover:bg-[var(--wfd-tree-hover)] cursor-pointer';
  const subRowClass =
    'flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[11px] transition-colors hover:bg-[var(--wfd-tree-hover)] cursor-pointer';

  const menuContent = (
    <div
      ref={menuRef}
      role="menu"
      data-light={activeTheme.isLight ? 'true' : 'false'}
      aria-label={
        ctxNode ? `Actions pour ${ctxNode.label}` : 'Menu contextuel Workflow Documentaire'
      }
      style={{
        ...themeVars,
        left: `${position.left}px`,
        top: `${position.top}px`,
      }}
      className="wfd-context-menu wfd-scroll fixed z-[9990] max-h-[82vh] w-[288px] overflow-y-auto rounded-xl border py-1.5 text-xs shadow-2xl"
    >
      {/* En-tête du menu contextuel */}
      <div
        className="flex items-center justify-between gap-2 border-b px-3 py-1.5"
        style={{ borderColor: 'var(--wfd-panel-border)' }}
      >
        <span
          className="truncate text-[11px] font-medium"
          style={{ color: 'var(--wfd-panel-muted)' }}
          title={ctxNode ? ctxNode.label : 'Arborescence des Workflows'}
        >
          {ctxNode
            ? ctxNode.nodeType === 'signature'
              ? `[${ctxNode.label}]`
              : ctxNode.label
            : 'Arborescence des Workflows'}
        </span>
        <span
          className="shrink-0 rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider"
          style={{
            backgroundColor: 'var(--wfd-badge-bg)',
            color: 'var(--wfd-badge-text)',
          }}
        >
          Démo
        </span>
      </div>

      {/* Historique & Navigation arborescente */}
      <div className="py-1">
        <button
          type="button"
          role="menuitem"
          onClick={() => triggerInertAction('Annuler (Ctrl+Z)')}
          className={rowClass}
        >
          <Undo2
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: 'var(--wfd-ctx-icon-muted)' }}
            aria-hidden="true"
          />
          <span className="truncate">Annuler (Ctrl+Z)</span>
        </button>

        <button
          type="button"
          role="menuitem"
          onClick={() => triggerInertAction('Rétablir (Ctrl+Y)')}
          className={rowClass}
        >
          <Redo2
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: 'var(--wfd-ctx-icon-muted)' }}
            aria-hidden="true"
          />
          <span className="truncate">Rétablir (Ctrl+Y)</span>
        </button>

        <div
          className="my-1 border-t"
          style={{ borderColor: 'var(--wfd-panel-border)' }}
        />

        {ctxNode && ctxNode.children && ctxNode.children.length > 0 && (
          <>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onExpandBranch(ctxNode);
                onClose();
              }}
              className={rowClass}
            >
              <ChevronsUpDown
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                aria-hidden="true"
              />
              <span>Déplier la branche</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onCollapseBranch(ctxNode);
                onClose();
              }}
              className={rowClass}
            >
              <ChevronsDownUp
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                aria-hidden="true"
              />
              <span>Replier la branche</span>
            </button>
          </>
        )}

        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onExpandAll();
            onClose();
          }}
          className={rowClass}
        >
          <ChevronsUpDown
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: 'var(--wfd-ctx-icon-accent)' }}
            aria-hidden="true"
          />
          <span>Tout déplier</span>
        </button>
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onCollapseAll();
            onClose();
          }}
          className={rowClass}
        >
          <ChevronsDownUp
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: 'var(--wfd-ctx-icon-accent)' }}
            aria-hidden="true"
          />
          <span>Tout replier</span>
        </button>
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            if (checkedCount > 0) onClearChecked();
            else onSelectAll();
            onClose();
          }}
          className={rowClass}
        >
          {checkedCount > 0 ? (
            <X
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: 'var(--wfd-ctx-icon-accent)' }}
              aria-hidden="true"
            />
          ) : (
            <Check
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: 'var(--wfd-ctx-icon-accent)' }}
              aria-hidden="true"
            />
          )}
          <span>{checkedCount > 0 ? 'Tout décocher' : 'Tout cocher'}</span>
        </button>
      </div>

      {/* Section : Collection documentaire */}
      <div
        className="border-y py-1"
        style={{
          borderColor: 'var(--wfd-panel-border)',
          backgroundColor: 'var(--wfd-panel-bg)',
        }}
      >
        <button
          type="button"
          role="menuitem"
          aria-expanded={showCollectionSubmenu}
          onClick={() => setShowCollectionSubmenu((v) => !v)}
          className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left transition-colors hover:bg-[var(--wfd-tree-hover)] cursor-pointer"
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Layers
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: 'var(--wfd-ctx-icon-accent)' }}
              aria-hidden="true"
            />
            <span className="truncate font-semibold">Collection documentaire</span>
          </span>
          <ChevronRight
            className={`h-3.5 w-3.5 shrink-0 transition-transform ${
              showCollectionSubmenu ? 'rotate-90' : ''
            }`}
            style={{ color: 'var(--wfd-ctx-icon-muted)' }}
            aria-hidden="true"
          />
        </button>

        {showCollectionSubmenu && (
          <div
            role="menu"
            aria-label="Actions Collection documentaire"
            className="mx-2 my-1 space-y-0.5 rounded-lg border p-1.5"
            style={{
              borderColor: 'var(--wfd-panel-border)',
              backgroundColor: 'var(--wfd-panel-elevated)',
            }}
          >
            {[
              { label: 'Créer collection', Icon: Layers },
              { label: 'Ajouter dans collection', Icon: Plus },
              { label: 'Fusionner collection', Icon: Layers },
              { label: 'Dupliquer collection', Icon: CopyPlus },
              { label: 'Intégrer collection', Icon: Database },
              { label: 'Exporter collection', Icon: Archive },
              { label: 'Importer fichier dans collection', Icon: Upload },
              { label: 'Importer dossier dans collection', Icon: FolderUp },
            ].map(({ label, Icon }) => (
              <button
                key={label}
                type="button"
                role="menuitem"
                onClick={() => triggerInertAction(label)}
                className={subRowClass}
              >
                <Icon
                  className="h-3.5 w-3.5 shrink-0"
                  style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                  aria-hidden="true"
                />
                <span>{label}</span>
              </button>
            ))}
            <div
              className="my-1 border-t"
              style={{ borderColor: 'var(--wfd-panel-border)' }}
            />
            <button
              type="button"
              role="menuitem"
              onClick={() => triggerInertAction('Supprimer collection')}
              className={subRowClass}
              style={{ color: 'var(--wfd-ctx-icon-danger)' }}
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Supprimer collection</span>
            </button>
          </div>
        )}
      </div>

      {/* Section : Exporter état */}
      <div
        className="border-b py-1"
        style={{
          borderColor: 'var(--wfd-panel-border)',
          backgroundColor: 'var(--wfd-panel-bg)',
        }}
      >
        <button
          type="button"
          role="menuitem"
          aria-expanded={showExportEtatSubmenu}
          onClick={() => setShowExportEtatSubmenu((v) => !v)}
          className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left transition-colors hover:bg-[var(--wfd-tree-hover)] cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            <Download
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: 'var(--wfd-ctx-icon-accent)' }}
              aria-hidden="true"
            />
            <span className="font-semibold">Exporter état</span>
          </span>
          <ChevronRight
            className={`h-3.5 w-3.5 shrink-0 transition-transform ${
              showExportEtatSubmenu ? 'rotate-90' : ''
            }`}
            style={{ color: 'var(--wfd-ctx-icon-muted)' }}
            aria-hidden="true"
          />
        </button>

        {showExportEtatSubmenu && (
          <div
            className="mx-2 my-1 space-y-1.5 rounded-lg border p-1.5"
            style={{
              borderColor: 'var(--wfd-panel-border)',
              backgroundColor: 'var(--wfd-panel-elevated)',
            }}
          >
            <div>
              <div
                className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--wfd-panel-muted)' }}
              >
                Suivi des recos
              </div>
              <div className="mt-0.5 space-y-0.5 pl-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => triggerInertAction('Exporter état · Suivi recos (.xlsx)')}
                  className={`${subRowClass} justify-between`}
                >
                  <span className="flex items-center gap-2">
                    <FileSpreadsheet
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                    />
                    <span>Table</span>
                  </span>
                  <span
                    className="font-mono text-[10px]"
                    style={{ color: 'var(--wfd-panel-muted)' }}
                  >
                    .xlsx
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => triggerInertAction('Exporter état · Suivi recos (.pdf)')}
                  className={`${subRowClass} justify-between`}
                >
                  <span className="flex items-center gap-2">
                    <BarChart3
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                    />
                    <span>Dashboard</span>
                  </span>
                  <span
                    className="font-mono text-[10px]"
                    style={{ color: 'var(--wfd-panel-muted)' }}
                  >
                    .pdf
                  </span>
                </button>
              </div>
            </div>

            <div
              className="border-t pt-1"
              style={{ borderColor: 'var(--wfd-panel-border)' }}
            >
              <div
                className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--wfd-panel-muted)' }}
              >
                Plan d’audit
              </div>
              <div className="mt-0.5 space-y-0.5 pl-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => triggerInertAction('Exporter état · Plan audit (.xlsx)')}
                  className={`${subRowClass} justify-between`}
                >
                  <span className="flex items-center gap-2">
                    <FileSpreadsheet
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                    />
                    <span>Table</span>
                  </span>
                  <span
                    className="font-mono text-[10px]"
                    style={{ color: 'var(--wfd-panel-muted)' }}
                  >
                    .xlsx
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => triggerInertAction('Exporter état · Plan audit (.pdf)')}
                  className={`${subRowClass} justify-between`}
                >
                  <span className="flex items-center gap-2">
                    <GanttChart
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                    />
                    <span>Dashboard</span>
                  </span>
                  <span
                    className="font-mono text-[10px]"
                    style={{ color: 'var(--wfd-panel-muted)' }}
                  >
                    .pdf
                  </span>
                </button>
              </div>
            </div>

            <div
              className="border-t pt-1"
              style={{ borderColor: 'var(--wfd-panel-border)' }}
            >
              <div
                className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--wfd-panel-muted)' }}
              >
                Document &amp; Étape de mission
              </div>
              <div className="mt-0.5 space-y-0.5 pl-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => triggerInertAction('Exporter Document Word (.docx)')}
                  className={`${subRowClass} justify-between`}
                >
                  <span className="flex items-center gap-2">
                    <FileText
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                    />
                    <span>Document / Dossier Word</span>
                  </span>
                  <span
                    className="font-mono text-[10px]"
                    style={{ color: 'var(--wfd-panel-muted)' }}
                  >
                    .docx
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => triggerInertAction('Exporter Document PDF (.pdf)')}
                  className={`${subRowClass} justify-between`}
                >
                  <span className="flex items-center gap-2">
                    <FileText
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                    />
                    <span>Document / Dossier PDF</span>
                  </span>
                  <span
                    className="font-mono text-[10px]"
                    style={{ color: 'var(--wfd-panel-muted)' }}
                  >
                    .pdf
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Section : Mode view */}
      <div
        className="border-b py-1"
        style={{
          borderColor: 'var(--wfd-panel-border)',
          backgroundColor: 'var(--wfd-panel-bg)',
        }}
      >
        <button
          type="button"
          role="menuitem"
          aria-expanded={showModeViewSubmenu}
          onClick={() => {
            const next = !showModeViewSubmenu;
            closeAllAccordions();
            setShowModeViewSubmenu(next);
          }}
          className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left transition-colors hover:bg-[var(--wfd-tree-hover)] cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            <Monitor
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: 'var(--wfd-ctx-icon-accent)' }}
              aria-hidden="true"
            />
            <span className="font-semibold">Mode view</span>
          </span>
          <ChevronRight
            className={`h-3.5 w-3.5 shrink-0 transition-transform ${
              showModeViewSubmenu ? 'rotate-90' : ''
            }`}
            style={{ color: 'var(--wfd-ctx-icon-muted)' }}
            aria-hidden="true"
          />
        </button>

        {showModeViewSubmenu && (
          <div
            role="menu"
            aria-label="Modes d'affichage"
            className="mx-2 my-1 space-y-1 rounded-lg border p-1.5"
            style={{
              borderColor: 'var(--wfd-panel-border)',
              backgroundColor: 'var(--wfd-panel-elevated)',
            }}
          >
            {(
              [
                {
                  id: 'standard',
                  label: 'View standard',
                  desc: 'Panneau intégré dans Slide Menu E',
                  Icon: PanelRight,
                },
                {
                  id: 'fullscreen',
                  label: 'View full screen',
                  desc: 'Affichage plein écran (inactif en démo)',
                  Icon: Maximize2,
                },
                {
                  id: 'transposable',
                  label: 'View transposable',
                  desc: 'Fenêtre flottante déplaçable (inactif en démo)',
                  Icon: Move,
                },
              ] as const
            ).map(({ id, label, desc, Icon }) => {
              const active = activeViewMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  onClick={() => triggerInertAction(`Mode view · ${label}`)}
                  className="flex w-full items-start justify-between gap-2 rounded px-2 py-1.5 text-left text-[11px] transition-colors hover:bg-[var(--wfd-tree-hover)] cursor-pointer"
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--wfd-tree-active)',
                          fontWeight: 600,
                        }
                      : undefined
                  }
                >
                  <span className="flex min-w-0 items-start gap-2">
                    <Icon
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                    />
                    <span className="min-w-0">
                      <span className="block">{label}</span>
                      <span
                        className="block text-[10px] font-normal"
                        style={{ color: 'var(--wfd-panel-muted)' }}
                      >
                        {desc}
                      </span>
                    </span>
                  </span>
                  {active && (
                    <Check
                      className="mt-0.5 h-3.5 w-3.5 shrink-0"
                      style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Section : Thèmes (navigation visuelle fonctionnelle) */}
      <div
        className="border-b py-1"
        style={{
          borderColor: 'var(--wfd-panel-border)',
          backgroundColor: 'var(--wfd-panel-bg)',
        }}
      >
        <button
          type="button"
          role="menuitem"
          aria-expanded={showThemeSubmenu}
          onClick={() => setShowThemeSubmenu((v) => !v)}
          className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left transition-colors hover:bg-[var(--wfd-tree-hover)] cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            <Palette
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: 'var(--wfd-ctx-icon-accent)' }}
              aria-hidden="true"
            />
            <span className="font-semibold">Thèmes</span>
          </span>
          <ChevronRight
            className={`h-3.5 w-3.5 shrink-0 transition-transform ${
              showThemeSubmenu ? 'rotate-90' : ''
            }`}
            style={{ color: 'var(--wfd-ctx-icon-muted)' }}
            aria-hidden="true"
          />
        </button>

        {showThemeSubmenu && (
          <div
            role="menu"
            aria-label="Sous-menu Thèmes"
            className="wfd-scroll mx-2 my-1 max-h-52 space-y-0.5 overflow-y-auto rounded-lg border p-1"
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
                  onClick={() => {
                    onSelectTheme(theme.id);
                    onClose();
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded px-2 py-1 text-left text-[11px] transition-colors hover:bg-[var(--wfd-tree-hover)] cursor-pointer"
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
                      className="h-3 w-3 shrink-0 rounded-full border"
                      style={{
                        backgroundColor: theme.swatchHex,
                        borderColor: theme.swatchBorderHex,
                      }}
                    />
                    <span>{theme.label}</span>
                  </span>
                  {selected && (
                    <Check
                      className="h-3 w-3 shrink-0"
                      style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Sections métier par nature de workflow */}
      {showSuiviRecosWf && (
        <div
          className="border-b py-1"
          style={{
            borderColor: 'var(--wfd-panel-border)',
            backgroundColor: 'var(--wfd-panel-bg)',
          }}
        >
          <button
            type="button"
            role="menuitem"
            aria-expanded={showSuiviRecosSubmenu}
            onClick={() => {
              const next = !showSuiviRecosSubmenu;
              closeAllAccordions();
              setShowSuiviRecosSubmenu(next);
            }}
            className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left transition-colors hover:bg-[var(--wfd-tree-hover)] cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <ListTodo
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: 'var(--wfd-ctx-icon-accent)' }}
              />
              <span className="font-semibold">Suivi des recos</span>
            </span>
            <ChevronRight
              className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                showSuiviRecosSubmenu ? 'rotate-90' : ''
              }`}
              style={{ color: 'var(--wfd-ctx-icon-muted)' }}
            />
          </button>

          {showSuiviRecosSubmenu && (
            <div
              className="wfd-scroll mx-2 my-1 max-h-60 space-y-0.5 overflow-y-auto rounded-lg border p-1.5"
              style={{
                borderColor: 'var(--wfd-panel-border)',
                backgroundColor: 'var(--wfd-panel-elevated)',
              }}
            >
              {[
                { label: 'Détail du suivi (Accordéon 10 col.)', Icon: Info },
                { label: 'Détail informations sources (22 col.)', Icon: Table2 },
                { label: 'Table des recos échues (à date)', Icon: ShieldAlert },
                { label: 'Analytics Recos', Icon: BarChart3 },
                { label: 'Ajouter une recommandation', Icon: Plus },
                { label: 'Importer / Intégrer Excel ou CSV', Icon: FileSpreadsheet },
                { label: 'Extraire depuis Word / Étape mission', Icon: FileUp },
                { label: 'Dupliquer la recommandation', Icon: CopyPlus },
                { label: 'Modifier données (22 col.)', Icon: Pencil },
                { label: "Enrichir Plan d'action & Diligences", Icon: ClipboardList },
                { label: 'Enregistrer un report de délai', Icon: Clock },
                { label: 'Déposer une preuve (Collection)', Icon: Upload },
                { label: 'Lier une preuve Workflow (Cross-réf.)', Icon: Link2 },
                { label: 'Clôturer / Archiver (PIN probant)', Icon: ShieldCheck },
                { label: 'Relancer par email', Icon: Send },
                { label: 'Exporter sélection Excel', Icon: Mail },
              ].map(({ label, Icon }) => (
                <button
                  key={label}
                  type="button"
                  role="menuitem"
                  onClick={() => triggerInertAction(label)}
                  className={subRowClass}
                >
                  <Icon
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                  />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {showPlanAuditWf && (
        <div
          className="border-b py-1"
          style={{
            borderColor: 'var(--wfd-panel-border)',
            backgroundColor: 'var(--wfd-panel-bg)',
          }}
        >
          <button
            type="button"
            role="menuitem"
            aria-expanded={showPlanAuditSubmenu}
            onClick={() => {
              const next = !showPlanAuditSubmenu;
              closeAllAccordions();
              setShowPlanAuditSubmenu(next);
            }}
            className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left transition-colors hover:bg-[var(--wfd-tree-hover)] cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <CalendarRange
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: 'var(--wfd-ctx-icon-accent)' }}
              />
              <span className="font-semibold">Plan annuel d&apos;audit</span>
            </span>
            <ChevronRight
              className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                showPlanAuditSubmenu ? 'rotate-90' : ''
              }`}
              style={{ color: 'var(--wfd-ctx-icon-muted)' }}
            />
          </button>

          {showPlanAuditSubmenu && (
            <div
              className="wfd-scroll mx-2 my-1 max-h-60 space-y-0.5 overflow-y-auto rounded-lg border p-1.5"
              style={{
                borderColor: 'var(--wfd-panel-border)',
                backgroundColor: 'var(--wfd-panel-elevated)',
              }}
            >
              {[
                { label: "Dashboard Plan d'audit", Icon: BarChart3 },
                { label: "Intégrer le plan d'audit (10 col.)", Icon: FileSpreadsheet },
                { label: "Plan d'audit intégrale (Détails mission)", Icon: FolderKanban },
                { label: 'Planification des tâches (Écarts auto)', Icon: ListTodo },
                { label: 'Gantt par Mission', Icon: Layers },
                { label: "Gantt Plan annuel d'audit", Icon: GanttChart },
                { label: "Ajouter une mission d'audit (+)", Icon: Plus },
                { label: 'Importer / Intégrer un plan (Excel / CSV)', Icon: Upload },
                { label: 'Dupliquer la mission sélectionnée', Icon: CopyPlus },
                { label: 'Initialiser un nouvel exercice (2027)', Icon: CalendarPlus },
                { label: 'Modifier les données de la mission', Icon: SquarePen },
                { label: "Affecter / Réallouer l'équipe (08h/j)", Icon: Users },
                { label: 'Replanifier dates & cascade', Icon: RefreshCw },
                { label: 'Gérer les étapes & tâches (CRUD)', Icon: ListTodo },
                { label: 'Ajouter une rubrique / colonne (+)', Icon: Hash },
                { label: 'Filtrer, trier & relancer Chefs', Icon: Filter },
              ].map(({ label, Icon }) => (
                <button
                  key={label}
                  type="button"
                  role="menuitem"
                  onClick={() => triggerInertAction(label)}
                  className={subRowClass}
                >
                  <Icon
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                  />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {showRiskMgmtWf && (
        <div
          className="border-b py-1"
          style={{
            borderColor: 'var(--wfd-panel-border)',
            backgroundColor: 'var(--wfd-panel-bg)',
          }}
        >
          <button
            type="button"
            role="menuitem"
            aria-expanded={showRiskMgmtSubmenu}
            onClick={() => {
              const next = !showRiskMgmtSubmenu;
              closeAllAccordions();
              setShowRiskMgmtSubmenu(next);
            }}
            className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left transition-colors hover:bg-[var(--wfd-tree-hover)] cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <ShieldAlert
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: 'var(--wfd-ctx-icon-accent)' }}
              />
              <span className="font-semibold">Risk management</span>
            </span>
            <ChevronRight
              className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                showRiskMgmtSubmenu ? 'rotate-90' : ''
              }`}
              style={{ color: 'var(--wfd-ctx-icon-muted)' }}
            />
          </button>

          {showRiskMgmtSubmenu && (
            <div
              className="mx-2 my-1 space-y-0.5 rounded-lg border p-1.5"
              style={{
                borderColor: 'var(--wfd-panel-border)',
                backgroundColor: 'var(--wfd-panel-elevated)',
              }}
            >
              {[
                { label: 'Détail du risque', Icon: ShieldAlert },
                { label: 'Ajouter risque', Icon: Plus },
                { label: 'Dupliquer risque', Icon: CopyPlus },
                { label: 'Transférer risque', Icon: ArrowRightLeft },
                { label: 'Modifier données risque', Icon: Pencil },
                { label: 'Ajouter Rubrique', Icon: Layers },
                { label: 'Filtrer risque', Icon: Search },
                { label: 'Trier Risques', Icon: ArrowUp },
              ].map(({ label, Icon }) => (
                <button
                  key={label}
                  type="button"
                  role="menuitem"
                  onClick={() => triggerInertAction(label)}
                  className={subRowClass}
                >
                  <Icon
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                  />
                  <span>{label}</span>
                </button>
              ))}
              <button
                type="button"
                role="menuitem"
                onClick={() => triggerInertAction('Supprimer risque')}
                className={subRowClass}
                style={{ color: 'var(--wfd-ctx-icon-danger)' }}
              >
                <Trash2 className="h-3.5 w-3.5 shrink-0" />
                <span>Supprimer risque</span>
              </button>
            </div>
          )}
        </div>
      )}

      {showMissionAuditWf && ctxNode && (
        <div
          className="border-b py-1"
          style={{
            borderColor: 'var(--wfd-panel-border)',
            backgroundColor: 'var(--wfd-panel-bg)',
          }}
        >
          <button
            type="button"
            role="menuitem"
            aria-expanded={showMissionAuditSubmenu}
            onClick={() => {
              const next = !showMissionAuditSubmenu;
              closeAllAccordions();
              setShowMissionAuditSubmenu(next);
            }}
            className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left transition-colors hover:bg-[var(--wfd-tree-hover)] cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <Table2
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: 'var(--wfd-ctx-icon-accent)' }}
              />
              <span className="font-semibold">Mission d&apos;audit</span>
            </span>
            <ChevronRight
              className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                showMissionAuditSubmenu ? 'rotate-90' : ''
              }`}
              style={{ color: 'var(--wfd-ctx-icon-muted)' }}
            />
          </button>

          {showMissionAuditSubmenu && (
            <div
              className="mx-2 my-1 space-y-0.5 rounded-lg border p-1.5"
              style={{
                borderColor: 'var(--wfd-panel-border)',
                backgroundColor: 'var(--wfd-panel-elevated)',
              }}
            >
              <button
                type="button"
                role="menuitem"
                onClick={() =>
                  triggerInertAction('Ouvrir étape (Tables liées · Forme de base)')
                }
                className={subRowClass}
              >
                <Table2
                  className="h-3.5 w-3.5 shrink-0"
                  style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                />
                <span>Ouvrir étape (Tables liées · Forme de base)</span>
              </button>

              <div>
                <button
                  type="button"
                  role="menuitem"
                  aria-expanded={showStepImportSubmenu}
                  onClick={() => {
                    setShowStepExportSubmenu(false);
                    setShowStepDesignSubmenu(false);
                    setShowStepImportSubmenu((v) => !v);
                  }}
                  className={`${subRowClass} justify-between`}
                >
                  <span className="flex items-center gap-2">
                    <FileUp
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                    />
                    <span>Importer étape mission</span>
                  </span>
                  <ChevronRight
                    className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                      showStepImportSubmenu ? 'rotate-90' : ''
                    }`}
                    style={{ color: 'var(--wfd-ctx-icon-muted)' }}
                  />
                </button>
                {showStepImportSubmenu && (
                  <div
                    className="mt-1 ml-2 space-y-0.5 rounded-lg border p-1"
                    style={{
                      borderColor: 'var(--wfd-panel-border)',
                      backgroundColor: 'var(--wfd-panel-bg)',
                    }}
                  >
                    {[
                      { label: 'Word · Tables (.doc / .docx)', Icon: FileText },
                      { label: 'Word · Rapport (.doc / .docx)', Icon: BookOpen },
                      { label: 'Excel (.xlsx / .xls)', Icon: FileSpreadsheet },
                      { label: 'Excel · Multi-onglets + Design', Icon: FileSpreadsheet },
                    ].map(({ label, Icon }) => (
                      <button
                        key={label}
                        type="button"
                        role="menuitem"
                        onClick={() => triggerInertAction(`Importer · ${label}`)}
                        className={subRowClass}
                      >
                        <Icon
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                        />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <button
                  type="button"
                  role="menuitem"
                  aria-expanded={showStepExportSubmenu}
                  onClick={() => {
                    setShowStepImportSubmenu(false);
                    setShowStepDesignSubmenu(false);
                    setShowStepExportSubmenu((v) => !v);
                  }}
                  className={`${subRowClass} justify-between`}
                >
                  <span className="flex items-center gap-2">
                    <FileDown
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                    />
                    <span>Exporter étape mission</span>
                  </span>
                  <ChevronRight
                    className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                      showStepExportSubmenu ? 'rotate-90' : ''
                    }`}
                    style={{ color: 'var(--wfd-ctx-icon-muted)' }}
                  />
                </button>
                {showStepExportSubmenu && (
                  <div
                    className="mt-1 ml-2 space-y-0.5 rounded-lg border p-1"
                    style={{
                      borderColor: 'var(--wfd-panel-border)',
                      backgroundColor: 'var(--wfd-panel-bg)',
                    }}
                  >
                    {[
                      { label: 'Word · Tables (.doc)', Icon: FileText },
                      { label: 'Word · Rapport (.doc)', Icon: BookOpen },
                      { label: 'Excel (.xlsx)', Icon: FileSpreadsheet },
                      { label: 'Excel · Multi-onglets + Design', Icon: FileSpreadsheet },
                    ].map(({ label, Icon }) => (
                      <button
                        key={label}
                        type="button"
                        role="menuitem"
                        onClick={() => triggerInertAction(`Exporter · ${label}`)}
                        className={subRowClass}
                      >
                        <Icon
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                        />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <button
                  type="button"
                  role="menuitem"
                  aria-expanded={showStepDesignSubmenu}
                  onClick={() => {
                    setShowStepImportSubmenu(false);
                    setShowStepExportSubmenu(false);
                    setShowStepDesignSubmenu((v) => !v);
                  }}
                  className={`${subRowClass} justify-between`}
                >
                  <span className="flex items-center gap-2">
                    <Wand2
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                    />
                    <span>Modélisation design</span>
                  </span>
                  <ChevronRight
                    className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                      showStepDesignSubmenu ? 'rotate-90' : ''
                    }`}
                    style={{ color: 'var(--wfd-ctx-icon-muted)' }}
                  />
                </button>
                {showStepDesignSubmenu && (
                  <div
                    className="mt-1 ml-2 space-y-0.5 rounded-lg border p-1"
                    style={{
                      borderColor: 'var(--wfd-panel-border)',
                      backgroundColor: 'var(--wfd-panel-bg)',
                    }}
                  >
                    {[
                      { label: 'Design Automatique', Icon: Wand2 },
                      { label: 'Design Manuel', Icon: Pencil },
                      { label: 'Design Intelligent', Icon: Sparkles },
                      { label: 'Bibliothèque Modèles', Icon: BookMarked },
                    ].map(({ label, Icon }) => (
                      <button
                        key={label}
                        type="button"
                        role="menuitem"
                        onClick={() => triggerInertAction(label)}
                        className={subRowClass}
                      >
                        <Icon
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                        />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {showServiceAuditWf && (
        <div
          className="border-b py-1"
          style={{
            borderColor: 'var(--wfd-panel-border)',
            backgroundColor: 'var(--wfd-panel-bg)',
          }}
        >
          <button
            type="button"
            role="menuitem"
            aria-expanded={showServiceAuditSubmenu}
            onClick={() => {
              const next = !showServiceAuditSubmenu;
              closeAllAccordions();
              setShowServiceAuditSubmenu(next);
            }}
            className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left transition-colors hover:bg-[var(--wfd-tree-hover)] cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <ShieldCheck
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: 'var(--wfd-ctx-icon-accent)' }}
              />
              <span className="font-semibold">Service audit &amp; risques</span>
            </span>
            <ChevronRight
              className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                showServiceAuditSubmenu ? 'rotate-90' : ''
              }`}
              style={{ color: 'var(--wfd-ctx-icon-muted)' }}
            />
          </button>

          {showServiceAuditSubmenu && (
            <div
              className="mx-2 my-1 space-y-0.5 rounded-lg border p-1.5"
              style={{
                borderColor: 'var(--wfd-panel-border)',
                backgroundColor: 'var(--wfd-panel-elevated)',
              }}
            >
              <button
                type="button"
                role="menuitem"
                onClick={() =>
                  triggerInertAction('Partager Workflow service audit & risques')
                }
                className={subRowClass}
              >
                <Share2
                  className="h-3.5 w-3.5 shrink-0"
                  style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                />
                <span>Partager Workflow service audit &amp; risques</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() =>
                  triggerInertAction('Réinitialiser Workflow service audit & risques')
                }
                className={subRowClass}
                style={{ color: 'var(--wfd-ctx-icon-danger)' }}
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                <span>Réinitialiser Workflow service audit &amp; risques</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Actions CRUD & opérations sur le nœud sélectionné */}
      {ctxNode && (
        <>
          <div
            className="border-t py-1"
            style={{ borderColor: 'var(--wfd-panel-border)' }}
          >
            {ctxNode.nodeType !== 'root' && (
              <button
                type="button"
                role="menuitem"
                onClick={() => triggerInertAction('Activer (mémoriser)')}
                className={rowClass}
              >
                <UserCheck
                  className="h-3.5 w-3.5 shrink-0"
                  style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                />
                <span>Activer (mémoriser)</span>
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => triggerInertAction('Transférer ici')}
              className={rowClass}
            >
              <ArrowRightLeft
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: 'var(--wfd-ctx-icon-accent)' }}
              />
              <span>Transférer ici</span>
            </button>
            {ctxNode.nodeType !== 'root' && ctxNode.nodeType !== 'signature' && (
              <button
                type="button"
                role="menuitem"
                onClick={() => triggerInertAction('Signature')}
                className={rowClass}
              >
                <PenLine
                  className="h-3.5 w-3.5 shrink-0"
                  style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                />
                <span>Signature ([AUD])</span>
              </button>
            )}
          </div>

          <div
            className="border-t py-1"
            style={{ borderColor: 'var(--wfd-panel-border)' }}
          >
            {ctxNode.nodeType !== 'root' && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => triggerInertAction('Partager par URL')}
                  className={rowClass}
                >
                  <Share2
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--wfd-ctx-icon-muted)' }}
                  />
                  <span>Partager par URL (équipe)</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => triggerInertAction('Ouvrir (Forme source)')}
                  className={rowClass}
                >
                  <FileSpreadsheet
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--wfd-ctx-icon-muted)' }}
                  />
                  <span>
                    {ctxNode.isMissionStep
                      ? 'Ouvrir (Document Word)'
                      : `Ouvrir (Forme source${
                          ctxNode.sourceDocFormat ? ` .${ctxNode.sourceDocFormat}` : ''
                        })`}
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => triggerInertAction('Intégrer data')}
                  className={rowClass}
                >
                  <Database
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--wfd-ctx-icon-muted)' }}
                  />
                  <span>Intégrer data</span>
                </button>
              </>
            )}

            <button
              type="button"
              role="menuitem"
              onClick={() => triggerInertAction('Télécharger')}
              className={rowClass}
            >
              <Download
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: 'var(--wfd-ctx-icon-muted)' }}
              />
              <span>Télécharger</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => triggerInertAction('Exporter (archive .zip)')}
              className={rowClass}
            >
              <Archive
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: 'var(--wfd-ctx-icon-muted)' }}
              />
              <span>Exporter (archive .zip)</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => triggerInertAction('Importer fichier(s) / .zip')}
              className={rowClass}
            >
              <Upload
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: 'var(--wfd-ctx-icon-muted)' }}
              />
              <span>Importer fichier(s) / .zip</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => triggerInertAction('Importer dossier')}
              className={rowClass}
            >
              <FolderUp
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: 'var(--wfd-ctx-icon-muted)' }}
              />
              <span>Importer dossier</span>
            </button>

            {ctxNode.nodeType !== 'root' && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => triggerInertAction('Copie / Paste')}
                  className={rowClass}
                >
                  <ClipboardCopy
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--wfd-ctx-icon-muted)' }}
                  />
                  <span>Copie / Paste (Copier)</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => triggerInertAction('Déplacer')}
                  className={rowClass}
                >
                  <Move
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--wfd-ctx-icon-muted)' }}
                  />
                  <span>Déplacer (couper / glisser)</span>
                </button>

                <div
                  className="my-1 border-y py-1"
                  style={{ borderColor: 'var(--wfd-panel-border)' }}
                >
                  {[
                    { label: 'Mouvement haut', Icon: ArrowUp },
                    { label: 'Mouvement bas', Icon: ArrowDown },
                    { label: 'Mouvement gauche', Icon: ArrowLeft },
                    { label: 'Mouvement droit', Icon: ArrowRight },
                  ].map(({ label, Icon }) => (
                    <button
                      key={label}
                      type="button"
                      role="menuitem"
                      onClick={() => triggerInertAction(label)}
                      className={rowClass}
                    >
                      <Icon
                        className="h-3.5 w-3.5 shrink-0"
                        style={{ color: 'var(--wfd-ctx-icon-muted)' }}
                      />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => triggerInertAction('Dupliquer')}
                  className={rowClass}
                >
                  <CopyPlus
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--wfd-ctx-icon-muted)' }}
                  />
                  <span>Dupliquer</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => triggerInertAction('Renommer')}
                  className={rowClass}
                >
                  <Pencil
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--wfd-ctx-icon-muted)' }}
                  />
                  <span>Renommer</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    triggerInertAction(
                      ctxNode.managerReviewed ? 'Retirer Revue manager' : 'Revue manager'
                    )
                  }
                  className={rowClass}
                >
                  <ClipboardCheck
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                  />
                  <span>
                    {ctxNode.managerReviewed ? 'Retirer Revue manager' : 'Revue manager'}
                  </span>
                </button>

                <div>
                  <button
                    type="button"
                    role="menuitem"
                    aria-expanded={showStatusSubmenu}
                    onClick={() => setShowStatusSubmenu((v) => !v)}
                    className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left transition-colors hover:bg-[var(--wfd-tree-hover)] cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          ctxNode.status === 'validated'
                            ? 'bg-emerald-400'
                            : ctxNode.status === 'in-review'
                            ? 'bg-amber-400'
                            : ctxNode.status === 'in-progress'
                            ? 'bg-sky-400'
                            : 'bg-slate-400'
                        }`}
                      />
                      <span>
                        Statut ({WORKFLOW_DEMO_STATUS_LABELS[ctxNode.status || 'todo']})
                      </span>
                    </span>
                    <ChevronRight
                      className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                        showStatusSubmenu ? 'rotate-90' : ''
                      }`}
                      style={{ color: 'var(--wfd-ctx-icon-muted)' }}
                    />
                  </button>
                  {showStatusSubmenu && (
                    <div
                      className="mx-2 my-1 space-y-0.5 rounded-lg border p-1"
                      style={{
                        borderColor: 'var(--wfd-panel-border)',
                        backgroundColor: 'var(--wfd-panel-bg)',
                      }}
                    >
                      {(
                        [
                          ['todo', 'bg-slate-400'],
                          ['in-progress', 'bg-sky-400'],
                          ['in-review', 'bg-amber-400'],
                          ['validated', 'bg-emerald-400'],
                        ] as [WorkflowDemoNodeStatus, string][]
                      ).map(([st, dotClass]) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() =>
                            triggerInertAction(
                              `Statut → ${WORKFLOW_DEMO_STATUS_LABELS[st]}`
                            )
                          }
                          className={subRowClass}
                        >
                          <span className={`h-2 w-2 rounded-full ${dotClass}`} />
                          <span>{WORKFLOW_DEMO_STATUS_LABELS[st]}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => triggerInertAction('Notes de revue')}
                  className={rowClass}
                >
                  <MessageSquareWarning
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                  />
                  <span>
                    Notes de revue
                    {ctxNode.reviewNotesCount ? ` (${ctxNode.reviewNotesCount})` : ''}
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => triggerInertAction('Historique des versions')}
                  className={rowClass}
                >
                  <History
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                  />
                  <span>Historique des versions</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => triggerInertAction('Lier / Cross-référencer')}
                  className={rowClass}
                >
                  <Link2
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                  />
                  <span>Lier / Cross-référencer</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => triggerInertAction('Assigner / Échéance')}
                  className={rowClass}
                >
                  <UserPlus
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                  />
                  <span>Assigner / Échéance</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => triggerInertAction('To-do liste & Suivi temps (08h/j)')}
                  className={rowClass}
                >
                  <ListTodo
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                  />
                  <span>To-do liste &amp; Suivi temps (08h/j)</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => triggerInertAction('Journal de traçabilité')}
                  className={rowClass}
                >
                  <ClipboardList
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                  />
                  <span>Journal de traçabilité</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() =>
                    triggerInertAction(
                      ctxNode.locked
                        ? 'Déverrouiller (code PIN)'
                        : 'Verrouiller (code PIN 4 chiffres)'
                    )
                  }
                  className={rowClass}
                >
                  {ctxNode.locked ? (
                    <Unlock
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                    />
                  ) : (
                    <Lock
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                    />
                  )}
                  <span>
                    {ctxNode.locked
                      ? 'Déverrouiller (code PIN)'
                      : 'Verrouiller (code PIN 4 chiffres)'}
                  </span>
                </button>
              </>
            )}

            <button
              type="button"
              role="menuitem"
              onClick={() => triggerInertAction('Contrôle de complétude')}
              className={rowClass}
            >
              <ShieldAlert
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: 'var(--wfd-ctx-icon-accent)' }}
              />
              <span>Contrôle de complétude</span>
            </button>
          </div>

          <div
            className="border-t py-1"
            style={{ borderColor: 'var(--wfd-panel-border)' }}
          >
            {[
              { label: 'Ajouter (codification aléatoire)', Icon: Dices },
              { label: 'Ajouter un document...', Icon: Plus },
              { label: 'Ajouter une section', Icon: Plus },
              { label: 'Ajouter un exercice', Icon: Plus },
              { label: 'Ajouter un workflow vierge', Icon: Plus },
            ].map(({ label, Icon }) => (
              <button
                key={label}
                type="button"
                role="menuitem"
                onClick={() => triggerInertAction(label)}
                className={rowClass}
              >
                <Icon
                  className="h-3.5 w-3.5 shrink-0"
                  style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                />
                <span>{label}</span>
              </button>
            ))}

            <div>
              <button
                type="button"
                role="menuitem"
                aria-expanded={showNatureSubmenu}
                onClick={() => setShowNatureSubmenu((v) => !v)}
                className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left transition-colors hover:bg-[var(--wfd-tree-hover)] cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Plus
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--wfd-ctx-icon-accent)' }}
                  />
                  <span>Ajouter workflow par nature</span>
                </span>
                <ChevronRight
                  className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                    showNatureSubmenu ? 'rotate-90' : ''
                  }`}
                  style={{ color: 'var(--wfd-ctx-icon-muted)' }}
                />
              </button>
              {showNatureSubmenu && (
                <div
                  className="wfd-scroll mx-2 my-1 max-h-40 space-y-0.5 overflow-y-auto rounded-lg border p-1"
                  style={{
                    borderColor: 'var(--wfd-panel-border)',
                    backgroundColor: 'var(--wfd-panel-bg)',
                  }}
                >
                  {WORKFLOW_DEMO_NATURE_CATALOG.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => triggerInertAction(`Ajouter · ${item.label}`)}
                      className="block w-full truncate rounded px-2 py-1 text-left text-[11px] transition-colors hover:bg-[var(--wfd-tree-hover)] cursor-pointer"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {ctxNode.nodeType !== 'root' && (
            <div
              className="border-t pt-1"
              style={{ borderColor: 'var(--wfd-panel-border)' }}
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => triggerInertAction('Supprimer')}
                className={rowClass}
                style={{ color: 'var(--wfd-ctx-icon-danger)' }}
              >
                <Trash2 className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {ctxNode.nodeType === 'nature'
                    ? 'Supprimer ce workflow'
                    : ctxNode.nodeType === 'exercice'
                    ? 'Supprimer cet exercice'
                    : 'Supprimer'}
                </span>
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(menuContent, document.body);
  }
  return menuContent;
};
