import React from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  GitBranch,
  KeyRound,
  Layers,
  PanelLeftClose,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
} from 'lucide-react';
import type {
  AgentApiKeyStatus,
  AgentBuilderMode,
  AgentSettingsConfig,
  AgentToScenarioNavigationRequest,
  OnboardingRoutingConfig,
} from '../types/clientWorkflow';
import { getDefaultAgentSystemPrompt } from '../utils/agentWorkspaceEngine';

export interface AgentSettingsSlideProps {
  open: boolean;
  onToggleOpen: (open: boolean) => void;
  mode: AgentBuilderMode;
  settings: AgentSettingsConfig;
  routingConfig: OnboardingRoutingConfig;
  serverGeminiConfigured?: boolean;
  isSaving?: boolean;
  saveFeedback?: string | null;
  onChangeSettings: (next: AgentSettingsConfig) => void;
  onSaveSettings: (next?: AgentSettingsConfig) => void;
  onOpenScenario: (req: AgentToScenarioNavigationRequest) => void;
}

export const AgentSettingsSlide: React.FC<AgentSettingsSlideProps> = ({
  open,
  onToggleOpen,
  mode,
  settings,
  routingConfig,
  serverGeminiConfigured,
  isSaving,
  saveFeedback,
  onChangeSettings,
  onSaveSettings,
  onOpenScenario,
}) => {
  const isPartner = mode === 'partner';
  const enabledBranches = routingConfig.branches.filter((b) => b.enabled);
  const enabledScenarioWorkflows = (routingConfig.scenarioWorkflows || []).filter((w) => w.enabled);

  const handleSetApiKeyStatus = (status: AgentApiKeyStatus) => {
    const next: AgentSettingsConfig = { ...settings, apiKeyStatus: status };
    onChangeSettings(next);
    onSaveSettings(next);
  };

  const handleToggleScenario = (scenarioId: string) => {
    const exists = settings.allowedScenarioIds.includes(scenarioId);
    const allowedScenarioIds = exists
      ? settings.allowedScenarioIds.filter((id) => id !== scenarioId)
      : [...settings.allowedScenarioIds, scenarioId];
    const next: AgentSettingsConfig = { ...settings, allowedScenarioIds };
    onChangeSettings(next);
    onSaveSettings(next);
  };

  const handleToggleScenarioWorkflow = (wfId: string) => {
    const exists = settings.allowedScenarioWorkflowIds.includes(wfId);
    const allowedScenarioWorkflowIds = exists
      ? settings.allowedScenarioWorkflowIds.filter((id) => id !== wfId)
      : [...settings.allowedScenarioWorkflowIds, wfId];
    const next: AgentSettingsConfig = { ...settings, allowedScenarioWorkflowIds };
    onChangeSettings(next);
    onSaveSettings(next);
  };

  const handleResetPrompt = () => {
    const next: AgentSettingsConfig = {
      ...settings,
      systemPrompt: getDefaultAgentSystemPrompt(mode),
    };
    onChangeSettings(next);
    onSaveSettings(next);
  };

  if (!open) {
    return (
      <aside className='w-11 shrink-0 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col items-center justify-between py-2.5 select-none'>
        <div className='flex flex-col items-center gap-3'>
          <button
            type='button'
            onClick={() => onToggleOpen(true)}
            title='Déplier Paramètres Agent'
            className='w-7 h-7 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] flex items-center justify-center text-[var(--cp-text-primary)] cursor-pointer'
          >
            <ChevronLeft className='w-3.5 h-3.5' />
          </button>
          <Sliders className='w-4 h-4 text-[var(--cp-accent-bg)]' />
          <span
            className='text-[11px] font-semibold text-[var(--cp-text-secondary)] tracking-wide whitespace-nowrap'
            style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
          >
            Paramètres Agent
          </span>
          <span
            className={`w-2.5 h-2.5 rounded-full ${
              settings.apiKeyStatus === 'actif' ? 'bg-emerald-500' : 'bg-amber-500'
            }`}
            title={`Statut API clé : ${settings.apiKeyStatus}`}
          />
        </div>
      </aside>
    );
  }

  return (
    <aside className='w-[360px] sm:w-[410px] shrink-0 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col min-h-0 overflow-hidden'>
      {/* Header */}
      <div className='shrink-0 px-3.5 py-2.5 border-b border-[var(--cp-border-subtle)] flex items-center justify-between gap-2'>
        <div className='flex items-center gap-2 min-w-0'>
          <Sliders className='w-4 h-4 text-[var(--cp-accent-bg)] shrink-0' />
          <div className='min-w-0'>
            <div className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>
              Paramètres · Agent {isPartner ? 'Partner' : 'Intelligent'}
            </div>
            <div className='text-[11px] text-[var(--cp-text-muted)] truncate'>
              Prompt système, statut clé API &amp; scénarios invocables
            </div>
          </div>
        </div>
        <div className='flex items-center gap-1 shrink-0'>
          <button
            type='button'
            disabled={isSaving}
            onClick={() => onSaveSettings(settings)}
            title='Enregistrer les paramètres'
            className='inline-flex items-center gap-1 rounded-lg cp-accent-btn px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-50'
          >
            <Save className='w-3 h-3' />
            <span>{isSaving ? '...' : 'Enregistrer'}</span>
          </button>
          <button
            type='button'
            onClick={() => onToggleOpen(false)}
            title='Replier Paramètres Agent'
            className='p-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)] cursor-pointer'
          >
            <PanelLeftClose className='w-3.5 h-3.5' />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className='flex-1 min-h-0 overflow-y-auto p-3.5 space-y-4 bg-[var(--cp-canvas-bg)]/30'>
        {saveFeedback && (
          <div className='rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-[11px] text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5'>
            <Check className='w-3.5 h-3.5 shrink-0' />
            <span>{saveFeedback}</span>
          </div>
        )}

        {/* 1. Statut API de la clé */}
        <div className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-3 space-y-2.5'>
          <div className='flex items-center justify-between gap-2'>
            <div className='flex items-center gap-1.5'>
              <KeyRound className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' />
              <span className='text-xs font-semibold text-[var(--cp-text-primary)]'>
                Statut API de la clé
              </span>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-0.5 text-[10.5px] font-semibold ${
                settings.apiKeyStatus === 'actif'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  settings.apiKeyStatus === 'actif' ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              {settings.apiKeyStatus === 'actif' ? 'Actif' : 'Inactif'}
            </span>
          </div>

          <div className='grid grid-cols-2 gap-1.5'>
            <button
              type='button'
              onClick={() => handleSetApiKeyStatus('actif')}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                settings.apiKeyStatus === 'actif'
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)]'
              }`}
            >
              Actif (IA + RAG)
            </button>
            <button
              type='button'
              onClick={() => handleSetApiKeyStatus('inactif')}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                settings.apiKeyStatus === 'inactif'
                  ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)]'
              }`}
            >
              Inactif (Suspendu)
            </button>
          </div>

          <div className='text-[10.5px] text-[var(--cp-text-muted)] leading-relaxed'>
            {serverGeminiConfigured === false
              ? 'Aucune clé serveur détectée : l’agent bascule en mode réponse locale.'
              : settings.apiKeyStatus === 'actif'
              ? 'Clé API serveur prête. L’agent peut exécuter les appels Gemini, MCP RAG n8n et propositions de scénarios.'
              : 'L’agent est actuellement marqué inactif : les appels IA et RAG n8n sont bloqués jusqu’à réactivation.'}
          </div>
        </div>

        {/* 2. Prompt système */}
        <div className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-3 space-y-2'>
          <div className='flex items-center justify-between gap-2'>
            <div className='flex items-center gap-1.5'>
              <Sparkles className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' />
              <span className='text-xs font-semibold text-[var(--cp-text-primary)]'>
                Prompt système de l’agent
              </span>
            </div>
            <button
              type='button'
              onClick={handleResetPrompt}
              className='inline-flex items-center gap-1 text-[10.5px] text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] underline cursor-pointer'
            >
              <RotateCcw className='w-3 h-3' />
              <span>Défaut</span>
            </button>
          </div>

          <textarea
            rows={5}
            value={settings.systemPrompt}
            onChange={(e) =>
              onChangeSettings({
                ...settings,
                systemPrompt: e.target.value,
              })
            }
            placeholder='Définissez le rôle, le ton et les consignes métier de cet agent...'
            className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-2 text-xs text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-muted)] focus:outline-none focus:border-[var(--cp-accent-bg)] leading-relaxed'
          />
          <div className='flex items-center justify-between text-[10.5px] text-[var(--cp-text-muted)]'>
            <span>S’applique au Chat, à la Voix et au routage RAG.</span>
            <span className='font-mono tabular-nums'>{settings.systemPrompt.length} car.</span>
          </div>
        </div>

        {/* 3. Scénarios invocables par l'agent */}
        <div className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-3 space-y-2'>
          <div className='flex items-center justify-between gap-2'>
            <div className='flex items-center gap-1.5 min-w-0'>
              <GitBranch className='w-3.5 h-3.5 text-[var(--cp-accent-bg)] shrink-0' />
              <span className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>
                Scénarios invocables ({settings.allowedScenarioIds.length}/{enabledBranches.length})
              </span>
            </div>
            <button
              type='button'
              onClick={() => {
                const allSelected = settings.allowedScenarioIds.length === enabledBranches.length;
                const next: AgentSettingsConfig = {
                  ...settings,
                  allowedScenarioIds: allSelected ? [] : enabledBranches.map((b) => b.id),
                };
                onChangeSettings(next);
                onSaveSettings(next);
              }}
              className='text-[10.5px] text-[var(--cp-accent-bg)] hover:underline cursor-pointer shrink-0'
            >
              {settings.allowedScenarioIds.length === enabledBranches.length ? 'Tout décocher' : 'Tout cocher'}
            </button>
          </div>

          <p className='text-[10.5px] text-[var(--cp-text-muted)]'>
            L’agent peut expliquer ces scénarios et générer un bouton de redirection vers eux dans le chat.
          </p>

          <div className='space-y-1.5 max-h-56 overflow-y-auto pr-0.5'>
            {enabledBranches.map((branch) => {
              const checked = settings.allowedScenarioIds.includes(branch.id);
              return (
                <div
                  key={branch.id}
                  className='flex items-start justify-between gap-2 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/70 px-2.5 py-2'
                >
                  <label className='flex items-start gap-2 min-w-0 flex-1 cursor-pointer'>
                    <input
                      type='checkbox'
                      checked={checked}
                      onChange={() => handleToggleScenario(branch.id)}
                      className='mt-0.5 rounded border-[var(--cp-border-strong)] cursor-pointer shrink-0'
                    />
                    <div className='min-w-0'>
                      <div className='text-[11.5px] font-semibold text-[var(--cp-text-primary)] truncate'>
                        {branch.title}
                      </div>
                      <div className='text-[10px] text-[var(--cp-text-muted)] line-clamp-2'>
                        {branch.description}
                      </div>
                    </div>
                  </label>
                  <button
                    type='button'
                    onClick={() => onOpenScenario({ scenarioId: branch.id, subScenarioId: null })}
                    title='Ouvrir ce scénario'
                    className='inline-flex items-center gap-0.5 rounded-md border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:border-[var(--cp-accent-bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--cp-text-primary)] cursor-pointer shrink-0'
                  >
                    <span>Ouvrir</span>
                    <ArrowUpRight className='w-3 h-3' />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* 4. Workflows de scénario invocables par l'agent */}
        <div className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-3 space-y-2'>
          <div className='flex items-center justify-between gap-2'>
            <div className='flex items-center gap-1.5 min-w-0'>
              <Layers className='w-3.5 h-3.5 text-[var(--cp-accent-bg)] shrink-0' />
              <span className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>
                Workflows de scénario ({settings.allowedScenarioWorkflowIds.length}/{enabledScenarioWorkflows.length})
              </span>
            </div>
            <button
              type='button'
              onClick={() => {
                const allSelected =
                  settings.allowedScenarioWorkflowIds.length === enabledScenarioWorkflows.length;
                const next: AgentSettingsConfig = {
                  ...settings,
                  allowedScenarioWorkflowIds: allSelected
                    ? []
                    : enabledScenarioWorkflows.map((w) => w.id),
                };
                onChangeSettings(next);
                onSaveSettings(next);
              }}
              className='text-[10.5px] text-[var(--cp-accent-bg)] hover:underline cursor-pointer shrink-0'
            >
              {settings.allowedScenarioWorkflowIds.length === enabledScenarioWorkflows.length
                ? 'Tout décocher'
                : 'Tout cocher'}
            </button>
          </div>

          <p className='text-[10.5px] text-[var(--cp-text-muted)]'>
            Workflows de scénarios séquentiels prêts à être proposés ou complétés dynamiquement par l’agent.
          </p>

          <div className='space-y-1.5 max-h-56 overflow-y-auto pr-0.5'>
            {enabledScenarioWorkflows.length === 0 ? (
              <div className='text-[11px] text-[var(--cp-text-muted)]'>
                Aucun Workflow de scénario actif.
              </div>
            ) : (
              enabledScenarioWorkflows.map((wf) => {
                const checked = settings.allowedScenarioWorkflowIds.includes(wf.id);
                const checkedItemsCount = wf.items.filter((i) => i.checked).length;
                return (
                  <div
                    key={wf.id}
                    className='flex items-start justify-between gap-2 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/70 px-2.5 py-2'
                  >
                    <label className='flex items-start gap-2 min-w-0 flex-1 cursor-pointer'>
                      <input
                        type='checkbox'
                        checked={checked}
                        onChange={() => handleToggleScenarioWorkflow(wf.id)}
                        className='mt-0.5 rounded border-[var(--cp-border-strong)] cursor-pointer shrink-0'
                      />
                      <div className='min-w-0'>
                        <div className='flex items-center gap-1.5 flex-wrap'>
                          <span className='text-[11.5px] font-semibold text-[var(--cp-text-primary)] truncate'>
                            {wf.title}
                          </span>
                          {wf.isDynamic && (
                            <span className='rounded px-1.5 py-0.2 bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] text-[9.5px] font-semibold'>
                              Dynamique Agent
                            </span>
                          )}
                        </div>
                        <div className='text-[10px] text-[var(--cp-text-muted)]'>
                          {wf.code} · {checkedItemsCount}/{wf.items.length} scénarios cochés
                        </div>
                      </div>
                    </label>
                    <button
                      type='button'
                      onClick={() => onOpenScenario({ scenarioWorkflowId: wf.id })}
                      title='Ouvrir ce Workflow de scénario'
                      className='inline-flex items-center gap-0.5 rounded-md border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:border-[var(--cp-accent-bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--cp-text-primary)] cursor-pointer shrink-0'
                    >
                      <span>Ouvrir</span>
                      <ArrowUpRight className='w-3 h-3' />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </aside>
  );
};

export default AgentSettingsSlide;
