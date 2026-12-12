import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownToLine, ArrowLeft, Check, ChevronsDownUp, ChevronsUpDown, Copy, Loader2, MessageSquare, Paperclip, Send, Sparkles, Trash2, X } from 'lucide-react';
import { n8nApi } from '../api';
import type { ClaraAttachmentPayload, EvaluatedSoftwareSecurity, StoredMessage } from '../types';
import type { ClientSessionConfig } from '../types/workflow';
import type { GeneratedCommand } from '../utils/commandGenerator';
import { initializeScreenMode } from '../utils/screenManager';
import type { Case53AccordionPayload } from './Case53AccordionRenderer';
import DemarrerMenu from './DemarrerMenu';
import ExecutionMarkdownMessage from './ExecutionMarkdownMessage';
import LogoShootingStar from './LogoShootingStar';
import ScreenSelector from './ScreenSelector';

export interface ExecutionChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  metadata?: StoredMessage['metadata'];
}

export interface CommandExecutionViewProps {
  commands: GeneratedCommand[];
  n8nBaseUrl?: string;
  isDark: boolean;
  softwareAccess?: Record<string, EvaluatedSoftwareSecurity>;
  isAdmin?: boolean;
  userId?: string;
  userSession?: ClientSessionConfig;
  onBackToCommands: () => void;
  onCollectedCommands?: (commands: GeneratedCommand[]) => void;
}

