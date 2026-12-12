/**
 * Screen Manager for E-audit / Claraverse
 * Manages Widescreen vs Middle screen vs Normal screen modes natively
 */

export type ScreenMode = 'wide' | 'middle' | 'normal';

let widescreenObserver: MutationObserver | null = null;
let adjustTimeout: ReturnType<typeof setTimeout> | null = null;
let resizeListenerAttached = false;

const USER_SCROLL_PAUSE_MS = 800;
let userScrollPauseUntil = 0;
let userScrollListenerAttached = false;
let currentAppliedTargetWidth = 0;

function attachUserScrollGuard(): void {
  if (userScrollListenerAttached) return;
  userScrollListenerAttached = true;
  document.addEventListener(
    'scroll',
    () => {
      userScrollPauseUntil = Date.now() + USER_SCROLL_PAUSE_MS;
    },
    { passive: true, capture: true }
  );
}

export function getCurrentScreenMode(): ScreenMode {
  try {
    const saved = localStorage.getItem('clara-screen-mode');
    if (saved === 'wide') return 'wide';
    if (saved === 'middle') return 'middle';
  } catch {
    // ignore
  }
  return 'normal';
}

export function isModelizedTable(table: HTMLTableElement): boolean {
  const headers = Array.from(table.querySelectorAll('th, td'))
    .slice(0, 30)
    .map((c) => c.textContent?.toLowerCase().trim() || '');
  if (headers.length > 0) {
    const hasKeyword = headers.some((h) => {
      if (h.includes('conclusion')) return true;
      if (h.includes('assertion')) return true;
      if (h.includes('ecart') || h.includes('écart')) return true;
      if (h.includes('resultat') || h.includes('résultat')) return true;
      if (/ctr\s*\d*/i.test(h)) return true;
      if (h.includes('table de consolidation') || h.includes('consolidation')) return true;
      if (h.includes('cross reference') || h.includes('cross references')) return true;
      return false;
    });
    if (hasKeyword) return true;
  }
  const firstRowCells = table.querySelectorAll('tr:first-child th, tr:first-child td');
  return firstRowCells.length >= 5;
}

function ensureStyleTagInjected(): void {
  let styleTag = document.getElementById('clara-widescreen-styles');
  if (!styleTag) {
    styleTag = document.createElement('style');
    styleTag.id = 'clara-widescreen-styles';
    styleTag.innerHTML = `
      html, body {
        overflow-x: hidden !important;
      }

      body[data-clara-screen-mode="wide"] .flex-1.overflow-y-auto,
      body[data-clara-screen-mode="wide"] .flex-1.overflow-y-auto * {
        overflow-anchor: none !important;
      }

      body[data-clara-screen-mode="wide"] .flex-1.overflow-y-auto {
        padding-left: 10px !important;
        padding-right: 10px !important;
        overflow-anchor: none !important;
      }

      body[data-clara-screen-mode="wide"] [data-widescreen-target="container"] {
        max-width: var(--clara-target-width) !important;
        width: 98% !important;
        margin-left: auto !important;
        margin-right: auto !important;
        box-sizing: border-box !important;
        transition: max-width 0.25s ease-out;
      }

      body[data-clara-screen-mode="wide"] [data-widescreen-target="bubble"] {
        max-width: 100% !important;
        width: 100% !important;
        min-width: 0 !important;
        box-sizing: border-box !important;
      }

      body[data-clara-screen-mode="wide"] [data-widescreen-target="bubble-inner"] {
        width: 100% !important;
        max-width: 100% !important;
        padding-left: 10px !important;
        padding-right: 10px !important;
        box-sizing: border-box !important;
        overflow-x: auto !important;
      }

      body[data-clara-screen-mode="wide"] .prose table {
        width: 100% !important;
        table-layout: auto !important;
        box-sizing: border-box !important;
      }

      body[data-clara-screen-mode="wide"] .prose div:has(> table) {
        max-width: 100% !important;
        width: 100% !important;
        overflow-x: auto !important;
        box-sizing: border-box !important;
        padding-right: 8px !important;
        scrollbar-width: thin !important;
      }
    `;
    document.head.appendChild(styleTag);
  }
}

function getTableNaturalWidth(table: HTMLTableElement): number {
  try {
    const clone = table.cloneNode(true) as HTMLTableElement;
    clone.style.position = 'fixed';
    clone.style.visibility = 'hidden';
    clone.style.pointerEvents = 'none';
    clone.style.width = 'max-content';
    clone.style.maxWidth = 'none';
    clone.style.tableLayout = 'auto';
    clone.style.top = '-9999px';
    clone.style.left = '-9999px';
    clone.style.zIndex = '-1000';
    document.body.appendChild(clone);
    const measuredWidth = clone.scrollWidth || clone.offsetWidth || Math.ceil(clone.getBoundingClientRect().width);
    document.body.removeChild(clone);
    return Math.max(measuredWidth, 1200);
  } catch {
    return table.scrollWidth || 1200;
  }
}

