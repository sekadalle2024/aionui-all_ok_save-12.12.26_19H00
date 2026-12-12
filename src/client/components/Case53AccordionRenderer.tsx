import React, { useState } from 'react';
import { ArrowDownToLine, Check, ChevronsDownUp, ChevronsUpDown, Copy } from 'lucide-react';
import type { ClientSessionConfig } from '../types/workflow';
import { Case52SectionContent, type Case52Section } from './Case52AccordionRenderer';

export interface Case53Section extends Case52Section {
  commandText: string;
  nature?: string;
}

export interface Case53AccordionPayload {
  title?: string;
  sections: Case53Section[];
}

interface Case53AccordionRendererProps {
  data: Case53AccordionPayload;
  isDark?: boolean;
  messageId: string;
  userSession?: ClientSessionConfig;
  onSaveTableChanges?: (messageId: string, updatedHtml?: string) => void;
  onUpdateMessageContent?: (messageId: string, nextContent: string) => void;
  onSendMessageToChat?: (content: string) => void;
}

const Case53PanelHeader: React.FC<{
  title: string;
  subtitle?: string;
  badge?: string;
  isOpen: boolean;
  onToggle: () => void;
  isDark: boolean;
  index: number;
  totalPanels: number;
  sectionId: string;
  rightAction?: React.ReactNode;
}> = ({ title, subtitle, badge, isOpen, onToggle, isDark, index, totalPanels, sectionId, rightAction }) => {
  const isFirst = index === 0;
  const isLast = index === totalPanels - 1;
  const activeGradient = 'linear-gradient(135deg, #800020 0%, #a31535 100%)';

  return (
    <div
      style={{
        background: isOpen ? activeGradient : isDark ? '#1e293b' : '#f8fafc',
        color: isOpen ? '#ffffff' : isDark ? '#e2e8f0' : '#800020',
        borderTop: isFirst ? 'none' : `1px solid ${isDark ? '#334155' : '#cbd5e1'}`,
        display: 'flex',
        alignItems: 'center',
        borderRadius: isFirst ? '8px 8px 0 0' : isLast && !isOpen ? '0 0 8px 8px' : '0',
      }}
    >
      <button
        type='button'
        data-case53-toggle={sectionId}
        onClick={onToggle}
        style={{
          background: 'transparent',
          color: 'inherit',
          cursor: 'pointer',
          padding: rightAction ? '11px 6px 11px 16px' : '11px 16px',
          flex: 1,
          minWidth: 0,
          textAlign: 'left',
          border: 'none',
          outline: 'none',
          fontSize: '13.5px',
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
        }}
        aria-expanded={isOpen}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 700, lineHeight: 1.3 }}>{title}</span>
            {badge && (
              <span
                style={{
                  fontSize: '10.5px',
                  fontWeight: 600,
                  padding: '1.5px 6px',
                  borderRadius: '4px',
                  background: isOpen ? 'rgba(255,255,255,0.18)' : isDark ? '#334155' : '#f1e5e8',
                  color: isOpen ? '#ffffff' : isDark ? '#fda4af' : '#800020',
                  whiteSpace: 'nowrap',
                }}
              >
                {badge}
              </span>
            )}
          </div>
          {subtitle && (
            <span
              style={{
                fontSize: '11.5px',
                fontWeight: 400,
                color: isOpen ? 'rgba(255,255,255,0.86)' : isDark ? '#94a3b8' : '#475569',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={subtitle}
            >
              {subtitle}
            </span>
          )}
        </div>
        {!rightAction && <span style={{ fontSize: '18px', fontWeight: 400, lineHeight: 1, minWidth: '18px', textAlign: 'center', flexShrink: 0 }}>{isOpen ? '−' : '+'}</span>}
      </button>
      {rightAction && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', paddingRight: '12px', flexShrink: 0 }}>
          {rightAction}
          <button
            type='button'
            onClick={onToggle}
            aria-label={isOpen ? 'Replier la section' : 'Déplier la section'}
            style={{
              background: 'transparent',
              color: 'inherit',
              border: 'none',
              cursor: 'pointer',
              fontSize: '18px',
              fontWeight: 400,
              lineHeight: 1,
              minWidth: '20px',
              padding: '4px',
              textAlign: 'center',
            }}
          >
            {isOpen ? '−' : '+'}
          </button>
        </div>
      )}
    </div>
  );
};

