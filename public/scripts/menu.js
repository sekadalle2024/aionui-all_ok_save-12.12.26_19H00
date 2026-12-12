// Menu contextuel (Core) pour les tables ClaraVerse
// Version 9.3 - Export Word via backend Python + fallback JS

(function () {
  "use strict";

  class ContextualMenuManager {
    constructor() {
      this.menuElement = null;
      this.isMenuVisible = false;
      this.targetTable = null;
      this.activeCellPosition = { row: -1, col: -1 };
      this.activeCell = null;
      this.initialized = false;
      this.hoverTimeout = null;
      this.hideTimeout = null;
      this.isHoveringTable = false;
      this.isHoveringMenu = false;
      this.expandedSections = new Set();
      this.activeTemplateSubMenu = null;
      this.pendingTemplateImportOptions = null;
      this.isTemplateBusy = false;
      this.templateImportBtnEl = null;
      this.templateExportBtnEl = null;
      this.templateImportPanelEl = null;
      this.templateExportPanelEl = null;
      this.templateLockBadgeEl = null;
      this.templateBusyToastEl = null;
      this.templateWordTablesInput = null;
      this.templateWordReportInput = null;
      this.templateExcelInput = null;
      this.tableCache = new WeakMap();
      this.eventListeners = [];
      this.onSwitchBackCallback = null;
      this.openSourceCoords = { x: 120, y: 120 };
      this.config = {
        hoverDelay: 300,
        hideDelay: 500,
        maxFileSize: 20 * 1024 * 1024,
        supportedFormats: [".xlsx", ".xls", ".csv"],
      };
    }

    init() {
      if (this.initialized) return;
      console.log("🎯 Initialisation du menu contextuel ClaraVerse v9 - Accordéon");
      this.createMenuElement();
      this.attachEventListeners();
      this.observeNewTables();
      this.processExistingTables();
      this.initSyncWithDev();
      this.initialized = true;
      console.log("✅ Menu contextuel initialisé avec succès");
    }

    getMenuSections() {
      return [
        {
          id: "edition", title: "Édition des cellules", icon: "✏️",
          items: [
            { text: "Activer édition", action: () => this.enableCellEditing(), shortcut: "Ctrl+E" },
            { text: "Désactiver édition", action: () => this.disableCellEditing() }
          ]
        },
        {
          id: "lignes", title: "Lignes", icon: "📋",
          items: [
            { text: "Insérer ligne", action: () => this.insertRowBelow(), shortcut: "Ctrl+Shift+↓" },
            { text: "Dupliquer ligne", action: () => this.duplicateSelectedRow(), shortcut: "Ctrl+D" },
            { text: "Supprimer ligne", action: () => this.deleteSelectedRow() },
            { text: "Effacer contenu toutes lignes", action: () => this.clearAllRowsContent() },
            { text: "📋 Coller depuis Excel", action: () => this.pasteFromExcel(), shortcut: "Ctrl+V" },
            { text: "📄 Copier Table (remplacer)", action: () => this.replaceTableFromExcel(), shortcut: "Ctrl+Shift+V" }
          ]
        },
        {
          id: "colonnes", title: "Colonnes", icon: "📊",
          items: [
            { text: "Insérer colonne", action: () => this.insertColumnRight(), shortcut: "Ctrl+Shift+→" },
            { text: "Dupliquer colonne", action: () => this.duplicateSelectedColumn() },
            { text: "Vider cellules colonne", action: () => this.clearColumnContent() },
            { text: "Ajouter colonne CTR", action: () => this.addCTRColumns() },
            { text: "📋 Ajouter colonnes de pointage", action: () => this.addPointageColumns() },
            { text: "Supprimer colonne", action: () => this.deleteSelectedColumn() }
          ]
        },
        {
          id: "arithmetique", title: "Arithmétique", icon: "🔢",
          items: [
            { text: "Validation (C=A+B, Écart=C-D)", action: () => this.executeValidation(), shortcut: "Ctrl+1" },
            { text: "Mouvement (D=A+B-C, Écart=D-E)", action: () => this.executeMouvement(), shortcut: "Ctrl+2" },
            { text: "Rapprochement (C=A-B, Écart=C)", action: () => this.executeRapprochement(), shortcut: "Ctrl+3" },
            { text: "Séparation (dates: C=A-B)", action: () => this.executeSeparation(), shortcut: "Ctrl+4" },
            { text: "Estimation (C=A*B, Écart=C-D)", action: () => this.executeEstimation(), shortcut: "Ctrl+5" }
          ]
        },
        {
          id: "risques", title: "Évaluation des risques", icon: "⚠️",
          items: [
            { text: "Calculer criticité (matrice)", action: () => this.executeRiskEvaluation(), shortcut: "Ctrl+R" },
            { text: "Appliquer couleurs risques", action: () => this.applyRiskColors() },
            { text: "Ajouter colonnes risques", action: () => this.addRiskColumns() }
          ]
        },
        {
          id: "tables", title: "Tables", icon: "🗃️",
          items: [
            { text: "📋 Créer ce tableau", action: () => this.createStandardMissionTable() },
            { text: "Insérer table en dessous", action: () => this.insertTableBelow() },
            { text: "📋 Copier table", action: () => this.copyTableToMemory(), shortcut: "Ctrl+C" },
            { text: "📄 Coller table", action: () => this.pasteTableFromMemory(), shortcut: "Ctrl+Shift+P" },
            { text: "Supprimer la table", action: () => this.deleteTable() }
          ]
        },
        {
          id: "excel", title: "Excel", icon: "📁",
          items: [
            { text: "Importer Excel standard", action: () => this.importExcel() },
            { text: "Importer Excel avec colonnes test", action: () => this.importExcelSheetTest() },
            { text: "Importer template (multi-onglets)", action: () => this.importExcelTemplate() },
            { text: "📥 Importer template Excel (1er onglet)", action: () => this.importTemplateExcelFirstSheet() },
            { text: "📊 Importer Excel intégralement", action: () => this.importExcelFullAccordion() },
            { text: "📄 Importer template Word", action: () => this.importTemplateWord() },
            { text: "Exporter Excel", action: () => this.exportExcel() },
            { text: "Exporter template Excel", action: () => this.exportTemplate() },
            { text: "Exporter template Word", action: () => this.exportTemplateWord() },
            { text: "Intégration Doc", action: () => this.integrationDoc() }
          ]
        },
        {
          id: "modelisation", title: "Modélisation Pandas", icon: "🐼",
          items: [
            { text: "Calcul des écarts", action: () => this.executePandasAgent(), shortcut: "Ctrl+P" },
            { text: "Modélisation tables", action: () => this.executeModelisation() },
            { text: "Modélisation table n8n", action: () => this.executeModelisationN8n(), shortcut: "Ctrl+M" },
            { text: "📊 Lead Balance", action: () => this.executeLeadBalance(), shortcut: "Ctrl+L" }
          ]
        },
        {
          id: "lead-balance", title: "Lead balance", icon: "📊",
          items: [
            { text: "📑 Export Lead balance integrale", action: () => this.exportLeadBalanceIntegrale() },
            { text: "📂 Export Lead sheet integrale", action: () => this.exportLeadSheetIntegrale() },
            { text: "📄 Export Lead sheet", action: () => this.exportLeadSheet() }
          ]
        },
        {
          id: "etats-financiers", title: "États Financiers SYSCOHADA", icon: "📈",
          items: [
            { text: "📊 Calculer États Financiers", action: () => this.executeEtatsFinanciers(), shortcut: "Ctrl+F" },
            { text: "📥 Importer Balance Excel", action: () => this.importBalanceExcel() },
            { text: "📋 Afficher Bilan", action: () => this.showBilan() },
            { text: "📋 Afficher Compte de Résultat", action: () => this.showCompteResultat() }
          ]
        },
        {
          id: "echantillonnage", title: "Échantillonnage Audit", icon: "🎲",
          items: [
            { text: "🎲 Aléatoire simple", action: () => this.executeSampleRandom(), shortcut: "Ctrl+Shift+1" },
            { text: "📏 Systématique (intervalle)", action: () => this.executeSampleSystematic(), shortcut: "Ctrl+Shift+2" },
            { text: "💰 Monétaire (MUS)", action: () => this.executeSampleMonetary(), shortcut: "Ctrl+Shift+3" },
            { text: "📊 Stratifié", action: () => this.executeSampleStratified(), shortcut: "Ctrl+Shift+4" },
            { text: "📌 Enregistrements fixes", action: () => this.executeSampleFixed(), shortcut: "Ctrl+Shift+5" },
            { text: "🔄 Avec remise", action: () => this.executeSampleWithReplacement(), shortcut: "Ctrl+Shift+6" },
            { text: "📐 Calculer taille échantillon", action: () => this.calculateSampleSize(), shortcut: "Ctrl+Shift+S" },
            { text: "📑 Export Echantillonnage integrale", action: () => this.exportEchantillonnageIntegrale() },
            { text: "📄 Export Echantillonnage table", action: () => this.exportEchantillonnageTable() }
          ]
        },
        {
          id: "analyse-fraude", title: "Analyse & Détection Fraude", icon: "🔍",
          items: [
            { text: "👥 Doublons (DUPLICATES)", action: () => this.analyzeDetectDuplicates() },
            { text: "🔢 Trous séquence (GAPS)", action: () => this.analyzeDetectGaps() },
            { text: "📊 Loi de Benford", action: () => this.analyzeBenford() },
            { text: "🎯 Seuils suspects", action: () => this.analyzeThreshold() },
            { text: "📅 Transactions week-end", action: () => this.analyzeWeekend() },
            { text: "🔵 Montants ronds", action: () => this.analyzeRoundAmounts() },
            { text: "📈 Valeurs aberrantes (Z-score)", action: () => this.analyzeOutliers() },
            { text: "📉 Changements brutaux", action: () => this.analyzePeriodChanges() }
          ]
        },
        {
          id: "rapports-audit", title: "Rapports d'Audit", icon: "📝",
          items: [
            { text: "📋 Export Rapport Structuré", action: () => this.exportAuditReport(), shortcut: "Ctrl+Shift+R" },
            { text: "📄 Export Synthèse FRAP", action: () => this.exportAuditReport('synthese_frap') },
            { text: "📑 Export Rapport Provisoire", action: () => this.exportAuditReport('rapport_provisoire') },
            { text: "📖 Export Rapport Final", action: () => this.exportAuditReport('rapport_final') },
            { text: "📝 Export FRAP Individuelle", action: () => this.exportFrapIndividuelle(), shortcut: "Ctrl+Shift+F" }
          ]
        },
        {
          id: "papier-travail", title: "Papier de travail", icon: "📁",
          items: [
            { text: "📊 Totalisation", action: () => this.toggleTotalisationPapierTravail() },
            { text: "🔄 Actualiser Totalisation", action: () => this.actualiserTotalisationPapierTravail() },
            { text: "🗑️ Supprimer Totalisation", action: () => this.supprimerTotalisationPapierTravail() },
            { text: "─────────────────────", action: null },
            { text: "📐 Ajouter Schéma de calcul", action: () => this.ajouterSchemaCalcul() },
            { text: "🔄 Régénérer Schéma de calcul", action: () => this.regenererSchemaCalcul() },
            { text: "🗑️ Supprimer Schéma de calcul", action: () => this.supprimerSchemaCalcul() },
            { text: "─────────────────────", action: null },
            { text: "📎 Ajouter Cross-réf horizontale", action: () => this.ajouterCrossRefHorizontale() },
            { text: "🔄 Régénérer Cross-réf horizontale", action: () => this.regenererCrossRefHorizontale() },
            { text: "🗑️ Supprimer Cross-réf horizontale", action: () => this.supprimerCrossRefHorizontale() }
          ]
        }
      ];
    }

    stripLeadingSymbol(text) {
      return String(text || "").replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u, "").trim();
    }

    getSectionIconSvg(sectionId) {
      const iconMap = {
        edition: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>',
        lignes: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/></svg>',
        colonnes: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/><path d="M15 3v18"/></svg>',
        arithmetique: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#a78bfa" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="16" height="20" x="4" y="2" rx="2"/><line x1="8" x2="16" y1="6" y2="6"/><line x1="8" x2="8" y1="10" y2="10"/><line x1="12" x2="12" y1="10" y2="10"/><line x1="16" x2="16" y1="10" y2="10"/><line x1="8" x2="8" y1="14" y2="14"/><line x1="12" x2="12" y1="14" y2="14"/><line x1="16" x2="16" y1="14" y2="18"/></svg>',
        risques: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fb7185" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
        tables: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#60a5fa" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18"/><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/></svg>',
        excel: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M8 13h2l2 3 2-3h2"/><path d="M8 17h8"/></svg>',
        modelisation: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/></svg>',
        "lead-balance": '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#2dd4bf" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" x2="12" y1="20" y2="10"/><line x1="18" x2="18" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="16"/></svg>',
        "etats-financiers": '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>',
        echantillonnage: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#a78bfa" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="5" y="5" rx="2"/><circle cx="9.5" cy="9.5" r="0.8" fill="#a78bfa"/><circle cx="14.5" cy="14.5" r="0.8" fill="#a78bfa"/><circle cx="14.5" cy="9.5" r="0.8" fill="#a78bfa"/><circle cx="9.5" cy="14.5" r="0.8" fill="#a78bfa"/></svg>',
        "analyse-fraude": '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f472b6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>',
        "rapports-audit": '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fb7185" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" x2="8" y1="13" y2="13"/><line x1="16" x2="8" y1="17" y2="17"/></svg>',
        "papier-travail": '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/></svg>',
      };
      return iconMap[sectionId] || iconMap.tables;
    }

    getItemIconSvg(sectionId, label) {
      const lower = String(label || "").toLowerCase();
      if (lower.includes("supprimer") || lower.includes("vider") || lower.includes("effacer")) {
        return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#f87171" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>';
      }
      if (lower.includes("dupliquer") || lower.includes("copier")) {
        return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#a78bfa" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>';
      }
      if (lower.includes("importer")) {
        return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M12 18v-6"/><path d="m9 15 3-3 3 3"/></svg>';
      }
      if (lower.includes("export")) {
        return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#fb7185" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M12 12v6"/><path d="m15 15-3 3-3-3"/></svg>';
      }
      if (lower.includes("actualiser") || lower.includes("régénérer")) {
        return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>';
      }
      if (lower.includes("activer")) {
        return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
      }
      return this.getSectionIconSvg(sectionId).replace('width="14" height="14"', 'width="13" height="13"');
    }

    createMenuElement() {
      this.menuElement = document.createElement("div");
      this.menuElement.id = "contextual-table-menu-advanced";
      this.menuElement.className = "contextual-menu-accordion";
      this.menuElement.style.cssText = `
        position: fixed;
        background: #0f172a;
        border: 1px solid #334155;
        border-radius: 12px;
        box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.55);
        padding: 6px;
        z-index: 15000;
        display: none;
        width: 288px;
        font-family: inherit;
        font-size: 12px;
        color: #f1f5f9;
        opacity: 0;
        transform: translateY(-6px) scale(0.98);
        transition: opacity 0.16s ease, transform 0.16s ease;
        overflow: hidden;
      `;

      const header = document.createElement("div");
      header.className = "menu-header";
      header.style.cssText = `
        padding: 6px 8px 8px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        border-bottom: 1px solid #1e293b;
        margin-bottom: 4px;
      `;
      header.innerHTML = `
        <div style="min-width: 0; flex: 1;">
          <div style="color: #ffffff; font-weight: 600; font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Menu Table</div>
          <div style="color: #94a3b8; font-size: 10px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Actions avancées · Chat &amp; Audit</div>
        </div>
        <div style="display: flex; align-items: center; gap: 4px; flex-shrink: 0;">
          <button type="button" class="menu-switch-btn" title="Basculer vers le menu contextuel Templates Doc / Multi-onglet" style="display: inline-flex; align-items: center; gap: 4px; background: #1e293b; border: 1px solid #475569; color: #fcd34d; font-size: 10px; font-weight: 600; padding: 3px 7px; border-radius: 6px; cursor: pointer; white-space: nowrap; transition: background 0.15s ease, border-color 0.15s ease;">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/></svg>
            <span>Switch menu</span>
          </button>
          <button type="button" class="menu-close-btn" title="Fermer" style="background: transparent; border: none; color: #94a3b8; font-size: 16px; cursor: pointer; padding: 2px 4px; line-height: 1; border-radius: 4px;">×</button>
        </div>
      `;
      this.menuElement.appendChild(header);

      const sectionsContainer = document.createElement("div");
      sectionsContainer.className = "menu-sections-container";
      sectionsContainer.style.cssText = `max-height: min(560px, 78vh); overflow-y: auto; padding: 2px 0; background: transparent;`;

      this.getMenuSections().forEach(section => {
        sectionsContainer.appendChild(this.createAccordionSection(section));
      });

      this.createHiddenTemplateFileInputs();
      sectionsContainer.appendChild(this.createTemplatesSection());

      this.menuElement.appendChild(sectionsContainer);
      this.setupMenuEventHandlers();
      document.body.appendChild(this.menuElement);
    }

    createHiddenTemplateFileInputs() {
      const configs = [
        {
          prop: "templateWordTablesInput",
          accept: ".doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        },
        {
          prop: "templateWordReportInput",
          accept: ".doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        },
        {
          prop: "templateExcelInput",
          accept: ".xlsx,.xls,.xlsm,.ods,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel",
        },
        {
          prop: "templateIntegraleInput",
          accept: ".doc,.docx,.xlsx,.xls,.xlsm,.ods,.csv,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel",
          multiple: true,
        },
      ];

      configs.forEach(({ prop, accept, multiple }) => {
        if (this[prop] && this[prop].parentNode) {
          this[prop].parentNode.removeChild(this[prop]);
        }
        const input = document.createElement("input");
        input.type = "file";
        input.hidden = true;
        input.accept = accept;
        if (multiple) {
          input.multiple = true;
        }
        input.style.display = "none";
        input.addEventListener("change", (e) => {
          const target = e.target;
          const files = target && target.files ? Array.from(target.files) : [];
          if (target) {
            target.value = "";
          }
          const pending = this.pendingTemplateImportOptions;
          this.pendingTemplateImportOptions = null;
          if (files.length > 0 && pending) {
            if (pending.format === "integrale") {
              void this.executeTemplateImportIntegrale(files, pending);
            } else {
              void this.executeTemplateImport(files[0], pending);
            }
          }
        });
        document.body.appendChild(input);
        this[prop] = input;
      });
    }

    createTemplatesSection() {
      const sectionWrap = document.createElement("div");
      sectionWrap.className = "templates-menu-section";
      sectionWrap.style.cssText = "margin-top: 4px; padding-top: 4px; border-top: 1px solid #1e293b;";

      const lockRow = document.createElement("div");
      lockRow.style.cssText = "display: flex; align-items: center; justify-content: flex-end; padding: 0 8px 2px;";
      lockRow.innerHTML = `
        <span class="templates-lock-badge" style="display: none; font-size: 10px; font-weight: 600; color: #fca5a5; background: rgba(127, 29, 29, 0.45); border: 1px solid rgba(248, 113, 113, 0.35); padding: 1px 6px; border-radius: 4px;">Étape verrouillée</span>
      `;
      this.templateLockBadgeEl = lockRow.querySelector(".templates-lock-badge");
      sectionWrap.appendChild(lockRow);

      const svgDoc = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>';
      const svgReport = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fb7185" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>';
      const svgExcel = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M8 13h2l2 3 2-3h2"/><path d="M8 17h8"/></svg>';
      const svgIntegrale = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#34d399" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>';
      const svgFileUp = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M12 12v6"/><path d="m15 15-3-3-3 3"/></svg>';
      const svgFileDown = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fb7185" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M12 18v-6"/><path d="m9 15 3 3 3-3"/></svg>';
      const svgChevron = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>';

      const buildDropdownGroup = (kind, buttonText, textColor, groups) => {
        const groupBox = document.createElement("div");
        groupBox.style.cssText = "margin-bottom: 2px;";

        const triggerBtn = document.createElement("button");
        triggerBtn.type = "button";
        triggerBtn.dataset.templateTrigger = kind;
        triggerBtn.style.cssText = `width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 10px; border: none; border-radius: 6px; background: transparent; color: ${textColor}; font-size: 12px; font-weight: 500; cursor: pointer; transition: background 0.15s ease;`;
        triggerBtn.innerHTML = `
          <span style="display: flex; align-items: center; gap: 8px;">
            <span style="display: inline-flex; align-items: center; flex-shrink: 0;">${kind === "import" ? svgFileUp : svgFileDown}</span>
            <span>${buttonText}</span>
          </span>
          <span class="template-sub-arrow" style="display: inline-flex; align-items: center; transition: transform 0.18s ease;">${svgChevron}</span>
        `;
        triggerBtn.addEventListener("mouseenter", () => {
          triggerBtn.style.background = "#1e293b";
        });
        triggerBtn.addEventListener("mouseleave", () => {
          triggerBtn.style.background = "transparent";
        });

        const panel = document.createElement("div");
        panel.className = `templates-dropdown-panel templates-dropdown-${kind}`;
        panel.style.cssText = "display: none; margin: 4px 4px 2px; background: #020617; border: 1px solid #1e293b; border-radius: 8px; padding: 4px;";

        groups.forEach((grp, grpIdx) => {
          if (grpIdx > 0) {
            const sep = document.createElement("div");
            sep.style.cssText = "height: 1px; background: #1e293b; margin: 4px 6px;";
            panel.appendChild(sep);
          }

          const grpHeader = document.createElement("div");
          const hdrColor = grp.headerColor || (grpIdx > 0 ? "#fcd34d" : "#94a3b8");
          grpHeader.style.cssText = `padding: 3px 8px; font-size: 9px; font-weight: 600; letter-spacing: 0.05em; color: ${hdrColor}; text-transform: uppercase;`;
          grpHeader.textContent = grp.title;
          panel.appendChild(grpHeader);

          grp.items.forEach((opt) => {
            const itemBtn = document.createElement("button");
            itemBtn.type = "button";
            itemBtn.dataset.templateAction = kind;
            itemBtn.dataset.templateFormat = opt.format;
            itemBtn.dataset.templateDesign = opt.designMode;
            const itemColor = opt.textColor || (opt.designMode === "with-design" ? "#fef3c7" : "#e2e8f0");
            itemBtn.style.cssText = `width: 100%; display: flex; align-items: center; gap: 8px; padding: 5px 8px; border: none; border-radius: 5px; background: transparent; color: ${itemColor}; font-size: 11px; font-weight: ${opt.fontWeight || "400"}; text-align: left; cursor: pointer; transition: background 0.12s ease;`;
            itemBtn.innerHTML = `<span style="display:inline-flex;align-items:center;flex-shrink:0;">${opt.iconSvg}</span><span>${opt.label}</span>`;

            itemBtn.addEventListener("mouseenter", () => {
              if (!itemBtn.disabled) itemBtn.style.background = "#1e293b";
            });
            itemBtn.addEventListener("mouseleave", () => {
              itemBtn.style.background = "transparent";
            });
            itemBtn.addEventListener("click", (e) => {
              e.stopPropagation();
              if (this.isTemplateBusy) return;
              if (kind === "import") {
                if (opt.format === "integrale") {
                  this.triggerTemplateIntegraleImportPicker();
                } else {
                  this.triggerTemplateImportPicker(opt.format, opt.designMode);
                }
              } else if (opt.format === "integrale") {
                void this.executeTemplateExportIntegrale();
              } else {
                void this.executeTemplateExport(opt.format, opt.designMode);
              }
            });

            panel.appendChild(itemBtn);
          });
        });

        triggerBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (kind === "import" && this.isStepLockedForTemplates()) {
            this.showAlert("🔒 Étape verrouillée : l'importation est désactivée.");
            return;
          }
          const next = this.activeTemplateSubMenu === kind ? null : kind;
          this.setTemplateSubMenu(next);
        });

        groupBox.appendChild(triggerBtn);
        groupBox.appendChild(panel);

        if (kind === "import") {
          this.templateImportBtnEl = triggerBtn;
          this.templateImportPanelEl = panel;
        } else {
          this.templateExportBtnEl = triggerBtn;
          this.templateExportPanelEl = panel;
        }
        return groupBox;
      };

      const importGroup = buildDropdownGroup("import", "Importer étape mission", "#7dd3fc", [
        {
          title: "Standard",
          items: [
            { label: "Word · Tables (.doc / .docx)", format: "word-tables", designMode: "without-design", iconSvg: svgDoc },
            { label: "Word · Rapport (.doc / .docx)", format: "word-report", designMode: "without-design", iconSvg: svgReport },
            { label: "Excel (.xlsx / .xls)", format: "excel", designMode: "without-design", iconSvg: svgExcel },
            { label: "Excel · Multi-onglets (.xlsx / .xls)", format: "excel-multi", designMode: "without-design", iconSvg: svgExcel },
          ],
        },
        {
          title: "Avec [Modélisation design]",
          items: [
            { label: "Word · Tables + Design", format: "word-tables", designMode: "with-design", iconSvg: svgDoc },
            { label: "Word · Rapport + Design", format: "word-report", designMode: "with-design", iconSvg: svgReport },
            { label: "Excel + Design (.xlsx)", format: "excel", designMode: "with-design", iconSvg: svgExcel },
            { label: "Excel · Multi-onglets + Design", format: "excel-multi", designMode: "with-design", iconSvg: svgExcel },
          ],
        },
        {
          title: "Dossier complet (Accordéon)",
          headerColor: "#6ee7b7",
          items: [
            { label: "Import étape mission intégrale", format: "integrale", designMode: "auto", textColor: "#a7f3d0", fontWeight: "600", iconSvg: svgIntegrale },
          ],
        },
      ]);

      const exportGroup = buildDropdownGroup("export", "Exporter étape mission", "#fda4af", [
        {
          title: "Standard",
          items: [
            { label: "Word · Tables (.doc)", format: "word-tables", designMode: "without-design", iconSvg: svgDoc },
            { label: "Word · Rapport (.doc)", format: "word-report", designMode: "without-design", iconSvg: svgReport },
            { label: "Excel (.xlsx)", format: "excel", designMode: "without-design", iconSvg: svgExcel },
            { label: "Excel · Multi-onglets (.xlsx)", format: "excel-multi", designMode: "without-design", iconSvg: svgExcel },
          ],
        },
        {
          title: "Avec [Modélisation design]",
          items: [
            { label: "Word · Tables + Design", format: "word-tables", designMode: "with-design", iconSvg: svgDoc },
            { label: "Word · Rapport + Design", format: "word-report", designMode: "with-design", iconSvg: svgReport },
            { label: "Excel + Design (.xlsx)", format: "excel", designMode: "with-design", iconSvg: svgExcel },
            { label: "Excel · Multi-onglets + Design", format: "excel-multi", designMode: "with-design", iconSvg: svgExcel },
          ],
        },
        {
          title: "Dossier complet (Accordéon)",
          headerColor: "#6ee7b7",
          items: [
            { label: "Export étape mission intégrale", format: "integrale", designMode: "auto", textColor: "#a7f3d0", fontWeight: "600", iconSvg: svgIntegrale },
          ],
        },
      ]);

      const svgTrash = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#f87171" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>';

      const buildDeleteBtn = (label, textColor, onClickFn) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.style.cssText = `width: 100%; display: flex; align-items: center; gap: 8px; padding: 6px 10px; border: none; border-radius: 6px; background: transparent; color: ${textColor}; font-size: 12px; font-weight: 500; text-align: left; cursor: pointer; transition: background 0.15s ease;`;
        btn.innerHTML = `<span style="display: inline-flex; align-items: center; flex-shrink: 0;">${svgTrash}</span><span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${label}</span>`;
        btn.addEventListener("mouseenter", () => {
          if (!btn.disabled) btn.style.background = "rgba(127, 29, 29, 0.45)";
        });
        btn.addEventListener("mouseleave", () => {
          btn.style.background = "transparent";
        });
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (this.isTemplateBusy) return;
          void onClickFn();
        });
        return btn;
      };

      const deleteSep = document.createElement("div");
      deleteSep.style.cssText = "height: 1px; background: #1e293b; margin: 4px 6px;";

      const deleteStepBtn = buildDeleteBtn("Supprimer étape de mission", "#fca5a5", () => this.executeTemplateDeleteStep());
      const deleteAllBtn = buildDeleteBtn("Suppression intégrale des étapes mission", "#f87171", () => this.executeTemplateDeleteAllIntegrale());
      this.templateDeleteStepBtnEl = deleteStepBtn;
      this.templateDeleteAllBtnEl = deleteAllBtn;

      sectionWrap.appendChild(importGroup);
      sectionWrap.appendChild(exportGroup);
      sectionWrap.appendChild(deleteSep);
      sectionWrap.appendChild(deleteStepBtn);
      sectionWrap.appendChild(deleteAllBtn);
      return sectionWrap;
    }

    setTemplateSubMenu(next) {
      this.activeTemplateSubMenu = next;
      const syncPanel = (btn, panel, isOpen) => {
        if (!btn || !panel) return;
        panel.style.display = isOpen ? "block" : "none";
        const arrow = btn.querySelector(".template-sub-arrow");
        if (arrow) {
          arrow.style.transform = isOpen ? "rotate(90deg)" : "rotate(0deg)";
        }
      };
      syncPanel(this.templateImportBtnEl, this.templateImportPanelEl, next === "import");
      syncPanel(this.templateExportBtnEl, this.templateExportPanelEl, next === "export");

      if (next && this.menuElement && this.isMenuVisible) {
        setTimeout(() => {
          const rect = this.menuElement.getBoundingClientRect();
          if (rect.bottom > window.innerHeight) {
            this.menuElement.style.top = `${Math.max(8, window.innerHeight - rect.height - 10)}px`;
          }
        }, 20);
      }
    }

    isStepLockedForTemplates() {
      try {
        if (window.eauditMissionTemplatesAPI && typeof window.eauditMissionTemplatesAPI.isStepLocked === "function") {
          return Boolean(window.eauditMissionTemplatesAPI.isStepLocked(this.targetTable));
        }
      } catch {
        // fallback check below
      }
      if (this.targetTable && this.targetTable.closest('[data-step-locked="true"]')) return true;
      return document.body.dataset.stepLocked === "true";
    }

    refreshTemplatesLockState() {
      const locked = this.isStepLockedForTemplates();
      if (this.templateLockBadgeEl) {
        this.templateLockBadgeEl.style.display = locked ? "inline-block" : "none";
      }
      if (this.templateImportBtnEl) {
        this.templateImportBtnEl.style.opacity = locked ? "0.45" : "1";
        this.templateImportBtnEl.style.cursor = locked ? "not-allowed" : "pointer";
        this.templateImportBtnEl.title = locked ? "Étape verrouillée : importation désactivée" : "Importer un document Word ou Excel dans l'étape";
      }
      if (this.templateImportPanelEl) {
        this.templateImportPanelEl.querySelectorAll("button").forEach((btn) => {
          btn.disabled = locked;
          btn.style.opacity = locked ? "0.45" : "1";
          btn.style.cursor = locked ? "not-allowed" : "pointer";
        });
      }
      if (this.templateDeleteStepBtnEl) {
        this.templateDeleteStepBtnEl.disabled = locked;
        this.templateDeleteStepBtnEl.style.opacity = locked ? "0.45" : "1";
        this.templateDeleteStepBtnEl.style.cursor = locked ? "not-allowed" : "pointer";
      }
      if (this.templateDeleteAllBtnEl) {
        this.templateDeleteAllBtnEl.disabled = locked;
        this.templateDeleteAllBtnEl.style.opacity = locked ? "0.45" : "1";
        this.templateDeleteAllBtnEl.style.cursor = locked ? "not-allowed" : "pointer";
      }
      if (locked && this.activeTemplateSubMenu === "import") {
        this.setTemplateSubMenu(null);
      }
    }

    triggerTemplateImportPicker(format, designMode) {
      if (this.isStepLockedForTemplates()) {
        this.showAlert("🔒 Étape verrouillée : l'importation est désactivée.");
        return;
      }
      const targetTable = this.targetTable;
      this.pendingTemplateImportOptions = { format, designMode, targetTable };

      const input =
        format === "word-tables"
          ? this.templateWordTablesInput
          : format === "word-report"
            ? this.templateWordReportInput
            : format === "excel" || format === "excel-multi"
              ? this.templateExcelInput
              : this.templateExcelInput;

      this.hideMenu();
      if (input) {
        input.click();
      } else {
        this.showAlert("❌ Sélecteur de fichier indisponible.");
      }
    }

    triggerTemplateIntegraleImportPicker() {
      if (this.isStepLockedForTemplates()) {
        this.showAlert("🔒 Étape verrouillée : l'importation est désactivée.");
        return;
      }
      const targetTable = this.targetTable;
      this.pendingTemplateImportOptions = { format: "integrale", designMode: "auto", targetTable };
      this.hideMenu();
      if (this.templateIntegraleInput) {
        this.templateIntegraleInput.click();
      } else {
        this.showAlert("❌ Sélecteur multi-fichiers indisponible.");
      }
    }

    showTemplateLoadingToast(message) {
      if (this.templateBusyToastEl && this.templateBusyToastEl.parentNode) {
        const textSpan = this.templateBusyToastEl.querySelector(".eaudit-template-toast-text");
        if (textSpan) {
          textSpan.textContent = message;
          return;
        }
      }
      this.dismissTemplateLoadingToast();
      const toast = document.createElement("div");
      toast.style.cssText = "position: fixed; top: 20px; right: 20px; background: linear-gradient(135deg, #0f172a, #1e293b); color: #ffffff; padding: 12px 18px; border-radius: 10px; box-shadow: 0 8px 24px rgba(15,23,42,0.35); z-index: 25500; font-size: 13px; display: flex; align-items: center; gap: 10px; border: 1px solid rgba(148,163,184,0.3);";
      toast.innerHTML = `<span style="display:inline-block;width:14px;height:14px;border:2px solid rgba(255,255,255,0.3);border-top-color:#38bdf8;border-radius:50%;animation:eauditSpin 0.8s linear infinite;"></span><span class="eaudit-template-toast-text">${this.escapeHtml(message)}</span>`;
      if (!document.getElementById("eaudit-template-spin-style")) {
        const st = document.createElement("style");
        st.id = "eaudit-template-spin-style";
        st.textContent = "@keyframes eauditSpin { to { transform: rotate(360deg); } }";
        document.head.appendChild(st);
      }
      document.body.appendChild(toast);
      this.templateBusyToastEl = toast;
    }

    dismissTemplateLoadingToast() {
      if (this.templateBusyToastEl && this.templateBusyToastEl.parentNode) {
        this.templateBusyToastEl.parentNode.removeChild(this.templateBusyToastEl);
      }
      this.templateBusyToastEl = null;
    }

    async executeTemplateImport(file, opts) {
      if (!window.eauditMissionTemplatesAPI) {
        this.showAlert("❌ Module Templates non initialisé.");
        return;
      }
      if (file.size > this.config.maxFileSize) {
        this.showAlert("⚠️ Fichier trop volumineux (max 20 Mo).");
        return;
      }
      this.isTemplateBusy = true;
      const modeLabel = opts.designMode === "with-design" ? "Avec [Modélisation design]" : "Standard";
      this.showTemplateLoadingToast(`Importation ${file.name} (${modeLabel}) en cours...`);

      try {
        const res = await window.eauditMissionTemplatesAPI.importToTable(opts.targetTable || this.targetTable, file, opts.format, opts.designMode);
        this.dismissTemplateLoadingToast();
        const blockInfo = typeof res.blockCount === "number" ? ` · ${res.blockCount} bloc(s)` : "";
        const sheetInfo = typeof res.sheetCount === "number" && res.sheetCount > 1 ? ` · ${res.sheetCount} onglet(s)` : "";
        this.showQuickNotification(`✅ Importé : ${res.fileName} (${res.tableCount} table(s)${sheetInfo}${blockInfo})`);
      } catch (err) {
        this.dismissTemplateLoadingToast();
        this.showAlert(`❌ Erreur d'importation : ${err && err.message ? err.message : String(err)}`);
      } finally {
        this.isTemplateBusy = false;
      }
    }

    async executeTemplateImportIntegrale(files, opts) {
      if (!window.eauditMissionTemplatesAPI || typeof window.eauditMissionTemplatesAPI.importMissionStepsIntegrale !== "function") {
        this.showAlert("❌ Module Import intégral non initialisé.");
        return;
      }
      const oversized = files.filter((f) => f.size > this.config.maxFileSize);
      const validFiles = files.filter((f) => f.size <= this.config.maxFileSize);
      if (validFiles.length === 0) {
        this.showAlert("⚠️ Fichier(s) trop volumineux (max 20 Mo par fichier).");
        return;
      }
      this.isTemplateBusy = true;
      this.showTemplateLoadingToast(`Import intégral (${validFiles.length} fichier(s)) en cours...`);

      try {
        const res = await window.eauditMissionTemplatesAPI.importMissionStepsIntegrale(
          opts?.targetTable || this.targetTable,
          validFiles,
          (idx, total, fileName) => {
            this.showTemplateLoadingToast(`Import intégral (${idx}/${total}) : ${fileName}`);
          }
        );
        this.dismissTemplateLoadingToast();
        const actionWord = res.createdNewAccordion ? "créé" : "enrichi";
        const combinedErrors = [...oversized.map((f) => `${f.name} (> 20 Mo)`), ...(res.errors || [])];
        const errNote = combinedErrors.length > 0 ? ` · ${combinedErrors.length} ignoré(s)` : "";
        this.showQuickNotification(`✅ Import intégral : ${res.importedCount} étape(s) ajoutée(s) · accordéon ${actionWord} (${res.totalSections} étape(s))${errNote}`);
        if (combinedErrors.length > 0) {
          this.showAlert(`⚠️ ${combinedErrors.length} fichier(s) non importé(s) :\n${combinedErrors.slice(0, 4).join("\n")}`);
        }
      } catch (err) {
        this.dismissTemplateLoadingToast();
        this.showAlert(`❌ Erreur import intégral : ${err && err.message ? err.message : String(err)}`);
      } finally {
        this.isTemplateBusy = false;
      }
    }

    async executeTemplateExport(format, designMode) {
      if (!window.eauditMissionTemplatesAPI) {
        this.showAlert("❌ Module Templates non initialisé.");
        return;
      }
      const targetTable = this.targetTable;
      this.hideMenu();
      this.isTemplateBusy = true;
      const modeLabel = designMode === "with-design" ? "Avec [Modélisation design]" : "Standard";
      this.showTemplateLoadingToast(`Exportation étape mission (${modeLabel}) en cours...`);

      try {
        const res = await window.eauditMissionTemplatesAPI.exportFromTable(targetTable, format, designMode);
        this.dismissTemplateLoadingToast();
        const blockInfo = typeof res.blockCount === "number" ? ` · ${res.blockCount} bloc(s)` : "";
        const sheetInfo = typeof res.sheetCount === "number" && res.sheetCount > 1 ? ` · ${res.sheetCount} onglet(s)` : "";
        this.showQuickNotification(`✅ Exporté : ${res.filename} (${res.tableCount} table(s)${sheetInfo}${blockInfo})`);
      } catch (err) {
        this.dismissTemplateLoadingToast();
        this.showAlert(`❌ Erreur d'exportation : ${err && err.message ? err.message : String(err)}`);
      } finally {
        this.isTemplateBusy = false;
      }
    }

    async executeTemplateExportIntegrale() {
      if (!window.eauditMissionTemplatesAPI || typeof window.eauditMissionTemplatesAPI.exportMissionStepsIntegrale !== "function") {
        this.showAlert("❌ Module Export intégral non initialisé.");
        return;
      }
      const targetTable = this.targetTable;
      this.hideMenu();
      this.isTemplateBusy = true;
      this.showTemplateLoadingToast("Préparation de l'export intégral des étapes...");

      try {
        const res = await window.eauditMissionTemplatesAPI.exportMissionStepsIntegrale(targetTable, (idx, total, stepTitle) => {
          this.showTemplateLoadingToast(`Export intégral (${idx}/${total}) : ${stepTitle}`);
        });
        this.dismissTemplateLoadingToast();
        const skippedNote = res.skippedCount > 0 ? ` (${res.skippedCount} ignorée(s))` : "";
        this.showQuickNotification(`✅ Export intégral terminé : ${res.exportedCount} étape(s) exportée(s)${skippedNote}`);
      } catch (err) {
        this.dismissTemplateLoadingToast();
        this.showAlert(`❌ Erreur export intégral : ${err && err.message ? err.message : String(err)}`);
      } finally {
        this.isTemplateBusy = false;
      }
    }

    async executeTemplateDeleteStep() {
      if (this.isStepLockedForTemplates()) {
        this.showAlert("🔒 Étape verrouillée : la suppression est désactivée.");
        return;
      }
      if (!window.eauditMissionTemplatesAPI || typeof window.eauditMissionTemplatesAPI.deleteMissionStep !== "function") {
        this.showAlert("❌ Module Suppression non initialisé.");
        return;
      }
      const targetTable = this.targetTable;
      this.hideMenu();
      const confirmed = await this.askConfirm("Voulez-vous vraiment supprimer cette étape de mission ?\n\nCette action est définitive.");
      if (!confirmed) return;

      this.isTemplateBusy = true;
      this.showTemplateLoadingToast("Suppression de l'étape de mission en cours...");
      try {
        const res = await window.eauditMissionTemplatesAPI.deleteMissionStep(targetTable);
        this.dismissTemplateLoadingToast();
        const remainNote = res.deletedEntireMessage
          ? "message supprimé"
          : `${res.remainingSections} étape(s) restante(s)`;
        this.showQuickNotification(`✅ Étape « ${res.deletedStepTitle} » supprimée (${remainNote}).`);
      } catch (err) {
        this.dismissTemplateLoadingToast();
        this.showAlert(`❌ Erreur suppression étape : ${err && err.message ? err.message : String(err)}`);
      } finally {
        this.isTemplateBusy = false;
      }
    }

    async executeTemplateDeleteAllIntegrale() {
      if (this.isStepLockedForTemplates()) {
        this.showAlert("🔒 Dossier verrouillé : la suppression intégrale est désactivée.");
        return;
      }
      if (!window.eauditMissionTemplatesAPI || typeof window.eauditMissionTemplatesAPI.deleteAllMissionStepsIntegrale !== "function") {
        this.showAlert("❌ Module Suppression intégrale non initialisé.");
        return;
      }
      const targetTable = this.targetTable;
      this.hideMenu();
      const confirmed = await this.askConfirm("Voulez-vous vraiment supprimer TOUTES les étapes de mission et leurs sections ?\n\nSeule la section Couverture sera conservée.");
      if (!confirmed) return;

      this.isTemplateBusy = true;
      this.showTemplateLoadingToast("Suppression intégrale des étapes de mission en cours...");
      try {
        const res = await window.eauditMissionTemplatesAPI.deleteAllMissionStepsIntegrale(targetTable);
        this.dismissTemplateLoadingToast();
        this.showQuickNotification(`✅ Suppression intégrale : ${res.deletedCount} étape(s) supprimée(s) · Couverture conservée.`);
      } catch (err) {
        this.dismissTemplateLoadingToast();
        this.showAlert(`❌ Erreur suppression intégrale : ${err && err.message ? err.message : String(err)}`);
      } finally {
        this.isTemplateBusy = false;
      }
    }

    createAccordionSection(section) {
      const wrapper = document.createElement("div");
      wrapper.className = "accordion-section";
      wrapper.dataset.sectionId = section.id;

      const header = document.createElement("div");
      header.className = "accordion-header";
      header.style.cssText = `display: flex; justify-content: space-between; align-items: center; padding: 6px 10px; cursor: pointer; transition: background 0.15s ease; border-radius: 6px; margin: 1px 0;`;
      header.innerHTML = `
        <div style="display: flex; align-items: center; gap: 8px; min-width: 0;">
          <span style="display: inline-flex; align-items: center; flex-shrink: 0;">${this.getSectionIconSvg(section.id)}</span>
          <span style="color: #e2e8f0; font-weight: 500; font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${this.escapeHtml(section.title)}</span>
        </div>
        <span class="accordion-arrow" style="display: inline-flex; align-items: center; color: #94a3b8; transition: transform 0.18s ease; flex-shrink: 0;">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>
        </span>
      `;

      header.addEventListener("mouseenter", () => {
        if (!this.expandedSections.has(section.id)) {
          header.style.background = "#1e293b";
        }
      });
      header.addEventListener("mouseleave", () => {
        if (!this.expandedSections.has(section.id)) {
          header.style.background = "transparent";
        }
      });

      const content = document.createElement("div");
      content.className = "accordion-content";
      content.style.cssText = `max-height: 0; overflow: hidden; transition: max-height 0.2s ease-out; background: #020617; border: 1px solid transparent; border-radius: 8px; margin: 0 4px;`;

      section.items.forEach(item => content.appendChild(this.createMenuItem(item, section.id)));

      header.addEventListener("click", (e) => {
        e.stopPropagation();
        this.toggleSection(section.id, header, content);
      });

      wrapper.appendChild(header);
      wrapper.appendChild(content);
      return wrapper;
    }

    createMenuItem(item, sectionId) {
      if (!item.action && /^[─\-]+$/.test(String(item.text || "").trim())) {
        const divider = document.createElement("div");
        divider.style.cssText = "height: 1px; background: #1e293b; margin: 4px 8px;";
        return divider;
      }
      const cleanText = this.stripLeadingSymbol(item.text);
      const menuItem = document.createElement("div");
      menuItem.className = "accordion-item";
      menuItem.style.cssText = `display: flex; justify-content: space-between; align-items: center; gap: 6px; padding: 5px 8px; margin: 1px 4px; border-radius: 5px; cursor: pointer; transition: background 0.12s ease, color 0.12s ease; color: #cbd5e1; font-size: 11px;`;
      menuItem.innerHTML = `<span style="display: flex; align-items: center; gap: 7px; min-width: 0;"><span style="display: inline-flex; align-items: center; flex-shrink: 0;">${this.getItemIconSvg(sectionId, cleanText)}</span><span style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${this.escapeHtml(cleanText)}</span></span>${item.shortcut ? `<span style="font-size: 9.5px; color: #94a3b8; background: #1e293b; border: 1px solid #334155; padding: 1px 5px; border-radius: 4px; flex-shrink: 0;">${this.escapeHtml(item.shortcut)}</span>` : ''}`;

      menuItem.addEventListener("mouseenter", () => { menuItem.style.background = "#1e293b"; menuItem.style.color = "#ffffff"; });
      menuItem.addEventListener("mouseleave", () => { menuItem.style.background = "transparent"; menuItem.style.color = "#cbd5e1"; });
      menuItem.addEventListener("click", (e) => {
        e.stopPropagation();
        if (item.action) { try { item.action(); } catch (err) { this.showAlert(`❌ Erreur: ${err.message}`); } }
        this.hideMenu();
      });
      return menuItem;
    }

    toggleSection(sectionId, header, content) {
      const arrow = header.querySelector(".accordion-arrow");
      if (this.expandedSections.has(sectionId)) {
        this.expandedSections.delete(sectionId);
        content.style.maxHeight = "0";
        content.style.borderColor = "transparent";
        content.style.margin = "0 4px";
        content.style.padding = "0";
        if (arrow) arrow.style.transform = "rotate(0deg)";
        header.style.background = "transparent";
      } else {
        this.expandedSections.add(sectionId);
        content.style.borderColor = "#1e293b";
        content.style.margin = "2px 4px 4px";
        content.style.padding = "4px 0";
        content.style.maxHeight = (content.scrollHeight + 12) + "px";
        if (arrow) arrow.style.transform = "rotate(90deg)";
        header.style.background = "#1e293b";
      }
    }

    setupMenuEventHandlers() {
      const switchBtn = this.menuElement.querySelector(".menu-switch-btn");
      if (switchBtn) {
        switchBtn.addEventListener("mouseenter", () => {
          switchBtn.style.background = "#334155";
          switchBtn.style.borderColor = "#64748b";
        });
        switchBtn.addEventListener("mouseleave", () => {
          switchBtn.style.background = "#1e293b";
          switchBtn.style.borderColor = "#475569";
        });
        switchBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          this.switchToTemplateMenu();
        });
      }
      const closeBtn = this.menuElement.querySelector(".menu-close-btn");
      if (closeBtn) {
        closeBtn.addEventListener("mouseenter", () => {
          closeBtn.style.color = "#ffffff";
          closeBtn.style.background = "#1e293b";
        });
        closeBtn.addEventListener("mouseleave", () => {
          closeBtn.style.color = "#94a3b8";
          closeBtn.style.background = "transparent";
        });
        closeBtn.addEventListener("click", (e) => { e.stopPropagation(); this.hideMenu(); });
      }
      this.addEventListenerWithCleanup(this.menuElement, "mouseenter", () => { this.isHoveringMenu = true; this.clearHideTimeout(); });
      this.addEventListenerWithCleanup(this.menuElement, "mouseleave", () => { this.isHoveringMenu = false; });
    }

    addEventListenerWithCleanup(element, event, handler, useCapture = false) {
      element.addEventListener(event, handler, useCapture);
      this.eventListeners.push({ element, event, handler, useCapture });
    }

    findTableFromEvent(e) {
      const path = typeof e.composedPath === "function" ? e.composedPath() : [];
      for (const node of path) {
        if (node instanceof Element) {
          if (node.closest && node.closest("#contextual-table-menu-advanced, .eaudit-modal-overlay, [data-mission-doc-viewer=\"true\"]")) return { table: null, cell: null };
          if (node.tagName === "TABLE") {
            const cell = path.find((n) => n instanceof Element && (n.tagName === "TD" || n.tagName === "TH")) || null;
            return { table: node, cell };
          }
        }
      }
      const targetEl = e.target instanceof Element ? e.target : null;
      if (!targetEl || targetEl.closest("#contextual-table-menu-advanced, .eaudit-modal-overlay, [data-mission-doc-viewer=\"true\"]")) return { table: null, cell: null };
      const table = targetEl.closest("table");
      const cell = targetEl.closest("td, th");
      return { table, cell };
    }

    attachEventListeners() {
      this.addEventListenerWithCleanup(document, "contextmenu", (e) => {
        const { table, cell } = this.findTableFromEvent(e);
        if (table && this.isTableInChat(table)) {
          e.preventDefault();
          e.stopPropagation();
          this.clearHoverTimeout();
          if (cell) {
            this.handleCellClick(e, cell, table);
          } else {
            this.targetTable = table;
          }
          this.showMenu(e.clientX, e.clientY, table);
        }
      }, true);

      this.addEventListenerWithCleanup(document, "click", (e) => {
        const { table, cell } = this.findTableFromEvent(e);
        if (this.isMenuVisible && this.menuElement && !this.menuElement.contains(e.target)) {
          this.hideMenu();
        }
        if (cell && table && this.isTableInChat(table)) {
          this.handleCellClick(e, cell, table);
        }
      }, true);

      this.addEventListenerWithCleanup(document, "keydown", (e) => {
        if (e.key === "Escape" && this.isMenuVisible) this.hideMenu();
        if (e.ctrlKey && e.key === "e" && this.targetTable) { e.preventDefault(); this.enableCellEditing(); }
        if (e.ctrlKey && e.shiftKey && this.targetTable) {
          if (e.key === "ArrowDown") { e.preventDefault(); void this.insertRowBelow(); }
          if (e.key === "ArrowRight") { e.preventDefault(); void this.insertColumnRight(); }
        }
        if (e.ctrlKey && e.key === "p" && this.targetTable) { e.preventDefault(); void this.executePandasAgent(); }
        if (e.ctrlKey && e.key === "m" && this.targetTable) { e.preventDefault(); void this.executeModelisationN8n(); }
        if (e.ctrlKey && e.key === "l" && this.targetTable) { e.preventDefault(); void this.executeLeadBalance(); }
        if (e.ctrlKey && e.key === "f" && this.targetTable) { e.preventDefault(); void this.executeEtatsFinanciers(); }
        // Raccourcis arithmétiques Ctrl+1 à Ctrl+5
        if (e.ctrlKey && e.key === "1" && this.targetTable) { e.preventDefault(); this.executeValidation(); }
        if (e.ctrlKey && e.key === "2" && this.targetTable) { e.preventDefault(); this.executeMouvement(); }
        if (e.ctrlKey && e.key === "3" && this.targetTable) { e.preventDefault(); this.executeRapprochement(); }
        if (e.ctrlKey && e.key === "4" && this.targetTable) { e.preventDefault(); this.executeSeparation(); }
        if (e.ctrlKey && e.key === "5" && this.targetTable) { e.preventDefault(); this.executeEstimation(); }
        if (e.ctrlKey && e.key === "r" && this.targetTable) { e.preventDefault(); void this.executeRiskEvaluation(); }
        // Raccourci Ctrl+Shift+V pour remplacer la table depuis Excel
        if (e.ctrlKey && e.shiftKey && e.key === "V" && this.targetTable) { e.preventDefault(); void this.replaceTableFromExcel(); }
        // Raccourci Ctrl+Shift+P pour coller la table copiée
        if (e.ctrlKey && e.shiftKey && e.key === "P" && this.targetTable) { e.preventDefault(); this.pasteTableFromMemory(); }
        // Raccourcis Échantillonnage Ctrl+Shift+1 à Ctrl+Shift+6 et Ctrl+Shift+S
        if (e.ctrlKey && e.shiftKey && e.key === "1" && this.targetTable) { e.preventDefault(); void this.executeSampleRandom(); }
        if (e.ctrlKey && e.shiftKey && e.key === "2" && this.targetTable) { e.preventDefault(); void this.executeSampleSystematic(); }
        if (e.ctrlKey && e.shiftKey && e.key === "3" && this.targetTable) { e.preventDefault(); void this.executeSampleMonetary(); }
        if (e.ctrlKey && e.shiftKey && e.key === "4" && this.targetTable) { e.preventDefault(); void this.executeSampleStratified(); }
        if (e.ctrlKey && e.shiftKey && e.key === "5" && this.targetTable) { e.preventDefault(); void this.executeSampleFixed(); }
        if (e.ctrlKey && e.shiftKey && e.key === "6" && this.targetTable) { e.preventDefault(); void this.executeSampleWithReplacement(); }
        if (e.ctrlKey && e.shiftKey && e.key === "S" && this.targetTable) { e.preventDefault(); void this.calculateSampleSize(); }
        // Raccourci Export Rapport Audit
        if (e.ctrlKey && e.shiftKey && e.key === "R" && this.targetTable) { e.preventDefault(); void this.exportAuditReport(); }
        // Raccourci Export FRAP Individuelle
        if (e.ctrlKey && e.shiftKey && e.key === "F" && this.targetTable) { e.preventDefault(); void this.exportFrapIndividuelle(); }
      });
    }

    handleCellClick(e, cell, table) {
      if (this.activeCell) this.activeCell.classList.remove("contextual-active-cell");
      this.activeCell = cell;
      this.targetTable = table;
      cell.classList.add("contextual-active-cell");
      this.injectActiveStyles();
      this.calculateCellPosition(cell, table);
    }

    injectActiveStyles() {
      if (!document.getElementById("contextual-cell-styles-advanced")) {
        const style = document.createElement("style");
        style.id = "contextual-cell-styles-advanced";
        style.textContent = `.contextual-active-cell { background: linear-gradient(135deg, #e3f2fd, #f0f8ff) !important; outline: 2px solid #2196f3 !important; outline-offset: -2px !important; }
        .menu-sections-container::-webkit-scrollbar { width: 6px; }
        .menu-sections-container::-webkit-scrollbar-track { background: transparent; }
        .menu-sections-container::-webkit-scrollbar-thumb { background: #334155; border-radius: 3px; }
        .menu-sections-container::-webkit-scrollbar-thumb:hover { background: #475569; }`;
        document.head.appendChild(style);
      }
    }

    calculateCellPosition(cell, table) {
      const row = cell.parentNode;
      const rows = Array.from(table.querySelectorAll("tr"));
      const cells = Array.from(row.querySelectorAll("td, th"));
      this.activeCellPosition = { row: rows.indexOf(row), col: cells.indexOf(cell) };
    }

    validateActiveCell() {
      if (!this.targetTable || this.activeCellPosition.row === -1) {
        this.showAlert("⚠️ Aucune cellule sélectionnée. Cliquez d'abord sur une cellule.");
        return false;
      }
      return true;
    }

    // === ACTIONS LIGNES ===
    insertRowBelow() {
      if (!this.validateActiveCell()) return;
      const rows = this.targetTable.querySelectorAll("tr");
      const targetRow = rows[this.activeCellPosition.row];
      if (!targetRow) return;
      const numCols = targetRow.querySelectorAll("td, th").length;
      const newRow = document.createElement("tr");
      for (let i = 0; i < numCols; i++) {
        const td = document.createElement("td");
        td.style.cssText = "border: 1px solid #d1d5db; padding: 8px 12px; background: #fafafa;";
        this.makeCellEditable(td);
        newRow.appendChild(td);
      }
      targetRow.parentNode.insertBefore(newRow, targetRow.nextSibling);
      this.showQuickNotification("✅ Ligne ajoutée");
      this.notifyTableStructureChange("row_added", { rowIndex: this.activeCellPosition.row + 1 });
      this.syncWithDev();
    }

    async deleteSelectedRow() {
      if (!this.validateActiveCell()) return;
      const rows = this.targetTable.querySelectorAll("tr");
      if (rows.length <= 1) { this.showAlert("⚠️ La table doit avoir au moins une ligne."); return; }
      if (await this.askConfirm("Supprimer cette ligne ?")) {
        rows[this.activeCellPosition.row].remove();
        this.activeCell = null;
        this.activeCellPosition = { row: -1, col: -1 };
        this.showQuickNotification("✅ Ligne supprimée");
        this.notifyTableStructureChange("row_deleted", {});
        this.syncWithDev();
      }
    }

    duplicateSelectedRow() {
      if (!this.validateActiveCell()) return;
      const rows = this.targetTable.querySelectorAll("tr");
      const targetRow = rows[this.activeCellPosition.row];
      if (!targetRow) return;
      const clonedRow = targetRow.cloneNode(true);
      clonedRow.querySelectorAll("td").forEach(cell => this.makeCellEditable(cell));
      targetRow.parentNode.insertBefore(clonedRow, targetRow.nextSibling);
      this.showQuickNotification("✅ Ligne dupliquée");
      this.notifyTableStructureChange("row_duplicated", { rowIndex: this.activeCellPosition.row });
      this.syncWithDev();
    }

    async clearAllRowsContent() {
      if (!this.targetTable) { this.showAlert("⚠️ Aucune table sélectionnée."); return; }
      if (await this.askConfirm("Effacer le contenu de toutes les lignes (hors en-têtes) ?")) {
        const tbody = this.targetTable.querySelector("tbody");
        const rows = tbody ? tbody.querySelectorAll("tr") : this.targetTable.querySelectorAll("tr:not(:first-child)");
        rows.forEach(row => {
          row.querySelectorAll("td").forEach(cell => { cell.textContent = ""; });
        });
        this.showQuickNotification("✅ Contenu des lignes effacé");
        this.notifyTableStructureChange("rows_cleared", {});
        this.syncWithDev();
      }
    }

    // === COLLER DEPUIS EXCEL ===
    /**
     * Coller des données depuis le presse-papiers (Excel/tableur) dans la table active
     * Les données sont collées à partir de la cellule active
     */
    async pasteFromExcel() {
      if (!this.targetTable) {
        this.showQuickNotification("⚠️ Aucune table sélectionnée");
        return;
      }

      try {
        // Vérifier si le presse-papiers est accessible
        if (!navigator.clipboard || !navigator.clipboard.readText) {
          console.error("❌ Le presse-papiers n'est pas accessible");
          this.showQuickNotification("❌ Presse-papiers non accessible");
          return;
        }

        // Lire le contenu du presse-papiers
        const clipboardText = await navigator.clipboard.readText();

        if (!clipboardText || clipboardText.trim() === "") {
          this.showQuickNotification("⚠️ Le presse-papiers est vide");
          return;
        }

        console.log("📋 [Paste Excel] Contenu du presse-papiers:", clipboardText.substring(0, 200) + "...");

        // Parser les données tabulaires (séparées par tabulations et retours à la ligne)
        const parsedData = this.parseClipboardData(clipboardText);

        if (parsedData.length === 0) {
          this.showQuickNotification("⚠️ Aucune donnée tabulaire détectée");
          return;
        }

        console.log(`📊 [Paste Excel] Données parsées: ${parsedData.length} ligne(s), ${parsedData[0]?.length || 0} colonne(s)`);

        // Déterminer la position de départ
        let startRow = this.activeCellPosition.row >= 0 ? this.activeCellPosition.row : 1;
        let startCol = this.activeCellPosition.col >= 0 ? this.activeCellPosition.col : 0;

        // Si on est sur l'en-tête, commencer à la première ligne de données
        if (startRow === 0) startRow = 1;

        console.log(`🎯 [Paste Excel] Position de départ: ligne ${startRow}, colonne ${startCol}`);

        // Coller les données dans la table
        const result = this.insertClipboardDataIntoTable(parsedData, startRow, startCol);

        if (result.success) {
          this.showQuickNotification(`✅ ${result.cellsUpdated} cellule(s) collée(s), ${result.rowsInserted} ligne(s) ajoutée(s)`);
          this.notifyTableStructureChange("excel_paste", { cellsUpdated: result.cellsUpdated, rowsInserted: result.rowsInserted });
          this.syncWithDev();
        }

      } catch (error) {
        console.error("❌ [Paste Excel] Erreur:", error);

        if (error.name === "NotAllowedError") {
          console.warn("❌ Permission refusée pour le presse-papiers");
          this.showQuickNotification("❌ Permission presse-papiers refusée");
        } else {
          console.error(`❌ Erreur: ${error.message}`);
          this.showQuickNotification(`❌ Erreur: ${error.message}`);
        }
      }
    }

    /**
     * Parser les données du presse-papiers (format Excel/tableur)
     */
    parseClipboardData(text) {
      if (!text) return [];

      // Normaliser les retours à la ligne
      const normalizedText = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
      const lines = normalizedText.split('\n');
      const data = [];

      for (const line of lines) {
        if (line.trim() === '' && data.length > 0) continue;
        const cells = line.split('\t').map(cell => cell.trim());
        if (cells.some(cell => cell !== '')) {
          data.push(cells);
        }
      }

      return data;
    }

    /**
     * Insérer les données du presse-papiers dans la table
     */
    insertClipboardDataIntoTable(data, startRow, startCol) {
      if (!this.targetTable || !data || data.length === 0) {
        return { success: false, rowsInserted: 0, cellsUpdated: 0 };
      }

      let rowsInserted = 0;
      let cellsUpdated = 0;

      // Obtenir le tbody
      let tbody = this.targetTable.querySelector('tbody');
      if (!tbody) {
        tbody = document.createElement('tbody');
        this.targetTable.appendChild(tbody);
      }

      // Obtenir toutes les lignes
      const allRows = Array.from(this.targetTable.querySelectorAll('tr'));
      const headerRow = this.targetTable.querySelector('thead tr') || allRows[0];
      const numCols = headerRow ? headerRow.querySelectorAll('th, td').length : data[0].length;

      // Parcourir les données à coller
      data.forEach((rowData, dataRowIndex) => {
        const targetRowIndex = startRow + dataRowIndex;
        let targetRow = allRows[targetRowIndex];

        if (!targetRow) {
          // Créer une nouvelle ligne
          targetRow = document.createElement('tr');
          for (let i = 0; i < numCols; i++) {
            const td = document.createElement('td');
            td.style.cssText = "border: 1px solid #d1d5db; padding: 8px 12px; background: white;";
            this.makeCellEditable(td);
            targetRow.appendChild(td);
          }
          tbody.appendChild(targetRow);
          allRows.push(targetRow);
          rowsInserted++;
        }

        // Obtenir les cellules de la ligne cible
        const targetCells = targetRow.querySelectorAll('td');

        // Coller les données
        rowData.forEach((cellValue, dataColIndex) => {
          const targetColIndex = startCol + dataColIndex;
          if (targetColIndex < targetCells.length) {
            const targetCell = targetCells[targetColIndex];
            if (targetCell) {
              targetCell.textContent = cellValue;
              targetCell.style.backgroundColor = '#e8f5e9';
              if (!targetCell.hasAttribute('contenteditable')) {
                this.makeCellEditable(targetCell);
              }
              cellsUpdated++;
            }
          }
        });
      });

      // Réinitialiser les couleurs après un délai
      setTimeout(() => {
        this.targetTable.querySelectorAll('td').forEach(cell => {
          if (cell.style.backgroundColor === 'rgb(232, 245, 233)') {
            cell.style.backgroundColor = 'white';
          }
        });
      }, 2000);

      console.log(`✅ [Paste Excel] Collage terminé: ${cellsUpdated} cellules, ${rowsInserted} lignes ajoutées`);
      return { success: true, rowsInserted, cellsUpdated };
    }

    // === COPIER TABLE (REMPLACER INTÉGRALEMENT) ===
    /**
     * Remplacer intégralement la table active avec les données copiées depuis Excel
     * Inclut l'en-tête du tableau
     */
    async replaceTableFromExcel() {
      if (!this.targetTable) {
        this.showAlert("⚠️ Aucune table sélectionnée. Cliquez d'abord sur une table.");
        return;
      }

      try {
        // Vérifier si le presse-papiers est accessible
        if (!navigator.clipboard || !navigator.clipboard.readText) {
          console.error("❌ Le presse-papiers n'est pas accessible dans ce navigateur");
          this.showQuickNotification("❌ Presse-papiers non accessible");
          return;
        }

        // Lire le contenu du presse-papiers
        const clipboardText = await navigator.clipboard.readText();

        if (!clipboardText || clipboardText.trim() === "") {
          this.showQuickNotification("⚠️ Le presse-papiers est vide");
          return;
        }

        console.log("📄 [Replace Table] Contenu du presse-papiers:", clipboardText.substring(0, 200) + "...");

        // Parser les données tabulaires
        const parsedData = this.parseClipboardData(clipboardText);

        if (parsedData.length === 0) {
          this.showQuickNotification("⚠️ Aucune donnée tabulaire détectée");
          return;
        }

        if (parsedData.length < 2) {
          this.showQuickNotification("⚠️ Données insuffisantes (en-tête + données requis)");
          return;
        }

        console.log(`📊 [Replace Table] Données parsées: ${parsedData.length} ligne(s), ${parsedData[0]?.length || 0} colonne(s)`);

        // Remplacer la table directement sans confirmation
        const result = this.replaceEntireTable(parsedData);

        if (result.success) {
          this.showQuickNotification(`✅ Table remplacée: ${result.columns} colonnes, ${result.rows} lignes`);
          this.notifyTableStructureChange("table_replaced", { columns: result.columns, rows: result.rows });
          this.syncWithDev();
        }

      } catch (error) {
        console.error("❌ [Replace Table] Erreur:", error);

        if (error.name === "NotAllowedError") {
          console.warn("❌ Permission refusée pour le presse-papiers");
          this.showQuickNotification("❌ Permission presse-papiers refusée");
        } else {
          console.error(`❌ Erreur: ${error.message}`);
          this.showQuickNotification(`❌ Erreur: ${error.message}`);
        }
      }
    }

    /**
     * Remplacer entièrement le contenu de la table avec les nouvelles données
     * @param {Array<Array<string>>} data - Données incluant l'en-tête en première ligne
     */
    replaceEntireTable(data) {
      if (!this.targetTable || !data || data.length < 1) {
        return { success: false, columns: 0, rows: 0 };
      }

      // Sauvegarder les classes CSS de la table
      const tableClasses = this.targetTable.className;
      const tableStyle = this.targetTable.style.cssText;

      // Vider la table
      this.targetTable.innerHTML = "";

      // Extraire l'en-tête (première ligne) et les données
      const headers = data[0];
      const rowsData = data.slice(1);

      // Créer le thead avec les en-têtes
      const thead = document.createElement("thead");
      const headerRow = document.createElement("tr");

      headers.forEach(headerText => {
        const th = document.createElement("th");
        th.textContent = headerText || "";
        th.style.cssText = "border: 1px solid #d1d5db; padding: 12px 16px; background: #f8f9fa; font-weight: 600; text-align: left;";
        headerRow.appendChild(th);
      });

      thead.appendChild(headerRow);
      this.targetTable.appendChild(thead);

      // Créer le tbody avec les données
      const tbody = document.createElement("tbody");

      rowsData.forEach(rowData => {
        const tr = document.createElement("tr");

        // S'assurer que chaque ligne a le même nombre de cellules que l'en-tête
        for (let i = 0; i < headers.length; i++) {
          const td = document.createElement("td");
          td.textContent = rowData[i] !== undefined ? rowData[i] : "";
          td.style.cssText = "border: 1px solid #d1d5db; padding: 8px 12px; background: white;";
          this.makeCellEditable(td);
          tr.appendChild(td);
        }

        tbody.appendChild(tr);
      });

      this.targetTable.appendChild(tbody);

      // Restaurer les classes CSS
      this.targetTable.className = tableClasses;
      if (tableStyle) {
        this.targetTable.style.cssText = tableStyle;
      }

      // Effet visuel temporaire
      this.targetTable.style.outline = "3px solid #28a745";
      setTimeout(() => {
        this.targetTable.style.outline = "";
      }, 2000);

      console.log(`✅ [Replace Table] Table remplacée: ${headers.length} colonnes, ${rowsData.length} lignes`);

      return {
        success: true,
        columns: headers.length,
        rows: rowsData.length
      };
    }

    // === ACTIONS COLONNES ===
    insertColumnRight() {
      if (!this.validateActiveCell()) return;
      const colIdx = this.activeCellPosition.col;
      Array.from(this.targetTable.querySelectorAll("tr")).forEach((row, i) => {
        const cells = Array.from(row.querySelectorAll("td, th"));
        const newCell = document.createElement(i === 0 ? "th" : "td");
        newCell.textContent = i === 0 ? "Nouvelle colonne" : "";
        newCell.style.cssText = `border: 1px solid #d1d5db; padding: 8px 12px; background: ${i === 0 ? "#f9fafb" : "#fafafa"}; font-weight: ${i === 0 ? "bold" : "normal"};`;
        if (i > 0) this.makeCellEditable(newCell);
        row.insertBefore(newCell, cells[colIdx + 1] || null);
      });
      this.showQuickNotification("✅ Colonne ajoutée");
      this.notifyTableStructureChange("column_added", { columnIndex: colIdx + 1 });
      this.syncWithDev();
    }

    async deleteSelectedColumn() {
      if (!this.validateActiveCell()) return;
      const headerCells = this.targetTable.querySelector("tr")?.querySelectorAll("td, th") || [];
      if (headerCells.length <= 1) { this.showAlert("⚠️ La table doit avoir au moins une colonne."); return; }
      if (await this.askConfirm("Supprimer cette colonne ?")) {
        const colIdx = this.activeCellPosition.col;
        Array.from(this.targetTable.querySelectorAll("tr")).forEach(row => {
          const cells = Array.from(row.querySelectorAll("td, th"));
          if (cells[colIdx]) cells[colIdx].remove();
        });
        this.activeCell = null;
        this.activeCellPosition = { row: -1, col: -1 };
        this.showQuickNotification("✅ Colonne supprimée");
        this.notifyTableStructureChange("column_deleted", {});
        this.syncWithDev();
      }
    }

    duplicateSelectedColumn() {
      if (!this.validateActiveCell()) return;
      const colIdx = this.activeCellPosition.col;
      Array.from(this.targetTable.querySelectorAll("tr")).forEach((row, i) => {
        const cells = Array.from(row.querySelectorAll("td, th"));
        const sourceCell = cells[colIdx];
        if (sourceCell) {
          const newCell = sourceCell.cloneNode(true);
          if (i > 0 && newCell.tagName === "TD") this.makeCellEditable(newCell);
          row.insertBefore(newCell, sourceCell.nextSibling);
        }
      });
      this.showQuickNotification("✅ Colonne dupliquée");
      this.notifyTableStructureChange("column_duplicated", { columnIndex: colIdx });
      this.syncWithDev();
    }

    clearColumnContent() {
      if (!this.validateActiveCell()) return;
      const colIdx = this.activeCellPosition.col;
      const tbody = this.targetTable.querySelector("tbody");
      const rows = tbody ? tbody.querySelectorAll("tr") : this.targetTable.querySelectorAll("tr:not(:first-child)");
      rows.forEach(row => {
        const cells = Array.from(row.querySelectorAll("td"));
        if (cells[colIdx]) cells[colIdx].textContent = "";
      });
      this.showQuickNotification("✅ Contenu de la colonne effacé");
      this.notifyTableStructureChange("column_cleared", { columnIndex: colIdx });
      this.syncWithDev();
    }

    addCTRColumns() {
      if (!this.targetTable) { this.showAlert("⚠️ Aucune table sélectionnée."); return; }

      // Trouver le prochain numéro CTR et la position de la dernière colonne CTR
      const headerRow = this.targetTable.querySelector("tr");
      const headerCells = headerRow ? Array.from(headerRow.querySelectorAll("th, td")) : [];
      let maxCTR = 0;
      let lastCTRIndex = -1; // Index de la dernière colonne CTR

      headerCells.forEach((cell, index) => {
        const match = cell.textContent.trim().match(/^CTR\s*(\d+)$/i);
        if (match) {
          const ctrNum = parseInt(match[1], 10);
          if (ctrNum >= maxCTR) {
            maxCTR = ctrNum;
            lastCTRIndex = index;
          }
        }
      });

      const nextCTR = maxCTR + 1;
      const colName = `CTR ${nextCTR}`;
      // Position d'insertion : juste après la dernière CTR, ou à la fin si aucune CTR
      const insertPosition = lastCTRIndex >= 0 ? lastCTRIndex + 1 : headerCells.length;

      const ctrOptions = ["", "Oui", "Non", "N/A", "En cours", "À vérifier"];

      Array.from(this.targetTable.querySelectorAll("tr")).forEach((row, rowIndex) => {
        const cells = Array.from(row.querySelectorAll("th, td"));
        const referenceCell = cells[insertPosition] || null; // Cellule de référence pour insertBefore

        if (rowIndex === 0) {
          // En-tête
          const th = document.createElement("th");
          th.textContent = colName;
          th.style.cssText = "border: 1px solid #d1d5db; padding: 12px 16px; background: linear-gradient(135deg, #e8f5e9, #c8e6c9); font-weight: 600;";
          if (referenceCell) {
            row.insertBefore(th, referenceCell);
          } else {
            row.appendChild(th);
          }
        } else {
          // Cellule avec menu déroulant
          const td = document.createElement("td");
          td.style.cssText = "border: 1px solid #d1d5db; padding: 4px 8px; background: white;";
          const select = document.createElement("select");
          select.style.cssText = "width: 100%; padding: 6px; border: 1px solid #d1d5db; border-radius: 4px; background: white; cursor: pointer;";
          ctrOptions.forEach(opt => {
            const option = document.createElement("option");
            option.value = opt;
            option.textContent = opt || "-- Sélectionner --";
            select.appendChild(option);
          });
          select.addEventListener("change", () => {
            this.syncSelectDomAttributes(select);
            this.notifyTableStructureChange("ctr_changed", { value: select.value });
            this.syncWithDev();
          });
          td.appendChild(select);
          if (referenceCell) {
            row.insertBefore(td, referenceCell);
          } else {
            row.appendChild(td);
          }
        }
      });
      this.showQuickNotification(`✅ Colonne ${colName} ajoutée`);
      this.notifyTableStructureChange("ctr_column_added", { columnName: colName });
      this.syncWithDev();
    }

    // Ajouter colonnes de pointage (CTR 1, CTR 2, CTR 3, Description, Conclusion)
    addPointageColumns() {
      if (!this.targetTable) { this.showAlert("⚠️ Aucune table sélectionnée."); return; }

      // Options pour les menus déroulants CTR et Conclusion
      const ctrOptions = ["", "Oui", "Non", "N/A", "En cours", "À vérifier"];
      const conclusionOptions = ["", "Conforme", "Non conforme", "À améliorer", "Sans objet", "En attente"];

      // Définition des colonnes à ajouter
      const columnsToAdd = [
        { name: "CTR 1", type: "dropdown", options: ctrOptions, headerStyle: "background: linear-gradient(135deg, #e8f5e9, #c8e6c9);" },
        { name: "CTR 2", type: "dropdown", options: ctrOptions, headerStyle: "background: linear-gradient(135deg, #e8f5e9, #c8e6c9);" },
        { name: "CTR 3", type: "dropdown", options: ctrOptions, headerStyle: "background: linear-gradient(135deg, #e8f5e9, #c8e6c9);" },
        { name: "Description", type: "text", headerStyle: "background: linear-gradient(135deg, #fff3e0, #ffe0b2);" },
        { name: "Conclusion", type: "dropdown", options: conclusionOptions, headerStyle: "background: linear-gradient(135deg, #e3f2fd, #bbdefb);" }
      ];

      // Ajouter chaque colonne
      columnsToAdd.forEach(colDef => {
        Array.from(this.targetTable.querySelectorAll("tr")).forEach((row, rowIndex) => {
          if (rowIndex === 0) {
            // En-tête
            const th = document.createElement("th");
            th.textContent = colDef.name;
            th.style.cssText = `border: 1px solid #d1d5db; padding: 12px 16px; font-weight: 600; ${colDef.headerStyle}`;
            row.appendChild(th);
          } else {
            // Cellule de données
            const td = document.createElement("td");
            td.style.cssText = "border: 1px solid #d1d5db; padding: 4px 8px; background: white;";

            if (colDef.type === "dropdown") {
              // Menu déroulant
              const select = document.createElement("select");
              select.style.cssText = "width: 100%; padding: 6px; border: 1px solid #d1d5db; border-radius: 4px; background: white; cursor: pointer;";
              colDef.options.forEach(opt => {
                const option = document.createElement("option");
                option.value = opt;
                option.textContent = opt || "-- Sélectionner --";
                select.appendChild(option);
              });
              select.addEventListener("change", () => {
                this.syncSelectDomAttributes(select);
                this.notifyTableStructureChange("pointage_changed", { column: colDef.name, value: select.value });
                this.syncWithDev();
              });
              td.appendChild(select);
            } else {
              // Cellule texte éditable
              this.makeCellEditable(td);
            }
            row.appendChild(td);
          }
        });
      });

      this.showQuickNotification("✅ Colonnes de pointage ajoutées (CTR 1-3, Description, Conclusion)");
      this.notifyTableStructureChange("pointage_columns_added", { columns: columnsToAdd.map(c => c.name) });
      this.syncWithDev();
    }

    syncSelectDomAttributes(select) {
      select.setAttribute("data-selected-value", select.value);
      Array.from(select.options).forEach(opt => {
        if (opt.value === select.value) opt.setAttribute("selected", "selected");
        else opt.removeAttribute("selected");
      });
    }

    // === ÉDITION CELLULES ===
    enableCellEditing() {
      if (!this.targetTable) { this.showAlert("⚠️ Aucune table sélectionnée."); return; }
      this.targetTable.querySelectorAll("tbody td").forEach(cell => this.makeCellEditable(cell));
      this.addEditingIndicator(this.targetTable);
      this.showQuickNotification("✏️ Édition activée");
    }

    disableCellEditing() {
      if (!this.targetTable) { this.showAlert("⚠️ Aucune table sélectionnée."); return; }
      this.targetTable.querySelectorAll("td[contenteditable='true']").forEach(cell => {
        cell.contentEditable = false;
        cell.removeAttribute("data-editable");
      });
      this.removeEditingIndicator(this.targetTable);
      this.syncWithDev();
      this.showQuickNotification("🔒 Édition désactivée");
    }

    addEditingIndicator(table) {
      const host = table.parentElement || table;
      if (host.querySelector(".editing-indicator")) return;
      const indicator = document.createElement("div");
      indicator.className = "editing-indicator";
      indicator.setAttribute("data-eaudit-ignore", "true");
      indicator.innerHTML = "✏️ Mode Édition";
      indicator.style.cssText = "position: absolute; top: 4px; right: 8px; background: linear-gradient(135deg, #4caf50, #45a049); color: white; padding: 3px 10px; border-radius: 4px; font-size: 11px; font-weight: 600; z-index: 1000; pointer-events: none;";
      if (getComputedStyle(host).position === "static") host.style.position = "relative";
      host.appendChild(indicator);
    }

    removeEditingIndicator(table) {
      const host = table.parentElement || table;
      const indicator = host.querySelector(".editing-indicator") || table.querySelector(".editing-indicator");
      if (indicator) indicator.remove();
    }

    makeCellEditable(cell) {
      cell.contentEditable = true;
      cell.setAttribute("data-editable", "true");
      if (cell.dataset.eauditEditableBound === "true") return;
      cell.dataset.eauditEditableBound = "true";
      let inputTimer = null;
      this.addEventListenerWithCleanup(cell, "input", () => {
        if (inputTimer) clearTimeout(inputTimer);
        inputTimer = setTimeout(() => this.saveCellData(cell), 500);
      });
      this.addEventListenerWithCleanup(cell, "blur", () => {
        if (inputTimer) { clearTimeout(inputTimer); inputTimer = null; }
        this.saveCellData(cell);
      });
      this.addEventListenerWithCleanup(cell, "keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); cell.blur(); } });
    }

    saveCellData(cell) {
      const table = cell.closest("table");
      if (table) {
        this.targetTable = table;
        this.notifyTableStructureChange("cell_edited", { cellContent: cell.textContent });
        this.syncWithDev();
      }
    }

    // === ACTIONS TABLES ===
    showArithmeticOptions() { this.showQuickNotification("🔢 Arithmétique - À venir"); }
    showRapprochementOptions() { this.showQuickNotification("🔗 Rapprochement - À venir"); }
    showMouvementOptions() { this.showQuickNotification("📈 Mouvement - À venir"); }
    executeModelisation() { this.showQuickNotification("🐼 Modélisation - À venir"); }

    // === ÉVALUATION DES RISQUES (MATRICE DE CRITICITÉ) ===

    /**
     * Configuration des patterns pour détecter les colonnes de risque
     */
    getRiskColumnPatterns() {
      return {
        probabilite: /probabilit[eé]|prob|obab/i,
        impact: /impact|mpa|impa/i,
        criticite: /criticit[eé]|ritici/i
      };
    }

    /**
     * Matrice de criticité 3x3
     * Probabilité x Impact = Criticité
     */
    getCriticityMatrix() {
      return {
        // [Probabilité][Impact] = Criticité
        'Faible': {
          'Faible': 'Faible',   // Cas 1
          'Moyen': 'Faible',    // Cas 3
          'Eleve': 'Moyen'      // Cas 6
        },
        'Moyen': {
          'Faible': 'Faible',   // Cas 2
          'Moyen': 'Moyen',     // Cas 5
          'Eleve': 'Eleve'      // Cas 8
        },
        'Eleve': {
          'Faible': 'Moyen',    // Cas 4
          'Moyen': 'Eleve',     // Cas 7
          'Eleve': 'Eleve'      // Cas 9
        }
      };
    }

    /**
     * Couleurs pour les niveaux de risque
     */
    getRiskColors() {
      return {
        'Faible': { bg: '#28a745', text: '#ffffff' },  // Vert
        'Moyen': { bg: '#ffc107', text: '#000000' },   // Jaune avec texte noir pour lisibilité
        'Eleve': { bg: '#dc3545', text: '#ffffff' }    // Rouge
      };
    }

    /**
     * Détecte si la valeur est une lettre seule (F, M, E)
     */
    isLetterFormat(value) {
      if (!value) return false;
      const v = String(value).trim().toLowerCase();
      return v.length === 1 && ['f', 'm', 'e'].includes(v);
    }

    /**
     * Normalise une valeur de risque (F/M/E ou Faible/Moyen/Eleve)
     * Retourne un objet avec le niveau normalisé et le format détecté
     */
    normalizeRiskValueWithFormat(value) {
      if (!value) return null;
      const v = String(value).trim().toLowerCase();

      // Déterminer si c'est une lettre seule
      const isLetter = v.length === 1;

      // Correspondances exactes d'abord (priorité)
      if (v === 'f') return { level: 'Faible', isLetter: true };
      if (v === 'm') return { level: 'Moyen', isLetter: true };
      if (v === 'e' || v === 'é') return { level: 'Eleve', isLetter: true };
      if (v === 'h') return { level: 'Eleve', isLetter: true };  // High

      // Mots complets
      if (v === 'faible' || v === 'low' || v === 'bas') return { level: 'Faible', isLetter: false };
      if (v === 'moyen' || v === 'medium' || v === 'mod' || v === 'modéré') return { level: 'Moyen', isLetter: false };
      if (v === 'eleve' || v === 'élevé' || v === 'elevé' || v === 'high' || v === 'haut') return { level: 'Eleve', isLetter: false };

      // Recherche de mots-clés partiels (contient)
      if (v.includes('faible') || v.includes('low') || v.includes('bas')) return { level: 'Faible', isLetter: false };
      if (v.includes('moyen') || v.includes('medium') || v.includes('modéré')) return { level: 'Moyen', isLetter: false };
      if (v.includes('eleve') || v.includes('élevé') || v.includes('elevé') || v.includes('high') || v.includes('haut')) return { level: 'Eleve', isLetter: false };

      // Recherche de la lettre seule dans la chaîne (f, m, e)
      const hasF = v.includes('f');
      const hasM = v.includes('m');
      const hasE = v.includes('e');

      // Si une seule lettre indicatrice est trouvée
      if (hasF && !hasM && !hasE) return { level: 'Faible', isLetter: isLetter };
      if (hasM && !hasF) return { level: 'Moyen', isLetter: isLetter };
      if (hasE && !hasF && !hasM) return { level: 'Eleve', isLetter: isLetter };

      // Dernier recours: première lettre
      const firstChar = v.charAt(0);
      if (firstChar === 'f') return { level: 'Faible', isLetter: isLetter };
      if (firstChar === 'm') return { level: 'Moyen', isLetter: isLetter };
      if (firstChar === 'e' || firstChar === 'é') return { level: 'Eleve', isLetter: isLetter };
      if (firstChar === 'h') return { level: 'Eleve', isLetter: isLetter };
      if (firstChar === 'l') return { level: 'Faible', isLetter: isLetter };
      if (firstChar === 'b') return { level: 'Faible', isLetter: isLetter };

      return null;
    }

    /**
     * Normalise une valeur de risque - version simple retournant juste le niveau
     */
    normalizeRiskValue(value) {
      const result = this.normalizeRiskValueWithFormat(value);
      return result ? result.level : null;
    }

    /**
     * Convertit un niveau normalisé vers le format souhaité (lettre ou mot)
     */
    formatCriticity(level, useLetter) {
      if (!level) return null;

      if (useLetter) {
        // Format lettre seule
        if (level === 'Faible') return 'F';
        if (level === 'Moyen') return 'M';
        if (level === 'Eleve') return 'E';
      }
      // Format mot complet
      return level;
    }

    /**
     * Trouve les index des colonnes de risque dans la table
     */
    findRiskColumnIndexes(headers) {
      const patterns = this.getRiskColumnPatterns();
      const indexes = {
        probabilite: -1,
        impact: -1,
        criticite: -1
      };

      headers.forEach((header, index) => {
        const h = header.toLowerCase().trim();
        if (patterns.probabilite.test(h)) indexes.probabilite = index;
        if (patterns.impact.test(h)) indexes.impact = index;
        if (patterns.criticite.test(h)) indexes.criticite = index;
      });

      return indexes;
    }

    /**
     * Calcule la criticité selon la matrice avec détection du format
     * Retourne la criticité dans le même format que les entrées
     */
    calculateCriticityWithFormat(probabilite, impact) {
      const matrix = this.getCriticityMatrix();
      const probResult = this.normalizeRiskValueWithFormat(probabilite);
      const impactResult = this.normalizeRiskValueWithFormat(impact);

      if (!probResult || !impactResult) return null;

      const criticityLevel = matrix[probResult.level]?.[impactResult.level];
      if (!criticityLevel) return null;

      // Utiliser le format lettre si les deux entrées sont des lettres
      const useLetter = probResult.isLetter && impactResult.isLetter;

      return {
        level: criticityLevel,
        formatted: this.formatCriticity(criticityLevel, useLetter),
        isLetter: useLetter
      };
    }

    /**
     * Calcule la criticité selon la matrice (version simple)
     */
    calculateCriticity(probabilite, impact) {
      const result = this.calculateCriticityWithFormat(probabilite, impact);
      return result ? result.level : null;
    }

    /**
     * Applique le style de couleur à une cellule selon le niveau de risque
     */
    applyRiskStyle(cell, riskLevel) {
      if (!cell) return;

      const colors = this.getRiskColors();
      const normalizedLevel = this.normalizeRiskValue(riskLevel);

      if (normalizedLevel && colors[normalizedLevel]) {
        cell.style.setProperty('background-color', colors[normalizedLevel].bg, 'important');
        cell.style.setProperty('color', colors[normalizedLevel].text, 'important');
        cell.style.setProperty('font-weight', 'bold', 'important');
        cell.style.setProperty('text-align', 'center', 'important');
      }
    }

    /**
     * Action principale: Calculer la criticité selon la matrice de risques
     */
    async executeRiskEvaluation() {
      if (!this.targetTable) {
        this.showAlert("⚠️ Aucune table sélectionnée.");
        return;
      }

      const headers = this.getTableHeaders();
      const riskIndexes = this.findRiskColumnIndexes(headers);

      // Vérifier que les colonnes Probabilité et Impact existent
      if (riskIndexes.probabilite === -1) {
        this.showAlert("⚠️ Colonne 'Probabilité' non trouvée.\nVariations acceptées: Probabilite, Prob, obab");
        return;
      }

      if (riskIndexes.impact === -1) {
        this.showAlert("⚠️ Colonne 'Impact' non trouvée.\nVariations acceptées: Impact, mpa, IMPA");
        return;
      }

      // Si pas de colonne Criticité, proposer de l'ajouter
      if (riskIndexes.criticite === -1) {
        if (await this.askConfirm("⚠️ Colonne 'Criticité' non trouvée.\nVoulez-vous l'ajouter automatiquement ?")) {
          this.addCriticityColumn(riskIndexes.impact);
          // Recalculer les index après ajout
          const newHeaders = this.getTableHeaders();
          const newIndexes = this.findRiskColumnIndexes(newHeaders);
          riskIndexes.criticite = newIndexes.criticite;
        } else {
          return;
        }
      }

      const rows = this.getDataRows();
      let calculCount = 0;
      let errorCount = 0;

      rows.forEach(row => {
        const cells = row.querySelectorAll('td');
        if (cells.length <= Math.max(riskIndexes.probabilite, riskIndexes.impact, riskIndexes.criticite)) return;

        const probCell = cells[riskIndexes.probabilite];
        const impactCell = cells[riskIndexes.impact];
        const criticiteCell = cells[riskIndexes.criticite];

        const probValue = probCell?.textContent?.trim();
        const impactValue = impactCell?.textContent?.trim();

        // Utiliser la version avec format pour avoir la criticité homogène
        const criticiteResult = this.calculateCriticityWithFormat(probValue, impactValue);

        if (criticiteResult) {
          // Mettre à jour la cellule Criticité avec le format homogène
          criticiteCell.textContent = criticiteResult.formatted;

          // Appliquer les couleurs à toutes les cellules de risque
          this.applyRiskStyle(probCell, probValue);
          this.applyRiskStyle(impactCell, impactValue);
          this.applyRiskStyle(criticiteCell, criticiteResult.level);

          calculCount++;
        } else {
          // Valeurs non reconnues
          if (probValue || impactValue) {
            errorCount++;
            console.warn(`⚠️ Valeurs non reconnues - Prob: "${probValue}", Impact: "${impactValue}"`);
          }
        }
      });

      let message = `✅ Évaluation des risques: ${calculCount} ligne(s) calculée(s)`;
      if (errorCount > 0) {
        message += `\n⚠️ ${errorCount} ligne(s) avec valeurs non reconnues`;
      }

      this.showQuickNotification(message);
      this.notifyTableStructureChange("risk_evaluation", { calculCount, errorCount });
      this.syncWithDev();
    }

    /**
     * Ajoute une colonne Criticité après la colonne Impact
     */
    addCriticityColumn(insertAfterIndex) {
      if (!this.targetTable) return;

      Array.from(this.targetTable.querySelectorAll("tr")).forEach((row, rowIndex) => {
        const cells = Array.from(row.querySelectorAll("th, td"));
        const referenceCell = cells[insertAfterIndex];

        if (rowIndex === 0) {
          // En-tête
          const th = document.createElement("th");
          th.textContent = "Criticité";
          th.style.cssText = "border: 1px solid #d1d5db; padding: 12px 16px; background: linear-gradient(135deg, #fff3cd, #ffeeba); font-weight: 600;";
          if (referenceCell && referenceCell.nextSibling) {
            row.insertBefore(th, referenceCell.nextSibling);
          } else {
            row.appendChild(th);
          }
        } else {
          // Cellule de données
          const td = document.createElement("td");
          td.textContent = "";
          td.style.cssText = "border: 1px solid #d1d5db; padding: 8px 12px; background: white; text-align: center;";
          this.makeCellEditable(td);
          if (referenceCell && referenceCell.nextSibling) {
            row.insertBefore(td, referenceCell.nextSibling);
          } else {
            row.appendChild(td);
          }
        }
      });

      this.showQuickNotification("✅ Colonne 'Criticité' ajoutée");
    }

    /**
     * Applique uniquement les couleurs aux cellules de risque existantes
     */
    applyRiskColors() {
      if (!this.targetTable) {
        this.showAlert("⚠️ Aucune table sélectionnée.");
        return;
      }

      const headers = this.getTableHeaders();
      const riskIndexes = this.findRiskColumnIndexes(headers);
      const rows = this.getDataRows();
      let coloredCount = 0;

      // Collecter tous les index de colonnes de risque trouvés
      const riskColumnIndexes = [];
      if (riskIndexes.probabilite !== -1) riskColumnIndexes.push(riskIndexes.probabilite);
      if (riskIndexes.impact !== -1) riskColumnIndexes.push(riskIndexes.impact);
      if (riskIndexes.criticite !== -1) riskColumnIndexes.push(riskIndexes.criticite);

      if (riskColumnIndexes.length === 0) {
        this.showAlert("⚠️ Aucune colonne de risque trouvée.\nColonnes recherchées: Probabilité, Impact, Criticité");
        return;
      }

      rows.forEach(row => {
        const cells = row.querySelectorAll('td');

        riskColumnIndexes.forEach(colIndex => {
          if (colIndex < cells.length) {
            const cell = cells[colIndex];
            const value = cell?.textContent?.trim();
            const normalizedValue = this.normalizeRiskValue(value);

            if (normalizedValue) {
              this.applyRiskStyle(cell, normalizedValue);
              coloredCount++;
            }
          }
        });
      });

      this.showQuickNotification(`✅ Couleurs appliquées à ${coloredCount} cellule(s)`);
      this.notifyTableStructureChange("risk_colors_applied", { coloredCount });
      this.syncWithDev();
    }

    /**
     * Ajoute les colonnes Probabilité, Impact et Criticité à la table
     */
    addRiskColumns() {
      if (!this.targetTable) {
        this.showAlert("⚠️ Aucune table sélectionnée.");
        return;
      }

      const headers = this.getTableHeaders();
      const existingIndexes = this.findRiskColumnIndexes(headers);

      const columnsToAdd = [];
      if (existingIndexes.probabilite === -1) columnsToAdd.push('Probabilité');
      if (existingIndexes.impact === -1) columnsToAdd.push('Impact');
      if (existingIndexes.criticite === -1) columnsToAdd.push('Criticité');

      if (columnsToAdd.length === 0) {
        this.showAlert("ℹ️ Toutes les colonnes de risque existent déjà.");
        return;
      }

      const riskOptions = ["", "Faible", "Moyen", "Eleve"];

      columnsToAdd.forEach(colName => {
        Array.from(this.targetTable.querySelectorAll("tr")).forEach((row, rowIndex) => {
          if (rowIndex === 0) {
            // En-tête
            const th = document.createElement("th");
            th.textContent = colName;
            th.style.cssText = "border: 1px solid #d1d5db; padding: 12px 16px; background: linear-gradient(135deg, #fff3cd, #ffeeba); font-weight: 600;";
            row.appendChild(th);
          } else {
            // Cellule avec menu déroulant (sauf pour Criticité qui sera calculée)
            const td = document.createElement("td");
            td.style.cssText = "border: 1px solid #d1d5db; padding: 4px 8px; background: white;";

            if (colName === 'Criticité') {
              // Criticité sera calculée automatiquement
              td.textContent = "";
              td.style.textAlign = "center";
              this.makeCellEditable(td);
            } else {
              // Probabilité et Impact avec menu déroulant
              const select = document.createElement("select");
              select.style.cssText = "width: 100%; padding: 6px; border: 1px solid #d1d5db; border-radius: 4px; background: white; cursor: pointer;";
              riskOptions.forEach(opt => {
                const option = document.createElement("option");
                option.value = opt;
                option.textContent = opt || "-- Sélectionner --";
                select.appendChild(option);
              });
              select.addEventListener("change", () => {
                this.syncSelectDomAttributes(select);
                // Appliquer la couleur immédiatement
                const normalizedValue = this.normalizeRiskValue(select.value);
                if (normalizedValue) {
                  const colors = this.getRiskColors();
                  td.style.backgroundColor = colors[normalizedValue].bg;
                }
                this.notifyTableStructureChange("risk_value_changed", { column: colName, value: select.value });
                this.syncWithDev();
              });
              td.appendChild(select);
            }
            row.appendChild(td);
          }
        });
      });

      this.showQuickNotification(`✅ ${columnsToAdd.length} colonne(s) de risque ajoutée(s): ${columnsToAdd.join(', ')}`);
      this.notifyTableStructureChange("risk_columns_added", { columns: columnsToAdd });
      this.syncWithDev();
    }

    // === CALCULS ARITHMÉTIQUES ===

    /**
     * Utilitaire: Parse une valeur monétaire (ex: "1 234,56" -> 1234.56)
     */
    parseMonetaryValue(value) {
      if (value === null || value === undefined || value === '') return NaN;
      const str = String(value).trim();
      // Supprimer les espaces, remplacer virgule par point
      const cleaned = str.replace(/\s/g, '').replace(/,/g, '.');
      // Supprimer tout sauf chiffres, point et signe moins
      const numStr = cleaned.replace(/[^\d.\-]/g, '');
      return parseFloat(numStr);
    }

    /**
     * Utilitaire: Parse une date (formats: "2024", "23/12/2024", "2024-12-23")
     * Retourne un objet Date ou null
     */
    parseDateValue(value) {
      if (value === null || value === undefined || value === '') return null;
      const str = String(value).trim();

      // Format année seule (ex: "2024", "2026")
      if (/^\d{4}$/.test(str)) {
        return new Date(parseInt(str), 0, 1); // 1er janvier de l'année
      }

      // Format JJ/MM/AAAA
      const frMatch = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      if (frMatch) {
        return new Date(parseInt(frMatch[3]), parseInt(frMatch[2]) - 1, parseInt(frMatch[1]));
      }

      // Format AAAA-MM-JJ
      const isoMatch = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
      if (isoMatch) {
        return new Date(parseInt(isoMatch[1]), parseInt(isoMatch[2]) - 1, parseInt(isoMatch[3]));
      }

      return null;
    }

    /**
     * Utilitaire: Calcule la différence en jours entre deux dates
     */
    dateDiffInDays(date1, date2) {
      if (!date1 || !date2) return NaN;
      const msPerDay = 24 * 60 * 60 * 1000;
      return Math.round((date1 - date2) / msPerDay);
    }

    /**
     * Utilitaire: Formate un nombre en format monétaire français
     */
    formatMonetary(value) {
      if (isNaN(value)) return '';
      return new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
    }

    /**
     * Utilitaire: Trouve l'index de la colonne "Ecart" ou "Écart"
     */
    findEcartColumnIndex(headers) {
      for (let i = 0; i < headers.length; i++) {
        const h = headers[i].toLowerCase().trim();
        if (h === 'ecart' || h === 'écart') return i;
      }
      return -1;
    }

    /**
     * Utilitaire: Récupère les en-têtes de la table
     */
    getTableHeaders() {
      if (!this.targetTable) return [];
      const headerRow = this.targetTable.querySelector('thead tr') || this.targetTable.querySelector('tr');
      if (!headerRow) return [];
      return Array.from(headerRow.querySelectorAll('th, td')).map(cell => cell.textContent.trim());
    }

    /**
     * Utilitaire: Récupère les lignes de données (tbody)
     */
    getDataRows() {
      if (!this.targetTable) return [];
      const tbody = this.targetTable.querySelector('tbody');
      return tbody ? Array.from(tbody.querySelectorAll('tr')) : Array.from(this.targetTable.querySelectorAll('tr')).slice(1);
    }

    /**
     * VALIDATION: C = A + B, Écart = C - D
     * S'applique aux 3 dernières colonnes avant Écart
     * A, B, C, D sont des valeurs monétaires
     */
    executeValidation() {
      if (!this.targetTable) { this.showAlert("⚠️ Aucune table sélectionnée."); return; }

      const headers = this.getTableHeaders();
      const ecartIdx = this.findEcartColumnIndex(headers);

      if (ecartIdx === -1) { this.showAlert("⚠️ Colonne 'Ecart' non trouvée."); return; }
      if (ecartIdx < 3) { this.showAlert("⚠️ Il faut au moins 3 colonnes avant 'Ecart' pour Validation."); return; }

      // Colonnes: A (ecart-3), B (ecart-2), C (ecart-1), D = valeur existante dans C avant calcul? Non.
      // Selon spec: C = A+B, Écart = C-D
      // A = colonne ecart-3, B = colonne ecart-2, C = colonne ecart-1 (sera calculée), D = valeur de référence
      // Interprétation: A, B sont les 2 premières colonnes, C est calculé, D est la 3ème colonne avant Ecart
      // A = ecart-3, B = ecart-2, D = ecart-1, C = A+B (nouvelle valeur), Écart = C - D

      const colA = ecartIdx - 3;
      const colB = ecartIdx - 2;
      const colD = ecartIdx - 1;

      const rows = this.getDataRows();
      let calculCount = 0;

      rows.forEach(row => {
        const cells = row.querySelectorAll('td');
        if (cells.length <= ecartIdx) return;

        const valA = this.parseMonetaryValue(cells[colA]?.textContent);
        const valB = this.parseMonetaryValue(cells[colB]?.textContent);
        const valD = this.parseMonetaryValue(cells[colD]?.textContent);

        if (!isNaN(valA) && !isNaN(valB) && !isNaN(valD)) {
          const C = valA + valB;
          const ecart = C - valD;

          // Mettre à jour la cellule Écart
          cells[ecartIdx].textContent = this.formatMonetary(ecart);
          cells[ecartIdx].style.color = ecart >= 0 ? 'green' : 'red';
          cells[ecartIdx].style.fontWeight = 'bold';
          calculCount++;
        }
      });

      this.showQuickNotification(`✅ Validation: ${calculCount} ligne(s) calculée(s) (C=A+B, Écart=C-D)`);
      this.notifyTableStructureChange("arithmetic_validation", { calculCount });
      this.syncWithDev();
    }

    /**
     * MOUVEMENT: D = A + B - C, Écart = D - E
     * S'applique aux 5 dernières colonnes avant Écart
     * A, B, C, D, E sont des valeurs monétaires
     */
    executeMouvement() {
      if (!this.targetTable) { this.showAlert("⚠️ Aucune table sélectionnée."); return; }

      const headers = this.getTableHeaders();
      const ecartIdx = this.findEcartColumnIndex(headers);

      if (ecartIdx === -1) { this.showAlert("⚠️ Colonne 'Ecart' non trouvée."); return; }
      if (ecartIdx < 5) { this.showAlert("⚠️ Il faut au moins 5 colonnes avant 'Ecart' pour Mouvement."); return; }

      // A = ecart-5, B = ecart-4, C = ecart-3, D = ecart-2 (calculé), E = ecart-1
      // D = A + B - C, Écart = D - E
      const colA = ecartIdx - 5;
      const colB = ecartIdx - 4;
      const colC = ecartIdx - 3;
      const colD = ecartIdx - 2; // Sera mis à jour avec le calcul
      const colE = ecartIdx - 1;

      const rows = this.getDataRows();
      let calculCount = 0;

      rows.forEach(row => {
        const cells = row.querySelectorAll('td');
        if (cells.length <= ecartIdx) return;

        const valA = this.parseMonetaryValue(cells[colA]?.textContent);
        const valB = this.parseMonetaryValue(cells[colB]?.textContent);
        const valC = this.parseMonetaryValue(cells[colC]?.textContent);
        const valE = this.parseMonetaryValue(cells[colE]?.textContent);

        if (!isNaN(valA) && !isNaN(valB) && !isNaN(valC) && !isNaN(valE)) {
          const D = valA + valB - valC;
          const ecart = D - valE;

          // Mettre à jour D (colonne ecart-2)
          cells[colD].textContent = this.formatMonetary(D);
          cells[colD].style.fontWeight = 'bold';

          // Mettre à jour Écart
          cells[ecartIdx].textContent = this.formatMonetary(ecart);
          cells[ecartIdx].style.color = ecart >= 0 ? 'green' : 'red';
          cells[ecartIdx].style.fontWeight = 'bold';
          calculCount++;
        }
      });

      this.showQuickNotification(`✅ Mouvement: ${calculCount} ligne(s) calculée(s) (D=A+B-C, Écart=D-E)`);
      this.notifyTableStructureChange("arithmetic_mouvement", { calculCount });
      this.syncWithDev();
    }

    /**
     * RAPPROCHEMENT: C = A - B, Écart = C
     * S'applique aux 3 dernières colonnes avant Écart
     * A, B, C sont des valeurs monétaires
     */
    executeRapprochement() {
      if (!this.targetTable) { this.showAlert("⚠️ Aucune table sélectionnée."); return; }

      const headers = this.getTableHeaders();
      const ecartIdx = this.findEcartColumnIndex(headers);

      if (ecartIdx === -1) { this.showAlert("⚠️ Colonne 'Ecart' non trouvée."); return; }
      if (ecartIdx < 3) { this.showAlert("⚠️ Il faut au moins 3 colonnes avant 'Ecart' pour Rapprochement."); return; }

      // A = ecart-3, B = ecart-2, C = ecart-1 (calculé)
      // C = A - B, Écart = C
      const colA = ecartIdx - 3;
      const colB = ecartIdx - 2;
      const colC = ecartIdx - 1; // Sera mis à jour

      const rows = this.getDataRows();
      let calculCount = 0;

      rows.forEach(row => {
        const cells = row.querySelectorAll('td');
        if (cells.length <= ecartIdx) return;

        const valA = this.parseMonetaryValue(cells[colA]?.textContent);
        const valB = this.parseMonetaryValue(cells[colB]?.textContent);

        if (!isNaN(valA) && !isNaN(valB)) {
          const C = valA - valB;

          // Mettre à jour C
          cells[colC].textContent = this.formatMonetary(C);
          cells[colC].style.fontWeight = 'bold';

          // Écart = C
          cells[ecartIdx].textContent = this.formatMonetary(C);
          cells[ecartIdx].style.color = C >= 0 ? 'green' : 'red';
          cells[ecartIdx].style.fontWeight = 'bold';
          calculCount++;
        }
      });

      this.showQuickNotification(`✅ Rapprochement: ${calculCount} ligne(s) calculée(s) (C=A-B, Écart=C)`);
      this.notifyTableStructureChange("arithmetic_rapprochement", { calculCount });
      this.syncWithDev();
    }

    /**
     * SÉPARATION: C = A - B (dates), Écart = C (en jours)
     * S'applique aux 3 dernières colonnes avant Écart
     * A, B sont des dates (années ou dates complètes), C est l'écart en jours
     */
    executeSeparation() {
      if (!this.targetTable) { this.showAlert("⚠️ Aucune table sélectionnée."); return; }

      const headers = this.getTableHeaders();
      const ecartIdx = this.findEcartColumnIndex(headers);

      if (ecartIdx === -1) { this.showAlert("⚠️ Colonne 'Ecart' non trouvée."); return; }
      if (ecartIdx < 3) { this.showAlert("⚠️ Il faut au moins 3 colonnes avant 'Ecart' pour Séparation."); return; }

      // A = ecart-3 (date), B = ecart-2 (date), C = ecart-1 (calculé en jours)
      // C = A - B (différence en jours), Écart = C
      const colA = ecartIdx - 3;
      const colB = ecartIdx - 2;
      const colC = ecartIdx - 1;

      const rows = this.getDataRows();
      let calculCount = 0;

      rows.forEach(row => {
        const cells = row.querySelectorAll('td');
        if (cells.length <= ecartIdx) return;

        const dateA = this.parseDateValue(cells[colA]?.textContent);
        const dateB = this.parseDateValue(cells[colB]?.textContent);

        if (dateA && dateB) {
          const diffDays = this.dateDiffInDays(dateA, dateB);

          if (!isNaN(diffDays)) {
            // Mettre à jour C avec la différence en jours
            cells[colC].textContent = `${diffDays} jours`;
            cells[colC].style.fontWeight = 'bold';

            // Écart = C (nombre de jours)
            cells[ecartIdx].textContent = `${diffDays}`;
            cells[ecartIdx].style.color = diffDays >= 0 ? 'green' : 'red';
            cells[ecartIdx].style.fontWeight = 'bold';
            calculCount++;
          }
        }
      });

      this.showQuickNotification(`✅ Séparation: ${calculCount} ligne(s) calculée(s) (C=A-B en jours)`);
      this.notifyTableStructureChange("arithmetic_separation", { calculCount });
      this.syncWithDev();
    }

    /**
     * ESTIMATION: C = A * B, Écart = C - D
     * S'applique aux 4 dernières colonnes avant Écart
     * A est monétaire, B est un taux (%), C et D sont monétaires
     */
    executeEstimation() {
      if (!this.targetTable) { this.showAlert("⚠️ Aucune table sélectionnée."); return; }

      const headers = this.getTableHeaders();
      const ecartIdx = this.findEcartColumnIndex(headers);

      if (ecartIdx === -1) { this.showAlert("⚠️ Colonne 'Ecart' non trouvée."); return; }
      if (ecartIdx < 4) { this.showAlert("⚠️ Il faut au moins 4 colonnes avant 'Ecart' pour Estimation."); return; }

      // A = ecart-4 (montant), B = ecart-3 (taux), C = ecart-2 (calculé), D = ecart-1 (référence)
      // C = A * B, Écart = C - D
      const colA = ecartIdx - 4;
      const colB = ecartIdx - 3; // Taux (peut être en % ou décimal)
      const colC = ecartIdx - 2; // Sera calculé
      const colD = ecartIdx - 1;

      const rows = this.getDataRows();
      let calculCount = 0;

      rows.forEach(row => {
        const cells = row.querySelectorAll('td');
        if (cells.length <= ecartIdx) return;

        const valA = this.parseMonetaryValue(cells[colA]?.textContent);
        let valB = this.parseMonetaryValue(cells[colB]?.textContent);
        const valD = this.parseMonetaryValue(cells[colD]?.textContent);

        // Si B contient un %, le convertir en décimal
        const bText = cells[colB]?.textContent || '';
        if (bText.includes('%')) {
          valB = valB / 100;
        } else if (valB > 1 && valB <= 100) {
          // Si B est entre 1 et 100, supposer que c'est un pourcentage
          valB = valB / 100;
        }

        if (!isNaN(valA) && !isNaN(valB) && !isNaN(valD)) {
          const C = valA * valB;
          const ecart = C - valD;

          // Mettre à jour C
          cells[colC].textContent = this.formatMonetary(C);
          cells[colC].style.fontWeight = 'bold';

          // Mettre à jour Écart
          cells[ecartIdx].textContent = this.formatMonetary(ecart);
          cells[ecartIdx].style.color = ecart >= 0 ? 'green' : 'red';
          cells[ecartIdx].style.fontWeight = 'bold';
          calculCount++;
        }
      });

      this.showQuickNotification(`✅ Estimation: ${calculCount} ligne(s) calculée(s) (C=A×B, Écart=C-D)`);
      this.notifyTableStructureChange("arithmetic_estimation", { calculCount });
      this.syncWithDev();
    }

    // === MODELISATION TABLE N8N ===
    async executeModelisationN8n() {
      if (!this.targetTable) {
        this.showAlert("⚠️ Aucune table sélectionnée. Cliquez d'abord sur une table.");
        return;
      }

      try {
        console.log("🚀 [N8N Modelisation] Démarrage de l'envoi vers n8n...");
        this.showQuickNotification("🔄 Envoi vers n8n en cours...");

        // 1. Trouver la div parente contenant toutes les tables
        const parentDiv = this.findParentDivWithTables(this.targetTable);
        if (!parentDiv) {
          console.warn("⚠️ [N8N Modelisation] Div parente non trouvée, utilisation de la table seule");
        }

        // 2. Collecter toutes les tables dans la même div
        const tablesInDiv = parentDiv
          ? Array.from(parentDiv.querySelectorAll('table'))
          : [this.targetTable];

        console.log(`📊 [N8N Modelisation] ${tablesInDiv.length} table(s) trouvée(s) dans la div`);

        // 3. Collecter le outerHTML de toutes les tables
        let allTablesHtml = '';
        tablesInDiv.forEach((table, index) => {
          console.log(`📋 [N8N Modelisation] Collecte table ${index + 1}/${tablesInDiv.length}`);
          allTablesHtml += table.outerHTML + '\n';
        });

        // 4. Créer la table complémentaire avec les métadonnées
        const metadataTableHtml = this.createMetadataTable();
        allTablesHtml += metadataTableHtml;

        console.log("📝 [N8N Modelisation] HTML total collecté:", allTablesHtml.length, "caractères");
        console.log("📝 [N8N Modelisation] Aperçu HTML:", allTablesHtml.substring(0, 500) + "...");

        // 5. Préparer le payload JSON pour n8n
        const payload = {
          question: allTablesHtml,
          source: "claraverse_menu",
          timestamp: new Date().toISOString(),
          tableCount: tablesInDiv.length + 1 // +1 pour la table métadonnées
        };

        console.log("📤 [N8N Modelisation] Envoi vers endpoint n8n...");
        console.log("📤 [N8N Modelisation] Payload:", JSON.stringify(payload).substring(0, 300) + "...");

        // 6. Envoyer vers l'endpoint n8n
        const response = await fetch('https://barow52161.app.n8n.cloud/webhook/htlm_processor', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          },
          body: JSON.stringify(payload)
        });

        console.log("📥 [N8N Modelisation] Réponse HTTP status:", response.status);

        if (!response.ok) {
          throw new Error(`Erreur HTTP ${response.status}: ${response.statusText}`);
        }

        // 7. Traiter la réponse JSON
        const responseText = await response.text();
        console.log("📥 [N8N Modelisation] Réponse brute:", responseText.substring(0, 500) + "...");

        let result;
        try {
          result = JSON.parse(responseText);
        } catch (parseError) {
          console.error("❌ [N8N Modelisation] Erreur parsing JSON:", parseError);
          throw new Error("Réponse n8n invalide (non-JSON)");
        }

        console.log("📥 [N8N Modelisation] Réponse JSON parsée:", result);

        // 8. Convertir la réponse JSON en HTML et remplacer le contenu
        const newHtml = this.convertN8nResponseToHtml(result);

        if (newHtml) {
          console.log("🔄 [N8N Modelisation] Remplacement du contenu de la table...");
          this.replaceTableWithN8nResponse(this.targetTable, newHtml, result);
          this.showQuickNotification("✅ Modélisation n8n terminée!");
          this.notifyTableStructureChange("n8n_modelisation", { responseKeys: Object.keys(result) });
          this.syncWithDev();
        } else {
          console.warn("⚠️ [N8N Modelisation] Aucun HTML généré depuis la réponse");
          this.showQuickNotification("⚠️ Réponse n8n vide ou invalide");
        }

      } catch (error) {
        console.error("❌ [N8N Modelisation] Erreur:", error);
        this.showAlert(`❌ Erreur Modélisation n8n: ${error.message}`);
      }
    }

    /**
     * Trouve la div parente contenant plusieurs tables
     */
    findParentDivWithTables(table) {
      let parent = table.parentElement;
      let maxIterations = 10;

      while (parent && maxIterations > 0) {
        // Chercher une div qui contient des tables
        if (parent.tagName === 'DIV') {
          const tablesInParent = parent.querySelectorAll('table');
          // Si la div contient au moins la table cible, c'est bon
          if (tablesInParent.length >= 1) {
            // Vérifier si c'est une div de contenu (prose, message, etc.)
            if (parent.classList.contains('prose') ||
              parent.classList.contains('max-w-none') ||
              parent.closest('.prose')) {
              console.log("📁 [N8N Modelisation] Div parente trouvée:", parent.className);
              return parent;
            }
          }
        }
        parent = parent.parentElement;
        maxIterations--;
      }

      // Fallback: retourner le parent immédiat
      return table.parentElement;
    }

    /**
     * Crée une table HTML avec les métadonnées complémentaires
     */
    createMetadataTable() {
      const timestamp = new Date().toISOString();
      return `
<table class="min-w-full border border-gray-200 dark:border-gray-700 rounded-lg metadata-table">
  <thead>
    <tr>
      <th style="border: 1px solid #d1d5db; padding: 8px 12px; background: #f0f8ff;">Paramètre</th>
      <th style="border: 1px solid #d1d5db; padding: 8px 12px; background: #f0f8ff;">Valeur</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="border: 1px solid #d1d5db; padding: 8px 12px;">Command</td>
      <td style="border: 1px solid #d1d5db; padding: 8px 12px;">Modelisation_table</td>
    </tr>
    <tr>
      <td style="border: 1px solid #d1d5db; padding: 8px 12px;">Meta donnees</td>
      <td style="border: 1px solid #d1d5db; padding: 8px 12px;">Complementaire</td>
    </tr>
    <tr>
      <td style="border: 1px solid #d1d5db; padding: 8px 12px;">Timestamp</td>
      <td style="border: 1px solid #d1d5db; padding: 8px 12px;">${timestamp}</td>
    </tr>
  </tbody>
</table>`;
    }

    /**
     * Convertit la réponse JSON de n8n en HTML
     */
    convertN8nResponseToHtml(response) {
      console.log("🔄 [N8N Modelisation] Conversion JSON -> HTML...");

      if (!response || typeof response !== 'object') {
        console.warn("⚠️ [N8N Modelisation] Réponse invalide:", response);
        return null;
      }

      // Extraire le JSON si la réponse est encapsulée dans {text: '```json\n...\n```'}
      let actualData = response;
      if (response.text && typeof response.text === 'string') {
        console.log("📦 [N8N Modelisation] Extraction du JSON depuis le champ 'text'...");
        try {
          // Extraire le JSON du bloc markdown ```json ... ```
          let jsonString = response.text;

          // Supprimer les balises markdown ```json et ```
          const jsonMatch = jsonString.match(/```json\s*([\s\S]*?)\s*```/);
          if (jsonMatch && jsonMatch[1]) {
            jsonString = jsonMatch[1].trim();
            console.log("📝 [N8N Modelisation] JSON extrait du bloc markdown");
          } else {
            // Essayer sans les balises markdown
            jsonString = jsonString.replace(/^```json\s*/i, '').replace(/\s*```$/i, '').trim();
          }

          console.log("📝 [N8N Modelisation] JSON à parser:", jsonString.substring(0, 200) + "...");
          actualData = JSON.parse(jsonString);
          console.log("✅ [N8N Modelisation] JSON parsé avec succès:", Object.keys(actualData));
        } catch (parseError) {
          console.error("❌ [N8N Modelisation] Erreur parsing JSON imbriqué:", parseError);
          console.log("📝 [N8N Modelisation] Contenu brut:", response.text.substring(0, 500));
          return null;
        }
      }

      let htmlOutput = '';

      // Parcourir les clés de la réponse (ex: "Etape mission - Programme")
      Object.keys(actualData).forEach(sectionKey => {
        const sectionData = actualData[sectionKey];
        console.log(`📋 [N8N Modelisation] Traitement section: ${sectionKey}`);

        if (Array.isArray(sectionData)) {
          sectionData.forEach((item, index) => {
            // Chaque item peut être un objet avec "table 1", "table 2", etc.
            Object.keys(item).forEach(tableKey => {
              const tableData = item[tableKey];
              console.log(`📊 [N8N Modelisation] Génération ${tableKey}...`);

              if (Array.isArray(tableData)) {
                // Table avec plusieurs lignes (ex: table 2)
                htmlOutput += this.generateTableFromArray(tableKey, tableData);
              } else if (typeof tableData === 'object') {
                // Table avec une seule ligne (ex: table 1)
                htmlOutput += this.generateTableFromObject(tableKey, tableData);
              }
            });
          });
        }
      });

      console.log("✅ [N8N Modelisation] HTML généré:", htmlOutput.length, "caractères");
      return htmlOutput;
    }

    /**
     * Génère une table HTML à partir d'un objet simple (une seule ligne)
     */
    generateTableFromObject(title, data) {
      const keys = Object.keys(data);
      if (keys.length === 0) return '';

      let html = `
<table class="min-w-full border border-gray-200 dark:border-gray-700 rounded-lg n8n-result-table" style="margin-bottom: 16px;">
  <caption style="caption-side: top; text-align: left; font-weight: bold; padding: 8px; background: #e3f2fd; border: 1px solid #d1d5db; border-bottom: none;">📋 ${title}</caption>
  <thead>
    <tr>`;

      keys.forEach(key => {
        html += `<th style="border: 1px solid #d1d5db; padding: 8px 12px; background: #f8f9fa; font-weight: 600;">${key}</th>`;
      });

      html += `
    </tr>
  </thead>
  <tbody>
    <tr>`;

      keys.forEach(key => {
        html += `<td style="border: 1px solid #d1d5db; padding: 8px 12px; background: white;">${data[key] || ''}</td>`;
      });

      html += `
    </tr>
  </tbody>
</table>`;

      return html;
    }

    /**
     * Génère une table HTML à partir d'un tableau d'objets (plusieurs lignes)
     */
    generateTableFromArray(title, dataArray) {
      if (!Array.isArray(dataArray) || dataArray.length === 0) return '';

      // Extraire les en-têtes depuis le premier objet
      const headers = Object.keys(dataArray[0]);

      let html = `
<table class="min-w-full border border-gray-200 dark:border-gray-700 rounded-lg n8n-result-table" style="margin-bottom: 16px;">
  <caption style="caption-side: top; text-align: left; font-weight: bold; padding: 8px; background: #e3f2fd; border: 1px solid #d1d5db; border-bottom: none;">📋 ${title}</caption>
  <thead>
    <tr>`;

      headers.forEach(header => {
        html += `<th style="border: 1px solid #d1d5db; padding: 8px 12px; background: #f8f9fa; font-weight: 600;">${header}</th>`;
      });

      html += `
    </tr>
  </thead>
  <tbody>`;

      dataArray.forEach(row => {
        html += '<tr>';
        headers.forEach(header => {
          const cellValue = row[header] !== undefined ? row[header] : '';
          html += `<td style="border: 1px solid #d1d5db; padding: 8px 12px; background: white; white-space: pre-wrap;">${cellValue}</td>`;
        });
        html += '</tr>';
      });

      html += `
  </tbody>
</table>`;

      return html;
    }

    /**
     * Remplace TOUTES les tables dans la div parente par la réponse n8n
     */
    replaceTableWithN8nResponse(targetTable, newHtml, originalResponse) {
      console.log("🔄 [N8N Modelisation] Remplacement de TOUTES les tables dans la div...");

      // Trouver la div parente contenant les tables
      const parentDiv = this.findParentDivWithTables(targetTable);

      if (parentDiv) {
        // 1. Supprimer TOUTES les tables existantes dans la div
        const existingTables = parentDiv.querySelectorAll('table');
        console.log(`🗑️ [N8N Modelisation] Suppression de ${existingTables.length} table(s) existante(s)...`);

        existingTables.forEach((table, index) => {
          console.log(`🗑️ [N8N Modelisation] Suppression table ${index + 1}/${existingTables.length}`);
          table.remove();
        });

        // 2. Créer un conteneur pour les nouvelles tables
        const container = document.createElement('div');
        container.className = 'n8n-modelisation-result';
        container.innerHTML = newHtml;

        // 3. Insérer les nouvelles tables dans la div parente
        parentDiv.appendChild(container);

        // 4. Rendre les nouvelles tables éditables
        container.querySelectorAll('td').forEach(cell => {
          this.makeCellEditable(cell);
        });

        console.log("✅ [N8N Modelisation] Toutes les tables remplacées avec succès");
      } else {
        console.warn("⚠️ [N8N Modelisation] Div parente non trouvée, insertion après la table cible");

        // Fallback: créer un conteneur et insérer après la table cible
        const container = document.createElement('div');
        container.className = 'n8n-modelisation-result';
        container.innerHTML = newHtml;

        targetTable.parentNode.insertBefore(container, targetTable.nextSibling);

        // Rendre les nouvelles tables éditables
        container.querySelectorAll('td').forEach(cell => {
          this.makeCellEditable(cell);
        });
      }
    }

    /**
     * Créer le tableau standard de mission en première position dans la div
     * Structure: 2 colonnes (Rubrique, Description) avec chaque élément JSON sur une ligne
     * JSON: {"table 1": {"Etape de mission": "Etape X", "Norme": "Norme X", "Méthode": "Méthode X", "Reference": "Ref-xxx"}}
     */
    createStandardMissionTable() {
      // Données standard du tableau - chaque clé/valeur devient une ligne
      const tableData = {
        "table 1": {
          "Etape de mission": "Etape X",
          "Norme": "Norme X",
          "Méthode": "Méthode X",
          "Reference": "Ref-xxx"
        }
      };

      // Trouver le conteneur cible
      let targetContainer = null;

      if (this.targetTable) {
        targetContainer = this.targetTable.closest('div.prose.prose-base.dark\\:prose-invert.max-w-none')
          || this.targetTable.closest('.chat-message')
          || this.targetTable.closest('.message-content')
          || this.targetTable.parentElement;
      }

      if (!targetContainer) {
        targetContainer = document.querySelector('div.prose.prose-base.dark\\:prose-invert.max-w-none')
          || document.querySelector('.chat-messages')
          || document.querySelector('main');
      }

      if (!targetContainer) {
        this.showAlert("⚠️ Aucun conteneur trouvé. Cliquez d'abord sur une table ou un message.");
        return;
      }

      // En-têtes fixes : Rubrique et Description
      const headers = ["Rubrique", "Description"];

      // Extraire les lignes depuis le JSON (chaque clé/valeur = une ligne)
      const tableContent = tableData["table 1"];
      const rows = Object.entries(tableContent); // [["Etape de mission", "Etape X"], ["Norme", "Norme X"], ...]

      // Créer le wrapper de table
      const tableWrapper = document.createElement("div");
      tableWrapper.className = "table-wrapper overflow-x-auto mission-table-wrapper";
      tableWrapper.style.cssText = "margin: 16px 0;";

      // Créer la table HTML
      const table = document.createElement("table");
      table.className = "min-w-full border border-gray-200 dark:border-gray-700 rounded-lg standard-mission-table";
      table.style.cssText = "border-collapse: collapse; width: 100%;";
      table.dataset.tableType = "mission-standard";
      table.dataset.createdAt = new Date().toISOString();

      // En-tête avec style bordeaux (Rubrique | Description)
      const thead = document.createElement("thead");
      const headerRow = document.createElement("tr");
      headers.forEach(h => {
        const th = document.createElement("th");
        th.textContent = h;
        th.style.cssText = `
          border: 1px solid #600018;
          padding: 12px 16px;
          background: #800020;
          color: white;
          font-weight: 600;
          text-align: left;
          font-size: 13px;
        `;
        headerRow.appendChild(th);
      });
      thead.appendChild(headerRow);
      table.appendChild(thead);

      // Corps avec les lignes (chaque entrée JSON = une ligne)
      const tbody = document.createElement("tbody");
      rows.forEach(([rubrique, description], rowIndex) => {
        const dataRow = document.createElement("tr");
        dataRow.style.background = rowIndex % 2 === 0 ? "#ffffff" : "#f8f9fa";

        // Colonne Rubrique
        const tdRubrique = document.createElement("td");
        tdRubrique.textContent = rubrique;
        tdRubrique.style.cssText = "border: 1px solid #d1d5db; padding: 10px 14px; font-size: 13px; font-weight: 500;";
        this.makeCellEditable(tdRubrique);
        dataRow.appendChild(tdRubrique);

        // Colonne Description
        const tdDescription = document.createElement("td");
        tdDescription.textContent = description;
        tdDescription.style.cssText = "border: 1px solid #d1d5db; padding: 10px 14px; font-size: 13px;";
        this.makeCellEditable(tdDescription);
        dataRow.appendChild(tdDescription);

        tbody.appendChild(dataRow);
      });
      table.appendChild(tbody);

      tableWrapper.appendChild(table);

      // Insérer EN PREMIÈRE POSITION dans le conteneur
      if (targetContainer.firstChild) {
        targetContainer.insertBefore(tableWrapper, targetContainer.firstChild);
      } else {
        targetContainer.appendChild(tableWrapper);
      }

      // Sélectionner la nouvelle table comme table active
      this.targetTable = table;

      this.showQuickNotification("✅ Tableau de mission créé en première position");
      this.notifyTableStructureChange("mission_table_created", {
        headers: headers,
        rowCount: rows.length,
        position: "first"
      });
      this.syncWithDev();

      console.log("📋 [Create Mission Table] Tableau créé avec structure:", tableData);
    }

    insertTableBelow() {
      if (!this.targetTable) { this.showAlert("⚠️ Aucune table sélectionnée."); return; }
      const newTable = document.createElement("table");
      newTable.className = this.targetTable.className;
      newTable.style.cssText = this.targetTable.style.cssText || "border-collapse: collapse; width: 100%; margin-top: 16px;";

      // Créer l'en-tête avec 4 colonnes
      const thead = document.createElement("thead");
      const headerRow = document.createElement("tr");
      ["No", "Colonne 1", "Colonne 2", "Colonne 3"].forEach(text => {
        const th = document.createElement("th");
        th.textContent = text;
        th.style.cssText = "border: 1px solid #d1d5db; padding: 12px 16px; background: #f8f9fa; font-weight: 600;";
        headerRow.appendChild(th);
      });
      thead.appendChild(headerRow);
      newTable.appendChild(thead);

      // Créer le corps avec 3 lignes vides
      const tbody = document.createElement("tbody");
      for (let i = 1; i <= 3; i++) {
        const tr = document.createElement("tr");
        [String(i), "", "", ""].forEach((text, idx) => {
          const td = document.createElement("td");
          td.textContent = text;
          td.style.cssText = "border: 1px solid #d1d5db; padding: 8px 12px; background: white;";
          this.makeCellEditable(td);
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      }
      newTable.appendChild(tbody);

      // Insérer après la table active
      this.targetTable.parentNode.insertBefore(newTable, this.targetTable.nextSibling);
      this.showQuickNotification("✅ Nouvelle table insérée");
      this.notifyTableStructureChange("table_inserted", {});
      this.syncWithDev();
    }

    async deleteTable() {
      if (!this.targetTable) { this.showAlert("⚠️ Aucune table sélectionnée."); return; }
      if (await this.askConfirm("Supprimer cette table ?")) {
        const messageContainer = this.targetTable.closest('[data-eaudit-message-id], [data-message-id]');
        this.targetTable.remove();
        this.targetTable = null;
        this.activeCell = null;
        this.activeCellPosition = { row: -1, col: -1 };
        this.showQuickNotification("✅ Table supprimée");
        this.notifyTableStructureChange("table_deleted", {});
        if (messageContainer && window.claraverseSyncAPI?.forceSaveTable) {
          window.claraverseSyncAPI.forceSaveTable(messageContainer);
        }
      }
    }

    // === COPIER-COLLER TABLE (INTERNE) ===

    /**
     * Copier la table active en mémoire (utilise conso.js)
     */
    copyTableToMemory() {
      if (!this.targetTable) {
        this.showAlert("⚠️ Aucune table sélectionnée. Cliquez d'abord sur une table.");
        return;
      }

      // Utiliser le processeur conso.js si disponible
      if (window.claraverseProcessor && typeof window.claraverseProcessor.copyTable === 'function') {
        const result = window.claraverseProcessor.copyTable(this.targetTable);
        if (result.success) {
          console.log(`📋 [Menu] Table copiée: ${result.cols} colonnes, ${result.rows} lignes`);
        }
        return result;
      }

      // Fallback: copier localement si conso.js n'est pas disponible
      console.log("📋 [Menu] Copie de table (fallback local)...");

      try {
        const tableData = {
          timestamp: Date.now(),
          headers: [],
          rows: [],
          styles: {
            tableClass: this.targetTable.className,
            tableStyle: this.targetTable.style.cssText
          }
        };

        // Extraire les en-têtes
        const headerRow = this.targetTable.querySelector("thead tr") || this.targetTable.querySelector("tr:first-child");
        if (headerRow) {
          const headerCells = headerRow.querySelectorAll("th, td");
          headerCells.forEach(cell => {
            tableData.headers.push({
              text: cell.textContent.trim(),
              html: cell.innerHTML,
              style: cell.style.cssText
            });
          });
        }

        // Extraire les lignes de données
        const tbody = this.targetTable.querySelector("tbody");
        const dataRows = tbody
          ? tbody.querySelectorAll("tr")
          : Array.from(this.targetTable.querySelectorAll("tr")).slice(1);

        dataRows.forEach(row => {
          const rowData = [];
          const cells = row.querySelectorAll("td");
          cells.forEach(cell => {
            rowData.push({
              text: cell.textContent.trim(),
              html: cell.innerHTML,
              style: cell.style.cssText,
              bgColor: cell.style.backgroundColor
            });
          });
          if (rowData.length > 0) {
            tableData.rows.push(rowData);
          }
        });

        // Stocker dans une variable globale
        window._menuCopiedTableData = tableData;

        const rowCount = tableData.rows.length;
        const colCount = tableData.headers.length;

        this.showQuickNotification(`📋 Table copiée: ${colCount} colonnes, ${rowCount} lignes`);
        console.log(`✅ [Menu] Table copiée: ${colCount} colonnes, ${rowCount} lignes`);

        return { success: true, rows: rowCount, cols: colCount };

      } catch (error) {
        console.error("❌ [Menu] Erreur lors de la copie:", error);
        this.showQuickNotification(`❌ Erreur: ${error.message}`);
        return { success: false, rows: 0, cols: 0 };
      }
    }

    /**
     * Coller la table copiée pour remplacer la table active (utilise conso.js)
     */
    pasteTableFromMemory() {
      if (!this.targetTable) {
        this.showAlert("⚠️ Aucune table sélectionnée. Cliquez d'abord sur une table cible.");
        return;
      }

      // Utiliser le processeur conso.js si disponible
      if (window.claraverseProcessor && typeof window.claraverseProcessor.pasteTable === 'function') {
        const result = window.claraverseProcessor.pasteTable(this.targetTable);
        if (result.success) {
          console.log(`📄 [Menu] Table collée: ${result.cols} colonnes, ${result.rows} lignes`);
          this.notifyTableStructureChange("table_pasted", { columns: result.cols, rows: result.rows });
          this.syncWithDev();
        }
        return result;
      }

      // Fallback: utiliser les données locales si conso.js n'est pas disponible
      console.log("📄 [Menu] Collage de table (fallback local)...");

      // Vérifier si une table a été copiée
      const copiedData = window._menuCopiedTableData;
      if (!copiedData) {
        this.showAlert("⚠️ Aucune table copiée. Utilisez d'abord 'Copier table'.");
        return { success: false, rows: 0, cols: 0 };
      }

      try {
        // Sauvegarder les classes CSS de la table cible
        const originalClasses = this.targetTable.className;
        const originalStyle = this.targetTable.style.cssText;

        // Vider la table
        this.targetTable.innerHTML = "";

        // Créer le thead avec les en-têtes
        if (copiedData.headers.length > 0) {
          const thead = document.createElement("thead");
          const headerRow = document.createElement("tr");

          copiedData.headers.forEach(header => {
            const th = document.createElement("th");
            if (header.html && header.html !== header.text) {
              th.innerHTML = header.html;
            } else {
              th.textContent = header.text || "";
            }
            th.style.cssText = header.style || "border: 1px solid #d1d5db; padding: 12px 16px; background: #f8f9fa; font-weight: 600; text-align: left;";
            headerRow.appendChild(th);
          });

          thead.appendChild(headerRow);
          this.targetTable.appendChild(thead);
        }

        // Créer le tbody avec les données
        const tbody = document.createElement("tbody");

        copiedData.rows.forEach(rowData => {
          const tr = document.createElement("tr");
          const numCols = copiedData.headers.length || rowData.length;

          for (let i = 0; i < numCols; i++) {
            const td = document.createElement("td");
            const cellData = rowData[i] || { text: "", html: "", style: "" };

            if (cellData.html && cellData.html !== cellData.text) {
              td.innerHTML = cellData.html;
            } else {
              td.textContent = cellData.text || "";
            }

            td.style.cssText = cellData.style || "border: 1px solid #d1d5db; padding: 8px 12px; background: white;";

            if (cellData.bgColor) {
              td.style.backgroundColor = cellData.bgColor;
            }

            this.makeCellEditable(td);
            tr.appendChild(td);
          }

          tbody.appendChild(tr);
        });

        this.targetTable.appendChild(tbody);

        // Restaurer les classes CSS originales
        this.targetTable.className = originalClasses;
        if (originalStyle) {
          this.targetTable.style.cssText = originalStyle;
        }

        // Effet visuel temporaire
        this.targetTable.style.outline = "3px solid #28a745";
        setTimeout(() => {
          this.targetTable.style.outline = "";
        }, 2000);

        const rowCount = copiedData.rows.length;
        const colCount = copiedData.headers.length;

        this.showQuickNotification(`✅ Table collée: ${colCount} colonnes, ${rowCount} lignes`);
        console.log(`✅ [Menu] Table collée: ${colCount} colonnes, ${rowCount} lignes`);

        this.notifyTableStructureChange("table_pasted", { columns: colCount, rows: rowCount });
        this.syncWithDev();

        return { success: true, rows: rowCount, cols: colCount };

      } catch (error) {
        console.error("❌ [Menu] Erreur lors du collage:", error);
        this.showQuickNotification(`❌ Erreur: ${error.message}`);
        return { success: false, rows: 0, cols: 0 };
      }
    }

    // === IMPORT/EXPORT EXCEL ===
    async importExcel() {
      if (!this.targetTable) { this.showAlert("⚠️ Aucune table sélectionnée."); return; }
      try {
        const file = await this.openFileDialog();
        if (!file || !this.validateFile(file)) return;
        this.showQuickNotification("📄 Lecture du fichier Excel...");
        await this.ensureSheetJSLoaded();
        const workbook = await this.parseExcelFile(file);
        const { headers, data } = this.extractExcelData(workbook);
        if (data.length === 0) { this.showAlert("⚠️ Fichier vide."); return; }
        this.replaceTableContent(headers, data);
        this.showQuickNotification("✅ Import Excel terminé!");
        this.notifyTableStructureChange("excel_import", { rowCount: data.length, columnCount: headers.length });
        this.syncWithDev();
      } catch (error) { this.showAlert(`❌ Erreur: ${error.message}`); }
    }

    async importExcelSheetTest() {
      if (!this.targetTable) { this.showAlert("⚠️ Aucune table sélectionnée."); return; }
      try {
        const file = await this.openFileDialog();
        if (!file || !this.validateFile(file)) return;
        this.showQuickNotification("📄 Lecture avec colonnes test...");
        await this.ensureSheetJSLoaded();
        const workbook = await this.parseExcelFile(file);
        const { headers, data } = this.extractExcelData(workbook);
        const testCols = ["Ecart", "Assertion", "CTR 1", "CTR 2", "CTR 3", "Conclusion"];
        const enhancedHeaders = [...headers, ...testCols];
        const enhancedData = data.map(row => [...row, ...new Array(testCols.length).fill("")]);
        this.replaceTableContent(enhancedHeaders, enhancedData, true);
        this.showQuickNotification("✅ Import avec colonnes test terminé!");
        this.notifyTableStructureChange("excel_import_test", { rowCount: enhancedData.length });
        this.syncWithDev();
      } catch (error) { this.showAlert(`❌ Erreur: ${error.message}`); }
    }

    async exportExcel() {
      if (!this.targetTable) { this.showAlert("⚠️ Aucune table sélectionnée."); return; }
      try {
        this.showQuickNotification("📊 Préparation export avec styles...");
        await this.ensureSheetJSStyleLoaded();
        const tableData = this.getTableDataArray();
        if (!tableData || tableData.length === 0) { this.showAlert("⚠️ Table vide."); return; }

        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.aoa_to_sheet(tableData);

        // Appliquer les styles professionnels
        this.applyExcelStyles(ws, tableData);

        // Définir les largeurs de colonnes automatiques
        const colWidths = this.calculateColumnWidths(tableData);
        ws['!cols'] = colWidths;

        // Configurer le workbook pour le freeze pane
        if (!wb.Workbook) wb.Workbook = {};
        if (!wb.Workbook.Views) wb.Workbook.Views = [{}];

        XLSX.utils.book_append_sheet(wb, ws, "Export ClaraVerse");

        // Figer la première ligne (volets figés sur ligne 1)
        // Méthode 1: via SheetViews (recommandée pour xlsx-js-style)
        if (!ws['!views']) ws['!views'] = [{}];
        ws['!views'][0] = {
          state: 'frozen',
          xSplit: 0,
          ySplit: 1,
          topLeftCell: 'A2',
          activeCell: 'A2'
        };

        const timestamp = new Date().toISOString().slice(0, 19).replace(/[:]/g, "-");
        XLSX.writeFile(wb, `claraverse_export_${timestamp}.xlsx`);
        this.showQuickNotification("✅ Export Excel avec styles terminé!");
      } catch (error) {
        console.error("Erreur export Excel:", error);
        this.showAlert(`❌ Erreur: ${error.message}`);
      }
    }

    /**
     * Exporter les tables de la div active dans un seul onglet Excel
     * Les tables sont séparées par une ligne vide
     * Style: en-têtes rouge bordeaux, fond blanc, bordures noires
     */
    async exportTemplate() {
      try {
        this.showQuickNotification("📊 Export template en cours...");
        await this.ensureSheetJSStyleLoaded();

        // Chercher les tables dans le contexte de la table active
        let tables = this.findRelatedTables();

        if (tables.length === 0) {
          this.showAlert("⚠️ Aucune table trouvée dans le contexte actuel.");
          return;
        }

        console.log(`📊 Export template: ${tables.length} tables trouvées dans le contexte`);

        // Construire les données combinées avec lignes vides entre tables
        const allData = [];
        const headerRows = []; // Pour tracker les lignes d'en-tête

        tables.forEach((table, tableIndex) => {
          // Ajouter une ligne vide entre les tables (sauf avant la première)
          if (tableIndex > 0) {
            allData.push([]);
          }

          // Marquer la ligne d'en-tête de cette table
          headerRows.push(allData.length);

          // Extraire les données avec colonnes optimisées
          const tableData = this.extractTableDataOptimized(table);
          tableData.forEach(rowData => {
            if (rowData.length > 0) {
              allData.push(rowData);
            }
          });
        });

        if (allData.length === 0) {
          this.showAlert("⚠️ Aucune donnée à exporter.");
          return;
        }

        // Créer le workbook et la feuille
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.aoa_to_sheet(allData);

        // Appliquer les styles avec les en-têtes multiples
        this.applyTemplateStyles(ws, allData, headerRows);

        // Calculer les largeurs de colonnes
        const colWidths = this.calculateColumnWidths(allData);
        ws['!cols'] = colWidths;

        // Configurer le workbook
        if (!wb.Workbook) wb.Workbook = {};
        if (!wb.Workbook.Views) wb.Workbook.Views = [{}];

        XLSX.utils.book_append_sheet(wb, ws, "Template Export");

        const timestamp = new Date().toISOString().slice(0, 19).replace(/[:]/g, "-");
        XLSX.writeFile(wb, `claraverse_template_${timestamp}.xlsx`);
        this.showQuickNotification(`✅ Export template terminé! (${tables.length} tables)`);
      } catch (error) {
        console.error("Erreur export template:", error);
        this.showAlert(`❌ Erreur: ${error.message}`);
      }
    }

    /**
     * Exporter toutes les tables de la div dans un document Word (.docx)
     * Traitement 100% frontend JavaScript (JSZip OOXML)
     * Style: en-têtes rouge bordeaux (#800020), fond blanc, bordures noires, couleurs de risque
     */
    async exportTemplateWord() {
      try {
        this.showQuickNotification("📄 Export Word en cours...");

        const tables = this.findRelatedTables();
        if (tables.length === 0) {
          this.showAlert("⚠️ Aucune table trouvée dans le contexte actuel.");
          return;
        }

        const tablesData = [];
        tables.forEach((table) => {
          const tableData = this.extractTableDataOptimized(table);
          if (tableData.length > 0) {
            const headers = tableData[0] || [];
            const rows = tableData.slice(1);
            tablesData.push({ headers, rows });
          }
        });

        if (tablesData.length === 0) {
          this.showAlert("⚠️ Aucune donnée à exporter.");
          return;
        }

        if (!window.eauditMissionTemplatesAPI || typeof window.eauditMissionTemplatesAPI.exportWordTablesDocx !== "function") {
          throw new Error("Module d'export Word frontend non initialisé.");
        }

        const result = await window.eauditMissionTemplatesAPI.exportWordTablesDocx({
          tables: tablesData,
          download: true,
        });

        this.showQuickNotification(`✅ Export Word terminé : ${result.filename} (${result.tableCount} table(s))`);
      } catch (error) {
        console.error("Erreur export Word:", error);
        this.showAlert(`❌ Erreur : ${error.message}`);
      }
    }

    /**
     * Alias frontend pour compatibilité
     */
    async exportTemplateWordJS() {
      return this.exportTemplateWord();
    }

    /**
     * Collecte les métadonnées (Rubrique | Description) et extrait les données structurées
     * depuis une table multi-colonnes ou des cartes FRAP à 1 colonne empilées dans la même réponse.
     */
    collectAuditReportContext() {
      const relatedTables = this.findRelatedTables();
      const meta = { etape: "", norme: "", methode: "", reference: "", processus: "", cycle: "", entite: "", periode: "" };

      const extractMetaFromTwoColTable = (tbl) => {
        const rows = tbl.querySelectorAll("tr");
        if (rows.length < 2) return false;
        const firstCells = rows[0].querySelectorAll("th, td");
        if (firstCells.length !== 2) return false;
        const h0 = (firstCells[0].textContent || "").toLowerCase();
        const h1 = (firstCells[1].textContent || "").toLowerCase();
        if (!h0.includes("rubrique") && !h1.includes("description")) return false;

        for (let i = 1; i < rows.length; i++) {
          const cells = rows[i].querySelectorAll("td, th");
          if (cells.length >= 2) {
            const k = (cells[0].textContent || "").trim().toLowerCase();
            const v = (cells[1].textContent || "").trim();
            if (!v) continue;
            if (k.includes("reference") || k.includes("référence") || k === "ref") meta.reference = meta.reference || v;
            else if (k.includes("etape") || k.includes("étape")) meta.etape = meta.etape || v;
            else if (k.includes("norme")) meta.norme = meta.norme || v;
            else if (k.includes("methode") || k.includes("méthode")) meta.methode = meta.methode || v;
            else if (k.includes("processus")) meta.processus = meta.processus || v;
            else if (k.includes("cycle")) meta.cycle = meta.cycle || v;
            else if (k.includes("entit") || k.includes("site")) meta.entite = meta.entite || v;
            else if (k.includes("periode") || k.includes("période")) meta.periode = meta.periode || v;
          }
        }
        return true;
      };

      const multiColCandidates = [];
      const singleColCards = [];

      relatedTables.forEach((tbl) => {
        if (extractMetaFromTwoColTable(tbl)) return;
        const data = this.extractTableDataOptimized(tbl);
        if (data.length === 0) return;
        const colCount = data[0]?.length || 0;
        if (colCount >= 3 && data.length >= 2) {
          multiColCandidates.push({ tbl, headers: data[0], rows: data.slice(1) });
        } else if (colCount === 1 && data.length >= 2) {
          const header = (data[0][0] || "").trim();
          const bodyCell = tbl.querySelector("tbody tr td") || tbl.querySelectorAll("tr")[1]?.querySelector("td, th");
          let content = bodyCell ? bodyCell.innerHTML || bodyCell.textContent || "" : data.slice(1).map((r) => r[0]).join("\n");
          content = content.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, "").trim();
          if (header && content) singleColCards.push({ header, content });
        } else if (colCount === 2 && data.length >= 2) {
          const hasAuditHeader = data[0].some((h) => /intitul|observation|constat|risque|recomm/i.test(h || ""));
          if (hasAuditHeader) {
            multiColCandidates.push({ tbl, headers: data[0], rows: data.slice(1) });
          }
        }
      });

      let chosenHeaders = null;
      let chosenRows = null;

      if (this.targetTable) {
        const directMatch = multiColCandidates.find((c) => c.tbl === this.targetTable);
        if (directMatch) {
          chosenHeaders = directMatch.headers;
          chosenRows = directMatch.rows;
        }
      }
      if (!chosenHeaders && multiColCandidates.length > 0) {
        chosenHeaders = multiColCandidates[0].headers;
        chosenRows = multiColCandidates[0].rows;
      }

      if (!chosenHeaders && singleColCards.length > 0) {
        const standardHeaders = ["No", "Intitulé", "Observation", "Constat", "Risque", "Recommandation", "Commentaire audité", "Commentaire auditeur", "Plan d'action", "Responsable", "Délai"];
        const assembledRows = [];
        let current = {};
        const flushCurrent = () => {
          if (Object.keys(current).length > 0) {
            assembledRows.push([
              String(assembledRows.length + 1),
              current.intitule || "",
              current.observation || "",
              current.constat || "",
              current.risque || "",
              current.recommandation || "",
              current.commentaire_audite || "",
              current.commentaire_auditeur || "",
              current.plan_action || "",
              current.responsable || "",
              current.delai || "",
            ]);
            current = {};
          }
        };

        singleColCards.forEach(({ header, content }) => {
          const hl = header.toLowerCase();
          let key = null;
          if (hl.includes("intitul") || hl.includes("titre")) key = "intitule";
          else if (hl.includes("observation") || hl.includes("analyse")) key = "observation";
          else if (hl.includes("constat") || hl.includes("anomalie")) key = "constat";
          else if (hl.includes("risque") || hl.includes("incidence")) key = "risque";
          else if (hl.includes("recomm") || hl.includes("préconis")) key = "recommandation";
          else if (hl.includes("auditeur")) key = "commentaire_auditeur";
          else if (hl.includes("audit")) key = "commentaire_audite";
          else if (hl.includes("plan") && hl.includes("action")) key = "plan_action";
          else if (hl.includes("responsable")) key = "responsable";
          else if (hl.includes("délai") || hl.includes("delai")) key = "delai";

          if (key === "intitule" && current.intitule) {
            flushCurrent();
          }
          if (key) {
            current[key] = current[key] ? `${current[key]}\n${content}` : content;
          }
        });
        flushCurrent();

        if (assembledRows.length > 0) {
          chosenHeaders = standardHeaders;
          chosenRows = assembledRows;
        }
      }

      return { headers: chosenHeaders, rows: chosenRows, meta, singleColCards };
    }

    /**
     * Exporter la table active en rapport d'audit structuré (.docx 100% frontend via JSZip)
     * Génère un document Word avec les sections: Observation, Constat, Risque, Recommandation, etc.
     * @param {string} etape - Optionnel: 'synthese_frap', 'rapport_provisoire', 'rapport_final'
     */
    async exportAuditReport(etape = null) {
      try {
        this.showQuickNotification("📋 Export Rapport d'Audit en cours...");

        if (!this.targetTable) {
          this.showAlert("⚠️ Aucune table sélectionnée. Cliquez d'abord sur une table.");
          return;
        }

        const { headers, rows, meta } = this.collectAuditReportContext();
        if (!headers || !rows || rows.length === 0) {
          this.showAlert("⚠️ La table doit contenir au moins un en-tête et une ligne de données.");
          return;
        }

        const resolvedEtape = etape || this.detectAuditStage(headers);
        let reference = meta.reference || null;
        if (!reference) {
          const refRow = rows.find((row) => {
            const firstCell = (row[0] || "").toLowerCase();
            return firstCell.includes("reference") || firstCell.includes("référence") || firstCell.includes("ref");
          });
          if (refRow && refRow[1]) {
            reference = refRow[1];
          }
        }

        if (!window.eauditMissionTemplatesAPI || typeof window.eauditMissionTemplatesAPI.exportAuditReport !== "function") {
          throw new Error("Module d'export Rapport d'Audit frontend non initialisé.");
        }

        const res = await window.eauditMissionTemplatesAPI.exportAuditReport({
          headers,
          rows,
          etape: resolvedEtape,
          reference,
          meta,
        });

        this.showQuickNotification(`✅ Rapport d'audit exporté : ${res.filename} (${res.count} constatation(s))`);
      } catch (error) {
        console.error("Erreur export rapport audit:", error);
        this.showAlert(`❌ Erreur : ${error.message}`);
      }
    }

    /**
     * Détecter l'étape de mission d'audit basée sur les colonnes présentes
     */
    detectAuditStage(headers) {
      const headersLower = headers.map((h) => (h || "").toLowerCase());

      const hasPlanAction = headersLower.some((h) => h.includes("plan") && h.includes("action"));
      const hasResponsable = headersLower.some((h) => h.includes("responsable"));
      const hasDelai = headersLower.some((h) => h.includes("delai") || h.includes("délai") || h.includes("echeance") || h.includes("échéance"));

      if (hasPlanAction || hasResponsable || hasDelai) {
        return "rapport_final";
      }

      const hasCommentaireAudite = headersLower.some((h) => (h.includes("commentaire") && h.includes("audit")) || h.includes("reponse") || h.includes("réponse"));
      if (hasCommentaireAudite) {
        return "rapport_provisoire";
      }

      return "synthese_frap";
    }

    /**
     * Export Rapport Audit via JavaScript frontend (JSZip OOXML)
     */
    async exportAuditReportJS(headers, rows, etape) {
      if (!window.eauditMissionTemplatesAPI || typeof window.eauditMissionTemplatesAPI.exportAuditReport !== "function") {
        this.showAlert("❌ Module d'export Rapport d'Audit frontend non initialisé.");
        return;
      }
      try {
        const res = await window.eauditMissionTemplatesAPI.exportAuditReport({ headers, rows, etape });
        this.showQuickNotification(`✅ Rapport d'audit exporté : ${res.filename} (${res.count} constatation(s))`);
      } catch (error) {
        console.error("Erreur export rapport audit JS:", error);
        this.showAlert(`❌ Erreur : ${error.message}`);
      }
    }

    /**
     * Exporter une FRAP individuelle (100% frontend JavaScript via JSZip OOXML)
     * Collecte toutes les tables FRAP (1 colonne) ou la ligne active dans le contexte
     */
    async exportFrapIndividuelle() {
      try {
        this.showQuickNotification("📝 Export FRAP Individuelle en cours...");

        const tables = this.findRelatedTables();
        if (tables.length === 0) {
          this.showAlert("⚠️ Aucune table trouvée dans le contexte actuel.");
          return;
        }

        const frapTables = [];
        let reference = null;
        let norme = null;
        let methode = null;
        let etape = null;

        tables.forEach((table) => {
          const rows = table.querySelectorAll("tr");
          if (rows.length === 0) return;

          const headerRow = rows[0];
          const headerCells = headerRow.querySelectorAll("th, td");
          if (headerCells.length === 0) return;

          if (headerCells.length === 1) {
            const header = headerCells[0].textContent?.trim() || "";
            let content = "";
            if (rows.length > 1) {
              const contentCells = rows[1].querySelectorAll("td, th");
              if (contentCells.length > 0) {
                content = contentCells[0].innerHTML?.trim() || contentCells[0].textContent?.trim() || "";
                content = content.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, "").trim();
              }
            }
            if (header && content) {
              frapTables.push({ header, content });
            }
          } else if (headerCells.length === 2) {
            const firstHeader = headerCells[0].textContent?.trim().toLowerCase() || "";
            if (firstHeader.includes("rubrique")) {
              for (let i = 1; i < rows.length; i++) {
                const cells = rows[i].querySelectorAll("td, th");
                if (cells.length >= 2) {
                  const rubrique = cells[0].textContent?.trim().toLowerCase() || "";
                  const description = cells[1].textContent?.trim() || "";
                  if (!description) continue;
                  if (rubrique.includes("reference") || rubrique.includes("référence")) reference = description;
                  else if (rubrique.includes("norme")) norme = description;
                  else if (rubrique.includes("methode") || rubrique.includes("méthode")) methode = description;
                  else if (rubrique.includes("etape") || rubrique.includes("étape")) etape = description;
                }
              }
            }
          }
        });

        // Fallback : si aucune table 1-colonne, extraire depuis la table multi-colonnes active (ligne sélectionnée ou 1ère ligne)
        if (frapTables.length === 0 && this.targetTable) {
          const tableData = this.extractTableDataOptimized(this.targetTable);
          if (tableData.length >= 2 && (tableData[0]?.length || 0) >= 2) {
            const hdrs = tableData[0];
            const rowIdx = this.activeCellPosition && this.activeCellPosition.row > 0 && this.activeCellPosition.row < tableData.length ? this.activeCellPosition.row : 1;
            const rowVals = tableData[rowIdx] || tableData[1];
            hdrs.forEach((h, i) => {
              const val = (rowVals[i] || "").trim();
              if (h && val) frapTables.push({ header: h, content: val });
            });
          }
        }

        if (frapTables.length === 0) {
          this.showAlert("⚠️ Aucune donnée FRAP trouvée dans le contexte actuel.");
          return;
        }

        if (!window.eauditMissionTemplatesAPI || typeof window.eauditMissionTemplatesAPI.exportFrapIndividuelle !== "function") {
          throw new Error("Module d'export FRAP frontend non initialisé.");
        }

        const res = await window.eauditMissionTemplatesAPI.exportFrapIndividuelle({
          tables: frapTables,
          reference,
          norme,
          methode,
          etape,
        });

        this.showQuickNotification(`✅ FRAP exportée : ${res.filename} (${res.sectionsCount} section(s))`);
      } catch (error) {
        console.error("Erreur export FRAP:", error);
        this.showAlert(`❌ Erreur : ${error.message}`);
      }
    }

    /**
     * Alias frontend pour compatibilité
     */
    async exportFrapIndividuelleJS(frapTables, reference, norme, methode) {
      if (!window.eauditMissionTemplatesAPI || typeof window.eauditMissionTemplatesAPI.exportFrapIndividuelle !== "function") {
        this.showAlert("❌ Module d'export FRAP frontend non initialisé.");
        return;
      }
      try {
        const res = await window.eauditMissionTemplatesAPI.exportFrapIndividuelle({
          tables: frapTables,
          reference,
          norme,
          methode,
        });
        this.showQuickNotification(`✅ FRAP exportée : ${res.filename} (${res.sectionsCount} section(s))`);
      } catch (error) {
        console.error("Erreur export FRAP JS:", error);
        this.showAlert(`❌ Erreur : ${error.message}`);
      }
    }

    /**
     * Intégration Doc: Collecte les tables, crée un document Word 100% frontend JS et l'intègre dans la div
     * Remplace toutes les tables par un viewer du document avec affichage intégral
     */
    async integrationDoc() {
      try {
        this.showQuickNotification("📄 Intégration Doc en cours...");

        // Chercher toutes les tables dans le contexte de la table active
        let tables = this.findRelatedTables();

        if (tables.length === 0) {
          this.showAlert("⚠️ Aucune table trouvée dans le contexte actuel.");
          return;
        }

        console.log(`📄 Intégration Doc: ${tables.length} tables trouvées dans le contexte`);

        // Trouver le conteneur parent pour l'insertion
        const container = this.targetTable?.closest('div.prose.prose-base.dark\\:prose-invert.max-w-none')
          || this.targetTable?.closest('.chat-message')
          || this.targetTable?.closest('.message-content')
          || document.querySelector('div.prose.prose-base.dark\\:prose-invert.max-w-none')
          || document.querySelector('.chat-messages')
          || tables[0].parentElement;

        // Préparer les données des tables pour le backend avec détection des colonnes de risque
        const tablesData = [];
        tables.forEach(table => {
          const tableData = this.extractTableDataOptimized(table);
          if (tableData.length > 0) {
            const headers = tableData[0] || [];
            const rows = tableData.slice(1);
            tablesData.push({ headers, rows });
          }
        });

        if (tablesData.length === 0) {
          this.showAlert("⚠️ Aucune donnée à intégrer.");
          return;
        }

        const timestamp = new Date().toISOString().slice(0, 19).replace(/[:]/g, "-");
        const filename = `claraverse_integration_${timestamp}.docx`;

        if (!window.eauditMissionTemplatesAPI || typeof window.eauditMissionTemplatesAPI.exportWordTablesDocx !== "function") {
          throw new Error("Module d'export Word frontend non initialisé.");
        }

        const docxResult = await window.eauditMissionTemplatesAPI.exportWordTablesDocx({
          tables: tablesData,
          filename,
          download: false,
        });
        const blob = docxResult.blob;

        // Créer l'URL du blob pour le téléchargement
        const blobUrl = URL.createObjectURL(blob);

        // Créer le conteneur d'intégration avec affichage intégral du document
        const integrationContainer = await this.createDocIntegrationViewFull(blob, blobUrl, filename, tables.length, tablesData);

        // Supprimer toutes les tables existantes
        tables.forEach(table => {
          const wrapper = table.closest('.table-wrapper') || table.closest('.overflow-x-auto') || table;
          wrapper.remove();
        });

        // Ajouter le conteneur d'intégration au début du conteneur principal
        container.insertBefore(integrationContainer, container.firstChild);

        this.showQuickNotification(`✅ Intégration Doc terminée! (${tables.length} tables intégrées)`);
      } catch (error) {
        console.error("Erreur intégration Doc:", error);
        this.showAlert(`❌ Erreur: ${error.message}`);
      }
    }

    /**
     * Créer la vue d'intégration avec affichage intégral du document
     */
    async createDocIntegrationViewFull(blob, blobUrl, filename, tableCount, tablesData) {
      const container = document.createElement('div');
      container.className = 'doc-integration-container-full';
      container.style.cssText = `
        background: white;
        border: 2px solid #800020;
        border-radius: 12px;
        margin: 16px 0;
        box-shadow: 0 4px 20px rgba(128, 0, 32, 0.2);
        overflow: hidden;
      `;

      // Header avec titre et boutons
      const header = document.createElement('div');
      header.style.cssText = `
        background: linear-gradient(135deg, #800020 0%, #600018 100%);
        padding: 16px 24px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 12px;
      `;

      const titleSection = document.createElement('div');
      titleSection.style.cssText = 'display: flex; align-items: center; gap: 12px;';
      titleSection.innerHTML = `
        <span style="font-size: 28px;">📄</span>
        <div>
          <h3 style="margin: 0; color: white; font-size: 16px; font-weight: 600;">Document Word Intégré</h3>
          <p style="margin: 2px 0 0 0; color: rgba(255,255,255,0.8); font-size: 12px;">${filename} • ${tableCount} table(s) • ${this.formatFileSize(blob.size)}</p>
        </div>
      `;
      header.appendChild(titleSection);

      // Boutons d'action
      const actionsHeader = document.createElement('div');
      actionsHeader.style.cssText = 'display: flex; gap: 8px;';

      const downloadBtn = document.createElement('a');
      downloadBtn.href = blobUrl;
      downloadBtn.download = filename;
      downloadBtn.style.cssText = `
        display: inline-flex; align-items: center; gap: 6px;
        background: white; color: #800020;
        padding: 8px 16px; border-radius: 6px;
        text-decoration: none; font-weight: 500; font-size: 13px;
        transition: all 0.2s; cursor: pointer;
      `;
      downloadBtn.innerHTML = '⬇️ Télécharger';
      downloadBtn.onmouseover = () => { downloadBtn.style.background = '#f0f0f0'; };
      downloadBtn.onmouseout = () => { downloadBtn.style.background = 'white'; };
      actionsHeader.appendChild(downloadBtn);

      const restoreBtn = document.createElement('button');
      restoreBtn.style.cssText = `
        display: inline-flex; align-items: center; gap: 6px;
        background: transparent; color: white;
        border: 1px solid rgba(255,255,255,0.5);
        padding: 8px 16px; border-radius: 6px;
        font-weight: 500; font-size: 13px; cursor: pointer;
        transition: all 0.2s;
      `;
      restoreBtn.innerHTML = '🔄 Restaurer tables';
      restoreBtn.onclick = async () => {
        if (await this.askConfirm('Restaurer les tables originales? La page sera rechargée.')) {
          location.reload();
        }
      };
      restoreBtn.onmouseover = () => { restoreBtn.style.background = 'rgba(255,255,255,0.1)'; };
      restoreBtn.onmouseout = () => { restoreBtn.style.background = 'transparent'; };
      actionsHeader.appendChild(restoreBtn);

      header.appendChild(actionsHeader);
      container.appendChild(header);

      // Contenu du document - Affichage intégral des tables avec couleurs
      const contentArea = document.createElement('div');
      contentArea.className = 'doc-content-area';
      contentArea.style.cssText = `
        padding: 24px;
        max-height: 70vh;
        overflow-y: auto;
        background: #fafafa;
      `;

      // Générer le HTML des tables avec les couleurs de risque
      const tablesHtml = this.generateTablesHtmlWithRiskColors(tablesData);
      contentArea.innerHTML = tablesHtml;

      container.appendChild(contentArea);

      return container;
    }

    /**
     * Générer le HTML des tables avec les couleurs de risque appliquées
     */
    generateTablesHtmlWithRiskColors(tablesData) {
      const riskColors = {
        'Faible': { bg: '#28A745', text: '#FFFFFF' },
        'Moyen': { bg: '#FFC107', text: '#000000' },
        'Eleve': { bg: '#DC3545', text: '#FFFFFF' }
      };

      let html = '';

      tablesData.forEach((tableData, tableIndex) => {
        // Détecter les colonnes de risque
        const riskColIndexes = this.findRiskColumnIndexesFromHeaders(tableData.headers);

        html += `
          <div style="margin-bottom: 24px;">
            <h4 style="color: #800020; margin: 0 0 12px 0; font-size: 14px; font-weight: 600;">
              📊 Table ${tableIndex + 1}
            </h4>
            <div style="overflow-x: auto; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1);">
              <table style="width: 100%; border-collapse: collapse; background: white; font-size: 13px;">
                <thead>
                  <tr>
        `;

        // En-têtes
        tableData.headers.forEach(header => {
          html += `
            <th style="
              background: #800020;
              color: white;
              padding: 12px 16px;
              text-align: left;
              font-weight: 600;
              border: 1px solid #600018;
              white-space: nowrap;
            ">${this.escapeHtml(header)}</th>
          `;
        });

        html += `
                  </tr>
                </thead>
                <tbody>
        `;

        // Lignes de données
        tableData.rows.forEach((row, rowIndex) => {
          html += `<tr style="background: ${rowIndex % 2 === 0 ? '#ffffff' : '#f8f9fa'};">`;

          row.forEach((cell, colIndex) => {
            const isRiskCol = riskColIndexes.probabilite === colIndex ||
              riskColIndexes.impact === colIndex ||
              riskColIndexes.criticite === colIndex;

            let cellStyle = `
              padding: 10px 16px;
              border: 1px solid #e0e0e0;
              text-align: left;
            `;

            // Appliquer les couleurs de risque si applicable
            if (isRiskCol && cell) {
              const riskLevel = this.normalizeRiskValue(cell);
              if (riskLevel && riskColors[riskLevel]) {
                cellStyle += `
                  background: ${riskColors[riskLevel].bg} !important;
                  color: ${riskColors[riskLevel].text} !important;
                  font-weight: bold;
                  text-align: center;
                `;
              }
            }

            html += `<td style="${cellStyle}">${this.escapeHtml(cell || '')}</td>`;
          });

          html += `</tr>`;
        });

        html += `
                </tbody>
              </table>
            </div>
          </div>
        `;
      });

      return html;
    }

    /**
     * Trouver les index des colonnes de risque à partir des en-têtes
     */
    findRiskColumnIndexesFromHeaders(headers) {
      const patterns = this.getRiskColumnPatterns();
      const indexes = { probabilite: -1, impact: -1, criticite: -1 };

      headers.forEach((header, idx) => {
        if (!header) return;
        const h = String(header).toLowerCase().trim();
        if (patterns.probabilite.test(h)) indexes.probabilite = idx;
        if (patterns.impact.test(h)) indexes.impact = idx;
        if (patterns.criticite.test(h)) indexes.criticite = idx;
      });

      return indexes;
    }

    /**
     * Échapper les caractères HTML
     */
    escapeHtml(text) {
      const div = document.createElement('div');
      div.textContent = text;
      return div.innerHTML;
    }

    /**
     * Créer la vue d'intégration du document Word
     * @param {string} blobUrl - URL du blob du document
     * @param {string} filename - Nom du fichier
     * @param {number} tableCount - Nombre de tables intégrées
     * @param {number} fileSize - Taille du fichier en bytes
     * @returns {HTMLElement} Conteneur d'intégration
     */
    createDocIntegrationView(blobUrl, filename, tableCount, fileSize) {
      const container = document.createElement('div');
      container.className = 'doc-integration-container';
      container.style.cssText = `
        background: linear-gradient(135deg, #f8f9fa 0%, #e9ecef 100%);
        border: 2px solid #800020;
        border-radius: 12px;
        padding: 24px;
        margin: 16px 0;
        box-shadow: 0 4px 12px rgba(128, 0, 32, 0.15);
      `;

      // Icône et titre
      const header = document.createElement('div');
      header.style.cssText = 'display: flex; align-items: center; gap: 12px; margin-bottom: 16px;';
      header.innerHTML = `
        <div style="
          width: 48px; height: 48px; 
          background: #800020; 
          border-radius: 8px; 
          display: flex; align-items: center; justify-content: center;
          font-size: 24px;
        ">📄</div>
        <div>
          <h3 style="margin: 0; color: #800020; font-size: 18px; font-weight: 600;">Document Word Intégré</h3>
          <p style="margin: 4px 0 0 0; color: #666; font-size: 14px;">${filename}</p>
        </div>
      `;
      container.appendChild(header);

      // Informations
      const info = document.createElement('div');
      info.style.cssText = `
        background: white;
        border-radius: 8px;
        padding: 12px 16px;
        margin-bottom: 16px;
        display: flex;
        gap: 24px;
        flex-wrap: wrap;
      `;
      info.innerHTML = `
        <div style="display: flex; align-items: center; gap: 8px;">
          <span style="color: #800020; font-weight: 500;">📊 Tables:</span>
          <span style="color: #333;">${tableCount}</span>
        </div>
        <div style="display: flex; align-items: center; gap: 8px;">
          <span style="color: #800020; font-weight: 500;">📁 Taille:</span>
          <span style="color: #333;">${this.formatFileSize(fileSize)}</span>
        </div>
        <div style="display: flex; align-items: center; gap: 8px;">
          <span style="color: #800020; font-weight: 500;">🕐 Créé:</span>
          <span style="color: #333;">${new Date().toLocaleString('fr-FR')}</span>
        </div>
      `;
      container.appendChild(info);

      // Boutons d'action
      const actions = document.createElement('div');
      actions.style.cssText = 'display: flex; gap: 12px; flex-wrap: wrap;';

      // Bouton télécharger
      const downloadBtn = document.createElement('a');
      downloadBtn.href = blobUrl;
      downloadBtn.download = filename;
      downloadBtn.style.cssText = `
        display: inline-flex; align-items: center; gap: 8px;
        background: #800020; color: white;
        padding: 10px 20px; border-radius: 6px;
        text-decoration: none; font-weight: 500;
        transition: background 0.2s;
        cursor: pointer;
      `;
      downloadBtn.innerHTML = '⬇️ Télécharger le document';
      downloadBtn.onmouseover = () => downloadBtn.style.background = '#600018';
      downloadBtn.onmouseout = () => downloadBtn.style.background = '#800020';
      actions.appendChild(downloadBtn);

      // Bouton restaurer les tables
      const restoreBtn = document.createElement('button');
      restoreBtn.style.cssText = `
        display: inline-flex; align-items: center; gap: 8px;
        background: white; color: #800020;
        border: 2px solid #800020;
        padding: 10px 20px; border-radius: 6px;
        font-weight: 500; cursor: pointer;
        transition: all 0.2s;
      `;
      restoreBtn.innerHTML = '🔄 Restaurer les tables';
      restoreBtn.onclick = async () => {
        // Recharger la page pour restaurer les tables depuis la sauvegarde
        if (await this.askConfirm('Voulez-vous restaurer les tables originales? La page sera rechargée.')) {
          location.reload();
        }
      };
      restoreBtn.onmouseover = () => {
        restoreBtn.style.background = '#800020';
        restoreBtn.style.color = 'white';
      };
      restoreBtn.onmouseout = () => {
        restoreBtn.style.background = 'white';
        restoreBtn.style.color = '#800020';
      };
      actions.appendChild(restoreBtn);

      container.appendChild(actions);

      return container;
    }

    /**
     * Formater la taille d'un fichier en format lisible
     * @param {number} bytes - Taille en bytes
     * @returns {string} Taille formatée
     */
    formatFileSize(bytes) {
      if (bytes < 1024) return bytes + ' B';
      if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
      return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
    }

    /**
     * Trouver toutes les tables dans la page avec plusieurs stratégies
     * @returns {NodeList|Array} Liste des tables trouvées
     */
    findAllTables() {
      // Stratégie 1: Chercher dans les conteneurs connus
      const selectors = [
        'div.prose.prose-base.dark\\:prose-invert.max-w-none table',
        '.chat-messages table',
        '.message-content table',
        'main table',
        '.overflow-x-auto table',
        '.table-wrapper table',
        '[class*="prose"] table',
        '[class*="chat"] table',
        '[class*="message"] table'
      ];

      for (const selector of selectors) {
        try {
          const tables = document.querySelectorAll(selector);
          if (tables.length > 0) {
            console.log(`✅ Tables trouvées avec: ${selector} (${tables.length})`);
            return tables;
          }
        } catch (e) {
          // Sélecteur invalide, continuer
        }
      }

      // Stratégie 2: Chercher toutes les tables visibles dans le document
      const allTables = document.querySelectorAll('table');
      const visibleTables = Array.from(allTables).filter(table => {
        // Exclure les tables cachées ou dans des menus
        const rect = table.getBoundingClientRect();
        const style = window.getComputedStyle(table);
        return rect.width > 0 &&
          rect.height > 0 &&
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          !table.closest('nav') &&
          !table.closest('[role="menu"]');
      });

      if (visibleTables.length > 0) {
        console.log(`✅ Tables visibles trouvées: ${visibleTables.length}`);
        return visibleTables;
      }

      // Stratégie 3: Retourner toutes les tables
      console.log(`📊 Toutes les tables: ${allTables.length}`);
      return allTables;
    }

    /**
     * Trouver les tables liées à la table active (dans le même conteneur/div)
     * @returns {NodeList|Array} Liste des tables dans le contexte (toutes les tables de la div parente)
     */
    findRelatedTables() {
      // Si une table est sélectionnée, chercher TOUTES les tables dans le conteneur parent (div du message)
      if (this.targetTable) {
        // Chercher le conteneur parent le plus large possible (le message complet)
        const container = this.targetTable.closest('div.prose.prose-base.dark\\:prose-invert.max-w-none')
          || this.targetTable.closest('.chat-message')
          || this.targetTable.closest('.message-content')
          || this.targetTable.closest('[class*="message"]')
          || this.targetTable.closest('.overflow-x-auto')?.parentElement?.parentElement
          || this.targetTable.parentElement?.parentElement
          || this.targetTable.parentElement;

        if (container) {
          // Chercher toutes les tables dans ce conteneur
          const relatedTables = container.querySelectorAll('table');
          if (relatedTables.length > 0) {
            console.log(`✅ Toutes les tables de la div trouvées: ${relatedTables.length} tables`);
            return relatedTables;
          }
        }
      }

      // Fallback: utiliser findAllTables si pas de table active
      console.log("⚠️ Pas de table active, recherche globale");
      return this.findAllTables();
    }

    /**
     * Extraire les données d'une table en limitant aux colonnes non vides
     * @param {HTMLElement} table - Table HTML
     * @returns {Array} Données de la table avec colonnes optimisées
     */
    extractTableDataOptimized(table) {
      const rows = table.querySelectorAll('tr');
      if (rows.length === 0) return [];

      // Analyser toutes les lignes pour trouver le nombre de colonnes utiles
      let maxUsefulCols = 0;

      // D'abord, analyser l'en-tête (première ligne)
      const headerRow = rows[0];
      const headerCells = headerRow.querySelectorAll('th, td');

      // Trouver la dernière colonne non vide dans l'en-tête
      for (let i = 0; i < headerCells.length; i++) {
        const cellText = headerCells[i].textContent?.trim() || '';
        if (cellText !== '') {
          maxUsefulCols = i + 1;
        }
      }

      // Si l'en-tête n'a pas de colonnes utiles, analyser toutes les lignes
      if (maxUsefulCols === 0) {
        Array.from(rows).forEach(row => {
          const cells = row.querySelectorAll('th, td');
          for (let i = 0; i < cells.length; i++) {
            const cellText = cells[i].textContent?.trim() || '';
            if (cellText !== '') {
              maxUsefulCols = Math.max(maxUsefulCols, i + 1);
            }
          }
        });
      }

      // Si toujours 0, prendre toutes les colonnes
      if (maxUsefulCols === 0) {
        maxUsefulCols = headerCells.length;
      }

      console.log(`📊 Table: ${maxUsefulCols} colonnes utiles sur ${headerCells.length} total`);

      // Extraire les données en se limitant aux colonnes utiles
      const tableData = [];
      Array.from(rows).forEach(row => {
        const cells = row.querySelectorAll('th, td');
        const rowData = [];

        for (let i = 0; i < maxUsefulCols && i < cells.length; i++) {
          rowData.push(cells[i].textContent?.trim() || '');
        }

        if (rowData.length > 0) {
          tableData.push(rowData);
        }
      });

      return tableData;
    }

    /**
     * Appliquer les styles pour l'export template (multi-tables)
     * @param {Object} ws - Worksheet
     * @param {Array} allData - Toutes les données
     * @param {Array} headerRows - Indices des lignes d'en-tête
     */
    applyTemplateStyles(ws, allData, headerRows) {
      if (!allData || allData.length === 0) return;

      // Trouver le nombre max de colonnes
      let maxCols = 0;
      allData.forEach(row => {
        if (row && row.length > maxCols) maxCols = row.length;
      });

      // Bordure noire fine
      const thinBlackBorder = {
        top: { style: "thin", color: { auto: 1 } },
        bottom: { style: "thin", color: { auto: 1 } },
        left: { style: "thin", color: { auto: 1 } },
        right: { style: "thin", color: { auto: 1 } }
      };

      // Style pour les en-têtes (rouge bordeaux #800020, texte blanc, gras)
      const headerStyle = {
        fill: {
          patternType: "solid",
          fgColor: { rgb: "800020" },
          bgColor: { rgb: "800020" }
        },
        font: {
          color: { rgb: "FFFFFF" },
          bold: true,
          sz: 11,
          name: "Calibri"
        },
        alignment: {
          horizontal: "center",
          vertical: "center",
          wrapText: true
        },
        border: thinBlackBorder
      };

      // Style pour les cellules de données (fond blanc, bordures noires)
      const dataStyle = {
        fill: {
          patternType: "solid",
          fgColor: { rgb: "FFFFFF" },
          bgColor: { rgb: "FFFFFF" }
        },
        font: {
          color: { rgb: "000000" },
          sz: 10,
          name: "Calibri"
        },
        alignment: {
          vertical: "center",
          wrapText: true
        },
        border: thinBlackBorder
      };

      // Couleurs de risque pour Excel (sans le #)
      const riskColors = {
        'Faible': { bg: "28A745", text: "FFFFFF" },  // Vert
        'Moyen': { bg: "FFC107", text: "000000" },   // Jaune
        'Eleve': { bg: "DC3545", text: "FFFFFF" }    // Rouge
      };

      // Détecter les colonnes de risque pour chaque section de table
      const riskColumnsBySection = this.detectRiskColumnsInExportData(allData, headerRows);

      // Parcourir toutes les cellules et appliquer les styles
      for (let row = 0; row < allData.length; row++) {
        // Vérifier si c'est une ligne vide (séparateur)
        if (!allData[row] || allData[row].length === 0) continue;

        const isHeaderRow = headerRows.includes(row);

        // Trouver les colonnes de risque pour cette section
        const sectionRiskCols = this.getRiskColumnsForRow(row, riskColumnsBySection, headerRows);

        for (let col = 0; col < maxCols; col++) {
          const cellRef = XLSX.utils.encode_cell({ r: row, c: col });

          // Créer ou récupérer la cellule
          if (!ws[cellRef]) {
            ws[cellRef] = { v: "", t: "s" };
          }

          // Appliquer le style approprié
          if (isHeaderRow) {
            ws[cellRef].s = headerStyle;
          } else {
            // Vérifier si c'est une cellule de risque
            const cellValue = allData[row][col];
            const isRiskColumn = sectionRiskCols && (
              sectionRiskCols.probabilite === col ||
              sectionRiskCols.impact === col ||
              sectionRiskCols.criticite === col
            );

            if (isRiskColumn && cellValue) {
              const riskLevel = this.normalizeRiskValue(cellValue);
              if (riskLevel && riskColors[riskLevel]) {
                // Appliquer le style de risque
                ws[cellRef].s = {
                  fill: {
                    patternType: "solid",
                    fgColor: { rgb: riskColors[riskLevel].bg },
                    bgColor: { rgb: riskColors[riskLevel].bg }
                  },
                  font: {
                    color: { rgb: riskColors[riskLevel].text },
                    bold: true,
                    sz: 10,
                    name: "Calibri"
                  },
                  alignment: {
                    horizontal: "center",
                    vertical: "center",
                    wrapText: true
                  },
                  border: thinBlackBorder
                };
              } else {
                ws[cellRef].s = dataStyle;
              }
            } else {
              ws[cellRef].s = dataStyle;
            }
          }
        }
      }

      // Définir la plage de la feuille
      ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: allData.length - 1, c: maxCols - 1 } });

      console.log(`✅ Styles template appliqués: ${allData.length} lignes, ${headerRows.length} en-têtes, couleurs risques activées`);
    }

    /**
     * Détecte les colonnes de risque dans les données d'export
     * Retourne un objet avec les index par section de table
     */
    detectRiskColumnsInExportData(allData, headerRows) {
      const patterns = this.getRiskColumnPatterns();
      const sectionRiskCols = {};

      headerRows.forEach((headerRowIndex, sectionIndex) => {
        const headerRow = allData[headerRowIndex];
        if (!headerRow) return;

        const indexes = { probabilite: -1, impact: -1, criticite: -1 };

        headerRow.forEach((header, colIndex) => {
          if (!header) return;
          const h = String(header).toLowerCase().trim();
          if (patterns.probabilite.test(h)) indexes.probabilite = colIndex;
          if (patterns.impact.test(h)) indexes.impact = colIndex;
          if (patterns.criticite.test(h)) indexes.criticite = colIndex;
        });

        sectionRiskCols[headerRowIndex] = indexes;
      });

      return sectionRiskCols;
    }

    /**
     * Trouve les colonnes de risque applicables pour une ligne donnée
     */
    getRiskColumnsForRow(rowIndex, riskColumnsBySection, headerRows) {
      // Trouver la section (en-tête) qui précède cette ligne
      let applicableHeaderRow = -1;
      for (let i = headerRows.length - 1; i >= 0; i--) {
        if (headerRows[i] <= rowIndex) {
          applicableHeaderRow = headerRows[i];
          break;
        }
      }

      return applicableHeaderRow >= 0 ? riskColumnsBySection[applicableHeaderRow] : null;
    }

    /**
     * Charger la bibliothèque SheetJS avec support des styles (xlsx-js-style)
     */
    async ensureSheetJSStyleLoaded() {
      // Vérifier si xlsx-js-style est déjà chargé (il supporte la propriété .s pour les styles)
      if (typeof XLSX !== "undefined" && XLSX.utils && XLSX.utils.book_new) {
        console.log("✅ XLSX déjà disponible");
        return;
      }

      return new Promise((resolve, reject) => {
        // Charger xlsx-js-style qui supporte les styles de cellules
        const script = document.createElement("script");
        script.src = "https://cdn.jsdelivr.net/npm/xlsx-js-style@1.2.0/dist/xlsx.bundle.js";
        script.onload = () => {
          console.log("✅ xlsx-js-style chargé avec succès (support des styles activé)");
          resolve();
        };
        script.onerror = () => {
          console.warn("⚠️ xlsx-js-style non disponible, tentative avec xlsx standard");
          const fallbackScript = document.createElement("script");
          fallbackScript.src = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
          fallbackScript.onload = () => {
            console.log("✅ xlsx standard chargé (styles limités)");
            resolve();
          };
          fallbackScript.onerror = () => reject(new Error("Impossible de charger SheetJS"));
          document.head.appendChild(fallbackScript);
        };
        document.head.appendChild(script);
      });
    }

    /**
     * Appliquer les styles Excel aux cellules
     * - En-têtes: fond rouge bordeaux (#800020), texte blanc, gras
     * - Données: fond blanc, bordures noires
     */
    applyExcelStyles(ws, tableData) {
      if (!tableData || tableData.length === 0) return;

      const numCols = tableData[0].length;
      const numRows = tableData.length;

      // Bordure noire fine
      const thinBlackBorder = {
        top: { style: "thin", color: { auto: 1 } },
        bottom: { style: "thin", color: { auto: 1 } },
        left: { style: "thin", color: { auto: 1 } },
        right: { style: "thin", color: { auto: 1 } }
      };

      // Style pour les en-têtes (rouge bordeaux #800020, texte blanc, gras)
      const headerStyle = {
        fill: {
          patternType: "solid",
          fgColor: { rgb: "800020" },
          bgColor: { rgb: "800020" }
        },
        font: {
          color: { rgb: "FFFFFF" },
          bold: true,
          sz: 11,
          name: "Calibri"
        },
        alignment: {
          horizontal: "center",
          vertical: "center",
          wrapText: true
        },
        border: thinBlackBorder
      };

      // Style pour les cellules de données (fond blanc, bordures noires)
      const dataStyle = {
        fill: {
          patternType: "solid",
          fgColor: { rgb: "FFFFFF" },
          bgColor: { rgb: "FFFFFF" }
        },
        font: {
          color: { rgb: "000000" },
          sz: 10,
          name: "Calibri"
        },
        alignment: {
          vertical: "center",
          wrapText: true
        },
        border: thinBlackBorder
      };

      // Parcourir toutes les cellules et appliquer les styles
      for (let row = 0; row < numRows; row++) {
        for (let col = 0; col < numCols; col++) {
          const cellRef = XLSX.utils.encode_cell({ r: row, c: col });

          // Créer ou récupérer la cellule
          if (!ws[cellRef]) {
            ws[cellRef] = { v: "", t: "s" };
          }

          // Appliquer le style approprié (en-tête ou données)
          ws[cellRef].s = (row === 0) ? headerStyle : dataStyle;
        }
      }

      // Définir la plage de la feuille
      ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: numRows - 1, c: numCols - 1 } });

      // Hauteur des lignes
      ws['!rows'] = [{ hpt: 25 }]; // En-tête plus haute (25 points)

      console.log(`✅ Styles Excel appliqués: ${numRows} lignes, ${numCols} colonnes`);
      console.log(`   - En-têtes: fond bordeaux #800020, texte blanc`);
      console.log(`   - Données: fond blanc, bordures noires`);
    }

    /**
     * Calculer les largeurs de colonnes optimales
     */
    calculateColumnWidths(tableData) {
      if (!tableData || tableData.length === 0) return [];

      const numCols = tableData[0].length;
      const colWidths = [];

      for (let col = 0; col < numCols; col++) {
        let maxWidth = 10; // Largeur minimale

        for (let row = 0; row < tableData.length; row++) {
          const cellValue = tableData[row][col];
          if (cellValue) {
            const cellWidth = String(cellValue).length + 2;
            maxWidth = Math.max(maxWidth, Math.min(cellWidth, 50)); // Max 50 caractères
          }
        }

        colWidths.push({ wch: maxWidth });
      }

      return colWidths;
    }

    /**
     * Importer template Excel - Toutes les tables du premier onglet dans la div active
     * Insère les tables dans le conteneur de la table actuellement sélectionnée
     */
    async importTemplateExcelFirstSheet() {
      try {
        const file = await this.openFileDialog();
        if (!file || !this.validateFile(file)) return;

        this.showQuickNotification("📥 Import template Excel (1er onglet)...");
        await this.ensureSheetJSLoaded();
        const workbook = await this.parseExcelFile(file);

        if (workbook.SheetNames.length === 0) {
          this.showAlert("⚠️ Aucun onglet trouvé dans le fichier.");
          return;
        }

        // Trouver le conteneur actif (div de la table sélectionnée ou conteneur de chat)
        let targetContainer = null;

        if (this.targetTable) {
          // Utiliser le conteneur parent de la table active
          targetContainer = this.targetTable.closest('div.prose.prose-base.dark\\:prose-invert.max-w-none')
            || this.targetTable.closest('.chat-message')
            || this.targetTable.closest('.message-content')
            || this.targetTable.parentElement;
        }

        // Fallback sur le conteneur de chat principal
        if (!targetContainer) {
          targetContainer = document.querySelector('div.prose.prose-base.dark\\:prose-invert.max-w-none')
            || document.querySelector('.chat-messages')
            || document.querySelector('main');
        }

        if (!targetContainer) {
          this.showAlert("⚠️ Aucun conteneur trouvé. Cliquez d'abord sur une table.");
          return;
        }

        // Lire uniquement le premier onglet
        const firstSheetName = workbook.SheetNames[0];
        const ws = workbook.Sheets[firstSheetName];
        const rawData = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "", blankrows: true });

        if (rawData.length === 0) {
          this.showAlert("⚠️ Aucune donnée trouvée dans l'onglet.");
          return;
        }

        // Détecter les tables séparées par des lignes vides
        const tables = this.detectTablesFromRawData(rawData);

        if (tables.length === 0) {
          this.showAlert("⚠️ Aucune table détectée dans le fichier.");
          return;
        }

        console.log(`📊 ${tables.length} table(s) détectée(s) dans l'onglet "${firstSheetName}"`);

        // Point d'insertion : après la table active ou à la fin du conteneur
        let insertionPoint = null;
        if (this.targetTable) {
          const tableWrapper = this.targetTable.closest('.table-wrapper') || this.targetTable.closest('.overflow-x-auto') || this.targetTable;
          insertionPoint = tableWrapper.nextSibling;
        }

        let tablesCreated = 0;

        // Créer une table HTML pour chaque table détectée
        tables.forEach((tableData, tableIndex) => {
          if (tableData.length < 1) return;

          const headers = tableData[0] || [];
          const data = tableData.slice(1);

          // Ignorer les tables sans en-têtes valides
          if (headers.length === 0 || headers.every(h => !h || String(h).trim() === "")) return;

          // Créer le wrapper de table
          const tableWrapper = document.createElement("div");
          tableWrapper.className = "table-wrapper overflow-x-auto";
          tableWrapper.style.cssText = "margin: 16px 0;";

          // Créer la table
          const table = document.createElement("table");
          table.className = "min-w-full border border-gray-200 dark:border-gray-700 rounded-lg imported-template-table";
          table.style.cssText = "border-collapse: collapse; width: 100%;";
          table.dataset.importedFrom = file.name;
          table.dataset.sheetName = firstSheetName;
          table.dataset.tableIndex = tableIndex;

          // En-tête avec style bordeaux
          const thead = document.createElement("thead");
          const headerRow = document.createElement("tr");
          headers.forEach(h => {
            const th = document.createElement("th");
            th.textContent = h !== null && h !== undefined ? String(h) : "";
            th.style.cssText = `
              border: 1px solid #600018;
              padding: 12px 16px;
              background: #800020;
              color: white;
              font-weight: 600;
              text-align: left;
            `;
            headerRow.appendChild(th);
          });
          thead.appendChild(headerRow);
          table.appendChild(thead);

          // Corps avec détection des colonnes de risque
          const tbody = document.createElement("tbody");
          const riskColIndexes = this.findRiskColumnIndexesFromHeaders(headers);

          data.forEach((rowData, rowIndex) => {
            const tr = document.createElement("tr");
            tr.style.background = rowIndex % 2 === 0 ? "#ffffff" : "#f8f9fa";

            for (let i = 0; i < headers.length; i++) {
              const td = document.createElement("td");
              const cellData = rowData[i];
              const cellText = cellData !== undefined && cellData !== null ? String(cellData) : "";
              td.textContent = cellText;

              // Style de base
              td.style.cssText = "border: 1px solid #d1d5db; padding: 8px 12px;";

              // Appliquer les couleurs de risque si applicable
              const isRiskCol = riskColIndexes.probabilite === i ||
                riskColIndexes.impact === i ||
                riskColIndexes.criticite === i;

              if (isRiskCol && cellText) {
                const riskLevel = this.normalizeRiskValue(cellText);
                if (riskLevel) {
                  const colors = this.getRiskColors();
                  if (colors[riskLevel]) {
                    td.style.backgroundColor = colors[riskLevel].bg;
                    td.style.color = colors[riskLevel].text;
                    td.style.fontWeight = "bold";
                    td.style.textAlign = "center";
                  }
                }
              }

              this.makeCellEditable(td);
              tr.appendChild(td);
            }
            tbody.appendChild(tr);
          });
          table.appendChild(tbody);

          tableWrapper.appendChild(table);

          // Insérer au bon endroit
          if (insertionPoint) {
            targetContainer.insertBefore(tableWrapper, insertionPoint);
          } else {
            targetContainer.appendChild(tableWrapper);
          }

          tablesCreated++;
        });

        if (tablesCreated > 0) {
          this.showQuickNotification(`✅ ${tablesCreated} table(s) importée(s) depuis "${firstSheetName}"`);
          this.notifyTableStructureChange("template_first_sheet_imported", {
            filename: file.name,
            sheetName: firstSheetName,
            tablesCount: tablesCreated
          });
          this.syncWithDev();
        } else {
          this.showAlert("⚠️ Aucune table valide détectée dans le fichier.");
        }
      } catch (error) {
        console.error("Erreur import template Excel:", error);
        this.showAlert(`❌ Erreur: ${error.message}`);
      }
    }

    /**
     * Importer template Word - Toutes les tables d'un fichier Word (.docx) dans la div active
     * Utilise mammoth.js pour extraire les tables du document Word
     */
    async importTemplateWord() {
      try {
        const file = await this.openWordFileDialog();
        if (!file) return;

        this.showQuickNotification("📄 Import template Word en cours...");

        // Charger mammoth.js si nécessaire
        await this.ensureMammothLoaded();

        // Lire le fichier Word
        const arrayBuffer = await file.arrayBuffer();

        // Convertir le document Word en HTML avec mammoth
        const result = await mammoth.convertToHtml({ arrayBuffer: arrayBuffer });
        const htmlContent = result.value;

        if (!htmlContent || htmlContent.trim() === '') {
          this.showAlert("⚠️ Le document Word est vide ou ne contient pas de contenu convertible.");
          return;
        }

        console.log("📄 [Import Word] HTML extrait:", htmlContent.substring(0, 500) + "...");

        // Parser le HTML pour extraire les tables
        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlContent, 'text/html');
        const extractedTables = doc.querySelectorAll('table');

        if (extractedTables.length === 0) {
          this.showAlert("⚠️ Aucune table trouvée dans le document Word.");
          return;
        }

        console.log(`📊 [Import Word] ${extractedTables.length} table(s) trouvée(s)`);

        // Trouver le conteneur actif
        let targetContainer = null;

        if (this.targetTable) {
          targetContainer = this.targetTable.closest('div.prose.prose-base.dark\\:prose-invert.max-w-none')
            || this.targetTable.closest('.chat-message')
            || this.targetTable.closest('.message-content')
            || this.targetTable.parentElement;
        }

        if (!targetContainer) {
          targetContainer = document.querySelector('div.prose.prose-base.dark\\:prose-invert.max-w-none')
            || document.querySelector('.chat-messages')
            || document.querySelector('main');
        }

        if (!targetContainer) {
          this.showAlert("⚠️ Aucun conteneur trouvé. Cliquez d'abord sur une table.");
          return;
        }

        // Point d'insertion
        let insertionPoint = null;
        if (this.targetTable) {
          const tableWrapper = this.targetTable.closest('.table-wrapper') || this.targetTable.closest('.overflow-x-auto') || this.targetTable;
          insertionPoint = tableWrapper.nextSibling;
        }

        let tablesCreated = 0;

        // Convertir et insérer chaque table
        extractedTables.forEach((extractedTable, tableIndex) => {
          // Extraire les données de la table
          const tableData = this.extractTableDataFromElement(extractedTable);

          if (tableData.length < 1) return;

          const headers = tableData[0] || [];
          const data = tableData.slice(1);

          // Ignorer les tables sans en-têtes valides
          if (headers.length === 0 || headers.every(h => !h || String(h).trim() === "")) return;

          // Créer le wrapper de table
          const tableWrapper = document.createElement("div");
          tableWrapper.className = "table-wrapper overflow-x-auto";
          tableWrapper.style.cssText = "margin: 16px 0;";

          // Créer la table avec le style ClaraVerse
          const table = document.createElement("table");
          table.className = "min-w-full border border-gray-200 dark:border-gray-700 rounded-lg imported-word-table";
          table.style.cssText = "border-collapse: collapse; width: 100%;";
          table.dataset.importedFrom = file.name;
          table.dataset.tableIndex = tableIndex;

          // En-tête avec style bordeaux
          const thead = document.createElement("thead");
          const headerRow = document.createElement("tr");
          headers.forEach(h => {
            const th = document.createElement("th");
            th.textContent = h !== null && h !== undefined ? String(h) : "";
            th.style.cssText = `
              border: 1px solid #600018;
              padding: 12px 16px;
              background: #800020;
              color: white;
              font-weight: 600;
              text-align: left;
            `;
            headerRow.appendChild(th);
          });
          thead.appendChild(headerRow);
          table.appendChild(thead);

          // Corps avec détection des colonnes de risque
          const tbody = document.createElement("tbody");
          const riskColIndexes = this.findRiskColumnIndexesFromHeaders(headers);

          data.forEach((rowData, rowIndex) => {
            const tr = document.createElement("tr");
            tr.style.background = rowIndex % 2 === 0 ? "#ffffff" : "#f8f9fa";

            for (let i = 0; i < headers.length; i++) {
              const td = document.createElement("td");
              const cellData = rowData[i];
              const cellText = cellData !== undefined && cellData !== null ? String(cellData) : "";
              td.textContent = cellText;

              // Style de base
              td.style.cssText = "border: 1px solid #d1d5db; padding: 8px 12px;";

              // Appliquer les couleurs de risque si applicable
              const isRiskCol = riskColIndexes.probabilite === i ||
                riskColIndexes.impact === i ||
                riskColIndexes.criticite === i;

              if (isRiskCol && cellText) {
                const riskLevel = this.normalizeRiskValue(cellText);
                if (riskLevel) {
                  const colors = this.getRiskColors();
                  if (colors[riskLevel]) {
                    td.style.backgroundColor = colors[riskLevel].bg;
                    td.style.color = colors[riskLevel].text;
                    td.style.fontWeight = "bold";
                    td.style.textAlign = "center";
                  }
                }
              }

              this.makeCellEditable(td);
              tr.appendChild(td);
            }
            tbody.appendChild(tr);
          });
          table.appendChild(tbody);

          tableWrapper.appendChild(table);

          // Insérer au bon endroit
          if (insertionPoint) {
            targetContainer.insertBefore(tableWrapper, insertionPoint);
          } else {
            targetContainer.appendChild(tableWrapper);
          }

          tablesCreated++;
        });

        if (tablesCreated > 0) {
          this.showQuickNotification(`✅ ${tablesCreated} table(s) importée(s) depuis "${file.name}"`);
          this.notifyTableStructureChange("word_template_imported", {
            filename: file.name,
            tablesCount: tablesCreated
          });
          this.syncWithDev();
        } else {
          this.showAlert("⚠️ Aucune table valide détectée dans le document Word.");
        }
      } catch (error) {
        console.error("Erreur import template Word:", error);
        this.showAlert(`❌ Erreur: ${error.message}`);
      }
    }

    /**
     * Extraire les données d'une table HTML (élément DOM)
     */
    extractTableDataFromElement(tableElement) {
      const tableData = [];
      const rows = tableElement.querySelectorAll('tr');

      rows.forEach(row => {
        const rowData = [];
        const cells = row.querySelectorAll('th, td');

        cells.forEach(cell => {
          rowData.push(cell.textContent?.trim() || '');
        });

        if (rowData.length > 0) {
          tableData.push(rowData);
        }
      });

      return tableData;
    }

    /**
     * Ouvrir un dialogue pour sélectionner un fichier Word
     */
    openWordFileDialog() {
      return new Promise(resolve => {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = ".docx,.doc";
        input.style.display = "none";
        input.onchange = (e) => {
          document.body.removeChild(input);
          const file = e.target.files[0];
          if (file) {
            // Vérifier la taille du fichier (max 10 MB)
            if (file.size > 10 * 1024 * 1024) {
              this.showAlert("⚠️ Fichier trop volumineux (max 10 MB).");
              resolve(null);
              return;
            }
            resolve(file);
          } else {
            resolve(null);
          }
        };
        input.oncancel = () => { document.body.removeChild(input); resolve(null); };
        document.body.appendChild(input);
        input.click();
      });
    }

    /**
     * Charger la bibliothèque mammoth.js pour lire les fichiers Word
     * Utilise plusieurs CDN en fallback pour plus de fiabilité
     */
    async ensureMammothLoaded() {
      if (typeof mammoth !== "undefined") {
        console.log("✅ mammoth.js déjà disponible");
        return;
      }

      // Liste des CDN à essayer
      const cdnUrls = [
        "https://cdn.jsdelivr.net/npm/mammoth@1.6.0/mammoth.browser.min.js",
        "https://unpkg.com/mammoth@1.6.0/mammoth.browser.min.js",
        "https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js"
      ];

      // Vérifier si le script est déjà en cours de chargement
      const existingScript = document.querySelector('script[src*="mammoth"]');
      if (existingScript) {
        return new Promise((resolve, reject) => {
          let attempts = 0;
          const checkLib = setInterval(() => {
            attempts++;
            if (typeof mammoth !== "undefined") {
              clearInterval(checkLib);
              console.log("✅ mammoth.js trouvé après attente");
              resolve();
            } else if (attempts > 100) { // 10 secondes max
              clearInterval(checkLib);
              reject(new Error("Timeout: mammoth.js non accessible"));
            }
          }, 100);
        });
      }

      // Essayer chaque CDN jusqu'à ce qu'un fonctionne
      for (let i = 0; i < cdnUrls.length; i++) {
        const url = cdnUrls[i];
        console.log(`📦 [Mammoth] Tentative ${i + 1}/${cdnUrls.length}: ${url}`);

        try {
          await this.loadScriptWithTimeout(url, 15000); // 15 secondes timeout

          // Vérifier que mammoth est disponible
          if (typeof mammoth !== "undefined") {
            console.log(`✅ mammoth.js chargé avec succès depuis ${url}`);
            return;
          }

          // Attendre un peu que la lib s'initialise
          await new Promise(resolve => setTimeout(resolve, 500));

          if (typeof mammoth !== "undefined") {
            console.log(`✅ mammoth.js disponible après initialisation`);
            return;
          }
        } catch (error) {
          console.warn(`⚠️ [Mammoth] Échec CDN ${i + 1}: ${error.message}`);
          // Supprimer le script échoué
          const failedScript = document.querySelector(`script[src="${url}"]`);
          if (failedScript) failedScript.remove();
        }
      }

      throw new Error("Impossible de charger mammoth.js depuis tous les CDN");
    }

    /**
     * Charger un script avec timeout
     */
    loadScriptWithTimeout(url, timeout) {
      return new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = url;

        const timeoutId = setTimeout(() => {
          script.remove();
          reject(new Error(`Timeout après ${timeout}ms`));
        }, timeout);

        script.onload = () => {
          clearTimeout(timeoutId);
          resolve();
        };

        script.onerror = () => {
          clearTimeout(timeoutId);
          reject(new Error("Erreur de chargement du script"));
        };

        document.head.appendChild(script);
      });
    }

    /**
     * Importer Excel intégralement - Tous les onglets dans un menu accordéon
     * Chaque onglet devient une section accordéon contenant toutes ses tables
     */
    async importExcelFullAccordion() {
      try {
        const file = await this.openFileDialog();
        if (!file || !this.validateFile(file)) return;

        this.showQuickNotification("📊 Import Excel intégral en cours...");
        await this.ensureSheetJSLoaded();
        const workbook = await this.parseExcelFile(file);

        if (workbook.SheetNames.length === 0) {
          this.showAlert("⚠️ Aucun onglet trouvé dans le fichier.");
          return;
        }

        console.log(`📊 [Import Excel Full] ${workbook.SheetNames.length} onglet(s) trouvé(s)`);

        // Trouver le conteneur actif
        let targetContainer = null;

        if (this.targetTable) {
          targetContainer = this.targetTable.closest('div.prose.prose-base.dark\\:prose-invert.max-w-none')
            || this.targetTable.closest('.chat-message')
            || this.targetTable.closest('.message-content')
            || this.targetTable.parentElement;
        }

        if (!targetContainer) {
          targetContainer = document.querySelector('div.prose.prose-base.dark\\:prose-invert.max-w-none')
            || document.querySelector('.chat-messages')
            || document.querySelector('main');
        }

        if (!targetContainer) {
          this.showAlert("⚠️ Aucun conteneur trouvé. Cliquez d'abord sur une table.");
          return;
        }

        // Point d'insertion
        let insertionPoint = null;
        if (this.targetTable) {
          const tableWrapper = this.targetTable.closest('.table-wrapper') || this.targetTable.closest('.overflow-x-auto') || this.targetTable;
          insertionPoint = tableWrapper.nextSibling;
        }

        // Créer le conteneur accordéon principal
        const accordionContainer = document.createElement('div');
        accordionContainer.className = 'excel-full-accordion-container';
        accordionContainer.style.cssText = `
          margin: 16px 0;
          border: 2px solid #800020;
          border-radius: 12px;
          overflow: hidden;
          box-shadow: 0 4px 12px rgba(128, 0, 32, 0.15);
        `;

        // Header du conteneur
        const mainHeader = document.createElement('div');
        mainHeader.style.cssText = `
          background: linear-gradient(135deg, #800020 0%, #600018 100%);
          padding: 14px 20px;
          display: flex;
          justify-content: space-between;
          align-items: center;
        `;
        mainHeader.innerHTML = `
          <div style="display: flex; align-items: center; gap: 10px;">
            <span style="font-size: 20px;">📊</span>
            <span style="color: white; font-weight: 600; font-size: 15px;">${file.name}</span>
          </div>
          <span style="color: rgba(255,255,255,0.8); font-size: 13px;">${workbook.SheetNames.length} onglet(s)</span>
        `;
        accordionContainer.appendChild(mainHeader);

        // Conteneur des sections accordéon
        const sectionsContainer = document.createElement('div');
        sectionsContainer.className = 'accordion-sections';
        sectionsContainer.style.cssText = 'background: #fafafa;';

        let totalTablesCreated = 0;

        // Parcourir chaque onglet
        workbook.SheetNames.forEach((sheetName, sheetIndex) => {
          const ws = workbook.Sheets[sheetName];
          const rawData = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "", blankrows: true });

          if (rawData.length === 0) {
            console.log(`⚠️ [Import Excel Full] Onglet "${sheetName}" vide, ignoré`);
            return;
          }

          // Détecter les tables dans cet onglet
          const tables = this.detectTablesFromRawData(rawData);

          if (tables.length === 0) {
            console.log(`⚠️ [Import Excel Full] Aucune table dans l'onglet "${sheetName}"`);
            return;
          }

          console.log(`📋 [Import Excel Full] Onglet "${sheetName}": ${tables.length} table(s)`);

          // Créer la section accordéon pour cet onglet
          const section = this.createAccordionSectionForSheet(sheetName, sheetIndex, tables);
          sectionsContainer.appendChild(section);

          totalTablesCreated += tables.length;
        });

        accordionContainer.appendChild(sectionsContainer);

        // Insérer au bon endroit
        if (insertionPoint) {
          targetContainer.insertBefore(accordionContainer, insertionPoint);
        } else {
          targetContainer.appendChild(accordionContainer);
        }

        if (totalTablesCreated > 0) {
          this.showQuickNotification(`✅ ${totalTablesCreated} table(s) importée(s) depuis ${workbook.SheetNames.length} onglet(s)`);
          this.notifyTableStructureChange("excel_full_accordion_imported", {
            filename: file.name,
            sheetsCount: workbook.SheetNames.length,
            tablesCount: totalTablesCreated
          });
          this.syncWithDev();
        } else {
          this.showAlert("⚠️ Aucune table valide détectée dans le fichier Excel.");
          accordionContainer.remove();
        }
      } catch (error) {
        console.error("Erreur import Excel intégral:", error);
        this.showAlert(`❌ Erreur: ${error.message}`);
      }
    }

    /**
     * Créer une section accordéon pour un onglet Excel
     */
    createAccordionSectionForSheet(sheetName, sheetIndex, tables) {
      const section = document.createElement('div');
      section.className = 'accordion-sheet-section';
      section.dataset.sheetName = sheetName;

      // Header de la section (cliquable)
      const header = document.createElement('div');
      header.className = 'accordion-sheet-header';
      header.style.cssText = `
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 12px 20px;
        background: white;
        border-bottom: 1px solid #e0e0e0;
        cursor: pointer;
        transition: all 0.2s ease;
        user-select: none;
      `;
      header.innerHTML = `
        <div style="display: flex; align-items: center; gap: 10px;">
          <span class="accordion-arrow" style="font-size: 12px; color: #800020; transition: transform 0.3s ease;">▶</span>
          <span style="font-size: 16px;">📑</span>
          <span style="font-weight: 500; color: #333;">${sheetName}</span>
        </div>
        <span style="font-size: 12px; color: #666; background: #f0f0f0; padding: 4px 10px; border-radius: 12px;">
          ${tables.length} table(s)
        </span>
      `;

      // Effet hover
      header.addEventListener('mouseenter', () => {
        header.style.background = '#f8f8f8';
      });
      header.addEventListener('mouseleave', () => {
        header.style.background = 'white';
      });

      // Contenu de la section (tables)
      const content = document.createElement('div');
      content.className = 'accordion-sheet-content';
      content.style.cssText = `
        max-height: 0;
        overflow: hidden;
        transition: max-height 0.3s ease-out;
        background: #fafafa;
        padding: 0 16px;
      `;

      // Créer les tables pour cet onglet
      tables.forEach((tableData, tableIndex) => {
        if (tableData.length < 1) return;

        const headers = tableData[0] || [];
        const data = tableData.slice(1);

        if (headers.length === 0 || headers.every(h => !h || String(h).trim() === "")) return;

        // Wrapper de table
        const tableWrapper = document.createElement('div');
        tableWrapper.style.cssText = 'margin: 16px 0; overflow-x: auto;';

        // Titre de la table si plusieurs tables
        if (tables.length > 1) {
          const tableTitle = document.createElement('div');
          tableTitle.style.cssText = `
            font-size: 13px;
            color: #666;
            margin-bottom: 8px;
            font-weight: 500;
          `;
          tableTitle.textContent = `📋 Table ${tableIndex + 1}`;
          tableWrapper.appendChild(tableTitle);
        }

        // Créer la table HTML
        const table = document.createElement('table');
        table.className = 'min-w-full border border-gray-200 dark:border-gray-700 rounded-lg imported-excel-full-table';
        table.style.cssText = 'border-collapse: collapse; width: 100%;';
        table.dataset.sheetName = sheetName;
        table.dataset.tableIndex = tableIndex;

        // En-tête avec style bordeaux
        const thead = document.createElement('thead');
        const headerRow = document.createElement('tr');
        headers.forEach(h => {
          const th = document.createElement('th');
          th.textContent = h !== null && h !== undefined ? String(h) : "";
          th.style.cssText = `
            border: 1px solid #600018;
            padding: 10px 14px;
            background: #800020;
            color: white;
            font-weight: 600;
            text-align: left;
            font-size: 13px;
          `;
          headerRow.appendChild(th);
        });
        thead.appendChild(headerRow);
        table.appendChild(thead);

        // Corps avec détection des colonnes de risque
        const tbody = document.createElement('tbody');
        const riskColIndexes = this.findRiskColumnIndexesFromHeaders(headers);

        data.forEach((rowData, rowIndex) => {
          const tr = document.createElement('tr');
          tr.style.background = rowIndex % 2 === 0 ? '#ffffff' : '#f8f9fa';

          for (let i = 0; i < headers.length; i++) {
            const td = document.createElement('td');
            const cellData = rowData[i];
            const cellText = cellData !== undefined && cellData !== null ? String(cellData) : "";
            td.textContent = cellText;

            td.style.cssText = 'border: 1px solid #d1d5db; padding: 8px 12px; font-size: 13px;';

            // Appliquer les couleurs de risque si applicable
            const isRiskCol = riskColIndexes.probabilite === i ||
              riskColIndexes.impact === i ||
              riskColIndexes.criticite === i;

            if (isRiskCol && cellText) {
              const riskLevel = this.normalizeRiskValue(cellText);
              if (riskLevel) {
                const colors = this.getRiskColors();
                if (colors[riskLevel]) {
                  td.style.backgroundColor = colors[riskLevel].bg;
                  td.style.color = colors[riskLevel].text;
                  td.style.fontWeight = 'bold';
                  td.style.textAlign = 'center';
                }
              }
            }

            this.makeCellEditable(td);
            tr.appendChild(td);
          }
          tbody.appendChild(tr);
        });
        table.appendChild(tbody);

        tableWrapper.appendChild(table);
        content.appendChild(tableWrapper);
      });

      // Toggle accordéon
      let isExpanded = false;
      header.addEventListener('click', () => {
        isExpanded = !isExpanded;
        const arrow = header.querySelector('.accordion-arrow');

        if (isExpanded) {
          content.style.maxHeight = content.scrollHeight + 'px';
          content.style.padding = '0 16px 16px 16px';
          arrow.style.transform = 'rotate(90deg)';
          header.style.borderBottom = '1px solid #800020';
        } else {
          content.style.maxHeight = '0';
          content.style.padding = '0 16px';
          arrow.style.transform = 'rotate(0deg)';
          header.style.borderBottom = '1px solid #e0e0e0';
        }
      });

      // Ouvrir automatiquement le premier onglet
      if (sheetIndex === 0) {
        setTimeout(() => {
          header.click();
        }, 100);
      }

      section.appendChild(header);
      section.appendChild(content);

      return section;
    }

    /**
     * Détecter les tables séparées par des lignes vides dans les données brutes
     */
    detectTablesFromRawData(rawData) {
      const tables = [];
      let currentTable = [];

      rawData.forEach((row) => {
        const isEmptyRow = !row || row.length === 0 ||
          row.every(cell => cell === null || cell === undefined || String(cell).trim() === "");

        if (isEmptyRow) {
          if (currentTable.length > 0) {
            tables.push(currentTable);
            currentTable = [];
          }
        } else {
          currentTable.push(row);
        }
      });

      // Ajouter la dernière table si elle existe
      if (currentTable.length > 0) {
        tables.push(currentTable);
      }

      return tables;
    }

    async importExcelTemplate() {
      try {
        const file = await this.openFileDialog();
        if (!file || !this.validateFile(file)) return;
        this.showQuickNotification("📄 Lecture du fichier Excel (premier onglet, multi-tables)...");
        await this.ensureSheetJSLoaded();
        const workbook = await this.parseExcelFile(file);

        if (workbook.SheetNames.length === 0) {
          this.showAlert("⚠️ Aucun onglet trouvé dans le fichier.");
          return;
        }

        // Trouver le conteneur de chat pour insérer les tables
        const chatContainer = document.querySelector('div.prose.prose-base.dark\\:prose-invert.max-w-none')
          || document.querySelector('.chat-messages')
          || document.querySelector('main');

        if (!chatContainer) {
          this.showAlert("⚠️ Conteneur de chat non trouvé.");
          return;
        }

        // Lire uniquement le premier onglet
        const firstSheetName = workbook.SheetNames[0];
        const ws = workbook.Sheets[firstSheetName];
        const rawData = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "", blankrows: true });

        if (rawData.length === 0) {
          this.showAlert("⚠️ Aucune donnée trouvée dans l'onglet.");
          return;
        }

        // Détecter les tables séparées par des lignes vides
        const tables = [];
        let currentTable = [];

        rawData.forEach((row, idx) => {
          const isEmptyRow = !row || row.length === 0 || row.every(cell => cell === null || cell === undefined || String(cell).trim() === "");

          if (isEmptyRow) {
            // Ligne vide = fin de table potentielle
            if (currentTable.length > 0) {
              tables.push(currentTable);
              currentTable = [];
            }
          } else {
            currentTable.push(row);
          }
        });

        // Ajouter la dernière table si elle existe
        if (currentTable.length > 0) {
          tables.push(currentTable);
        }

        if (tables.length === 0) {
          this.showAlert("⚠️ Aucune table détectée.");
          return;
        }

        let tablesCreated = 0;

        // Créer une table HTML pour chaque table détectée
        tables.forEach((tableData, tableIndex) => {
          if (tableData.length < 1) return;

          const headers = tableData[0] || [];
          const data = tableData.slice(1);

          if (headers.length === 0 || headers.every(h => !h || String(h).trim() === "")) return;

          // Créer la table
          const table = document.createElement("table");
          table.className = "min-w-full border border-gray-200 dark:border-gray-700 rounded-lg";
          table.style.cssText = "border-collapse: collapse; width: 100%; margin-bottom: 16px;";

          // En-tête
          const thead = document.createElement("thead");
          const headerRow = document.createElement("tr");
          headers.forEach(h => {
            const th = document.createElement("th");
            th.textContent = h !== null && h !== undefined ? String(h) : "";
            th.style.cssText = "border: 1px solid #d1d5db; padding: 12px 16px; background: #f8f9fa; font-weight: 600;";
            headerRow.appendChild(th);
          });
          thead.appendChild(headerRow);
          table.appendChild(thead);

          // Corps
          const tbody = document.createElement("tbody");
          data.forEach(rowData => {
            const tr = document.createElement("tr");
            for (let i = 0; i < headers.length; i++) {
              const td = document.createElement("td");
              const cellData = rowData[i];
              td.textContent = cellData !== undefined && cellData !== null ? String(cellData) : "";
              td.style.cssText = "border: 1px solid #d1d5db; padding: 8px 12px; background: white;";
              this.makeCellEditable(td);
              tr.appendChild(td);
            }
            tbody.appendChild(tr);
          });
          table.appendChild(tbody);

          // Insérer dans le conteneur
          chatContainer.appendChild(table);
          tablesCreated++;
        });

        if (tablesCreated > 0) {
          this.showQuickNotification(`✅ ${tablesCreated} table(s) importée(s) depuis l'onglet "${firstSheetName}"`);
          this.notifyTableStructureChange("template_imported", { sheetName: firstSheetName, tablesCount: tablesCreated });
          this.syncWithDev();
        } else {
          this.showAlert("⚠️ Aucune table valide détectée.");
        }
      } catch (error) {
        console.error("Erreur import template:", error);
        this.showAlert(`❌ Erreur: ${error.message}`);
      }
    }

    validateFile(file) {
      if (file.size > this.config.maxFileSize) { this.showAlert("⚠️ Fichier trop volumineux."); return false; }
      const ext = "." + file.name.split(".").pop().toLowerCase();
      if (!this.config.supportedFormats.includes(ext)) { this.showAlert("⚠️ Format non supporté."); return false; }
      return true;
    }

    openFileDialog() {
      return new Promise(resolve => {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = this.config.supportedFormats.join(",");
        input.style.display = "none";
        input.onchange = (e) => { document.body.removeChild(input); resolve(e.target.files[0] || null); };
        input.oncancel = () => { document.body.removeChild(input); resolve(null); };
        document.body.appendChild(input);
        input.click();
      });
    }

    async ensureSheetJSLoaded() {
      if (typeof XLSX !== "undefined") return;
      return new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js";
        script.onload = resolve;
        script.onerror = () => reject(new Error("Impossible de charger SheetJS"));
        document.head.appendChild(script);
      });
    }

    async parseExcelFile(file) {
      const arrayBuffer = await file.arrayBuffer();
      return XLSX.read(arrayBuffer, { type: "array", cellDates: true });
    }

    extractExcelData(workbook) {
      const ws = workbook.Sheets[workbook.SheetNames[0]];
      const rawData = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "", blankrows: false });
      if (rawData.length === 0) return { headers: [], data: [] };
      const headers = rawData[0] || [];
      const data = rawData.slice(1).filter(row => row.some(cell => cell !== null && cell !== undefined && String(cell).trim()));
      return { headers, data };
    }

    replaceTableContent(headers, data, isTestMode = false) {
      if (!this.targetTable) return;
      const tableClasses = this.targetTable.className;
      this.targetTable.innerHTML = "";
      if (headers.length > 0) {
        const thead = document.createElement("thead");
        const tr = document.createElement("tr");
        headers.forEach((h, i) => {
          const th = document.createElement("th");
          th.textContent = h || "";
          const isTest = isTestMode && i >= headers.length - 6;
          th.style.cssText = `border: 1px solid #d1d5db; padding: 12px 16px; background: ${isTest ? "linear-gradient(135deg, #f0f8ff, #e3f2fd)" : "#f8f9fa"}; font-weight: 600;`;
          tr.appendChild(th);
        });
        thead.appendChild(tr);
        this.targetTable.appendChild(thead);
      }
      if (data.length > 0) {
        const tbody = document.createElement("tbody");
        data.forEach(rowData => {
          const tr = document.createElement("tr");
          rowData.forEach((cellData, i) => {
            const td = document.createElement("td");
            td.textContent = cellData !== undefined && cellData !== null ? String(cellData) : "";
            const isTest = isTestMode && i >= rowData.length - 6;
            td.style.cssText = `border: 1px solid #d1d5db; padding: 8px 12px; background: ${isTest ? "#fafafa" : "white"};`;
            this.makeCellEditable(td);
            tr.appendChild(td);
          });
          tbody.appendChild(tr);
        });
        this.targetTable.appendChild(tbody);
      }
      this.targetTable.className = tableClasses;
    }

    getTableDataArray() {
      if (!this.targetTable) return null;
      const data = [];
      this.targetTable.querySelectorAll("tr").forEach(row => {
        const rowData = [];
        row.querySelectorAll("td, th").forEach(cell => rowData.push((cell.textContent || "").trim()));
        if (rowData.length > 0) data.push(rowData);
      });
      return data;
    }

    // === PANDAS AGENT ===
    async executePandasAgent() {
      if (!this.targetTable) { this.showAlert("⚠️ Aucune table sélectionnée."); return; }
      try {
        this.showQuickNotification("🐼 Calcul des écarts en cours...");
        const tableId = this.targetTable.dataset.tableId || 'target_table';
        const headers = this.getTableHeaders();
        const rows = this.getDataRows().map(row =>
          Array.from(row.querySelectorAll('td, th')).map(cell => cell.textContent.trim())
        ).filter(r => r.length > 0);

        let targetColumn = null;
        let ecartIdx = -1;
        headers.forEach((h, i) => {
          if (h.toLowerCase() === 'ecart' || h.toLowerCase() === 'écart') {
            targetColumn = h;
            ecartIdx = i;
          }
        });

        let result = null;
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 1500);
          const response = await fetch('http://127.0.0.1:5000/pandas-agent/process-json', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tables: [{ tableId, headers, rows }], targetTableId: tableId, action: 'calculate_ecart', targetColumn }),
            signal: controller.signal
          });
          clearTimeout(timer);
          if (response.ok) result = await response.json();
        } catch (_) {
          // Fallback JS local si backend Python absent
        }

        if (!result || !result.success || !result.rows) {
          if (ecartIdx >= 2) {
            const col1 = ecartIdx - 2;
            const col2 = ecartIdx - 1;
            const computedRows = rows.map(r => {
              const copy = [...r];
              const v1 = this.parseMonetaryValue(copy[col1]);
              const v2 = this.parseMonetaryValue(copy[col2]);
              if (v1 !== null && v2 !== null) {
                copy[ecartIdx] = this.formatMonetaryValue(v1 - v2);
              }
              return copy;
            });
            result = {
              success: true,
              headers,
              rows: computedRows,
              message: "Écarts calculés (mode JS local)",
              calculations: { mode: "local_js", rowsProcessed: computedRows.length }
            };
          } else {
            throw new Error("Colonne 'Ecart' avec au moins 2 colonnes précédentes requise");
          }
        }

        if (result.success && result.rows) {
          const dataRows = this.getDataRows();
          result.rows.forEach((rowData, ri) => {
            if (ri < dataRows.length) {
              const cells = dataRows[ri].querySelectorAll('td');
              rowData.forEach((val, ci) => {
                if (ci < cells.length) {
                  cells[ci].textContent = val;
                  const hdr = (result.headers?.[ci] || headers[ci] || '').toLowerCase();
                  if (hdr === 'ecart' || hdr === 'écart') {
                    const num = this.parseMonetaryValue(String(val));
                    if (num !== null) {
                      cells[ci].style.color = num >= 0 ? 'green' : 'red';
                      cells[ci].style.fontWeight = 'bold';
                    }
                  }
                }
              });
            }
          });
          this.showQuickNotification(`✅ ${result.message}`);
          this.notifyTableStructureChange("pandas_agent_calculation", { calculations: result.calculations });
          this.syncWithDev();
        }
      } catch (error) { this.showAlert(`❌ Erreur Pandas: ${error.message}`); }
    }

    // === LEAD BALANCE ===
    /**
     * Exécute le calcul des Lead Balances en important un fichier Excel.
     * Le fichier Excel doit contenir 2 onglets:
     * - Onglet 1: Balance N (période actuelle)
     * - Onglet 2: Balance N-1 (période précédente)
     * 
     * Colonnes attendues: Numéro, Intitulé, Solde Débit, Solde Crédit
     * Le solde net est calculé: Solde Débit - Solde Crédit
     */
    async executeLeadBalance() {
      if (!this.targetTable) {
        this.showAlert("⚠️ Aucune table sélectionnée. Cliquez d'abord sur une table pour définir où afficher les résultats.");
        return;
      }

      try {
        // Ouvrir le sélecteur de fichier Excel
        const file = await this.openFileDialogForLeadBalance();
        if (!file) {
          console.log("📊 [Lead Balance] Sélection de fichier annulée");
          return;
        }

        // Vérifier l'extension du fichier
        const validExtensions = ['.xlsx', '.xls'];
        const lastDot = file.name.lastIndexOf('.');
        const fileExtension = lastDot >= 0 ? file.name.substring(lastDot).toLowerCase() : '';
        if (!validExtensions.includes(fileExtension)) {
          this.showAlert("⚠️ Format de fichier non supporté. Veuillez sélectionner un fichier Excel (.xlsx ou .xls)");
          return;
        }

        this.showQuickNotification(`📊 Calcul frontend de ${file.name}...`);
        console.log("📊 [Lead Balance JS] Fichier sélectionné:", file.name, file.size, "bytes");

        if (!window.eauditMissionTemplatesAPI || typeof window.eauditMissionTemplatesAPI.processLeadBalanceFile !== "function") {
          throw new Error("Module Lead Balance frontend non initialisé. Veuillez patienter un instant et réessayer.");
        }

        const result = await window.eauditMissionTemplatesAPI.processLeadBalanceFile(file);
        console.log("📊 [Lead Balance JS] Résultat calculé:", result);

        if (result.success && result.html) {
          let persisted = false;
          if (typeof window.eauditMissionTemplatesAPI.saveLeadBalanceState === "function") {
            try {
              persisted = await window.eauditMissionTemplatesAPI.saveLeadBalanceState(
                this.targetTable,
                {
                  fileName: file.name,
                  results: result.results,
                  source: "menu",
                }
              );
            } catch (saveErr) {
              console.warn("⚠️ [Lead Balance JS] Sauvegarde metadata impossible, repli DOM:", saveErr);
            }
          }

          if (persisted) {
            const anchorEl = this.targetTable.closest('[data-eaudit-table="true"]') || this.targetTable;
            const hostParent = anchorEl?.parentElement || anchorEl?.parentNode;
            if (hostParent) {
              hostParent.querySelectorAll('.lead-balance-results').forEach((el) => el.remove());
            }
          } else {
            this.insertLeadBalanceResults(result.html, result.results, file.name);
          }

          this.showQuickNotification(result.message || "✅ Lead Balance calculée avec succès!");
          document.dispatchEvent(new CustomEvent('claraverse:lead-balance:success', {
            detail: {
              filename: file.name,
              timestamp: Date.now(),
              results: result.results
            }
          }));
          this.notifyTableStructureChange("lead_balance_calculated", {
            filename: file.name,
            commonCount: result.results?.totals?.common?.count || 0,
            onlyNCount: result.results?.totals?.only_n?.count || 0,
            onlyN1Count: result.results?.totals?.only_n_1?.count || 0
          });
          if (!persisted) {
            this.syncWithDev();
          }
        } else {
          throw new Error(result.message || "Erreur lors du calcul des Lead Balances");
        }

      } catch (error) {
        console.error("❌ [Lead Balance] Erreur:", error);
        this.showAlert(`❌ Erreur Lead Balance: ${error.message}`);
      }
    }

    /**
     * Ouvre un dialogue de sélection de fichier Excel pour Lead Balance
     */
    openFileDialogForLeadBalance() {
      return new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.xlsx,.xls';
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

    /**
     * Lit un fichier et le convertit en base64
     */
    readFileAsBase64(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const base64 = String(reader.result || '').split(',')[1] || '';
          resolve(base64);
        };
        reader.onerror = () => reject(new Error('Erreur de lecture du fichier'));
        reader.readAsDataURL(file);
      });
    }

    /**
     * Insère les résultats des Lead Balances (accordéons HTML) en dessous de la table active.
     * @param {string} html - Le HTML des accordéons à insérer
     * @param {object} results - Données structurées pour l'export Excel
     * @param {string} filename - Nom du fichier source
     */
    insertLeadBalanceResults(html, results, filename) {
      if (!this.targetTable) return;

      const anchorEl = this.targetTable.closest('[data-eaudit-table="true"]') || this.targetTable;
      const hostParent = anchorEl.parentElement || anchorEl.parentNode;
      if (!hostParent) return;

      // Supprimer les anciens résultats Lead Balance s'ils existent dans ce bloc
      hostParent.querySelectorAll('.lead-balance-results').forEach((el) => el.remove());

      // Créer le conteneur pour les résultats (ignoré par la persistance de tables markdown)
      const container = document.createElement('div');
      container.className = 'lead-balance-results';
      container.setAttribute('data-eaudit-ignore', 'true');
      container.style.cssText = 'margin-top: 20px; padding: 16px; background: #fafafa; border-radius: 8px; border: 1px solid #e0e0e0; color: #1e293b;';

      // Barre d'en-tête avec titre + bouton export Excel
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

      // Ajouter le HTML des accordéons
      const accordionsContainer = document.createElement('div');
      accordionsContainer.innerHTML = html;
      container.appendChild(accordionsContainer);

      // Insérer après le wrapper AIONUI de la table
      hostParent.insertBefore(container, anchorEl.nextSibling);

      if (results && window.eauditMissionTemplatesAPI && typeof window.eauditMissionTemplatesAPI.registerLeadBalanceContext === 'function') {
        window.eauditMissionTemplatesAPI.registerLeadBalanceContext(container, results, filename || 'lead_balance');
      }

      console.log("✅ [Lead Balance JS] Résultats insérés sous la table");
    }

    // === EXPORTS LEAD BALANCE & LEAD SHEET ===

    /**
     * Exporte toutes les sections de la Lead Balance générée dans un seul fichier Excel
     * avec un onglet par section (chaque onglet porte le nom de la section).
     */
    async exportLeadBalanceIntegrale() {
      try {
        if (!window.eauditMissionTemplatesAPI || typeof window.eauditMissionTemplatesAPI.exportLeadBalanceIntegrale !== "function") {
          this.showAlert("❌ Module d'export Lead Balance frontend non initialisé.");
          return;
        }
        this.showQuickNotification("📊 Préparation de l'export Lead balance intégrale...");
        const res = await window.eauditMissionTemplatesAPI.exportLeadBalanceIntegrale(this.targetTable);
        this.showQuickNotification(`✅ Lead balance intégrale exportée (${res.sheetCount} onglets) : ${res.filename}`);
      } catch (error) {
        console.error("❌ [Export Lead balance integrale] Erreur:", error);
        this.showAlert(`❌ Erreur export Lead balance intégrale : ${error.message}`);
      }
    }

    /**
     * Exporte toutes les sections de la Lead Balance générée dans des fichiers Excel séparés
     * (un fichier et un onglet portant le nom de la section pour chaque section).
     */
    async exportLeadSheetIntegrale() {
      try {
        if (!window.eauditMissionTemplatesAPI || typeof window.eauditMissionTemplatesAPI.exportLeadSheetIntegrale !== "function") {
          this.showAlert("❌ Module d'export Lead Sheet frontend non initialisé.");
          return;
        }
        const ctx = window.eauditMissionTemplatesAPI.getLeadBalanceExportContext(this.targetTable, { includeCommonSummary: false });
        if (!ctx || !ctx.sections || ctx.sections.length === 0) {
          this.showAlert("⚠️ Aucune section de Lead balance générée détectée. Importez d'abord une balance Excel.");
          return;
        }
        this.showQuickNotification(`📂 Export de ${ctx.sections.length} fichiers Lead sheet en cours...`);
        const res = await window.eauditMissionTemplatesAPI.exportLeadSheetIntegrale(this.targetTable, (idx, total, sectionName) => {
          if (idx === total || idx % 5 === 1) {
            this.showQuickNotification(`📂 Export Lead sheet (${idx}/${total}) : ${sectionName}`);
          }
        });
        this.showQuickNotification(`✅ ${res.fileCount} fichiers Lead sheet exportés avec succès !`);
      } catch (error) {
        console.error("❌ [Export Lead sheet integrale] Erreur:", error);
        this.showAlert(`❌ Erreur export Lead sheet intégrale : ${error.message}`);
      }
    }

    /**
     * Exporte uniquement les tables liées à une seule section dans un fichier Excel
     * dont le nom de fichier et le nom d'onglet portent le nom de la section.
     */
    async exportLeadSheet() {
      try {
        if (!window.eauditMissionTemplatesAPI || typeof window.eauditMissionTemplatesAPI.getLeadBalanceExportContext !== "function") {
          this.showAlert("❌ Module d'export Lead Sheet frontend non initialisé.");
          return;
        }
        const ctx = window.eauditMissionTemplatesAPI.getLeadBalanceExportContext(this.targetTable, { includeCommonSummary: true });
        if (!ctx || !ctx.sections || ctx.sections.length === 0) {
          this.showAlert("⚠️ Aucune section de Lead balance générée détectée. Importez d'abord une balance Excel.");
          return;
        }

        let selectedSectionId = ctx.activeSectionId;
        if (!selectedSectionId && ctx.activeSectionName) {
          const found = ctx.sections.find((s) => s.name.toLowerCase() === ctx.activeSectionName.toLowerCase());
          if (found) selectedSectionId = found.id;
        }

        if (!selectedSectionId) {
          selectedSectionId = await this.askLeadSectionPicker(ctx.sections);
          if (!selectedSectionId) {
            return;
          }
        }

        this.showQuickNotification("📄 Export de la Lead sheet en cours...");
        const res = await window.eauditMissionTemplatesAPI.exportSingleLeadSheet(this.targetTable, selectedSectionId);
        this.showQuickNotification(`✅ Lead sheet "${res.sheetName}" exportée : ${res.filename}`);
      } catch (error) {
        console.error("❌ [Export Lead sheet] Erreur:", error);
        this.showAlert(`❌ Erreur export Lead sheet : ${error.message}`);
      }
    }

    askLeadSectionPicker(sections) {
      return new Promise((resolve) => {
        const overlay = document.createElement("div");
        overlay.className = "eaudit-modal-overlay";
        overlay.style.cssText = "position: fixed; inset: 0; background: rgba(0,0,0,0.5); z-index: 26000; display: flex; align-items: center; justify-content: center; padding: 16px;";

        const box = document.createElement("div");
        box.style.cssText = "background: #ffffff; color: #111827; border-radius: 14px; max-width: 480px; width: 100%; max-height: 80vh; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 24px 60px rgba(0,0,0,0.3); font-family: inherit; border: 1px solid #e5e7eb;";

        const header = document.createElement("div");
        header.style.cssText = "padding: 14px 18px; background: #6b1102; color: #ffffff; display: flex; align-items: center; justify-content: space-between;";
        header.innerHTML = `<span style="font-weight: 700; font-size: 14px;">📄 Sélectionner une section Lead sheet</span><button type="button" data-action="close" style="background:none;border:none;color:#fff;font-size:20px;cursor:pointer;line-height:1;">×</button>`;
        box.appendChild(header);

        const body = document.createElement("div");
        body.style.cssText = "padding: 12px 14px; overflow-y: auto; display: flex; flex-direction: column; gap: 6px;";

        const hint = document.createElement("div");
        hint.textContent = "Choisissez la section à exporter en fichier Excel (.xlsx) :";
        hint.style.cssText = "font-size: 12.5px; color: #4b5563; margin-bottom: 4px;";
        body.appendChild(hint);

        const cleanup = (val) => {
          overlay.remove();
          resolve(val);
        };

        sections.forEach((sec) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.style.cssText = "width: 100%; text-align: left; padding: 9px 12px; border-radius: 8px; border: 1px solid #e5e7eb; background: #f9fafb; color: #111827; cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 10px; transition: background 0.15s;";
          btn.innerHTML = `
            <span style="display:flex;flex-direction:column;gap:2px;">
              <span style="font-weight:600;font-size:13px;">${this.escapeHtml(sec.name)}</span>
              <span style="font-size:11px;color:#6b7280;">${this.escapeHtml(sec.category || "Lead Balance")}</span>
            </span>
            <span style="font-size:11px;font-weight:600;color:#6b1102;background:#fee2e2;padding:2px 8px;border-radius:6px;white-space:nowrap;">${sec.accountCount} comptes</span>
          `;
          btn.addEventListener("mouseenter", () => { btn.style.background = "#fef2f2"; btn.style.borderColor = "#fca5a5"; });
          btn.addEventListener("mouseleave", () => { btn.style.background = "#f9fafb"; btn.style.borderColor = "#e5e7eb"; });
          btn.addEventListener("click", () => cleanup(sec.id));
          body.appendChild(btn);
        });

        box.appendChild(body);

        const footer = document.createElement("div");
        footer.style.cssText = "padding: 10px 16px; border-top: 1px solid #e5e7eb; display: flex; justify-content: flex-end; background: #f9fafb;";
        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.textContent = "Annuler";
        cancelBtn.style.cssText = "padding: 6px 14px; border-radius: 8px; border: 1px solid #d1d5db; background: #ffffff; color: #374151; font-size: 12.5px; cursor: pointer;";
        cancelBtn.addEventListener("click", () => cleanup(null));
        footer.appendChild(cancelBtn);
        box.appendChild(footer);

        overlay.appendChild(box);
        document.body.appendChild(overlay);

        header.querySelector('[data-action="close"]').addEventListener("click", () => cleanup(null));
        overlay.addEventListener("click", (ev) => { if (ev.target === overlay) cleanup(null); });
      });
    }

    // === ÉTATS FINANCIERS SYSCOHADA ===

    /**
     * Calcule les États Financiers SYSCOHADA à partir de la table active (Balance)
     * La table doit contenir les colonnes: Numéro, Intitulé, Débit, Crédit, Solde Débit, Solde Crédit
     */
    async executeEtatsFinanciers() {
      if (!this.targetTable) {
        this.showAlert("⚠️ Aucune table sélectionnée. Cliquez d'abord sur une table contenant une Balance.");
        return;
      }

      try {
        this.showQuickNotification("📊 Calcul des États Financiers en cours...");
        console.log("📈 [États Financiers] Début du calcul");

        // Extraire les données de la table
        const tableData = this.extractTableDataForEtatsFinanciers();
        if (!tableData) {
          this.showAlert("⚠️ Impossible d'extraire les données de la table. Vérifiez que c'est une Balance valide.");
          return;
        }

        console.log("📈 [États Financiers] Données extraites:", tableData.headers, tableData.rows.length, "lignes");

        // Envoyer vers le backend Python
        const response = await fetch('http://127.0.0.1:5000/etats-financiers/calculate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            balance: tableData,
            exercice_n: "N",
            exercice_n1: "N-1"
          })
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(errorData.detail || `Erreur HTTP ${response.status}`);
        }

        const result = await response.json();
        console.log("📈 [États Financiers] Résultat reçu:", result);

        if (result.success) {
          // Afficher les résultats en accordéon sous la table
          this.insertEtatsFinanciersResults(result);
          this.showQuickNotification("✅ États Financiers calculés avec succès!");
          this.notifyTableStructureChange("etats_financiers_calculated", {});
          this.syncWithDev();
        } else {
          throw new Error(result.message || "Erreur lors du calcul des États Financiers");
        }

      } catch (error) {
        console.error("❌ [États Financiers] Erreur:", error);
        this.showAlert(`❌ Erreur États Financiers: ${error.message}`);
      }
    }

    /**
     * Extrait les données de la table pour les États Financiers
     */
    extractTableDataForEtatsFinanciers() {
      if (!this.targetTable) return null;

      const headers = [];
      const rows = [];

      // Extraire les en-têtes
      const headerCells = this.targetTable.querySelectorAll('thead th, thead td, tr:first-child th, tr:first-child td');
      headerCells.forEach(cell => headers.push(cell.textContent.trim()));

      if (headers.length === 0) return null;

      // Extraire les lignes de données
      const tbody = this.targetTable.querySelector('tbody');
      const dataRows = tbody ? tbody.querySelectorAll('tr') : this.targetTable.querySelectorAll('tr:not(:first-child)');

      dataRows.forEach(row => {
        const cells = row.querySelectorAll('td');
        if (cells.length > 0) {
          const rowData = [];
          cells.forEach(cell => rowData.push(cell.textContent.trim()));
          if (rowData.some(cell => cell !== '')) {
            rows.push(rowData);
          }
        }
      });

      return { headers, rows };
    }

    /**
     * Importe une Balance depuis un fichier Excel pour calculer les États Financiers
     */
    async importBalanceExcel() {
      try {
        const file = await this.openFileDialogForLeadBalance();
        if (!file) return;

        this.showQuickNotification(`📊 Import de ${file.name}...`);
        console.log("📈 [États Financiers] Import fichier:", file.name);

        const fileBase64 = await this.readFileAsBase64(file);

        // Envoyer directement vers l'endpoint États Financiers
        const response = await fetch('http://127.0.0.1:5000/etats-financiers/calculate-excel', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            file_base64: fileBase64,
            filename: file.name,
            exercice_n: "N",
            exercice_n1: "N-1"
          })
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          throw new Error(errorData.detail || `Erreur HTTP ${response.status}`);
        }

        const result = await response.json();
        console.log("📈 [États Financiers] Résultat:", result);

        if (result.success) {
          this.insertEtatsFinanciersResults(result);
          this.showQuickNotification("✅ États Financiers importés et calculés!");
          this.notifyTableStructureChange("etats_financiers_imported", { filename: file.name });
        } else {
          throw new Error(result.message || "Erreur lors du calcul");
        }

      } catch (error) {
        console.error("❌ [Import Balance] Erreur:", error);
        this.showAlert(`❌ Erreur import: ${error.message}`);
      }
    }

    /**
     * Affiche uniquement le Bilan
     */
    showBilan() {
      const container = document.querySelector('.etats-financiers-results');
      if (!container) {
        this.showAlert("⚠️ Calculez d'abord les États Financiers");
        return;
      }
      // Toggle visibility
      const bilanSections = container.querySelectorAll('[data-ef-type="bilan"]');
      bilanSections.forEach(s => s.style.display = s.style.display === 'none' ? 'block' : 'none');
    }

    /**
     * Affiche uniquement le Compte de Résultat
     */
    showCompteResultat() {
      const container = document.querySelector('.etats-financiers-results');
      if (!container) {
        this.showAlert("⚠️ Calculez d'abord les États Financiers");
        return;
      }
      const crSections = container.querySelectorAll('[data-ef-type="compte-resultat"]');
      crSections.forEach(s => s.style.display = s.style.display === 'none' ? 'block' : 'none');
    }

    /**
     * Insère les résultats des États Financiers en accordéon sous la table
     */
    insertEtatsFinanciersResults(result) {
      // Supprimer les anciens résultats
      const existing = document.querySelector('.etats-financiers-results');
      if (existing) existing.remove();

      const container = document.createElement('div');
      container.className = 'etats-financiers-results';
      container.style.cssText = 'margin-top: 20px; padding: 16px; background: linear-gradient(135deg, #f8f9fa, #e9ecef); border-radius: 12px; border: 2px solid #dee2e6;';

      // Titre principal
      const title = document.createElement('h2');
      title.innerHTML = '📈 <strong>États Financiers SYSCOHADA Révisé</strong>';
      title.style.cssText = 'margin: 0 0 20px 0; color: #2c3e50; font-size: 20px; text-align: center; padding-bottom: 10px; border-bottom: 2px solid #3498db;';
      container.appendChild(title);

      // Créer les accordéons
      const accordionsHTML = this.buildEtatsFinanciersAccordions(result);
      const accordionsDiv = document.createElement('div');
      accordionsDiv.innerHTML = accordionsHTML;
      container.appendChild(accordionsDiv);

      // Insérer après la table ou à la fin du chat
      if (this.targetTable && this.targetTable.parentNode) {
        this.targetTable.parentNode.insertBefore(container, this.targetTable.nextSibling);
      } else {
        const chatContainer = document.querySelector('.prose, [class*="chat"], [class*="message"]');
        if (chatContainer) chatContainer.appendChild(container);
        else document.body.appendChild(container);
      }

      // Activer les accordéons
      this.setupEtatsFinanciersAccordions(container);
      console.log("✅ [États Financiers] Résultats affichés");
    }

    /**
     * Construit le HTML des accordéons pour les États Financiers
     */
    buildEtatsFinanciersAccordions(result) {
      const formatMontant = (val) => new Intl.NumberFormat('fr-FR').format(Math.round(val || 0));

      let html = '';

      // BILAN ACTIF
      if (result.bilan_actif) {
        html += this.buildAccordionSection('bilan', 'BILAN ACTIF', '🏦', result.bilan_actif, result.exercice_n, result.exercice_n1, formatMontant, '#27ae60');
      }

      // BILAN PASSIF
      if (result.bilan_passif) {
        html += this.buildAccordionSection('bilan', 'BILAN PASSIF', '💰', result.bilan_passif, result.exercice_n, result.exercice_n1, formatMontant, '#2980b9');
      }

      // COMPTE DE RÉSULTAT
      if (result.compte_resultat) {
        html += this.buildCompteResultatAccordion(result.compte_resultat, result.exercice_n, result.exercice_n1, formatMontant);
      }

      return html;
    }

    buildAccordionSection(type, titre, icon, data, exN, exN1, formatMontant, color) {
      let tableRows = '';
      data.rubriques.forEach(r => {
        tableRows += `<tr>
          <td style="padding: 8px; border-bottom: 1px solid #ddd;">${r.code}</td>
          <td style="padding: 8px; border-bottom: 1px solid #ddd;">${r.libelle}</td>
          <td style="padding: 8px; border-bottom: 1px solid #ddd; text-align: right; font-weight: 500;">${formatMontant(r.montant_n)}</td>
          <td style="padding: 8px; border-bottom: 1px solid #ddd; text-align: right; color: #666;">${formatMontant(r.montant_n1)}</td>
        </tr>`;
      });

      return `
        <div class="ef-accordion" data-ef-type="${type}" style="margin-bottom: 12px; border-radius: 8px; overflow: hidden; border: 1px solid #ddd;">
          <div class="ef-accordion-header" style="background: ${color}; color: white; padding: 14px 18px; cursor: pointer; display: flex; justify-content: space-between; align-items: center;">
            <span style="font-weight: 600;">${icon} ${titre}</span>
            <span class="ef-arrow" style="transition: transform 0.3s;">▼</span>
          </div>
          <div class="ef-accordion-content" style="max-height: 0; overflow: hidden; transition: max-height 0.3s ease-out; background: white;">
            <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
              <thead>
                <tr style="background: #f8f9fa;">
                  <th style="padding: 10px; text-align: left; border-bottom: 2px solid ${color};">Code</th>
                  <th style="padding: 10px; text-align: left; border-bottom: 2px solid ${color};">Libellé</th>
                  <th style="padding: 10px; text-align: right; border-bottom: 2px solid ${color};">${exN}</th>
                  <th style="padding: 10px; text-align: right; border-bottom: 2px solid ${color};">${exN1}</th>
                </tr>
              </thead>
              <tbody>${tableRows}</tbody>
              <tfoot>
                <tr style="background: ${color}15; font-weight: bold;">
                  <td colspan="2" style="padding: 10px;">TOTAL</td>
                  <td style="padding: 10px; text-align: right;">${formatMontant(data.total.n)}</td>
                  <td style="padding: 10px; text-align: right;">${formatMontant(data.total.n1)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>`;
    }

    buildCompteResultatAccordion(cr, exN, exN1, formatMontant) {
      let produitsRows = '', chargesRows = '';

      cr.produits.rubriques.forEach(r => {
        produitsRows += `<tr>
          <td style="padding: 8px; border-bottom: 1px solid #ddd;">${r.code}</td>
          <td style="padding: 8px; border-bottom: 1px solid #ddd;">${r.libelle}</td>
          <td style="padding: 8px; border-bottom: 1px solid #ddd; text-align: right; color: #27ae60;">${formatMontant(r.montant_n)}</td>
          <td style="padding: 8px; border-bottom: 1px solid #ddd; text-align: right; color: #666;">${formatMontant(r.montant_n1)}</td>
        </tr>`;
      });

      cr.charges.rubriques.forEach(r => {
        chargesRows += `<tr>
          <td style="padding: 8px; border-bottom: 1px solid #ddd;">${r.code}</td>
          <td style="padding: 8px; border-bottom: 1px solid #ddd;">${r.libelle}</td>
          <td style="padding: 8px; border-bottom: 1px solid #ddd; text-align: right; color: #e74c3c;">${formatMontant(r.montant_n)}</td>
          <td style="padding: 8px; border-bottom: 1px solid #ddd; text-align: right; color: #666;">${formatMontant(r.montant_n1)}</td>
        </tr>`;
      });

      const resultatColor = cr.resultat.n >= 0 ? '#27ae60' : '#e74c3c';

      return `
        <div class="ef-accordion" data-ef-type="compte-resultat" style="margin-bottom: 12px; border-radius: 8px; overflow: hidden; border: 1px solid #ddd;">
          <div class="ef-accordion-header" style="background: #8e44ad; color: white; padding: 14px 18px; cursor: pointer; display: flex; justify-content: space-between; align-items: center;">
            <span style="font-weight: 600;">📊 COMPTE DE RÉSULTAT</span>
            <span class="ef-arrow" style="transition: transform 0.3s;">▼</span>
          </div>
          <div class="ef-accordion-content" style="max-height: 0; overflow: hidden; transition: max-height 0.3s ease-out; background: white;">
            <div style="padding: 16px;">
              <h4 style="color: #27ae60; margin: 0 0 10px 0;">📈 PRODUITS</h4>
              <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 20px;">
                <thead><tr style="background: #f8f9fa;">
                  <th style="padding: 8px; text-align: left;">Code</th>
                  <th style="padding: 8px; text-align: left;">Libellé</th>
                  <th style="padding: 8px; text-align: right;">${exN}</th>
                  <th style="padding: 8px; text-align: right;">${exN1}</th>
                </tr></thead>
                <tbody>${produitsRows}</tbody>
                <tfoot><tr style="background: #d5f5e3; font-weight: bold;">
                  <td colspan="2" style="padding: 8px;">Total Produits</td>
                  <td style="padding: 8px; text-align: right;">${formatMontant(cr.produits.total.n)}</td>
                  <td style="padding: 8px; text-align: right;">${formatMontant(cr.produits.total.n1)}</td>
                </tr></tfoot>
              </table>

              <h4 style="color: #e74c3c; margin: 0 0 10px 0;">📉 CHARGES</h4>
              <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 20px;">
                <thead><tr style="background: #f8f9fa;">
                  <th style="padding: 8px; text-align: left;">Code</th>
                  <th style="padding: 8px; text-align: left;">Libellé</th>
                  <th style="padding: 8px; text-align: right;">${exN}</th>
                  <th style="padding: 8px; text-align: right;">${exN1}</th>
                </tr></thead>
                <tbody>${chargesRows}</tbody>
                <tfoot><tr style="background: #fadbd8; font-weight: bold;">
                  <td colspan="2" style="padding: 8px;">Total Charges</td>
                  <td style="padding: 8px; text-align: right;">${formatMontant(cr.charges.total.n)}</td>
                  <td style="padding: 8px; text-align: right;">${formatMontant(cr.charges.total.n1)}</td>
                </tr></tfoot>
              </table>

              <div style="background: linear-gradient(135deg, ${resultatColor}20, ${resultatColor}10); padding: 16px; border-radius: 8px; border-left: 4px solid ${resultatColor};">
                <h4 style="margin: 0; color: ${resultatColor};">💎 RÉSULTAT NET</h4>
                <div style="display: flex; justify-content: space-around; margin-top: 10px;">
                  <div style="text-align: center;">
                    <div style="font-size: 12px; color: #666;">${exN}</div>
                    <div style="font-size: 24px; font-weight: bold; color: ${resultatColor};">${formatMontant(cr.resultat.n)} FCFA</div>
                  </div>
                  <div style="text-align: center;">
                    <div style="font-size: 12px; color: #666;">${exN1}</div>
                    <div style="font-size: 18px; color: #666;">${formatMontant(cr.resultat.n1)} FCFA</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>`;
    }

    /**
     * Active les accordéons des États Financiers
     */
    setupEtatsFinanciersAccordions(container) {
      container.querySelectorAll('.ef-accordion-header').forEach(header => {
        header.addEventListener('click', () => {
          const content = header.nextElementSibling;
          const arrow = header.querySelector('.ef-arrow');
          const isOpen = content.style.maxHeight && content.style.maxHeight !== '0px';

          if (isOpen) {
            content.style.maxHeight = '0';
            arrow.style.transform = 'rotate(0deg)';
          } else {
            content.style.maxHeight = content.scrollHeight + 'px';
            arrow.style.transform = 'rotate(180deg)';
          }
        });
      });
    }

    // ============================================
    // === ÉCHANTILLONNAGE AUDIT (ACL/IDEA/TeamMate) ===
    // ============================================

    /**
     * Collecte les données de la table pour l'échantillonnage
     */
    collectTableDataForSampling() {
      if (!this.targetTable) {
        this.showAlert("⚠️ Aucune table sélectionnée.");
        return null;
      }

      const headers = this.getTableHeaders();
      const rows = this.getDataRows();

      const rowsData = rows.map(row => {
        const cells = row.querySelectorAll('td');
        return Array.from(cells).map(cell => cell.textContent.trim());
      });

      return {
        tableId: this.generateTableId(this.targetTable),
        headers: headers,
        rows: rowsData
      };
    }

    /**
     * Exporte toutes les sections d'échantillonnage / analyse dans un seul fichier Excel
     * multi-onglets (chaque onglet porte le nom de la section liée).
     */
    async exportEchantillonnageIntegrale() {
      try {
        if (!window.eauditMissionTemplatesAPI || typeof window.eauditMissionTemplatesAPI.exportEchantillonnageIntegrale !== "function") {
          this.showAlert("❌ Module d'export Échantillonnage frontend non initialisé.");
          return;
        }
        this.showQuickNotification("📑 Préparation de l'export Echantillonnage intégrale...");
        const res = await window.eauditMissionTemplatesAPI.exportEchantillonnageIntegrale(this.targetTable);
        this.showQuickNotification(`✅ Echantillonnage intégrale exporté (${res.sheetCount} onglets) : ${res.filename}`);
      } catch (error) {
        console.error("❌ [Export Echantillonnage integrale] Erreur:", error);
        this.showAlert(`❌ Erreur export Echantillonnage intégrale : ${error.message}`);
      }
    }

    /**
     * Exporte une section d'échantillonnage ciblée ou sélectionnée dans un fichier Excel
     * dédié avec un onglet portant le nom de la section.
     */
    async exportEchantillonnageTable() {
      try {
        if (!window.eauditMissionTemplatesAPI || typeof window.eauditMissionTemplatesAPI.getEchantillonnageExportContext !== "function") {
          this.showAlert("❌ Module d'export Échantillonnage frontend non initialisé.");
          return;
        }
        const ctx = window.eauditMissionTemplatesAPI.getEchantillonnageExportContext(this.targetTable);
        if (!ctx || !ctx.sections || ctx.sections.length === 0) {
          this.showAlert("⚠️ Aucune section d'échantillonnage générée détectée. Exécutez d'abord une méthode d'échantillonnage.");
          return;
        }

        let selectedSectionId = ctx.activeSectionId;
        if (!selectedSectionId && ctx.activeSectionName) {
          const found = ctx.sections.find((s) => s.name.toLowerCase() === ctx.activeSectionName.toLowerCase());
          if (found) selectedSectionId = found.id;
        }

        if (!selectedSectionId) {
          selectedSectionId = await this.askEchantillonnageSectionPicker(ctx.sections, ctx.methodLabel);
          if (!selectedSectionId) return;
        }

        this.showQuickNotification("📄 Export de la table d'échantillonnage en cours...");
        const res = await window.eauditMissionTemplatesAPI.exportEchantillonnageTable(this.targetTable, selectedSectionId);
        this.showQuickNotification(`✅ Section "${res.sheetName}" exportée : ${res.filename}`);
      } catch (error) {
        console.error("❌ [Export Echantillonnage table] Erreur:", error);
        this.showAlert(`❌ Erreur export Echantillonnage table : ${error.message}`);
      }
    }

    askEchantillonnageSectionPicker(sections, methodLabel) {
      return new Promise((resolve) => {
        const overlay = document.createElement("div");
        overlay.className = "eaudit-modal-overlay";
        overlay.style.cssText = "position: fixed; inset: 0; background: rgba(0,0,0,0.5); z-index: 26000; display: flex; align-items: center; justify-content: center; padding: 16px;";

        const box = document.createElement("div");
        box.style.cssText = "background: #ffffff; color: #111827; border-radius: 14px; max-width: 480px; width: 100%; max-height: 80vh; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 24px 60px rgba(0,0,0,0.3); font-family: inherit; border: 1px solid #e5e7eb;";

        const header = document.createElement("div");
        header.style.cssText = "padding: 14px 18px; background: #800020; color: #ffffff; display: flex; align-items: center; justify-content: space-between;";
        header.innerHTML = `<span style="font-weight: 700; font-size: 14px;">📄 Export Echantillonnage table — ${this.escapeHtml(methodLabel || "Méthode")}</span><button type="button" data-action="close" style="background:none;border:none;color:#fff;font-size:20px;cursor:pointer;line-height:1;">×</button>`;
        box.appendChild(header);

        const body = document.createElement("div");
        body.style.cssText = "padding: 12px 14px; overflow-y: auto; display: flex; flex-direction: column; gap: 6px;";

        const hint = document.createElement("div");
        hint.textContent = "Choisissez la section à exporter dans un fichier Excel (.xlsx) :";
        hint.style.cssText = "font-size: 12.5px; color: #4b5563; margin-bottom: 4px;";
        body.appendChild(hint);

        const cleanup = (val) => {
          overlay.remove();
          resolve(val);
        };

        sections.forEach((sec) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.style.cssText = "width: 100%; text-align: left; padding: 9px 12px; border-radius: 8px; border: 1px solid #e5e7eb; background: #f9fafb; color: #111827; cursor: pointer; display: flex; align-items: center; justify-content: space-between; gap: 10px; transition: background 0.15s;";
          btn.innerHTML = `
            <span style="display:flex;flex-direction:column;gap:2px;">
              <span style="font-weight:600;font-size:13px;">${this.escapeHtml(sec.name)}</span>
              <span style="font-size:11px;color:#6b7280;">${this.escapeHtml(sec.category || "Échantillonnage")}</span>
            </span>
            <span style="font-size:11px;font-weight:600;color:#800020;background:#fdf2f4;padding:2px 8px;border-radius:6px;white-space:nowrap;">${sec.rowCount} lignes</span>
          `;
          btn.addEventListener("mouseenter", () => { btn.style.background = "#fdf2f4"; btn.style.borderColor = "#f5ccd4"; });
          btn.addEventListener("mouseleave", () => { btn.style.background = "#f9fafb"; btn.style.borderColor = "#e5e7eb"; });
          btn.addEventListener("click", () => cleanup(sec.id));
          body.appendChild(btn);
        });

        box.appendChild(body);

        const footer = document.createElement("div");
        footer.style.cssText = "padding: 10px 16px; border-top: 1px solid #e5e7eb; display: flex; justify-content: flex-end; background: #f9fafb;";
        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.textContent = "Annuler";
        cancelBtn.style.cssText = "padding: 6px 14px; border-radius: 8px; border: 1px solid #d1d5db; background: #ffffff; color: #374151; font-size: 12.5px; cursor: pointer;";
        cancelBtn.addEventListener("click", () => cleanup(null));
        footer.appendChild(cancelBtn);
        box.appendChild(footer);

        overlay.appendChild(box);
        document.body.appendChild(overlay);

        header.querySelector('[data-action="close"]').addEventListener("click", () => cleanup(null));
        overlay.addEventListener("click", (ev) => { if (ev.target === overlay) cleanup(null); });
      });
    }

    /**
     * Affiche les résultats de l'échantillonnage sous la table
     */
    displaySampleResults(result) {
      // Supprimer les anciens résultats
      const existing = document.querySelector('.sample-results-container');
      if (existing) existing.remove();

      const container = document.createElement('div');
      container.className = 'sample-results-container';
      container.setAttribute('data-eaudit-ignore', 'true');
      container.style.cssText = 'margin-top: 20px; padding: 16px; background: linear-gradient(135deg, #e8f5e9, #c8e6c9); border-radius: 12px; border: 2px solid #4caf50;';

      // Titre
      const title = document.createElement('h3');
      title.innerHTML = `🎲 <strong>Résultat Échantillonnage - ${result.sampleTable.method.toUpperCase()}</strong>`;
      title.style.cssText = 'margin: 0 0 16px 0; color: #2e7d32; font-size: 18px;';
      container.appendChild(title);

      // Statistiques
      if (result.statistics) {
        const statsDiv = document.createElement('div');
        statsDiv.style.cssText = 'background: white; padding: 12px; border-radius: 8px; margin-bottom: 16px;';
        statsDiv.innerHTML = `
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px;">
            <div style="text-align: center; padding: 8px; background: #e3f2fd; border-radius: 6px;">
              <div style="font-size: 12px; color: #666;">Population</div>
              <div style="font-size: 20px; font-weight: bold; color: #1976d2;">${result.statistics.population_size}</div>
            </div>
            <div style="text-align: center; padding: 8px; background: #e8f5e9; border-radius: 6px;">
              <div style="font-size: 12px; color: #666;">Échantillon</div>
              <div style="font-size: 20px; font-weight: bold; color: #388e3c;">${result.statistics.sample_size}</div>
            </div>
            <div style="text-align: center; padding: 8px; background: #fff3e0; border-radius: 6px;">
              <div style="font-size: 12px; color: #666;">Taux</div>
              <div style="font-size: 20px; font-weight: bold; color: #f57c00;">${result.statistics.sampling_rate}%</div>
            </div>
            ${result.statistics.sample_total ? `
            <div style="text-align: center; padding: 8px; background: #fce4ec; border-radius: 6px;">
              <div style="font-size: 12px; color: #666;">Montant échantillon</div>
              <div style="font-size: 16px; font-weight: bold; color: #c2185b;">${new Intl.NumberFormat('fr-FR').format(result.statistics.sample_total)}</div>
            </div>` : ''}
          </div>
        `;
        container.appendChild(statsDiv);
      }

      // Table échantillon
      const tableContainer = document.createElement('div');
      tableContainer.style.cssText = 'overflow-x: auto;';

      const table = document.createElement('table');
      table.className = 'min-w-full border border-gray-200 dark:border-gray-700 rounded-lg';
      table.style.cssText = 'width: 100%; border-collapse: collapse; font-size: 13px;';

      // En-têtes
      const thead = document.createElement('thead');
      const headerRow = document.createElement('tr');
      result.sampleTable.headers.forEach(h => {
        const th = document.createElement('th');
        th.textContent = h;
        th.style.cssText = 'padding: 10px; text-align: left; background: #4caf50; color: white; border: 1px solid #388e3c;';
        headerRow.appendChild(th);
      });
      thead.appendChild(headerRow);
      table.appendChild(thead);

      // Corps
      const tbody = document.createElement('tbody');
      result.sampleTable.rows.forEach((row, idx) => {
        const tr = document.createElement('tr');
        tr.style.background = idx % 2 === 0 ? '#ffffff' : '#f5f5f5';
        row.forEach(cell => {
          const td = document.createElement('td');
          td.textContent = cell;
          td.style.cssText = 'padding: 8px; border: 1px solid #ddd; color: #111827;';
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);

      tableContainer.appendChild(table);
      container.appendChild(tableContainer);

      // Insérer après la table source
      if (this.targetTable && this.targetTable.parentNode) {
        this.targetTable.parentNode.insertBefore(container, this.targetTable.nextSibling);
      }

      console.log("✅ [Échantillonnage] Résultats affichés");
    }

    fallbackSamplingJS(tableData, method, params = {}) {
      const headers = tableData.headers || [];
      const rows = tableData.rows || [];
      const popSize = rows.length;
      if (popSize === 0) throw new Error("La table ne contient aucune ligne de données.");

      let selected = [];
      let sampleTotal = 0;

      const parseNum = (val) => {
        const n = this.parseMonetaryValue(String(val ?? ''));
        return n !== null ? n : 0;
      };

      if (method === 'random') {
        const size = Math.min(params.sampleSize || 10, popSize);
        const indices = Array.from({ length: popSize }, (_, i) => i);
        for (let i = indices.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [indices[i], indices[j]] = [indices[j], indices[i]];
        }
        selected = indices.slice(0, size).sort((a, b) => a - b).map(i => rows[i]);
      } else if (method === 'systematic') {
        const interval = Math.max(1, params.interval || 5);
        const start = Math.floor(Math.random() * Math.min(interval, popSize));
        for (let i = start; i < popSize; i += interval) selected.push(rows[i]);
      } else if (method === 'monetary') {
        const colIdx = Math.max(0, headers.findIndex(h => h.toLowerCase() === String(params.monetaryColumn || '').toLowerCase()));
        const size = Math.min(params.sampleSize || 10, popSize);
        const weights = rows.map(r => Math.max(0, Math.abs(parseNum(r[colIdx]))));
        const totalVal = weights.reduce((a, b) => a + b, 0);
        if (totalVal <= 0) {
          selected = rows.slice(0, size);
        } else {
          const step = totalVal / size;
          let target = Math.random() * step;
          let cum = 0;
          const picked = new Set();
          rows.forEach((r, idx) => {
            cum += weights[idx];
            while (cum >= target && picked.size < size) {
              picked.add(idx);
              target += step;
            }
          });
          selected = Array.from(picked).sort((a, b) => a - b).map(i => rows[i]);
        }
        sampleTotal = selected.reduce((acc, r) => acc + parseNum(r[colIdx]), 0);
      } else if (method === 'stratified') {
        const colIdx = Math.max(0, headers.findIndex(h => h.toLowerCase() === String(params.stratifyColumn || '').toLowerCase()));
        const size = Math.min(params.sampleSize || 15, popSize);
        const groups = {};
        rows.forEach((r, i) => {
          const key = r[colIdx] || '(Vide)';
          if (!groups[key]) groups[key] = [];
          groups[key].push(i);
        });
        const picked = [];
        Object.values(groups).forEach(groupIdx => {
          const quota = Math.max(1, Math.round((groupIdx.length / popSize) * size));
          const shuffled = [...groupIdx].sort(() => Math.random() - 0.5);
          picked.push(...shuffled.slice(0, quota));
        });
        selected = Array.from(new Set(picked)).slice(0, size).sort((a, b) => a - b).map(i => rows[i]);
      } else if (method === 'fixed') {
        const indices = (params.fixedRecords || []).filter(i => i >= 0 && i < popSize);
        selected = indices.map(i => rows[i]);
      } else if (method === 'with_replacement') {
        const size = params.sampleSize || 15;
        for (let i = 0; i < size; i++) {
          selected.push(rows[Math.floor(Math.random() * popSize)]);
        }
      }

      const rate = popSize > 0 ? ((selected.length / popSize) * 100).toFixed(1) : '0.0';
      return {
        success: true,
        message: `✅ Échantillon ${method} généré (${selected.length} lignes)`,
        sampleTable: { method, headers, rows: selected },
        statistics: {
          population_size: popSize,
          sample_size: selected.length,
          sampling_rate: rate,
          sample_total: sampleTotal || undefined
        }
      };
    }

    /**
     * Exécute l'échantillonnage en pur JavaScript front-end via eauditMissionTemplatesAPI
     * et persiste le résultat dans l'accordéon serveur (avec fallback local si hors message)
     */
    async callSamplingAPI(method, additionalParams = {}) {
      const tableData = this.collectTableDataForSampling();
      if (!tableData) return;

      try {
        this.showQuickNotification(`🔄 Échantillonnage ${method} en cours...`);

        const bridge = window.eauditMissionTemplatesAPI;
        let result = null;

        if (bridge && typeof bridge.performSampling === 'function') {
          result = bridge.performSampling(tableData, {
            method,
            ...additionalParams,
            filename: 'Table active'
          });
        } else {
          result = this.fallbackSamplingJS(tableData, method, additionalParams);
        }

        let persisted = false;
        if (result?.accordionData && bridge && typeof bridge.saveEchantillonnageState === 'function') {
          persisted = await bridge.saveEchantillonnageState(this.targetTable, {
            accordionData: result.accordionData,
            source: 'menu'
          });
        }

        if (!persisted) {
          this.displaySampleResults(result);
        }

        this.showQuickNotification(result.message || '✅ Échantillonnage terminé');
      } catch (error) {
        console.error(`❌ [Échantillonnage] Erreur:`, error);
        this.showAlert(`❌ Erreur échantillonnage: ${error.message}`);
      }
    }

    /**
     * Échantillonnage aléatoire simple (SAMPLE RANDOM)
     */
    async executeSampleRandom() {
      const sizeStr = await this.askPrompt("Taille de l'échantillon (nombre d'enregistrements):", "10");
      if (!sizeStr) return;

      const sampleSize = parseInt(sizeStr, 10);
      if (isNaN(sampleSize) || sampleSize <= 0) {
        this.showAlert("⚠️ Veuillez entrer un nombre valide.");
        return;
      }

      await this.callSamplingAPI('random', { sampleSize });
    }

    /**
     * Échantillonnage systématique (SAMPLE INTERVAL)
     */
    async executeSampleSystematic() {
      const intervalStr = await this.askPrompt("Intervalle de sélection (tous les N enregistrements):", "5");
      if (!intervalStr) return;

      const interval = parseInt(intervalStr, 10);
      if (isNaN(interval) || interval <= 0) {
        this.showAlert("⚠️ Veuillez entrer un intervalle valide.");
        return;
      }

      await this.callSamplingAPI('systematic', { interval });
    }

    /**
     * Échantillonnage par unité monétaire (MUS)
     */
    async executeSampleMonetary() {
      const headers = this.getTableHeaders();

      const monetaryKeywords = ['montant', 'solde', 'valeur', 'amount', 'total', 'debit', 'credit'];
      let suggestedCol = headers.find(h => monetaryKeywords.some(kw => h.toLowerCase().includes(kw)));

      const colName = await this.askPrompt(
        `Colonne monétaire pour MUS:\n(Colonnes disponibles: ${headers.join(', ')})`,
        suggestedCol || headers[0] || ""
      );
      if (!colName) return;

      const sizeStr = await this.askPrompt("Taille de l'échantillon:", "10");
      if (!sizeStr) return;

      const sampleSize = parseInt(sizeStr, 10);
      if (isNaN(sampleSize) || sampleSize <= 0) {
        this.showAlert("⚠️ Veuillez entrer un nombre valide.");
        return;
      }

      await this.callSamplingAPI('monetary', {
        sampleSize,
        monetaryColumn: colName
      });
    }

    /**
     * Échantillonnage stratifié
     */
    async executeSampleStratified() {
      const headers = this.getTableHeaders();

      const colName = await this.askPrompt(
        `Colonne de stratification:\n(Colonnes disponibles: ${headers.join(', ')})`,
        headers[0] || ""
      );
      if (!colName) return;

      const sizeStr = await this.askPrompt("Taille totale de l'échantillon:", "15");
      if (!sizeStr) return;

      const sampleSize = parseInt(sizeStr, 10);
      if (isNaN(sampleSize) || sampleSize <= 0) {
        this.showAlert("⚠️ Veuillez entrer un nombre valide.");
        return;
      }

      await this.callSamplingAPI('stratified', {
        sampleSize,
        stratifyColumn: colName
      });
    }

    /**
     * Échantillonnage d'enregistrements fixes
     */
    async executeSampleFixed() {
      const indicesStr = await this.askPrompt(
        "Indices des enregistrements à sélectionner (séparés par des virgules):\nExemple: 0, 2, 5, 10",
        "0, 1, 2"
      );
      if (!indicesStr) return;

      const fixedRecords = indicesStr.split(',')
        .map(s => parseInt(s.trim(), 10))
        .filter(n => !isNaN(n) && n >= 0);

      if (fixedRecords.length === 0) {
        this.showAlert("⚠️ Veuillez entrer des indices valides.");
        return;
      }

      await this.callSamplingAPI('fixed', { fixedRecords });
    }

    /**
     * Échantillonnage avec remise
     */
    async executeSampleWithReplacement() {
      const sizeStr = await this.askPrompt("Nombre de tirages (avec possibilité de répétition):", "15");
      if (!sizeStr) return;

      const sampleSize = parseInt(sizeStr, 10);
      if (isNaN(sampleSize) || sampleSize <= 0) {
        this.showAlert("⚠️ Veuillez entrer un nombre valide.");
        return;
      }

      await this.callSamplingAPI('with_replacement', { sampleSize });
    }

    /**
     * Calculer la taille d'échantillon optimale
     */
    async calculateSampleSize() {
      const tableData = this.collectTableDataForSampling();
      const populationSize = tableData ? tableData.rows.length : 100;

      const popStr = await this.askPrompt("Taille de la population:", String(populationSize));
      if (!popStr) return;

      const pop = parseInt(popStr, 10);
      if (isNaN(pop) || pop <= 0) {
        this.showAlert("⚠️ Veuillez entrer une taille de population valide.");
        return;
      }

      const confStr = await this.askPrompt("Niveau de confiance (0.90, 0.95, 0.99):", "0.95");
      if (confStr === null) return;
      const confidenceLevel = parseFloat(confStr) || 0.95;

      const errStr = await this.askPrompt("Erreur tolérable (ex: 0.05 pour 5%):", "0.05");
      if (errStr === null) return;
      const tolerableError = parseFloat(errStr) || 0.05;

      try {
        this.showQuickNotification("🔄 Calcul de la taille d'échantillon...");

        const bridge = window.eauditMissionTemplatesAPI;
        let result = null;

        if (bridge && typeof bridge.calculateSampleSize === 'function') {
          result = bridge.calculateSampleSize({
            populationSize: pop,
            confidenceLevel,
            tolerableError,
            expectedError: 0.01
          });
        } else {
          const z = confidenceLevel >= 0.99 ? 2.576 : confidenceLevel >= 0.95 ? 1.96 : 1.645;
          const p = 0.01;
          const n0 = (z * z * p * (1 - p)) / (tolerableError * tolerableError);
          const n = Math.min(pop, Math.max(1, Math.ceil(n0 / (1 + (n0 - 1) / pop))));
          result = {
            success: true,
            populationSize: pop,
            confidenceLevel,
            tolerableError,
            sampleSize: n,
            formula: "Cochran avec correction population finie (n = n0 / (1 + (n0-1)/N))"
          };
        }

        if (result?.accordionData && bridge && typeof bridge.saveEchantillonnageState === 'function') {
          await bridge.saveEchantillonnageState(this.targetTable, {
            accordionData: result.accordionData,
            source: 'menu'
          });
        }

        if (result?.success) {
          this.showAlert(
            `📐 TAILLE D'ÉCHANTILLON RECOMMANDÉE\n` +
            `Population: ${result.populationSize} | Confiance: ${(result.confidenceLevel * 100).toFixed(0)}% | Erreur tolérable: ${(result.tolerableError * 100).toFixed(1)}%\n` +
            `➡️ Taille recommandée: ${result.sampleSize || result.recommendedSampleSize}`
          );
        }

      } catch (error) {
        console.error("❌ [Taille échantillon] Erreur:", error);
        this.showAlert(`❌ Erreur: ${error.message}`);
      }
    }

    // ============================================
    // === ANALYSE & DÉTECTION DE FRAUDE ===
    // ============================================

    fallbackAnalysisJS(tableData, method, params = {}) {
      const headers = tableData.headers || [];
      const rows = tableData.rows || [];
      const parseNum = (v) => {
        const n = this.parseMonetaryValue(String(v ?? ''));
        return n !== null ? n : NaN;
      };
      const findColIdx = (name) => headers.findIndex(h => h.toLowerCase() === String(name || '').toLowerCase());

      if (method === 'duplicates') {
        const cols = (params.columns && params.columns.length > 0)
          ? params.columns.map(findColIdx).filter(i => i >= 0)
          : headers.map((_, i) => i);
        const counts = new Map();
        rows.forEach((r, idx) => {
          const key = cols.map(c => r[c] || '').join('||');
          if (!counts.has(key)) counts.set(key, []);
          counts.get(key).push(idx);
        });
        const dupRows = [];
        counts.forEach((idxs) => {
          if (idxs.length > 1) {
            idxs.forEach(i => dupRows.push([String(i + 1), `${idxs.length}x`, ...rows[i]]));
          }
        });
        return {
          success: true,
          message: `✅ Doublons analysés: ${dupRows.length} ligne(s) en doublon`,
          statistics: { total_lignes: rows.length, doublons_detectes: dupRows.length },
          result: { headers: ['Ligne', 'Occurrences', ...headers], rows: dupRows }
        };
      }

      if (method === 'gaps') {
        const colIdx = Math.max(0, findColIdx(params.sequenceColumn));
        const nums = rows.map(r => parseInt(String(r[colIdx] || '').replace(/\D+/g, ''), 10)).filter(n => !isNaN(n)).sort((a, b) => a - b);
        const gapRows = [];
        for (let i = 1; i < nums.length; i++) {
          if (nums[i] - nums[i - 1] > 1) {
            gapRows.push([String(nums[i - 1]), String(nums[i]), String(nums[i] - nums[i - 1] - 1), '⚠️ TROU DE SÉQUENCE']);
          }
        }
        return {
          success: true,
          message: `✅ Séquence analysée: ${gapRows.length} trou(s) détecté(s)`,
          statistics: { valeurs_analysees: nums.length, trous_detectes: gapRows.length },
          result: { headers: ['De', 'À', 'Manquants', 'Statut'], rows: gapRows }
        };
      }

      if (method === 'benford') {
        const colIdx = Math.max(0, findColIdx(params.amountColumn));
        const digits = rows.map(r => {
          const n = Math.abs(parseNum(r[colIdx]));
          if (!n || isNaN(n)) return null;
          const m = String(n).replace(/^0+\.?0*/, '').match(/[1-9]/);
          return m ? parseInt(m[0], 10) : null;
        }).filter(d => d !== null);
        const benfordExpected = { 1: 30.1, 2: 17.6, 3: 12.5, 4: 9.7, 5: 7.9, 6: 6.7, 7: 5.8, 8: 5.1, 9: 4.6 };
        const resRows = [];
        for (let d = 1; d <= 9; d++) {
          const cnt = digits.filter(x => x === d).length;
          const obsPct = digits.length > 0 ? (cnt / digits.length) * 100 : 0;
          const expPct = benfordExpected[d];
          const diff = obsPct - expPct;
          resRows.push([String(d), String(cnt), `${obsPct.toFixed(1)}%`, `${expPct.toFixed(1)}%`, `${diff >= 0 ? '+' : ''}${diff.toFixed(1)}%`, Math.abs(diff) > 5 ? '⚠️ SUSPECT' : 'OK']);
        }
        return {
          success: true,
          message: `✅ Analyse Loi de Benford (${digits.length} montants)`,
          statistics: { montants_analyses: digits.length },
          result: { headers: ['1er Chiffre', 'Occurrences', 'Observé %', 'Benford %', 'Écart', 'Statut'], rows: resRows }
        };
      }

      if (method === 'threshold') {
        const colIdx = Math.max(0, findColIdx(params.amountColumn));
        const threshold = Number(params.threshold) || 10000;
        const low = threshold * 0.8;
        const hits = [];
        rows.forEach((r, idx) => {
          const val = Math.abs(parseNum(r[colIdx]));
          if (!isNaN(val) && val >= low && val < threshold) {
            hits.push([String(idx + 1), this.formatMonetaryValue(val), `${((val / threshold) * 100).toFixed(1)}%`, '⚠️ SOUS SEUIL', ...r]);
          }
        });
        return {
          success: true,
          message: `✅ Fractionnement: ${hits.length} transaction(s) entre 80% et 100% du seuil`,
          statistics: { seuil: threshold, transactions_suspectes: hits.length },
          result: { headers: ['Ligne', 'Montant', '% Seuil', 'Statut', ...headers], rows: hits }
        };
      }

      if (method === 'weekend') {
        const colIdx = Math.max(0, findColIdx(params.dateColumn));
        const hits = [];
        rows.forEach((r, idx) => {
          const raw = String(r[colIdx] || '').trim();
          const fr = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
          const d = fr ? new Date(Number(fr[3].length === 2 ? '20' + fr[3] : fr[3]), Number(fr[2]) - 1, Number(fr[1])) : new Date(raw);
          if (!isNaN(d.getTime()) && (d.getDay() === 0 || d.getDay() === 6)) {
            hits.push([String(idx + 1), raw, d.getDay() === 0 ? 'Dimanche' : 'Samedi', '⚠️ WEEK-END', ...r]);
          }
        });
        return {
          success: true,
          message: `✅ Dates week-end: ${hits.length} opération(s)`,
          statistics: { total_lignes: rows.length, operations_weekend: hits.length },
          result: { headers: ['Ligne', 'Date', 'Jour', 'Statut', ...headers], rows: hits }
        };
      }

      if (method === 'round_amounts') {
        const colIdx = Math.max(0, findColIdx(params.amountColumn));
        const hits = [];
        rows.forEach((r, idx) => {
          const val = Math.abs(parseNum(r[colIdx]));
          if (!isNaN(val) && val >= 100 && val % 100 === 0) {
            hits.push([String(idx + 1), this.formatMonetaryValue(val), val % 1000 === 0 ? '⚠️ MULTIPLE 1000' : 'MULTIPLE 100', ...r]);
          }
        });
        return {
          success: true,
          message: `✅ Montants ronds: ${hits.length} détecté(s)`,
          statistics: { total_lignes: rows.length, montants_ronds: hits.length },
          result: { headers: ['Ligne', 'Montant', 'Statut', ...headers], rows: hits }
        };
      }

      if (method === 'outliers') {
        const colIdx = Math.max(0, findColIdx(params.amountColumn));
        const zThresh = Number(params.zScoreThreshold) || 3.0;
        const vals = rows.map(r => parseNum(r[colIdx])).filter(v => !isNaN(v));
        const mean = vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length);
        const std = Math.sqrt(vals.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / Math.max(1, vals.length));
        const hits = [];
        rows.forEach((r, idx) => {
          const val = parseNum(r[colIdx]);
          if (!isNaN(val) && std > 0) {
            const z = Math.abs((val - mean) / std);
            if (z >= zThresh) {
              hits.push([String(idx + 1), this.formatMonetaryValue(val), z.toFixed(2), '⚠️ ABERRANT', ...r]);
            }
          }
        });
        return {
          success: true,
          message: `✅ Outliers (Z >= ${zThresh}): ${hits.length} détecté(s)`,
          statistics: { moyenne: this.formatMonetaryValue(mean), ecart_type: this.formatMonetaryValue(std), outliers: hits.length },
          result: { headers: ['Ligne', 'Montant', 'Z-Score', 'Statut', ...headers], rows: hits }
        };
      }

      // period_changes fallback
      const amtIdx = Math.max(0, findColIdx(params.amountColumn));
      const dateIdx = Math.max(0, findColIdx(params.dateColumn));
      const changes = [];
      for (let i = 1; i < rows.length; i++) {
        const prev = parseNum(rows[i - 1][amtIdx]);
        const curr = parseNum(rows[i][amtIdx]);
        if (!isNaN(prev) && !isNaN(curr) && prev !== 0) {
          const pct = ((curr - prev) / Math.abs(prev)) * 100;
          if (Math.abs(pct) >= 50) {
            changes.push([String(rows[i][dateIdx] || i + 1), this.formatMonetaryValue(prev), this.formatMonetaryValue(curr), `${pct.toFixed(1)}%`, '⚠️ VARIATION FORTE']);
          }
        }
      }
      return {
        success: true,
        message: `✅ Variations inter-périodes: ${changes.length} variation(s) >= 50%`,
        statistics: { variations_fortes: changes.length },
        result: { headers: ['Période', 'Précédent', 'Actuel', 'Variation', 'Statut'], rows: changes }
      };
    }

    /**
     * Exécute l'analyse & détection de fraude en pur JavaScript front-end via eauditMissionTemplatesAPI
     * et persiste le résultat dans l'accordéon serveur (avec fallback local si hors message)
     */
    async callAnalysisAPI(method, additionalParams = {}) {
      const tableData = this.collectTableDataForSampling();
      if (!tableData) return;

      try {
        this.showQuickNotification(`🔍 Analyse ${method} en cours...`);

        const bridge = window.eauditMissionTemplatesAPI;
        let result = null;

        if (bridge && typeof bridge.performAnalysis === 'function') {
          result = bridge.performAnalysis(tableData, {
            method,
            ...additionalParams,
            filename: 'Table active'
          });
        } else {
          result = this.fallbackAnalysisJS(tableData, method, additionalParams);
        }

        let persisted = false;
        if (result?.accordionData && bridge && typeof bridge.saveEchantillonnageState === 'function') {
          persisted = await bridge.saveEchantillonnageState(this.targetTable, {
            accordionData: result.accordionData,
            source: 'menu'
          });
        }

        if (!persisted) {
          this.displayAnalysisResults(result, method);
        }

        this.showQuickNotification(result.message || '✅ Analyse terminée');
      } catch (error) {
        console.error(`❌ [Analyse] Erreur:`, error);
        this.showAlert(`❌ Erreur analyse: ${error.message}`);
      }
    }

    /**
     * Affiche les résultats d'analyse sous la table
     */
    displayAnalysisResults(result, method) {
      // Supprimer les anciens résultats
      const existing = document.querySelector('.analysis-results-container');
      if (existing) existing.remove();

      const container = document.createElement('div');
      container.className = 'analysis-results-container';
      container.setAttribute('data-eaudit-ignore', 'true');

      // Couleur selon le type d'analyse
      const colors = {
        duplicates: '#e74c3c',
        gaps: '#f39c12',
        benford: '#9b59b6',
        threshold: '#e67e22',
        weekend: '#3498db',
        round_amounts: '#1abc9c',
        outliers: '#e74c3c',
        period_changes: '#2ecc71'
      };
      const color = colors[method] || '#3498db';

      container.style.cssText = `margin-top: 20px; padding: 16px; background: linear-gradient(135deg, ${color}15, ${color}05); border-radius: 12px; border: 2px solid ${color};`;

      // Titre
      const title = document.createElement('h3');
      title.innerHTML = `🔍 <strong>Résultat Analyse - ${method.toUpperCase()}</strong>`;
      title.style.cssText = `margin: 0 0 16px 0; color: ${color}; font-size: 18px;`;
      container.appendChild(title);

      // Statistiques
      if (result.statistics) {
        const statsDiv = document.createElement('div');
        statsDiv.style.cssText = 'background: white; padding: 12px; border-radius: 8px; margin-bottom: 16px;';

        let statsHtml = '<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px;">';
        for (const [key, value] of Object.entries(result.statistics)) {
          if (typeof value !== 'object') {
            statsHtml += `
              <div style="text-align: center; padding: 8px; background: ${color}15; border-radius: 6px;">
                <div style="font-size: 11px; color: #666; text-transform: uppercase;">${key.replace(/_/g, ' ')}</div>
                <div style="font-size: 16px; font-weight: bold; color: ${color};">${value}</div>
              </div>`;
          }
        }
        statsHtml += '</div>';
        statsDiv.innerHTML = statsHtml;
        container.appendChild(statsDiv);
      }

      // Table résultats
      if (result.result && result.result.rows && result.result.rows.length > 0) {
        const tableContainer = document.createElement('div');
        tableContainer.style.cssText = 'overflow-x: auto; max-height: 400px; overflow-y: auto;';

        const table = document.createElement('table');
        table.className = 'min-w-full border border-gray-200 dark:border-gray-700 rounded-lg';
        table.style.cssText = 'width: 100%; border-collapse: collapse; font-size: 13px;';

        // En-têtes
        const thead = document.createElement('thead');
        const headerRow = document.createElement('tr');
        result.result.headers.forEach(h => {
          const th = document.createElement('th');
          th.textContent = h;
          th.style.cssText = `padding: 10px; text-align: left; background: ${color}; color: white; border: 1px solid ${color}; position: sticky; top: 0;`;
          headerRow.appendChild(th);
        });
        thead.appendChild(headerRow);
        table.appendChild(thead);

        // Corps
        const tbody = document.createElement('tbody');
        result.result.rows.forEach((row, idx) => {
          const tr = document.createElement('tr');
          tr.style.background = idx % 2 === 0 ? '#ffffff' : '#f8f9fa';
          row.forEach(cell => {
            const td = document.createElement('td');
            td.textContent = cell;
            td.style.cssText = 'padding: 8px; border: 1px solid #ddd; color: #111827;';
            if (String(cell).includes('⚠️') || String(cell).includes('SUSPECT')) {
              td.style.background = '#fee2e2';
              td.style.color = '#dc2626';
              td.style.fontWeight = 'bold';
            }
            tr.appendChild(td);
          });
          tbody.appendChild(tr);
        });
        table.appendChild(tbody);

        tableContainer.appendChild(table);
        container.appendChild(tableContainer);
      } else {
        const noData = document.createElement('p');
        noData.textContent = '✅ Aucune anomalie détectée';
        noData.style.cssText = 'text-align: center; color: #27ae60; font-weight: bold; padding: 20px;';
        container.appendChild(noData);
      }

      // Insérer après la table source
      if (this.targetTable && this.targetTable.parentNode) {
        this.targetTable.parentNode.insertBefore(container, this.targetTable.nextSibling);
      }

      console.log("✅ [Analyse] Résultats affichés");
    }

    /**
     * Détection des doublons
     */
    async analyzeDetectDuplicates() {
      const headers = this.getTableHeaders();
      const colsStr = await this.askPrompt(
        `Colonnes à vérifier pour les doublons (séparées par des virgules):\nLaissez vide pour toutes les colonnes.\n\nColonnes disponibles: ${headers.join(', ')}`,
        ""
      );
      if (colsStr === null) return;

      const columns = colsStr ? colsStr.split(',').map(c => c.trim()).filter(c => c) : null;
      await this.callAnalysisAPI('duplicates', { columns });
    }

    /**
     * Détection des trous de séquence
     */
    async analyzeDetectGaps() {
      const headers = this.getTableHeaders();
      const seqCol = await this.askPrompt(
        `Colonne de séquence (numéros de facture, bons de commande...):\n\nColonnes disponibles: ${headers.join(', ')}`,
        headers[0] || ""
      );
      if (!seqCol) return;

      await this.callAnalysisAPI('gaps', { sequenceColumn: seqCol });
    }

    /**
     * Analyse loi de Benford
     */
    async analyzeBenford() {
      const headers = this.getTableHeaders();
      const amountCols = headers.filter(h =>
        ['montant', 'amount', 'total', 'solde', 'valeur'].some(kw => h.toLowerCase().includes(kw))
      );

      const amountCol = await this.askPrompt(
        `Colonne de montants pour l'analyse Benford:\n\nColonnes suggérées: ${amountCols.join(', ') || 'aucune'}\nToutes: ${headers.join(', ')}`,
        amountCols[0] || headers[0] || ""
      );
      if (!amountCol) return;

      await this.callAnalysisAPI('benford', { amountColumn: amountCol });
    }

    /**
     * Détection transactions sous seuil
     */
    async analyzeThreshold() {
      const headers = this.getTableHeaders();
      const amountCol = await this.askPrompt(
        `Colonne de montants:\n\nColonnes: ${headers.join(', ')}`,
        headers.find(h => h.toLowerCase().includes('montant')) || headers[0] || ""
      );
      if (!amountCol) return;

      const thresholdStr = await this.askPrompt(
        "Seuil d'autorisation (ex: 10000 pour détecter les transactions entre 8000 et 10000):",
        "10000"
      );
      if (thresholdStr === null) return;
      const threshold = parseFloat(thresholdStr);
      if (isNaN(threshold) || threshold <= 0) {
        this.showAlert("⚠️ Seuil invalide");
        return;
      }

      await this.callAnalysisAPI('threshold', { amountColumn: amountCol, threshold });
    }

    /**
     * Détection transactions week-end
     */
    async analyzeWeekend() {
      const headers = this.getTableHeaders();
      const dateCols = headers.filter(h =>
        ['date', 'jour', 'day'].some(kw => h.toLowerCase().includes(kw))
      );

      const dateCol = await this.askPrompt(
        `Colonne de date:\n\nColonnes suggérées: ${dateCols.join(', ') || 'aucune'}\nToutes: ${headers.join(', ')}`,
        dateCols[0] || headers[0] || ""
      );
      if (!dateCol) return;

      await this.callAnalysisAPI('weekend', { dateColumn: dateCol });
    }

    /**
     * Détection montants ronds
     */
    async analyzeRoundAmounts() {
      const headers = this.getTableHeaders();
      const amountCol = await this.askPrompt(
        `Colonne de montants:\n\nColonnes: ${headers.join(', ')}`,
        headers.find(h => h.toLowerCase().includes('montant')) || headers[0] || ""
      );
      if (!amountCol) return;

      await this.callAnalysisAPI('round_amounts', { amountColumn: amountCol });
    }

    /**
     * Détection valeurs aberrantes (outliers)
     */
    async analyzeOutliers() {
      const headers = this.getTableHeaders();
      const amountCol = await this.askPrompt(
        `Colonne de montants:\n\nColonnes: ${headers.join(', ')}`,
        headers.find(h => h.toLowerCase().includes('montant')) || headers[0] || ""
      );
      if (!amountCol) return;

      const zStr = await this.askPrompt("Seuil Z-score (défaut: 3.0 = 3 écarts-types):", "3.0");
      if (zStr === null) return;
      const zThreshold = parseFloat(zStr) || 3.0;

      await this.callAnalysisAPI('outliers', { amountColumn: amountCol, zScoreThreshold: zThreshold });
    }

    /**
     * Détection changements brutaux entre périodes
     */
    async analyzePeriodChanges() {
      const headers = this.getTableHeaders();

      const amountCol = await this.askPrompt(
        `Colonne de montants:\n\nColonnes: ${headers.join(', ')}`,
        headers.find(h => h.toLowerCase().includes('montant')) || headers[0] || ""
      );
      if (!amountCol) return;

      const dateCol = await this.askPrompt(
        `Colonne de date:\n\nColonnes: ${headers.join(', ')}`,
        headers.find(h => h.toLowerCase().includes('date')) || headers[0] || ""
      );
      if (!dateCol) return;

      await this.callAnalysisAPI('period_changes', { amountColumn: amountCol, dateColumn: dateCol });
    }

    // === SYNCHRONISATION ===
    syncWithDev() {
      try {
        if (this.targetTable) {
          if (this.targetTable.closest('[data-lead-section-id]')) {
            this.targetTable.setAttribute('data-lead-table-edited', 'true');
          }
          if (this.targetTable.closest('[data-echantillonnage-section-id]')) {
            this.targetTable.setAttribute('data-echantillonnage-table-edited', 'true');
          }
          const tableId = this.generateTableId(this.targetTable);
          if (window.claraverseSyncAPI?.forceSaveTable) window.claraverseSyncAPI.forceSaveTable(this.targetTable);
          else if (typeof window.saveTableNow === "function") window.saveTableNow(this.targetTable);
          else if (window.claraverseSyncAPI?.notifyTableUpdate) window.claraverseSyncAPI.notifyTableUpdate(tableId, this.targetTable, "menu");
          document.dispatchEvent(new CustomEvent("claraverse:table:updated", { detail: { tableId, table: this.targetTable, source: "menu", timestamp: Date.now() } }));
        }
      } catch (error) { console.error("Erreur sync:", error); }
    }

    generateTableId(table) {
      if (table.dataset.stableTableId) return table.dataset.stableTableId;
      const pos = Array.from(document.querySelectorAll("table")).indexOf(table);
      const hdrs = Array.from(table.querySelectorAll("th")).map(th => th.textContent.trim()).join("_").replace(/[^a-zA-Z0-9_]/g, "").substring(0, 30);
      const rows = table.querySelectorAll("tr").length;
      const cols = table.querySelector("tr")?.querySelectorAll("td, th").length || 0;
      const id = `table_${pos}_${hdrs}_${rows}x${cols}`;
      table.dataset.stableTableId = id;
      if (!table.dataset.tableId) table.dataset.tableId = id;
      return id;
    }

    notifyTableStructureChange(action, details = {}) {
      if (!this.targetTable) return;
      const tableId = this.generateTableId(this.targetTable);
      document.dispatchEvent(new CustomEvent("claraverse:table:structure:changed", { detail: { tableId, table: this.targetTable, action, details, source: "menu", timestamp: Date.now() } }));
    }

    // === UI & MODALES SANS BLOCAGE IFRAME ===
    showQuickNotification(message, isWarning = false) {
      const n = document.createElement("div");
      const bg = isWarning ? "linear-gradient(135deg, #6b1102, #991b1b)" : "linear-gradient(135deg, #4caf50, #45a049)";
      n.style.cssText = `position: fixed; top: 20px; right: 20px; background: ${bg}; color: white; padding: 12px 20px; border-radius: 8px; box-shadow: 0 4px 14px rgba(0,0,0,0.2); z-index: 25000; font-size: 13px; max-width: 380px; white-space: pre-line; opacity: 0; transform: translateY(-20px); transition: all 0.3s;`;
      n.textContent = message;
      document.body.appendChild(n);
      setTimeout(() => { n.style.opacity = "1"; n.style.transform = "translateY(0)"; }, 10);
      setTimeout(() => { n.style.opacity = "0"; n.style.transform = "translateY(-20px)"; setTimeout(() => n.remove(), 300); }, 3500);
    }

    showAlert(message) {
      this.showQuickNotification(message, true);
    }

    askConfirm(message) {
      return new Promise((resolve) => {
        const overlay = document.createElement("div");
        overlay.className = "eaudit-modal-overlay";
        overlay.style.cssText = "position: fixed; inset: 0; background: rgba(0,0,0,0.45); z-index: 26000; display: flex; align-items: center; justify-content: center; padding: 16px;";
        const box = document.createElement("div");
        box.style.cssText = "background: #fff; color: #111827; border-radius: 12px; max-width: 400px; width: 100%; padding: 20px; box-shadow: 0 20px 50px rgba(0,0,0,0.25); font-family: inherit; border: 1px solid #e5e7eb;";
        box.innerHTML = `<div style="font-weight:600; font-size:15px; margin-bottom:10px; color:#6b1102;">Confirmation</div><div style="font-size:13px; line-height:1.5; white-space:pre-line; margin-bottom:16px;">${this.escapeHtml(message)}</div><div style="display:flex; justify-content:flex-end; gap:8px;"><button type="button" data-action="cancel" style="padding:7px 14px; border-radius:8px; border:1px solid #d1d5db; background:#fff; color:#374151; font-size:13px; cursor:pointer;">Annuler</button><button type="button" data-action="ok" style="padding:7px 14px; border-radius:8px; border:none; background:#6b1102; color:#fff; font-size:13px; font-weight:600; cursor:pointer;">Confirmer</button></div>`;
        overlay.appendChild(box);
        document.body.appendChild(overlay);
        const cleanup = (val) => { overlay.remove(); resolve(val); };
        box.querySelector('[data-action="cancel"]').addEventListener("click", () => cleanup(false));
        box.querySelector('[data-action="ok"]').addEventListener("click", () => cleanup(true));
        overlay.addEventListener("click", (ev) => { if (ev.target === overlay) cleanup(false); });
      });
    }

    askPrompt(message, defaultValue = "") {
      return new Promise((resolve) => {
        const overlay = document.createElement("div");
        overlay.className = "eaudit-modal-overlay";
        overlay.style.cssText = "position: fixed; inset: 0; background: rgba(0,0,0,0.45); z-index: 26000; display: flex; align-items: center; justify-content: center; padding: 16px;";
        const box = document.createElement("div");
        box.style.cssText = "background: #fff; color: #111827; border-radius: 12px; max-width: 420px; width: 100%; padding: 20px; box-shadow: 0 20px 50px rgba(0,0,0,0.25); font-family: inherit; border: 1px solid #e5e7eb;";
        box.innerHTML = `<div style="font-weight:600; font-size:15px; margin-bottom:10px; color:#6b1102;">Paramètre</div><div style="font-size:13px; line-height:1.5; white-space:pre-line; margin-bottom:10px;">${this.escapeHtml(message)}</div><input type="text" data-role="input" style="width:100%; box-sizing:border-box; padding:8px 10px; border:1px solid #d1d5db; border-radius:8px; font-size:13px; margin-bottom:16px;" /><div style="display:flex; justify-content:flex-end; gap:8px;"><button type="button" data-action="cancel" style="padding:7px 14px; border-radius:8px; border:1px solid #d1d5db; background:#fff; color:#374151; font-size:13px; cursor:pointer;">Annuler</button><button type="button" data-action="ok" style="padding:7px 14px; border-radius:8px; border:none; background:#6b1102; color:#fff; font-size:13px; font-weight:600; cursor:pointer;">Valider</button></div>`;
        overlay.appendChild(box);
        document.body.appendChild(overlay);
        const inp = box.querySelector('[data-role="input"]');
        inp.value = defaultValue;
        inp.focus();
        inp.select();
        const cleanup = (val) => { overlay.remove(); resolve(val); };
        box.querySelector('[data-action="cancel"]').addEventListener("click", () => cleanup(null));
        box.querySelector('[data-action="ok"]').addEventListener("click", () => cleanup(inp.value));
        inp.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter") cleanup(inp.value);
          if (ev.key === "Escape") cleanup(null);
        });
        overlay.addEventListener("click", (ev) => { if (ev.target === overlay) cleanup(null); });
      });
    }

    // === GESTION MENU ===
    handleTableHover() { /* Désactivé : ouverture au clic droit */ }
    handleTableLeave() { }
    scheduleHideMenu() { }
    clearHoverTimeout() { if (this.hoverTimeout) { clearTimeout(this.hoverTimeout); this.hoverTimeout = null; } }
    clearHideTimeout() { if (this.hideTimeout) { clearTimeout(this.hideTimeout); this.hideTimeout = null; } this.clearHoverTimeout(); }

    isTableInChat(table) {
      if (!table || table.closest("#contextual-table-menu-advanced, .eaudit-modal-overlay")) return false;
      let el = table;
      while (el) {
        if (el.hasAttribute && (el.hasAttribute("data-eaudit-message-id") || el.hasAttribute("data-message-id") || el.hasAttribute("data-eaudit-table"))) {
          return true;
        }
        if (el.classList && (el.classList.contains("message-item") || el.classList.contains("markdown-shadow-body") || el.classList.contains("markdown-body") || el.classList.contains("prose"))) {
          return true;
        }
        if (el.parentElement) {
          el = el.parentElement;
        } else if (el.parentNode && el.parentNode.nodeType === Node.DOCUMENT_FRAGMENT_NODE) {
          el = el.parentNode.host;
        } else {
          break;
        }
      }
      return false;
    }

    openMenuAt(options = {}) {
      if (!this.initialized) this.init();
      const targetTable = options.table || this.targetTable || null;
      if (targetTable) {
        this.targetTable = targetTable;
        if (options.cell) {
          this.handleCellClick(null, options.cell, targetTable);
        }
      }
      const x = typeof options.x === "number" ? options.x : 120;
      const y = typeof options.y === "number" ? options.y : 120;
      this.showMenu(x, y, this.targetTable, { onSwitchBack: options.onSwitchBack });
    }

    switchToTemplateMenu() {
      const coords = this.openSourceCoords || { x: 120, y: 120 };
      const table = this.targetTable;
      const cell = this.activeCell;
      const pos = { ...this.activeCellPosition };
      const switchBack = typeof this.onSwitchBackCallback === "function" ? this.onSwitchBackCallback : null;
      this.onSwitchBackCallback = null;
      this.hideMenu();
      if (switchBack) {
        try {
          switchBack();
          return;
        } catch (err) {
          console.warn("[ContextualMenu] onSwitchBack error:", err);
        }
      }
      window.dispatchEvent(new CustomEvent("eaudit:switch-to-template-menu", {
        detail: {
          x: coords.x,
          y: coords.y,
          table,
          cell,
          row: pos.row,
          col: pos.col,
        },
      }));
    }

    showMenu(x, y, table, options = {}) {
      if (this.hideAnimationTimer) {
        clearTimeout(this.hideAnimationTimer);
        this.hideAnimationTimer = null;
      }
      this.targetTable = table;
      this.onSwitchBackCallback = typeof options.onSwitchBack === "function" ? options.onSwitchBack : null;
      this.openSourceCoords = { x, y };
      this.expandedSections.clear();
      this.setTemplateSubMenu(null);
      this.refreshTemplatesLockState();
      this.injectActiveStyles();
      this.menuElement.querySelectorAll('.accordion-content').forEach(c => {
        c.style.maxHeight = "0";
        c.style.borderColor = "transparent";
        c.style.margin = "0 4px";
        c.style.padding = "0";
      });
      this.menuElement.querySelectorAll('.accordion-arrow').forEach(a => { a.style.transform = "rotate(0deg)"; });
      this.menuElement.querySelectorAll('.accordion-header').forEach(h => { h.style.background = "transparent"; });
      const clampedX = Math.max(8, Math.min(x, window.innerWidth - 300));
      const clampedY = Math.max(8, Math.min(y, window.innerHeight - 120));
      this.menuElement.style.left = `${clampedX}px`;
      this.menuElement.style.top = `${clampedY}px`;
      this.menuElement.style.display = "block";
      setTimeout(() => { this.menuElement.style.opacity = "1"; this.menuElement.style.transform = "translateY(0) scale(1)"; }, 10);
      this.isMenuVisible = true;
      setTimeout(() => {
        const rect = this.menuElement.getBoundingClientRect();
        if (rect.right > window.innerWidth) this.menuElement.style.left = `${Math.max(8, window.innerWidth - rect.width - 10)}px`;
        if (rect.bottom > window.innerHeight) this.menuElement.style.top = `${Math.max(8, window.innerHeight - rect.height - 10)}px`;
      }, 15);
    }

    hideMenu() {
      this.setTemplateSubMenu(null);
      if (!this.isMenuVisible) return;
      this.menuElement.style.opacity = "0";
      this.menuElement.style.transform = "translateY(-6px) scale(0.98)";
      if (this.hideAnimationTimer) {
        clearTimeout(this.hideAnimationTimer);
      }
      this.hideAnimationTimer = setTimeout(() => {
        this.hideAnimationTimer = null;
        this.menuElement.style.display = "none";
        this.isMenuVisible = false;
        this.isHoveringTable = false;
        this.isHoveringMenu = false;
      }, 180);
      this.clearHoverTimeout();
      this.clearHideTimeout();
    }

    // === OBSERVERS & INIT ===
    observeNewTables() {
      const observer = new MutationObserver(mutations => {
        mutations.forEach(m => m.addedNodes.forEach(node => {
          if (node.nodeType === Node.ELEMENT_NODE) {
            if (node.tagName === "TABLE" && this.isTableInChat(node)) console.log("📊 Nouvelle table détectée");
            if (node.querySelectorAll) node.querySelectorAll("table").forEach(t => { if (this.isTableInChat(t)) console.log("📊 Sous-table détectée"); });
          }
        }));
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }

    processExistingTables() {
      let count = 0;
      document.querySelectorAll("table").forEach(t => { if (this.isTableInChat(t)) count++; });
      console.log(`📊 ${count} table(s) prêtes pour le menu contextuel`);
    }

    forceInit() { this.init(); }

    initSyncWithDev() {
      const wait = (attempts = 0) => {
        if (window.claraverseSyncAPI) { this.setupDevJSListeners(); }
        else if (attempts < 50) setTimeout(() => wait(attempts + 1), 100);
      };
      wait();
    }

    setupDevJSListeners() {
      this.addEventListenerWithCleanup(document, "claraverse:save:complete", () => { });
      this.addEventListenerWithCleanup(document, "claraverse:request:rescan", () => this.processExistingTables());
    }

    // === PAPIER DE TRAVAIL (Totalisation, Schéma de calcul, Cross-réf horizontale) ===
    resolveTargetWorkpaperTable() {
      if (!this.targetTable) return null;
      if (
        this.targetTable.classList.contains("claraverse-schema-calcul") ||
        this.targetTable.classList.contains("claraverse-cross-ref-horizontale")
      ) {
        const forId = this.targetTable.dataset.forTable;
        if (forId) {
          const main = document.querySelector(`table[data-table-id="${forId}"]`);
          if (main) return main;
        }
      }
      return this.targetTable;
    }

    toggleTotalisationPapierTravail() {
      const table = this.resolveTargetWorkpaperTable();
      if (!table) {
        this.showAlert("⚠️ Veuillez sélectionner une table principale de test.");
        return;
      }
      if (!window.PapierTravailTotalisation) {
        this.showAlert("⚠️ Module Totalisation non chargé.");
        return;
      }
      const res = window.PapierTravailTotalisation.toggleTotalisation(table);
      if (res && res.active) {
        this.showQuickNotification("✅ Ligne de totalisation activée");
      } else if (res && res.active === false) {
        this.showQuickNotification("🗑️ Ligne de totalisation masquée");
      } else {
        this.showAlert("⚠️ Aucune colonne numérique/monétaire détectée pour la totalisation.");
      }
    }

    actualiserTotalisationPapierTravail() {
      const table = this.resolveTargetWorkpaperTable();
      if (!table || !window.PapierTravailTotalisation) {
        this.showAlert("⚠️ Aucune table sélectionnée.");
        return;
      }
      const row = window.PapierTravailTotalisation.actualiserTotalisation(table);
      if (row) this.showQuickNotification("🔄 Totalisation actualisée");
      else this.showAlert("⚠️ Impossible de calculer la totalisation sur cette table.");
    }

    supprimerTotalisationPapierTravail() {
      const table = this.resolveTargetWorkpaperTable();
      if (!table || !window.PapierTravailTotalisation) {
        this.showAlert("⚠️ Aucune table sélectionnée.");
        return;
      }
      window.PapierTravailTotalisation.supprimerTotalisation(table);
      this.showQuickNotification("🗑️ Totalisation supprimée");
    }

    ajouterSchemaCalcul() {
      const table = this.resolveTargetWorkpaperTable();
      const mgr = window.SchemaCalculManager;
      if (!table || !mgr) {
        this.showAlert("⚠️ Veuillez sélectionner une table de test.");
        return;
      }
      const ctx = mgr.extractNatureFromContext(table);
      const nature = ctx?.natureDeTest || "Rapprochement";
      const created = mgr.createSchemaForTable(table, nature);
      if (created) {
        this.showQuickNotification(`✅ Schéma de calcul ajouté (${nature})`);
      } else {
        this.showAlert("⚠️ Impossible d'ajouter le schéma de calcul pour cette table.");
      }
    }

    regenererSchemaCalcul() {
      const table = this.resolveTargetWorkpaperTable();
      const mgr = window.SchemaCalculManager;
      if (!table || !mgr) {
        this.showAlert("⚠️ Aucune table sélectionnée.");
        return;
      }
      mgr.deleteSchemaForTable(table);
      this.ajouterSchemaCalcul();
    }

    async supprimerSchemaCalcul() {
      const table = this.resolveTargetWorkpaperTable();
      const mgr = window.SchemaCalculManager;
      if (!table || !mgr) {
        this.showAlert("⚠️ Aucune table sélectionnée.");
        return;
      }
      const ok = await this.askConfirm("Supprimer le schéma de calcul pour cette table ?");
      if (!ok) return;
      mgr.deleteSchemaForTable(table);
      this.showQuickNotification("🗑️ Schéma de calcul supprimé");
    }

    ajouterCrossRefHorizontale() {
      const table = this.resolveTargetWorkpaperTable();
      const mgr = window.CrossRefHorizontaleManager;
      const schemaMgr = window.SchemaCalculManager;
      if (!table || !mgr) {
        this.showAlert("⚠️ Veuillez sélectionner une table de test.");
        return;
      }
      const ctx = schemaMgr ? schemaMgr.extractNatureFromContext(table) : null;
      const nature = ctx?.natureDeTest || "Rapprochement";
      const created = mgr.createCrossRefForTable(table, nature);
      if (created) {
        this.showQuickNotification("✅ Cross-référence horizontale ajoutée");
      } else {
        this.showAlert("⚠️ Impossible d'ajouter la cross-référence horizontale.");
      }
    }

    regenererCrossRefHorizontale() {
      const table = this.resolveTargetWorkpaperTable();
      const mgr = window.CrossRefHorizontaleManager;
      if (!table || !mgr) {
        this.showAlert("⚠️ Aucune table sélectionnée.");
        return;
      }
      mgr.deleteCrossRefForTable(table);
      this.ajouterCrossRefHorizontale();
    }

    async supprimerCrossRefHorizontale() {
      const table = this.resolveTargetWorkpaperTable();
      const mgr = window.CrossRefHorizontaleManager;
      if (!table || !mgr) {
        this.showAlert("⚠️ Aucune table sélectionnée.");
        return;
      }
      const ok = await this.askConfirm("Supprimer la cross-référence horizontale pour cette table ?");
      if (!ok) return;
      mgr.deleteCrossRefForTable(table);
      this.showQuickNotification("🗑️ Cross-référence horizontale supprimée");
    }

    cleanup() {
      this.eventListeners.forEach(({ element, event, handler, useCapture }) => element.removeEventListener(event, handler, !!useCapture));
      this.eventListeners = [];
      this.dismissTemplateLoadingToast();
      ["templateWordTablesInput", "templateWordReportInput", "templateExcelInput"].forEach((prop) => {
        if (this[prop] && this[prop].parentNode) {
          this[prop].parentNode.removeChild(this[prop]);
        }
      });
      if (this.menuElement?.parentNode) this.menuElement.parentNode.removeChild(this.menuElement);
    }
  }

  // === INSTANCE GLOBALE ===
  const contextualMenuManager = new ContextualMenuManager();

  window.contextualMenuManager = contextualMenuManager;
  window.initContextualMenu = () => contextualMenuManager.init();
  window.forceContextualMenu = () => contextualMenuManager.forceInit();
  window.cleanupContextualMenu = () => contextualMenuManager.cleanup();

  const initializeMenu = () => { try { contextualMenuManager.init(); } catch (e) { console.error("❌ Erreur init menu:", e); } };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(initializeMenu, 100));
  else setTimeout(initializeMenu, 100);

  window.addEventListener("beforeunload", () => contextualMenuManager.cleanup());

  console.log("✅ Menu contextuel ClaraVerse v9 - Accordéon chargé (clic droit actif)");
  console.log("🚀 Sections: Édition | Lignes | Colonnes | Arithmétique | Évaluation des risques | Tables | Excel | Modélisation Pandas | États Financiers SYSCOHADA | Échantillonnage Audit");
})();
