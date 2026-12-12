import type {
  AgentBuilderMode,
  AgentWorkspaceMessage,
  PartnerActivityPeriodicity,
  PartnerActivityStatus,
  PartnerRunHistoryEntry,
  PartnerScheduledActivity,
  SequentialWorkflowDefinition,
} from '../types/clientWorkflow';

export const PERIODICITY_LABELS: Record<PartnerActivityPeriodicity, string> = {
  annuel: 'Annuel',
  mensuel: 'Mensuel',
  hebdomadaire: 'Hebdomadaire',
  journalier: 'Journalier',
};

export const PARTNER_STATUS_LABELS: Record<PartnerActivityStatus, string> = {
  planifie: 'Planifié',
  en_cours: 'En cours',
  termine: 'Terminé',
  en_pause: 'En pause',
};

export function createDefaultPartnerActivities(workflows: SequentialWorkflowDefinition[]): PartnerScheduledActivity[] {
  const wf1 = workflows[0]?.id || '';
  const wf2 = workflows[1]?.id || wf1;
  const now = Date.now();
  const year = new Date().getFullYear();
  const monthStr = String(new Date().getMonth() + 1).padStart(2, '0');

  return [
    {
      id: 'partner_act_annuel_1',
      titre: 'Revue annuelle des risques & Plan d’audit',
      description: 'Consolidation de la cartographie annuelle et préparation du plan annuel d’audit.',
      periodicite: 'annuel',
      dateDebut: `${year}-01-15`,
      dateFin: `${year}-03-30`,
      heureExecution: '08:30',
      jourMois: 15,
      workflowId: wf1,
      responsable: 'Directeur Audit Interne',
      statut: 'en_cours',
      actif: true,
      createdAt: now - 86400000 * 7,
      updatedAt: now,
    },
    {
      id: 'partner_act_mensuel_1',
      titre: 'Contrôle mensuel Trésorerie & Banques',
      description: 'Rapprochements bancaires, caisses et suivi des suspens de fin de mois.',
      periodicite: 'mensuel',
      dateDebut: `${year}-${monthStr}-02`,
      dateFin: `${year}-${monthStr}-10`,
      heureExecution: '09:00',
      jourMois: 5,
      workflowId: wf1,
      responsable: 'Chef de mission Trésorerie',
      statut: 'planifie',
      actif: true,
      createdAt: now - 86400000 * 5,
      updatedAt: now,
    },
    {
      id: 'partner_act_hebdo_1',
      titre: 'Suivi hebdomadaire des recommandations',
      description: 'Relance automatique des porteurs de plans d’action et mise à jour du tableau de suivi.',
      periodicite: 'hebdomadaire',
      dateDebut: `${year}-${monthStr}-01`,
      dateFin: `${year}-${monthStr}-28`,
      heureExecution: '08:00',
      joursSemaine: 'Lundi, Jeudi',
      workflowId: wf2,
      responsable: 'Auditeur Senior',
      statut: 'en_cours',
      actif: true,
      createdAt: now - 86400000 * 3,
      updatedAt: now,
    },
    {
      id: 'partner_act_jour_1',
      titre: 'Contrôle journalier anomalies CAATs & écritures',
      description: 'Vérification quotidienne des doublons, écritures atypiques et alertes fraude.',
      periodicite: 'journalier',
      dateDebut: `${year}-${monthStr}-01`,
      dateFin: `${year}-${monthStr}-28`,
      heureExecution: '18:00',
      workflowId: wf1,
      responsable: 'Agent Partner Automatique',
      statut: 'planifie',
      actif: true,
      createdAt: now - 86400000,
      updatedAt: now,
    },
  ];
}

export function loadAuthorizedWorkflowIds(userId: string, mode: AgentBuilderMode, availableWorkflows: SequentialWorkflowDefinition[]): string[] {
  const key = `eaudit_agent_authorized_wfs_v1_${userId || 'default'}_${mode}`;
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        return parsed.filter((id): id is string => typeof id === 'string');
      }
    }
  } catch {
    // Fallback below
  }
  return availableWorkflows.filter((w) => w.validationStatus === 'valide' || w.applied).map((w) => w.id);
}

