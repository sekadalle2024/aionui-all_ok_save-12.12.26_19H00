import React, { useEffect, useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkBreaks from 'remark-breaks';
import rehypeRaw from 'rehype-raw';
import type { StoredMessage } from '../types';
import type { LeadBalanceSavedData } from '../utils/leadBalanceEngine';
import type { EchantillonnageAccordionData, EchantillonnageSavedData } from '../utils/echantillonnageEngine';
import CiaAccordionRenderer, { type CiaSection } from './CiaAccordionRenderer';
import CiaQcmAccordionRenderer from './CiaQcmAccordionRenderer';
import EchantillonnageAccordionRenderer from './EchantillonnageAccordionRenderer';
import HeatmapRisqueRenderer from './HeatmapRisqueRenderer';
import PapierTravailRenderer from './PapierTravailRenderer';
import type { PapierTravailData } from '../services/claraPapierTravailService';
import TableToolbarWrapper from './TableToolbarWrapper';
import LocalExcelWidget from './LocalExcelWidget';
import Case52AccordionRenderer, { type Case52AccordionPayload, type DocTemplatePayload } from './Case52AccordionRenderer';
import Case53AccordionRenderer, { type Case53AccordionPayload } from './Case53AccordionRenderer';
import AgentDashboardRenderer, { type DashboardVizPayload } from './AgentDashboardRenderer';
import { MissionStepTableViewer } from './MissionStepTableViewer';
import type { ClientSessionConfig, WorkflowTreeNode } from '../types/workflow';
import { tablesToMarkdown } from '../utils/eAuditSqliteStore';

interface MessageRendererProps {
  message: StoredMessage;
  isDark: boolean;
  userSession?: ClientSessionConfig;
  onSaveTableChanges?: (messageId: string, updatedHtml?: string) => void;
  onUpdateMessageContent?: (messageId: string, nextContent: string) => void;
  onSendMessageToChat?: (content: string) => void;
  onSaveLeadBalanceData?: (messageId: string, data: LeadBalanceSavedData, options?: { syncOnly?: boolean }) => void;
  onSaveSamplingData?: (messageId: string, data: EchantillonnageSavedData, options?: { syncOnly?: boolean }) => void;
}

function tryParseJson<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

const MessageRendererBase: React.FC<MessageRendererProps> = ({ message, isDark, userSession, onSaveTableChanges, onUpdateMessageContent, onSendMessageToChat, onSaveLeadBalanceData, onSaveSamplingData }) => {
  const content = message.content || '';
  const format = message.metadata?.format;
  const savedLeadData = message.metadata?.leadBalanceData;
  const savedSamplingData = message.metadata?.samplingData;

  const hasTablesInContent = useMemo(() => {
    if (!content) return false;
    if (/<table[\s>]/i.test(content)) return true;
    return /^\s*\|?[\s:-]+\|[\s|:-]*$/m.test(content);
  }, [content]);

  const specialRender = useMemo(() => {
    if (content.startsWith('__CIA_ACCORDION__')) {
      const json = tryParseJson<CiaSection[]>(content.slice('__CIA_ACCORDION__'.length));
      if (json) return <CiaAccordionRenderer data={json} isDark={isDark} variant='cia' />;
    }
    if (content.startsWith('__CIA_METHODO_ACCORDION__')) {
      const json = tryParseJson<CiaSection[]>(content.slice('__CIA_METHODO_ACCORDION__'.length));
      if (json) return <CiaAccordionRenderer data={json} isDark={isDark} variant='methodo' />;
    }
    if (content.startsWith('__METHODO_REVISION_ACCORDION__')) {
      const json = tryParseJson<CiaSection[]>(content.slice('__METHODO_REVISION_ACCORDION__'.length));
      if (json) return <CiaAccordionRenderer data={json} isDark={isDark} variant='methodo' />;
    }
    if (content.startsWith('__GUIDE_COMMANDES_ACCORDION__')) {
      const raw = tryParseJson<Array<{ data?: CiaSection[] } | CiaSection>>(content.slice('__GUIDE_COMMANDES_ACCORDION__'.length));
      if (raw) {
        const first = raw[0] as { data?: CiaSection[] } | undefined;
        const sections = first && Array.isArray(first.data) ? first.data : (raw as CiaSection[]);
        return <CiaAccordionRenderer data={sections} isDark={isDark} variant='guide' />;
      }
    }
    if (content.startsWith('__CIA_QCM_ACCORDION__')) {
      const json = tryParseJson<unknown[]>(content.slice('__CIA_QCM_ACCORDION__'.length));
      if (json) return <CiaQcmAccordionRenderer data={json} isDark={isDark} />;
    }
    if (content.startsWith('__HEATMAP_RISQUE_ACCORDION__')) {
      const json = tryParseJson<unknown>(content.slice('__HEATMAP_RISQUE_ACCORDION__'.length));
      if (json) return <HeatmapRisqueRenderer data={json} isDark={isDark} />;
    }
    if (content.startsWith('__ECHANTILLONNAGE_AUDIT__')) {
      const json = tryParseJson<EchantillonnageAccordionData>(content.slice('__ECHANTILLONNAGE_AUDIT__'.length));
      if (json) {
        return <EchantillonnageAccordionRenderer data={json} isDark={isDark} messageId={message.id} savedState={savedSamplingData} onSaveSamplingData={onSaveSamplingData} />;
      }
    }
    if (content.startsWith('__PAPIER_TRAVAIL__')) {
      const json = tryParseJson<PapierTravailData>(content.slice('__PAPIER_TRAVAIL__'.length));
      if (json) {
        return <PapierTravailRenderer data={json} messageId={message.id} onSaveTableChanges={onSaveTableChanges} />;
      }
    }
    if (content.startsWith('__DOC_TEMPLATE__')) {
      const parsed = tryParseJson<DocTemplatePayload>(content.slice('__DOC_TEMPLATE__'.length));
      if (parsed && Array.isArray(parsed.tables)) {
        const docNode: WorkflowTreeNode = {
          id: parsed.nodeMeta?.id || `doc-${message.id}`,
          label: parsed.nodeMeta?.label || 'Document de mission',
          nodeType: 'document',
          isMissionStep: true,
          phase: parsed.nodeMeta?.phase || 'Architecture & Conception de Mission',
          reference: parsed.nodeMeta?.reference,
          norme: parsed.nodeMeta?.norme,
        };
        const resolvedSession: ClientSessionConfig = userSession || {
          client: 'E-audit Client',
          userSignature: 'OHA',
        };
        return (
          <div className='my-2 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700'>
            <MissionStepTableViewer
              node={docNode}
              session={resolvedSession}
              externalTables={parsed.tables}
              initialDocument={parsed.document ?? undefined}
              initialViewMode={parsed.initialViewMode || 'document'}
              flushTop
              compactHeader
              onDocumentStateChange={(nextTables, nextDocument) => {
                if (!onUpdateMessageContent) return;
                const nextPayload: DocTemplatePayload = {
                  nodeMeta: parsed.nodeMeta,
                  tables: nextTables,
                  document: nextDocument,
                  ...(parsed.initialViewMode ? { initialViewMode: parsed.initialViewMode } : {}),
                };
                onUpdateMessageContent(message.id, `__DOC_TEMPLATE__${JSON.stringify(nextPayload)}`);
              }}
              onSendStepToChat={(stepNode, stepTables) => {
                if (onSendMessageToChat) {
                  onSendMessageToChat(`### ${stepNode.label}\n\n${tablesToMarkdown(stepTables)}`);
                }
              }}
            />
          </div>
        );
      }
    }
    if (content.startsWith('__CASE52_ACCORDION__')) {
      const json = tryParseJson<Case52AccordionPayload>(content.slice('__CASE52_ACCORDION__'.length));
      if (json) {
        return <Case52AccordionRenderer data={json} isDark={isDark} messageId={message.id} userSession={userSession} onSaveTableChanges={onSaveTableChanges} onUpdateMessageContent={onUpdateMessageContent} onSendMessageToChat={onSendMessageToChat} />;
      }
    }
    if (content.startsWith('__CASE53_ACCORDION__')) {
      const json = tryParseJson<Case53AccordionPayload>(content.slice('__CASE53_ACCORDION__'.length));
      if (json) {
        return <Case53AccordionRenderer data={json} isDark={isDark} messageId={message.id} userSession={userSession} onSaveTableChanges={onSaveTableChanges} onUpdateMessageContent={onUpdateMessageContent} onSendMessageToChat={onSendMessageToChat} />;
      }
    }
    if (content.startsWith('__DASHBOARD_VIZ__')) {
      const json = tryParseJson<DashboardVizPayload>(content.slice('__DASHBOARD_VIZ__'.length));
      if (json) {
        return <AgentDashboardRenderer data={json} isDark={isDark} />;
      }
    }
    return null;
  }, [content, isDark, message.id, onSaveSamplingData, onSaveTableChanges, onSendMessageToChat, onUpdateMessageContent, savedSamplingData, userSession]);

  useEffect(() => {
    if (!specialRender && /nature[\s_]+de[\s_]+test/i.test(content)) {
      const timer = window.setTimeout(() => {
        window.dispatchEvent(
          new CustomEvent('papierTravailRendered', {
            detail: { messageId: message.id, timestamp: Date.now() },
          })
        );
      }, 60);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [content, message.id, specialRender]);

  if (specialRender) {
    return (
      <div className='message-item' data-eaudit-message-id={message.id} data-message-id={message.id}>
        {specialRender}
      </div>
    );
  }

  return (
    <div data-eaudit-message-id={message.id} data-message-id={message.id} className='message-item prose prose-sm sm:prose-base dark:prose-invert max-w-none break-words'>
      <div className={hasTablesInContent ? 'rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] shadow-sm p-3 sm:p-4' : undefined}>
        <ReactMarkdown
          remarkPlugins={[remarkGfm, remarkBreaks]}
          rehypePlugins={[rehypeRaw]}
          components={{
            table: ({ className, children, ...props }) => (
              <TableToolbarWrapper onTableModified={() => onSaveTableChanges?.(message.id)}>
                <table className={className ? `${className} min-w-full` : 'min-w-full'} {...props}>
                  {children}
                </table>
              </TableToolbarWrapper>
            ),
            select: ({ children, value: _val, defaultValue, onChange: _oc, ...props }) => {
              const rawProps = props as Record<string, unknown>;
              const initialVal = typeof rawProps['data-selected-value'] === 'string' ? rawProps['data-selected-value'] : typeof defaultValue === 'string' ? defaultValue : undefined;
              return (
                <select
                  {...props}
                  defaultValue={initialVal}
                  onChange={(e) => {
                    const sel = e.currentTarget;
                    sel.setAttribute('data-selected-value', sel.value);
                    Array.from(sel.options).forEach((opt) => {
                      if (opt.value === sel.value) opt.setAttribute('selected', 'selected');
                      else opt.removeAttribute('selected');
                    });
                    onSaveTableChanges?.(message.id);
                  }}
                >
                  {children}
                </select>
              );
            },
            a: ({ href, children, ...props }) => (
              <a href={href} target='_blank' rel='noopener noreferrer' className='text-[#6b1102] dark:text-[#ff6b5b] underline hover:opacity-80' {...props}>
                {children}
              </a>
            ),
          }}
        >
          {content}
        </ReactMarkdown>
      </div>

      {(format === 'local_data_analyst' || format === 'local_lead_balance' || format === 'local_etat_fin') && <LocalExcelWidget messageId={message.id} format={format} isDark={isDark} method={message.metadata?.method} sampleSize={message.metadata?.sampleSize} interval={message.metadata?.interval} fixedRecords={message.metadata?.fixedRecords} monetaryColumn={message.metadata?.monetaryColumn} initialLeadData={format === 'local_lead_balance' ? savedLeadData : undefined} onSaveLeadBalanceData={onSaveLeadBalanceData} initialSamplingData={format === 'local_data_analyst' ? savedSamplingData : undefined} onSaveSamplingData={onSaveSamplingData} />}

      {format !== 'local_lead_balance' && Boolean(savedLeadData) && <LocalExcelWidget messageId={message.id} format='local_lead_balance' isDark={isDark} initialLeadData={savedLeadData} onSaveLeadBalanceData={onSaveLeadBalanceData} />}

      {format !== 'local_data_analyst' && Boolean(savedSamplingData?.accordionData) && <EchantillonnageAccordionRenderer data={savedSamplingData!.accordionData} isDark={isDark} messageId={message.id} savedState={savedSamplingData} onSaveSamplingData={onSaveSamplingData} />}
    </div>
  );
};

const MessageRenderer = React.memo(MessageRendererBase, (prev, next) => {
  if (prev.isDark !== next.isDark) return false;
  if (prev.message.id !== next.message.id) return false;
  if (prev.userSession?.client !== next.userSession?.client) return false;

  const contentSame = prev.message.content === next.message.content && prev.message.metadata?.format === next.message.metadata?.format;
  const leadSame = prev.message.metadata?.leadBalanceData === next.message.metadata?.leadBalanceData;
  const samplingSame = prev.message.metadata?.samplingData === next.message.metadata?.samplingData;

  if (contentSame && leadSame && samplingSame) {
    return true;
  }

  const prevLeadSync = prev.message.metadata?._leadDomSyncedAt;
  const nextLeadSync = next.message.metadata?._leadDomSyncedAt;
  if (contentSame && samplingSame && nextLeadSync && nextLeadSync !== prevLeadSync) {
    return true;
  }

  const prevSamplingSync = prev.message.metadata?._samplingDomSyncedAt;
  const nextSamplingSync = next.message.metadata?._samplingDomSyncedAt;
  if (contentSame && leadSame && nextSamplingSync && nextSamplingSync !== prevSamplingSync) {
    return true;
  }

  const prevSync = prev.message.metadata?._domSyncedAt;
  const nextSync = next.message.metadata?._domSyncedAt;
  if (leadSame && samplingSame && nextSync && nextSync !== prevSync) {
    return true;
  }
  return false;
});

export default MessageRenderer;