function applyScreenMode(widthMultiplier: number): void {
  const tables = Array.from(document.querySelectorAll('table'));
  const modelizedTables = tables.filter(isModelizedTable);

  let maxTableNaturalWidth = 0;
  modelizedTables.forEach((table) => {
    const naturalWidth = getTableNaturalWidth(table);
    const neededWidth = naturalWidth + 40;
    if (neededWidth > maxTableNaturalWidth) {
      maxTableNaturalWidth = neededWidth;
    }
  });

  const viewportWidth = window.innerWidth || document.documentElement.clientWidth || 1920;
  const maxSafeViewportWidth = Math.max(800, viewportWidth - 14);
  const baseTargetWidth = maxTableNaturalWidth > 0 ? Math.max(maxTableNaturalWidth, 1400) : maxSafeViewportWidth;
  const rawTargetWidth = Math.round(baseTargetWidth * widthMultiplier);
  const effectiveWidth = Math.min(rawTargetWidth, maxSafeViewportWidth);

  ensureStyleTagInjected();

  if (currentAppliedTargetWidth !== effectiveWidth) {
    currentAppliedTargetWidth = effectiveWidth;
    document.body.style.setProperty('--clara-target-width', `${effectiveWidth}px`);
  }

  if (document.body.getAttribute('data-clara-screen-mode') !== 'wide') {
    document.body.setAttribute('data-clara-screen-mode', 'wide');
  }

  if (!resizeListenerAttached) {
    resizeListenerAttached = true;
    window.addEventListener('resize', () => {
      const mode = getCurrentScreenMode();
      if (mode === 'wide' || mode === 'middle') {
        debouncedAdjust();
      }
    });
  }

  attachUserScrollGuard();
}

export function adjustToWideScreen(): void {
  applyScreenMode(1.0);
}

export function adjustToMiddleScreen(): void {
  applyScreenMode(0.9);
}

export function restoreNormalScreen(): void {
  document.body.removeAttribute('data-clara-screen-mode');
  currentAppliedTargetWidth = 0;
  const styleTag = document.getElementById('clara-widescreen-styles');
  if (styleTag) {
    styleTag.remove();
  }
}

export function debouncedAdjust(): void {
  if (adjustTimeout) clearTimeout(adjustTimeout);
  adjustTimeout = setTimeout(() => {
    const mode = getCurrentScreenMode();
    if (mode === 'normal') return;
    if (Date.now() < userScrollPauseUntil) return;
    if (mode === 'wide') {
      adjustToWideScreen();
    } else if (mode === 'middle') {
      adjustToMiddleScreen();
    }
  }, 50);
}

function startWidescreenObserver(): void {
  if (!widescreenObserver) {
    widescreenObserver = new MutationObserver((mutations) => {
      let hasNewTables = false;
      for (const mutation of mutations) {
        if (mutation.addedNodes.length > 0) {
          for (let i = 0; i < mutation.addedNodes.length; i++) {
            const node = mutation.addedNodes[i];
            if (node.nodeType === Node.ELEMENT_NODE) {
              const el = node as HTMLElement;
              if (el.tagName === 'TABLE' || el.querySelector?.('table')) {
                hasNewTables = true;
                break;
              }
            }
          }
        }
        if (hasNewTables) break;
      }
      if (hasNewTables) {
        debouncedAdjust();
      }
    });
  }

  widescreenObserver.disconnect();
  widescreenObserver.observe(document.body, {
    childList: true,
    subtree: true,
  });
}

export function setScreenMode(mode: ScreenMode): void {
  try {
    localStorage.setItem('clara-screen-mode', mode);
  } catch {
    // ignore
  }

  if (mode === 'wide') {
    currentAppliedTargetWidth = 0;
    adjustToWideScreen();
    startWidescreenObserver();
  } else if (mode === 'middle') {
    currentAppliedTargetWidth = 0;
    adjustToMiddleScreen();
    startWidescreenObserver();
  } else {
    if (widescreenObserver) {
      widescreenObserver.disconnect();
    }
    restoreNormalScreen();
  }

  window.dispatchEvent(new CustomEvent('clara-screen-mode-changed', { detail: { mode } }));
}

export function initializeScreenMode(): void {
  const mode = getCurrentScreenMode();
  if (mode === 'wide' || mode === 'middle') {
    currentAppliedTargetWidth = 0;
    if (mode === 'wide') {
      adjustToWideScreen();
    } else {
      adjustToMiddleScreen();
    }
    startWidescreenObserver();
  }
}
