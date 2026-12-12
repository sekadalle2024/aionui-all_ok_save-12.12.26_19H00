import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  FolderTree,
  GitBranch,
  Layers,
  ListTree,
  Maximize2,
  Minimize2,
  Shield,
  Workflow,
} from 'lucide-react';
import ManualPipelineAccordionTree from '../features/report-tree/components/ManualPipelineAccordionTree';
import { AUDIT_FRAP_REPORT_PRESET, AUDIT_MANUAL_PIPELINE_GROUPS, DASHBOARD_REPORT_PRESET } from '../features/report-tree/defaultPresets';
import ReportTreeBuilder, { type ReportChapterNavItem } from '../features/report-tree/ReportTreeBuilder';
import type { ManualPipelineTreeItem, ReportPanelKey } from '../features/report-tree/types';
import type { ClientUser } from '../types';
import type { ClientIntegratedCommand, SequentialNodeExecutionResult, SequentialWorkflowDefinition, SequentialWorkflowNode } from '../types/clientWorkflow';
import type { ClientSessionConfig } from '../types/workflow';
import { loadClientWorkflowsLocal, nextWorkflowNodeId } from '../utils/clientWorkflowEngine';
import { buildTreeFromRawCommandText, createNodeFromCommandUser, summarizeExecutionResultForContext } from '../utils/sequentialWorkflowEngine';
import { getPreintegratedCommandUsers } from './DemarrerMenu';
import SequentialWorkflowBuilderView from './SequentialWorkflowBuilderView';

export type ReportWorkspaceMode = 'dashboard' | 'audit';
export type AuditReportSubMode = 'doc' | 'slides';

export interface ReportBuilderWorkspaceViewProps {
  user: ClientUser;
  isDark: boolean;
  userSession?: ClientSessionConfig;
  mode: ReportWorkspaceMode;
  auditSubMode: AuditReportSubMode;
  onChangeMode: (mode: ReportWorkspaceMode, subMode?: AuditReportSubMode) => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void | Promise<void>;
  onBackToChat: () => void;
  onOpenAdmin?: () => void;
  onOpenCommandIntegration?: () => void;
}

const REPORT_PANEL_LABELS: Array<{ id: ReportPanelKey; label: string }> = [
  { id: 'A', label: 'Composants (A)' },
  { id: 'B', label: 'Commentaires (B)' },
  { id: 'P', label: 'Aperçu en direct (P)' },
  { id: 'C', label: 'Couverture (C)' },
  { id: 'S', label: 'Sommaire (S)' },
  { id: 'E', label: 'Export JSON (E)' },
];

