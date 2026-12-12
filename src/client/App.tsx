import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowUp, BarChart3, BookOpen, Check, CheckCircle2, ChevronRight, Copy, CreditCard, Download, FilePlus2, GraduationCap, KeyRound, LayoutGrid, LogOut, Mail, Maximize2, Minimize2, Palette, PanelLeft, PanelRight, Paperclip, PlayCircle, Plus, Settings, Share2, Shield, Sparkles, Terminal, Trash2, Upload, User as UserIcon, UserCheck, UserPlus, Workflow, X } from 'lucide-react';
import * as XLSX from 'xlsx-republish';
import { authApi, chatApi, shareApi } from './api';
import type { ClaraAttachmentPayload, ClientUser, StoredConversation, StoredMessage } from './types';
import type { ClientSessionConfig } from './types/workflow';
import { initializeScreenMode } from './utils/screenManager';
import { findMessageContainer, getMessageIdFromContainer, persistMessageTablesToServer } from './utils/tablePersistence';
import { hydrateClientSqliteFromServer } from './utils/eAuditSqliteStore';
import type { LeadBalanceSavedData } from './utils/leadBalanceEngine';
import type { EchantillonnageSavedData } from './utils/echantillonnageEngine';
import { registerMissionTemplatesBridge, type EAuditMissionTemplatesAPI } from './utils/missionTemplatesBridge';
import { claraAttachmentService } from './utils/claraAttachmentService';
import { downloadAttachmentFile } from './utils/attachmentDownload';
import { applyCopilotThemeToDocument, COPILOT_THEMES, getCopilotTheme, loadSavedCopilotTheme, saveCopilotTheme, type CopilotThemeId } from './utils/copilotTheme';
import LoginView from './components/LoginView';
import DemarrerMenu from './components/DemarrerMenu';
import ScreenSelector from './components/ScreenSelector';
import MessageRenderer from './components/MessageRenderer';
import ApiKeysModal from './components/ApiKeysModal';
import AdminPortal from './components/AdminPortal';
import TemplateChatContextMenu from './components/TemplateChatContextMenu';
import RightSlidePanel from './components/RightSlidePanel';
import OfficeFileIcon from './components/OfficeFileIcon';
import LogoShootingStar from './components/LogoShootingStar';
import DocumentPickerModal from './components/DocumentPickerModal';
import ProductDemoTour from './components/ProductDemoTour';
import WorkflowCommandBuilderView, { type OnboardingStepTab } from './components/WorkflowCommandBuilderView';
import CommandUpdateView from './components/CommandUpdateView';
import ReportBuilderWorkspaceView, { type AuditReportSubMode, type ReportWorkspaceMode } from './components/ReportBuilderWorkspaceView';
import ShareMissionModal from './components/ShareMissionModal';
import SharedMissionViewer from './components/SharedMissionViewer';
import SharedFolderViewer from './components/SharedFolderViewer';
import { loadDocumentHistory, mergeMessageAttachmentsIntoHistory, saveDocumentHistory, upsertDocumentsIntoHistory, type DocumentSourceCategory, type UploadedDocumentHistoryItem } from './utils/documentHistory';
import { loadClientWorkflowsLocal, parseCollaborativeImportPayload, saveClientWorkflowsLocal } from './utils/clientWorkflowEngine';

const WORKFLOW_BUILDER_MENU_ITEMS: Array<{ id: OnboardingStepTab; label: string }> = [
  { id: 'cartographie', label: 'Workflow builder - cartographie des lignes de defenses' },
  { id: 'database', label: 'Workflow builder - database service' },
  { id: 'profil', label: 'Workflow builder - modélisation des commande' },
  { id: 'update', label: 'Workflow builder - update des commandes' },
  { id: 'sequentiel', label: 'Workflow builder - séquentiel' },
  { id: 'menu', label: 'Workflow builder - Menu' },
  { id: 'partages', label: 'Workflow builder - partagés' },
  { id: 'intelligent', label: 'Workflow builder - intelligent' },
  { id: 'partner', label: 'Workflow builder - partner' },
];

const MODELISATION_STEP_TABS: ReadonlySet<OnboardingStepTab> = new Set(['profil', 'besoins', 'etude', 'documents', 'commandes', 'execution', 'integration']);

declare global {
  interface Window {
    XLSX?: typeof XLSX;
    eauditMissionTemplatesAPI?: EAuditMissionTemplatesAPI;
    claraverseSyncAPI?: {
      getCurrentSessionId: () => string;
      getSavedConsolidation: (table: HTMLTableElement) => { fullContent?: string; simpleContent?: string } | null;
      saveConsolidation: (table: HTMLTableElement, payload: { fullContent?: string; simpleContent?: string }) => void;
      forceSaveTable: (table: Element) => void;
      notifyTableUpdate?: (tableId: string, table: Element, source?: string) => void;
      saveAllTables: () => void;
    };
  }
}

function deduplicateById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Map<string, T>();
  for (const item of items) {
    if (!item || !item.id) continue;
    seen.set(item.id, item);
  }
  return Array.from(seen.values());
}

function mergeUniqueMessages(existing: StoredMessage[], incoming: StoredMessage[]): StoredMessage[] {
  const byId = new Map<string, StoredMessage>();
  for (const msg of existing) {
    if (msg && msg.id) byId.set(msg.id, msg);
  }
  for (const msg of incoming) {
    if (msg && msg.id) byId.set(msg.id, msg);
  }
  return Array.from(byId.values());
}

function computeUserInitials(user: ClientUser): string {
  const p = (user.prenom || '').trim();
  const n = (user.nom || '').trim();
  if (p && n) return `${p[0]}${n[0]}`.toUpperCase();
  const base = (p || n || user.username || 'EA').trim();
  return base.slice(0, 2).toUpperCase();
}

