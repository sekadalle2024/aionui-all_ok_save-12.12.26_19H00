import React from 'react';
import type { ClaraAttachmentType } from '../types';

export interface OfficeFileIconProps {
  fileName: string;
  fileType?: ClaraAttachmentType;
  size?: number;
  className?: string;
}

type ResolvedKind = 'word' | 'excel' | 'powerpoint' | 'pdf' | 'json' | 'text';

function resolveOfficeKind(fileName: string, fileType?: ClaraAttachmentType): ResolvedKind {
  const lower = fileName.toLowerCase();
  if (/\.(docx?|rtf)$/i.test(lower) || fileType === 'word') return 'word';
  if (/\.(xlsx?|xlsm|xlsb|ods|csv)$/i.test(lower) || fileType === 'excel') return 'excel';
  if (/\.pptx?$/i.test(lower)) return 'powerpoint';
  if (/\.pdf$/i.test(lower) || fileType === 'pdf') return 'pdf';
  if (/\.json$/i.test(lower) || fileType === 'json') return 'json';
  return 'text';
}

/**
 * Official colored Microsoft Office & document icons (compact, borderless, inline SVG).
 */
export const OfficeFileIcon: React.FC<OfficeFileIconProps> = ({ fileName, fileType, size = 15, className = '' }) => {
  const kind = resolveOfficeKind(fileName, fileType);

  if (kind === 'word') {
    return (
      <svg width={size} height={size} viewBox='0 0 24 24' fill='none' aria-hidden='true' className={`shrink-0 ${className}`}>
        <rect x='6' y='3' width='15' height='4.5' rx='1' fill='#41A5EE' />
        <rect x='6' y='7.5' width='15' height='4.5' fill='#2B7CD3' />
        <rect x='6' y='12' width='15' height='4.5' fill='#185ABD' />
        <path d='M6 16.5H21V20C21 20.5523 20.5523 21 20 21H7C6.44772 21 6 20.5523 6 20V16.5Z' fill='#103F91' />
        <rect x='2' y='6' width='12' height='12' rx='2' fill='#185ABD' />
        <path d='M4.6 9.2H6.15L7.15 13.45L8.25 9.2H9.75L10.85 13.45L11.85 9.2H13.4L11.6 15.2H10.15L9 11.15L7.85 15.2H6.4L4.6 9.2Z' fill='white' />
      </svg>
    );
  }

  if (kind === 'excel') {
    return (
      <svg width={size} height={size} viewBox='0 0 24 24' fill='none' aria-hidden='true' className={`shrink-0 ${className}`}>
        <rect x='6' y='3' width='7.5' height='4.5' rx='0.75' fill='#33C481' />
        <rect x='13.5' y='3' width='7.5' height='4.5' rx='0.75' fill='#21A366' />
        <rect x='6' y='7.5' width='7.5' height='4.5' fill='#21A366' />
        <rect x='13.5' y='7.5' width='7.5' height='4.5' fill='#107C41' />
        <rect x='6' y='12' width='7.5' height='4.5' fill='#107C41' />
        <rect x='13.5' y='12' width='7.5' height='4.5' fill='#185C37' />
        <path d='M6 16.5H21V20C21 20.5523 20.5523 21 20 21H7C6.44772 21 6 20.5523 6 20V16.5Z' fill='#185C37' />
        <rect x='2' y='6' width='12' height='12' rx='2' fill='#107C41' />
        <path d='M5.3 9.1H7L8.15 11.1L9.3 9.1H11L9.05 12.1L11.15 15.2H9.4L8.15 13.05L6.9 15.2H5.15L7.25 12.1L5.3 9.1Z' fill='white' />
      </svg>
    );
  }

  if (kind === 'powerpoint') {
    return (
      <svg width={size} height={size} viewBox='0 0 24 24' fill='none' aria-hidden='true' className={`shrink-0 ${className}`}>
        <circle cx='13.5' cy='12' r='8.5' fill='#ED6C47' />
        <path d='M13.5 3.5A8.5 8.5 0 0 1 22 12H13.5V3.5Z' fill='#FF8F6B' />
        <path d='M13.5 12H22A8.5 8.5 0 0 1 13.5 20.5V12Z' fill='#D24726' />
        <rect x='2' y='6' width='12' height='12' rx='2' fill='#D24726' />
        <path d='M5.7 9.1H8.45C9.95 9.1 10.9 9.95 10.9 11.25C10.9 12.55 9.95 13.4 8.45 13.4H7.2V15.2H5.7V9.1ZM7.2 10.35V12.15H8.3C9 12.15 9.4 11.8 9.4 11.25C9.4 10.7 9 10.35 8.3 10.35H7.2Z' fill='white' />
      </svg>
    );
  }

  if (kind === 'pdf') {
    return (
      <svg width={size} height={size} viewBox='0 0 24 24' fill='none' aria-hidden='true' className={`shrink-0 ${className}`}>
        <path d='M5 3.5C5 2.67157 5.67157 2 6.5 2H14.5L19.5 7V20.5C19.5 21.3284 18.8284 22 18 22H6.5C5.67157 22 5 21.3284 5 20.5V3.5Z' fill='#FEE2E2' stroke='#DC2626' strokeWidth='1.3' />
        <path d='M14.5 2V7H19.5' fill='#FCA5A5' />
        <rect x='3.5' y='11.5' width='17' height='6.5' rx='1.5' fill='#DC2626' />
        <text x='12' y='16.4' textAnchor='middle' fill='white' fontSize='5.4' fontWeight='700' fontFamily='system-ui, sans-serif'>
          PDF
        </text>
      </svg>
    );
  }

  if (kind === 'json') {
    return (
      <svg width={size} height={size} viewBox='0 0 24 24' fill='none' aria-hidden='true' className={`shrink-0 ${className}`}>
        <path d='M5 3.5C5 2.67157 5.67157 2 6.5 2H14.5L19.5 7V20.5C19.5 21.3284 18.8284 22 18 22H6.5C5.67157 22 5 21.3284 5 20.5V3.5Z' fill='#FEF3C7' stroke='#D97706' strokeWidth='1.3' />
        <path d='M14.5 2V7H19.5' fill='#FCD34D' />
        <text x='12.2' y='16.3' textAnchor='middle' fill='#B45309' fontSize='7.5' fontWeight='800' fontFamily='ui-monospace, monospace'>
          {'{}'}
        </text>
      </svg>
    );
  }

  // TXT / MD / generic document matching Copilot [INTERFACE] G.png lined document icon with subtle color
  return (
    <svg width={size} height={size} viewBox='0 0 24 24' fill='none' aria-hidden='true' className={`shrink-0 ${className}`}>
      <path d='M5 3.5C5 2.67157 5.67157 2 6.5 2H14.5L19.5 7V20.5C19.5 21.3284 18.8284 22 18 22H6.5C5.67157 22 5 21.3284 5 20.5V3.5Z' fill='#F1F5F9' stroke='#64748B' strokeWidth='1.3' />
      <path d='M14.5 2V7H19.5' fill='#CBD5E1' />
      <rect x='8' y='10' width='8' height='1.6' rx='0.8' fill='#3B82F6' />
      <rect x='8' y='13.2' width='8' height='1.6' rx='0.8' fill='#64748B' />
      <rect x='8' y='16.4' width='5.5' height='1.6' rx='0.8' fill='#64748B' />
    </svg>
  );
};

export default OfficeFileIcon;
