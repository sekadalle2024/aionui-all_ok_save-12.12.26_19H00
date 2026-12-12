import { chatApi, getStoredToken } from '../api';
import type { StoredMessage } from '../types';
import { registerLeadBalanceContext, type LeadBalancePersistedSectionTable, type LeadBalanceSavedData } from './leadBalanceEngine';
import type { EchantillonnageSavedData, SamplingPersistedSectionTable } from './echantillonnageEngine';

interface ContentSegment {
  type: 'text' | 'table';
  raw: string;
}

/**
 * Traverse DOM and Shadow DOM boundaries to find the enclosing message container.
 */
export function findMessageContainer(element: Element | null): HTMLElement | null {
  let current: Element | null = element;
  while (current) {
    if (current instanceof HTMLElement && (current.hasAttribute('data-eaudit-message-id') || current.hasAttribute('data-message-id'))) {
      return current;
    }
    const parent: Element | null = current.parentElement;
    if (!parent && current.parentNode && current.parentNode.nodeType === Node.DOCUMENT_FRAGMENT_NODE) {
      const shadowRoot = current.parentNode as ShadowRoot;
      current = shadowRoot.host || null;
      continue;
    }
    current = parent;
  }
  return null;
}

export function getMessageIdFromContainer(container: HTMLElement | null): string | null {
  if (!container) return null;
  return container.getAttribute('data-eaudit-message-id') || container.getAttribute('data-message-id');
}

function escapeMarkdownCell(text: string): string {
  return text
    .replace(/\r?\n+/g, ' ')
    .replace(/\|/g, '\\|')
    .trim()
    .normalize('NFC');
}

function tableToMarkdown(table: HTMLTableElement): string {
  const rows: string[] = [];
  const thead = table.querySelector('thead');
  let headerRow: HTMLTableRowElement | null = thead ? thead.querySelector('tr') : null;

  if (!headerRow) {
    headerRow = table.querySelector('tr');
  }

  if (headerRow) {
    const headerCells = Array.from(headerRow.querySelectorAll('th, td'));
    if (headerCells.length > 0) {
      const headers = headerCells.map((cell) => escapeMarkdownCell(cell.textContent || '') || ' ');
      rows.push(`| ${headers.join(' | ')} |`);
      rows.push(`| ${headers.map(() => '---').join(' | ')} |`);
    }
  }

  const tbody = table.querySelector('tbody');
  const candidateRows = tbody ? Array.from(tbody.querySelectorAll(':scope > tr')) : Array.from(table.querySelectorAll('tr'));

  candidateRows.forEach((row) => {
    if (row === headerRow) return;
    if (row.closest('thead')) return;
    const cells = Array.from(row.querySelectorAll(':scope > td, :scope > th')).map((cell) => escapeMarkdownCell(cell.textContent || '') || ' ');
    if (cells.length > 0) {
      rows.push(`| ${cells.join(' | ')} |`);
    }
  });

  return rows.join('\n');
}

function tableNeedsHtmlPreservation(table: HTMLTableElement): boolean {
  if (table.querySelector('select, input, textarea, button, br, ul, ol, div')) {
    return true;
  }
  if (table.hasAttribute('data-design-table') || table.classList.contains('eaudit-design-table')) {
    return true;
  }
  if (table.querySelector('[colspan], [rowspan]')) {
    return true;
  }
  const styledEls = table.querySelectorAll('th[style], td[style], tr[style], td[class*="eaudit-cell-risk"]');
  if (styledEls.length > 0) {
    return true;
  }
  return false;
}

function minifyTableHtml(table: HTMLTableElement): string {
  const rawHtml = table.outerHTML;
  return rawHtml.replace(/>\s+</g, '><').replace(/\r?\n/g, ' ').trim().normalize('NFC');
}

