import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReportPanelKey } from '../types';

export interface CollapsibleReportPanelProps {
  id: ReportPanelKey;
  side: 'left' | 'right';
  title: string;
  icon: React.ReactNode;
  badge?: number | string;
  collapsed: boolean;
  onToggle: (id: ReportPanelKey) => void;
  expandedWidthClass?: string;
  children: React.ReactNode;
}

export const CollapsibleReportPanel: React.FC<CollapsibleReportPanelProps> = ({
  id,
  side,
  title,
  icon,
  badge,
  collapsed,
  onToggle,
  expandedWidthClass = 'w-[285px]',
  children,
}) => {
  const fullTitle = `${title} (${id})`;
  const bodyId = `report-panel-body-${id}`;

  if (collapsed) {
    return (
      <aside
        className='w-[46px] shrink-0 rounded-[18px] border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col items-center justify-between py-2.5 select-none cursor-pointer hover:border-[var(--cp-border-strong)] transition-colors'
        onClick={() => onToggle(id)}
        title={`Déplier : ${fullTitle} (touche ${id})`}
      >
        <div className='flex flex-col items-center gap-3 w-full'>
          <button
            type='button'
            aria-expanded={false}
            aria-controls={bodyId}
            aria-label={`Déplier : ${fullTitle}`}
            onClick={(e) => {
              e.stopPropagation();
              onToggle(id);
            }}
            className='w-8 h-8 rounded-[10px] border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:border-[var(--cp-accent-bg)] hover:text-[var(--cp-accent-bg)] text-[var(--cp-text-primary)] flex items-center justify-center cursor-pointer transition-colors'
          >
            {side === 'left' ? <ChevronRight className='w-3.5 h-3.5' /> : <ChevronLeft className='w-3.5 h-3.5' />}
          </button>

          <div className='w-7 h-7 rounded-[9px] bg-[var(--cp-canvas-bg)] border border-[var(--cp-border-subtle)] flex items-center justify-center text-[var(--cp-text-secondary)]'>
            {icon}
          </div>

          <span
            className='text-[11.5px] font-semibold text-[var(--cp-text-secondary)] tracking-wide whitespace-nowrap'
            style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
          >
            {fullTitle}
          </span>
        </div>

        {badge !== undefined && (
          <span className='min-w-[26px] h-[26px] px-1.5 rounded-full bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] text-[11px] font-mono font-bold tabular-nums flex items-center justify-center'>
            {badge}
          </span>
        )}
      </aside>
    );
  }

  return (
    <aside
      className={`${expandedWidthClass} max-w-full shrink-0 rounded-[18px] border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] flex flex-col min-h-0 overflow-hidden transition-[width] duration-200 motion-reduce:transition-none`}
    >
      <div className='shrink-0 px-3 py-2.5 border-b border-[var(--cp-border-subtle)] flex items-center gap-2'>
        <button
          type='button'
          aria-expanded={true}
          aria-controls={bodyId}
          aria-label={`Replier : ${fullTitle}`}
          title={`Replier (touche ${id})`}
          onClick={() => onToggle(id)}
          className='w-8 h-8 rounded-[10px] border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)] hover:border-[var(--cp-accent-bg)] hover:text-[var(--cp-accent-bg)] text-[var(--cp-text-primary)] flex items-center justify-center cursor-pointer shrink-0 transition-colors'
        >
          {side === 'left' ? <ChevronLeft className='w-3.5 h-3.5' /> : <ChevronRight className='w-3.5 h-3.5' />}
        </button>

        <h2 className='text-[13.5px] font-semibold text-[var(--cp-text-primary)] truncate flex-1'>{fullTitle}</h2>
      </div>

      <div id={bodyId} className='flex-1 min-h-0 flex flex-col overflow-hidden'>
        {children}
      </div>
    </aside>
  );
};

export default CollapsibleReportPanel;
