import type { LeadBalanceSavedData } from './utils/leadBalanceEngine';
import type { EchantillonnageSavedData } from './utils/echantillonnageEngine';

export type ClientStatus = 'autorise' | 'bloque' | 'suspendu' | 'en_attente';
export type RegistrationMode = 'cas1' | 'cas2';
export type WorkflowType = 'n8n' | 'n8n-multi-workflow';

export interface SaasSoftwareInfo {
  id: string;
  name: string;
}

export interface EvaluatedSoftwareSecurity {
  softwareId: string;
  softwareName: string;
  hasSubscription: boolean;
  debutAbonnement: string;
  finAbonnement: string;
  clientApiKey: string;
  apiKeyFormatValid: boolean;
  apiKeyConform: boolean;
  periodValid: boolean;
  daysRemaining: number;
  nodeUnlocked: boolean;
  isActive: boolean;
}

export interface ClientSubscriptionView {
  no: number;
  id: string;
  softwareId: string;
  softwareName: string;
  debutAbonnement: string;
  finAbonnement: string;
  clientApiKey: string;
  apiKeyConform: boolean;
  periodValid: boolean;
  daysRemaining: number;
  isActive: boolean;
}

export interface ClientUser {
  id: string;
  username: string;
  nom: string;
  prenom: string;
  email: string;
  role: 'admin' | 'user';
  status: ClientStatus;
  clientApiKeys: Record<string, string>;
  subscriptionsView: ClientSubscriptionView[];
  softwareAccess: Record<string, EvaluatedSoftwareSecurity>;
  registrationMode: RegistrationMode;
}

export interface StoredConversation {
  id: string;
  userId: string;
  name: string;
  type: WorkflowType;
  createdAt: number;
  updatedAt: number;
}

export interface ConsoSavedData {
  fullContent?: string;
  simpleContent?: string;
  updatedAt?: number;
}

export interface StoredMessage {
  id: string;
  conversationId: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  metadata?: Record<string, unknown> & {
    format?: string;
    endpoint?: string;
    caseName?: string;
    routeKey?: string;
    error?: string;
    method?: string;
    sampleSize?: number | null;
    interval?: number | null;
    fixedRecords?: number[] | null;
    monetaryColumn?: string | null;
    consoData?: Record<string, ConsoSavedData>;
    leadBalanceData?: LeadBalanceSavedData;
    _leadDomSyncedAt?: number;
    samplingData?: EchantillonnageSavedData;
    _samplingDomSyncedAt?: number;
    attachments?: ClaraAttachmentPayload[];
  };
  createdAt: number;
}

export interface AdminSubscriptionItem extends ClientSubscriptionView {
  apiKey: string;
}

export interface AdminClientEntry {
  no: number;
  id: string;
  username: string;
  nom: string;
  prenom: string;
  email: string;
  status: ClientStatus;
  createdAt: number;
  subscriptions: AdminSubscriptionItem[];
}

export interface AdminOverviewResponse {
  success: boolean;
  registrationMode: RegistrationMode;
  softwares: SaasSoftwareInfo[];
  clients: AdminClientEntry[];
}

export type ClaraAttachmentType = 'excel' | 'word' | 'pdf' | 'text' | 'json';

export interface ClaraAttachmentPayload {
  id: string;
  name: string;
  filename: string;
  type: ClaraAttachmentType;
  mimeType: string;
  size: number;
  processed: boolean;
  extractedText: string;
  hierarchicalData?: Record<string, unknown>;
  structuredData?: Record<string, unknown>;
  tables?: Record<string, Record<string, unknown>[]>[];
  sheets?: Record<string, Record<string, unknown>[]>;
  tableCount?: number;
  pageCount?: number;
  rawBase64?: string;
  parserEngine: string;
  processingResult: {
    success: boolean;
    method: string;
    error?: string;
  };
}

export interface MissionShareComment {
  id: string;
  shareId: string;
  authorName: string;
  authorRole: 'owner' | 'reviewer';
  messageId?: string;
  content: string;
  createdAt: number;
}

export interface MissionShareSummary {
  id: string;
  shareToken: string;
  conversationId: string;
  conversationTitle: string;
  ownerDisplayName: string;
  title: string;
  allowComments: boolean;
  isActive: boolean;
  createdAt: number;
  updatedAt: number;
  commentsCount: number;
}

export interface SharedMissionSnapshot {
  shareId: string;
  title: string;
  conversationId: string;
  conversationTitle: string;
  ownerDisplayName: string;
  allowComments: boolean;
  isActive: boolean;
  createdAt: number;
  updatedAt: number;
  messages: StoredMessage[];
  comments: MissionShareComment[];
}

export interface SharedFolderFileItem {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  direction: 'output' | 'received';
  uploadedByEmail: string;
  contentText?: string;
  jsonContent?: unknown;
  createdAt: number;
}

export interface SharedFolderItem {
  id: string;
  shareToken: string;
  ownerUserId: string;
  ownerEmail?: string;
  ownerDisplayName: string;
  name: string;
  authorizedEmails: string[];
  allowExternalUpload: boolean;
  files: SharedFolderFileItem[];
  createdAt: number;
  updatedAt: number;
}