export function saveAuthorizedWorkflowIds(userId: string, mode: AgentBuilderMode, ids: string[]): void {
  const key = `eaudit_agent_authorized_wfs_v1_${userId || 'default'}_${mode}`;
  try {
    localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    // Ignore storage quota errors
  }
}

export function createInitialAgentMessages(mode: AgentBuilderMode): AgentWorkspaceMessage[] {
  return [
    {
      id: `agent_welcome_${mode}`,
      role: 'assistant',
      createdAt: Date.now(),
      source: 'chat',
      content:
        mode === 'partner'
          ? 'Bonjour, je suis **l’Agent Partner**. Je peux orchestrer vos workflows autorisés, suivre vos activités périodiques (annuelles, mensuelles, hebdomadaires et journalières) et générer vos livrables dans le **Répertoire Office**.'
          : 'Bonjour, je suis **l’Agent Intelligent E-audit**. Posez-moi une question par texte ou en discussion vocale, ou sélectionnez un workflow autorisé pour lancer son exécution.',
    },
  ];
}

export function loadAgentChatMessages(userId: string, mode: AgentBuilderMode): AgentWorkspaceMessage[] {
  const key = `eaudit_agent_chat_v1_${userId || 'default'}_${mode}`;
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as AgentWorkspaceMessage[];
      }
    }
  } catch {
    // Fallback below
  }
  return createInitialAgentMessages(mode);
}

export function saveAgentChatMessages(userId: string, mode: AgentBuilderMode, messages: AgentWorkspaceMessage[]): void {
  const key = `eaudit_agent_chat_v1_${userId || 'default'}_${mode}`;
  try {
    localStorage.setItem(key, JSON.stringify(messages.slice(-80)));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPartnerActivities(userId: string, workflows: SequentialWorkflowDefinition[]): PartnerScheduledActivity[] {
  const key = `eaudit_partner_activities_v1_${userId || 'default'}`;
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        return parsed as PartnerScheduledActivity[];
      }
    }
  } catch {
    // Fallback below
  }
  return createDefaultPartnerActivities(workflows);
}

export function savePartnerActivities(userId: string, activities: PartnerScheduledActivity[]): void {
  const key = `eaudit_partner_activities_v1_${userId || 'default'}`;
  try {
    localStorage.setItem(key, JSON.stringify(activities));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPartnerRunHistory(userId: string): PartnerRunHistoryEntry[] {
  const key = `eaudit_partner_run_history_v1_${userId || 'default'}`;
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        return parsed as PartnerRunHistoryEntry[];
      }
    }
  } catch {
    // Fallback below
  }
  return [];
}

export function savePartnerRunHistory(userId: string, entries: PartnerRunHistoryEntry[]): void {
  const key = `eaudit_partner_run_history_v1_${userId || 'default'}`;
  try {
    localStorage.setItem(key, JSON.stringify(entries.slice(0, 40)));
  } catch {
    // Ignore storage quota errors
  }
}

export function computeNextScheduleLabel(act: PartnerScheduledActivity): string {
  if (!act.actif) return 'En pause';
  const heure = act.heureExecution || '08:30';
  if (act.periodicite === 'journalier') {
    return `Tous les jours · ${heure}`;
  }
  if (act.periodicite === 'hebdomadaire') {
    return `${act.joursSemaine || 'Chaque lundi'} · ${heure}`;
  }
  if (act.periodicite === 'mensuel') {
    return `Le ${act.jourMois || 5} de chaque mois · ${heure}`;
  }
  return `Annuel (${act.dateDebut || 'Janvier'}) · ${heure}`;
}

