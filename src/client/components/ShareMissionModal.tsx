import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, Eye, Link2, Loader2, MessageSquare, RefreshCw, Send, Share2, ShieldCheck, Trash2, X } from 'lucide-react';
import { shareApi } from '../api';
import type { ClientUser, MissionShareComment, MissionShareSummary, StoredConversation } from '../types';

export interface ShareMissionModalProps {
  isOpen: boolean;
  conversation: StoredConversation | null;
  user: ClientUser;
  onClose: () => void;
  onShareStatusChange?: (conversationId: string, isActive: boolean) => void;
  onPreviewShare?: (shareToken: string) => void;
}

export const ShareMissionModal: React.FC<ShareMissionModalProps> = ({ isOpen, conversation, user, onClose, onShareStatusChange, onPreviewShare }) => {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [sendingComment, setSendingComment] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [share, setShare] = useState<MissionShareSummary | null>(null);
  const [comments, setComments] = useState<MissionShareComment[]>([]);
  const [titleInput, setTitleInput] = useState('');
  const [allowComments, setAllowComments] = useState(true);
  const [replyText, setReplyText] = useState('');
  const [copied, setCopied] = useState(false);
  const [streamConnected, setStreamConnected] = useState(false);

  const eventSourceRef = useRef<EventSource | null>(null);
  const onShareStatusChangeRef = useRef(onShareStatusChange);
  onShareStatusChangeRef.current = onShareStatusChange;

  const conversationId = conversation?.id ?? null;
  const conversationName = conversation?.name ?? '';

  const shareUrl = useMemo(() => {
    if (!share?.shareToken) return '';
    return `${window.location.origin}/?share=${encodeURIComponent(share.shareToken)}`;
  }, [share?.shareToken]);

  const loadShareState = useCallback(
    async (silent = false) => {
      if (!conversationId) return;
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const res = await shareApi.getConversationShare(conversationId);
        const nextShare = res.share;
        const nextComments = Array.isArray(res.comments) ? res.comments : [];
        setShare(nextShare);
        setComments(nextComments);
        if (!silent) {
          if (nextShare) {
            setTitleInput(nextShare.title || conversationName || 'Mission E-audit partagée');
            setAllowComments(nextShare.allowComments);
          } else {
            setTitleInput(conversationName || 'Mission E-audit partagée');
            setAllowComments(true);
          }
        }
        onShareStatusChangeRef.current?.(conversationId, Boolean(nextShare?.isActive));
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : 'Impossible de charger les paramètres de partage.');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [conversationId, conversationName]
  );

  const loadShareStateRef = useRef(loadShareState);
  loadShareStateRef.current = loadShareState;

  useEffect(() => {
    if (!isOpen || !conversationId) {
      setLoading(false);
      return;
    }
    setError(null);
    setTitleInput(conversationName || 'Mission E-audit partagée');
    void loadShareStateRef.current(false);
  }, [isOpen, conversationId]);

  // Real-time SSE listener for incoming collaborator comments + 8s fallback sync
  useEffect(() => {
    if (!isOpen || !conversationId || !share?.isActive) {
      setStreamConnected(false);
      return;
    }

    const streamUrl = `/api/conversations/${encodeURIComponent(conversationId)}/share/stream`;
    let es: EventSource | null = null;
    try {
      es = new EventSource(streamUrl, { withCredentials: true });
      eventSourceRef.current = es;

      es.addEventListener('connected', () => {
        setStreamConnected(true);
      });

      es.addEventListener('comment:created', (evt) => {
        try {
          const payload = JSON.parse((evt as MessageEvent).data) as { comment?: MissionShareComment };
          const incoming = payload.comment;
          if (!incoming) return;
          setComments((prev) => (prev.some((c) => c.id === incoming.id) ? prev : [...prev, incoming]));
        } catch {
          // ignore malformed event
        }
      });

      es.addEventListener('share:revoked', () => {
        setShare(null);
        setComments([]);
        onShareStatusChangeRef.current?.(conversationId, false);
      });

      es.onerror = () => {
        setStreamConnected(false);
      };
    } catch {
      setStreamConnected(false);
    }

    const fallbackPoll = window.setInterval(() => {
      void loadShareStateRef.current(true);
    }, 8000);

    return () => {
      window.clearInterval(fallbackPoll);
      if (es) {
        es.close();
      }
      eventSourceRef.current = null;
      setStreamConnected(false);
    };
  }, [isOpen, conversationId, share?.isActive]);

  if (!isOpen || !conversation) return null;

  const handleActivateOrUpdate = async (rotateToken = false) => {
    setSaving(true);
    setError(null);
    try {
      const res = await shareApi.createOrUpdateConversationShare(conversation.id, {
        title: titleInput.trim() || conversation.name,
        allowComments,
        rotateToken,
      });
      setShare(res.share);
      setComments(Array.isArray(res.comments) ? res.comments : []);
      onShareStatusChangeRef.current?.(conversation.id, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la création du lien de partage.');
    } finally {
      setSaving(false);
    }
  };

  const handleRevoke = async () => {
    setRevoking(true);
    setError(null);
    try {
      await shareApi.revokeConversationShare(conversation.id);
      setShare(null);
      setComments([]);
      onShareStatusChangeRef.current?.(conversation.id, false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de révoquer le partage.');
    } finally {
      setRevoking(false);
    }
  };

  const handleCopyUrl = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Copie automatique refusée par le navigateur. Sélectionnez le lien manuellement.');
    }
  };

  const handleOpenPreview = () => {
    if (!share?.shareToken) return;
    if (onPreviewShare) {
      onClose();
      onPreviewShare(share.shareToken);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = replyText.trim();
    if (!content || !share?.isActive) return;
    setSendingComment(true);
    setError(null);
    try {
      const res = await shareApi.postOwnerComment(conversation.id, { content });
      setComments((prev) => (prev.some((c) => c.id === res.comment.id) ? prev : [...prev, res.comment]));
      setReplyText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’envoi de votre réponse.');
    } finally {
      setSendingComment(false);
    }
  };

  const ownerDisplay = `${user.prenom || ''} ${user.nom || ''}`.trim() || user.username;

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-3 sm:p-5' role='dialog' aria-modal='true' aria-label='Partage collaboratif en direct'>
      <div className='w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] shadow-2xl overflow-hidden text-[var(--cp-text-primary)]'>
        {/* Header */}
        <div className='px-5 py-4 border-b border-[var(--cp-border-subtle)] flex items-center justify-between gap-3 bg-[var(--cp-canvas-bg)]/50 shrink-0'>
          <div className='flex items-center gap-2.5 min-w-0'>
            <div className='w-9 h-9 rounded-xl bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-bg)] flex items-center justify-center shrink-0'>
              <Share2 className='w-4 h-4' />
            </div>
            <div className='min-w-0'>
              <h2 className='text-sm sm:text-base font-semibold truncate'>Partage collaboratif en direct</h2>
              <p className='text-[11px] text-[var(--cp-text-muted)] truncate'>
                Mission : {conversation.name} · Propriétaire : {ownerDisplay}
              </p>
            </div>
          </div>

          <button type='button' onClick={onClose} className='p-1.5 rounded-lg text-[var(--cp-text-secondary)] hover:bg-[var(--cp-sidebar-hover)] hover:text-[var(--cp-text-primary)] cursor-pointer' aria-label='Fermer'>
            <X className='w-4 h-4' />
          </button>
        </div>

        {/* Body */}
        <div className='flex-1 overflow-y-auto p-5 space-y-5'>
          {error && <div className='rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-300'>{error}</div>}

          {loading ? (
            <div className='py-12 flex flex-col items-center justify-center gap-2 text-xs text-[var(--cp-text-muted)]'>
              <Loader2 className='w-5 h-5 animate-spin text-[var(--cp-accent-bg)]' />
              <span>Chargement des paramètres de partage...</span>
            </div>
          ) : (
            <>
              {/* Configuration Form */}
              <div className='rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/50 p-4 space-y-3.5'>
                <div>
                  <label className='block text-[11px] font-medium text-[var(--cp-text-secondary)] mb-1'>Titre affiché aux collaborateurs</label>
                  <input type='text' value={titleInput} onChange={(e) => setTitleInput(e.target.value)} placeholder='Ex. : Revue Audit Achats & Fournisseurs' className='w-full rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-3 py-2 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                </div>

                <label className='flex items-center justify-between gap-3 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-3.5 py-2.5 cursor-pointer'>
                  <div className='min-w-0'>
                    <div className='text-xs font-medium text-[var(--cp-text-primary)]'>Autoriser les commentaires collaborateurs</div>
                    <div className='text-[11px] text-[var(--cp-text-muted)]'>Les managers et clients peuvent annoter et poser des questions en direct pendant votre démonstration.</div>
                  </div>
                  <input type='checkbox' checked={allowComments} onChange={(e) => setAllowComments(e.target.checked)} className='w-4 h-4 accent-[var(--cp-accent-bg)] shrink-0 cursor-pointer' />
                </label>

                <div className='flex flex-wrap items-center justify-between gap-2 pt-1'>
                  <span className='inline-flex items-center gap-1.5 text-[11px] text-[var(--cp-text-muted)]'>
                    <ShieldCheck className='w-3.5 h-3.5 text-emerald-600' />
                    <span>Synchronisation temps réel sans partage d’écran ni export fichier</span>
                  </span>

                  <button type='button' disabled={saving} onClick={() => void handleActivateOrUpdate(false)} className='inline-flex items-center gap-1.5 rounded-xl cp-accent-btn px-4 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer'>
                    {saving ? <Loader2 className='w-3.5 h-3.5 animate-spin' /> : <Link2 className='w-3.5 h-3.5' />}
                    <span>{share?.isActive ? 'Mettre à jour les options' : 'Générer un lien de partage en direct'}</span>
                  </button>
                </div>
              </div>

              {/* Active Share Link Box */}
              {share?.isActive && (
                <div className='rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-3'>
                  <div className='flex flex-wrap items-center justify-between gap-2'>
                    <div className='flex items-center gap-2'>
                      <span className='w-2 h-2 rounded-full bg-emerald-500 animate-pulse' />
                      <span className='text-xs font-semibold text-emerald-700 dark:text-emerald-300'>Lien collaboratif actif {streamConnected ? '· Flux direct connecté' : ''}</span>
                    </div>

                    <div className='flex items-center gap-1.5'>
                      <button type='button' disabled={saving} onClick={() => void handleActivateOrUpdate(true)} className='inline-flex items-center gap-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] cursor-pointer' title='Invalider l’ancien lien et en créer un nouveau'>
                        <RefreshCw className='w-3 h-3' />
                        <span>Régénérer</span>
                      </button>
                      <button type='button' disabled={revoking} onClick={() => void handleRevoke()} className='inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-[11px] font-medium text-red-600 dark:text-red-300 hover:bg-red-500/20 cursor-pointer' title='Couper immédiatement l’accès au lien'>
                        <Trash2 className='w-3 h-3' />
                        <span>Révoquer</span>
                      </button>
                    </div>
                  </div>

                  <div className='flex flex-wrap items-center gap-2'>
                    <input type='text' readOnly value={shareUrl} onFocus={(e) => e.target.select()} className='flex-1 min-w-[180px] rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-3 py-2 font-mono text-[11px] text-[var(--cp-text-primary)] focus:outline-none' />
                    <button type='button' onClick={() => void handleCopyUrl()} className='inline-flex items-center gap-1.5 rounded-xl cp-accent-btn px-3.5 py-2 text-xs font-semibold cursor-pointer shrink-0'>
                      {copied ? <Check className='w-3.5 h-3.5' /> : <Copy className='w-3.5 h-3.5' />}
                      <span>{copied ? 'Copié' : 'Copier'}</span>
                    </button>
                    {onPreviewShare && (
                      <button type='button' onClick={handleOpenPreview} className='inline-flex items-center gap-1.5 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-3 py-2 text-xs font-medium text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer shrink-0' title='Ouvrir la vue collaborateur directement'>
                        <Eye className='w-3.5 h-3.5' />
                        <span>Aperçu</span>
                      </button>
                    )}
                    <a href={shareUrl} target='_blank' rel='noopener noreferrer' className='inline-flex items-center gap-1 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-3 py-2 text-xs font-medium text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] shrink-0' title='Ouvrir la vue collaborateur dans un nouvel onglet'>
                      <ExternalLink className='w-3.5 h-3.5' />
                    </a>
                  </div>

                  <p className='text-[11px] text-[var(--cp-text-muted)]'>Toute nouvelle commande exécutée ou modification de tableau dans ce chat apparaît instantanément chez les personnes disposant de ce lien.</p>
                </div>
              )}

              {/* Live Comments Thread */}
              {share?.isActive && (
                <div className='rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/40 overflow-hidden'>
                  <div className='px-4 py-2.5 border-b border-[var(--cp-border-subtle)] flex items-center justify-between gap-2 bg-[var(--cp-surface-bg)]'>
                    <span className='inline-flex items-center gap-1.5 text-xs font-semibold'>
                      <MessageSquare className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' />
                      <span>Commentaires en direct ({comments.length})</span>
                    </span>
                  </div>

                  <div className='max-h-56 overflow-y-auto p-3.5 space-y-2.5'>
                    {comments.length === 0 ? (
                      <p className='text-xs text-[var(--cp-text-muted)] text-center py-4'>Aucun commentaire pour le moment. Partagez le lien pour recevoir des retours en direct.</p>
                    ) : (
                      comments.map((comment) => {
                        const isOwner = comment.authorRole === 'owner';
                        const timeLabel = new Date(comment.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
                        return (
                          <div key={comment.id} className={`rounded-xl border px-3 py-2 text-xs ${isOwner ? 'border-[var(--cp-accent-bg)]/40 bg-[var(--cp-accent-soft-bg)]/40 ml-6' : 'border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] mr-6'}`}>
                            <div className='flex items-center justify-between gap-2 mb-1'>
                              <span className='font-semibold text-[var(--cp-text-primary)]'>
                                {comment.authorName}
                                {isOwner ? ' (Propriétaire)' : ''}
                              </span>
                              <span className='text-[10.5px] text-[var(--cp-text-muted)]'>{timeLabel}</span>
                            </div>
                            <p className='text-[var(--cp-text-secondary)] whitespace-pre-wrap break-words'>{comment.content}</p>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <form onSubmit={(e) => void handleSendReply(e)} className='p-3 border-t border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex items-center gap-2'>
                    <input type='text' value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder='Répondre aux collaborateurs en direct...' className='flex-1 rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-xs text-[var(--cp-text-primary)] focus:outline-none focus:border-[var(--cp-accent-bg)]' />
                    <button type='submit' disabled={!replyText.trim() || sendingComment} className='inline-flex items-center gap-1 rounded-xl cp-accent-btn px-3 py-1.5 text-xs font-semibold disabled:opacity-45 cursor-pointer'>
                      {sendingComment ? <Loader2 className='w-3.5 h-3.5 animate-spin' /> : <Send className='w-3.5 h-3.5' />}
                      <span>Envoyer</span>
                    </button>
                  </form>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default ShareMissionModal;
