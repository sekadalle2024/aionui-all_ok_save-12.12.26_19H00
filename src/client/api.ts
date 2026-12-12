import type { AdminOverviewResponse, ClientStatus, ClientUser, MissionShareComment, MissionShareSummary, RegistrationMode, SaasSoftwareInfo, SharedMissionSnapshot, StoredConversation, StoredMessage, WorkflowType } from './types';

const TOKEN_STORAGE_KEY = 'eaudit_token';
const ADMIN_TOKEN_STORAGE_KEY = 'eaudit_admin_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getStoredAdminToken(): string | null {
  try {
    return localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredAdminToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const adminToken = getStoredAdminToken();
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (adminToken) {
    headers.set('x-admin-token', adminToken);
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    throw new Error(`Erreur serveur (${res.status}): ${text.slice(0, 200)}`);
  }

  if (!res.ok) {
    const message = typeof data.message === 'string' ? data.message : `Erreur HTTP ${res.status}`;
    throw new Error(message);
  }

  return data as T;
}

export const authApi = {
  async me(): Promise<{ success: boolean; user?: ClientUser }> {
    try {
      const data = await apiFetch<{ success: boolean; user: ClientUser }>('/api/auth/user');
      if (data.user?.role !== 'admin') {
        setStoredAdminToken(null);
      }
      return data;
    } catch {
      return { success: false };
    }
  },

  async login(payload: { username: string; password: string; remember?: boolean }): Promise<{ success: boolean; token: string; user: ClientUser }> {
    const data = await apiFetch<{ success: boolean; token: string; user: ClientUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (data.token) setStoredToken(data.token);
    if (data.user?.role !== 'admin') setStoredAdminToken(null);
    return data;
  },

  async register(payload: { username: string; password: string; nom?: string; prenom?: string; email?: string }): Promise<{ success: boolean; token: string; user: ClientUser }> {
    const data = await apiFetch<{ success: boolean; token: string; user: ClientUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (data.token) setStoredToken(data.token);
    if (data.user?.role !== 'admin') setStoredAdminToken(null);
    return data;
  },

  async logout(): Promise<void> {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } finally {
      setStoredToken(null);
      setStoredAdminToken(null);
    }
  },

  async adminAccess(password: string): Promise<{ success: boolean; token: string; adminToken: string; user: ClientUser }> {
    const data = await apiFetch<{ success: boolean; token: string; adminToken: string; user: ClientUser }>('/api/auth/admin-access', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    if (data.token) setStoredToken(data.token);
    if (data.adminToken) setStoredAdminToken(data.adminToken);
    return data;
  },
};

export const clientApi = {
  getSubscriptions(): Promise<{ success: boolean; softwares: SaasSoftwareInfo[]; user: ClientUser }> {
    return apiFetch('/api/client/subscriptions');
  },

  updateApiKeys(payload: { softwareId?: string; apiKey?: string; apiKeys?: Record<string, string> }): Promise<{ success: boolean; softwares: SaasSoftwareInfo[]; user: ClientUser }> {
    return apiFetch('/api/client/api-keys', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  getCustomWorkflows(): Promise<{ success: boolean; workflows: import('./types/clientWorkflow').ClientIntegratedCommand[] }> {
    return apiFetch('/api/client/custom-workflows');
  },

  saveCustomWorkflows(workflows: import('./types/clientWorkflow').ClientIntegratedCommand[]): Promise<{ success: boolean; workflows: import('./types/clientWorkflow').ClientIntegratedCommand[] }> {
    return apiFetch('/api/client/custom-workflows', {
      method: 'PUT',
      body: JSON.stringify({ workflows }),
    });
  },

  getSequentialWorkflows(): Promise<{ success: boolean; sequentialWorkflows: import('./types/clientWorkflow').SequentialWorkflowDefinition[] }> {
    return apiFetch('/api/client/sequential-workflows');
  },

  saveSequentialWorkflows(sequentialWorkflows: import('./types/clientWorkflow').SequentialWorkflowDefinition[]): Promise<{ success: boolean; sequentialWorkflows: import('./types/clientWorkflow').SequentialWorkflowDefinition[] }> {
    return apiFetch('/api/client/sequential-workflows', {
      method: 'PUT',
      body: JSON.stringify({ sequentialWorkflows }),
    });
  },
};

export const shareApi = {
  listMyShares(): Promise<{ success: boolean; shares: MissionShareSummary[] }> {
    return apiFetch('/api/shared-missions');
  },

  getConversationShare(conversationId: string): Promise<{ success: boolean; share: MissionShareSummary | null; comments: MissionShareComment[] }> {
    return apiFetch(`/api/conversations/${encodeURIComponent(conversationId)}/share`);
  },

  createOrUpdateConversationShare(conversationId: string, payload: { title?: string; allowComments?: boolean; rotateToken?: boolean }): Promise<{ success: boolean; share: MissionShareSummary; comments: MissionShareComment[] }> {
    return apiFetch(`/api/conversations/${encodeURIComponent(conversationId)}/share`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  revokeConversationShare(conversationId: string): Promise<{ success: boolean }> {
    return apiFetch(`/api/conversations/${encodeURIComponent(conversationId)}/share`, {
      method: 'DELETE',
    });
  },

  postOwnerComment(conversationId: string, payload: { content: string; messageId?: string }): Promise<{ success: boolean; comment: MissionShareComment }> {
    return apiFetch(`/api/conversations/${encodeURIComponent(conversationId)}/share/comments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getSharedMissionByToken(token: string): Promise<{ success: boolean; mission: SharedMissionSnapshot }> {
    return apiFetch(`/api/shared-missions/${encodeURIComponent(token)}`);
  },

  postCollaboratorComment(token: string, payload: { authorName: string; content: string; messageId?: string }): Promise<{ success: boolean; comment: MissionShareComment }> {
    return apiFetch(`/api/shared-missions/${encodeURIComponent(token)}/comments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};

export const adminApi = {
  async unlock(password: string): Promise<{ success: boolean; adminToken: string }> {
    const data = await apiFetch<{ success: boolean; adminToken: string }>('/api/admin/unlock', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    if (data.adminToken) setStoredAdminToken(data.adminToken);
    return data;
  },

  getOverview(): Promise<AdminOverviewResponse> {
    return apiFetch('/api/admin/overview');
  },

  updateSettings(registrationMode: RegistrationMode): Promise<{ success: boolean; registrationMode: RegistrationMode }> {
    return apiFetch('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({ registrationMode }),
    });
  },

  createClient(payload: { nom?: string; prenom?: string; email?: string; username: string; password: string; status?: ClientStatus }): Promise<{ success: boolean; clientId: string }> {
    return apiFetch('/api/admin/clients', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateClient(userId: string, payload: { nom?: string; prenom?: string; email?: string; username?: string; password?: string; status?: ClientStatus }): Promise<{ success: boolean }> {
    return apiFetch(`/api/admin/clients/${encodeURIComponent(userId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  updateClientStatus(userId: string, status: ClientStatus): Promise<{ success: boolean; status: ClientStatus }> {
    return apiFetch(`/api/admin/clients/${encodeURIComponent(userId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  bulkUpdateStatus(userIds: string[], status: ClientStatus): Promise<{ success: boolean; updatedCount: number; status: ClientStatus }> {
    return apiFetch('/api/admin/clients/bulk-status', {
      method: 'PATCH',
      body: JSON.stringify({ userIds, status }),
    });
  },

  updateClientPassword(userId: string, password: string): Promise<{ success: boolean }> {
    return apiFetch(`/api/admin/clients/${encodeURIComponent(userId)}/password`, {
      method: 'PATCH',
      body: JSON.stringify({ password }),
    });
  },

  addSubscription(userId: string, payload: { softwareId: string; debutAbonnement: string; finAbonnement: string; apiKey?: string }): Promise<{ success: boolean }> {
    return apiFetch(`/api/admin/clients/${encodeURIComponent(userId)}/subscriptions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  bulkAddSubscriptions(payload: { userIds: string[]; softwareId: string; debutAbonnement: string; finAbonnement: string; apiKey?: string }): Promise<{ success: boolean; updatedCount: number }> {
    return apiFetch('/api/admin/clients/bulk-subscriptions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateSubscription(userId: string, subId: string, payload: { debutAbonnement?: string; finAbonnement?: string; apiKey?: string }): Promise<{ success: boolean }> {
    return apiFetch(`/api/admin/clients/${encodeURIComponent(userId)}/subscriptions/${encodeURIComponent(subId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteSubscription(userId: string, subId: string): Promise<{ success: boolean }> {
    return apiFetch(`/api/admin/clients/${encodeURIComponent(userId)}/subscriptions/${encodeURIComponent(subId)}`, {
      method: 'DELETE',
    });
  },

  updateOnboardingRouting(routingConfig: import('./types/clientWorkflow').OnboardingRoutingConfig): Promise<{ success: boolean; routingConfig: import('./types/clientWorkflow').OnboardingRoutingConfig }> {
    return apiFetch('/api/admin/onboarding-routing', {
      method: 'PUT',
      body: JSON.stringify({ routingConfig }),
    });
  },
};

export interface SendMessageResponse {
  success: boolean;
  pending: boolean;
  jobId?: string;
  userMessage: StoredMessage;
  assistantMessage?: StoredMessage;
  conversation: StoredConversation;
}

export interface JobStatusResponse {
  success: boolean;
  status: 'pending' | 'completed';
  userMessage: StoredMessage;
  assistantMessage?: StoredMessage;
  conversation: StoredConversation;
}

export const chatApi = {
  listConversations(): Promise<{ success: boolean; conversations: StoredConversation[] }> {
    return apiFetch('/api/conversations');
  },

  createConversation(payload: { name?: string; type: WorkflowType }): Promise<{ success: boolean; conversation: StoredConversation }> {
    return apiFetch('/api/conversations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getConversation(id: string): Promise<{ success: boolean; conversation: StoredConversation; messages: StoredMessage[] }> {
    return apiFetch(`/api/conversations/${encodeURIComponent(id)}`);
  },

  deleteConversation(id: string): Promise<{ success: boolean }> {
    return apiFetch(`/api/conversations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  appendMessage(conversationId: string, payload: { role?: 'user' | 'assistant'; content: string; metadata?: Record<string, unknown> }): Promise<{ success: boolean; message: StoredMessage; conversation: StoredConversation }> {
    return apiFetch(`/api/conversations/${encodeURIComponent(conversationId)}/messages`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  patchMessage(conversationId: string, messageId: string, payload: { content?: string; metadataPatch?: Record<string, unknown> }): Promise<{ success: boolean; message: StoredMessage }> {
    return apiFetch(`/api/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteMessage(conversationId: string, messageId: string): Promise<{ success: boolean }> {
    return apiFetch(`/api/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}`, {
      method: 'DELETE',
    });
  },

  sendMessage(conversationId: string, payload: { content: string; attachments?: unknown[]; softwareId?: string }): Promise<SendMessageResponse> {
    return apiFetch(`/api/conversations/${encodeURIComponent(conversationId)}/send`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getJobStatus(conversationId: string, jobId: string): Promise<JobStatusResponse> {
    return apiFetch(`/api/conversations/${encodeURIComponent(conversationId)}/jobs/${encodeURIComponent(jobId)}`);
  },

  extractAttachments(files: Array<{ name: string; filename?: string; mimeType?: string; base64Content?: string; textContent?: string }>): Promise<{ success: boolean; attachments: import('./types').ClaraAttachmentPayload[] }> {
    return apiFetch('/api/attachments/extract', {
      method: 'POST',
      body: JSON.stringify({ files }),
    });
  },
};

export interface N8nExecuteResponse {
  ok: boolean;
  pending?: boolean;
  jobId?: string;
  content?: string;
  metadata?: {
    format?: string;
    caseName?: string;
    routeKey?: string;
    endpoint?: string;
    [key: string]: unknown;
  };
}

export const n8nApi = {
  async executeCommand(payload: { message: string; baseUrl?: string; attachments?: unknown[]; softwareId?: string }): Promise<N8nExecuteResponse> {
    const initial = await apiFetch<N8nExecuteResponse>('/api/n8n/execute', {
      method: 'POST',
      body: JSON.stringify({ ...payload, asyncJob: true }),
    });

    if (!initial.pending || !initial.jobId) {
      return initial;
    }

    const deadline = Date.now() + 10 * 60 * 1000;
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 2500));
      const statusRes = await apiFetch<{
        ok: boolean;
        status: 'pending' | 'completed';
        content?: string;
        metadata?: N8nExecuteResponse['metadata'];
      }>(`/api/n8n/jobs/${encodeURIComponent(initial.jobId)}`);

      if (statusRes.status === 'completed') {
        return {
          ok: true,
          pending: false,
          jobId: initial.jobId,
          content: statusRes.content,
          metadata: statusRes.metadata,
        };
      }
    }

    throw new Error('Timeout lors de l’exécution de la commande n8n.');
  },
};

export interface ExecuteSequentialNodePayload {
  nodeId?: string;
  nodeName?: string;
  sourceKind?: string;
  agentCatalogId?: string;
  mode?: string;
  commandText: string;
  previousContext?: string;
  previousJson?: unknown;
  attachments?: unknown[];
  softwareId?: string;
  baseUrl?: string;
}

export const workflowApi = {
  async executeNode(payload: ExecuteSequentialNodePayload): Promise<N8nExecuteResponse & { routedCommand?: string }> {
    const initial = await apiFetch<N8nExecuteResponse & { routedCommand?: string }>('/api/workflow/execute-node', {
      method: 'POST',
      body: JSON.stringify({ ...payload, asyncJob: true }),
    });

    if (!initial.pending || !initial.jobId) {
      return initial;
    }

    const deadline = Date.now() + 10 * 60 * 1000;
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 2500));
      const statusRes = await apiFetch<{
        ok: boolean;
        status: 'pending' | 'completed';
        content?: string;
        metadata?: N8nExecuteResponse['metadata'];
      }>(`/api/n8n/jobs/${encodeURIComponent(initial.jobId)}`);

      if (statusRes.status === 'completed') {
        return {
          ok: true,
          pending: false,
          jobId: initial.jobId,
          routedCommand: initial.routedCommand,
          content: statusRes.content,
          metadata: statusRes.metadata,
        };
      }
    }

    throw new Error('Timeout lors de l’exécution du node séquentiel.');
  },
};

export const sharedFolderApi = {
  listFolders(): Promise<{ success: boolean; folders: import('./types').SharedFolderItem[] }> {
    return apiFetch('/api/shared-folders');
  },

  upsertFolder(payload: {
    folderId?: string;
    name: string;
    authorizedEmails: string[];
    allowExternalUpload?: boolean;
  }): Promise<{ success: boolean; folder: import('./types').SharedFolderItem }> {
    return apiFetch('/api/shared-folders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  uploadFile(
    folderId: string,
    payload: {
      name: string;
      mimeType?: string;
      contentText?: string;
      jsonContent?: unknown;
      direction?: 'output' | 'received';
    }
  ): Promise<{ success: boolean; folder: import('./types').SharedFolderItem; file: import('./types').SharedFolderFileItem }> {
    return apiFetch(`/api/shared-folders/${encodeURIComponent(folderId)}/files`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteFile(folderId: string, fileId: string): Promise<{ success: boolean; folder: import('./types').SharedFolderItem }> {
    return apiFetch(`/api/shared-folders/${encodeURIComponent(folderId)}/files/${encodeURIComponent(fileId)}`, {
      method: 'DELETE',
    });
  },

  async getPublicFolder(token: string, email: string): Promise<{ success: boolean; folder: import('./types').SharedFolderItem }> {
    const res = await fetch(`/api/shared-folders/public/${encodeURIComponent(token)}?email=${encodeURIComponent(email.trim())}`);
    const data = (await res.json().catch(() => ({}))) as { success?: boolean; folder?: import('./types').SharedFolderItem; message?: string };
    if (!res.ok || !data.folder) {
      throw new Error(data.message || 'Accès au dossier partagé refusé.');
    }
    return { success: true, folder: data.folder };
  },

  async uploadPublicFile(
    token: string,
    payload: {
      email: string;
      name: string;
      mimeType?: string;
      contentText?: string;
      jsonContent?: unknown;
    }
  ): Promise<{ success: boolean; folder: import('./types').SharedFolderItem; file: import('./types').SharedFolderFileItem }> {
    const res = await fetch(`/api/shared-folders/public/${encodeURIComponent(token)}/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as {
      success?: boolean;
      folder?: import('./types').SharedFolderItem;
      file?: import('./types').SharedFolderFileItem;
      message?: string;
    };
    if (!res.ok || !data.folder || !data.file) {
      throw new Error(data.message || 'Échec du dépôt de document.');
    }
    return { success: true, folder: data.folder, file: data.file };
  },
};

export const onboardingApi = {
  getRouting(): Promise<{ success: boolean; routingConfig: import('./types/clientWorkflow').OnboardingRoutingConfig | null }> {
    return apiFetch('/api/onboarding/routing');
  },

  generateSequentialWorkflow(payload: {
    workflowName: string;
    businessProfile: string;
    periodicityMode: string;
    periodicityDetail: string;
    tasks: import('./types/clientWorkflow').AutomationTaskInput[];
    catalogSummary: Array<{
      sourceKind: string;
      id: string;
      name: string;
      category: string;
      description: string;
      variableKeys: string[];
    }>;
    feedbackMessage?: string;
    existingWorkflowSummary?: string;
  }): Promise<{
    success: boolean;
    plan: import('./utils/automationWorkflowMatcher').AgentGeneratedWorkflowPlan;
  }> {
    return apiFetch('/api/onboarding/generate-sequential-workflow', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};

export const agentApi = {
  getSettings(mode: 'intelligent' | 'partner'): Promise<{
    success: boolean;
    settings: import('./types/clientWorkflow').AgentSettingsConfig | null;
    serverGeminiConfigured?: boolean;
  }> {
    return apiFetch(`/api/agent/settings/${encodeURIComponent(mode)}`);
  },

  saveSettings(
    mode: 'intelligent' | 'partner',
    settings: import('./types/clientWorkflow').AgentSettingsConfig
  ): Promise<{
    success: boolean;
    settings: import('./types/clientWorkflow').AgentSettingsConfig;
    serverGeminiConfigured?: boolean;
  }> {
    return apiFetch(`/api/agent/settings/${encodeURIComponent(mode)}`, {
      method: 'PUT',
      body: JSON.stringify({ settings }),
    });
  },

  chat(payload: {
    mode: 'intelligent' | 'partner';
    message: string;
    history?: Array<{ role: string; content: string }>;
    agentSettings?: {
      systemPrompt?: string;
      apiKeyStatus?: 'actif' | 'inactif';
    };
    authorizedWorkflows?: Array<{ id: string; nom: string; referenceCode: string; nodesCount: number; stepsPreview: string }>;
    commandBuilders?: Array<{ id: string; name: string; category: string; referenceCode: string }>;
    commandUsers?: Array<{ id: string; label: string; logicielId: string; logicielLabel: string; phaseLabel: string; referenceCode: string }>;
    agentNodes?: Array<{ catalogId: string; shortLabel: string; name: string; categoryId: string; description: string }>;
    activities?: Array<{ id: string; titre: string; periodicite: string; workflowId: string; statut: string; heureExecution: string }>;
    scenarios?: Array<{
      id: string;
      code: string;
      title: string;
      optionLabel: string;
      description: string;
      subScenarios?: Array<{ id: string; code: string; title: string }>;
    }>;
    scenarioWorkflows?: Array<{
      id: string;
      code: string;
      title: string;
      description: string;
      items: Array<{ scenarioId: string; subScenarioId?: string; checked: boolean; order: number }>;
    }>;
  }): Promise<import('./types/clientWorkflow').AgentWorkspaceChatResponse> {
    return apiFetch('/api/agent/workspace-chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};

export const ragApi = {
  chat(payload: { message: string; history?: Array<{ role: string; content: string }>; systemExtraContext?: string }): Promise<{
    success: boolean;
    reply: string;
    toolCallsExecuted?: Array<{ name: string; isError: boolean }>;
    rounds?: number;
  }> {
    return apiFetch('/api/rag/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getGeminiLiveWsUrl(): string {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const token = getStoredToken();
    const qs = token ? `?token=${encodeURIComponent(token)}` : '';
    return `${protocol}//${window.location.host}/ws/gemini-live${qs}`;
  },
};