export function stripMarkdownForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' bloc de code ')
    .replace(/\|[^\n]+\|/g, ' ')
    .replace(/[#*_`>~]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 600);
}

export function getDefaultAgentSystemPrompt(mode: AgentBuilderMode): string {
  if (mode === 'partner') {
    return (
      "Tu es l'Agent Partner E-audit (Pilotage, Planification & Orchestration). " +
      "Tu aides l'utilisateur à comprendre le logiciel E-Audit Suite via la base documentaire RAG (query_eaudit_rag), " +
      "à exécuter des workflows autorisés, à orchestrer des activités périodiques, et à le rediriger vers les Scénarios, " +
      "Workflows de scénario ou Workflows de scénario dynamiques adaptés à son besoin."
    );
  }
  return (
    "Tu es l'Agent Intelligent E-audit (Chat, Voix & Orchestration dynamique). " +
    "Tu réponds aux questions sur E-Audit Suite en consultant la documentation RAG (query_eaudit_rag), " +
    "tu composes ou exécutes des workflows dynamiques et des nodes, et tu guides l'utilisateur vers les Scénarios, " +
    "Workflows de scénario ou Workflows de scénario dynamiques les plus pertinents."
  );
}

export function createDefaultAgentSettings(
  mode: AgentBuilderMode,
  routingConfig?: {
    branches?: Array<{ id: string; enabled: boolean }>;
    scenarioWorkflows?: Array<{ id: string; enabled: boolean }>;
  } | null
): import('../types/clientWorkflow').AgentSettingsConfig {
  const allowedScenarioIds = (routingConfig?.branches || [])
    .filter((b) => b.enabled)
    .map((b) => b.id);
  const allowedScenarioWorkflowIds = (routingConfig?.scenarioWorkflows || [])
    .filter((wf) => wf.enabled)
    .map((wf) => wf.id);

  return {
    systemPrompt: getDefaultAgentSystemPrompt(mode),
    apiKeyStatus: 'actif',
    allowedScenarioIds,
    allowedScenarioWorkflowIds,
  };
}

export function loadAgentSettings(
  userId: string,
  mode: AgentBuilderMode,
  routingConfig?: {
    branches?: Array<{ id: string; enabled: boolean }>;
    scenarioWorkflows?: Array<{ id: string; enabled: boolean }>;
  } | null
): import('../types/clientWorkflow').AgentSettingsConfig {
  const defaults = createDefaultAgentSystemPromptSafe(mode, routingConfig);
  const key = `eaudit_agent_settings_v1_${userId || 'default'}_${mode}`;
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<import('../types/clientWorkflow').AgentSettingsConfig>;
      return {
        systemPrompt:
          typeof parsed.systemPrompt === 'string' && parsed.systemPrompt.trim()
            ? parsed.systemPrompt
            : defaults.systemPrompt,
        apiKeyStatus: parsed.apiKeyStatus === 'inactif' ? 'inactif' : 'actif',
        allowedScenarioIds: Array.isArray(parsed.allowedScenarioIds)
          ? parsed.allowedScenarioIds.filter((id): id is string => typeof id === 'string')
          : defaults.allowedScenarioIds,
        allowedScenarioWorkflowIds: Array.isArray(parsed.allowedScenarioWorkflowIds)
          ? parsed.allowedScenarioWorkflowIds.filter((id): id is string => typeof id === 'string')
          : defaults.allowedScenarioWorkflowIds,
      };
    }
  } catch {
    // Fallback below
  }
  return defaults;
}

function createDefaultAgentSystemPromptSafe(
  mode: AgentBuilderMode,
  routingConfig?: {
    branches?: Array<{ id: string; enabled: boolean }>;
    scenarioWorkflows?: Array<{ id: string; enabled: boolean }>;
  } | null
) {
  return createDefaultAgentSettings(mode, routingConfig);
}

export function saveAgentSettings(
  userId: string,
  mode: AgentBuilderMode,
  settings: import('../types/clientWorkflow').AgentSettingsConfig
): void {
  const key = `eaudit_agent_settings_v1_${userId || 'default'}_${mode}`;
  try {
    localStorage.setItem(key, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

