import * as XLSX from 'xlsx-republish';
import type { ClaraAttachmentPayload } from '../types';

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/^data:[^;]+;base64,/, '');
  const binaryStr = atob(clean);
  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return bytes;
}

function escapeHtml(raw: string): string {
  return raw.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * Downloads an attachment file cleanly: uses exact original binary when available,
 * or reconstructs an authentic Excel (.xlsx), Word (.doc), JSON, or TXT file from extracted data.
 */
export function downloadAttachmentFile(att: ClaraAttachmentPayload): void {
  const fileName = att.filename || att.name || 'document';

  if (att.rawBase64 && att.rawBase64.trim()) {
    try {
      const bytes = base64ToUint8Array(att.rawBase64);
      const bufferCopy = new Uint8Array(bytes).buffer;
      const blob = new Blob([bufferCopy], { type: att.mimeType || 'application/octet-stream' });
      triggerBlobDownload(blob, fileName);
      return;
    } catch {
      // Fallback to structured reconstruction below
    }
  }

  if (att.type === 'excel') {
    const wb = XLSX.utils.book_new();
    let sheetAdded = false;

    if (att.sheets && Object.keys(att.sheets).length > 0) {
      Object.entries(att.sheets).forEach(([sheetName, rows], idx) => {
        const ws = XLSX.utils.json_to_sheet(rows.length > 0 ? rows : [{ Info: '' }]);
        const safeName = (sheetName || `Feuille_${idx + 1}`).replace(/[\\/?*[\]:]/g, '_').slice(0, 31);
        XLSX.utils.book_append_sheet(wb, ws, safeName || `Feuille_${idx + 1}`);
        sheetAdded = true;
      });
    } else if (att.tables && att.tables.length > 0) {
      att.tables.forEach((tblObj, idx) => {
        const entry = Object.entries(tblObj)[0];
        if (!entry) return;
        const [tblName, rows] = entry;
        const ws = XLSX.utils.json_to_sheet(rows.length > 0 ? rows : [{ Info: '' }]);
        const safeName = tblName.replace(/[\\/?*[\]:]/g, '_').slice(0, 31) || `Table_${idx + 1}`;
        XLSX.utils.book_append_sheet(wb, ws, safeName);
        sheetAdded = true;
      });
    }

    if (!sheetAdded) {
      const ws = XLSX.utils.json_to_sheet([{ Contenu: att.extractedText || fileName }]);
      XLSX.utils.book_append_sheet(wb, ws, 'Donnees');
    }

    const targetName = /\.(xlsx|xls|csv)$/i.test(fileName) ? fileName.replace(/\.(xls|csv)$/i, '.xlsx') : `${fileName}.xlsx`;
    XLSX.writeFile(wb, targetName);
    return;
  }

  if (att.type === 'json') {
    const content = att.extractedText || JSON.stringify(att.hierarchicalData || {}, null, 2);
    triggerBlobDownload(new Blob([content], { type: 'application/json;charset=utf-8' }), fileName);
    return;
  }

  if (att.type === 'word') {
    const sectionsHtml =
      att.hierarchicalData && Object.keys(att.hierarchicalData).length > 0
        ? Object.entries(att.hierarchicalData)
            .map(([k, v]) => {
              if (Array.isArray(v)) {
                const rows = v.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'));
                if (rows.length === 0) return '';
                const cols = Object.keys(rows[0]);
                const head = `<tr>${cols.map((c) => `<th style="border:1px solid #cbd5e1;padding:6px;background:#f1f5f9;">${escapeHtml(c)}</th>`).join('')}</tr>`;
                const body = rows.map((r) => `<tr>${cols.map((c) => `<td style="border:1px solid #cbd5e1;padding:6px;">${escapeHtml(String(r[c] ?? ''))}</td>`).join('')}</tr>`).join('');
                return `<h3>${escapeHtml(k)}</h3><table style="border-collapse:collapse;width:100%;margin-bottom:12px;">${head}${body}</table>`;
              }
              return `<h3>${escapeHtml(k)}</h3><p>${escapeHtml(String(v ?? '')).replace(/\n/g, '<br/>')}</p>`;
            })
            .join('\n')
        : `<p>${escapeHtml(att.extractedText || '').replace(/\n/g, '<br/>')}</p>`;

    const docHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(fileName)}</title></head><body style="font-family:Segoe UI,Arial,sans-serif;font-size:11pt;">${sectionsHtml}</body></html>`;
    const targetName = /\.(docx?|rtf)$/i.test(fileName) ? fileName.replace(/\.docx$/i, '.doc') : `${fileName}.doc`;
    triggerBlobDownload(new Blob(['\ufeff', docHtml], { type: 'application/msword;charset=utf-8' }), targetName);
    return;
  }

  const textName = /\.pdf$/i.test(fileName) ? fileName.replace(/\.pdf$/i, '.txt') : fileName;
  triggerBlobDownload(new Blob([att.extractedText || ''], { type: 'text/plain;charset=utf-8' }), textName);
}
