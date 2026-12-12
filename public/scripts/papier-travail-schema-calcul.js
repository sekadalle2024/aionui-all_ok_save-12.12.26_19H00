/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * PAPIER DE TRAVAIL - SCHÉMA DE CALCUL
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * Gère l'ajout automatique d'une table "Schéma de calcul" uniligne sans en-tête
 * juste au-dessus de la table principale de test (Modelised_table), alignée
 * de droite à gauche à partir de la colonne "Ecart".
 */

(function () {
  "use strict";

  console.log("📐 [Schéma Calcul] Module chargé - v2.0");

  const CONFIG = {
    storageKey: "claraverse_schema_calcul_data",
    autoSaveDelay: 400,
    debugMode: false,
  };

  const debug = {
    log: (...args) => CONFIG.debugMode && console.log("📐 [Schéma]", ...args),
    error: (...args) => console.error("❌ [Schéma]", ...args),
    warn: (...args) => console.warn("⚠️ [Schéma]", ...args),
  };

  const injectStyles = () => {
    const styleId = "claraverse-schema-calcul-styles";
    if (document.getElementById(styleId)) return;

    const style = document.createElement("style");
    style.id = styleId;
    style.textContent = `
      table.claraverse-schema-calcul,
      table.claraverse-schema-calcul tr,
      table.claraverse-schema-calcul td,
      table.claraverse-schema-calcul td span {
        color: #8B0000 !important;
        font-weight: 700 !important;
      }
      .dark table.claraverse-schema-calcul td,
      .dark table.claraverse-schema-calcul td span {
        color: #FF6B5B !important;
      }
    `;
    document.head.appendChild(style);
  };
  injectStyles();

  class SchemaCalculManager {
    constructor() {
      this.processedTables = new WeakSet();
      this.saveTimeout = null;
      this.isInitialized = false;
      this.storageKey = CONFIG.storageKey;
      this.autoSaveDelay = CONFIG.autoSaveDelay;
      this.schemaObservers = new Map();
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
      debug.log("✅ Gestionnaire initialisé");
    }

    setupEventListeners() {
      window.addEventListener("papierTravailRendered", () => {
        setTimeout(() => this.processAllTables(), 60);
      });
      document.addEventListener("claraverse:sync:ready", () => {
        setTimeout(() => this.processAllTables(), 100);
      });
      window.addEventListener("resize", () => {
        this.syncAllSchemaWidths();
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
          timer = setTimeout(() => this.processAllTables(), 180);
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

      const context = this.extractNatureFromDiv(div, tables);
      if (!context || !context.natureDeTest) return;

      let tablePrincipale = null;
      for (let i = 0; i < tables.length; i++) {
        const table = tables[i];
        if (table === context.table2) continue;
        if (this.isModelizedTable(table)) {
          tablePrincipale = table;
          break;
        }
      }

      if (!tablePrincipale) return;
      if (tablePrincipale.dataset.schemaDeleted === "true") return;
      if (this.findExistingSchema(tablePrincipale)) return;
      if (this.processedTables.has(tablePrincipale)) return;

      const created = this.createSchemaCalcul(tablePrincipale, context.natureDeTest, div, context.schemaFormula);
      if (created) {
        this.processedTables.add(tablePrincipale);
      }
    }

    extractNatureFromDiv(div, tablesArg) {
      const tables = tablesArg || Array.from(div.querySelectorAll("table"));
      let table2 = null;
      let natureDeTest = null;

      for (const table of tables) {
        const found = this.extractNatureDeTest(table);
        if (found) {
          table2 = table;
          natureDeTest = found;
          break;
        }
      }

      const metaEl = div.querySelector('[data-claraverse-pt-meta="true"]');
      const schemaFormula = metaEl ? metaEl.getAttribute("data-schema-formula") || null : null;

      return natureDeTest ? { table2, natureDeTest, schemaFormula } : null;
    }

    extractNatureFromContext(tablePrincipale) {
      const div = tablePrincipale.closest('div.prose, div[class*="prose"], .papier-travail-container') || document.body;
      return this.extractNatureFromDiv(div);
    }

    extractNatureDeTest(table) {
      if (!table) return null;
      const rows = table.querySelectorAll("tr");

      // Cas 1 : Recherche horizontale ("Nature de test" | "Rapprochement")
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

      // Cas 2 : Recherche verticale (colonne "Nature de test")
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

      // Évite de sélectionner une ligne isolée "Total" ou "Cross references" si une vraie table multi-lignes est présente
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
      const firstRowCells = table.querySelectorAll("tr:first-child th, tr:first-child td");
      return Array.from(firstRowCells).map((c) => c.textContent.trim());
    }

    findEcartColumnIndex(table) {
      // Passe 1 : priorité absolue à "Ecart" / "Écart" dans le thead (avec colspans)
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

      // Passe 2 : sans thead, chercher "ecart" sur la première ligne
      const firstCells = table.querySelectorAll("tr:first-child th, tr:first-child td");
      for (let i = 0; i < firstCells.length; i++) {
        const text = firstCells[i].textContent.trim().toLowerCase();
        if (text.includes("ecart") || text.includes("écart")) return i;
      }

      // Passe 3 (fallback uniquement) : chercher "montant" si aucune colonne "Ecart" n'existe
      const headers = this.getTableHeaders(table);
      for (let i = headers.length - 1; i >= 0; i--) {
        if (headers[i].toLowerCase().includes("montant")) return i;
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

    calculateEmptyColumnsCount(tablePrincipale, modele, totalColumnsReal) {
      const totalColumns = totalColumnsReal || this.getTableHeaders(tablePrincipale).length || 5;
      const ecartIndex = this.findEcartColumnIndex(tablePrincipale);
      const varsCount = modele.colonnes.length;

      if (ecartIndex === -1) {
        return Math.max(0, totalColumns - varsCount);
      }
      return Math.max(0, ecartIndex - varsCount + 1);
    }

    parseSchemaFormula(formula) {
      if (!formula || typeof formula !== "string") return [];
      const cleaned = formula.trim();
      if (!cleaned) return [];

      // Cas 1 : "(A) (B) (C) = (A) - (B)" ou "(X) (Y) (Z) = (T) + (X) - (Y)"
      // On split uniquement là où un espace précède une parenthèse ouvrante non suivie/précédée d'un opérateur
      const tokens = cleaned
        .split(/(?<=\))\s+(?=\([A-Z]\)(?:\s*=|\s+\(|$))/)
        .map((t) => t.trim())
        .filter(Boolean);

      if (tokens.length >= 2 && tokens.every((t) => /^\([A-Z]\)/.test(t))) {
        return tokens;
      }

      // Cas 2 : Formule texte comme "(A) SOLDE RAPPROCHE - (B) BANQUE RAPPROCHE = Ecart"
      const varsInOrder = [];
      const varRegex = /\(([A-Z])\)/g;
      let m;
      while ((m = varRegex.exec(cleaned)) !== null) {
        const v = `(${m[1]})`;
        if (!varsInOrder.includes(v)) varsInOrder.push(v);
      }

      // Cas 3 : "(Z) = (T) + (X) - (Y)" -> extraire les opérandes RHS puis la formule complète à la fin
      const eqMatch = cleaned.match(/^(\([A-Z]\))\s*=\s*(.+)$/);
      if (eqMatch) {
        const lhs = eqMatch[1];
        const rhsVars = [];
        const rhsRegex = /\(([A-Z])\)/g;
        let rm;
        while ((rm = rhsRegex.exec(eqMatch[2])) !== null) {
          const rv = `(${rm[1]})`;
          if (rv !== lhs && !rhsVars.includes(rv)) rhsVars.push(rv);
        }
        return [...rhsVars, `${lhs} = ${eqMatch[2].trim()}`];
      }

      if (varsInOrder.length === 2 && cleaned.includes("=")) {
        return [varsInOrder[0], varsInOrder[1], `(C) = ${varsInOrder[0]} - ${varsInOrder[1]}`];
      }

      return varsInOrder;
    }

    determinerModele(natureDeTest, schemaFormula) {
      if (!natureDeTest) return null;
      const nature = natureDeTest.toLowerCase();

      if (nature.includes("vierge")) {
        return { type: "Vierge", colonnes: [] };
      }

      if (nature.includes("modelisation") || nature.includes("modélisation")) {
        const fromFormula = schemaFormula ? this.parseSchemaFormula(schemaFormula) : [];
        const fromNature = this.extractVariablesFromNature(natureDeTest);
        const colonnes = fromFormula.length > 0 ? fromFormula : fromNature.length > 0 ? fromNature : ["(X)", "(Y)", "(Z) = (X) - (Y)"];
        return { type: "Modélisation", colonnes };
      }

      if (nature.includes("validation")) {
        return { type: "Validation", colonnes: ["(A)", "(B)", "(C) = (A) + (B)", "(D)", "(E) = (C) - (D)"] };
      }
      if (nature.includes("mouvement")) {
        return { type: "Mouvement", colonnes: ["(A)", "(B)", "(C)", "(D) = (A) + (B) - (C)", "(E)", "(F) = (D) - (E)"] };
      }
      if (nature.includes("rapprochement")) {
        return { type: "Rapprochement", colonnes: ["(A)", "(B)", "(C) = (A) - (B)"] };
      }
      if (nature.includes("separation") || nature.includes("séparation")) {
        return { type: "Séparation", colonnes: ["(A)", "(B)", "(C) = (A) - (B)"] };
      }
      if (nature.includes("estimation")) {
        return { type: "Estimation", colonnes: ["(A)", "(B)", "(C) = (A) * (B)", "(D)", "(E) = (C) - (D)"] };
      }
      if (nature.includes("revue") && nature.includes("analytique")) {
        return { type: "Revue analytique", colonnes: ["(A)", "(B)", "(C) = (A) - (B)"] };
      }
      if (nature.includes("cadrage") && nature.includes("tva")) {
        return { type: "Cadrage TVA", colonnes: ["(A)", "(B) = (A) * 18%", "(C)", "(D)", "(E)", "(F) = (B) - (C) - (D) - (E)"] };
      }
      if (nature.includes("cotisation") && nature.includes("sociale")) {
        return { type: "Cotisations sociales", colonnes: ["(A)", "(B)", "(C)", "(D)"] };
      }
      if (nature.includes("confirmation") || nature.includes("bancaire")) {
        return { type: "Confirmations bancaires", colonnes: ["(A)", "(B)", "(C)", "(D) = (A) + (B) - (C)", "(E)", "(F)", "(G)", "(H) = (E) + (F) - (G)", "(I) = (D) - (H)"] };
      }

      // Exception : Nature de test non vide mais non standard -> utiliser Schéma de calcul de n8n
      if (schemaFormula) {
        const parsed = this.parseSchemaFormula(schemaFormula);
        if (parsed.length > 0) {
          return { type: "Personnalisé", colonnes: parsed };
        }
      }

      const fallbackVars = this.extractVariablesFromNature(natureDeTest);
      if (fallbackVars.length > 0) {
        return { type: "Modélisation (auto-détecté)", colonnes: fallbackVars };
      }

      return null;
    }

    extractVariablesFromNature(natureDeTest) {
      const parsed = this.parseSchemaFormula(natureDeTest);
      if (parsed.length > 0) return parsed;
      const matches = natureDeTest.match(/\([A-Z]\)/g);
      return matches ? [...new Set(matches)] : [];
    }

    createSchemaCalcul(tablePrincipale, natureDeTest, parentDiv, schemaFormulaOverride) {
      const metaEl = parentDiv ? parentDiv.querySelector('[data-claraverse-pt-meta="true"]') : null;
      const schemaFormula = schemaFormulaOverride || (metaEl ? metaEl.getAttribute("data-schema-formula") : null);
      const modele = this.determinerModele(natureDeTest, schemaFormula);

      if (!modele || !modele.colonnes || modele.colonnes.length === 0) {
        return null;
      }

      if (this.findExistingSchema(tablePrincipale)) {
        return null;
      }

      const tableId = tablePrincipale.dataset.tableId || this.generateTableId(tablePrincipale);
      tablePrincipale.dataset.tableId = tableId;

      const schemaTable = this.buildSchemaTable(modele, tablePrincipale);
      const schemaId = `schema_${tableId}`;
      schemaTable.dataset.schemaId = schemaId;
      schemaTable.dataset.forTable = tableId;

      // Insérer juste au-dessus de tablePrincipale dans le même conteneur (.overflow-x-auto)
      tablePrincipale.parentNode.insertBefore(schemaTable, tablePrincipale);

      // Restaurer éventuelles valeurs éditées précédemment dans localStorage
      const allData = this.loadAllData();
      const savedEntry = allData[schemaId] || Object.values(allData).find((e) => e && e.forTable === tableId);
      if (savedEntry) {
        this.restoreSchemaValues(schemaTable, savedEntry);
      }

      this.makeSchemaEditable(schemaTable);
      this.setupSchemaChangeDetection(schemaTable);

      // Réaligner une fois le layout stabilisé
      requestAnimationFrame(() => this.syncSchemaWidths(schemaTable, tablePrincipale));

      return schemaTable;
    }

    createSchemaForTable(tablePrincipale, natureDeTest) {
      if (!tablePrincipale) return null;
      delete tablePrincipale.dataset.schemaDeleted;
      const existing = this.findExistingSchema(tablePrincipale);
      if (existing) existing.remove();
      const parentDiv = tablePrincipale.closest('div.prose, div[class*="prose"], .papier-travail-container') || document.body;
      const metaEl = parentDiv.querySelector('[data-claraverse-pt-meta="true"]');
      const schemaFormula = metaEl ? metaEl.getAttribute("data-schema-formula") : null;
      const created = this.createSchemaCalcul(tablePrincipale, natureDeTest, parentDiv, schemaFormula);
      if (created) {
        this.processedTables.add(tablePrincipale);
        this.saveSchemaDataNow(created);
      }
      return created;
    }

    deleteSchemaForTable(tablePrincipale) {
      if (!tablePrincipale) return;
      const tableId = tablePrincipale.dataset.tableId || this.generateTableId(tablePrincipale);
      tablePrincipale.dataset.schemaDeleted = "true";
      this.processedTables.add(tablePrincipale);
      const existing = this.findExistingSchema(tablePrincipale);
      if (existing) existing.remove();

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

    buildSchemaTable(modele, tablePrincipale) {
      const colInfo = this.measureRealColumns(tablePrincipale);
      const totalColumns = colInfo.count;
      const columnWidthsPx = colInfo.widthsPx;
      const tableWidthPx = colInfo.tableWidthPx;

      const table = document.createElement("table");
      table.className = "claraverse-schema-calcul border border-gray-200 dark:border-gray-700 rounded-lg";
      table.style.cssText = `
        margin-bottom: 6px !important;
        border-collapse: separate;
        border-spacing: 0;
        table-layout: fixed;
      `;
      if (tableWidthPx > 0) {
        table.style.width = `${Math.round(tableWidthPx)}px`;
        table.style.minWidth = `${Math.round(tableWidthPx)}px`;
      } else {
        table.style.width = "100%";
      }

      const colgroup = document.createElement("colgroup");
      columnWidthsPx.forEach((w) => {
        const col = document.createElement("col");
        if (w > 0) col.style.width = `${w}px`;
        colgroup.appendChild(col);
      });
      table.appendChild(colgroup);

      const emptyColumnsCount = this.calculateEmptyColumnsCount(tablePrincipale, modele, totalColumns);
      const visibleVars = modele.colonnes.slice(0, Math.max(0, totalColumns - emptyColumnsCount));
      const remainingColumns = Math.max(0, totalColumns - emptyColumnsCount - visibleVars.length);

      const tbody = document.createElement("tbody");
      const row = document.createElement("tr");

      if (emptyColumnsCount > 0) {
        const td = document.createElement("td");
        td.className = "px-2 py-2 border border-gray-200 dark:border-gray-700";
        td.colSpan = emptyColumnsCount;
        td.textContent = "";
        row.appendChild(td);
      }

      visibleVars.forEach((colonne) => {
        const td = document.createElement("td");
        td.className = "px-2 py-2 text-xs sm:text-sm border border-gray-200 dark:border-gray-700";
        td.style.cssText = `
          font-weight: 700 !important;
          text-align: center !important;
          white-space: nowrap !important;
          color: #8B0000 !important;
          background-color: #fffbf2;
        `;
        td.innerHTML = `<span style="color: #8B0000 !important; font-weight: 700 !important;">${colonne}</span>`;
        td.contentEditable = "true";
        row.appendChild(td);
      });

      if (remainingColumns > 0) {
        const td = document.createElement("td");
        td.className = "px-2 py-2 border border-gray-200 dark:border-gray-700";
        td.colSpan = remainingColumns;
        td.textContent = "";
        row.appendChild(td);
      }

      tbody.appendChild(row);
      table.appendChild(tbody);
      return table;
    }

    syncSchemaWidths(schemaTable, tablePrincipale) {
      if (!schemaTable || !tablePrincipale) return;
      const colInfo = this.measureRealColumns(tablePrincipale);
      if (colInfo.tableWidthPx <= 0) return;

      schemaTable.style.width = `${Math.round(colInfo.tableWidthPx)}px`;
      schemaTable.style.minWidth = `${Math.round(colInfo.tableWidthPx)}px`;
      const cols = schemaTable.querySelectorAll("colgroup col");
      cols.forEach((col, idx) => {
        if (colInfo.widthsPx[idx] > 0) {
          col.style.width = `${colInfo.widthsPx[idx]}px`;
        }
      });
    }

    syncAllSchemaWidths() {
      document.querySelectorAll("table.claraverse-schema-calcul").forEach((schemaTable) => {
        const forId = schemaTable.dataset.forTable;
        if (!forId) return;
        const main = document.querySelector(`table[data-table-id="${forId}"]`);
        if (main) this.syncSchemaWidths(schemaTable, main);
      });
    }

    makeSchemaEditable(schemaTable) {
      schemaTable.querySelectorAll("td").forEach((cell) => {
        cell.contentEditable = "true";
        cell.style.cursor = "text";
        cell.addEventListener("blur", () => this.saveSchemaData(schemaTable));
        cell.addEventListener("keydown", (e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            cell.blur();
          }
        });
      });
    }

    setupSchemaChangeDetection(schemaTable) {
      if (schemaTable.dataset.observerInstalled === "true") return;
      const schemaObserver = new MutationObserver(() => this.saveSchemaData(schemaTable));
      schemaObserver.observe(schemaTable, { childList: true, subtree: true, characterData: true });
      schemaTable.dataset.observerInstalled = "true";
      this.schemaObservers.set(schemaTable, schemaObserver);
    }

    findExistingSchema(tablePrincipale) {
      const tableId = tablePrincipale.dataset.tableId || this.generateTableId(tablePrincipale);
      return document.querySelector(`table.claraverse-schema-calcul[data-for-table="${tableId}"]`);
    }

    generateTableId(table) {
      if (table.dataset.tableId) return table.dataset.tableId;
      const headers = this.getTableHeaders(table);
      const headerText = headers.join("__").replace(/\s+/g, "_");
      const hash = this.hashCode(headerText);
      const uniqueId = `table_${hash}`;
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

    saveSchemaData(schemaTable) {
      if (!schemaTable) return;
      if (this.saveTimeout) clearTimeout(this.saveTimeout);
      this.saveTimeout = setTimeout(() => this.saveSchemaDataNow(schemaTable), this.autoSaveDelay);
    }

    saveSchemaDataNow(schemaTable) {
      if (!schemaTable) return;
      const schemaId = schemaTable.dataset.schemaId;
      if (!schemaId) return;
      const allData = this.loadAllData();
      const cells = [];
      schemaTable.querySelectorAll("tbody tr").forEach((row, rowIndex) => {
        row.querySelectorAll("td").forEach((cell, colIndex) => {
          cells.push({ row: rowIndex, col: colIndex, value: cell.textContent.trim() });
        });
      });
      allData[schemaId] = { timestamp: Date.now(), forTable: schemaTable.dataset.forTable, cells };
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
        debug.error("Erreur sauvegarde schema:", e);
      }
    }

    restoreAllSchemas() {
      const allData = this.loadAllData();
      Object.entries(allData).forEach(([schemaId, schemaData]) => {
        const existing = document.querySelector(`table[data-schema-id="${schemaId}"]`);
        if (existing && schemaData) this.restoreSchemaValues(existing, schemaData);
      });
    }

    restoreSchemaValues(schemaTable, schemaData) {
      if (!schemaData || !Array.isArray(schemaData.cells)) return;
      const rows = schemaTable.querySelectorAll("tbody tr");
      schemaData.cells.forEach((cellData) => {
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
      if (this.schemaObservers) {
        this.schemaObservers.forEach((obs) => obs.disconnect());
        this.schemaObservers.clear();
      }
    }
  }

  const manager = new SchemaCalculManager();
  manager.init();
  window.SchemaCalculManager = manager;

  window.schemaCalculCommands = {
    processAll: () => manager.processAllTables(),
    showStorage: () => manager.loadAllData(),
    clearStorage: () => localStorage.removeItem(CONFIG.storageKey),
    restoreAll: () => manager.restoreAllSchemas(),
  };
})();
