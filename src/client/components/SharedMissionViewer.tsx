import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, Check, Copy, Loader2, Maximize2, MessageSquare, Minimize2, Radio, RefreshCw, Send, User } from 'lucide-react';
import { shareApi } from '../api';
import type { MissionShareComment, SharedMissionSnapshot, StoredMessage } from '../types';
import LogoShootingStar from './LogoShootingStar';
import MessageRenderer from './MessageRenderer';
import OfficeFileIcon from './OfficeFileIcon';

export interface SharedMissionViewerProps {
  shareToken: string;
  isDark: boolean;
  onExitShare: () => void;
}

const COLLAB_AUTHOR_STORAGE_KEY = 'eaudit_collab_author_name';

function loadSavedCollabAuthor(): string {
  try {
    return localStorage.getItem(COLLAB_AUTHOR_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export const SharedMissionViewer: React.FC<SharedMissionViewerProps> = ({ shareToken, isDark, onExitShare }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mission, setMission] = useState<SharedMissionSnapshot | null>(null);
  const [commentsOpen, setCommentsOpen] = useState(true);
  const [streamStatus, setStreamStatus] = useState<'connecting' | 'live' | 'reconnecting'>('connecting');
  const [authorName, setAuthorName] = useState<string>(() => loadSavedCollabAuthor());
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const messagesBottomRef = useRef<HTMLDivElement | null>(null);
  const shareUnavailableRef = useRef(false);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      setIsFullscreen((v) => !v);
    }
  }, []);

  const fetchSnapshot = useCallback(
    async (silent = false) => {
      if (!shareToken) return;
      if (!silent) {
        setLoading(true);
        setError(null);
        shareUnavailableRef.current = false;
      }
      try {
        const res = await shareApi.getSharedMissionByToken(shareToken);
        const snap = res.mission;
        setMission({
          ...snap,
          messages: Array.isArray(snap.messages) ? snap.messages : [],
          comments: Array.isArray(snap.comments) ? snap.comments : [],
        });
        setError(null);
        shareUnavailableRef.current = false;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Lien de partage introuvable ou révoqué.';
        setError(msg);
        if (/révoqué|n’existe plus|n'existe plus|invalide|expiré|introuvable/i.test(msg)) {
          shareUnavailableRef.current = true;
          setMission(null);
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [shareToken]
  );

  useEffect(() => {
    setMission(null);
    setError(null);
    void fetchSnapshot(false);
  }, [fetchSnapshot]);

  // Persist reviewer display name
  useEffect(() => {
    try {
      if (authorName.trim()) {
        localStorage.setItem(COLLAB_AUTHOR_STORAGE_KEY, authorName.trim());
      }
    } catch {
      // ignore storage errors
    }
  }, [authorName]);

  // Real-time SSE subscription keyed strictly to cryptographic shareToken
  useEffect(() => {
    if (!shareToken || error || !mission) return;
    setStreamStatus('connecting');
    const url = `/api/shared-missions/${encodeURIComponent(shareToken)}/stream`;
    let es: EventSource | null = null;
    try {
      es = new EventSource(url, { withCredentials: false });

      es.addEventListener('connected', () => {
        setStreamStatus('live');
      });

      es.addEventListener('message:created', (evt) => {
        try {
          const payload = JSON.parse((evt as MessageEvent).data) as { message?: StoredMessage };
          const incoming = payload.message;
          if (!incoming) return;
          setMission((prev) => {
            if (!prev) return prev;
            const prevMessages = Array.isArray(prev.messages) ? prev.messages : [];
            if (prevMessages.some((m) => m.id === incoming.id)) return prev;
            return {
              ...prev,
              messages: [...prevMessages, incoming],
              updatedAt: Date.now(),
            };
          });
        } catch {
          // ignore
        }
      });

      es.addEventListener('message:updated', (evt) => {
        try {
          const payload = JSON.parse((evt as MessageEvent).data) as { message?: StoredMessage };
          const updated = payload.message;
          if (!updated) return;
          setMission((prev) => {
            if (!prev) return prev;
            const prevMessages = Array.isArray(prev.messages) ? prev.messages : [];
            const exists = prevMessages.some((m) => m.id === updated.id);
            return {
              ...prev,
              messages: exists ? prevMessages.map((m) => (m.id === updated.id ? updated : m)) : [...prevMessages, updated],
              updatedAt: Date.now(),
            };
          });
        } catch {
          // ignore
        }
      });

      es.addEventListener('message:deleted', (evt) => {
        try {
          const payload = JSON.parse((evt as MessageEvent).data) as { messageId?: string };
          if (!payload.messageId) return;
          setMission((prev) => {
            if (!prev) return prev;
            const prevMessages = Array.isArray(prev.messages) ? prev.messages : [];
            return {
              ...prev,
              messages: prevMessages.filter((m) => m.id !== payload.messageId),
              updatedAt: Date.now(),
            };
          });
        } catch {
          // ignore
        }
      });

      es.addEventListener('comment:created', (evt) => {
        try {
          const payload = JSON.parse((evt as MessageEvent).data) as { comment?: MissionShareComment };
          const incoming = payload.comment;
          if (!incoming) return;
          setMission((prev) => {
            if (!prev) return prev;
            const prevComments = Array.isArray(prev.comments) ? prev.comments : [];
            if (prevComments.some((c) => c.id === incoming.id)) return prev;
            return {
              ...prev,
              comments: [...prevComments, incoming],
            };
          });
        } catch {
          // ignore
        }
      });

      es.addEventListener('share:updated', (evt) => {
        try {
          const payload = JSON.parse((evt as MessageEvent).data) as { title?: string; allowComments?: boolean; updatedAt?: number };
          setMission((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              title: typeof payload.title === 'string' ? payload.title : prev.title,
              allowComments: typeof payload.allowComments === 'boolean' ? payload.allowComments : prev.allowComments,
              updatedAt: payload.updatedAt || Date.now(),
            };
          });
        } catch {
          // ignore
        }
      });

      es.addEventListener('share:revoked', () => {
        shareUnavailableRef.current = true;
        setMission(null);
        setError('Ce partage collaboratif a été révoqué par son propriétaire.');
        es?.close();
      });

      es.onerror = () => {
        setStreamStatus('reconnecting');
      };
    } catch {
      setStreamStatus('reconnecting');
    }

    const periodicRefresh = window.setInterval(() => {
      if (!shareUnavailableRef.current) {
        void fetchSnapshot(true);
      }
    }, 15000);

    return () => {
      window.clearInterval(periodicRefresh);
      es?.close();
    };
  }, [shareToken, error, mission?.shareId, fetchSnapshot]);

  const uniqueMessages = useMemo(() => {
    if (!mission?.messages) return [];
    const seen = new Map<string, StoredMessage>();
    for (const msg of mission.messages) {
      if (msg?.id) seen.set(msg.id, msg);
    }
    return Array.from(seen.values());
  }, [mission?.messages]);

  const handleCopyMessage = async (msg: StoredMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content || '');
      setCopiedMsgId(msg.id);
      window.setTimeout(() => setCopiedMsgId(null), 1800);
    } catch {
      // ignore
    }
  };

  const handleCopyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = commentText.trim();
    const trimmedAuthor = authorName.trim() || 'Collaborateur';
    if (!content || !mission?.allowComments) return;
    setSubmittingComment(true);
    setCommentError(null);
    try {
      const res = await shareApi.postCollaboratorComment(shareToken, {
        authorName: trimmedAuthor,
        content,
      });
      setMission((prev) => {
        if (!prev) return prev;
        if (prev.comments.some((c) => c.id === res.comment.id)) return prev;
        return {
          ...prev,
          comments: [...prev.comments, res.comment],
        };
      });
      setCommentText('');
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : 'Erreur lors de l’envoi du commentaire.');
    } finally {
      setSubmittingComment(false);
    }
  };

  if (loading) {
    return (
      <div className='h-screen w-screen flex flex-col items-center justify-center gap-3 bg-[var(--cp-canvas-bg)] text-[var(--cp-text-primary)] p-6'>
        <LogoShootingStar size='lg' />
        <Loader2 className='w-5 h-5 animate-spin text-[var(--cp-accent-bg)]' />
        <p className='text-xs text-[var(--cp-text-muted)]'>Connexion à la mission collaborative en direct...</p>
      </div>
    );
  }

  if (error || !mission) {
    return (
      <div className='h-screen w-screen flex items-center justify-center bg-[var(--cp-canvas-bg)] text-[var(--cp-text-primary)] p-6'>
        <div className='max-w-md w-full rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-6 text-center space-y-4 shadow-xl'>
          <div className='w-12 h-12 rounded-2xl bg-red-500/10 text-red-500 flex items-center justify-center mx-auto'>
            <AlertCircle className='w-6 h-6' />
          </div>
          <div className='space-y-1.5'>
            <h1 className='text-base font-semibold'>Partage indisponible</h1>
            <p className='text-xs text-[var(--cp-text-muted)] leading-relaxed'>{error || 'Ce lien de partage collaboratif n’existe plus ou a été révoqué.'}</p>
          </div>
          <button type='button' onClick={onExitShare} className='inline-flex items-center gap-1.5 rounded-xl cp-accent-btn px-4 py-2 text-xs font-semibold cursor-pointer'>
            <ArrowLeft className='w-3.5 h-3.5' />
            <span>Ouvrir E-audit</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className='h-screen w-screen flex flex-col overflow-hidden bg-[var(--cp-canvas-bg)] text-[var(--cp-text-primary)]'>
      {/* Header */}
      <header className='h-14 shrink-0 border-b border-[var(--cp-border-subtle)] bg-[var(--cp-topbar-bg)] px-4 sm:px-6 flex items-center justify-between gap-3'>
        <div className='flex items-center gap-3 min-w-0'>
          <img src='/logo.png' alt='E-audit' className='w-7 h-7 rounded object-contain shrink-0' />
          <div className='min-w-0'>
            <div className='flex items-center gap-2'>
              <h1 className='text-sm font-semibold truncate'>{mission.title}</h1>
              <span className='hidden sm:inline-flex items-center gap-1 rounded-md bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300 shrink-0'>
                <Radio className={`w-3 h-3 ${streamStatus === 'live' ? 'animate-pulse' : ''}`} />
                <span>{streamStatus === 'live' ? 'En direct' : 'Synchro'}</span>
              </span>
            </div>
            <p className='text-[11px] text-[var(--cp-text-muted)] truncate'>
              Partagé par {mission.ownerDisplayName} · {uniqueMessages.length} échange(s)
            </p>
          </div>
        </div>

        <div className='flex items-center gap-2 shrink-0'>
          <button type='button' onClick={() => void fetchSnapshot(false)} className='inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-xs font-medium cursor-pointer' title='Actualiser la mission'>
            <RefreshCw className='w-3.5 h-3.5' />
            <span className='hidden md:inline'>Actualiser</span>
          </button>

          <button type='button' onClick={() => void handleCopyShareUrl()} className='inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)] text-xs font-medium cursor-pointer'>
            {copiedLink ? <Check className='w-3.5 h-3.5 text-emerald-600' /> : <Copy className='w-3.5 h-3.5' />}
            <span className='hidden sm:inline'>{copiedLink ? 'Lien copié' : 'Copier le lien'}</span>
          </button>

          <button type='button' onClick={() => setCommentsOpen((v) => !v)} className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${commentsOpen ? 'border-[var(--cp-accent-bg)] bg-[var(--cp-accent-soft-bg)] text-[var(--cp-text-primary)]' : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)]'}`}>
            <MessageSquare className='w-3.5 h-3.5' />
            <span>Commentaires ({mission.comments.length})</span>
          </button>

          <button type='button' onClick={() => void handleToggleFullscreen()} className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${isFullscreen ? 'border-[var(--cp-accent-bg)] bg-[var(--cp-accent-soft-bg)] text-[var(--cp-text-primary)]' : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] hover:bg-[var(--cp-sidebar-hover)]'}`} title={isFullscreen ? 'Quitter le plein écran' : 'Mettre en plein écran'}>
            {isFullscreen ? <Minimize2 className='w-3.5 h-3.5' /> : <Maximize2 className='w-3.5 h-3.5' />}
            <span className='hidden md:inline'>{isFullscreen ? 'Quitter plein écran' : 'Plein écran'}</span>
          </button>

          <button type='button' onClick={onExitShare} className='inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cp-accent-btn text-xs font-semibold cursor-pointer'>
            <ArrowLeft className='w-3.5 h-3.5' />
            <span className='hidden sm:inline'>Revenir au chat</span>
          </button>
        </div>
      </header>

      {/* Main Split Area */}
      <div className='flex-1 flex min-h-0 overflow-hidden'>
        {/* Live Read-Only Mission Chat & Tables */}
        <main className='flex-1 overflow-y-auto px-4 sm:px-8 py-6'>
          <div className='max-w-4xl mx-auto space-y-6'>
            {uniqueMessages.length === 0 ? (
              <div className='py-16 text-center space-y-3'>
                <LogoShootingStar size='lg' className='mx-auto' />
                <p className='text-sm font-medium text-[var(--cp-text-primary)]'>Session collaborative prête</p>
                <p className='text-xs text-[var(--cp-text-muted)] max-w-md mx-auto'>Les commandes et tableaux d’audit exécutés par {mission.ownerDisplayName} apparaîtront ici automatiquement en temps réel.</p>
              </div>
            ) : (
              uniqueMessages.map((msg) => {
                const isUser = msg.role === 'user';
                const timeStr = new Date(msg.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
                if (isUser) {
                  const msgAttachments = Array.isArray(msg.metadata?.attachments) ? msg.metadata.attachments : [];
                  return (
                    <div key={msg.id} className='flex flex-col items-end gap-1.5'>
                      {msgAttachments.length > 0 && (
                        <div className='flex flex-wrap justify-end gap-1.5 max-w-xl'>
                          {msgAttachments.map((att, attIdx) => (
                            <span key={att.id || `${msg.id}_att_${attIdx}`} className='inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] text-[11.5px] font-medium max-w-[200px]'>
                              <OfficeFileIcon fileName={att.name} fileType={att.type} size={14} />
                              <span className='truncate'>{att.name}</span>
                            </span>
                          ))}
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
                    <div className='flex-1 min-w-0 rounded-2xl rounded-tl-sm border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)]/50 p-4 sm:p-5'>
                      <MessageRenderer message={msg} isDark={isDark} />
                      <div className='mt-3 pt-2.5 border-t border-[var(--cp-border-subtle)] flex items-center justify-between text-[11px] text-[var(--cp-text-muted)]'>
                        <span>
                          {timeStr}
                          {msg.metadata?.caseName ? ` · ${msg.metadata.caseName}` : ''}
                        </span>
                        <button type='button' onClick={() => void handleCopyMessage(msg)} className='inline-flex items-center gap-1 hover:text-[var(--cp-text-primary)] cursor-pointer'>
                          {copiedMsgId === msg.id ? <Check className='w-3.5 h-3.5 text-emerald-600' /> : <Copy className='w-3.5 h-3.5' />}
                          <span>{copiedMsgId === msg.id ? 'Copié' : 'Copier'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={messagesBottomRef} />
          </div>
        </main>

        {/* Right Live Comments Drawer */}
        {commentsOpen && (
          <aside className='w-full sm:w-88 shrink-0 border-l border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col min-h-0'>
            <div className='px-4 py-3 border-b border-[var(--cp-border-subtle)] flex items-center justify-between gap-2'>
              <div className='flex items-center gap-2'>
                <MessageSquare className='w-4 h-4 text-[var(--cp-accent-bg)]' />
                <span className='text-xs font-semibold'>Commentaires collaboratifs</span>
              </div>
              <span className='text-[11px] text-[var(--cp-text-muted)]'>{mission.comments.length}</span>
            </div>

            <div className='flex-1 overflow-y-auto p-3.5 space-y-2.5'>
              {mission.comments.length === 0 ? (
                <div className='rounded-xl border border-dashed border-[var(--cp-border-subtle)] p-4 text-center text-xs text-[var(--cp-text-muted)]'>Posez vos questions ou annotez les résultats d’audit en direct.</div>
              ) : (
                mission.comments.map((comment) => {
                  const isOwner = comment.authorRole === 'owner';
                  const timeLabel = new Date(comment.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
                  return (
                    <div key={comment.id} className={`rounded-xl border px-3 py-2 text-xs ${isOwner ? 'border-[var(--cp-accent-bg)]/40 bg-[var(--cp-accent-soft-bg)]/40' : 'border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/60'}`}>
                      <div className='flex items-center justify-between gap-2 mb-1'>
                        <span className='font-semibold text-[var(--cp-text-primary)] truncate'>
                          {comment.authorName}
                          {isOwner ? ' (Propriétaire)' : ''}
                        </span>
                        <span className='text-[10px] text-[var(--cp-text-muted)] shrink-0'>{timeLabel}</span>
                      </div>
                      <p className='text-[var(--cp-text-secondary)] whitespace-pre-wrap break-words'>{comment.content}</p>
                    </div>
                  );
                })
              )}
            </div>

            {mission.allowComments ? (
              <form onSubmit={(e) => void handleSubmitComment(e)} className='p-3.5 border-t border-[var(--cp-border-subtle)] space-y-2 bg-[var(--cp-canvas-bg)]/40'>
                {commentError && <div className='text-[11px] text-red-600 dark:text-red-300'>{commentError}</div>}
                <div className='flex items-center gap-1.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2.5 py-1.5'>
                  <User className='w-3.5 h-3.5 text-[var(--cp-text-muted)] shrink-0' />
                  <input type='text' value={authorName} onChange={(e) => setAuthorName(e.target.value)} placeholder='Votre nom / rôle (ex. Manager)' className='flex-1 bg-transparent text-xs text-[var(--cp-text-primary)] focus:outline-none' />
                </div>
                <div className='flex items-center gap-2'>
                  <input type='text' value={commentText} onChange={(e) => setCommentText(e.target.value)} placeholder='Ajouter un commentaire en direct...' className='flex-1 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-3 py-2 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                  <button type='submit' disabled={!commentText.trim() || submittingComment} className='inline-flex items-center justify-center rounded-xl cp-accent-btn p-2 disabled:opacity-45 cursor-pointer' title='Envoyer'>
                    {submittingComment ? <Loader2 className='w-4 h-4 animate-spin' /> : <Send className='w-4 h-4' />}
                  </button>
                </div>
              </form>
            ) : (
              <div className='p-3.5 border-t border-[var(--cp-border-subtle)] text-[11px] text-[var(--cp-text-muted)] text-center'>Mode lecture seule : les commentaires sont désactivés pour ce lien.</div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
};

export default SharedMissionViewer;
