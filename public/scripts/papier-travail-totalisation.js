/**
 * Module Totalisation - Papier de Travail ClaraVerse
 * Invisible par défaut, activable/actualisable via le menu contextuel ("Papier de travail").
 * Supporte les séparateurs de milliers français/points (ex: 921.349.701, 17 450 000)
 * et se recalcule automatiquement lors des modifications de cellules.
 */

(function () {
  "use strict";

  console.log("📊 [Totalisation] Module chargé - v2.0");

  class TotalisationManager {
    constructor() {
      this.storageKey = "claraverse_totalisation_data";
      this.totalisationTables = new Map();
      this.tableObservers = new Map();
      this.init();
    }

    init() {
      this.setupAutoRestore();
      this.setupGlobalCommands();
    }

    setupAutoRestore() {
      const runRestore = () => setTimeout(() => this.restoreAllTotalisations(), 120);
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", runRestore);
      } else {
        runRestore();
      }
      window.addEventListener("papierTravailRendered", runRestore);
      document.addEventListener("claraverse:sync:ready", runRestore);
    }

    setupGlobalCommands() {
      window.totalisationCommands = {
        showStorage: () => this.showStorage(),
        processAll: () => this.processAllTables(),
        restoreAll: () => this.restoreAllTotalisations(),
        clearStorage: () => this.clearStorage(),
      };
    }

    normalizeNumericString(value) {
      if (value === null || value === undefined) return null;
      let str = String(value)
        .replace(/[\s\u00A0\u202F]+/g, "")
        .replace(/(fcfa|xof|eur|usd|[€$£¥])/gi, "")
        .trim();

      if (!str || str === "-" || str === "+" || str === "N/A") return null;
      // Rejeter les dates, références crochetées ou textes
      if (!/^[+-]?\d+(?:[.,]\d+)*$/.test(str)) return null;

      const dotCount = (str.match(/\./g) || []).length;
      const commaCount = (str.match(/,/g) || []).length;

      if (dotCount > 0 && commaCount > 0) {
        const lastDot = str.lastIndexOf(".");
        const lastComma = str.lastIndexOf(",");
        if (lastComma > lastDot) {
          const decimals = str.slice(lastComma + 1);
          str = str.replace(/\./g, "");
          str = decimals.length === 3 && dotCount > 0 ? str.replace(/,/g, "") : str.replace(/,/g, ".");
        } else {
          const decimals = str.slice(lastDot + 1);
          str = str.replace(/,/g, "");
          if (decimals.length === 3 && commaCount > 0) str = str.replace(/\./g, "");
        }
      } else if (dotCount > 1) {
        // Ex: 921.349.701 ou 1.193.793.481 -> séparateurs de milliers
        str = str.replace(/\./g, "");
      } else if (commaCount > 1) {
        // Ex: 1,193,793 -> séparateurs de milliers
        str = str.replace(/,/g, "");
      } else if (dotCount === 1) {
        // Ex: 3.000 ou 6.750 ou 10.550 -> en notation française/audit, exactement 3 chiffres après un seul point = milliers
        if (/^[+-]?\d{1,3}\.\d{3}$/.test(str)) {
          str = str.replace(".", "");
        }
      } else if (commaCount === 1) {
        if (/^[+-]?\d{1,3},\d{3}$/.test(str)) {
          str = str.replace(",", "");
        } else {
          str = str.replace(",", ".");
        }
      }

      const num = parseFloat(str);
      return Number.isFinite(num) ? num : null;
    }

    isNumericValue(value) {
      return this.normalizeNumericString(value) !== null;
    }

    parseNumericValue(value) {
      const parsed = this.normalizeNumericString(value);
      return parsed === null ? 0 : parsed;
    }

    formatNumber(num) {
      if (!Number.isFinite(num)) return "0";
      const rounded = Math.round(num * 100) / 100;
      const isInteger = Math.abs(rounded - Math.round(rounded)) < 0.005;
      return rounded.toLocaleString("fr-FR", {
        minimumFractionDigits: isInteger ? 0 : 2,
        maximumFractionDigits: isInteger ? 0 : 2,
      });
    }

    getHeaders(table) {
      const theadRows = table.querySelectorAll("thead tr");
      if (theadRows.length > 0) {
        const lastRow = theadRows[theadRows.length - 1];
        const cells = Array.from(lastRow.querySelectorAll("th, td"));
        if (cells.length > 0) return cells;
      }
      return Array.from(table.querySelectorAll("tr:first-child th, tr:first-child td"));
    }

    getDataRows(table) {
      const tbody = table.querySelector("tbody");
      const candidates = tbody
        ? Array.from(tbody.querySelectorAll(":scope > tr"))
        : Array.from(table.querySelectorAll("tr")).slice(1);
      return candidates.filter(
        (row) => !row.hasAttribute("data-totalisation-row") && !row.classList.contains("claraverse-totalisation-row")
      );
    }

    detectNumericColumns(table) {
      const headers = this.getHeaders(table);
      const rows = this.getDataRows(table);
      if (rows.length === 0 || headers.length === 0) return [];

      const excludedPatterns = [
        /\bassertion\b/i,
        /\bconclusion\b/i,
        /^ctr\s*\d*$/i,
        /\bdescription\b/i,
        /\bnature\b/i,
        /\bcompte\b/i,
        /\blibell[eé]\b/i,
        /\bintitul[eé]\b/i,
        /\btransaction\b/i,
        /^(?:no|n°|num[eé]ro)$/i,
        /\bdate\b/i,
        /x-?ref/i,
        /^r[eé]f\.?/i,
        /\bcaissier\b/i,
        /\bjustification\b/i,
        /\bsig\./i,
      ];

      const numericColumns = [];

      headers.forEach((header, colIndex) => {
        const headerText = header.textContent.trim().toLowerCase();
        if (excludedPatterns.some((pattern) => pattern.test(headerText))) return;

        let numericCount = 0;
        let totalCount = 0;

        rows.forEach((row) => {
          const cells = row.querySelectorAll("td");
          if (cells[colIndex]) {
            const value = cells[colIndex].textContent.trim();
            if (value !== "") {
              totalCount++;
              if (this.isNumericValue(value)) {
                numericCount++;
              }
            }
          }
        });

        if (totalCount > 0 && numericCount / totalCount >= 0.5) {
          numericColumns.push({ index: colIndex, header: headerText });
        }
      });

      return numericColumns;
    }

    calculateTotals(table, numericColumns) {
      const rows = this.getDataRows(table);
      const totals = {};

      numericColumns.forEach((col) => {
        let sum = 0;
        rows.forEach((row) => {
          const cells = row.querySelectorAll("td");
          if (cells[col.index]) {
            sum += this.parseNumericValue(cells[col.index].textContent);
          }
        });
        totals[col.index] = sum;
      });

      return totals;
    }

    createTotalisationRow(table, numericColumns, totals) {
      const headers = this.getHeaders(table);
      const totalRow = document.createElement("tr");
      totalRow.className = "claraverse-totalisation-row";
      totalRow.dataset.totalisationRow = "true";

      headers.forEach((_, colIndex) => {
        const td = document.createElement("td");
        if (colIndex === 0) {
          td.textContent = "Totalisation";
          td.style.cssText = "font-weight: 800; text-align: left; color: #6b1102; background: #fff9e6;";
        } else if (totals[colIndex] !== undefined) {
          td.textContent = this.formatNumber(totals[colIndex]);
          td.dataset.total = String(totals[colIndex]);
          td.dataset.columnIndex = String(colIndex);
          td.style.cssText = "font-weight: 700; text-align: right; color: #111827; background: #fff9e6;";
        } else {
          td.textContent = "";
          td.style.cssText = "background: #fffdf5;";
        }
        totalRow.appendChild(td);
      });

      return totalRow;
    }

    generateDeterministicTableId(table) {
      if (table.dataset.tableId) return table.dataset.tableId;
      const headerText = this.getHeaders(table)
        .map((h) => h.textContent.trim())
        .join("__")
        .replace(/\s+/g, "_");
      let hash = 0;
      for (let i = 0; i < headerText.length; i++) {
        hash = (hash << 5) - hash + headerText.charCodeAt(i);
        hash |= 0;
      }
      const id = `table_${Math.abs(hash).toString(36)}`;
      table.dataset.tableId = id;
      return id;
    }

    ajouterTotalisation(table) {
      if (!table) return null;

      const existingTotal = table.querySelector('[data-totalisation-row="true"]');
      if (existingTotal) {
        return this.actualiserTotalisation(table);
      }

      const numericColumns = this.detectNumericColumns(table);
      if (numericColumns.length === 0) {
        console.warn("📊 [Totalisation] Aucune colonne numérique détectée");
        return null;
      }

      const totals = this.calculateTotals(table, numericColumns);
      const totalRow = this.createTotalisationRow(table, numericColumns, totals);

      const tbody = table.querySelector("tbody");
      if (tbody) {
        tbody.appendChild(totalRow);
      } else {
        table.appendChild(totalRow);
      }

      const tableId = this.generateDeterministicTableId(table);
      this.totalisationTables.set(tableId, totalRow);
      this.setupTableObserver(table);
      this.saveTotalisation(table);

      return totalRow;
    }

    actualiserTotalisation(table) {
      if (!table) return null;
      const existingTotal = table.querySelector('[data-totalisation-row="true"]');
      if (existingTotal) existingTotal.remove();
      return this.ajouterTotalisation(table);
    }

    supprimerTotalisation(table) {
      if (!table) return;
      const totalRow = table.querySelector('[data-totalisation-row="true"]');
      if (totalRow) {
        totalRow.remove();
        if (table.dataset.tableId) {
          this.totalisationTables.delete(table.dataset.tableId);
        }
        this.removeTotalisationFromStorage(table);
      }
    }

    toggleTotalisation(table) {
      if (!table) return null;
      const existing = table.querySelector('[data-totalisation-row="true"]');
      if (existing) {
        this.supprimerTotalisation(table);
        return { active: false };
      }
      const added = this.ajouterTotalisation(table);
      return { active: Boolean(added), row: added };
    }

    setupTableObserver(table) {
      if (table.dataset.totalisationObserver === "true") return;

      const observer = new MutationObserver((mutations) => {
        const shouldUpdate = mutations.some((mutation) => {
          const target = mutation.target;
          if (target instanceof Element && target.closest('[data-totalisation-row="true"]')) return false;
          if (target.parentElement && target.parentElement.closest('[data-totalisation-row="true"]')) return false;
          return mutation.type === "characterData" || mutation.type === "childList";
        });

        if (shouldUpdate && table.querySelector('[data-totalisation-row="true"]')) {
          clearTimeout(table._totalisationUpdateTimeout);
          table._totalisationUpdateTimeout = setTimeout(() => {
            this.actualiserTotalisation(table);
          }, 350);
        }
      });

      observer.observe(table, { childList: true, subtree: true, characterData: true });
      table.dataset.totalisationObserver = "true";
      this.tableObservers.set(table, observer);
    }

    saveTotalisation(table) {
      try {
        const tableId = this.generateDeterministicTableId(table);
        const data = this.loadAllData();
        data[tableId] = { timestamp: Date.now(), hasTotalisation: true };
        localStorage.setItem(this.storageKey, JSON.stringify(data));
      } catch (error) {
        console.error("❌ [Totalisation] Erreur de sauvegarde:", error);
      }
    }

    removeTotalisationFromStorage(table) {
      try {
        const tableId = table.dataset.tableId;
        if (!tableId) return;
        const data = this.loadAllData();
        delete data[tableId];
        localStorage.setItem(this.storageKey, JSON.stringify(data));
      } catch (error) {
        console.error("❌ [Totalisation] Erreur de suppression:", error);
      }
    }

    loadAllData() {
      try {
        const data = localStorage.getItem(this.storageKey);
        return data ? JSON.parse(data) : {};
      } catch {
        return {};
      }
    }

    restoreAllTotalisations() {
      const data = this.loadAllData();
      const tableIds = Object.keys(data);
      if (tableIds.length === 0) return;

      document.querySelectorAll("table").forEach((table) => {
        if (
          table.classList.contains("claraverse-schema-calcul") ||
          table.classList.contains("claraverse-cross-ref-horizontale") ||
          table.classList.contains("claraverse-conso-table")
        ) {
          return;
        }
        const id = this.generateDeterministicTableId(table);
        if (data[id]?.hasTotalisation && !table.querySelector('[data-totalisation-row="true"]')) {
          this.ajouterTotalisation(table);
        }
      });
    }

    processAllTables() {
      this.restoreAllTotalisations();
    }

    showStorage() {
      return this.loadAllData();
    }

    clearStorage() {
      localStorage.removeItem(this.storageKey);
    }
  }

  const totalisationManager = new TotalisationManager();

  window.PapierTravailTotalisation = {
    ajouterTotalisation: (table) => totalisationManager.ajouterTotalisation(table),
    actualiserTotalisation: (table) => totalisationManager.actualiserTotalisation(table),
    supprimerTotalisation: (table) => totalisationManager.supprimerTotalisation(table),
    toggleTotalisation: (table) => totalisationManager.toggleTotalisation(table),
    restoreAll: () => totalisationManager.restoreAllTotalisations(),
  };

  console.log("✅ [Totalisation] Module prêt - window.PapierTravailTotalisation disponible");
})();
