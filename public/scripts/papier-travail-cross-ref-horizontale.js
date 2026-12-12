/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * PAPIER DE TRAVAIL - CROSS RÉFÉRENCE HORIZONTALE
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Ajoute une ligne horizontale de cross-références ([A01], [A02], [A03]...)
 * alignée juste en dessous de la table principale de test (et de Totalisation).
 */

(function () {
  "use strict";

  console.log("📎 [Cross Ref] Module chargé - v2.0");

  const CONFIG = {
    storageKey: "claraverse_cross_ref_data",
    autoSaveDelay: 400,
    debugMode: false,
  };

  const debug = {
    log: (...args) => CONFIG.debugMode && console.log("📎 [Cross Ref]", ...args),
    error: (...args) => console.error("❌ [Cross Ref]", ...args),
    warn: (...args) => console.warn("⚠️ [Cross Ref]", ...args),
  };

  class CrossRefHorizontaleManager {
    constructor() {
      this.processedTables = new WeakSet();
      this.saveTimeout = null;
      this.isInitialized = false;
      this.storageKey = CONFIG.storageKey;
      this.autoSaveDelay = CONFIG.autoSaveDelay;
      this.crossRefObservers = new Map();
    }

    init() {
      if (this.isInitialized) return;
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => this.start());
      } else {
        this.start();
      }
    }

    start() {
      this.startMonitoring();
      this.setupEventListeners();
      this.isInitialized = true;
    }

    setupEventListeners() {
      window.addEventListener("papierTravailRendered", () => {
        setTimeout(() => this.processAllTables(), 80);
      });
      document.addEventListener("claraverse:sync:ready", () => {
        setTimeout(() => this.processAllTables(), 120);
      });
      window.addEventListener("resize", () => {
        this.syncAllCrossRefWidths();
      });
    }

    startMonitoring() {
      this.processAllTables();
      this.setupMutationObserver();
      this.intervalId = setInterval(() => {
        this.processAllTables();
      }, 2000);
    }

    setupMutationObserver() {
      if (this.observer) this.observer.disconnect();
      let timer = null;

      this.observer = new MutationObserver((mutations) => {
        const hasNewTables = mutations.some((m) =>
          Array.from(m.addedNodes).some(
            (node) =>
              node.nodeType === Node.ELEMENT_NODE &&
              !node.classList?.contains("claraverse-schema-calcul") &&
              !node.classList?.contains("claraverse-cross-ref-horizontale") &&
              (node.tagName === "TABLE" || (node.querySelector && node.querySelector("table")))
          )
        );
        if (hasNewTables) {
          clearTimeout(timer);
          timer = setTimeout(() => this.processAllTables(), 220);
        }
      });

      this.observer.observe(document.body, { childList: true, subtree: true });
    }

    processAllTables() {
      const chatDivs = document.querySelectorAll('div.prose, div[class*="prose"], .papier-travail-container');
      chatDivs.forEach((div) => this.processDivTables(div));
    }

    processDivTables(div) {
      const tables = Array.from(div.querySelectorAll("table")).filter(
        (t) =>
          !t.classList.contains("claraverse-schema-calcul") &&
          !t.classList.contains("claraverse-cross-ref-horizontale") &&
          !t.classList.contains("claraverse-conso-table") &&
          !t.closest(".contextual-menu-accordion, .local-excel-widget, .echantillonnage-accordion-widget")
      );

      if (tables.length < 2) return;

      let table2 = null;
      let natureDeTest = null;
      for (const table of tables) {
        const result = this.extractNatureDeTest(table);
        if (result) {
          table2 = table;
          natureDeTest = result;
          break;
        }
      }

      if (!table2 || !natureDeTest) return;

      let tablePrincipale = null;
      for (let i = tables.length - 1; i >= 0; i--) {
        const table = tables[i];
        if (table === table2) continue;
        if (this.isModelizedTable(table)) {
          tablePrincipale = table;
          break;
        }
      }

      if (!tablePrincipale) return;
      if (tablePrincipale.dataset.crossRefDeleted === "true") return;
      if (this.findExistingCrossRef(tablePrincipale)) return;
      if (this.processedTables.has(tablePrincipale)) return;

      const crossRefTable = this.createCrossRefHorizontale(tablePrincipale, natureDeTest, div);
      if (crossRefTable) {
        this.processedTables.add(tablePrincipale);
        const allData = this.loadAllData();
        const tableId = tablePrincipale.dataset.tableId || this.generateTableId(tablePrincipale);
        const savedEntry = allData[crossRefTable.dataset.crossRefId] || Object.values(allData).find((e) => e && e.forTable === tableId);
        if (savedEntry) {
          this.restoreCrossRefValues(crossRefTable, savedEntry);
        } else {
          this.saveCrossRefDataNow(crossRefTable);
        }
      }
    }

    createCrossRefForTable(tablePrincipale, natureDeTest) {
      if (!tablePrincipale) return null;
      delete tablePrincipale.dataset.crossRefDeleted;
      const existing = this.findExistingCrossRef(tablePrincipale);
      if (existing) existing.remove();
      const parentDiv = tablePrincipale.closest('div.prose, div[class*="prose"], .papier-travail-container') || document.body;
      const crossRefTable = this.createCrossRefHorizontale(tablePrincipale, natureDeTest, parentDiv);
      if (crossRefTable) {
        this.processedTables.add(tablePrincipale);
        this.saveCrossRefDataNow(crossRefTable);
        return crossRefTable;
      }
      return null;
    }

    deleteCrossRefForTable(tablePrincipale) {
      if (!tablePrincipale) return;
      const tableId = tablePrincipale.dataset.tableId || this.generateTableId(tablePrincipale);
      tablePrincipale.dataset.crossRefDeleted = "true";
      this.processedTables.add(tablePrincipale);
      const existingCrossRef = this.findExistingCrossRef(tablePrincipale);
      if (existingCrossRef) existingCrossRef.remove();

      const allData = this.loadAllData();
      let changed = false;
      Object.keys(allData).forEach((k) => {
        if (allData[k] && allData[k].forTable === tableId) {
          delete allData[k];
          changed = true;
        }
      });
      if (changed) this.saveAllData(allData);
    }

    extractNatureDeTest(table) {
      if (!table) return null;
      const rows = table.querySelectorAll("tr");

      for (let r = 0; r < rows.length; r++) {
        const cells = rows[r].querySelectorAll("td, th");
        for (let i = 0; i < cells.length - 1; i++) {
          const txt = cells[i].textContent.trim().toLowerCase();
          if (txt.includes("nature") && txt.includes("test")) {
            const val = cells[i + 1].textContent.trim();
            if (val && !val.toLowerCase().includes("nature")) return val;
          }
        }
      }

      for (let r = 0; r < rows.length; r++) {
        const cells = rows[r].querySelectorAll("td, th");
        for (let c = 0; c < cells.length; c++) {
          const txt = cells[c].textContent.trim().toLowerCase();
          if (txt.includes("nature") && txt.includes("test")) {
            for (let nr = r + 1; nr < rows.length; nr++) {
              const nextCells = rows[nr].querySelectorAll("td, th");
              if (nextCells[c]) {
                const val = nextCells[c].textContent.trim();
                if (val && !val.toLowerCase().includes("nature")) return val;
              }
            }
            if (c + 1 < cells.length) {
              const adjVal = cells[c + 1].textContent.trim();
              if (adjVal && !adjVal.toLowerCase().includes("nature")) return adjVal;
            }
          }
        }
      }
      return null;
    }

    isModelizedTable(table) {
      if (!table) return false;
      if (
        table.classList.contains("claraverse-schema-calcul") ||
        table.classList.contains("claraverse-cross-ref-horizontale") ||
        table.classList.contains("claraverse-conso-table")
      ) {
        return false;
      }

      const headers = this.getTableHeaders(table);
      if (headers.length < 4) return false;

      const isDocTable = headers.some((h) => {
        const l = h.toLowerCase().trim();
        return l === "document" || l === "cross references";
      });
      if (isDocTable) return false;

      const isSchemaRow = headers.some((h) => /^\([A-Z]\)/.test(h.trim()));
      if (isSchemaRow && table.querySelectorAll("tr").length <= 3) return false;

      const hasTestMarker = headers.some((header) => {
        const h = header.toLowerCase().trim();
        if (h === "conclusion" || h === "assertion") return true;
        if (/^ctr\s*\d*$/i.test(h)) return true;
        if (h.includes("ecart") || h.includes("écart")) return true;
        return false;
      });
      if (!hasTestMarker) return false;

      const bodyRows = table.querySelectorAll("tbody tr");
      if (bodyRows.length === 1) {
        const firstCell = (bodyRows[0].querySelector("td")?.textContent || "").trim().toLowerCase();
        if (firstCell === "total" || firstCell === "totalisation" || firstCell === "") {
          return false;
        }
      }

      return true;
    }

    getTableHeaders(table) {
      const thead = table.querySelector("thead");
      if (thead) {
        const rows = thead.querySelectorAll("tr");
        const lastRow = rows[rows.length - 1];
        if (lastRow) {
          const cells = lastRow.querySelectorAll("th, td");
          if (cells.length > 0) return Array.from(cells).map((c) => c.textContent.trim());
        }
      }
      const firstCells = table.querySelectorAll("tr:first-child th, tr:first-child td");
      return Array.from(firstCells).map((c) => c.textContent.trim());
    }

    findEcartColumnIndex(table) {
      const theadRows = table.querySelectorAll("thead tr");
      for (let r = 0; r < theadRows.length; r++) {
        const cells = theadRows[r].querySelectorAll("th, td");
        let colIndex = 0;
        for (let c = 0; c < cells.length; c++) {
          const text = cells[c].textContent.trim().toLowerCase();
          if (text === "ecart" || text === "écart" || text.includes("ecart") || text.includes("écart")) {
            return colIndex;
          }
          colIndex += parseInt(cells[c].getAttribute("colspan") || "1", 10);
        }
      }

      const firstCells = table.querySelectorAll("tr:first-child th, tr:first-child td");
      for (let i = 0; i < firstCells.length; i++) {
        const text = firstCells[i].textContent.trim().toLowerCase();
        if (text.includes("ecart") || text.includes("écart")) return i;
      }

      return -1;
    }

    measureRealColumns(tablePrincipale) {
      let maxCols = 0;
      const allRows = tablePrincipale.querySelectorAll("tr");
      allRows.forEach((row) => {
        if (row.hasAttribute("data-totalisation-row")) return;
        let colCount = 0;
        row.querySelectorAll("th, td").forEach((cell) => {
          colCount += parseInt(cell.getAttribute("colspan") || "1", 10);
        });
        if (colCount > maxCols) maxCols = colCount;
      });
      if (maxCols === 0) maxCols = this.getTableHeaders(tablePrincipale).length || 5;

      let bestRow = null;
      let bestRowCount = 0;
      let bestRowIsTbody = false;

      for (let r = 0; r < allRows.length; r++) {
        const cells = allRows[r].querySelectorAll("th, td");
        if (cells.length === 0) continue;
        const hasColspan = Array.from(cells).some((c) => parseInt(c.getAttribute("colspan") || "1", 10) > 1);
        if (!hasColspan) {
          const isTbody = allRows[r].parentNode && allRows[r].parentNode.tagName.toLowerCase() === "tbody";
          if (cells.length > bestRowCount || (cells.length === bestRowCount && isTbody && !bestRowIsTbody)) {
            bestRowCount = cells.length;
            bestRow = cells;
            bestRowIsTbody = isTbody;
          }
        }
      }

      if (bestRow && bestRowCount > 0) {
        const widths = Array.from(bestRow).map((cell) => cell.getBoundingClientRect().width);
        const sum = widths.reduce((s, w) => s + w, 0);
        if (sum > 0) {
          if (bestRowCount === maxCols) {
            return { count: maxCols, widthsPx: widths, tableWidthPx: sum };
          }
          if (bestRowCount < maxCols) {
            const avg = sum / bestRowCount;
            const allWidths = [...widths, ...Array(maxCols - bestRowCount).fill(avg)];
            return { count: maxCols, widthsPx: allWidths, tableWidthPx: allWidths.reduce((s, w) => s + w, 0) };
          }
        }
      }

      const tableWidthPx = tablePrincipale.getBoundingClientRect().width;
      return {
        count: maxCols,
        widthsPx: Array(maxCols).fill(tableWidthPx > 0 ? tableWidthPx / maxCols : 90),
        tableWidthPx,
      };
    }

    calculateEmptyColumnsCount(tablePrincipale, nbColonnes, totalColumnsReal) {
      const ecartIndex = this.findEcartColumnIndex(tablePrincipale);
      const total = totalColumnsReal || this.getTableHeaders(tablePrincipale).length || 5;
      if (ecartIndex >= 0) {
        return Math.max(0, ecartIndex - nbColonnes + 1);
      }
      return Math.max(0, total - nbColonnes);
    }

    determinerModele(natureDeTest, schemaFormula) {
      if (!natureDeTest) return null;
      const nature = natureDeTest.toLowerCase();

      if (nature.includes("vierge")) return { type: "Vierge", nbColonnes: 0 };
      if (nature.includes("modelisation") || nature.includes("modélisation")) {
        if (schemaFormula && window.SchemaCalculManager?.parseSchemaFormula) {
          const parsed = window.SchemaCalculManager.parseSchemaFormula(schemaFormula);
          if (parsed.length > 0) return { type: "Modélisation", nbColonnes: parsed.length };
        }
        const vars = this.extractVariablesFromNature(natureDeTest);
        return { type: "Modélisation", nbColonnes: vars.length || 3 };
      }
      if (nature.includes("validation")) return { type: "Validation", nbColonnes: 5 };
      if (nature.includes("mouvement")) return { type: "Mouvement", nbColonnes: 6 };
      if (nature.includes("rapprochement")) return { type: "Rapprochement", nbColonnes: 3 };
      if (nature.includes("separation") || nature.includes("séparation")) return { type: "Séparation", nbColonnes: 3 };
      if (nature.includes("estimation")) return { type: "Estimation", nbColonnes: 5 };
      if (nature.includes("revue") && nature.includes("analytique")) return { type: "Revue analytique", nbColonnes: 3 };
      if (nature.includes("cadrage") && nature.includes("tva")) return { type: "Cadrage TVA", nbColonnes: 6 };
      if (nature.includes("cotisation") && nature.includes("sociale")) return { type: "Cotisations sociales", nbColonnes: 4 };
      if (nature.includes("confirmation") || nature.includes("bancaire")) return { type: "Confirmations bancaires", nbColonnes: 9 };

      if (schemaFormula && window.SchemaCalculManager?.parseSchemaFormula) {
        const parsed = window.SchemaCalculManager.parseSchemaFormula(schemaFormula);
        if (parsed.length > 0) return { type: "Personnalisé", nbColonnes: parsed.length };
      }
      const vars = this.extractVariablesFromNature(natureDeTest);
      return vars.length > 0 ? { type: "Modélisation (auto-détecté)", nbColonnes: vars.length } : null;
    }

    extractVariablesFromNature(natureDeTest) {
      const matches = natureDeTest.match(/\([A-Z]\)/g);
      return matches ? [...new Set(matches)] : [];
    }

    readPtMetadata(parentDiv) {
      const metaEl = parentDiv ? parentDiv.querySelector('[data-claraverse-pt-meta="true"]') : null;
      if (!metaEl) return { schemaFormula: null, crossRefs: null };
      const schemaFormula = metaEl.getAttribute("data-schema-formula") || null;
      let crossRefs = null;
      const rawRefs = metaEl.getAttribute("data-cross-refs");
      if (rawRefs) {
        try {
          crossRefs = JSON.parse(rawRefs);
        } catch {
          crossRefs = null;
        }
      }
      return { schemaFormula, crossRefs };
    }

    createCrossRefHorizontale(tablePrincipale, natureDeTest, parentDiv) {
      const globalDiv = tablePrincipale.closest('div.prose, div[class*="prose"], .papier-travail-container') || parentDiv;
      const { schemaFormula, crossRefs } = this.readPtMetadata(globalDiv);
      const modele = this.determinerModele(natureDeTest, schemaFormula);

      if (!modele || modele.nbColonnes <= 0) return null;
      if (this.findExistingCrossRef(tablePrincipale)) return null;

      let table2 = null;
      if (globalDiv) {
        const tables = globalDiv.querySelectorAll("table");
        for (let i = 0; i < tables.length; i++) {
          if (this.extractNatureDeTest(tables[i])) {
            table2 = tables[i];
            break;
          }
        }
      }

      const tableId = tablePrincipale.dataset.tableId || this.generateTableId(tablePrincipale);
      tablePrincipale.dataset.tableId = tableId;

      const crossRefTable = this.buildCrossRefTable(modele, tablePrincipale, table2, crossRefs);
      const crossRefId = `crossref_${tableId}`;
      crossRefTable.dataset.crossRefId = crossRefId;
      crossRefTable.dataset.forTable = tableId;

      // Insérer juste EN DESSOUS de tablePrincipale dans le même conteneur (.overflow-x-auto)
      // afin que le scroll horizontal reste synchronisé avec tablePrincipale et Schéma de calcul
      if (tablePrincipale.nextSibling) {
        tablePrincipale.parentNode.insertBefore(crossRefTable, tablePrincipale.nextSibling);
      } else {
        tablePrincipale.parentNode.appendChild(crossRefTable);
      }

      this.makeCrossRefEditable(crossRefTable);
      this.setupCrossRefChangeDetection(crossRefTable);

      requestAnimationFrame(() => this.syncCrossRefWidths(crossRefTable, tablePrincipale));
      return crossRefTable;
    }

    buildCrossRefTable(modele, tablePrincipale, table2, crossRefsMeta) {
      const colInfo = this.measureRealColumns(tablePrincipale);
      const totalColumns = colInfo.count;
      const columnWidthsPx = colInfo.widthsPx;
      const tableWidthPx = colInfo.tableWidthPx;
      const headers = this.getTableHeaders(tablePrincipale);

      const table = document.createElement("table");
      table.className = "claraverse-cross-ref-horizontale border border-gray-200 dark:border-gray-700 rounded-lg";
      table.style.cssText = `
        margin-top: 6px !important;
        margin-bottom: 4px !important;
        table-layout: fixed;
        border-collapse: separate;
        border-spacing: 0;
      `;
      if (tableWidthPx > 0) {
        table.style.width = `${Math.round(tableWidthPx)}px`;
        table.style.minWidth = `${Math.round(tableWidthPx)}px`;
      } else {
        table.style.width = "100%";
      }

      const colgroup = document.createElement("colgroup");
      columnWidthsPx.forEach((wpx) => {
        const col = document.createElement("col");
        if (wpx > 0) col.style.width = `${wpx}px`;
        colgroup.appendChild(col);
      });
      table.appendChild(colgroup);

      const emptyColumnsCount = this.calculateEmptyColumnsCount(tablePrincipale, modele.nbColonnes, totalColumns);
      const nbRefs = Math.min(modele.nbColonnes, Math.max(0, totalColumns - emptyColumnsCount));
      const remainingColumns = Math.max(0, totalColumns - emptyColumnsCount - nbRefs);

      const byHeaderMap = {};
      if (crossRefsMeta && crossRefsMeta.byHeader && typeof crossRefsMeta.byHeader === "object") {
        Object.entries(crossRefsMeta.byHeader).forEach(([k, v]) => {
          byHeaderMap[k.trim().toLowerCase()] = String(v);
        });
      }
      const refList = crossRefsMeta && Array.isArray(crossRefsMeta.list) ? crossRefsMeta.list : [];

      // Vérifie si au moins un en-tête actif correspond directement à byHeader
      let headerMatchedCount = 0;
      for (let c = 0; c < totalColumns; c++) {
        const hdr = (headers[c] || "").trim().toLowerCase();
        if (hdr && byHeaderMap[hdr]) headerMatchedCount++;
      }

      const tbody = document.createElement("tbody");
      const row = document.createElement("tr");

      if (headerMatchedCount > 0 && headerMatchedCount >= refList.length) {
        // Alignement exact colonne par colonne selon les en-têtes de table 7
        for (let c = 0; c < totalColumns; c++) {
          const td = document.createElement("td");
          const hdr = (headers[c] || "").trim().toLowerCase();
          const refVal = hdr ? byHeaderMap[hdr] : "";
          const inRefBand = c >= emptyColumnsCount && c < emptyColumnsCount + nbRefs;
          td.className = "px-2 py-2 text-xs sm:text-sm border border-gray-200 dark:border-gray-700";
          if (refVal) {
            td.textContent = refVal;
            td.classList.add("claraverse-xref-cell");
            td.contentEditable = "true";
          } else if (inRefBand) {
            td.textContent = "[   ]";
            td.classList.add("claraverse-xref-cell");
            td.contentEditable = "true";
          } else {
            td.textContent = "";
          }
          row.appendChild(td);
        }
      } else {
        // Alignement standard à partir de la colonne Ecart de droite à gauche
        for (let i = 0; i < emptyColumnsCount; i++) {
          const td = document.createElement("td");
          td.className = "px-2 py-2 border border-gray-200 dark:border-gray-700";
          td.textContent = "";
          row.appendChild(td);
        }

        const prefix = this.extractReferencePrefix(table2);
        for (let i = 0; i < nbRefs; i++) {
          const td = document.createElement("td");
          td.className = "px-2 py-2 text-xs sm:text-sm border border-gray-200 dark:border-gray-700 claraverse-xref-cell";
          const prefilled = refList[i] || (crossRefsMeta ? `[${prefix}${String(i + 1).padStart(2, "0")}]` : "[   ]");
          td.textContent = prefilled;
          td.contentEditable = "true";
          row.appendChild(td);
        }

        for (let i = 0; i < remainingColumns; i++) {
          const td = document.createElement("td");
          td.className = "px-2 py-2 border border-gray-200 dark:border-gray-700";
          td.textContent = "";
          row.appendChild(td);
        }
      }

      tbody.appendChild(row);
      table.appendChild(tbody);
      return table;
    }

    syncCrossRefWidths(crossRefTable, tablePrincipale) {
      if (!crossRefTable || !tablePrincipale) return;
      const colInfo = this.measureRealColumns(tablePrincipale);
      if (colInfo.tableWidthPx <= 0) return;

      crossRefTable.style.width = `${Math.round(colInfo.tableWidthPx)}px`;
      crossRefTable.style.minWidth = `${Math.round(colInfo.tableWidthPx)}px`;
      const cols = crossRefTable.querySelectorAll("colgroup col");
      cols.forEach((col, idx) => {
        if (colInfo.widthsPx[idx] > 0) col.style.width = `${colInfo.widthsPx[idx]}px`;
      });
    }

    syncAllCrossRefWidths() {
      document.querySelectorAll("table.claraverse-cross-ref-horizontale").forEach((tbl) => {
        const forId = tbl.dataset.forTable;
        if (!forId) return;
        const main = document.querySelector(`table[data-table-id="${forId}"]`);
        if (main) this.syncCrossRefWidths(tbl, main);
      });
    }

    extractReference(table) {
      const rows = table.querySelectorAll("tr");
      for (let r = 0; r < rows.length; r++) {
        const cells = rows[r].querySelectorAll("td, th");
        for (let i = 0; i < cells.length - 1; i++) {
          const t = cells[i].textContent.trim().toLowerCase();
          if (t === "reference" || t === "référence") {
            const val = cells[i + 1].textContent.trim();
            if (val) return val;
          }
        }
      }
      return null;
    }

    extractReferencePrefix(table2) {
      if (!table2) return "A";
      const ref = this.extractReference(table2);
      if (!ref) return "A";
      const letters = ref.replace(/[^a-zA-Z]/g, "");
      if (letters.length >= 2) return letters.substring(0, 2).toUpperCase();
      if (letters.length === 1) return letters.toUpperCase();
      return "A";
    }

    makeCrossRefEditable(crossRefTable) {
      crossRefTable.querySelectorAll("td").forEach((cell) => {
        cell.contentEditable = "true";
        cell.style.cursor = "text";
        cell.addEventListener("blur", () => this.saveCrossRefData(crossRefTable));
        cell.addEventListener("keydown", (e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            cell.blur();
          }
        });
      });
    }

    setupCrossRefChangeDetection(crossRefTable) {
      if (crossRefTable.dataset.observerInstalled === "true") return;
      const obs = new MutationObserver(() => this.saveCrossRefData(crossRefTable));
      obs.observe(crossRefTable, { childList: true, subtree: true, characterData: true });
      crossRefTable.dataset.observerInstalled = "true";
      this.crossRefObservers.set(crossRefTable, obs);
    }

    findExistingCrossRef(tablePrincipale) {
      const tableId = tablePrincipale.dataset.tableId || this.generateTableId(tablePrincipale);
      return document.querySelector(`table.claraverse-cross-ref-horizontale[data-for-table="${tableId}"]`);
    }

    generateTableId(table) {
      if (table.dataset.tableId) return table.dataset.tableId;
      const headers = this.getTableHeaders(table);
      const headerText = headers.join("__").replace(/\s+/g, "_");
      const uniqueId = `table_${this.hashCode(headerText)}`;
      table.dataset.tableId = uniqueId;
      return uniqueId;
    }

    hashCode(str) {
      let hash = 0;
      for (let i = 0; i < str.length; i++) {
        hash = (hash << 5) - hash + str.charCodeAt(i);
        hash |= 0;
      }
      return Math.abs(hash).toString(36);
    }

    saveCrossRefData(crossRefTable) {
      if (!crossRefTable) return;
      if (this.saveTimeout) clearTimeout(this.saveTimeout);
      this.saveTimeout = setTimeout(() => this.saveCrossRefDataNow(crossRefTable), this.autoSaveDelay);
    }

    saveCrossRefDataNow(crossRefTable) {
      if (!crossRefTable) return;
      const crossRefId = crossRefTable.dataset.crossRefId;
      if (!crossRefId) return;
      const allData = this.loadAllData();
      const cells = [];
      crossRefTable.querySelectorAll("tbody tr").forEach((row, rowIndex) => {
        row.querySelectorAll("td").forEach((cell, colIndex) => {
          cells.push({ row: rowIndex, col: colIndex, value: cell.textContent.trim() });
        });
      });
      allData[crossRefId] = { timestamp: Date.now(), forTable: crossRefTable.dataset.forTable, cells };
      this.saveAllData(allData);
    }

    loadAllData() {
      try {
        const data = localStorage.getItem(this.storageKey);
        return data ? JSON.parse(data) : {};
      } catch {
        return {};
      }
    }

    saveAllData(data) {
      try {
        localStorage.setItem(this.storageKey, JSON.stringify(data));
      } catch (e) {
        debug.error("Erreur sauvegarde crossRef:", e);
      }
    }

    restoreAllCrossRefs() {
      const allData = this.loadAllData();
      Object.entries(allData).forEach(([crossRefId, crossRefData]) => {
        const existing = document.querySelector(`table[data-cross-ref-id="${crossRefId}"]`);
        if (existing && crossRefData) this.restoreCrossRefValues(existing, crossRefData);
      });
    }

    restoreCrossRefValues(crossRefTable, crossRefData) {
      if (!crossRefData || !Array.isArray(crossRefData.cells)) return;
      const rows = crossRefTable.querySelectorAll("tbody tr");
      crossRefData.cells.forEach((cellData) => {
        const row = rows[cellData.row];
        if (!row) return;
        const cell = row.querySelectorAll("td")[cellData.col];
        if (cell && cellData.value) {
          cell.textContent = cellData.value;
        }
      });
    }

    cleanup() {
      if (this.observer) this.observer.disconnect();
      if (this.intervalId) clearInterval(this.intervalId);
      if (this.saveTimeout) clearTimeout(this.saveTimeout);
      if (this.crossRefObservers) {
        this.crossRefObservers.forEach((obs) => obs.disconnect());
        this.crossRefObservers.clear();
      }
    }
  }

  const manager = new CrossRefHorizontaleManager();
  manager.init();
  window.CrossRefHorizontaleManager = manager;

  window.crossRefCommands = {
    processAll: () => manager.processAllTables(),
    showStorage: () => manager.loadAllData(),
    clearStorage: () => localStorage.removeItem(CONFIG.storageKey),
    restoreAll: () => manager.restoreAllCrossRefs(),
  };
})();