export const ReportBuilderWorkspaceView: React.FC<ReportBuilderWorkspaceViewProps> = ({
  user,
  isDark,
  userSession,
  mode,
  auditSubMode,
  onChangeMode,
  isFullscreen,
  onToggleFullscreen,
  onBackToChat,
  onOpenAdmin,
  onOpenCommandIntegration,
}) => {
  const [navMenuOpen, setNavMenuOpen] = useState(false);
  const [sectionMenuOpen, setSectionMenuOpen] = useState(false);
  const [manualSlideOpen, setManualSlideOpen] = useState(true);
  const [chapters, setChapters] = useState<ReportChapterNavItem[]>([]);
  const [panelStates, setPanelStates] = useState<Record<ReportPanelKey, boolean>>({
    A: false,
    B: true,
    P: false,
    C: true,
    S: true,
    E: true,
  });

  const [requestedDocAction, setRequestedDocAction] = useState<{
    nonce: number;
    type: 'focus_node' | 'toggle_panel' | 'open_panel';
    nodeId?: string;
    panelId?: ReportPanelKey;
  } | null>(null);

  const [externalAppendPayload, setExternalAppendPayload] = useState<{
    nonce: number;
    chapterTitle?: string;
    nodes: Array<{ title: string; text: string; ref?: string }>;
  } | null>(null);

  const [externalSlideInsertReq, setExternalSlideInsertReq] = useState<{
    nonce: number;
    nodes: SequentialWorkflowNode[];
  } | null>(null);

  const [integratedCommands] = useState<ClientIntegratedCommand[]>(() => loadClientWorkflowsLocal(user.id));

  const navMenuRef = useRef<HTMLDivElement | null>(null);
  const sectionMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (navMenuOpen && navMenuRef.current && !navMenuRef.current.contains(target)) {
        setNavMenuOpen(false);
      }
      if (sectionMenuOpen && sectionMenuRef.current && !sectionMenuRef.current.contains(target)) {
        setSectionMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNavMenuOpen(false);
        setSectionMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [navMenuOpen, sectionMenuOpen]);

  const handleChaptersChange = useCallback(
    (nextChapters: ReportChapterNavItem[], nextPanels: Record<ReportPanelKey, boolean>) => {
      setChapters(nextChapters);
      setPanelStates(nextPanels);
    },
    []
  );

  // Build seed sequential workflow for Audit FRAP (01 Frap -> 02 Synthèse des Frap -> 03 Rapport provisoire)
  const createAuditFrapSeedWorkflow = useCallback((): SequentialWorkflowDefinition => {
    const presets = getPreintegratedCommandUsers();
    const frapPreset = presets.find((p) => p.logicielId === 'e-audit-pro' && p.label.toLowerCase() === 'frap');
    const synthesePreset = presets.find(
      (p) => p.logicielId === 'e-audit-pro' && p.label.toLowerCase().includes('synthèse des frap')
    );
    const rapportProvPreset = presets.find(
      (p) => p.logicielId === 'e-audit-pro' && p.label.toLowerCase().includes('rapport provisoire')
    );

    const nodes: SequentialWorkflowNode[] = [];
    if (frapPreset) {
      nodes.push(createNodeFromCommandUser(frapPreset));
    } else {
      const cmd = `[Command] = /Frap\n[Processus] = Elaboration des rapprochement bancaires\n[Assertion] = validité, formalisation`;
      nodes.push({
        id: nextWorkflowNodeId('seq_frap'),
        name: 'Frap',
        sourceKind: 'command_user',
        mode: 'normal',
        softwareId: 'e-audit-pro',
        categoryLabel: 'E-audit pro › Phase de conclusion',
        referenceCode: 'FRAP',
        commandText: cmd,
        tree: buildTreeFromRawCommandText('Frap', 'Phase de conclusion', cmd, false),
        enabled: true,
        waitPreviousContext: true,
      });
    }

    if (synthesePreset) {
      nodes.push(createNodeFromCommandUser(synthesePreset));
    }
    if (rapportProvPreset) {
      nodes.push(createNodeFromCommandUser(rapportProvPreset));
    }

    const now = new Date();
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
    return {
      id: 'seq_wf_audit_frap_default',
      sectionName: 'Modélisation client',
      subSectionName: 'Workflow séquentiel',
      nom: 'Rapport Audit · FRAP & Synthèse',
      description: 'Chaîne séquentielle dédiée aux nodes FRAP et au modélisateur de rapport d’audit.',
      referenceCode: `FRAP-${stamp}`,
      codeAlpha: 'FRAP',
      codeNumerique: '01',
      dateHeure: stamp,
      nodes,
      createdAt: stamp,
      updatedAt: Date.now(),
      applied: true,
      validationStatus: 'valide',
    };
  }, []);

  const toSequentialNode = useCallback((item: ManualPipelineTreeItem): SequentialWorkflowNode => {
    const cmdText =
      item.commandText ||
      `[Command] = /Modeliseur_Rapport\n[Bloc] = ${item.label}\n[Ref] = ${item.ref || item.id}\n[Contenu] = ${item.defaultText || item.description}`;
    return {
      id: nextWorkflowNodeId('seq_mp'),
      name: item.label,
      sourceKind: item.kind === 'frap_command' ? 'command_user' : 'command_builder',
      mode: 'normal',
      softwareId: 'e-audit-pro',
      categoryLabel:
        item.kind === 'frap_command' ? 'Pipeline manuel · FRAP' : 'Pipeline manuel · Modélisateur rapport',
      referenceCode: item.ref || 'RAPP',
      commandText: cmdText,
      tree: buildTreeFromRawCommandText(item.label, 'Rapport Audit & FRAP', cmdText, false),
      enabled: true,
      waitPreviousContext: true,
    };
  }, []);

  const handleInjectSingleToSlides = useCallback(
    (item: ManualPipelineTreeItem) => {
      setExternalSlideInsertReq({
        nonce: Date.now() + Math.random(),
        nodes: [toSequentialNode(item)],
      });
    },
    [toSequentialNode]
  );

  const handleInjectManyToSlides = useCallback(
    (items: ManualPipelineTreeItem[]) => {
      if (items.length === 0) return;
      setExternalSlideInsertReq({
        nonce: Date.now() + Math.random(),
        nodes: items.map(toSequentialNode),
      });
    },
    [toSequentialNode]
  );

  const handleTransferResultsToDoc = useCallback(
    (payload: { workflowName: string; results: SequentialNodeExecutionResult[] }) => {
      const docNodes = payload.results.map((r) => ({
        title: r.label,
        ref: r.mode ? `FRAP-${r.mode.toUpperCase()}` : 'FRAP',
        text: summarizeExecutionResultForContext(r.content) || r.content || 'Résultat généré',
      }));
      setExternalAppendPayload({
        nonce: Date.now() + Math.random(),
        chapterTitle: `${payload.workflowName} · Constats exécutés`,
        nodes: docNodes,
      });
      onChangeMode('audit', 'doc');
    },
    [onChangeMode]
  );

  const activeNavBadge =
    mode === 'dashboard'
      ? 'Rapport Dashboard'
      : auditSubMode === 'doc'
        ? 'Rapport Audit · Doc FRAP'
        : 'Rapport Audit · Slides FRAP';

  return (
    <main className='flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-[var(--cp-canvas-bg)]'>
      {/* Top Window Header (consistent with WorkflowCommandBuilderView) */}
      <header className='h-14 bg-[var(--cp-topbar-bg)] border-b border-[var(--cp-border-subtle)] px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0'>
        <div className='flex items-center gap-3 min-w-0'>
          <button
            type='button'
            onClick={onBackToChat}
            className='inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-xs font-medium text-[var(--cp-text-primary)] transition-colors cursor-pointer shrink-0'
          >
            <ArrowLeft className='w-3.5 h-3.5' />
            <span>Revenir au chat</span>
          </button>

          <div className='flex items-center gap-1 bg-[var(--cp-surface-bg)] border border-[var(--cp-border-subtle)] rounded-xl p-0.5'>
            <button
              type='button'
              onClick={() => onChangeMode('dashboard')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'dashboard'
                  ? 'bg-[var(--cp-sidebar-active)] text-[var(--cp-text-primary)]'
                  : 'text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'
              }`}
            >
              Rapport Dashboard
            </button>
            <button
              type='button'
              onClick={() => onChangeMode('audit', auditSubMode)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'audit'
                  ? 'bg-[var(--cp-sidebar-active)] text-[var(--cp-text-primary)]'
                  : 'text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'
              }`}
            >
              Rapport Audit
            </button>
          </div>
        </div>

        <div className='flex items-center gap-2 shrink-0'>
          {onToggleFullscreen && (
            <button
              type='button'
              onClick={() => void onToggleFullscreen()}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                isFullscreen
                  ? 'border-[var(--cp-accent-bg)] bg-[var(--cp-accent-soft-bg)] text-[var(--cp-text-primary)]'
                  : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)]'
              }`}
            >
              {isFullscreen ? <Minimize2 className='w-3.5 h-3.5' /> : <Maximize2 className='w-3.5 h-3.5' />}
              <span className='hidden sm:inline'>{isFullscreen ? 'Quitter plein écran' : 'Plein écran'}</span>
            </button>
          )}

          {user.role === 'admin' && onOpenAdmin && (
            <button
              type='button'
              onClick={onOpenAdmin}
              className='inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-xs font-semibold text-[var(--cp-text-primary)] cursor-pointer transition-colors whitespace-nowrap'
            >
              <Shield className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' />
              <span>Admin</span>
            </button>
          )}
        </div>
      </header>

      {/* Frozen Segmented Navigation Sub-Bar (matching NAV_STTLE / Parcours Onboarding Navigation) */}
      <div className='shrink-0 bg-[var(--cp-canvas-bg)] border-b border-[var(--cp-border-subtle)] px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 z-20'>
        <div className='flex flex-wrap items-center gap-2'>
          {/* Primary Navigation Dropdown */}
          <div
            ref={navMenuRef}
            className='relative inline-flex items-center rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-0.5 shadow-2xs'
          >
            <span className='inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--cp-sidebar-active)] text-xs font-semibold text-[var(--cp-text-primary)] whitespace-nowrap'>
              <BarChart3 className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' />
              <span>{activeNavBadge}</span>
            </span>
            <button
              type='button'
              onClick={() => {
                setNavMenuOpen((v) => !v);
                setSectionMenuOpen(false);
              }}
              className='inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] cursor-pointer whitespace-nowrap'
            >
              <span>Navigation</span>
              <ChevronDown className='w-3.5 h-3.5' />
            </button>

            {navMenuOpen && (
              <div className='absolute left-0 top-full mt-1.5 w-80 max-w-[calc(100vw-2rem)] rounded-2xl cp-popover py-1.5 z-50 shadow-xl'>
                <div className='px-3.5 py-1.5 text-[11px] font-semibold text-[var(--cp-text-muted)] border-b border-[var(--cp-border-subtle)]'>
                  Aller au modélisateur de rapport
                </div>

                <button
                  type='button'
                  onClick={() => {
                    onChangeMode('dashboard');
                    setNavMenuOpen(false);
                  }}
                  className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-[var(--cp-sidebar-hover)] cursor-pointer ${
                    mode === 'dashboard'
                      ? 'font-semibold text-[var(--cp-text-primary)] bg-[var(--cp-sidebar-active)]/60'
                      : 'text-[var(--cp-text-secondary)]'
                  }`}
                >
                  <span className='truncate'>01. Rapport Dashboard — Plan annuel d’audit</span>
                  {mode === 'dashboard' && <Check className='w-3.5 h-3.5 shrink-0 text-[var(--cp-accent-bg)]' />}
                </button>

                <button
                  type='button'
                  onClick={() => {
                    onChangeMode('audit', 'doc');
                    setNavMenuOpen(false);
                  }}
                  className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-[var(--cp-sidebar-hover)] cursor-pointer ${
                    mode === 'audit' && auditSubMode === 'doc'
                      ? 'font-semibold text-[var(--cp-text-primary)] bg-[var(--cp-sidebar-active)]/60'
                      : 'text-[var(--cp-text-secondary)]'
                  }`}
                >
                  <span className='truncate'>02. Rapport Audit — Version Doc des FRAP</span>
                  {mode === 'audit' && auditSubMode === 'doc' && (
                    <Check className='w-3.5 h-3.5 shrink-0 text-[var(--cp-accent-bg)]' />
                  )}
                </button>

                <button
                  type='button'
                  onClick={() => {
                    onChangeMode('audit', 'slides');
                    setNavMenuOpen(false);
                  }}
                  className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-[var(--cp-sidebar-hover)] cursor-pointer ${
                    mode === 'audit' && auditSubMode === 'slides'
                      ? 'font-semibold text-[var(--cp-text-primary)] bg-[var(--cp-sidebar-active)]/60'
                      : 'text-[var(--cp-text-secondary)]'
                  }`}
                >
                  <span className='truncate'>03. Rapport Audit — Exécution Nodes FRAP &amp; Slides</span>
                  {mode === 'audit' && auditSubMode === 'slides' && (
                    <Check className='w-3.5 h-3.5 shrink-0 text-[var(--cp-accent-bg)]' />
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Secondary Contextual Navigation Dropdown (Sections / Panels when in Doc/Dashboard, or Audit Sub-Mode Switch) */}
          {(mode === 'dashboard' || auditSubMode === 'doc') && (
            <div
              ref={sectionMenuRef}
              className='relative inline-flex items-center rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-0.5 shadow-2xs'
            >
              <span className='inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--cp-sidebar-active)] text-xs font-semibold text-[var(--cp-text-primary)] whitespace-nowrap'>
                <ListTree className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' />
                <span>Sections</span>
              </span>
              <button
                type='button'
                onClick={() => {
                  setSectionMenuOpen((v) => !v);
                  setNavMenuOpen(false);
                }}
                className='inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] cursor-pointer whitespace-nowrap'
              >
                <span>Chapitres &amp; Panneaux ({chapters.length})</span>
                <ChevronDown className='w-3.5 h-3.5' />
              </button>

              {sectionMenuOpen && (
                <div className='absolute left-0 top-full mt-1.5 w-80 max-w-[calc(100vw-2rem)] max-h-[65vh] overflow-y-auto rounded-2xl cp-popover py-1.5 z-50 shadow-xl'>
                  <div className='px-3.5 py-1.5 text-[11px] font-semibold text-[var(--cp-text-muted)] border-b border-[var(--cp-border-subtle)]'>
                    Aller au chapitre
                  </div>
                  {chapters.length === 0 ? (
                    <div className='px-3.5 py-2 text-xs text-[var(--cp-text-muted)]'>Aucun chapitre défini</div>
                  ) : (
                    chapters.map((ch) => (
                      <button
                        key={ch.id}
                        type='button'
                        onClick={() => {
                          setRequestedDocAction({
                            nonce: Date.now() + Math.random(),
                            type: 'focus_node',
                            nodeId: ch.id,
                          });
                          setSectionMenuOpen(false);
                        }}
                        style={{ paddingLeft: `${14 + ch.depth * 12}px` }}
                        className='w-full pr-3.5 py-1.5 text-left text-xs text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] flex items-center gap-2 cursor-pointer'
                      >
                        <strong className='text-[var(--cp-accent-bg)] tabular-nums shrink-0'>{ch.numero}</strong>
                        <span className='truncate'>{ch.title}</span>
                      </button>
                    ))
                  )}

                  <div className='mt-1 px-3.5 py-1.5 text-[11px] font-semibold text-[var(--cp-text-muted)] border-y border-[var(--cp-border-subtle)]'>
                    Afficher / masquer les panneaux
                  </div>
                  {REPORT_PANEL_LABELS.map((p) => {
                    const isOpen = !panelStates[p.id];
                    return (
                      <button
                        key={p.id}
                        type='button'
                        onClick={() => {
                          setRequestedDocAction({
                            nonce: Date.now() + Math.random(),
                            type: 'toggle_panel',
                            panelId: p.id,
                          });
                        }}
                        className='w-full px-3.5 py-1.5 text-left text-xs text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] flex items-center justify-between gap-2 cursor-pointer'
                      >
                        <span>{p.label}</span>
                        {isOpen && <Check className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Audit Mode Switcher: Version Doc des FRAP <-> Menu d'exécution des nodes FRAP avec les slides */}
          {mode === 'audit' && (
            <div className='inline-flex items-center rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-0.5 shadow-2xs'>
              <button
                type='button'
                onClick={() => onChangeMode('audit', 'doc')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  auditSubMode === 'doc'
                    ? 'cp-accent-btn'
                    : 'text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'
                }`}
              >
                <FileText className='w-3.5 h-3.5' />
                <span>Version Doc des FRAP</span>
              </button>
              <button
                type='button'
                onClick={() => onChangeMode('audit', 'slides')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  auditSubMode === 'slides'
                    ? 'cp-accent-btn'
                    : 'text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'
                }`}
              >
                <Workflow className='w-3.5 h-3.5' />
                <span>Exécution Nodes FRAP &amp; Slides</span>
              </button>
            </div>
          )}
        </div>

        <div className='hidden xl:flex items-center gap-2 text-[11px] text-[var(--cp-text-muted)]'>
          <GitBranch className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' />
          <span>
            {mode === 'dashboard'
              ? 'Modélisateur Dashboard · Arbre, Couverture, Aperçu & JSON'
              : auditSubMode === 'doc'
                ? 'Version Doc des FRAP · Pipeline manuel dépliant, Aperçu A4 & Word'
                : 'Slides FRAP · Pipeline manuel dépliant, Pipeline séquentiel, TreeView & Exécution'}
          </span>
        </div>
      </div>

      {/* Workspace Body */}
      {mode === 'dashboard' ? (
        <ReportTreeBuilder
          key='report-dashboard'
          preset={DASHBOARD_REPORT_PRESET}
          userId={user.id}
          isFullscreen={isFullscreen}
          onToggleFullscreen={onToggleFullscreen}
          requestedAction={requestedDocAction}
          onChaptersChange={handleChaptersChange}
        />
      ) : auditSubMode === 'doc' ? (
        <ReportTreeBuilder
          key='report-audit-doc'
          preset={AUDIT_FRAP_REPORT_PRESET}
          userId={user.id}
          isFullscreen={isFullscreen}
          onToggleFullscreen={onToggleFullscreen}
          showManualPipeline={true}
          externalAppendPayload={externalAppendPayload}
          requestedAction={requestedDocAction}
          onChaptersChange={handleChaptersChange}
        />
      ) : (
        <div className='flex-1 flex min-h-0 overflow-hidden bg-[var(--cp-canvas-bg)]'>
          {/* Collapsible Slide 0 : Pipeline manuel dans menu dépliant / TreeView */}
          {!manualSlideOpen ? (
            <aside
              onClick={() => setManualSlideOpen(true)}
              title='Déplier Pipeline manuel (Menu dépliant FRAP & Nodes Rapport)'
              className='my-2.5 ml-2.5 w-11 shrink-0 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col items-center justify-between py-2.5 select-none cursor-pointer hover:border-[var(--cp-accent-bg)]'
            >
              <div className='flex flex-col items-center gap-3'>
                <button
                  type='button'
                  onClick={(e) => {
                    e.stopPropagation();
                    setManualSlideOpen(true);
                  }}
                  aria-label='Déplier Pipeline manuel'
                  className='w-7 h-7 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] flex items-center justify-center text-[var(--cp-text-primary)] cursor-pointer'
                >
                  <ChevronRight className='w-3.5 h-3.5' />
                </button>
                <FolderTree className='w-4 h-4 text-[var(--cp-accent-bg)]' />
                <span
                  className='text-[11px] font-semibold text-[var(--cp-text-secondary)] tracking-wide whitespace-nowrap'
                  style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                >
                  Pipeline manuel FRAP
                </span>
                <span className='w-6 h-6 rounded-full bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] text-[11px] font-mono font-bold tabular-nums flex items-center justify-center'>
                  {AUDIT_MANUAL_PIPELINE_GROUPS.reduce((acc, g) => acc + g.items.length, 0)}
                </span>
              </div>
            </aside>
          ) : (
            <aside className='my-2.5 ml-2.5 w-[310px] xl:w-[340px] shrink-0 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col min-h-0 overflow-hidden'>
              <div className='shrink-0 px-3.5 py-2.5 border-b border-[var(--cp-border-subtle)] flex items-center justify-between gap-2'>
                <div className='flex items-center gap-2 min-w-0'>
                  <Layers className='w-4 h-4 text-[var(--cp-accent-bg)] shrink-0' />
                  <div className='min-w-0'>
                    <div className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>
                      Pipeline manuel (Menu dépliant)
                    </div>
                    <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>
                      Nodes FRAP &amp; Modélisateur de rapport
                    </div>
                  </div>
                </div>
                <button
                  type='button'
                  onClick={() => setManualSlideOpen(false)}
                  title='Replier Pipeline manuel'
                  aria-label='Replier Pipeline manuel'
                  className='p-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)] cursor-pointer'
                >
                  <ChevronLeft className='w-3.5 h-3.5' />
                </button>
              </div>

              <div className='flex-1 overflow-y-auto p-2.5'>
                <ManualPipelineAccordionTree
                  groups={AUDIT_MANUAL_PIPELINE_GROUPS}
                  title='Arborescence FRAP & Nodes'
                  subtitle='Cochez pour injecter dans Pipeline séquentiel (Slide A).'
                  actionLabel='Ajouter au pipeline'
                  onAddSingleItem={handleInjectSingleToSlides}
                  onAddSelectedItems={handleInjectManyToSlides}
                />
              </div>
            </aside>
          )}

          {/* Slides A (Pipeline séquentiel), B (TreeView du node), C (Exécution séquentielle), D (Docs), E (Workflow) */}
          <div className='flex-1 flex min-w-0 min-h-0 overflow-hidden'>
            <SequentialWorkflowBuilderView
              user={user}
              isDark={isDark}
              userSession={userSession}
              integratedCommands={integratedCommands}
              onGoToIntegration={onOpenCommandIntegration}
              defaultSlideBOpen={true}
              initialSeedWorkflowFactory={createAuditFrapSeedWorkflow}
              externalNodeInsertRequest={externalSlideInsertReq}
              onSendResultsToReportDoc={handleTransferResultsToDoc}
            />
          </div>
        </div>
      )}
    </main>
  );
};

export default ReportBuilderWorkspaceView;