function prepareCleanTableClone(table: HTMLTableElement): HTMLTableElement {
  const clone = table.cloneNode(true) as HTMLTableElement;

  // Strip temporary UI overlays, editor artifacts, and dynamically toggled totalisation rows
  clone.querySelectorAll('[data-eaudit-ignore], .editing-indicator, [data-totalisation-row="true"], .claraverse-totalisation-row').forEach((el) => el.remove());

  clone.querySelectorAll('[contenteditable]').forEach((el) => el.removeAttribute('contenteditable'));
  clone.querySelectorAll('[data-editable]').forEach((el) => el.removeAttribute('data-editable'));
  clone.querySelectorAll('[tabindex]').forEach((el) => el.removeAttribute('tabindex'));

  clone.querySelectorAll('.contextual-active-cell, .aionui-active-cell').forEach((el) => {
    el.classList.remove('contextual-active-cell', 'aionui-active-cell');
    if (el.className.trim() === '') {
      el.removeAttribute('class');
    }
  });

  // Remove transient position/outline styles added on the table root during editing
  if (clone.style.position === 'relative') {
    clone.style.removeProperty('position');
  }
  if (clone.style.outline) {
    clone.style.removeProperty('outline');
  }
  if ((clone.getAttribute('style') || '').trim() === '') {
    clone.removeAttribute('style');
  }

  // Sync runtime <select> values onto cloned DOM attributes
  const liveSelects = table.querySelectorAll('select');
  const clonedSelects = clone.querySelectorAll('select');
  liveSelects.forEach((liveSel, idx) => {
    const clonedSel = clonedSelects[idx];
    if (!clonedSel) return;
    const val = liveSel.value;
    clonedSel.setAttribute('data-selected-value', val);
    Array.from(clonedSel.options).forEach((opt) => {
      if (opt.value === val) {
        opt.setAttribute('selected', 'selected');
      } else {
        opt.removeAttribute('selected');
      }
    });
  });

  // Sync runtime <input> values if any
  const liveInputs = table.querySelectorAll('input');
  const clonedInputs = clone.querySelectorAll('input');
  liveInputs.forEach((liveInp, idx) => {
    const clonedInp = clonedInputs[idx];
    if (!clonedInp) return;
    if (liveInp.type === 'checkbox' || liveInp.type === 'radio') {
      if (liveInp.checked) clonedInp.setAttribute('checked', 'checked');
      else clonedInp.removeAttribute('checked');
    } else {
      clonedInp.setAttribute('value', liveInp.value);
    }
  });

  return clone;
}

export function serializeCleanTableHtml(table: HTMLTableElement): string {
  const clone = prepareCleanTableClone(table);
  return minifyTableHtml(clone);
}

/**
 * Serialize a live DOM table cleanly for persistence (Markdown for plain tables, minified HTML for interactive/styled tables).
 */
export function serializeTableClean(table: HTMLTableElement): string {
  const clone = prepareCleanTableClone(table);
  if (tableNeedsHtmlPreservation(clone)) {
    return minifyTableHtml(clone);
  }
  return tableToMarkdown(clone);
}

function isMarkdownSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
  const cleaned = trimmed.replace(/^\|/, '').replace(/\|$/, '');
  const parts = cleaned.split('|');
  if (parts.length === 0) return false;
  return parts.every((p) => /^\s*:?-{3,}:?\s*$/.test(p));
}

function isMarkdownPipeRow(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.includes('|') && !trimmed.startsWith('```');
}

/**
 * Split message content into prose text segments and table segments (supports GFM Markdown tables and HTML <table> blocks).
 */
