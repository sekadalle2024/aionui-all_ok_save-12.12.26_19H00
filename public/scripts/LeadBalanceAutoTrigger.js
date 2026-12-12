/**
 * LeadBalanceAutoTrigger.js - V4.0 (AIONUI Pure Frontend JS)
 * Détecte automatiquement les tables Lead_balance dans AIONUI et déclenche
 * le calcul SYSCOHADA Révisé 100% côté client (sans backend Python).
 */

(function () {
  "use strict";

  console.group("🚀 LEAD BALANCE AUTO TRIGGER V4.0 - INITIALISATION (JS FRONTEND)");
  console.log(`📅 Date: ${new Date().toISOString()}`);
  console.groupEnd();

  // ═══════════════════════════════════════════════════════════════════════
  // CONFIGURATION
  // ═══════════════════════════════════════════════════════════════════════

  const CONFIG = {
    LEAD_BALANCE: {
      triggerHeader: "Lead_balance",
      acceptedFormats: [".xlsx", ".xls"],
      maxFileSize: 20 * 1024 * 1024, // 20 MB
      description: "Lead Balance"
    },

    // Sélecteurs CSS adaptés AIONUI (avec repli Claraverse)
    SELECTORS: {
      CHAT_TABLES: "table.min-w-full, table.min-w-full.border",
      PARENT_DIV: "div.message-item, [data-eaudit-message-id], div.prose.prose-base.dark\\:prose-invert.max-w-none"
    },

    PROCESSED_ATTR: "data-lead-balance-processed"
  };

  // ═══════════════════════════════════════════════════════════════════════
  // FONCTIONS UTILITAIRES
  // ═══════════════════════════════════════════════════════════════════════

  function showNotification(message, type = "success") {
    const colors = {
      success: "linear-gradient(135deg, #4caf50, #45a049)",
      error: "linear-gradient(135deg, #f44336, #d32f2f)",
      info: "linear-gradient(135deg, #2196f3, #1976d2)",
    };

    const notification = document.createElement("div");
    notification.style.cssText = `
      position: fixed; top: 20px; right: 20px;
      background: ${colors[type] || colors.info};
      color: white; padding: 12px 20px; border-radius: 8px;
      box-shadow: 0 4px 12px rgba(0,0,0,0.15); z-index: 20000;
      font-size: 14px; opacity: 0; transform: translateY(-20px);
      transition: all 0.3s; max-width: 400px;
    `;
    notification.textContent = message;
    document.body.appendChild(notification);

    setTimeout(() => {
      notification.style.opacity = "1";
      notification.style.transform = "translateY(0)";
    }, 10);

    setTimeout(() => {
      notification.style.opacity = "0";
      notification.style.transform = "translateY(-20px)";
      setTimeout(() => notification.remove(), 300);
    }, 4000);
  }

  function isLeadBalanceTable(table) {
    if (!table || table.closest('.local-excel-widget, [data-eaudit-ignore], .lead-balance-results')) {
      return false;
    }
    const headers = Array.from(table.querySelectorAll("th"))
      .map(th => (th.textContent || "").trim());

    return headers.includes(CONFIG.LEAD_BALANCE.triggerHeader);
  }

  function openFileDialog() {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = CONFIG.LEAD_BALANCE.acceptedFormats.join(',');
      input.style.display = 'none';

      input.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        if (input.parentNode) input.parentNode.removeChild(input);
        resolve(file || null);
      });

      input.addEventListener('cancel', () => {
        if (input.parentNode) input.parentNode.removeChild(input);
        resolve(null);
      });

      document.body.appendChild(input);
      input.click();
    });
  }

  function updateTableContent(table, message) {
    const cell = table.querySelector('td');
    if (cell) {
      cell.textContent = message;
      cell.style.textAlign = 'center';
      cell.style.padding = '16px';
    }
  }

  /**
   * Calcule la Lead Balance 100% en JavaScript côté client via xlsx-republish
   */
  async function processLeadBalanceLocally(file) {
    console.group("📊 CALCUL FRONTEND LEAD BALANCE (JS)");
    console.log("📁 Fichier:", file.name, `(${(file.size / 1024).toFixed(2)} KB)`);

    if (!window.eauditMissionTemplatesAPI || typeof window.eauditMissionTemplatesAPI.processLeadBalanceFile !== 'function') {
      console.groupEnd();
      throw new Error("Module Lead Balance frontend non encore initialisé.");
    }

    const result = await window.eauditMissionTemplatesAPI.processLeadBalanceFile(file);
    console.log("✅ Résultat calculé côté client:", result);
    console.groupEnd();

    return result;
  }

  /**
   * Insère les résultats HTML sans détruire le DOM géré par React
   */
  function renderResultsBelowTable(table, html, results, filename) {
    const parentDiv = table.closest(CONFIG.SELECTORS.PARENT_DIV);
    const anchorEl = table.closest('[data-eaudit-table="true"]') || table;
    const hostParent = (anchorEl && anchorEl.parentElement) || parentDiv;

    if (!hostParent) {
      console.error("❌ Conteneur parent AIONUI non trouvé!");
      return false;
    }

    hostParent.querySelectorAll('.lead-balance-results').forEach((el) => el.remove());

    const container = document.createElement('div');
    container.className = 'lead-balance-results';
    container.setAttribute('data-eaudit-ignore', 'true');
    container.style.cssText = 'margin-top: 16px; padding: 16px; background: #fafafa; border-radius: 8px; border: 1px solid #e0e0e0; color: #1e293b;';

    const headerRow = document.createElement('div');
    headerRow.style.cssText = 'display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; margin-bottom: 16px;';

    const title = document.createElement('h3');
    title.textContent = '📊 Résultats Lead Balance';
    title.style.cssText = 'margin: 0; color: #333; font-size: 18px; font-weight: 600;';
    headerRow.appendChild(title);

    if (results && window.eauditMissionTemplatesAPI && typeof window.eauditMissionTemplatesAPI.exportLeadBalanceExcel === 'function') {
      const exportBtn = document.createElement('button');
      exportBtn.type = 'button';
      exportBtn.textContent = '📥 Exporter Excel (.xlsx)';
      exportBtn.style.cssText = 'padding: 7px 14px; border-radius: 6px; border: none; background: #059669; color: #fff; font-size: 12px; font-weight: 600; cursor: pointer;';
      exportBtn.addEventListener('click', () => {
        window.eauditMissionTemplatesAPI.exportLeadBalanceExcel(results, filename || 'lead_balance');
      });
      headerRow.appendChild(exportBtn);
    }

    container.appendChild(headerRow);

    const resultsContainer = document.createElement('div');
    resultsContainer.innerHTML = html;
    container.appendChild(resultsContainer);

    hostParent.insertBefore(container, anchorEl.nextSibling);

    if (results && window.eauditMissionTemplatesAPI && typeof window.eauditMissionTemplatesAPI.registerLeadBalanceContext === 'function') {
      window.eauditMissionTemplatesAPI.registerLeadBalanceContext(container, results, filename || 'lead_balance');
    }

    return true;
  }

  // ═══════════════════════════════════════════════════════════════════════
  // TRAITEMENT PRINCIPAL
  // ═══════════════════════════════════════════════════════════════════════

  async function processLeadBalanceTable(table) {
    console.group("🎯 TRAITEMENT LEAD BALANCE");

    if (table.getAttribute(CONFIG.PROCESSED_ATTR) === 'processing') {
      console.groupEnd();
      return;
    }

    const parentDiv = table.closest(CONFIG.SELECTORS.PARENT_DIV);
    const widgetInput = parentDiv?.querySelector('.local-excel-widget input[type="file"]');
    if (widgetInput) {
      // Le widget React LocalExcelWidget est déjà monté dans ce message : déléguer la sélection
      widgetInput.click();
      console.groupEnd();
      return;
    }

    try {
      table.setAttribute(CONFIG.PROCESSED_ATTR, 'processing');
      updateTableContent(table, '📂 Sélectionnez votre fichier Excel...');

      const file = await openFileDialog();

      if (!file) {
        updateTableContent(table, '📂 Cliquez ici pour sélectionner votre fichier Excel (.xlsx / .xls)');
        table.setAttribute(CONFIG.PROCESSED_ATTR, 'ready');
        console.groupEnd();
        return;
      }

      const lastDot = file.name.lastIndexOf('.');
      const ext = lastDot >= 0 ? file.name.substring(lastDot).toLowerCase() : '';
      if (!CONFIG.LEAD_BALANCE.acceptedFormats.includes(ext)) {
        const message = `⚠️ Format non supporté. Formats acceptés: ${CONFIG.LEAD_BALANCE.acceptedFormats.join(', ')}`;
        showNotification(message, 'error');
        updateTableContent(table, message);
        table.setAttribute(CONFIG.PROCESSED_ATTR, 'ready');
        console.groupEnd();
        return;
      }

      if (file.size > CONFIG.LEAD_BALANCE.maxFileSize) {
        const maxSizeMB = (CONFIG.LEAD_BALANCE.maxFileSize / 1024 / 1024).toFixed(0);
        const message = `⚠️ Fichier trop volumineux (max: ${maxSizeMB} MB)`;
        showNotification(message, 'error');
        updateTableContent(table, message);
        table.setAttribute(CONFIG.PROCESSED_ATTR, 'ready');
        console.groupEnd();
        return;
      }

      updateTableContent(table, `📊 Calcul frontend de ${file.name} en cours...`);
      showNotification(`📊 Traitement de ${file.name}...`, 'info');

      const result = await processLeadBalanceLocally(file);

      if (result.success && result.html) {
        let inserted = false;
        if (window.eauditMissionTemplatesAPI && typeof window.eauditMissionTemplatesAPI.saveLeadBalanceState === 'function') {
          try {
            inserted = await window.eauditMissionTemplatesAPI.saveLeadBalanceState(table, {
              fileName: file.name,
              results: result.results,
              source: 'menu',
            });
            if (inserted) {
              const anchorEl = table.closest('[data-eaudit-table="true"]') || table;
              const hostParent = (anchorEl && anchorEl.parentElement) || parentDiv;
              if (hostParent) {
                hostParent.querySelectorAll('.lead-balance-results').forEach((el) => el.remove());
              }
            }
          } catch (saveErr) {
            console.warn("⚠️ Sauvegarde metadata Lead Balance impossible, repli DOM:", saveErr);
            inserted = false;
          }
        }

        if (!inserted) {
          inserted = renderResultsBelowTable(table, result.html, result.results, file.name);
        }

        if (inserted) {
          updateTableContent(table, `✅ Lead Balance calculée (${file.name}) — cliquer pour recalculer`);
          showNotification(result.message || '✅ Lead Balance calculée avec succès!', 'success');
          table.setAttribute(CONFIG.PROCESSED_ATTR, 'completed');

          document.dispatchEvent(new CustomEvent('claraverse:lead-balance:success', {
            detail: {
              filename: file.name,
              timestamp: Date.now(),
              results: result.results
            }
          }));
        } else {
          throw new Error('Impossible d\'afficher les résultats');
        }
      } else {
        throw new Error(result.message || 'Erreur de traitement');
      }
    } catch (error) {
      console.error("❌ Erreur Lead Balance:", error);
      showNotification(`❌ Erreur: ${error.message}`, 'error');
      updateTableContent(table, `❌ Erreur: ${error.message} (cliquer pour réessayer)`);
      table.setAttribute(CONFIG.PROCESSED_ATTR, 'ready');
    }

    console.groupEnd();
  }

  // ═══════════════════════════════════════════════════════════════════════
  // DÉTECTION AUTOMATIQUE
  // ═══════════════════════════════════════════════════════════════════════

  function addCellClickHandler(table) {
    if (table.getAttribute('data-lead-balance-click-bound') === 'true') return;
    const cell = table.querySelector('td');
    if (cell) {
      table.setAttribute('data-lead-balance-click-bound', 'true');
      cell.style.cursor = 'pointer';
      cell.title = 'Cliquer pour sélectionner un fichier Excel (.xlsx / .xls)';

      cell.addEventListener('click', function () {
        const currentStatus = table.getAttribute(CONFIG.PROCESSED_ATTR);
        if (currentStatus === 'processing') {
          return;
        }
        processLeadBalanceTable(table);
      });
    }
  }

  function scanAndProcess() {
    const allTables = document.querySelectorAll(CONFIG.SELECTORS.CHAT_TABLES);

    allTables.forEach((table) => {
      if (isLeadBalanceTable(table) && !table.getAttribute(CONFIG.PROCESSED_ATTR)) {
        addCellClickHandler(table);
        table.setAttribute(CONFIG.PROCESSED_ATTR, 'ready');
      }
    });
  }

  function setupMutationObserver() {
    let scanTimeout = null;

    const observer = new MutationObserver((mutations) => {
      let shouldScan = false;

      mutations.forEach((mutation) => {
        if (mutation.type === "childList" && mutation.addedNodes.length > 0) {
          mutation.addedNodes.forEach((node) => {
            if (node.nodeType === Node.ELEMENT_NODE) {
              if (node.tagName === "TABLE" || node.querySelector?.("table")) {
                shouldScan = true;
              }
            }
          });
        }
      });

      if (shouldScan && !scanTimeout) {
        scanTimeout = setTimeout(() => {
          scanAndProcess();
          scanTimeout = null;
        }, 350);
      }
    });

    observer.observe(document.body, { childList: true, subtree: true });
  }

  // ═══════════════════════════════════════════════════════════════════════
  // API GLOBALE
  // ═══════════════════════════════════════════════════════════════════════

  window.LeadBalanceAutoTrigger = {
    scan: scanAndProcess,
    config: CONFIG,
    version: "4.0.0",

    triggerFromContextMenu: function (table) {
      if (table && isLeadBalanceTable(table)) {
        table.removeAttribute(CONFIG.PROCESSED_ATTR);
        processLeadBalanceTable(table);
      }
    },

    test: function () {
      scanAndProcess();
    },

    reset: function () {
      document.querySelectorAll(`[${CONFIG.PROCESSED_ATTR}]`).forEach(t => {
        t.removeAttribute(CONFIG.PROCESSED_ATTR);
        t.removeAttribute('data-lead-balance-ready');
        t.removeAttribute('data-lead-balance-click-bound');
      });
    }
  };

  function init() {
    setupMutationObserver();
    setTimeout(scanAndProcess, 800);
    setInterval(() => {
      const tables = document.querySelectorAll(CONFIG.SELECTORS.CHAT_TABLES);
      const unprocessed = Array.from(tables).filter(t =>
        isLeadBalanceTable(t) && !t.getAttribute(CONFIG.PROCESSED_ATTR)
      );
      if (unprocessed.length > 0) {
        scanAndProcess();
      }
    }, 3000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
