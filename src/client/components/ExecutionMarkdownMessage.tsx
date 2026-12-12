import React, { useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkBreaks from 'remark-breaks';
import rehypeRaw from 'rehype-raw';
import { Check, Copy, Download, FileSpreadsheet, MoreHorizontal } from 'lucide-react';
import * as XLSX from 'xlsx-republish';
import type { StoredMessage } from '../types';
import type { ClientSessionConfig } from '../types/workflow';
import MessageRenderer from './MessageRenderer';

export interface ExecutionMarkdownMessageProps {
  messageId: string;
  content: string;
  isDark: boolean;
  metadata?: StoredMessage['metadata'];
  userSession?: ClientSessionConfig;
  onUpdateMessageContent?: (messageId: string, nextContent: string) => void;
  onSendMessageToChat?: (content: string) => void;
}

const SPECIAL_PREFIXES = ['__CIA_ACCORDION__', '__CIA_METHODO_ACCORDION__', '__METHODO_REVISION_ACCORDION__', '__GUIDE_COMMANDES_ACCORDION__', '__CIA_QCM_ACCORDION__', '__HEATMAP_RISQUE_ACCORDION__', '__ECHANTILLONNAGE_AUDIT__', '__PAPIER_TRAVAIL__', '__DOC_TEMPLATE__', '__CASE52_ACCORDION__', '__CASE53_ACCORDION__', '__DASHBOARD_VIZ__'];

const InteractiveTable: React.FC<React.TableHTMLAttributes<HTMLTableElement>> = ({ children, className, ...rest }) => {
  const tableRef = useRef<HTMLTableElement | null>(null);
  const [copied, setCopied] = useState(false);

  const extractMatrix = (): string[][] => {
    const tbl = tableRef.current;
    if (!tbl) return [];
    const rows = Array.from(tbl.querySelectorAll('tr'));
    return rows.map((tr) => Array.from(tr.querySelectorAll('th, td')).map((cell) => (cell.textContent || '').replace(/\s+/g, ' ').trim()));
  };

  const handleCopyTable = async () => {
    const matrix = extractMatrix();
    if (matrix.length === 0) return;
    const tsv = matrix.map((row) => row.join('\t')).join('\n');
    try {
      await navigator.clipboard.writeText(tsv);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleExportCsv = () => {
    const matrix = extractMatrix();
    if (matrix.length === 0) return;
    const csv = matrix.map((row) => row.map((val) => `"${val.replace(/"/g, '""')}"`).join(';')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `e-audit-table-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportExcel = () => {
    const tbl = tableRef.current;
    if (!tbl) return;
    const wb = XLSX.utils.table_to_book(tbl, { sheet: 'E-Audit' });
    XLSX.writeFile(wb, `e-audit-table-${Date.now()}.xlsx`);
  };

  const handleOpenContextMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!tableRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const anchorTarget = tableRef.current.querySelector('tbody td, td, th') || tableRef.current;
    anchorTarget.dispatchEvent(
      new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        view: window,
        clientX: Math.max(12, rect.right - 300),
        clientY: rect.bottom + 6,
      })
    );
  };

  return (
    <div data-eaudit-table='true' className='eaudit-table-card my-3 overflow-hidden rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)]'>
      <div className='flex flex-wrap items-center justify-between gap-2 border-b border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] px-3 py-1.5 text-[11px]'>
        <div className='flex items-center gap-2'>
          <span className='font-medium text-[var(--cp-text-secondary)]'>Menu Table</span>
          <span className='hidden sm:inline text-[10px] text-[var(--cp-text-muted)]'>· Clic droit : Menu contextuel complet (menu.js)</span>
        </div>
        <div className='flex flex-wrap items-center gap-1.5'>
          <button type='button' onClick={handleOpenContextMenu} title='Ouvrir le menu contextuel Menu Table (menu.js)' className='inline-flex items-center gap-1 rounded-md border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2 py-0.5 font-medium text-[var(--cp-text-primary)] transition-colors hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
            <MoreHorizontal className='h-3 w-3' />
            <span>Menu Table</span>
          </button>
          <button type='button' onClick={() => void handleCopyTable()} className='inline-flex items-center gap-1 rounded-md border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2 py-0.5 font-medium text-[var(--cp-text-primary)] transition-colors hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
            {copied ? (
              <>
                <Check className='h-3 w-3 text-emerald-600' />
                <span>Copié</span>
              </>
            ) : (
              <>
                <Copy className='h-3 w-3' />
                <span>Copier</span>
              </>
            )}
          </button>
          <button type='button' onClick={handleExportCsv} className='inline-flex items-center gap-1 rounded-md border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2 py-0.5 font-medium text-[var(--cp-text-primary)] transition-colors hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
            <Download className='h-3 w-3' />
            <span>CSV</span>
          </button>
          <button type='button' onClick={handleExportExcel} className='inline-flex items-center gap-1 rounded-md bg-[var(--cp-accent-soft-bg)] px-2 py-0.5 font-medium text-[var(--cp-accent-soft-text)] transition-colors hover:opacity-85 cursor-pointer'>
            <FileSpreadsheet className='h-3 w-3' />
            <span>Excel</span>
          </button>
        </div>
      </div>
      <div className='overflow-x-auto'>
        <table ref={tableRef} className={className ? `${className} min-w-full` : 'min-w-full'} {...rest}>
          {children}
        </table>
      </div>
    </div>
  );
};

const ExecutionMarkdownMessageInner: React.FC<ExecutionMarkdownMessageProps> = ({ messageId, content, isDark, metadata, userSession, onUpdateMessageContent, onSendMessageToChat }) => {
  const format = metadata?.format;
  const usesSpecialRenderer = SPECIAL_PREFIXES.some((prefix) => content.startsWith(prefix)) || format === 'local_data_analyst' || format === 'local_lead_balance' || format === 'local_etat_fin';

  const syntheticStoredMessage = useMemo<StoredMessage>(
    () => ({
      id: messageId,
      conversationId: 'workflow-command-builder',
      userId: 'local-execution',
      role: 'assistant',
      content,
      metadata,
      createdAt: Date.now(),
    }),
    [content, messageId, metadata]
  );

  if (usesSpecialRenderer) {
    return <MessageRenderer message={syntheticStoredMessage} isDark={isDark} userSession={userSession} onUpdateMessageContent={onUpdateMessageContent} onSendMessageToChat={onSendMessageToChat} />;
  }

  return (
    <div data-eaudit-message-id={messageId} data-message-id={messageId} className='message-item prose prose-sm sm:prose-base dark:prose-invert max-w-none break-words'>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkBreaks]}
        rehypePlugins={[rehypeRaw]}
        components={{
          table: (props) => <InteractiveTable {...props} />,
          a: ({ href, children, ...props }) => (
            <a href={href} target='_blank' rel='noopener noreferrer' className='text-[var(--cp-accent-bg)] underline hover:opacity-80' {...props}>
              {children}
            </a>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};

export const ExecutionMarkdownMessage = React.memo(ExecutionMarkdownMessageInner, (prev, next) => prev.messageId === next.messageId && prev.content === next.content && prev.isDark === next.isDark && prev.metadata?.format === next.metadata?.format);

export default ExecutionMarkdownMessage;