function formatClock(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function parseCase53CollectedCommands(content: string): GeneratedCommand[] | null {
  if (!content.startsWith('__CASE53_ACCORDION__')) return null;
  try {
    const payload = JSON.parse(content.slice('__CASE53_ACCORDION__'.length)) as Case53AccordionPayload;
    if (!payload || !Array.isArray(payload.sections) || payload.sections.length === 0) return null;
    return payload.sections
      .map((sec, idx): GeneratedCommand | null => {
        const text = (sec.commandText || sec.content || '').trim();
        if (!text) return null;
        return {
          stepId: sec.source === 'Data_documents_entrants' ? `case53_doc_${idx + 1}` : `case53_step_${sec.commandeNo ?? idx + 1}`,
          title: sec.etapeName || sec.title || `Command ${idx + 1}`,
          commandText: text,
          rationale: [sec.phase, sec.processus, sec.norme].filter(Boolean).join(' · ') || undefined,
          source: sec.source,
          phase: sec.phase,
          processus: sec.processus,
        };
      })
      .filter((item): item is GeneratedCommand => item !== null);
  } catch {
    return null;
  }
}

export const CommandExecutionView: React.FC<CommandExecutionViewProps> = ({ commands, n8nBaseUrl, isDark, softwareAccess, isAdmin, userId, userSession, onBackToCommands, onCollectedCommands }) => {
  const [messages, setMessages] = useState<ExecutionChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<ClaraAttachmentPayload[]>([]);
  const [sending, setSending] = useState(false);
  const [copiedCmdIdx, setCopiedCmdIdx] = useState<number | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [collectedCase53Commands, setCollectedCase53Commands] = useState<GeneratedCommand[] | null>(null);
  const [showInitialCommands, setShowInitialCommands] = useState(false);
  const [openCmdMap, setOpenCmdMap] = useState<Record<number, boolean>>({ 0: true });

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const displayedCommands = useMemo(() => {
    if (collectedCase53Commands && collectedCase53Commands.length > 0 && !showInitialCommands) {
      return collectedCase53Commands;
    }
    return commands;
  }, [collectedCase53Commands, commands, showInitialCommands]);

  const allAccordionOpen = displayedCommands.length > 0 && displayedCommands.every((_, idx) => Boolean(openCmdMap[idx]));

  useEffect(() => {
    initializeScreenMode();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  useEffect(() => {
    setOpenCmdMap(displayedCommands.length > 0 ? { 0: true } : {});
  }, [displayedCommands.length, showInitialCommands]);

  const toggleCmdAccordion = useCallback((idx: number) => {
    setOpenCmdMap((prev) => ({ ...prev, [idx]: !prev[idx] }));
  }, []);

  const toggleAllCmdAccordions = useCallback(() => {
    const nextState = !allAccordionOpen;
    const next: Record<number, boolean> = {};
    displayedCommands.forEach((_, idx) => {
      next[idx] = nextState;
    });
    setOpenCmdMap(next);
  }, [allAccordionOpen, displayedCommands]);

  const handleInsertCommand = useCallback((command: string, attachedDocuments?: ClaraAttachmentPayload[]) => {
    setInput((prev) => (prev.trim() ? `${prev.trim()}\n${command}` : command));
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
    window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 30);
  }, []);

  const handleCopyCommand = async (cmd: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmdIdx(idx);
      window.setTimeout(() => setCopiedCmdIdx(null), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyMessage = async (msg: ExecutionChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedMsgId(msg.id);
      window.setTimeout(() => setCopiedMsgId(null), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleUpdateMessageContent = useCallback((messageId: string, nextContent: string) => {
    setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, content: nextContent } : m)));
  }, []);

  const executePrompt = useCallback(
    async (effectiveText: string, outgoingAttachments?: ClaraAttachmentPayload[]) => {
      if ((!effectiveText.trim() && (!outgoingAttachments || outgoingAttachments.length === 0)) || sending) return;

      const userMsg: ExecutionChatMessage = {
        id: `usr_${Date.now()}`,
        role: 'user',
        content: effectiveText,
        createdAt: Date.now(),
        metadata: outgoingAttachments ? { attachments: outgoingAttachments } : undefined,
      };

      setMessages((prev) => [...prev, userMsg]);
      setSending(true);

      try {
        const data = await n8nApi.executeCommand({
          message: effectiveText,
          baseUrl: n8nBaseUrl,
          attachments: outgoingAttachments,
        });

        if (!data.ok) {
          throw new Error('Erreur lors de l’exécution du workflow n8n.');
        }

        const responseContent = data.content || 'Aucune donnée renvoyée par n8n.';
        const assistantMsg: ExecutionChatMessage = {
          id: `ast_${Date.now()}`,
          role: 'assistant',
          content: responseContent,
          createdAt: Date.now(),
          metadata: data.metadata,
        };
        setMessages((prev) => [...prev, assistantMsg]);

        const collected = parseCase53CollectedCommands(responseContent);
        if (collected && collected.length > 0) {
          setCollectedCase53Commands(collected);
          setShowInitialCommands(false);
          setOpenCmdMap({ 0: true });
          onCollectedCommands?.(collected);
        }

        window.setTimeout(() => {
          window.dispatchEvent(new Event('claraverse:sync:ready'));
        }, 120);
      } catch (err) {
        const detail = err instanceof Error ? err.message : 'Erreur lors de l’exécution n8n';
        setMessages((prev) => [
          ...prev,
          {
            id: `err_${Date.now()}`,
            role: 'assistant',
            content: `⚠️ **Erreur d'exécution :** ${detail}`,
            createdAt: Date.now(),
            metadata: { format: 'error' },
          },
        ]);
      } finally {
        setSending(false);
      }
    },
    [n8nBaseUrl, onCollectedCommands, sending]
  );

  const handleSend = async () => {
    const text = input.trim();
    if ((!text && attachments.length === 0) || sending) return;

    const outgoingAttachments = attachments.length > 0 ? attachments : undefined;
    const effectiveText = text || `Analyse des documents joints (${outgoingAttachments?.map((a) => a.name).join(', ') || 'document'})`;

    setInput('');
    setAttachments([]);
    await executePrompt(effectiveText, outgoingAttachments);
  };

  const handleGenerateViaRoute53 = async () => {
    if (commands.length === 0 || sending) return;
    const combinedPrompt = commands.map((cmd, idx) => `### Commande ${idx + 1} (${cmd.title})\n${cmd.commandText}`).join('\n\n');
    const promptWithTrigger = /workflow\s+command\s+builder/i.test(combinedPrompt) ? combinedPrompt : `${combinedPrompt}\n[Workflow command builder] = Activate`;
    await executePrompt(promptWithTrigger);
  };

  const isShowingCase53Collected = Boolean(collectedCase53Commands && collectedCase53Commands.length > 0 && !showInitialCommands);

  return (
    <div className='flex flex-1 min-h-0 flex-col gap-3 lg:flex-row'>
      {/* PARTIE 1 (1/4 de l'écran) : Accordéon étroit Commandes à exécuter (Command 1..N + Copier/Coller) */}
      <aside className='flex w-full shrink-0 flex-col rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] lg:w-1/4 lg:min-w-[270px] lg:max-w-[360px] min-h-[240px] max-h-[360px] lg:max-h-none overflow-hidden'>
        <div className='flex items-center justify-between gap-2 border-b border-[var(--cp-border-subtle)] px-3.5 py-2.5 shrink-0'>
          <div className='min-w-0'>
            <h2 className='text-sm font-semibold text-[var(--cp-text-primary)] truncate'>Commandes à exécuter</h2>
            <p className='text-[11px] text-[var(--cp-text-muted)] truncate'>{isShowingCase53Collected ? `Route 53 · ${displayedCommands.length} commande(s) générée(s)` : 'Copiez ou collez dans la zone de chat'}</p>
          </div>
          <div className='flex items-center gap-1 shrink-0'>
            {displayedCommands.length > 1 && (
              <button type='button' onClick={toggleAllCmdAccordions} title={allAccordionOpen ? 'Tout replier' : 'Tout déplier'} className='inline-flex items-center justify-center rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] p-1.5 text-[var(--cp-text-secondary)] transition-colors hover:bg-[var(--cp-sidebar-hover)] hover:text-[var(--cp-text-primary)] cursor-pointer'>
                {allAccordionOpen ? <ChevronsDownUp className='h-3.5 w-3.5' /> : <ChevronsUpDown className='h-3.5 w-3.5' />}
              </button>
            )}
            <button type='button' onClick={onBackToCommands} className='inline-flex items-center gap-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-2 py-1 text-[11px] font-medium text-[var(--cp-text-primary)] transition-colors hover:bg-[var(--cp-sidebar-hover)] cursor-pointer shrink-0 whitespace-nowrap'>
              <ArrowLeft className='h-3 w-3' />
              <span>Retour</span>
            </button>
          </div>
        </div>

        {/* Barre compacte Route 53 (génération directe / bascule initiales <-> Route 53) */}
        {(commands.length > 0 || (collectedCase53Commands && collectedCase53Commands.length > 0)) && (
          <div className='flex flex-wrap items-center justify-between gap-1.5 border-b border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/60 px-3 py-1.5 shrink-0'>
            <button type='button' disabled={sending || commands.length === 0} onClick={() => void handleGenerateViaRoute53()} title='Envoyer les commandes onboarding vers Route 53 (Workflow command builder)' className='inline-flex items-center gap-1 rounded-md cp-accent-btn px-2.5 py-1 text-[11px] font-semibold disabled:opacity-45 cursor-pointer whitespace-nowrap'>
              <Sparkles className='h-3 w-3' />
              <span>Collecter (Route 53)</span>
            </button>
            {collectedCase53Commands && collectedCase53Commands.length > 0 && (
              <button type='button' onClick={() => setShowInitialCommands((v) => !v)} className='rounded-md border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2 py-1 text-[10.5px] font-medium text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)] cursor-pointer whitespace-nowrap'>
                {showInitialCommands ? `Voir Route 53 (${collectedCase53Commands.length})` : `Voir initiales (${commands.length})`}
              </button>
            )}
          </div>
        )}

        <div className='flex-1 overflow-y-auto p-2.5'>
          {displayedCommands.length === 0 ? (
            <div className='rounded-xl border border-dashed border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] p-4 text-center text-xs text-[var(--cp-text-muted)]'>Aucune commande générée pour l’instant. Retournez à l’onboarding ou utilisez le bouton Démarrer ci-dessous.</div>
          ) : (
            <div
              className='execution-commands-accordion'
              style={{
                borderRadius: '8px',
                border: `1px solid ${isDark ? '#334155' : '#cbd5e1'}`,
                overflow: 'hidden',
                boxShadow: isDark ? '0 2px 10px rgba(0,0,0,0.3)' : '0 2px 10px rgba(0,0,0,0.06)',
              }}
            >
              {displayedCommands.map((step, idx) => {
                const isOpen = Boolean(openCmdMap[idx]);
                const isFirst = idx === 0;
                const isLast = idx === displayedCommands.length - 1;
                const commandLabel = `Command ${idx + 1}`;
                const activeGradient = 'linear-gradient(135deg, #800020 0%, #a31535 100%)';

                return (
                  <div key={`${step.stepId}-${idx}`} data-execution-cmd-index={idx + 1}>
                    {/* Accordion Header (Case 50 / Case 52 narrow style) */}
                    <div
                      style={{
                        background: isOpen ? activeGradient : isDark ? '#1e293b' : '#f8fafc',
                        color: isOpen ? '#ffffff' : isDark ? '#e2e8f0' : '#800020',
                        borderTop: isFirst ? 'none' : `1px solid ${isDark ? '#334155' : '#cbd5e1'}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '4px',
                        borderRadius: isFirst ? '8px 8px 0 0' : isLast && !isOpen ? '0 0 8px 8px' : '0',
                      }}
                    >
                      <button
                        type='button'
                        onClick={() => toggleCmdAccordion(idx)}
                        aria-expanded={isOpen}
                        style={{
                          background: 'transparent',
                          color: 'inherit',
                          cursor: 'pointer',
                          padding: '9px 6px 9px 11px',
                          flex: 1,
                          minWidth: 0,
                          textAlign: 'left',
                          border: 'none',
                          outline: 'none',
                        }}
                      >
                        <div className='flex items-center gap-1.5 min-w-0'>
                          <span className='text-[12.5px] font-bold leading-tight shrink-0'>{commandLabel}</span>
                          {step.source === 'Data_documents_entrants' && (
                            <span
                              className='rounded px-1 py-0.5 text-[9.5px] font-semibold shrink-0'
                              style={{
                                background: isOpen ? 'rgba(255,255,255,0.2)' : isDark ? '#334155' : '#f1e5e8',
                                color: isOpen ? '#ffffff' : isDark ? '#fda4af' : '#800020',
                              }}
                            >
                              Doc
                            </span>
                          )}
                        </div>
                        <div
                          className='truncate text-[10.5px] font-normal mt-0.5'
                          style={{
                            color: isOpen ? 'rgba(255,255,255,0.85)' : isDark ? '#94a3b8' : '#475569',
                          }}
                          title={step.title}
                        >
                          {step.title}
                        </div>
                      </button>

                      {/* Boutons Copier / Coller conservés sur chaque section + icône +/- */}
                      <div className='flex items-center gap-1 pr-2 shrink-0'>
                        <button
                          type='button'
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleCopyCommand(step.commandText, idx);
                          }}
                          title='Copier la commande'
                          className={`inline-flex items-center gap-0.5 rounded px-1.5 py-1 text-[10.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${isOpen ? 'bg-white/15 text-white hover:bg-white/25' : isDark ? 'bg-slate-800 text-slate-200 hover:bg-slate-700' : 'bg-white text-[#800020] border border-[#cbd5e1] hover:bg-slate-100'}`}
                        >
                          {copiedCmdIdx === idx ? <Check className='h-3 w-3 text-emerald-400' /> : <Copy className='h-3 w-3' />}
                          <span>{copiedCmdIdx === idx ? 'Copié' : 'Copier'}</span>
                        </button>
                        <button
                          type='button'
                          onClick={(e) => {
                            e.stopPropagation();
                            handleInsertCommand(step.commandText);
                          }}
                          title='Coller directement dans la zone de saisie du chat'
                          className={`inline-flex items-center gap-0.5 rounded px-1.5 py-1 text-[10.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${isOpen ? 'bg-white text-[#800020] hover:bg-white/90' : 'bg-[#800020] text-white hover:bg-[#a31535]'}`}
                        >
                          <ArrowDownToLine className='h-3 w-3' />
                          <span>Coller</span>
                        </button>
                        <button
                          type='button'
                          onClick={() => toggleCmdAccordion(idx)}
                          aria-label={isOpen ? 'Replier' : 'Déplier'}
                          style={{
                            background: 'transparent',
                            color: 'inherit',
                            border: 'none',
                            cursor: 'pointer',
                            fontSize: '16px',
                            lineHeight: 1,
                            minWidth: '16px',
                            padding: '2px',
                            textAlign: 'center',
                          }}
                        >
                          {isOpen ? '−' : '+'}
                        </button>
                      </div>
                    </div>

                    {/* Accordion Body */}
                    {isOpen && (
                      <div
                        style={{
                          background: isDark ? '#0f172a' : '#ffffff',
                          borderRadius: isLast ? '0 0 8px 8px' : '0',
                          borderTop: `1px solid ${isDark ? '#334155' : '#e2e8f0'}`,
                        }}
                      >
                        <pre className='max-h-56 overflow-y-auto px-3 py-2.5 font-mono text-[11px] leading-relaxed text-[var(--cp-text-primary)] whitespace-pre-wrap break-words'>{step.commandText}</pre>
                        {step.rationale && <div className='border-t border-[var(--cp-border-subtle)]/70 px-3 py-1.5 text-[10.5px] leading-snug text-[var(--cp-text-muted)]'>{step.rationale}</div>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>

      {/* COLONNE PRINCIPALE (3/4 restants = Partie 3 Tables/Chat 2/4 + Partie 2 Zone de saisie 1/4) */}
      <div className='flex min-w-0 min-h-0 flex-1 flex-col gap-3'>
        {/* PARTIE 3 (2/4 de l'écran) : Fil de discussion & Tables générées (Formatage data Types 1-5) */}
        <section className='flex min-h-[300px] flex-1 flex-col rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] overflow-hidden'>
          <div className='flex flex-wrap items-center justify-between gap-2 border-b border-[var(--cp-border-subtle)] px-4 py-2.5 shrink-0'>
            <div className='flex items-center gap-2 min-w-0'>
              <MessageSquare className='h-4 w-4 shrink-0 text-[var(--cp-accent-bg)]' />
              <h2 className='text-sm font-semibold text-[var(--cp-text-primary)] truncate'>Simulation du chat E-audit &amp; Tables générées</h2>
            </div>

            <div className='flex items-center gap-2 shrink-0'>
              <ScreenSelector showLabel={false} />
              {messages.length > 0 && (
                <button type='button' onClick={() => setMessages([])} title='Vider le fil du chat' className='inline-flex items-center gap-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--cp-text-secondary)] transition-colors hover:bg-[var(--cp-sidebar-hover)] hover:text-red-600 cursor-pointer whitespace-nowrap'>
                  <Trash2 className='h-3.5 w-3.5' />
                  <span>Effacer</span>
                </button>
              )}
            </div>
          </div>

          <div className='flex-1 overflow-y-auto px-4 py-4 sm:px-6 bg-[var(--cp-canvas-bg)]'>
            <div data-widescreen-target='container' className='mx-auto max-w-4xl space-y-5'>
              {messages.length === 0 ? (
                <div className='flex flex-col items-center justify-center py-12 text-center'>
                  <LogoShootingStar size='lg' />
                  <h3 className='mt-4 text-base font-semibold text-[var(--cp-text-primary)]'>Prêt pour l’exécution de vos commandes</h3>
                  <p className='mt-1.5 max-w-md text-xs leading-relaxed text-[var(--cp-text-muted)]'>
                    Cliquez sur <strong>Coller</strong> dans le panneau de gauche ou utilisez le menu <strong>Démarrer</strong> ci-dessous pour générer vos tableaux structurés (Types 1 à 5). Faites un <strong>clic droit</strong> sur n’importe quelle table générée pour modifier cellules, lignes ou colonnes, importer ou exporter.
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  if (msg.role === 'user') {
                    return (
                      <div key={msg.id} className='flex justify-end'>
                        <div
                          className='max-w-xl rounded-2xl rounded-tr-sm border px-4 py-3 font-mono text-xs leading-relaxed whitespace-pre-wrap shadow-xs'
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
                    <div key={msg.id} data-execution-msg-id={msg.id} className='flex items-start gap-3'>
                      <LogoShootingStar size='sm' className='mt-1' />
                      <div data-widescreen-target='bubble' className='min-w-0 flex-1'>
                        <div data-widescreen-target='bubble-inner' className='rounded-2xl rounded-tl-sm border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-4 py-3.5'>
                          <ExecutionMarkdownMessage messageId={msg.id} content={msg.content} isDark={isDark} metadata={msg.metadata} userSession={userSession} onUpdateMessageContent={handleUpdateMessageContent} onSendMessageToChat={handleInsertCommand} />

                          <div className='mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--cp-border-subtle)] pt-2 text-[11px] text-[var(--cp-text-muted)]'>
                            <span className='font-mono tabular-nums'>
                              {formatClock(msg.createdAt)}
                              {msg.metadata?.caseName ? ` · ${msg.metadata.caseName}` : ''}
                              {msg.metadata?.routeKey ? ` (${msg.metadata.routeKey})` : ''}
                            </span>
                            <button type='button' onClick={() => void handleCopyMessage(msg)} className='inline-flex items-center gap-1 hover:text-[var(--cp-text-primary)] cursor-pointer transition-colors'>
                              {copiedMsgId === msg.id ? (
                                <>
                                  <Check className='h-3.5 w-3.5 text-emerald-600' />
                                  <span>Copié</span>
                                </>
                              ) : (
                                <>
                                  <Copy className='h-3.5 w-3.5' />
                                  <span>Copier brut</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}

              {sending && (
                <div className='flex items-start gap-3'>
                  <LogoShootingStar size='sm' className='mt-1' />
                  <div className='inline-flex items-center gap-2.5 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-4 py-3 text-xs text-[var(--cp-text-secondary)]'>
                    <Loader2 className='h-4 w-4 animate-spin text-[var(--cp-accent-bg)]' />
                    <span>Exécution du workflow n8n en cours…</span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          </div>
        </section>

        {/* PARTIE 2 (1/4 de l'écran) : Zone de saisie du chat + Bouton Menu Démarrer (NEVER overflow-hidden) */}
        <section className='shrink-0 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-3.5 shadow-xs'>
          {attachments.length > 0 && (
            <div className='mb-2 flex flex-wrap gap-1.5'>
              {attachments.map((att, idx) => (
                <span key={`${att.id || att.name}-${idx}`} className='inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300'>
                  <Paperclip className='h-3 w-3 shrink-0' />
                  <span className='max-w-[180px] truncate'>{att.name}</span>
                  <button type='button' onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))} className='ml-0.5 rounded hover:bg-red-500/20 hover:text-red-500 cursor-pointer p-0.5' title='Retirer ce document'>
                    <X className='h-3 w-3' />
                  </button>
                </span>
              ))}
            </div>
          )}
          <textarea
            ref={textareaRef}
            rows={3}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            placeholder='Saisissez votre commande d’audit ou sélectionnez via Démarrer... (Entrée pour envoyer)'
            className='w-full resize-none bg-transparent text-sm text-[var(--cp-text-primary)] placeholder:text-[var(--cp-text-muted)] focus:outline-none'
          />
          <div className='mt-2 flex items-center justify-between gap-3 border-t border-[var(--cp-border-subtle)] pt-2.5'>
            <div className='flex items-center gap-2'>
              <DemarrerMenu onInsertCommand={handleInsertCommand} disabled={sending} softwareAccess={softwareAccess} isAdmin={isAdmin} userId={userId} />
            </div>
            <button type='button' disabled={(!input.trim() && attachments.length === 0) || sending} onClick={() => void handleSend()} className='inline-flex items-center gap-1.5 rounded-xl cp-accent-btn px-4 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer whitespace-nowrap'>
              <Send className='h-3.5 w-3.5' />
              <span>Envoyer</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};

export default CommandExecutionView;