export function splitContentByTables(content: string): ContentSegment[] {
  const lines = content.split(/\r?\n/);
  const segments: ContentSegment[] = [];
  let textBuffer: string[] = [];
  let inCodeFence = false;
  let i = 0;

  const flushText = () => {
    if (textBuffer.length > 0) {
      segments.push({ type: 'text', raw: textBuffer.join('\n') });
      textBuffer = [];
    }
  };

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (/^(```|~~~)/.test(trimmed)) {
      inCodeFence = !inCodeFence;
      textBuffer.push(line);
      i++;
      continue;
    }

    if (!inCodeFence) {
      // Detect HTML <table ...>...</table> block
      if (/<table\b/i.test(trimmed)) {
        const htmlLines: string[] = [line];
        let foundEnd = /<\/table>/i.test(line);
        let j = i + 1;
        while (!foundEnd && j < lines.length) {
          htmlLines.push(lines[j]);
          if (/<\/table>/i.test(lines[j])) {
            foundEnd = true;
          }
          j++;
        }
        if (foundEnd) {
          flushText();
          segments.push({ type: 'table', raw: htmlLines.join('\n') });
          i = j;
          continue;
        }
      }

      // Detect GFM Markdown pipe table
      if (i + 1 < lines.length && isMarkdownPipeRow(line) && isMarkdownSeparatorLine(lines[i + 1])) {
        const mdLines: string[] = [line, lines[i + 1]];
        let j = i + 2;
        while (j < lines.length && lines[j].trim() !== '' && isMarkdownPipeRow(lines[j])) {
          mdLines.push(lines[j]);
          j++;
        }
        flushText();
        segments.push({ type: 'table', raw: mdLines.join('\n') });
        i = j;
        continue;
      }
    }

    textBuffer.push(line);
    i++;
  }

  flushText();
  return segments;
}

function isPersistableTable(table: HTMLTableElement): boolean {
  if (table.classList.contains('claraverse-conso-table')) return false;
  if (table.classList.contains('claraverse-schema-calcul')) return false;
  if (table.classList.contains('claraverse-cross-ref-horizontale')) return false;
  if (table.closest('.contextual-menu-accordion, [data-eaudit-ignore], .local-excel-widget, .echantillonnage-accordion-widget, .echantillonnage-accordion-mount')) return false;
  // Ignore nested tables inside another table cell
  if (table.parentElement?.closest('table')) return false;
  return true;
}

/**
 * Rebuild message content by replacing table slots with current DOM tables inside messageEl.
 */
export function replaceTablesInMessageContent(originalContent: string, messageEl: HTMLElement): string {
  // Do not overwrite structured JSON accordion payloads
  if (originalContent.startsWith('__')) {
    return originalContent;
  }

  const wrappers = Array.from(messageEl.querySelectorAll('[data-eaudit-table="true"]'));
  const slotContents: string[] = wrappers.map((wrapper) => {
    const tablesInSlot = Array.from(wrapper.querySelectorAll('table')).filter((t): t is HTMLTableElement => t instanceof HTMLTableElement && isPersistableTable(t));
    if (tablesInSlot.length === 0) return '';
    return tablesInSlot.map((t) => serializeTableClean(t)).join('\n\n');
  });

  // Any extra persistable tables added directly in messageEl outside [data-eaudit-table]
  const standaloneTables = Array.from(messageEl.querySelectorAll('table')).filter((t): t is HTMLTableElement => t instanceof HTMLTableElement && isPersistableTable(t) && !t.closest('[data-eaudit-table="true"]'));

  const segments = splitContentByTables(originalContent);
  const tableSegmentCount = segments.filter((s) => s.type === 'table').length;

  // If no table slots matched the original table segments (for example initial render had no wrapper), fall back to direct table list
  let result = '';
  if (tableSegmentCount === 0 && slotContents.length === 0 && standaloneTables.length === 0) {
    return originalContent;
  }

  if (tableSegmentCount > 0 && wrappers.length > 0) {
    let slotIdx = 0;
    const rebuilt: string[] = [];
    for (const seg of segments) {
      if (seg.type === 'text') {
        rebuilt.push(seg.raw);
      } else {
        const replacement = slotIdx < slotContents.length ? slotContents[slotIdx] : seg.raw;
        slotIdx++;
        if (replacement) {
          rebuilt.push(replacement);
        }
      }
    }
    // If more wrappers exist than segments (unlikely) or standalone tables were inserted by menu.js
    const extraParts: string[] = [];
    while (slotIdx < slotContents.length) {
      if (slotContents[slotIdx]) extraParts.push(slotContents[slotIdx]);
      slotIdx++;
    }
    standaloneTables.forEach((t) => {
      const serialized = serializeTableClean(t);
      if (serialized) extraParts.push(serialized);
    });

    result = rebuilt.join('\n');
    if (extraParts.length > 0) {
      result = (result.trimEnd() ? result.trimEnd() + '\n\n' : '') + extraParts.join('\n\n');
    }
  } else {
    // Fallback: append standalone tables if original content had none
    const allTables = Array.from(messageEl.querySelectorAll('table')).filter((t): t is HTMLTableElement => t instanceof HTMLTableElement && isPersistableTable(t));
    if (tableSegmentCount === 0 && allTables.length > 0) {
      const serializedAll = allTables.map((t) => serializeTableClean(t)).join('\n\n');
      result = (originalContent.trimEnd() ? originalContent.trimEnd() + '\n\n' : '') + serializedAll;
    } else {
      let tableIdx = 0;
      const rebuilt = segments.map((seg) => {
        if (seg.type === 'text') return seg.raw;
        const tbl = allTables[tableIdx++];
        return tbl ? serializeTableClean(tbl) : '';
      });
      result = rebuilt.filter((part, idx) => part !== '' || segments[idx].type === 'text').join('\n');
    }
  }

  return result.replace(/\n{3,}/g, '\n\n').trim();
}

export function collectLeadBalanceSectionTables(container: HTMLElement, existingLeadData?: LeadBalanceSavedData | null, options?: { includeAllOpen?: boolean }): LeadBalanceSavedData | null {
  if (!existingLeadData) return null;

  const sectionEls = Array.from(container.querySelectorAll('.local-excel-widget [data-lead-section-id], .lead-balance-results [data-lead-section-id]'));
  if (sectionEls.length === 0) return null;

  const nextSectionTables: Record<string, LeadBalancePersistedSectionTable> = {
    ...(existingLeadData.sectionTables || {}),
  };
  let changed = false;
  const now = Date.now();

  for (const secEl of sectionEls) {
    const sectionId = secEl.getAttribute('data-lead-section-id');
    if (!sectionId) continue;

    const tables = Array.from(secEl.querySelectorAll('table'));
    if (tables.length === 0) continue;

    const shouldCapture = Boolean(options?.includeAllOpen) || Boolean(nextSectionTables[sectionId]) || tables.some((t) => t.hasAttribute('data-lead-table-edited') || Boolean(t.querySelector('[contenteditable], [data-editable], select, input')));
    if (!shouldCapture) continue;

    tables.forEach((t) => t.setAttribute('data-lead-table-edited', 'true'));
    const tableHtml = tables.map((t) => serializeCleanTableHtml(t)).join('\n');
    if (nextSectionTables[sectionId]?.tableHtml !== tableHtml) {
      nextSectionTables[sectionId] = { tableHtml, updatedAt: now };
      changed = true;
    }
  }

  if (!changed) return null;

  return {
    ...existingLeadData,
    sectionTables: nextSectionTables,
    updatedAt: now,
  };
}

export function collectEchantillonnageSectionTables(container: HTMLElement, existingSamplingData?: EchantillonnageSavedData | null): EchantillonnageSavedData | null {
  if (!existingSamplingData) return null;

  const sectionEls = Array.from(container.querySelectorAll('.echantillonnage-accordion-widget [data-echantillonnage-section-id], .echantillonnage-accordion-mount [data-echantillonnage-section-id]'));
  if (sectionEls.length === 0) return null;

  const nextSectionTables: Record<string, SamplingPersistedSectionTable> = {
    ...(existingSamplingData.sectionTables || {}),
  };
  let changed = false;
  const now = Date.now();

  for (const secEl of sectionEls) {
    const sectionId = secEl.getAttribute('data-echantillonnage-section-id');
    if (!sectionId) continue;

    const tables = Array.from(secEl.querySelectorAll('table'));
    if (tables.length === 0) continue;

    const shouldCapture = Boolean(nextSectionTables[sectionId]) || tables.some((t) => t.hasAttribute('data-echantillonnage-table-edited') || Boolean(t.querySelector('[contenteditable], [data-editable], select, input')));
    if (!shouldCapture) continue;

    tables.forEach((t) => t.setAttribute('data-echantillonnage-table-edited', 'true'));
    const tableHtml = tables.map((t) => serializeCleanTableHtml(t)).join('\n');
    if (nextSectionTables[sectionId]?.tableHtml !== tableHtml) {
      nextSectionTables[sectionId] = { tableHtml, updatedAt: now };
      changed = true;
    }
  }

  if (!changed) return null;

  return {
    ...existingSamplingData,
    sectionTables: nextSectionTables,
    updatedAt: now,
  };
}

export async function persistMessageTablesToServer(
  targetEl: Element,
  options: {
    conversationId: string | null;
    messages: StoredMessage[];
    onLocalUpdated: (messageId: string, newContent: string) => void;
    onLeadBalanceUpdated?: (messageId: string, nextLeadData: LeadBalanceSavedData) => void;
    onSamplingUpdated?: (messageId: string, nextSamplingData: EchantillonnageSavedData) => void;
    keepalive?: boolean;
  }
): Promise<boolean> {
  const { conversationId, messages, onLocalUpdated, onLeadBalanceUpdated, onSamplingUpdated, keepalive } = options;
  if (!conversationId) return false;

  const container = findMessageContainer(targetEl);
  const messageId = getMessageIdFromContainer(container);
  if (!container || !messageId) return false;

  const msg = messages.find((m) => m.id === messageId);
  if (!msg) return false;

  const updatedContent = msg.content.startsWith('__') ? msg.content : replaceTablesInMessageContent(msg.content, container);
  const contentChanged = updatedContent !== msg.content;
  const nextLeadData = collectLeadBalanceSectionTables(container, msg.metadata?.leadBalanceData || null);
  const nextSamplingData = collectEchantillonnageSectionTables(container, msg.metadata?.samplingData || null);

  if (!contentChanged && !nextLeadData && !nextSamplingData) {
    return true;
  }

  if (contentChanged) {
    onLocalUpdated(messageId, updatedContent);
  }

  if (nextLeadData) {
    onLeadBalanceUpdated?.(messageId, nextLeadData);
    const holder = container.querySelector('.local-excel-widget, .lead-balance-results') as HTMLElement | null;
    registerLeadBalanceContext(holder, nextLeadData.results, nextLeadData.fileName, nextLeadData.sectionTables);
    document.dispatchEvent(
      new CustomEvent('eaudit:lead-balance:tables-persisted', {
        detail: { messageId, leadBalanceData: nextLeadData },
      })
    );
  }

  if (nextSamplingData) {
    onSamplingUpdated?.(messageId, nextSamplingData);
    document.dispatchEvent(
      new CustomEvent('eaudit:echantillonnage:tables-persisted', {
        detail: { messageId, samplingData: nextSamplingData },
      })
    );
  }

  const patchPayload: { content?: string; metadataPatch?: Record<string, unknown> } = {};
  if (contentChanged) {
    patchPayload.content = updatedContent;
  }
  if (nextLeadData || nextSamplingData) {
    patchPayload.metadataPatch = {
      ...(nextLeadData ? { leadBalanceData: nextLeadData } : {}),
      ...(nextSamplingData ? { samplingData: nextSamplingData } : {}),
    };
  }

  if (keepalive) {
    const token = getStoredToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    await fetch(`/api/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}`, {
      method: 'PATCH',
      credentials: 'include',
      headers,
      body: JSON.stringify(patchPayload),
      keepalive: true,
    });
    return true;
  }

  await chatApi.patchMessage(conversationId, messageId, patchPayload);
  return true;
}