const App: React.FC = () => {
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState<ClientUser | null>(null);
  const [view, setView] = useState<'chat' | 'admin' | 'profile' | 'command-builder' | 'command-update' | 'report-builder'>('chat');

  const [themeId, setThemeId] = useState<CopilotThemeId>(() => loadSavedCopilotTheme());
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [rightSlideOpen, setRightSlideOpen] = useState(false);
  const [slideExpanded, setSlideExpanded] = useState(false);
  const [slidePanelMode, setSlidePanelMode] = useState<'account' | 'document'>('account');
  const [selectedSlideDocument, setSelectedSlideDocument] = useState<ClaraAttachmentPayload | null>(null);
  const [slideMessageDocuments, setSlideMessageDocuments] = useState<ClaraAttachmentPayload[] | null>(null);

  const [activeNavItem, setActiveNavItem] = useState<'new' | 'workflow' | 'command-builder' | 'command-update' | 'report' | 'accueil' | 'abonnement' | 'profil' | 'demo' | 'themes' | 'elearning'>('new');
  const [selectedWorkflowOption, setSelectedWorkflowOption] = useState<'Workflow' | 'Workflow team' | 'Workflow database' | null>(null);
  const [selectedDemoOption, setSelectedDemoOption] = useState<'Page hero' | 'Page parcours' | 'Atelier pratique' | null>(null);
  const [conversations, setConversations] = useState<StoredConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<StoredMessage[]>([]);

  const [inputValue, setInputValue] = useState('');
  const [attachments, setAttachments] = useState<ClaraAttachmentPayload[]>([]);
  const [extractingAttachments, setExtractingAttachments] = useState(false);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [composerDragActive, setComposerDragActive] = useState(false);
  const [sending, setSending] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  const [apiKeysOpen, setApiKeysOpen] = useState(false);
  const [accountSwitchOpen, setAccountSwitchOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [workflowBuilderMenuOpen, setWorkflowBuilderMenuOpen] = useState(false);
  const [reportBuilderMenuOpen, setReportBuilderMenuOpen] = useState(false);
  const [reportWorkspaceMode, setReportWorkspaceMode] = useState<ReportWorkspaceMode>('dashboard');
  const [reportAuditSubMode, setReportAuditSubMode] = useState<AuditReportSubMode>('doc');
  const [requestedBuilderTab, setRequestedBuilderTab] = useState<OnboardingStepTab | null>(null);
  const [requestedBuilderTabNonce, setRequestedBuilderTabNonce] = useState(0);
  const [activeBuilderTab, setActiveBuilderTab] = useState<OnboardingStepTab>('profil');
  const [workflowMenuOpen, setWorkflowMenuOpen] = useState(false);
  const [demoMenuOpen, setDemoMenuOpen] = useState(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [pedagogicalOpen, setPedagogicalOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fallbackFullscreen, setFallbackFullscreen] = useState(false);
  const [documentHistory, setDocumentHistory] = useState<UploadedDocumentHistoryItem[]>([]);
  const [documentPickerOpen, setDocumentPickerOpen] = useState(false);
  const [productDemoOpen, setProductDemoOpen] = useState(false);
  const [productDemoInitialItemId, setProductDemoInitialItemId] = useState<string | null>(null);
  const [sharedViewerToken, setSharedViewerToken] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('share')?.trim() || null;
    } catch {
      return null;
    }
  });
  const [sharedFolderToken, setSharedFolderToken] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('sharedFolder')?.trim() || null;
    } catch {
      return null;
    }
  });
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [sharedConversationIds, setSharedConversationIds] = useState<Record<string, boolean>>({});

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingUploadCategoryRef = useRef<DocumentSourceCategory>('computer');
  const pollTimerRef = useRef<number | null>(null);
  const plusMenuRef = useRef<HTMLDivElement>(null);
  const settingsMenuRef = useRef<HTMLDivElement>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const themeMenuRef = useRef<HTMLDivElement>(null);
  const workflowBuilderMenuRef = useRef<HTMLDivElement>(null);
  const reportBuilderMenuRef = useRef<HTMLDivElement>(null);
  const workflowMenuRef = useRef<HTMLDivElement>(null);
  const demoMenuRef = useRef<HTMLDivElement>(null);

  const currentTheme = useMemo(() => getCopilotTheme(themeId), [themeId]);

  // Apply selected Copilot theme CSS tokens
  useEffect(() => {
    applyCopilotThemeToDocument(themeId);
    saveCopilotTheme(themeId);
  }, [themeId]);

  useEffect(() => {
    const onFullscreenChange = () => {
      const nativeFs = Boolean(document.fullscreenElement);
      setIsFullscreen(nativeFs);
      if (!nativeFs) {
        setFallbackFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const effectiveFullscreen = isFullscreen || fallbackFullscreen;

  const handleToggleFullscreen = useCallback(async () => {
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // ignore exit error
      }
      setFallbackFullscreen(false);
      return;
    }
    if (fallbackFullscreen) {
      setFallbackFullscreen(false);
      return;
    }
    try {
      await document.documentElement.requestFullscreen();
    } catch {
      setFallbackFullscreen(true);
    }
  }, [fallbackFullscreen]);

  const handleSelectWorkflowBuilderItem = useCallback((tabId: OnboardingStepTab) => {
    setActiveNavItem(tabId === 'update' ? 'command-update' : 'command-builder');
    setView('command-builder');
    setRequestedBuilderTab(tabId);
    setRequestedBuilderTabNonce((n) => n + 1);
    setActiveBuilderTab(tabId);
    setWorkflowBuilderMenuOpen(false);
  }, []);

  const handleSelectReportMode = useCallback((mode: ReportWorkspaceMode, subMode?: AuditReportSubMode) => {
    setActiveNavItem('report');
    setReportWorkspaceMode(mode);
    if (subMode) {
      setReportAuditSubMode(subMode);
    }
    setView('report-builder');
    setReportBuilderMenuOpen(false);
  }, []);

  const currentWorkflowBuilderPopoverId: OnboardingStepTab | null = useMemo(() => {
    if (view === 'command-update') return 'update';
    if (view !== 'command-builder') return null;
    if (MODELISATION_STEP_TABS.has(activeBuilderTab)) return 'profil';
    return activeBuilderTab;
  }, [activeBuilderTab, view]);

  // Close open popovers on outside click or Escape
  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (plusMenuOpen && plusMenuRef.current && !plusMenuRef.current.contains(target)) {
        setPlusMenuOpen(false);
        setPedagogicalOpen(false);
      }
      if (settingsMenuOpen && settingsMenuRef.current && !settingsMenuRef.current.contains(target)) {
        setSettingsMenuOpen(false);
      }
      if (accountMenuOpen && accountMenuRef.current && !accountMenuRef.current.contains(target)) {
        setAccountMenuOpen(false);
      }
      if (themeMenuOpen && themeMenuRef.current && !themeMenuRef.current.contains(target)) {
        setThemeMenuOpen(false);
      }
      if (workflowBuilderMenuOpen && workflowBuilderMenuRef.current && !workflowBuilderMenuRef.current.contains(target)) {
        setWorkflowBuilderMenuOpen(false);
      }
      if (reportBuilderMenuOpen && reportBuilderMenuRef.current && !reportBuilderMenuRef.current.contains(target)) {
        setReportBuilderMenuOpen(false);
      }
      if (workflowMenuOpen && workflowMenuRef.current && !workflowMenuRef.current.contains(target)) {
        setWorkflowMenuOpen(false);
      }
      if (demoMenuOpen && demoMenuRef.current && !demoMenuRef.current.contains(target)) {
        setDemoMenuOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPlusMenuOpen(false);
        setPedagogicalOpen(false);
        setSettingsMenuOpen(false);
        setAccountMenuOpen(false);
        setThemeMenuOpen(false);
        setWorkflowBuilderMenuOpen(false);
        setReportBuilderMenuOpen(false);
        setWorkflowMenuOpen(false);
        setDemoMenuOpen(false);
        setFallbackFullscreen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [accountMenuOpen, demoMenuOpen, plusMenuOpen, reportBuilderMenuOpen, settingsMenuOpen, themeMenuOpen, workflowBuilderMenuOpen, workflowMenuOpen]);

  // Auto-resize composer textarea cleanly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(Math.max(el.scrollHeight, 36), 196);
    el.style.height = `${nextHeight}px`;
  }, [inputValue]);

  // Initialize widescreen manager once
  useEffect(() => {
    initializeScreenMode();
  }, []);

  const refreshCurrentUser = useCallback(async () => {
    try {
      const res = await authApi.me();
      if (res.success && res.user) {
        setUser(res.user);
      }
    } catch {
      // ignore
    }
  }, []);

  // Load current user on startup
  useEffect(() => {
    void authApi
      .me()
      .then((res) => {
        if (res.success && res.user) {
          setUser(res.user);
        }
      })
      .catch(() => undefined)
      .finally(() => setAuthChecked(true));
  }, []);

  const loadConversations = useCallback(async () => {
    try {
      const res = await chatApi.listConversations();
      const list = deduplicateById(res.conversations || []);
      setConversations(list);
      if (!activeConvIdRef.current && list.length > 0) {
        setActiveConvId(list[0].id);
      }
    } catch (err) {
      console.error('[E-audit] Failed to load conversations:', err);
    }
  }, []);

  useEffect(() => {
    if (user) {
      void loadConversations();
      setDocumentHistory(loadDocumentHistory(user.id));
      void shareApi
        .listMyShares()
        .then((res) => {
          const map: Record<string, boolean> = {};
          for (const s of res.shares || []) {
            if (s.isActive) map[s.conversationId] = true;
          }
          setSharedConversationIds(map);
        })
        .catch(() => undefined);
    } else {
      setConversations([]);
      setActiveConvId(null);
      setMessages([]);
      setDocumentHistory([]);
      setSharedConversationIds({});
    }
  }, [user, loadConversations]);

  // Keep Top-20 uploaded document history in sync with attachments in loaded messages
  useEffect(() => {
    if (!user || messages.length === 0) return;
    setDocumentHistory((prev) => {
      const merged = mergeMessageAttachmentsIntoHistory(prev, messages);
      if (merged.length === prev.length && merged.every((m, idx) => m.key === prev[idx]?.key && m.uploadedAt === prev[idx]?.uploadedAt)) {
        return prev;
      }
      saveDocumentHistory(user.id, merged);
      return merged;
    });
  }, [user, messages]);

  // Load messages when active conversation changes
  useEffect(() => {
    if (!user || !activeConvId) {
      setMessages([]);
      return;
    }
    if (skipNextConvLoadRef.current === activeConvId) {
      skipNextConvLoadRef.current = null;
      window.setTimeout(() => {
        window.dispatchEvent(new Event('claraverse:sync:ready'));
      }, 120);
      return;
    }
    let cancelled = false;
    chatApi
      .getConversation(activeConvId)
      .then((res) => {
        if (!cancelled) {
          setMessages(deduplicateById(res.messages || []));
          window.setTimeout(() => {
            window.dispatchEvent(new Event('claraverse:sync:ready'));
          }, 120);
        }
      })
      .catch((err) => console.error('[E-audit] Failed to load conversation:', err));

    return () => {
      cancelled = true;
    };
  }, [user, activeConvId]);

  // Scroll to bottom when messages update
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  // Cleanup polling timer on unmount
  useEffect(() => {
    return () => {
      if (pollTimerRef.current) {
        window.clearInterval(pollTimerRef.current);
      }
    };
  }, []);

  // Keep fresh refs for async table persistence and templates bridge callbacks
  const activeConvIdRef = useRef<string | null>(activeConvId);
  const skipNextConvLoadRef = useRef<string | null>(null);
  const messagesRef = useRef<StoredMessage[]>(messages);
  const conversationsRef = useRef<StoredConversation[]>(conversations);
  const userRef = useRef<ClientUser | null>(user);
  const pendingSaveTimersRef = useRef<Map<string, number>>(new Map());
  const pendingSaveTargetsRef = useRef<Map<string, Element>>(new Map());

  useEffect(() => {
    activeConvIdRef.current = activeConvId;
  }, [activeConvId]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const fullName = `${user.prenom || ''} ${user.nom || ''}`.trim() || user.username;
    void hydrateClientSqliteFromServer({
      client: fullName,
      email: user.email,
      userSignature: user.username,
    });
  }, [user]);

  const applyLocalSyncedMessageContent = useCallback((messageId: string, newContent: string) => {
    const syncedAt = Date.now();
    messagesRef.current = messagesRef.current.map((m) => (m.id === messageId ? { ...m, content: newContent, metadata: { ...m.metadata, _domSyncedAt: syncedAt } } : m));
    setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, content: newContent, metadata: { ...m.metadata, _domSyncedAt: syncedAt } } : m)));
  }, []);

  const applyLocalSyncedLeadBalanceData = useCallback((messageId: string, leadBalanceData: LeadBalanceSavedData) => {
    const syncedAt = Date.now();
    const updateMsg = (m: StoredMessage): StoredMessage => (m.id === messageId ? { ...m, metadata: { ...m.metadata, leadBalanceData, _leadDomSyncedAt: syncedAt } } : m);
    messagesRef.current = messagesRef.current.map(updateMsg);
    setMessages((prev) => prev.map(updateMsg));
  }, []);

  const applyLocalSyncedSamplingData = useCallback((messageId: string, samplingData: EchantillonnageSavedData) => {
    const syncedAt = Date.now();
    const updateMsg = (m: StoredMessage): StoredMessage => (m.id === messageId ? { ...m, metadata: { ...m.metadata, samplingData, _samplingDomSyncedAt: syncedAt } } : m);
    messagesRef.current = messagesRef.current.map(updateMsg);
    setMessages((prev) => prev.map(updateMsg));
  }, []);

  const patchMessageMetadata = useCallback((messageId: string, metadataPatch: Record<string, unknown>) => {
    const applyPatch = (m: StoredMessage): StoredMessage => {
      if (m.id !== messageId) return m;
      const nextMeta: Record<string, unknown> = { ...(m.metadata || {}), ...metadataPatch };
      delete nextMeta._leadDomSyncedAt;
      delete nextMeta._samplingDomSyncedAt;
      return {
        ...m,
        metadata: nextMeta as StoredMessage['metadata'],
      };
    };
    messagesRef.current = messagesRef.current.map(applyPatch);
    setMessages((prev) => prev.map(applyPatch));
  }, []);

  const saveLeadBalanceData = useCallback(
    (messageId: string, leadBalanceData: LeadBalanceSavedData, options?: { syncOnly?: boolean }) => {
      if (options?.syncOnly) {
        applyLocalSyncedLeadBalanceData(messageId, leadBalanceData);
      } else {
        patchMessageMetadata(messageId, { leadBalanceData });
      }
      const convId = activeConvIdRef.current;
      if (!convId) return;
      void chatApi
        .patchMessage(convId, messageId, {
          metadataPatch: { leadBalanceData },
        })
        .catch((err) => console.warn('[LeadBalancePersistence] Save error:', err));
    },
    [applyLocalSyncedLeadBalanceData, patchMessageMetadata]
  );

  const saveSamplingData = useCallback(
    (messageId: string, samplingData: EchantillonnageSavedData, options?: { syncOnly?: boolean }) => {
      if (options?.syncOnly) {
        applyLocalSyncedSamplingData(messageId, samplingData);
      } else {
        patchMessageMetadata(messageId, { samplingData });
      }
      const convId = activeConvIdRef.current;
      if (!convId) return;
      void chatApi
        .patchMessage(convId, messageId, {
          metadataPatch: { samplingData },
        })
        .catch((err) => console.warn('[SamplingPersistence] Save error:', err));
    },
    [applyLocalSyncedSamplingData, patchMessageMetadata]
  );

  const replaceTemplateMessageContent = useCallback((messageId: string, newContent: string, metadataPatch?: Record<string, unknown>) => {
    const applyPatch = (m: StoredMessage): StoredMessage => {
      if (m.id !== messageId) return m;
      const nextMeta: Record<string, unknown> = { ...(m.metadata || {}), ...(metadataPatch || {}) };
      delete nextMeta._domSyncedAt;
      return {
        ...m,
        content: newContent,
        metadata: nextMeta as StoredMessage['metadata'],
      };
    };
    messagesRef.current = messagesRef.current.map(applyPatch);
    setMessages((prev) => prev.map(applyPatch));
  }, []);

  const appendTemplateMessage = useCallback((message: StoredMessage) => {
    if (activeConvIdRef.current && message.conversationId !== activeConvIdRef.current) return;
    if (messagesRef.current.some((m) => m.id === message.id)) return;
    const nextList = [...messagesRef.current, message];
    messagesRef.current = nextList;
    setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
  }, []);

  const removeTemplateMessage = useCallback((messageId: string) => {
    const nextList = messagesRef.current.filter((m) => m.id !== messageId);
    messagesRef.current = nextList;
    setMessages((prev) => prev.filter((m) => m.id !== messageId));
  }, []);

  const handleUpdateMessageContent = useCallback((messageId: string, nextContent: string) => {
    messagesRef.current = messagesRef.current.map((m) => (m.id === messageId ? { ...m, content: nextContent } : m));
    setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, content: nextContent } : m)));
    const convId = activeConvIdRef.current;
    if (!convId) return;
    void chatApi.patchMessage(convId, messageId, { content: nextContent }).catch((err) => {
      console.warn('[DocTemplatePersistence] Save error:', err);
    });
  }, []);

  const handleSendStepContentToChat = useCallback((content: string) => {
    setInputValue(content);
    void navigator.clipboard?.writeText(content).catch(() => undefined);
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 50);
  }, []);

  const persistTargetElement = useCallback(
    (targetEl: Element, keepalive = false) => {
      void persistMessageTablesToServer(targetEl, {
        conversationId: activeConvIdRef.current,
        messages: messagesRef.current,
        onLocalUpdated: applyLocalSyncedMessageContent,
        onLeadBalanceUpdated: applyLocalSyncedLeadBalanceData,
        onSamplingUpdated: applyLocalSyncedSamplingData,
        keepalive,
      })
        .then((saved) => {
          if (saved) {
            document.dispatchEvent(new CustomEvent('claraverse:save:complete', { detail: { timestamp: Date.now() } }));
          }
        })
        .catch((err) => console.warn('[TablePersistence] Save error:', err));
    },
    [applyLocalSyncedLeadBalanceData, applyLocalSyncedMessageContent, applyLocalSyncedSamplingData]
  );

  const markLeadBalanceTableEdited = (targetEl: Element) => {
    const tbl = targetEl instanceof HTMLTableElement ? targetEl : targetEl.closest?.('table');
    if (tbl && tbl.closest('[data-lead-section-id]')) {
      tbl.setAttribute('data-lead-table-edited', 'true');
    }
  };

  const markEchantillonnageTableEdited = (targetEl: Element) => {
    const tbl = targetEl instanceof HTMLTableElement ? targetEl : targetEl.closest?.('table');
    if (tbl && tbl.closest('[data-echantillonnage-section-id]')) {
      tbl.setAttribute('data-echantillonnage-table-edited', 'true');
    }
  };

  const scheduleTargetPersist = useCallback(
    (targetEl: Element) => {
      markLeadBalanceTableEdited(targetEl);
      markEchantillonnageTableEdited(targetEl);
      const container = findMessageContainer(targetEl);
      const messageId = getMessageIdFromContainer(container);
      if (!container || !messageId) return;

      pendingSaveTargetsRef.current.set(messageId, container);
      const existingTimer = pendingSaveTimersRef.current.get(messageId);
      if (existingTimer) {
        window.clearTimeout(existingTimer);
      }
      const timer = window.setTimeout(() => {
        pendingSaveTimersRef.current.delete(messageId);
        pendingSaveTargetsRef.current.delete(messageId);
        persistTargetElement(container, false);
      }, 120);
      pendingSaveTimersRef.current.set(messageId, timer);
    },
    [persistTargetElement]
  );

  const handleSaveTableChangesByMessageId = useCallback(
    (messageId: string) => {
      const container = document.querySelector(`[data-eaudit-message-id="${messageId}"], [data-message-id="${messageId}"]`);
      if (container) {
        scheduleTargetPersist(container);
      }
    },
    [scheduleTargetPersist]
  );

  // Expose XLSX globally & flush pending table saves on page unload
  useEffect(() => {
    window.XLSX = XLSX;
    const timers = pendingSaveTimersRef.current;
    const targets = pendingSaveTargetsRef.current;

    const flushPendingSaves = () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
      targets.forEach((el) => {
        persistTargetElement(el, true);
      });
      targets.clear();
    };

    window.addEventListener('beforeunload', flushPendingSaves);
    return () => {
      window.removeEventListener('beforeunload', flushPendingSaves);
      flushPendingSaves();
    };
  }, [persistTargetElement]);

  // Bridge for /public/scripts/menu.js and /public/scripts/conso.js
  useEffect(() => {
    const resolveMessageAndTableId = (table: HTMLTableElement): { messageId: string; tableKey: string } | null => {
      const msgEl = findMessageContainer(table);
      const messageId = getMessageIdFromContainer(msgEl);
      if (!messageId) return null;
      const tableKey = table.dataset.sourceTableId || table.dataset.tableId || table.dataset.forTable || 'default_table';
      return { messageId, tableKey };
    };

    window.claraverseSyncAPI = {
      getCurrentSessionId: () => activeConvIdRef.current || 'default_session',
      getSavedConsolidation: (table: HTMLTableElement) => {
        const info = resolveMessageAndTableId(table);
        if (!info) return null;
        const msg = messagesRef.current.find((m) => m.id === info.messageId);
        const consoMap = msg?.metadata?.consoData;
        if (!consoMap) return null;
        return consoMap[info.tableKey] || Object.values(consoMap)[0] || null;
      },
      saveConsolidation: (table: HTMLTableElement, payload: { fullContent?: string; simpleContent?: string }) => {
        const convId = activeConvIdRef.current;
        if (!convId) return;
        const info = resolveMessageAndTableId(table);
        if (!info) return;
        void chatApi
          .patchMessage(convId, info.messageId, {
            metadataPatch: {
              consoData: {
                [info.tableKey]: {
                  fullContent: payload.fullContent,
                  simpleContent: payload.simpleContent,
                  updatedAt: Date.now(),
                },
              },
            },
          })
          .catch((err) => console.warn('[claraverseSyncAPI] saveConsolidation error:', err));
      },
      forceSaveTable: (target: Element) => {
        if (!target) return;
        scheduleTargetPersist(target);
      },
      notifyTableUpdate: (_tableId: string, table: Element) => {
        if (!table) return;
        scheduleTargetPersist(table);
      },
      saveAllTables: () => {
        document.querySelectorAll('[data-eaudit-message-id], [data-message-id]').forEach((container) => {
          persistTargetElement(container, false);
        });
      },
    };

    const unregisterTemplatesBridge = registerMissionTemplatesBridge({
      getUser: () => userRef.current,
      getActiveConvId: () => activeConvIdRef.current,
      getConversations: () => conversationsRef.current,
      getMessages: () => messagesRef.current,
      replaceMessageContent: replaceTemplateMessageContent,
      appendMessage: appendTemplateMessage,
      removeMessage: removeTemplateMessage,
      patchMessageMetadata,
    });

    return () => {
      unregisterTemplatesBridge();
    };
  }, [appendTemplateMessage, patchMessageMetadata, persistTargetElement, removeTemplateMessage, replaceTemplateMessageContent, scheduleTargetPersist]);

  const handleNewMission = async () => {
    if (!user) return;
    setActiveNavItem('new');
    try {
      const res = await chatApi.createConversation({
        name: 'Nouvelle mission E-audit',
        type: 'n8n',
      });
      setConversations((prev) => deduplicateById([res.conversation, ...prev]));
      setActiveConvId(res.conversation.id);
      setMessages([]);
      setView('chat');
    } catch (err) {
      console.error('[E-audit] Create conversation failed:', err);
    }
  };

  const handleDeleteConversation = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await chatApi.deleteConversation(id);
      setConversations((prev) => {
        const next = prev.filter((c) => c.id !== id);
        if (activeConvId === id) {
          setActiveConvId(next[0]?.id || null);
        }
        return next;
      });
    } catch (err) {
      console.error('[E-audit] Delete conversation failed:', err);
    }
  };

  const handleInsertCommand = (command: string, attachedDocuments?: ClaraAttachmentPayload[]) => {
    setInputValue(command);
    if (attachedDocuments && attachedDocuments.length > 0) {
      setAttachments((prev) => {
        const next = [...prev];
        for (const doc of attachedDocuments) {
          const exists = next.some((item) => (item.id && doc.id ? item.id === doc.id : item.name === doc.name && item.size === doc.size));
          if (!exists) next.push(doc);
        }
        return next;
      });
    }
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 50);
  };

  const handleOpenDocumentInSlideMenu = (doc: ClaraAttachmentPayload, messageDocs?: ClaraAttachmentPayload[]) => {
    setSelectedSlideDocument(doc);
    setSlideMessageDocuments(messageDocs || null);
    setSlidePanelMode('document');
    setRightSlideOpen(true);
  };

  const handleAddDocumentToComposerContext = (doc: ClaraAttachmentPayload) => {
    setAttachmentError(null);
    setAttachments((prev) => {
      const exists = prev.some((item) => (item.id && doc.id ? item.id === doc.id : item.name === doc.name));
      if (exists) return prev;
      return [...prev, doc];
    });
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 50);
  };

  const handleOpenDocumentPicker = useCallback(() => {
    setPlusMenuOpen(false);
    setPedagogicalOpen(false);
    setDocumentPickerOpen(true);
  }, []);

  const handleOpenFilePicker = useCallback((category: DocumentSourceCategory = 'computer') => {
    setPlusMenuOpen(false);
    setPedagogicalOpen(false);
    pendingUploadCategoryRef.current = category;
    fileInputRef.current?.click();
  }, []);

  const handleAttachFromHistory = useCallback(
    (docs: ClaraAttachmentPayload[]) => {
      if (!docs || docs.length === 0) return;
      setAttachments((prev) => {
        const next = [...prev];
        for (const doc of docs) {
          const exists = next.some((item) => (item.id && doc.id ? item.id === doc.id : item.name === doc.name && item.size === doc.size));
          if (!exists) next.push(doc);
        }
        return next;
      });
      if (user) {
        setDocumentHistory((prev) => {
          const next = upsertDocumentsIntoHistory(prev, docs, Date.now());
          saveDocumentHistory(user.id, next);
          return next;
        });
      }
      window.setTimeout(() => {
        textareaRef.current?.focus();
      }, 50);
    },
    [user]
  );

  const handleRemoveFromDocumentHistory = useCallback(
    (key: string) => {
      if (!user) return;
      setDocumentHistory((prev) => {
        const next = prev.filter((item) => item.key !== key);
        saveDocumentHistory(user.id, next);
        return next;
      });
    },
    [user]
  );

  const processPickedFiles = async (files: File[], categoryOverride?: DocumentSourceCategory) => {
    if (files.length === 0) return;
    const category = categoryOverride || pendingUploadCategoryRef.current || 'computer';
    pendingUploadCategoryRef.current = 'computer';
    setAttachmentError(null);
    setExtractingAttachments(true);
    try {
      const { attachments: extracted, errors } = await claraAttachmentService.processFileAttachments(files);
      if (extracted.length > 0) {
        setAttachments((prev) => [...prev, ...extracted]);
        if (user) {
          setDocumentHistory((prev) => {
            const next = upsertDocumentsIntoHistory(prev, extracted, Date.now(), category);
            saveDocumentHistory(user.id, next);
            return next;
          });
        }
      }
      if (category === 'workflow_service' && user) {
        for (const file of files) {
          if (!file.name.toLowerCase().endsWith('.json')) continue;
          try {
            const rawText = await file.text();
            const existing = loadClientWorkflowsLocal(user.id);
            const { commands: imported } = parseCollaborativeImportPayload(rawText, existing.length);
            if (imported.length > 0) {
              const merged = [...existing];
              for (const imp of imported) {
                const idx = merged.findIndex((c) => c.id === imp.id || (imp.referenceCode && c.referenceCode === imp.referenceCode));
                if (idx >= 0) merged[idx] = { ...imp, id: merged[idx].id };
                else merged.push(imp);
              }
              saveClientWorkflowsLocal(user.id, merged);
            }
          } catch {
            // Non-workflow JSON file; already attached cleanly as a document
          }
        }
      }
      if (errors.length > 0) {
        setAttachmentError(errors.join(' | '));
      }
    } catch (err) {
      setAttachmentError(err instanceof Error ? err.message : 'Erreur lors du traitement des pièces jointes.');
    } finally {
      setExtractingAttachments(false);
    }
  };

  const handleAttachmentPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const category = pendingUploadCategoryRef.current;
    e.target.value = '';
    await processPickedFiles(files, category);
  };

  const pollJobUntilDone = (convId: string, jobId: string) => {
    if (pollTimerRef.current) {
      window.clearInterval(pollTimerRef.current);
    }
    let consecutiveErrors = 0;
    pollTimerRef.current = window.setInterval(async () => {
      try {
        const statusRes = await chatApi.getJobStatus(convId, jobId);
        consecutiveErrors = 0;
        if (statusRes.status === 'completed' && statusRes.assistantMessage) {
          if (pollTimerRef.current) {
            window.clearInterval(pollTimerRef.current);
            pollTimerRef.current = null;
          }
          if (activeConvIdRef.current === convId) {
            setMessages((prev) => mergeUniqueMessages(prev, [statusRes.assistantMessage!]));
          }
          setConversations((prev) => prev.map((c) => (c.id === statusRes.conversation.id ? statusRes.conversation : c)));
          setSending(false);
        }
      } catch (err) {
        consecutiveErrors += 1;
        console.warn(`[E-audit] Poll retry (${consecutiveErrors}/5):`, err);
        if (consecutiveErrors >= 5) {
          if (pollTimerRef.current) {
            window.clearInterval(pollTimerRef.current);
            pollTimerRef.current = null;
          }
          setSending(false);
        }
      }
    }, 2000);
  };

  const handleSendMessage = async () => {
    const trimmed = inputValue.trim();
    if ((!trimmed && attachments.length === 0) || sending || !user) return;

    setSending(true);
    try {
      let convId: string;
      if (activeConvId) {
        convId = activeConvId;
      } else {
        const created = await chatApi.createConversation({
          name: 'Nouvelle mission E-audit',
          type: 'n8n',
        });
        convId = created.conversation.id;
        skipNextConvLoadRef.current = convId;
        setConversations((prev) => deduplicateById([created.conversation, ...prev]));
        setMessages([]);
        setActiveConvId(convId);
      }

      const outgoingAttachments = attachments.length > 0 ? attachments : undefined;
      setInputValue('');
      setAttachments([]);

      const res = await chatApi.sendMessage(convId, {
        content: trimmed || `Analyse des documents joints (${outgoingAttachments?.map((a) => a.name).join(', ') || ''})`,
        attachments: outgoingAttachments,
      });

      const incoming: StoredMessage[] = [res.userMessage];
      if (res.assistantMessage) incoming.push(res.assistantMessage);

      if (activeConvIdRef.current === convId || !activeConvIdRef.current) {
        setMessages((prev) => mergeUniqueMessages(prev, incoming));
      }
      setConversations((prev) => prev.map((c) => (c.id === res.conversation.id ? res.conversation : c)));

      if (res.pending && res.jobId) {
        pollJobUntilDone(convId, res.jobId);
      } else {
        setSending(false);
      }
    } catch (err) {
      console.error('[E-audit] Send error:', err);
      setSending(false);
    }
  };

  const handleCopyMessage = async (msg: StoredMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedMsgId(msg.id);
      setTimeout(() => setCopiedMsgId(null), 1600);
    } catch {
      // ignore
    }
  };

  const handleLogout = async () => {
    setAccountMenuOpen(false);
    setSettingsMenuOpen(false);
    await authApi.logout();
    setUser(null);
    setView('chat');
  };

  const uniqueMessages = useMemo(() => deduplicateById(messages), [messages]);

  const filteredConversations = useMemo(() => deduplicateById(conversations), [conversations]);

  const activeConversation = useMemo(() => conversations.find((c) => c.id === activeConvId) || null, [conversations, activeConvId]);

  const activeSoftwareCount = useMemo(() => {
    if (!user) return 0;
    return Object.values(user.softwareAccess || {}).filter((s) => s.isActive).length;
  }, [user]);

  const totalSoftwares = useMemo(() => {
    if (!user) return 11;
    return Object.keys(user.softwareAccess || {}).length || 11;
  }, [user]);

  const userSession = useMemo<ClientSessionConfig | undefined>(() => {
    if (!user) return undefined;
    const fullName = `${user.prenom || ''} ${user.nom || ''}`.trim() || user.username;
    return {
      client: fullName,
      email: user.email || undefined,
      userSignature: user.username,
    };
  }, [user]);

  const userInitials = useMemo(() => (user ? computeUserInitials(user) : 'EA'), [user]);
  const userFullName = useMemo(() => (user ? `${user.prenom || ''} ${user.nom || ''}`.trim() || user.username : ''), [user]);

  useEffect(() => {
    if (user && user.role !== 'admin' && view === 'admin') {
      setView('chat');
    }
  }, [user, view]);

  const handleShareStatusChange = useCallback((convId: string, isActive: boolean) => {
    setSharedConversationIds((prev) => (Boolean(prev[convId]) === isActive ? prev : { ...prev, [convId]: isActive }));
  }, []);

  const handlePreviewSharedMission = useCallback((token: string) => {
    const clean = token.trim();
    if (!clean) return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('share', clean);
      window.history.pushState({}, '', url.pathname + url.search + url.hash);
    } catch {
      // ignore URL update error
    }
    setSharedViewerToken(clean);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      try {
        const params = new URLSearchParams(window.location.search);
        setSharedViewerToken(params.get('share')?.trim() || null);
        setSharedFolderToken(params.get('sharedFolder')?.trim() || null);
      } catch {
        // ignore URL parse error
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleExitSharedViewer = useCallback(() => {
    setSharedViewerToken(null);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('share');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    } catch {
      // ignore URL cleanup error
    }
  }, []);

  const handleExitSharedFolderViewer = useCallback(() => {
    setSharedFolderToken(null);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('sharedFolder');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    } catch {
      // ignore URL cleanup error
    }
  }, []);

  if (sharedViewerToken) {
    return <SharedMissionViewer shareToken={sharedViewerToken} isDark={Boolean(currentTheme.isDark)} onExitShare={handleExitSharedViewer} />;
  }

  if (sharedFolderToken) {
    return <SharedFolderViewer folderToken={sharedFolderToken} onExit={handleExitSharedFolderViewer} />;
  }

  if (!authChecked) {
    return <div className='h-screen flex items-center justify-center cp-canvas text-sm text-[var(--cp-text-secondary)]'>Chargement d&apos;E-audit...</div>;
  }

  if (!user) {
    return (
      <LoginView
        onAuthenticated={(loggedUser, goToAdmin) => {
          setUser(loggedUser);
          if (goToAdmin && loggedUser.role === 'admin') setView('admin');
          else setView('chat');
        }}
      />
    );
  }

  return (
    <div className={`${fallbackFullscreen ? 'fixed inset-0 z-40' : 'h-screen'} flex cp-canvas overflow-hidden`}>
      {/* Hidden shared attachment input */}
      <input ref={fileInputRef} type='file' accept='.xlsx,.xls,.xlsm,.xlsb,.ods,.csv,.doc,.docx,.rtf,.pdf,.txt,.md,.json' multiple className='hidden' onChange={(e) => void handleAttachmentPick(e)} />

      {/* Left Sidebar (Copilot Desktop: Expanded 256px / Collapsed 56px Rail) */}
      {!fallbackFullscreen && (
        <aside data-demo-id='comp-sidebar' className={`${sidebarOpen ? 'w-64' : 'w-14'} shrink-0 cp-sidebar border-r flex flex-col h-full transition-[width] duration-200 relative z-20`}>
        {sidebarOpen ? (
          <>
            {/* Sidebar Header: Logo (Place 1 of 3) + App Grid + Collapse */}
            <div className='h-14 px-3.5 flex items-center justify-between shrink-0'>
              <div className='flex items-center gap-2.5 min-w-0'>
                <img src='/logo.png' alt='E-audit' className='w-8 h-8 rounded-lg object-contain shrink-0' />
                <span className='font-semibold text-[15px] tracking-tight text-[var(--cp-text-primary)] truncate'>E-audit</span>
              </div>
              <div className='flex items-center gap-0.5 shrink-0'>
                <button type='button' onClick={() => setRightSlideOpen((v) => !v)} className='p-1.5 rounded-lg text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] transition-colors cursor-pointer' title='Applications et compte E-audit' aria-label='Applications et compte'>
                  <LayoutGrid className='w-4 h-4' />
                </button>
                <button type='button' onClick={() => setSidebarOpen(false)} className='p-1.5 rounded-lg text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] transition-colors cursor-pointer' title='Réduire la barre latérale' aria-label='Réduire la barre latérale'>
                  <PanelLeft className='w-4 h-4' />
                </button>
              </div>
            </div>

            {/* Copilot Desktop Navigation Items: Nouvelle mission (darker), non-arrow items first, arrow-menu items after */}
            <nav className='px-2 pt-1 pb-2.5 space-y-0.5 shrink-0' aria-label='Navigation principale'>
              <button
                type='button'
                data-demo-id='btn-nouvelle-mission'
                onClick={() => {
                  setWorkflowMenuOpen(false);
                  setDemoMenuOpen(false);
                  setThemeMenuOpen(false);
                  void handleNewMission();
                }}
                className='w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-[13.5px] font-semibold bg-[var(--cp-sidebar-active)] hover:bg-[var(--cp-border-subtle)] text-[var(--cp-text-primary)] transition-colors cursor-pointer whitespace-nowrap'
              >
                <span className='w-5 h-5 rounded-full cp-accent-btn flex items-center justify-center shrink-0'>
                  <Plus className='w-3.5 h-3.5' strokeWidth={2.5} />
                </span>
                <span className='truncate'>Nouvelle mission</span>
              </button>

              {/* Non-arrow buttons */}
              <button
                type='button'
                onClick={() => {
                  setActiveNavItem('profil');
                  setView('profile');
                  setWorkflowMenuOpen(false);
                  setDemoMenuOpen(false);
                  setThemeMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-[13.5px] cp-nav-item cursor-pointer whitespace-nowrap ${view === 'profile' ? 'font-semibold' : ''}`}
                title='Afficher mon profil client'
              >
                <UserIcon className='w-4 h-4 shrink-0 text-[var(--cp-text-secondary)]' strokeWidth={1.75} />
                <span className='truncate'>Profil</span>
              </button>

              <button
                type='button'
                onClick={() => {
                  setActiveNavItem('accueil');
                  setView('chat');
                  setWorkflowMenuOpen(false);
                  setDemoMenuOpen(false);
                  setThemeMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-[13.5px] cp-nav-item cursor-pointer whitespace-nowrap ${activeNavItem === 'accueil' && view === 'chat' ? 'font-semibold' : ''}`}
              >
                <UserCheck className='w-4 h-4 shrink-0 text-[var(--cp-text-secondary)]' strokeWidth={1.75} />
                <span className='truncate'>Accueil client</span>
              </button>

              <button
                type='button'
                onClick={() => {
                  setActiveNavItem('abonnement');
                  setWorkflowMenuOpen(false);
                  setDemoMenuOpen(false);
                  setThemeMenuOpen(false);
                  setApiKeysOpen(true);
                }}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-[13.5px] cp-nav-item cursor-pointer whitespace-nowrap ${activeNavItem === 'abonnement' ? 'font-semibold' : ''}`}
                title='Gérer mon abonnement et mes clés API'
              >
                <CreditCard className='w-4 h-4 shrink-0 text-[var(--cp-text-secondary)]' strokeWidth={1.75} />
                <span className='truncate'>Abonnement</span>
              </button>

              <button
                type='button'
                onClick={() => {
                  setActiveNavItem('elearning');
                  setView('chat');
                  setWorkflowMenuOpen(false);
                  setDemoMenuOpen(false);
                  setThemeMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-[13.5px] cp-nav-item cursor-pointer whitespace-nowrap ${activeNavItem === 'elearning' && view === 'chat' ? 'font-semibold' : ''}`}
              >
                <BookOpen className='w-4 h-4 shrink-0 text-[var(--cp-text-secondary)]' strokeWidth={1.75} />
                <span className='truncate'>E-learning</span>
              </button>

              <div ref={workflowBuilderMenuRef} className='relative'>
                <button
                  type='button'
                  data-demo-id='btn-workflow-command-builder'
                  onClick={() => {
                    setWorkflowBuilderMenuOpen((v) => !v);
                    setReportBuilderMenuOpen(false);
                    setWorkflowMenuOpen(false);
                    setDemoMenuOpen(false);
                    setThemeMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[13.5px] cp-nav-item cursor-pointer whitespace-nowrap ${view === 'command-builder' || view === 'command-update' || workflowBuilderMenuOpen ? 'cp-nav-item-active font-semibold' : ''}`}
                  title='Modélisation et mise à jour des commandes client'
                >
                  <span className='flex items-center gap-2.5 min-w-0'>
                    <Terminal className='w-4 h-4 shrink-0 text-[var(--cp-text-secondary)]' strokeWidth={1.75} />
                    <span className='truncate'>Workflow command builder</span>
                  </span>
                  <ChevronRight className='w-3.5 h-3.5 shrink-0 text-[var(--cp-text-muted)]' />
                </button>

                {workflowBuilderMenuOpen && (
                  <div className='absolute left-full top-0 ml-2 w-80 max-w-[calc(100vw-4rem)] max-h-[75vh] overflow-y-auto rounded-2xl cp-popover py-1.5 z-50'>
                    <div className='px-3.5 py-1.5 text-[11px] font-semibold text-[var(--cp-text-muted)] border-b border-[var(--cp-border-subtle)]'>Workflow command builder</div>
                    {WORKFLOW_BUILDER_MENU_ITEMS.map((item) => {
                      const isSelected = currentWorkflowBuilderPopoverId === item.id;
                      return (
                        <button key={item.id} type='button' onClick={() => handleSelectWorkflowBuilderItem(item.id)} className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-[var(--cp-sidebar-hover)] cursor-pointer ${isSelected ? 'font-semibold text-[var(--cp-text-primary)] bg-[var(--cp-sidebar-active)]/60' : 'text-[var(--cp-text-secondary)]'}`}>
                          <span className='truncate'>{item.label}</span>
                          {isSelected && <Check className='w-3.5 h-3.5 shrink-0 text-[var(--cp-accent-bg)]' />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div ref={reportBuilderMenuRef} className='relative'>
                <button
                  type='button'
                  data-demo-id='btn-composant-rapport'
                  onClick={() => {
                    setReportBuilderMenuOpen((v) => !v);
                    setWorkflowBuilderMenuOpen(false);
                    setWorkflowMenuOpen(false);
                    setDemoMenuOpen(false);
                    setThemeMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[13.5px] cp-nav-item cursor-pointer whitespace-nowrap ${view === 'report-builder' || reportBuilderMenuOpen ? 'cp-nav-item-active font-semibold' : ''}`}
                  title='Composant rapport (Rapport Dashboard & Rapport Audit FRAP)'
                >
                  <span className='flex items-center gap-2.5 min-w-0'>
                    <BarChart3 className='w-4 h-4 shrink-0 text-[var(--cp-text-secondary)]' strokeWidth={1.75} />
                    <span className='truncate'>Rapports</span>
                  </span>
                  <ChevronRight className='w-3.5 h-3.5 shrink-0 text-[var(--cp-text-muted)]' />
                </button>

                {reportBuilderMenuOpen && (
                  <div className='absolute left-full top-0 ml-2 w-72 max-w-[calc(100vw-4rem)] rounded-2xl cp-popover py-1.5 z-50'>
                    <div className='px-3.5 py-1.5 text-[11px] font-semibold text-[var(--cp-text-muted)] border-b border-[var(--cp-border-subtle)]'>Composant rapport</div>
                    <button
                      type='button'
                      onClick={() => handleSelectReportMode('dashboard')}
                      className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-[var(--cp-sidebar-hover)] cursor-pointer ${view === 'report-builder' && reportWorkspaceMode === 'dashboard' ? 'font-semibold text-[var(--cp-text-primary)] bg-[var(--cp-sidebar-active)]/60' : 'text-[var(--cp-text-secondary)]'}`}
                    >
                      <span className='truncate'>Rapport Dashboard</span>
                      {view === 'report-builder' && reportWorkspaceMode === 'dashboard' && <Check className='w-3.5 h-3.5 shrink-0 text-[var(--cp-accent-bg)]' />}
                    </button>
                    <button
                      type='button'
                      onClick={() => handleSelectReportMode('audit', 'doc')}
                      className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-[var(--cp-sidebar-hover)] cursor-pointer ${view === 'report-builder' && reportWorkspaceMode === 'audit' && reportAuditSubMode === 'doc' ? 'font-semibold text-[var(--cp-text-primary)] bg-[var(--cp-sidebar-active)]/60' : 'text-[var(--cp-text-secondary)]'}`}
                    >
                      <span className='truncate'>Rapport Audit · Version Doc FRAP</span>
                      {view === 'report-builder' && reportWorkspaceMode === 'audit' && reportAuditSubMode === 'doc' && <Check className='w-3.5 h-3.5 shrink-0 text-[var(--cp-accent-bg)]' />}
                    </button>
                    <button
                      type='button'
                      onClick={() => handleSelectReportMode('audit', 'slides')}
                      className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-[var(--cp-sidebar-hover)] cursor-pointer ${view === 'report-builder' && reportWorkspaceMode === 'audit' && reportAuditSubMode === 'slides' ? 'font-semibold text-[var(--cp-text-primary)] bg-[var(--cp-sidebar-active)]/60' : 'text-[var(--cp-text-secondary)]'}`}
                    >
                      <span className='truncate'>Rapport Audit · Nodes FRAP &amp; Slides</span>
                      {view === 'report-builder' && reportWorkspaceMode === 'audit' && reportAuditSubMode === 'slides' && <Check className='w-3.5 h-3.5 shrink-0 text-[var(--cp-accent-bg)]' />}
                    </button>
                  </div>
                )}
              </div>

              {/* Arrow-menu buttons */}
              <div ref={workflowMenuRef} className='relative'>
                <button
                  type='button'
                  data-demo-id='comp-workflow-menu'
                  onClick={() => {
                    setActiveNavItem('workflow');
                    setWorkflowMenuOpen((v) => !v);
                    setWorkflowBuilderMenuOpen(false);
                    setDemoMenuOpen(false);
                    setThemeMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[13.5px] cp-nav-item cursor-pointer whitespace-nowrap ${activeNavItem === 'workflow' || workflowMenuOpen ? 'font-semibold' : ''}`}
                >
                  <span className='flex items-center gap-2.5 min-w-0'>
                    <Workflow className='w-4 h-4 shrink-0 text-[var(--cp-text-secondary)]' strokeWidth={1.75} />
                    <span className='truncate'>Workflow E-audit</span>
                  </span>
                  <ChevronRight className='w-3.5 h-3.5 shrink-0 text-[var(--cp-text-muted)]' />
                </button>

                {workflowMenuOpen && (
                  <div className='absolute left-full top-0 ml-2 w-56 rounded-2xl cp-popover py-1.5 z-50'>
                    <div className='px-3.5 py-1.5 text-[11px] font-semibold text-[var(--cp-text-muted)] border-b border-[var(--cp-border-subtle)]'>Workflow E-audit</div>
                    {(['Workflow', 'Workflow team', 'Workflow database'] as const).map((option) => {
                      const isSelected = selectedWorkflowOption === option;
                      return (
                        <button
                          key={option}
                          type='button'
                          onClick={() => {
                            setSelectedWorkflowOption(option);
                            setWorkflowMenuOpen(false);
                          }}
                          className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between hover:bg-[var(--cp-sidebar-hover)] cursor-pointer ${isSelected ? 'font-semibold text-[var(--cp-text-primary)] bg-[var(--cp-sidebar-active)]/60' : 'text-[var(--cp-text-secondary)]'}`}
                        >
                          <span className='truncate'>{option}</span>
                          {isSelected && <Check className='w-3.5 h-3.5 shrink-0 text-[var(--cp-accent-bg)]' />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div ref={demoMenuRef} className='relative'>
                <button
                  type='button'
                  data-demo-id='comp-demo-menu'
                  onClick={() => {
                    setActiveNavItem('demo');
                    setDemoMenuOpen((v) => !v);
                    setWorkflowMenuOpen(false);
                    setThemeMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[13.5px] cp-nav-item cursor-pointer whitespace-nowrap ${activeNavItem === 'demo' || demoMenuOpen ? 'font-semibold' : ''}`}
                >
                  <span className='flex items-center gap-2.5 min-w-0'>
                    <PlayCircle className='w-4 h-4 shrink-0 text-[var(--cp-text-secondary)]' strokeWidth={1.75} />
                    <span className='truncate'>Demo E-Audit</span>
                  </span>
                  <ChevronRight className='w-3.5 h-3.5 shrink-0 text-[var(--cp-text-muted)]' />
                </button>

                {demoMenuOpen && (
                  <div className='absolute left-full top-0 ml-2 w-60 rounded-2xl cp-popover py-1.5 z-50'>
                    <div className='px-3.5 py-1.5 text-[11px] font-semibold text-[var(--cp-text-muted)] border-b border-[var(--cp-border-subtle)]'>Demo E-Audit</div>
                    <button
                      type='button'
                      onClick={() => {
                        setDemoMenuOpen(false);
                        setProductDemoInitialItemId('page-accueil-chat');
                        setProductDemoOpen(true);
                      }}
                      className='w-full px-3.5 py-2 text-left text-xs font-semibold text-[var(--cp-accent-bg)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer border-b border-[var(--cp-border-subtle)]'
                    >
                      Lancer le Product Demo Tour
                    </button>
                    {(['Page hero', 'Page parcours', 'Atelier pratique'] as const).map((option) => {
                      const isSelected = selectedDemoOption === option;
                      return (
                        <button
                          key={option}
                          type='button'
                          onClick={() => {
                            setSelectedDemoOption(option);
                            setDemoMenuOpen(false);
                            setProductDemoInitialItemId(option === 'Page hero' ? 'page-accueil-chat' : option === 'Page parcours' ? 'comp-sidebar' : 'etape-e-audit-collecte');
                            setProductDemoOpen(true);
                          }}
                          className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between hover:bg-[var(--cp-sidebar-hover)] cursor-pointer ${isSelected ? 'font-semibold text-[var(--cp-text-primary)] bg-[var(--cp-sidebar-active)]/60' : 'text-[var(--cp-text-secondary)]'}`}
                        >
                          <span className='truncate'>{option}</span>
                          {isSelected && <Check className='w-3.5 h-3.5 shrink-0 text-[var(--cp-accent-bg)]' />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div ref={themeMenuRef} className='relative'>
                <button
                  type='button'
                  data-demo-id='btn-themes'
                  onClick={() => {
                    setActiveNavItem('themes');
                    setThemeMenuOpen((v) => !v);
                    setWorkflowMenuOpen(false);
                    setDemoMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[13.5px] cp-nav-item cursor-pointer whitespace-nowrap ${activeNavItem === 'themes' || themeMenuOpen ? 'font-semibold' : ''}`}
                  title='Sélectionner un thème'
                >
                  <span className='flex items-center gap-2.5 min-w-0'>
                    <Palette className='w-4 h-4 shrink-0 text-[var(--cp-text-secondary)]' strokeWidth={1.75} />
                    <span className='truncate'>Thèmes</span>
                  </span>
                  <span className='flex items-center gap-1.5 shrink-0'>
                    <span className='w-2.5 h-2.5 rounded-full border border-black/15 dark:border-white/20 shrink-0' style={{ backgroundColor: currentTheme.swatchColor }} />
                    <ChevronRight className='w-3.5 h-3.5 text-[var(--cp-text-muted)]' />
                  </span>
                </button>

                {themeMenuOpen && (
                  <div className='absolute left-full -top-16 ml-2 w-[336px] max-h-[calc(100vh-24px)] overflow-y-auto rounded-2xl cp-popover p-2 z-50'>
                    <div className='px-2 py-1.5 mb-1.5 text-[11px] font-semibold text-[var(--cp-text-muted)] border-b border-[var(--cp-border-subtle)]'>Thème E-audit</div>
                    <div className='grid grid-cols-2 gap-1'>
                      {COPILOT_THEMES.map((theme) => {
                        const isSelected = theme.id === themeId;
                        return (
                          <button
                            key={theme.id}
                            type='button'
                            onClick={() => {
                              setThemeId(theme.id);
                              setThemeMenuOpen(false);
                            }}
                            className={`w-full px-2.5 py-2 rounded-xl text-left text-xs flex items-center justify-between gap-1.5 hover:bg-[var(--cp-sidebar-hover)] cursor-pointer ${isSelected ? 'font-semibold text-[var(--cp-text-primary)] bg-[var(--cp-sidebar-active)]/70' : 'text-[var(--cp-text-secondary)]'}`}
                          >
                            <div className='flex items-center gap-2 min-w-0'>
                              <span className='w-4 h-4 rounded-full border border-black/20 dark:border-white/25 shrink-0 flex items-center justify-center' style={{ backgroundColor: theme.swatchColor }}>
                                <span className='w-1.5 h-1.5 rounded-full' style={{ backgroundColor: theme.swatchSecondary }} />
                              </span>
                              <span className='truncate'>{theme.shortLabel}</span>
                            </div>
                            {isSelected && <Check className='w-3.5 h-3.5 shrink-0 text-[var(--cp-accent-bg)]' />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </nav>

            {/* Horizontal separator above Conversations */}
            <div className='mx-3 border-t border-[var(--cp-border-subtle)] shrink-0' />

            {/* Conversations History (uniform with interface background) */}
            <div data-demo-id='comp-conversations' className='flex-1 overflow-y-auto px-2 py-2 space-y-0.5'>
              <div className='px-2.5 py-1.5 text-[11px] font-medium text-[var(--cp-text-muted)]'>Conversations</div>
              {filteredConversations.length === 0 ? (
                <div className='px-3 py-5 text-center text-xs text-[var(--cp-text-muted)]'>Aucune conversation enregistrée</div>
              ) : (
                filteredConversations.map((conv) => {
                  const isActive = conv.id === activeConvId && view === 'chat';
                  return (
                    <div
                      key={conv.id}
                      onClick={() => {
                        setActiveConvId(conv.id);
                        setView('chat');
                      }}
                      className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl cp-nav-item cursor-pointer transition-colors ${isActive ? 'font-semibold text-[var(--cp-text-primary)]' : 'text-[var(--cp-text-secondary)]'}`}
                    >
                      <span className='text-[13px] truncate flex-1'>{conv.name}</span>
                      <button type='button' onClick={(e) => handleDeleteConversation(conv.id, e)} className='opacity-0 group-hover:opacity-100 p-1 rounded-md text-[var(--cp-text-muted)] hover:text-red-600 transition-opacity cursor-pointer' title='Supprimer la conversation'>
                        <Trash2 className='w-3.5 h-3.5' />
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {/* Sidebar Bottom Footer ([INTERFACE] A / C / D.png — without "Mettre à niveau") */}
            <div className='p-2.5 border-t border-[var(--cp-border-subtle)] flex items-center justify-between gap-1 shrink-0 relative'>
              {/* Account Pill + Account Popover ([INTERFACE] D.png) */}
              <div ref={accountMenuRef} className='relative flex-1 min-w-0'>
                <button
                  type='button'
                  onClick={() => {
                    setAccountMenuOpen((v) => !v);
                    setSettingsMenuOpen(false);
                    setThemeMenuOpen(false);
                  }}
                  className='w-full flex items-center gap-2 px-1.5 py-1.5 rounded-xl hover:bg-[var(--cp-sidebar-hover)] transition-colors text-left cursor-pointer min-w-0'
                >
                  <div className='w-7 h-7 rounded-full bg-[var(--cp-sidebar-active)] text-[var(--cp-text-primary)] text-[11px] font-bold flex items-center justify-center shrink-0 border border-[var(--cp-border-subtle)]'>{userInitials}</div>
                  <div className='flex items-center gap-1.5 min-w-0 flex-1'>
                    <span className='px-1.5 py-0.5 rounded bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] border border-[var(--cp-border-subtle)] text-[10px] font-semibold leading-none shrink-0'>{user.role === 'admin' ? 'Admin' : 'Personnel'}</span>
                    <span className='text-[12.5px] font-semibold text-[var(--cp-text-primary)] truncate'>{user.username}</span>
                  </div>
                </button>

                {accountMenuOpen && (
                  <div className='absolute bottom-full left-0 mb-2 w-72 rounded-2xl cp-popover overflow-hidden z-50 text-[var(--cp-text-primary)]'>
                    <div className='px-4 pt-3.5 pb-2 flex items-center justify-between'>
                      <div className='flex items-center gap-2'>
                        <img src='/logo.png' alt='E-audit' className='w-4 h-4 rounded-sm object-contain' />
                        <span className='text-xs font-semibold text-[var(--cp-text-secondary)]'>E-audit</span>
                      </div>
                      <button type='button' onClick={handleLogout} className='text-xs font-medium text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] cursor-pointer inline-flex items-center gap-1'>
                        <LogOut className='w-3 h-3' />
                        <span>Se déconnecter</span>
                      </button>
                    </div>

                    <div className='px-4 py-3 flex items-center gap-3.5'>
                      <div className='w-12 h-12 rounded-full bg-[var(--cp-sidebar-bg)] border border-[var(--cp-border-subtle)] flex items-center justify-center shrink-0 text-[var(--cp-text-secondary)]'>
                        <UserIcon className='w-5 h-5' />
                      </div>
                      <div className='min-w-0 flex-1'>
                        <div className='text-[14px] font-bold uppercase tracking-tight truncate'>{userFullName}</div>
                        <div className='text-xs text-[var(--cp-text-muted)] truncate'>{user.email || `${user.username} · ${activeSoftwareCount}/${totalSoftwares} logiciel(s)`}</div>
                        <button
                          type='button'
                          onClick={() => {
                            setAccountMenuOpen(false);
                            setRightSlideOpen(true);
                          }}
                          className='mt-1 text-xs font-medium text-[#0F6CBD] hover:underline cursor-pointer'
                        >
                          Afficher le compte
                        </button>
                      </div>
                    </div>

                    <button
                      type='button'
                      onClick={() => {
                        setAccountMenuOpen(false);
                        setAccountSwitchOpen(true);
                      }}
                      className='w-full px-4 py-3 border-t border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] flex items-center gap-2.5 text-xs font-medium text-[var(--cp-text-primary)] cursor-pointer transition-colors'
                    >
                      <UserPlus className='w-4 h-4 text-[var(--cp-text-secondary)]' />
                      <span>Se connecter avec un autre compte</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Settings Gear Button + Popover ([INTERFACE] C.png) */}
              <div ref={settingsMenuRef} className='relative shrink-0'>
                <button
                  type='button'
                  onClick={() => {
                    setSettingsMenuOpen((v) => !v);
                    setAccountMenuOpen(false);
                  }}
                  className='p-2 rounded-xl text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] transition-colors cursor-pointer'
                  title='Paramètres'
                  aria-label='Paramètres'
                >
                  <Settings className='w-4 h-4' strokeWidth={1.75} />
                </button>

                {settingsMenuOpen && (
                  <div className='absolute bottom-full right-0 mb-2 w-64 max-h-[calc(100vh-80px)] overflow-y-auto rounded-2xl cp-popover py-1.5 z-50 text-[var(--cp-text-primary)]'>
                    <button type='button' onClick={() => setSettingsMenuOpen(false)} className='w-full px-4 py-2 text-left text-[13px] hover:bg-[var(--cp-sidebar-hover)] flex items-center justify-between cursor-pointer'>
                      <span>Paramètres</span>
                      <span className='text-[11px] text-[var(--cp-text-muted)]'>Bientôt</span>
                    </button>

                    <button
                      type='button'
                      onClick={() => {
                        setSettingsMenuOpen(false);
                        setApiKeysOpen(true);
                      }}
                      className='w-full px-4 py-2 text-left text-[13px] hover:bg-[var(--cp-sidebar-hover)] flex items-center gap-2 cursor-pointer'
                    >
                      <KeyRound className='w-3.5 h-3.5 text-[var(--cp-text-secondary)]' />
                      <span>Clés API &amp; Abonnements</span>
                    </button>

                    {user.role === 'admin' && (
                      <button
                        type='button'
                        onClick={() => {
                          setSettingsMenuOpen(false);
                          setView((v) => (v === 'admin' ? 'chat' : 'admin'));
                        }}
                        className='w-full px-4 py-2 text-left text-[13px] hover:bg-[var(--cp-sidebar-hover)] flex items-center gap-2 cursor-pointer'
                      >
                        <Shield className='w-3.5 h-3.5 text-[var(--cp-text-secondary)]' />
                        <span>{view === 'admin' ? 'Retour au Chat' : 'Administration'}</span>
                      </button>
                    )}

                    {/* 4-Theme Selector inside Settings Popover */}
                    <div className='my-1.5 border-t border-[var(--cp-border-subtle)] pt-2 px-4 pb-1.5'>
                      <div className='text-[11px] font-semibold text-[var(--cp-text-muted)] mb-2'>Thème de l&apos;interface</div>
                      <div className='grid grid-cols-2 gap-1.5'>
                        {COPILOT_THEMES.map((theme) => {
                          const isSelected = theme.id === themeId;
                          return (
                            <button key={theme.id} type='button' onClick={() => setThemeId(theme.id)} className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-all ${isSelected ? 'border-[var(--cp-accent-bg)] bg-[var(--cp-accent-soft-bg)] text-[var(--cp-text-primary)] font-semibold' : 'border-[var(--cp-border-subtle)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)]'}`}>
                              <span className='w-3 h-3 rounded-full border border-black/15 shrink-0' style={{ backgroundColor: theme.swatchColor }} />
                              <span className='truncate'>{theme.shortLabel}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className='border-t border-[var(--cp-border-subtle)] mt-1 pt-1'>
                      <button type='button' onClick={handleLogout} className='w-full px-4 py-2 text-left text-[13px] text-red-700 hover:bg-red-50 flex items-center gap-2 cursor-pointer'>
                        <LogOut className='w-3.5 h-3.5' />
                        <span>Se déconnecter</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>
        ) : (
          /* Collapsed Slim Rail ([INTERFACE] B.png) */
          <div className='flex flex-col items-center justify-between h-full py-3'>
            <div className='flex flex-col items-center gap-1.5'>
              <button type='button' onClick={() => setSidebarOpen(true)} className='p-2 rounded-xl text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] transition-colors cursor-pointer mb-1' title='Déployer la barre latérale' aria-label='Déployer la barre latérale'>
                <PanelLeft className='w-4 h-4' />
              </button>

              <button type='button' onClick={() => void handleNewMission()} className='w-8 h-8 rounded-full cp-accent-btn flex items-center justify-center cursor-pointer shadow-xs' title='Nouvelle mission'>
                <Plus className='w-4 h-4' strokeWidth={2.5} />
              </button>

              <button
                type='button'
                onClick={() => {
                  setActiveNavItem('profil');
                  setView('profile');
                }}
                className='p-2 rounded-xl text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'
                title='Profil'
              >
                <UserIcon className='w-4 h-4' strokeWidth={1.75} />
              </button>

              <button
                type='button'
                onClick={() => {
                  setActiveNavItem('accueil');
                  setView('chat');
                }}
                className='p-2 rounded-xl text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'
                title='Accueil client'
              >
                <UserCheck className='w-4 h-4' strokeWidth={1.75} />
              </button>

              <button
                type='button'
                onClick={() => {
                  setActiveNavItem('abonnement');
                  setApiKeysOpen(true);
                }}
                className='p-2 rounded-xl text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'
                title='Abonnement'
              >
                <CreditCard className='w-4 h-4' strokeWidth={1.75} />
              </button>

              <button
                type='button'
                onClick={() => {
                  setActiveNavItem('elearning');
                  setView('chat');
                }}
                className='p-2 rounded-xl text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'
                title='E-learning'
              >
                <BookOpen className='w-4 h-4' strokeWidth={1.75} />
              </button>

              <div ref={workflowBuilderMenuRef} className='relative'>
                <button
                  type='button'
                  onClick={() => {
                    setWorkflowBuilderMenuOpen((v) => !v);
                    setReportBuilderMenuOpen(false);
                    setWorkflowMenuOpen(false);
                    setDemoMenuOpen(false);
                    setThemeMenuOpen(false);
                  }}
                  className={`p-2 rounded-xl transition-colors cursor-pointer ${view === 'command-builder' || view === 'command-update' ? 'bg-[var(--cp-sidebar-active)] text-[var(--cp-text-primary)]' : 'text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)]'}`}
                  title='Workflow command builder'
                >
                  <Terminal className='w-4 h-4' strokeWidth={1.75} />
                </button>
                {workflowBuilderMenuOpen && (
                  <div className='absolute left-full top-0 ml-2 w-80 max-w-[calc(100vw-4rem)] max-h-[75vh] overflow-y-auto rounded-2xl cp-popover py-1.5 z-50'>
                    <div className='px-3.5 py-1.5 text-[11px] font-semibold text-[var(--cp-text-muted)] border-b border-[var(--cp-border-subtle)]'>Workflow command builder</div>
                    {WORKFLOW_BUILDER_MENU_ITEMS.map((item) => {
                      const isSelected = currentWorkflowBuilderPopoverId === item.id;
                      return (
                        <button key={item.id} type='button' onClick={() => handleSelectWorkflowBuilderItem(item.id)} className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-[var(--cp-sidebar-hover)] cursor-pointer ${isSelected ? 'font-semibold text-[var(--cp-text-primary)] bg-[var(--cp-sidebar-active)]/60' : 'text-[var(--cp-text-secondary)]'}`}>
                          <span className='truncate'>{item.label}</span>
                          {isSelected && <Check className='w-3.5 h-3.5 shrink-0 text-[var(--cp-accent-bg)]' />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div ref={reportBuilderMenuRef} className='relative'>
                <button
                  type='button'
                  onClick={() => {
                    setReportBuilderMenuOpen((v) => !v);
                    setWorkflowBuilderMenuOpen(false);
                    setWorkflowMenuOpen(false);
                    setDemoMenuOpen(false);
                    setThemeMenuOpen(false);
                  }}
                  className={`p-2 rounded-xl transition-colors cursor-pointer ${view === 'report-builder' ? 'bg-[var(--cp-sidebar-active)] text-[var(--cp-text-primary)]' : 'text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)]'}`}
                  title='Composant rapport'
                >
                  <BarChart3 className='w-4 h-4' strokeWidth={1.75} />
                </button>
                {reportBuilderMenuOpen && (
                  <div className='absolute left-full top-0 ml-2 w-72 max-w-[calc(100vw-4rem)] rounded-2xl cp-popover py-1.5 z-50'>
                    <div className='px-3.5 py-1.5 text-[11px] font-semibold text-[var(--cp-text-muted)] border-b border-[var(--cp-border-subtle)]'>Composant rapport</div>
                    <button
                      type='button'
                      onClick={() => handleSelectReportMode('dashboard')}
                      className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-[var(--cp-sidebar-hover)] cursor-pointer ${view === 'report-builder' && reportWorkspaceMode === 'dashboard' ? 'font-semibold text-[var(--cp-text-primary)] bg-[var(--cp-sidebar-active)]/60' : 'text-[var(--cp-text-secondary)]'}`}
                    >
                      <span className='truncate'>Rapport Dashboard</span>
                      {view === 'report-builder' && reportWorkspaceMode === 'dashboard' && <Check className='w-3.5 h-3.5 shrink-0 text-[var(--cp-accent-bg)]' />}
                    </button>
                    <button
                      type='button'
                      onClick={() => handleSelectReportMode('audit', 'doc')}
                      className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-[var(--cp-sidebar-hover)] cursor-pointer ${view === 'report-builder' && reportWorkspaceMode === 'audit' && reportAuditSubMode === 'doc' ? 'font-semibold text-[var(--cp-text-primary)] bg-[var(--cp-sidebar-active)]/60' : 'text-[var(--cp-text-secondary)]'}`}
                    >
                      <span className='truncate'>Rapport Audit · Version Doc FRAP</span>
                      {view === 'report-builder' && reportWorkspaceMode === 'audit' && reportAuditSubMode === 'doc' && <Check className='w-3.5 h-3.5 shrink-0 text-[var(--cp-accent-bg)]' />}
                    </button>
                    <button
                      type='button'
                      onClick={() => handleSelectReportMode('audit', 'slides')}
                      className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-[var(--cp-sidebar-hover)] cursor-pointer ${view === 'report-builder' && reportWorkspaceMode === 'audit' && reportAuditSubMode === 'slides' ? 'font-semibold text-[var(--cp-text-primary)] bg-[var(--cp-sidebar-active)]/60' : 'text-[var(--cp-text-secondary)]'}`}
                    >
                      <span className='truncate'>Rapport Audit · Nodes FRAP &amp; Slides</span>
                      {view === 'report-builder' && reportWorkspaceMode === 'audit' && reportAuditSubMode === 'slides' && <Check className='w-3.5 h-3.5 shrink-0 text-[var(--cp-accent-bg)]' />}
                    </button>
                  </div>
                )}
              </div>

              <div ref={workflowMenuRef} className='relative'>
                <button
                  type='button'
                  onClick={() => {
                    setActiveNavItem('workflow');
                    setWorkflowMenuOpen((v) => !v);
                    setWorkflowBuilderMenuOpen(false);
                    setDemoMenuOpen(false);
                    setThemeMenuOpen(false);
                  }}
                  className='p-2 rounded-xl text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'
                  title='Workflow E-audit'
                >
                  <Workflow className='w-4 h-4' strokeWidth={1.75} />
                </button>
                {workflowMenuOpen && (
                  <div className='absolute left-full top-0 ml-2 w-56 rounded-2xl cp-popover py-1.5 z-50'>
                    <div className='px-3.5 py-1.5 text-[11px] font-semibold text-[var(--cp-text-muted)] border-b border-[var(--cp-border-subtle)]'>Workflow E-audit</div>
                    {(['Workflow', 'Workflow team', 'Workflow database'] as const).map((option) => {
                      const isSelected = selectedWorkflowOption === option;
                      return (
                        <button
                          key={option}
                          type='button'
                          onClick={() => {
                            setSelectedWorkflowOption(option);
                            setWorkflowMenuOpen(false);
                          }}
                          className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between hover:bg-[var(--cp-sidebar-hover)] cursor-pointer ${isSelected ? 'font-semibold text-[var(--cp-text-primary)] bg-[var(--cp-sidebar-active)]/60' : 'text-[var(--cp-text-secondary)]'}`}
                        >
                          <span className='truncate'>{option}</span>
                          {isSelected && <Check className='w-3.5 h-3.5 shrink-0 text-[var(--cp-accent-bg)]' />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div ref={demoMenuRef} className='relative'>
                <button
                  type='button'
                  onClick={() => {
                    setActiveNavItem('demo');
                    setDemoMenuOpen((v) => !v);
                    setWorkflowMenuOpen(false);
                    setThemeMenuOpen(false);
                  }}
                  className='p-2 rounded-xl text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'
                  title='Demo E-Audit'
                >
                  <PlayCircle className='w-4 h-4' strokeWidth={1.75} />
                </button>
                {demoMenuOpen && (
                  <div className='absolute left-full top-0 ml-2 w-60 rounded-2xl cp-popover py-1.5 z-50'>
                    <div className='px-3.5 py-1.5 text-[11px] font-semibold text-[var(--cp-text-muted)] border-b border-[var(--cp-border-subtle)]'>Demo E-Audit</div>
                    <button
                      type='button'
                      onClick={() => {
                        setDemoMenuOpen(false);
                        setProductDemoInitialItemId('page-accueil-chat');
                        setProductDemoOpen(true);
                      }}
                      className='w-full px-3.5 py-2 text-left text-xs font-semibold text-[var(--cp-accent-bg)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer border-b border-[var(--cp-border-subtle)]'
                    >
                      Lancer le Product Demo Tour
                    </button>
                    {(['Page hero', 'Page parcours', 'Atelier pratique'] as const).map((option) => {
                      const isSelected = selectedDemoOption === option;
                      return (
                        <button
                          key={option}
                          type='button'
                          onClick={() => {
                            setSelectedDemoOption(option);
                            setDemoMenuOpen(false);
                            setProductDemoInitialItemId(option === 'Page hero' ? 'page-accueil-chat' : option === 'Page parcours' ? 'comp-sidebar' : 'etape-e-audit-collecte');
                            setProductDemoOpen(true);
                          }}
                          className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between hover:bg-[var(--cp-sidebar-hover)] cursor-pointer ${isSelected ? 'font-semibold text-[var(--cp-text-primary)] bg-[var(--cp-sidebar-active)]/60' : 'text-[var(--cp-text-secondary)]'}`}
                        >
                          <span className='truncate'>{option}</span>
                          {isSelected && <Check className='w-3.5 h-3.5 shrink-0 text-[var(--cp-accent-bg)]' />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div ref={themeMenuRef} className='relative'>
                <button
                  type='button'
                  onClick={() => {
                    setActiveNavItem('themes');
                    setThemeMenuOpen((v) => !v);
                    setWorkflowMenuOpen(false);
                    setDemoMenuOpen(false);
                  }}
                  className='p-2 rounded-xl text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'
                  title={`Thèmes (${currentTheme.shortLabel})`}
                  aria-label='Thèmes'
                >
                  <Palette className='w-4 h-4' strokeWidth={1.75} />
                </button>

                {themeMenuOpen && (
                  <div className='absolute left-full -top-16 ml-2 w-[336px] max-h-[calc(100vh-24px)] overflow-y-auto rounded-2xl cp-popover p-2 z-50'>
                    <div className='px-2 py-1.5 mb-1.5 text-[11px] font-semibold text-[var(--cp-text-muted)] border-b border-[var(--cp-border-subtle)]'>Thème E-audit</div>
                    <div className='grid grid-cols-2 gap-1'>
                      {COPILOT_THEMES.map((theme) => {
                        const isSelected = theme.id === themeId;
                        return (
                          <button
                            key={theme.id}
                            type='button'
                            onClick={() => {
                              setThemeId(theme.id);
                              setThemeMenuOpen(false);
                            }}
                            className={`w-full px-2.5 py-2 rounded-xl text-left text-xs flex items-center justify-between gap-1.5 hover:bg-[var(--cp-sidebar-hover)] cursor-pointer ${isSelected ? 'font-semibold text-[var(--cp-text-primary)] bg-[var(--cp-sidebar-active)]/70' : 'text-[var(--cp-text-secondary)]'}`}
                          >
                            <div className='flex items-center gap-2 min-w-0'>
                              <span className='w-4 h-4 rounded-full border border-black/20 dark:border-white/25 shrink-0 flex items-center justify-center' style={{ backgroundColor: theme.swatchColor }}>
                                <span className='w-1.5 h-1.5 rounded-full' style={{ backgroundColor: theme.swatchSecondary }} />
                              </span>
                              <span className='truncate'>{theme.shortLabel}</span>
                            </div>
                            {isSelected && <Check className='w-3.5 h-3.5 shrink-0 text-[var(--cp-accent-bg)]' />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <button type='button' onClick={() => setSidebarOpen(true)} className='w-8 h-8 rounded-full bg-[var(--cp-sidebar-active)] text-[var(--cp-text-primary)] text-[11px] font-bold flex items-center justify-center border border-[var(--cp-border-subtle)] cursor-pointer' title={userFullName}>
              {userInitials}
            </button>
          </div>
        )}
        </aside>
      )}

      {/* Main Content Area */}
      {view === 'admin' && user.role === 'admin' && <AdminPortal onBackToChat={() => setView('chat')} isFullscreen={effectiveFullscreen} onToggleFullscreen={handleToggleFullscreen} />}
      {view === 'profile' && (
        <main data-demo-id='page-profil' className='flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-[var(--cp-canvas-bg)]'>
          <header className='h-14 bg-[var(--cp-topbar-bg)] border-b border-[var(--cp-border-subtle)] px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0'>
            <div className='flex items-center gap-2.5 min-w-0'>
              <button
                type='button'
                onClick={() => {
                  setView('chat');
                  setActiveNavItem('new');
                }}
                className='inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-xs font-medium text-[var(--cp-text-primary)] transition-colors cursor-pointer'
              >
                <ArrowLeft className='w-3.5 h-3.5' />
                <span>Revenir au chat</span>
              </button>
              <span className='font-semibold text-[14px] text-[var(--cp-text-primary)] truncate'>Profil client</span>
            </div>

            <div className='flex items-center gap-2 shrink-0'>
              <button
                type='button'
                onClick={() => void handleToggleFullscreen()}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${effectiveFullscreen ? 'border-[var(--cp-accent-bg)] bg-[var(--cp-accent-soft-bg)] text-[var(--cp-text-primary)]' : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)]'}`}
                title={effectiveFullscreen ? 'Quitter le plein écran' : 'Mettre en plein écran'}
              >
                {effectiveFullscreen ? <Minimize2 className='w-3.5 h-3.5' /> : <Maximize2 className='w-3.5 h-3.5' />}
                <span className='hidden sm:inline'>{effectiveFullscreen ? 'Quitter plein écran' : 'Plein écran'}</span>
              </button>

              {user.role === 'admin' && (
                <button type='button' onClick={() => setView('admin')} className='inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-xs font-semibold text-[var(--cp-text-primary)] cursor-pointer transition-colors whitespace-nowrap'>
                  <Shield className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' />
                  <span>Admin</span>
                </button>
              )}
            </div>
          </header>

          <div className='flex-1 overflow-y-auto p-5 sm:p-8'>
            <div className='max-w-3xl mx-auto space-y-6'>
              <section className='cp-surface rounded-2xl border p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5'>
                <div className='flex items-center gap-4 min-w-0'>
                  <div className='w-16 h-16 rounded-full bg-[var(--cp-sidebar-active)] text-[var(--cp-text-primary)] text-xl font-bold flex items-center justify-center shrink-0 border border-[var(--cp-border-subtle)]'>{userInitials}</div>
                  <div className='min-w-0'>
                    <div className='flex items-center gap-2 flex-wrap'>
                      <h1 className='text-lg font-bold text-[var(--cp-text-primary)] truncate'>{userFullName}</h1>
                      <span className='px-2 py-0.5 rounded bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] border border-[var(--cp-border-subtle)] text-[11px] font-semibold'>{user.role === 'admin' ? 'Admin' : 'Personnel'}</span>
                    </div>
                    <p className='text-xs text-[var(--cp-text-muted)] mt-1 truncate'>@{user.username}</p>
                    {user.email && (
                      <p className='text-xs text-[var(--cp-text-secondary)] mt-1 flex items-center gap-1.5 truncate'>
                        <Mail className='w-3.5 h-3.5 shrink-0 text-[var(--cp-text-muted)]' />
                        <span className='truncate'>{user.email}</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className='flex items-center gap-2 shrink-0 flex-wrap'>
                  <button type='button' onClick={() => setApiKeysOpen(true)} className='inline-flex items-center gap-1.5 px-3 py-2 rounded-xl cp-accent-btn text-xs font-semibold cursor-pointer'>
                    <KeyRound className='w-3.5 h-3.5' />
                    <span>Abonnements &amp; Clés API</span>
                  </button>
                  <button type='button' onClick={() => setAccountSwitchOpen(true)} className='inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] text-xs font-medium text-[var(--cp-text-primary)] transition-colors cursor-pointer'>
                    <UserPlus className='w-3.5 h-3.5' />
                    <span>Changer de compte</span>
                  </button>
                </div>
              </section>

              <section className='cp-surface rounded-2xl border overflow-hidden'>
                <div className='px-6 py-4 border-b border-[var(--cp-border-subtle)] flex items-center justify-between gap-2'>
                  <div>
                    <h2 className='text-sm font-semibold text-[var(--cp-text-primary)]'>Informations du compte</h2>
                    <p className='text-xs text-[var(--cp-text-muted)] mt-0.5'>Coordonnées et statut de votre profil E-audit</p>
                  </div>
                  <span className='inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700'>
                    <CheckCircle2 className='w-4 h-4' />
                    <span>{user.status === 'autorise' ? 'Compte autorisé' : user.status === 'en_attente' ? 'En attente' : user.status === 'suspendu' ? 'Suspendu' : 'Bloqué'}</span>
                  </span>
                </div>

                <dl className='grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:gap-px bg-[var(--cp-border-subtle)]'>
                  <div className='bg-[var(--cp-surface-bg)] px-6 py-4'>
                    <dt className='text-[11px] font-medium text-[var(--cp-text-muted)]'>Prénom</dt>
                    <dd className='text-sm font-semibold text-[var(--cp-text-primary)] mt-1'>{user.prenom || '—'}</dd>
                  </div>
                  <div className='bg-[var(--cp-surface-bg)] px-6 py-4'>
                    <dt className='text-[11px] font-medium text-[var(--cp-text-muted)]'>Nom</dt>
                    <dd className='text-sm font-semibold text-[var(--cp-text-primary)] mt-1'>{user.nom || '—'}</dd>
                  </div>
                  <div className='bg-[var(--cp-surface-bg)] px-6 py-4'>
                    <dt className='text-[11px] font-medium text-[var(--cp-text-muted)]'>Nom d&apos;utilisateur</dt>
                    <dd className='text-sm font-semibold text-[var(--cp-text-primary)] mt-1'>{user.username}</dd>
                  </div>
                  <div className='bg-[var(--cp-surface-bg)] px-6 py-4'>
                    <dt className='text-[11px] font-medium text-[var(--cp-text-muted)]'>Adresse e-mail</dt>
                    <dd className='text-sm font-semibold text-[var(--cp-text-primary)] mt-1 break-all'>{user.email || 'Non renseignée'}</dd>
                  </div>
                  <div className='bg-[var(--cp-surface-bg)] px-6 py-4'>
                    <dt className='text-[11px] font-medium text-[var(--cp-text-muted)]'>Profil</dt>
                    <dd className='text-sm font-semibold text-[var(--cp-text-primary)] mt-1'>{user.role === 'admin' ? 'Administrateur' : 'Auditeur client'}</dd>
                  </div>
                  <div className='bg-[var(--cp-surface-bg)] px-6 py-4'>
                    <dt className='text-[11px] font-medium text-[var(--cp-text-muted)]'>Licences actives</dt>
                    <dd className='text-sm font-semibold text-[var(--cp-text-primary)] mt-1'>
                      {activeSoftwareCount} / {totalSoftwares} logiciel(s)
                    </dd>
                  </div>
                </dl>
              </section>
            </div>
          </div>
        </main>
      )}

      {/* Persistent Workflow Command Builder Workspace (kept mounted via CSS hidden so chat & menu.js DOM edits persist) */}
      <div className={view === 'command-builder' ? 'flex-1 flex min-w-0 h-full overflow-hidden' : 'hidden'}>
        <WorkflowCommandBuilderView
          user={user}
          isDark={Boolean(currentTheme.isDark)}
          userSession={userSession}
          isFullscreen={effectiveFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          requestedTab={requestedBuilderTab}
          requestedTabNonce={requestedBuilderTabNonce}
          onActiveTabChange={setActiveBuilderTab}
          onBackToChat={() => {
            setView('chat');
            setActiveNavItem('new');
          }}
          onOpenAdmin={user.role === 'admin' ? () => setView('admin') : undefined}
          onPreviewShare={handlePreviewSharedMission}
        />
      </div>

      {/* Command Update & TreeView CRUD Split Workspace */}
      {view === 'command-update' && (
        <CommandUpdateView
          user={user}
          isFullscreen={effectiveFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          onBackToChat={() => {
            setView('chat');
            setActiveNavItem('new');
          }}
          onOpenBuilder={() => {
            setActiveNavItem('command-builder');
            setView('command-builder');
          }}
        />
      )}

      {/* Composant Rapport (Rapport Dashboard & Rapport Audit FRAP) */}
      {view === 'report-builder' && (
        <ReportBuilderWorkspaceView
          user={user}
          isDark={Boolean(currentTheme.isDark)}
          userSession={userSession}
          mode={reportWorkspaceMode}
          auditSubMode={reportAuditSubMode}
          onChangeMode={(nextMode, nextSubMode) => {
            setReportWorkspaceMode(nextMode);
            if (nextSubMode) {
              setReportAuditSubMode(nextSubMode);
            }
          }}
          isFullscreen={effectiveFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          onBackToChat={() => {
            setView('chat');
            setActiveNavItem('new');
          }}
          onOpenAdmin={user.role === 'admin' ? () => setView('admin') : undefined}
          onOpenCommandIntegration={() => handleSelectWorkflowBuilderItem('integration')}
        />
      )}

      {/* Persistent Chat Workspace (kept mounted via CSS hidden so messages & menu.js DOM edits persist) */}
      <div className={view === 'chat' ? 'flex-1 flex min-w-0 h-full overflow-hidden' : 'hidden'}>
        {/* Center Chat Workspace (100% closed | 50% open | hidden when slide panel expanded to 100%) */}
        <main data-demo-id='page-accueil-chat' className={`flex-col min-w-0 h-full overflow-hidden bg-[var(--cp-canvas-bg)] transition-[width] duration-200 ${rightSlideOpen ? (slideExpanded ? 'hidden' : 'hidden sm:flex sm:w-1/2 shrink-0') : 'flex flex-1 w-full'}`}>
          {/* Topbar (NO "Auto v", NO "Mettre à niveau", Logo Place 2 of 3 + Theme Selector + Slide Panel Toggle + ScreenSelector + Admin) */}
          <header data-demo-id='comp-topbar' className={`h-14 bg-[var(--cp-topbar-bg)] border-b border-[var(--cp-border-subtle)] flex items-center justify-between gap-2 shrink-0 ${rightSlideOpen && slideExpanded ? 'px-2.5' : 'px-4 sm:px-5 gap-3'}`}>
            {!sidebarOpen ? (
              <div className='flex items-center gap-2 min-w-0'>
                <img src='/logo.png' alt='E-audit' className='w-7 h-7 rounded object-contain shrink-0' />
                {!(rightSlideOpen && slideExpanded) && <span className='font-semibold text-[14px] text-[var(--cp-text-primary)] truncate'>E-audit</span>}
              </div>
            ) : (
              <div />
            )}

            <div className={`flex items-center shrink-0 ml-auto ${rightSlideOpen && slideExpanded ? 'gap-1' : 'gap-2'}`}>
              {/* Collaborative Live Share Button */}
              <button
                type='button'
                data-demo-id='btn-share-mission'
                disabled={!activeConversation}
                onClick={() => setShareModalOpen(true)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${activeConversation && sharedConversationIds[activeConversation.id] ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-primary)]'}`}
                title={activeConversation ? 'Partager cette mission en direct (lien collaboratif)' : 'Démarrez ou ouvrez une mission pour la partager'}
              >
                {activeConversation && sharedConversationIds[activeConversation.id] && <span className='w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0' />}
                <Share2 className='w-3.5 h-3.5' />
                {!(rightSlideOpen && slideExpanded) && <span className='hidden sm:inline'>Partager</span>}
              </button>

              {/* Fullscreen Toggle Button (left of Volet) */}
              <button type='button' data-demo-id='btn-fullscreen' onClick={() => void handleToggleFullscreen()} className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer ${effectiveFullscreen ? 'border-[var(--cp-accent-bg)] bg-[var(--cp-accent-soft-bg)] text-[var(--cp-text-primary)]' : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)]'}`} title={effectiveFullscreen ? 'Quitter le plein écran' : 'Mettre en plein écran'} aria-label={effectiveFullscreen ? 'Quitter le plein écran' : 'Mettre en plein écran'}>
                {effectiveFullscreen ? <Minimize2 className='w-4 h-4' /> : <Maximize2 className='w-4 h-4' />}
              </button>

              {/* Right Slide Panel Toggle ([SLIDE MENU]) */}
              <button
                type='button'
                data-demo-id='btn-volet'
                onClick={() => {
                  if (rightSlideOpen) {
                    setRightSlideOpen(false);
                  } else {
                    setSlidePanelMode('account');
                    setRightSlideOpen(true);
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${rightSlideOpen ? 'border-[var(--cp-accent-bg)] bg-[var(--cp-accent-soft-bg)] text-[var(--cp-text-primary)]' : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-primary)]'}`}
                title='Ouvrir / fermer le volet latéral'
              >
                <PanelRight className='w-3.5 h-3.5 text-[var(--cp-text-secondary)]' />
                {!(rightSlideOpen && slideExpanded) && <span className='hidden md:inline'>Volet</span>}
              </button>

              {/* ScreenSelector kept at same place */}
              <ScreenSelector />

              {/* Admin button visible strictly for admin users */}
              {user.role === 'admin' && (
                <button type='button' onClick={() => setView('admin')} className='inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-xs font-semibold text-[var(--cp-text-primary)] cursor-pointer transition-colors whitespace-nowrap' title='Portail Admin'>
                  <Shield className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' />
                  {!(rightSlideOpen && slideExpanded) && <span>Admin</span>}
                </button>
              )}
            </div>
          </header>

          {/* Messages Scroll Area */}
          <div data-demo-id='comp-messages' className={`flex-1 overflow-y-auto py-6 bg-[var(--cp-canvas-bg)] ${rightSlideOpen ? 'px-3 sm:px-4' : 'px-4 sm:px-8'}`}>
            <div data-widescreen-target='container' className='max-w-4xl mx-auto space-y-6 min-h-full flex flex-col'>
              {uniqueMessages.length === 0 ? (
                /* Empty State: Centered Logo (Place 3 of 3) + Required Single-Line Headline */
                <div className='flex-1 flex flex-col items-center justify-center text-center py-12 px-3'>
                  <LogoShootingStar size='lg' className='mx-auto mb-3' />
                  <h1 className={`${rightSlideOpen ? (slideExpanded ? 'text-xs leading-snug' : 'text-[13px] md:text-[15px] lg:text-[17px] sm:whitespace-nowrap') : 'text-base sm:text-xl md:text-2xl lg:text-[26px] sm:whitespace-nowrap'} font-semibold tracking-tight text-[var(--cp-text-primary)] text-center mx-auto leading-snug`}>Automatisez vos activités d&apos;audit, risques et contrôles</h1>
                </div>
              ) : (
                <div className='space-y-6'>
                  {uniqueMessages.map((msg) => {
                    const isUser = msg.role === 'user';
                    const timeStr = new Date(msg.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
                    if (isUser) {
                      const msgAttachments = Array.isArray(msg.metadata?.attachments) ? msg.metadata.attachments : [];
                      return (
                        <div key={msg.id} className='flex flex-col items-end gap-1.5'>
                          {msgAttachments.length > 0 && (
                            <div className='flex flex-wrap justify-end gap-1.5 pt-4 max-w-xl'>
                              {msgAttachments.map((att, attIdx) => {
                                const isSlideSelected = rightSlideOpen && slidePanelMode === 'document' && selectedSlideDocument?.name === att.name && (selectedSlideDocument?.id === att.id || !att.id);
                                const isAlreadyInContext = attachments.some((item) => (item.id && att.id ? item.id === att.id : item.name === att.name));
                                return (
                                  <div key={att.id || `${msg.id}_att_${attIdx}`} className='relative group'>
                                    <div className='absolute -top-6 right-0 pb-1.5 z-20 flex items-center gap-0.5 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:pointer-events-auto transition-opacity duration-150'>
                                      <button
                                        type='button'
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleAddDocumentToComposerContext(att);
                                        }}
                                        title={isAlreadyInContext ? 'Déjà en contexte dans la zone de saisie' : 'Ajouter en contexte dans la zone de saisie'}
                                        aria-label='Ajouter en contexte dans la zone de saisie'
                                        className='w-5 h-5 rounded-md border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] shadow-sm flex items-center justify-center cursor-pointer transition-colors'
                                      >
                                        {isAlreadyInContext ? <Check className='w-3 h-3 text-emerald-600' /> : <FilePlus2 className='w-3 h-3' />}
                                      </button>
                                      <button
                                        type='button'
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          downloadAttachmentFile(att);
                                        }}
                                        title={`Télécharger ${att.name}`}
                                        aria-label={`Télécharger ${att.name}`}
                                        className='w-5 h-5 rounded-md border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] shadow-sm flex items-center justify-center cursor-pointer transition-colors'
                                      >
                                        <Download className='w-3 h-3' />
                                      </button>
                                    </div>

                                    <button type='button' onClick={() => handleOpenDocumentInSlideMenu(att, msgAttachments)} title={`Afficher ${att.name} dans le volet droit`} className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11.5px] font-medium max-w-[180px] transition-colors cursor-pointer ${isSlideSelected ? 'bg-[var(--cp-sidebar-active)] text-[var(--cp-text-primary)]' : 'bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[var(--cp-text-primary)] shadow-2xs'}`}>
                                      <OfficeFileIcon fileName={att.name} fileType={att.type} size={14} />
                                      <span className='truncate'>{att.name}</span>
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                          <div
                            className='max-w-xl rounded-2xl rounded-tr-sm px-4 py-2.5 text-sm whitespace-pre-wrap border shadow-xs'
                            style={{
                              backgroundColor: 'var(--cp-user-bubble-bg)',
                              color: 'var(--cp-user-bubble-text)',
                              borderColor: 'var(--cp-user-bubble-border)',
                            }}
                          >
                            {msg.content}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div key={msg.id} className='flex gap-3 sm:gap-4 items-start'>
                        <LogoShootingStar size='sm' className='mt-0.5' />
                        <div data-widescreen-target='bubble' className='flex-1 min-w-0'>
                          <div data-widescreen-target='bubble-inner' className='rounded-2xl rounded-tl-sm border border-transparent bg-transparent shadow-none p-4 sm:p-5'>
                            <MessageRenderer message={msg} isDark={Boolean(currentTheme.isDark)} userSession={userSession} onSaveTableChanges={handleSaveTableChangesByMessageId} onUpdateMessageContent={handleUpdateMessageContent} onSendMessageToChat={handleSendStepContentToChat} onSaveLeadBalanceData={saveLeadBalanceData} onSaveSamplingData={saveSamplingData} />

                            <div className='mt-3 pt-2.5 border-t border-[var(--cp-border-subtle)] flex items-center justify-between text-[11px] text-[var(--cp-text-muted)]'>
                              <span>
                                {timeStr}
                                {msg.metadata?.caseName ? ` · ${msg.metadata.caseName}` : ''}
                              </span>
                              <button type='button' onClick={() => handleCopyMessage(msg)} className='inline-flex items-center gap-1 hover:text-[var(--cp-text-primary)] cursor-pointer transition-colors'>
                                {copiedMsgId === msg.id ? <Check className='w-3.5 h-3.5 text-emerald-600' /> : <Copy className='w-3.5 h-3.5' />}
                                <span>{copiedMsgId === msg.id ? 'Copié' : 'Copier'}</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {sending && (
                    <div className='flex gap-3 items-start'>
                      <LogoShootingStar size='sm' />
                      <div className='cp-surface border rounded-2xl px-4 py-3 text-xs text-[var(--cp-text-secondary)]'>Traitement du workflow E-audit en cours...</div>
                    </div>
                  )}
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          </div>

          {/* Bottom-Pinned Composer Area ([Zone de saisie] + [Fichier] + [Police]) */}
          <div className={`bg-[var(--cp-canvas-bg)] shrink-0 space-y-1 ${rightSlideOpen ? 'pt-3 pb-1.5' : 'pt-4 pb-1.5 md:pb-1'}`}>
            {(attachmentError || extractingAttachments) && (
              <div className={rightSlideOpen ? 'px-3 sm:px-4' : 'px-4 sm:px-8'}>
                <div className={`${rightSlideOpen ? 'max-w-3xl' : 'max-w-5xl'} mx-auto space-y-1`}>
                  {attachmentError && (
                    <div className='px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-2'>
                      <span>{attachmentError}</span>
                      <button type='button' onClick={() => setAttachmentError(null)} className='hover:opacity-70 cursor-pointer'>
                        <X className='w-3.5 h-3.5' />
                      </button>
                    </div>
                  )}

                  {extractingAttachments && <div className='px-1 text-xs text-[var(--cp-text-muted)] text-center'>Traitement des fichiers en cours...</div>}
                </div>
              </div>
            )}

            {/* Composer Row: Full-width background centerline behind Démarrer, composer box & Clés API */}
            <div className='relative'>
              <div aria-hidden='true' className='pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 h-px bg-[var(--cp-border-subtle)] z-0' />
              <div className={`relative z-10 ${rightSlideOpen ? 'px-3 sm:px-4' : 'px-4 sm:px-8'}`}>
                <div className={`${rightSlideOpen ? 'max-w-3xl' : 'max-w-5xl'} mx-auto ${!rightSlideOpen ? 'flex items-center justify-center gap-2.5 md:gap-3' : ''}`}>
                  {!rightSlideOpen && (
                    <div className='hidden md:flex items-center shrink-0'>
                      <DemarrerMenu onInsertCommand={handleInsertCommand} disabled={sending} softwareAccess={user.softwareAccess} isAdmin={user.role === 'admin'} userId={user.id} />
                    </div>
                  )}

                  {/* Copilot Capsule Input Box */}
                  <div
                    data-demo-id='comp-composer'
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (!composerDragActive) setComposerDragActive(true);
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                        setComposerDragActive(false);
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setComposerDragActive(false);
                      const droppedFiles = Array.from(e.dataTransfer.files || []);
                      void processPickedFiles(droppedFiles);
                    }}
                    className={`${!rightSlideOpen ? 'flex-1 min-w-0 max-w-3xl' : 'w-full'} cp-composer rounded-[22px] px-3 py-2.5 transition-shadow ${composerDragActive ? 'ring-2 ring-[var(--cp-accent-bg)]/60' : ''}`}
                  >
                    {/* Compact Attachment Items ([INTERFACE] G.png style — smaller, no heavy bubble borders, official colored Office icons, click opens RightSlidePanel) */}
                    {attachments.length > 0 && (
                      <div className='flex flex-wrap items-center gap-1.5 pb-1.5 mb-1 border-b border-[var(--cp-border-subtle)]/70'>
                        {attachments.map((att, idx) => {
                          const attKey = att.id || String(idx);
                          const isSelected = rightSlideOpen && slidePanelMode === 'document' && (selectedSlideDocument?.id ? selectedSlideDocument.id === att.id : selectedSlideDocument?.name === att.name);
                          return (
                            <div key={attKey} onClick={() => handleOpenDocumentInSlideMenu(att)} title={`${att.name} — Cliquer pour ouvrir dans le volet droit`} className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md max-w-[165px] transition-colors cursor-pointer ${isSelected ? 'bg-[var(--cp-sidebar-active)]' : 'bg-[var(--cp-canvas-bg)]/80 hover:bg-[var(--cp-sidebar-hover)]/80'}`}>
                              <OfficeFileIcon fileName={att.name} fileType={att.type} size={14} />
                              <span className='text-[11.5px] font-medium text-[var(--cp-text-primary)] truncate leading-tight'>{att.name}</span>
                              <button
                                type='button'
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const remaining = attachments.filter((_, i) => i !== idx);
                                  setAttachments(remaining);
                                  if (selectedSlideDocument?.id === att.id || selectedSlideDocument?.name === att.name) {
                                    if (remaining.length > 0) {
                                      setSelectedSlideDocument(remaining[0]);
                                    } else {
                                      setSelectedSlideDocument(null);
                                      setSlidePanelMode('account');
                                    }
                                  }
                                }}
                                className='p-0.5 rounded text-[var(--cp-text-muted)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer shrink-0'
                                title='Retirer le fichier'
                                aria-label={`Retirer ${att.name}`}
                              >
                                <X className='w-3 h-3' />
                              </button>
                            </div>
                          );
                        })}
                        <button type='button' onClick={handleOpenDocumentPicker} className='inline-flex items-center gap-1.5 px-2 py-1 rounded-full border border-[var(--cp-border-strong)] bg-[var(--cp-canvas-bg)] text-[11px] font-medium text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] transition-colors cursor-pointer' title='Importer ou sélectionner un document récent'>
                          <Plus className='w-3 h-3' />
                          <span>Ajouter</span>
                        </button>
                      </div>
                    )}

                    {/* Input Row: + Popover Menu | Active Paperclip Import | Auto-Growing Textarea | Circular Send Button */}
                    <div className='flex items-end gap-1.5'>
                      <div ref={plusMenuRef} className='relative shrink-0 flex items-center gap-1'>
                        <button
                          type='button'
                          data-demo-id='btn-composer-plus'
                          onClick={() => {
                            setPlusMenuOpen((v) => !v);
                            setPedagogicalOpen(false);
                          }}
                          className='w-7 h-7 rounded-full border border-[var(--cp-border-strong)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] flex items-center justify-center text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] transition-colors cursor-pointer'
                          title='Ajouter du contenu ou charger des fichiers'
                          aria-label='Ajouter'
                        >
                          <Plus className='w-3.5 h-3.5' strokeWidth={2} />
                        </button>

                        <button type='button' data-demo-id='btn-composer-attach' onClick={handleOpenDocumentPicker} disabled={extractingAttachments} className='w-7 h-7 rounded-full border border-[var(--cp-border-strong)] bg-[var(--cp-canvas-bg)] hover:bg-[var(--cp-sidebar-hover)] disabled:opacity-50 flex items-center justify-center text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] transition-colors cursor-pointer' title='Importer ou réutiliser des documents (Top 20)' aria-label='Importer des documents'>
                          <Paperclip className='w-3.5 h-3.5' strokeWidth={1.85} />
                        </button>

                        {/* Copilot + Menu ([INTERFACE] F.png) */}
                        {plusMenuOpen && (
                          <div className='absolute bottom-full left-0 mb-3 w-64 rounded-2xl cp-popover py-1.5 z-50 text-[var(--cp-text-primary)]'>
                            <button type='button' onClick={handleOpenDocumentPicker} className='w-full px-4 py-2.5 text-left text-[13.5px] hover:bg-[var(--cp-sidebar-hover)] flex items-center gap-3 cursor-pointer'>
                              <Paperclip className='w-4 h-4 text-[var(--cp-text-secondary)]' strokeWidth={1.75} />
                              <span>Ajouter du contenu</span>
                            </button>

                            <button type='button' onClick={() => handleOpenFilePicker('computer')} className='w-full px-4 py-2.5 text-left text-[13.5px] hover:bg-[var(--cp-sidebar-hover)] flex items-center gap-3 cursor-pointer'>
                              <Upload className='w-4 h-4 text-[var(--cp-text-secondary)]' strokeWidth={1.75} />
                              <span>Charger des fichiers</span>
                            </button>

                            <div className='relative'>
                              <button type='button' onClick={() => setPedagogicalOpen((v) => !v)} className='w-full px-4 py-2.5 text-left text-[13.5px] hover:bg-[var(--cp-sidebar-hover)] flex items-center justify-between cursor-pointer'>
                                <span className='flex items-center gap-3'>
                                  <GraduationCap className='w-4 h-4 text-[var(--cp-text-secondary)]' strokeWidth={1.75} />
                                  <span>Outils pédagogiques</span>
                                </span>
                                <span className='text-xs text-[var(--cp-text-muted)]'>›</span>
                              </button>

                              {pedagogicalOpen && (
                                <div className='mx-2 mb-1.5 rounded-xl bg-[var(--cp-canvas-bg)] border border-[var(--cp-border-subtle)] p-1 space-y-0.5'>
                                  <button
                                    type='button'
                                    onClick={() => {
                                      setPlusMenuOpen(false);
                                      setPedagogicalOpen(false);
                                      handleInsertCommand('[Command] = Cours CIA\n[Module] = Normes IIA & Gouvernance\n[Mode] = Synthèse structurée');
                                    }}
                                    className='w-full px-3 py-1.5 rounded-lg text-left text-xs hover:bg-[var(--cp-sidebar-hover)] flex items-center gap-2 cursor-pointer'
                                  >
                                    <BookOpen className='w-3.5 h-3.5 text-[var(--cp-text-secondary)]' />
                                    <span>Fiche de cours CIA</span>
                                  </button>
                                  <button
                                    type='button'
                                    onClick={() => {
                                      setPlusMenuOpen(false);
                                      setPedagogicalOpen(false);
                                      handleInsertCommand('[Command] = QCM CIA\n[Thème] = Contrôle interne et gestion des risques\n[Nb de questions] = 10');
                                    }}
                                    className='w-full px-3 py-1.5 rounded-lg text-left text-xs hover:bg-[var(--cp-sidebar-hover)] flex items-center gap-2 cursor-pointer'
                                  >
                                    <Sparkles className='w-3.5 h-3.5 text-[var(--cp-text-secondary)]' />
                                    <span>QCM d&apos;entraînement CIA</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      <textarea
                        ref={textareaRef}
                        value={inputValue}
                        onChange={(e) => setInputValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            void handleSendMessage();
                          }
                        }}
                        rows={1}
                        placeholder="Saisissez votre commande d'audit ou sélectionnez via Démarrer..."
                        className='flex-1 resize-none bg-transparent py-1.5 text-[13.5px] text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-muted)] focus:outline-none leading-5 min-h-[36px] max-h-[196px] overflow-y-auto'
                      />

                      <button type='button' data-demo-id='btn-composer-send' onClick={() => void handleSendMessage()} disabled={(!inputValue.trim() && attachments.length === 0) || sending || extractingAttachments} aria-label='Envoyer' title='Envoyer' className='w-7 h-7 rounded-full cp-accent-btn disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center shrink-0 cursor-pointer'>
                        <ArrowUp className='w-3.5 h-3.5' strokeWidth={2.25} />
                      </button>
                    </div>
                  </div>

                  {!rightSlideOpen && (
                    <div className='hidden md:flex items-center shrink-0'>
                      <button type='button' data-demo-id='btn-apprendre' onClick={() => handleSelectWorkflowBuilderItem('profil')} className='inline-flex items-center gap-1.5 h-[25px] px-2.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[12px] leading-none font-medium text-[var(--cp-text-primary)] shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors cursor-pointer whitespace-nowrap' title='Ouvrir le parcours guidé Profil (Apprendre)'>
                        <GraduationCap className='w-3.5 h-3.5 text-[var(--cp-text-secondary)]' strokeWidth={1.75} />
                        <span>Apprendre</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Separated Copilot-styled Toolbar — centered below the input box in Slide Menu mode or on narrower screens */}
            <div className={rightSlideOpen ? 'px-3 sm:px-4' : 'px-4 sm:px-8'}>
              <div className={`${rightSlideOpen ? 'max-w-3xl' : 'max-w-5xl'} mx-auto ${rightSlideOpen ? 'flex' : 'flex md:hidden'} items-center justify-center gap-2 flex-wrap pt-[3px]`}>
                <DemarrerMenu onInsertCommand={handleInsertCommand} disabled={sending} softwareAccess={user.softwareAccess} isAdmin={user.role === 'admin'} userId={user.id} />

                <button type='button' data-demo-id='btn-apprendre' onClick={() => handleSelectWorkflowBuilderItem('profil')} className='inline-flex items-center gap-1.5 h-[25px] px-2.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-[12px] leading-none font-medium text-[var(--cp-text-primary)] shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-colors cursor-pointer whitespace-nowrap' title='Ouvrir le parcours guidé Profil (Apprendre)'>
                  <GraduationCap className='w-3.5 h-3.5 text-[var(--cp-text-secondary)]' strokeWidth={1.75} />
                  <span>Apprendre</span>
                </button>
              </div>
            </div>
          </div>
        </main>

        {/* 3rd Pane: Right Slide Panel ([SLIDE MENU] A.png / B.png) */}
        <RightSlidePanel
          isOpen={rightSlideOpen}
          expanded={slideExpanded}
          onToggleExpand={() => setSlideExpanded((v) => !v)}
          user={user}
          activeDocument={selectedSlideDocument}
          availableDocuments={slideMessageDocuments ?? attachments}
          panelMode={slidePanelMode}
          onChangeMode={(mode) => setSlidePanelMode(mode)}
          onSelectDocument={(doc) => {
            setSelectedSlideDocument(doc);
            setSlidePanelMode('document');
          }}
          onDownloadDocument={downloadAttachmentFile}
          onAddDocumentToContext={handleAddDocumentToComposerContext}
          onClose={() => setRightSlideOpen(false)}
          onOpenApiKeys={() => setApiKeysOpen(true)}
          onOpenAdmin={() => {
            if (user.role === 'admin') {
              setRightSlideOpen(false);
              setView('admin');
            }
          }}
          onSwitchAccount={() => setAccountSwitchOpen(true)}
          onRefreshUser={() => void refreshCurrentUser()}
        />
      </div>

      {/* Account Switcher Modal ([LOG OUT] A/B/C.png — Google & Email only, NO Microsoft/Apple) */}
      {accountSwitchOpen && (
        <LoginView
          isModal
          currentUser={user}
          onCloseModal={() => setAccountSwitchOpen(false)}
          onAuthenticated={(loggedUser, goToAdmin) => {
            setUser(loggedUser);
            setAccountSwitchOpen(false);
            if (goToAdmin && loggedUser.role === 'admin') setView('admin');
            else setView('chat');
          }}
        />
      )}

      {user && <ApiKeysModal isOpen={apiKeysOpen} user={user} onClose={() => setApiKeysOpen(false)} onUserUpdated={(updated) => setUser(updated)} />}
      {user && <ShareMissionModal isOpen={shareModalOpen} conversation={activeConversation} user={user} onClose={() => setShareModalOpen(false)} onShareStatusChange={handleShareStatusChange} onPreviewShare={handlePreviewSharedMission} />}
      <DocumentPickerModal open={documentPickerOpen} history={documentHistory} currentAttachments={attachments} onClose={() => setDocumentPickerOpen(false)} onTriggerUploadFromComputer={() => handleOpenFilePicker('computer')} onTriggerUploadWorkflowService={() => handleOpenFilePicker('workflow_service')} onTriggerUploadWorkflowIntelligent={() => handleOpenFilePicker('workflow_intelligent')} onAttachSelected={handleAttachFromHistory} onRemoveFromHistory={handleRemoveFromDocumentHistory} />
      <ProductDemoTour isOpen={productDemoOpen} initialItemId={productDemoInitialItemId} activeView={view === 'command-builder' || view === 'command-update' || view === 'report-builder' ? 'chat' : view} isAdmin={user.role === 'admin'} onNavigateView={(nextView) => setView(nextView)} onClose={() => setProductDemoOpen(false)} />
      <TemplateChatContextMenu />
    </div>
  );
};

export default App;