const Case53AccordionRenderer: React.FC<Case53AccordionRendererProps> = ({ data, isDark = false, messageId, userSession, onSaveTableChanges, onUpdateMessageContent, onSendMessageToChat }) => {
  const sections = Array.isArray(data?.sections) ? data.sections : [];
  const [openMap, setOpenMap] = useState<Record<string, boolean>>(() => (sections.length > 0 ? { [`cmd-${sections[0].index}`]: true } : {}));
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const allOpen = sections.length > 0 && sections.every((sec) => Boolean(openMap[`cmd-${sec.index}`]));

  const toggleKey = (key: string) => {
    setOpenMap((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleAll = () => {
    const nextState = !allOpen;
    const next: Record<string, boolean> = {};
    sections.forEach((sec) => {
      next[`cmd-${sec.index}`] = nextState;
    });
    setOpenMap(next);
  };

  const handleCopy = async (text: string, index: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(index);
      window.setTimeout(() => setCopiedIdx(null), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleUpdateSectionContent = (sectionIndex: number, nextSectionContent: string) => {
    if (!onUpdateMessageContent) return;
    const nextSections = sections.map((sec) => (sec.index === sectionIndex ? { ...sec, content: nextSectionContent } : sec));
    onUpdateMessageContent(messageId, `__CASE53_ACCORDION__${JSON.stringify({ ...data, sections: nextSections })}`);
  };

  return (
    <div
      className='case53-accordion-widget'
      style={{
        margin: '10px 0',
        borderRadius: '8px',
        border: `1px solid ${isDark ? '#334155' : '#cbd5e1'}`,
        overflow: 'hidden',
        boxShadow: isDark ? '0 4px 18px rgba(0,0,0,0.35)' : '0 4px 18px rgba(0,0,0,0.07)',
      }}
    >
      {/* En-tête de synthèse Case 53 */}
      <div
        style={{
          background: isDark ? '#0f172a' : '#fff7f8',
          borderBottom: `1px solid ${isDark ? '#334155' : '#cbd5e1'}`,
          padding: '10px 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
        }}
      >
        <div className='min-w-0'>
          <div className='text-xs font-bold' style={{ color: isDark ? '#fda4af' : '#800020' }}>
            {data?.title || `Workflow Command Builder (${sections.length} commande${sections.length > 1 ? 's' : ''})`}
          </div>
          <div className='text-[11px]' style={{ color: isDark ? '#94a3b8' : '#64748b' }}>
            Route 53 · Data_integrale — Copiez ou collez chaque commande dans le chat pour exécution (Route 52)
          </div>
        </div>
        {sections.length > 0 && (
          <button
            type='button'
            onClick={toggleAll}
            title={allOpen ? 'Tout replier' : 'Tout déplier'}
            className='inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer shrink-0'
            style={{
              background: isDark ? '#1e293b' : '#f1e5e8',
              color: isDark ? '#e2e8f0' : '#800020',
            }}
          >
            {allOpen ? <ChevronsDownUp className='h-3.5 w-3.5' /> : <ChevronsUpDown className='h-3.5 w-3.5' />}
            <span>{allOpen ? 'Replier' : 'Déplier'}</span>
          </button>
        )}
      </div>

      {/* Sections séquentielles "Command X" */}
      {sections.map((sec, idx) => {
        const key = `cmd-${sec.index}`;
        const isOpen = Boolean(openMap[key]);
        const isLast = idx === sections.length - 1;
        const copyableText = (sec.commandText || sec.content || '').trim();
        const subtitleParts = [sec.etapeName, sec.phase, sec.processus].filter((s): s is string => Boolean(s && s.trim()));
        const badgeText = sec.source === 'Data_documents_entrants' ? 'Document entrant' : sec.source === 'Data_etape_mission' ? 'Étape mission' : sec.reference || undefined;

        return (
          <div key={key} data-case53-section-id={key} data-case53-section-title={sec.title}>
            <Case53PanelHeader
              title={sec.title || `Command ${sec.index}`}
              subtitle={subtitleParts.length > 0 ? subtitleParts.join(' · ') : undefined}
              badge={badgeText}
              isOpen={isOpen}
              onToggle={() => toggleKey(key)}
              isDark={isDark}
              index={idx + 1}
              totalPanels={sections.length + 1}
              sectionId={key}
              rightAction={
                copyableText ? (
                  <div className='flex items-center gap-1'>
                    <button
                      type='button'
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleCopy(copyableText, sec.index);
                      }}
                      title='Copier la commande'
                      className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${isOpen ? 'bg-white/15 text-white hover:bg-white/25' : isDark ? 'bg-slate-800 text-slate-200 hover:bg-slate-700' : 'bg-white text-[#800020] border border-[#cbd5e1] hover:bg-slate-100'}`}
                    >
                      {copiedIdx === sec.index ? <Check className='h-3 w-3 text-emerald-400' /> : <Copy className='h-3 w-3' />}
                      <span>{copiedIdx === sec.index ? 'Copié' : 'Copier'}</span>
                    </button>
                    {onSendMessageToChat && (
                      <button
                        type='button'
                        onClick={(e) => {
                          e.stopPropagation();
                          onSendMessageToChat(copyableText);
                        }}
                        title='Coller dans la zone de saisie du chat'
                        className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${isOpen ? 'bg-white text-[#800020] hover:bg-white/90' : 'bg-[#800020] text-white hover:bg-[#a31535]'}`}
                      >
                        <ArrowDownToLine className='h-3 w-3' />
                        <span>Coller</span>
                      </button>
                    )}
                  </div>
                ) : undefined
              }
            />
            {isOpen && (
              <div
                style={{
                  background: isDark ? '#0f172a' : '#ffffff',
                  borderRadius: isLast ? '0 0 8px 8px' : '0',
                  borderTop: `1px solid ${isDark ? '#334155' : '#e2e8f0'}`,
                  padding: '12px 14px',
                }}
              >
                {copyableText && (
                  <div className='mb-3 overflow-hidden rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]'>
                    <div className='flex items-center justify-between gap-2 border-b border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-3 py-1.5'>
                      <span className='text-[11px] font-semibold text-[var(--cp-text-secondary)]'>Commande exécutable ({sec.title || `Command ${sec.index}`})</span>
                      <div className='flex items-center gap-1'>
                        <button type='button' onClick={() => void handleCopy(copyableText, sec.index)} className='inline-flex items-center gap-1 rounded border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
                          {copiedIdx === sec.index ? <Check className='h-3 w-3 text-emerald-600' /> : <Copy className='h-3 w-3' />}
                          <span>{copiedIdx === sec.index ? 'Copié' : 'Copier'}</span>
                        </button>
                        {onSendMessageToChat && (
                          <button type='button' onClick={() => onSendMessageToChat(copyableText)} className='inline-flex items-center gap-1 rounded cp-accent-btn px-2 py-0.5 text-[11px] font-semibold cursor-pointer'>
                            <ArrowDownToLine className='h-3 w-3' />
                            <span>Coller</span>
                          </button>
                        )}
                      </div>
                    </div>
                    <pre className='max-h-60 overflow-auto px-3 py-2 font-mono text-[11px] leading-relaxed text-[var(--cp-text-primary)] whitespace-pre-wrap'>{copyableText}</pre>
                  </div>
                )}

                {sec.content && sec.content.trim() !== copyableText && <Case52SectionContent section={sec} isDark={isDark} messageId={messageId} userSession={userSession} onSaveTableChanges={onSaveTableChanges} onUpdateSectionContent={handleUpdateSectionContent} onSendMessageToChat={onSendMessageToChat} />}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default Case53AccordionRenderer;
