/**
 * EchantillonnageAutoTrigger.js - V2.0 (AIONUI Pure Frontend JS)
 * Détecte automatiquement les tables "Data analyst" avec les sélecteurs CSS AIONUI,
 * exécute 100% côté front-end (sans backend Python) l'échantillonnage et la détection
 * de fraude via eauditMissionTemplatesAPI / SheetJS, et persiste les résultats dans
 * l'accordéon bordeaux (#800020) à 4 volets.
 */

(function () {
  "use strict";

  const CONFIG = {
    TRIGGER_HEADER: "Data analyst",
    ACCEPTED_FORMATS: [".xlsx", ".xls", ".csv"],
    MAX_FILE_SIZE: 20 * 1024 * 1024,
    SELECTORS: {
      CHAT_TABLES: "table.min-w-full, table.min-w-full.border, table.min-w-full.border-gray-200",
      PARENT_DIV: "div.message-item, [data-eaudit-message-id], [data-message-id], div.prose.prose-base.dark\\:prose-invert.max-w-none",
      IGNORED_ANCESTORS: ".local-excel-widget, [data-eaudit-ignore], .echantillonnage-accordion-widget, .echantillonnage-accordion-mount, .lead-balance-accordion-widget, .sample-results-container, .analysis-results-container"
    },
    PROCESSED_ATTR: "data-echantillonnage-processed"
  };

  function showNotification(message, type = "success") {
    const colors = {
      success: "linear-gradient(135deg, #800020, #a31535)",
      error: "linear-gradient(135deg, #dc2626, #991b1b)",
      info: "linear-gradient(135deg, #800020, #5e0017)",
      warning: "linear-gradient(135deg, #d97706, #b45309)"
    };

    const notification = document.createElement("div");
    notification.style.cssText = `
      position: fixed; top: 20px; right: 20px;
      background: ${colors[type] || colors.info};
      color: white; padding: 12px 20px; border-radius: 10px;
      box-shadow: 0 6px 20px rgba(0,0,0,0.22); z-index: 20000;
      font-size: 13px; font-weight: 600; opacity: 0; transform: translateY(-20px);
      transition: all 0.25s ease; max-width: 420px; line-height: 1.4;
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
      setTimeout(() => notification.remove(), 280);
    }, 4500);
  }

  function isDataAnalystTable(table) {
    if (!table || table.closest(CONFIG.SELECTORS.IGNORED_ANCESTORS)) {
      return false;
    }
    const headers = Array.from(table.querySelectorAll("th")).map((th) => th.textContent.trim().toLowerCase());
    return headers.some((h) => h === CONFIG.TRIGGER_HEADER.toLowerCase());
  }

  function getMessageContainer(table) {
    return table.closest("[data-eaudit-message-id], [data-message-id], div.message-item") || table.closest(CONFIG.SELECTORS.PARENT_DIV);
  }

  function updateTableCell(table, message) {
    const cell = table.querySelector("td");
    if (cell) {
      cell.textContent = message;
      cell.style.textAlign = "center";
      cell.style.padding = "16px";
      cell.style.fontStyle = "italic";
    }
  }

  function parseTableParams(table) {
    const cell = table.querySelector("td");
    const rawText = cell ? cell.textContent.trim() : "";
    const lower = rawText.toLowerCase();

    let method = "random";
    if (lower.includes("systématique") || lower.includes("systematique")) {
      method = "systematic";
    } else if (lower.includes("monétaire") || lower.includes("monetaire") || lower.includes("mus")) {
      method = "monetary";
    } else if (lower.includes("stratifié") || lower.includes("stratifie")) {
      method = "stratified";
    } else if (lower.includes("enregistrements fixes") || lower.includes("enregistrement fixe")) {
      method = "fixed";
    } else if (lower.includes("avec remise")) {
      method = "with_replacement";
    } else if (lower.includes("calculer taille") || lower.includes("calcul taille")) {
      method = "calculate-size";
    } else if (lower.includes("détection fraude") || lower.includes("detection fraude") || lower.includes("analyse fraude") || lower.includes("doublons")) {
      method = "duplicates";
    } else if (lower.includes("trous de séquence") || lower.includes("gaps")) {
      method = "gaps";
    } else if (lower.includes("benford")) {
      method = "benford";
    } else if (lower.includes("seuil") || lower.includes("fractionnement")) {
      method = "threshold";
    } else if (lower.includes("week-end") || lower.includes("weekend")) {
      method = "weekend";
    } else if (lower.includes("montants ronds")) {
      method = "round_amounts";
    } else if (lower.includes("aberrant") || lower.includes("outlier")) {
      method = "outliers";
    } else if (lower.includes("variations")) {
      method = "period_changes";
    }

    const sizeMatch = rawText.match(/(\d+)\s*lignes/i) || rawText.match(/\[Nb lignes\]\s*=\s*(\d+)/i);
    const sampleSize = sizeMatch ? parseInt(sizeMatch[1], 10) : null;

    const colMatch = rawText.match(/Colonne\s*[:\·]\s*([^\·\n📂]+)/i) || rawText.match(/\[Colonne cible\]\s*=\s*([^[\n]+)/i);
    const monetaryColumn = colMatch ? colMatch[1].trim() : null;

    const intMatch = rawText.match(/Intervalle\s*[:\·=]\s*(\d+)/i);
    const interval = intMatch ? parseInt(intMatch[1], 10) : null;

    const fixedMatch = rawText.match(/Indices\s*[:\·=]\s*\[([^\]]+)\]/i);
    const fixedRecords = fixedMatch
      ? fixedMatch[1]
          .split(",")
          .map((s) => parseInt(s.trim(), 10))
          .filter((n) => !Number.isNaN(n))
      : null;

    return { method, sampleSize, monetaryColumn, interval, fixedRecords };
  }

  /**
   * Modale HTML non-bloquante (remplace prompt()/alert() interdits dans l'iFrame)
   */
  function openParamModal(title, fields) {
    return new Promise((resolve) => {
      const overlay = document.createElement("div");
      overlay.setAttribute("data-eaudit-ignore", "true");
      overlay.style.cssText = `
        position: fixed; inset: 0; background: rgba(15, 23, 42, 0.55);
        display: flex; align-items: center; justify-content: center;
        z-index: 25000; padding: 16px;
      `;

      const card = document.createElement("div");
      card.style.cssText = `
        width: 100%; max-width: 440px; background: #ffffff; color: #111827;
        border-radius: 12px; overflow: hidden; box-shadow: 0 20px 50px rgba(0,0,0,0.3);
        font-family: system-ui, -apple-system, sans-serif;
      `;

      const header = document.createElement("div");
      header.style.cssText = "background: linear-gradient(135deg, #800020 0%, #a31535 100%); color: #fff; padding: 14px 18px; font-weight: 700; font-size: 15px;";
      header.textContent = title;
      card.appendChild(header);

      const form = document.createElement("form");
      form.style.cssText = "padding: 18px; display: flex; flex-direction: column; gap: 12px;";

      const inputs = {};
      fields.forEach((f) => {
        const wrap = document.createElement("div");
        const label = document.createElement("label");
        label.textContent = f.label;
        label.style.cssText = "display: block; font-size: 12px; font-weight: 600; color: #374151; margin-bottom: 4px;";
        const input = document.createElement("input");
        input.type = f.type || "text";
        input.value = f.defaultValue != null ? String(f.defaultValue) : "";
        if (f.step) input.step = f.step;
        input.style.cssText = "width: 100%; padding: 8px 10px; border: 1px solid #d1d5db; border-radius: 8px; font-size: 13px; box-sizing: border-box;";
        wrap.appendChild(label);
        wrap.appendChild(input);
        form.appendChild(wrap);
        inputs[f.name] = input;
      });

      const actions = document.createElement("div");
      actions.style.cssText = "display: flex; justify-content: flex-end; gap: 8px; margin-top: 8px;";

      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.textContent = "Annuler";
      cancelBtn.style.cssText = "padding: 8px 14px; border-radius: 8px; border: 1px solid #d1d5db; background: #fff; color: #374151; font-size: 13px; font-weight: 600; cursor: pointer;";

      const okBtn = document.createElement("button");
      okBtn.type = "submit";
      okBtn.textContent = "Valider";
      okBtn.style.cssText = "padding: 8px 16px; border-radius: 8px; border: none; background: #800020; color: #fff; font-size: 13px; font-weight: 600; cursor: pointer;";

      actions.appendChild(cancelBtn);
      actions.appendChild(okBtn);
      form.appendChild(actions);
      card.appendChild(form);
      overlay.appendChild(card);
      document.body.appendChild(overlay);

      const close = (result) => {
        overlay.remove();
        resolve(result);
      };

      cancelBtn.addEventListener("click", () => close(null));
      overlay.addEventListener("click", (e) => {
        if (e.target === overlay) close(null);
      });
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const values = {};
        Object.keys(inputs).forEach((k) => {
          values[k] = inputs[k].value;
        });
        close(values);
      });

      const firstInput = Object.values(inputs)[0];
      if (firstInput) setTimeout(() => firstInput.focus(), 30);
    });
  }

  function openFileDialog() {
    return new Promise((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = CONFIG.ACCEPTED_FORMATS.join(",");
      input.style.display = "none";

      input.addEventListener("change", (e) => {
        const file = e.target.files?.[0] || null;
        input.remove();
        resolve(file);
      });

      input.addEventListener("cancel", () => {
        input.remove();
        resolve(null);
      });

      document.body.appendChild(input);
      input.click();
    });
  }

  async function parseDataFileFront(file) {
    const bridge = window.eauditMissionTemplatesAPI;
    if (bridge && typeof bridge.parseSamplingFile === "function") {
      return await bridge.parseSamplingFile(file);
    }

    const ext = file.name.substring(file.name.lastIndexOf(".")).toLowerCase();
    if (ext === ".csv") {
      const text = await file.text();
      const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
      if (lines.length < 2) throw new Error("Fichier CSV vide ou insuffisant");
      const sep = lines[0].includes(";") ? ";" : ",";
      const headers = lines[0].split(sep).map((h) => h.trim().replace(/^"|"$/g, ""));
      const rows = lines
        .slice(1)
        .map((line) => line.split(sep).map((cell) => cell.trim().replace(/^"|"$/g, "")))
        .filter((row) => row.some((c) => c !== ""));
      return { headers, rows };
    }

    if (!window.XLSX) {
      throw new Error("Parseur Excel non initialisé dans cette vue.");
    }

    const buf = await file.arrayBuffer();
    const wb = window.XLSX.read(new Uint8Array(buf), { type: "array" });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const raw = window.XLSX.utils.sheet_to_json(ws, { header: 1, defval: "", raw: false });
    if (!raw || raw.length < 2) throw new Error("Le fichier Excel est vide ou ne contient qu'une ligne");
    const headers = raw[0].map((h) => String(h || "").trim()).filter((h) => h !== "");
    const rows = raw
      .slice(1)
      .filter((r) => Array.isArray(r) && r.some((c) => c !== "" && c !== null && c !== undefined))
      .map((r) => headers.map((_, i) => String(r[i] ?? "").trim()));
    return { headers, rows };
  }

  function escapeHtml(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderHtmlAccordionFallback(table, accordionData) {
    const parentDiv = getMessageContainer(table) || table.parentElement;
    if (!parentDiv) return false;

    parentDiv.querySelectorAll(".echantillonnage-accordion-mount").forEach((el) => el.remove());

    const mountDiv = document.createElement("div");
    mountDiv.className = "echantillonnage-accordion-mount";
    mountDiv.setAttribute("data-eaudit-ignore", "true");
    mountDiv.setAttribute("data-echantillonnage-data", JSON.stringify(accordionData));
    mountDiv.style.cssText = "border:1px solid #cbd5e1; border-radius:10px; overflow:hidden; margin:16px 0; background:#ffffff; box-shadow:0 6px 24px rgba(0,0,0,0.08);";

    const cover = document.createElement("div");
    cover.style.cssText = "background:linear-gradient(135deg, #800020 0%, #a31535 100%); color:#fff; padding:24px; text-align:center;";
    cover.innerHTML = `
      <div style="font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;opacity:0.85;">
        ${accordionData.type === "sampling" ? "Échantillonnage Audit" : "Analyse de Données & Fraude"}
      </div>
      <div style="font-size:22px;font-weight:800;margin-top:6px;">${escapeHtml(accordionData.methodLabel)}</div>
      ${accordionData.filename ? `<div style="font-size:12px;opacity:0.9;margin-top:4px;">📄 ${escapeHtml(accordionData.filename)}</div>` : ""}
    `;
    mountDiv.appendChild(cover);

    const buildPanel = (sectionId, sectionTitle, title, bodyHtml, openDefault) => {
      const wrap = document.createElement("div");
      wrap.setAttribute("data-echantillonnage-section-id", sectionId);
      wrap.setAttribute("data-echantillonnage-section-title", sectionTitle);
      wrap.style.cssText = "border-top:1px solid #e2e8f0;";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.style.cssText = "width:100%; text-align:left; padding:12px 18px; background:#f8fafc; border:none; font-weight:700; font-size:13px; color:#800020; cursor:pointer; display:flex; justify-content:space-between;";
      btn.innerHTML = `<span>${escapeHtml(title)}</span><span>${openDefault ? "▲" : "▼"}</span>`;
      const body = document.createElement("div");
      body.style.cssText = `padding:14px 18px; display:${openDefault ? "block" : "none"}; overflow-x:auto;`;
      body.innerHTML = bodyHtml;
      btn.addEventListener("click", () => {
        const isOpen = body.style.display !== "none";
        body.style.display = isOpen ? "none" : "block";
        btn.lastElementChild.textContent = isOpen ? "▼" : "▲";
      });
      wrap.appendChild(btn);
      wrap.appendChild(body);
      return wrap;
    };

    const renderTableHtml = (tbl) => {
      if (!tbl || !Array.isArray(tbl.headers) || tbl.headers.length === 0) return "<p style='color:#64748b;font-size:12px;'>Aucune donnée.</p>";
      const rows = (tbl.rows || []).slice(0, 100);
      const ths = tbl.headers.map((h) => `<th style="padding:8px 10px;background:#800020;color:#fff;text-align:left;font-size:12px;white-space:nowrap;">${escapeHtml(h)}</th>`).join("");
      const trs = rows
        .map(
          (r, i) =>
            `<tr style="background:${i % 2 === 0 ? "#ffffff" : "#f8fafc"};">${r
              .map((c) => `<td style="padding:7px 10px;border:1px solid #e2e8f0;font-size:12px;color:#111827;">${escapeHtml(c)}</td>`)
              .join("")}</tr>`
        )
        .join("");
      return `<table class="min-w-full" style="width:100%;border-collapse:collapse;"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>`;
    };

    const statsEntries = Object.entries(accordionData.statistics || {}).filter(([, v]) => v !== null && v !== undefined && typeof v !== "object");
    const statsHtml = `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;">${statsEntries
      .map(
        ([k, v]) =>
          `<div style="padding:10px;border:1px solid #f3d0d9;border-radius:8px;background:#fdf2f4;text-align:center;"><div style="font-size:10px;text-transform:uppercase;color:#64748b;">${escapeHtml(k.replace(/_/g, " "))}</div><div style="font-size:16px;font-weight:800;color:#800020;margin-top:4px;">${escapeHtml(v)}</div></div>`
      )
      .join("")}</div>`;

    const descEntries = Object.entries(accordionData.description || {});
    const descHtml = `<table style="width:100%;border-collapse:collapse;"><tbody>${descEntries
      .map(
        ([k, v]) =>
          `<tr><td style="padding:7px 10px;border:1px solid #e2e8f0;font-weight:600;color:#800020;width:35%;">${escapeHtml(k)}</td><td style="padding:7px 10px;border:1px solid #e2e8f0;color:#111827;">${escapeHtml(v)}</td></tr>`
      )
      .join("")}</tbody></table>`;

    mountDiv.appendChild(buildPanel("statistics", "Statistiques", "📈 Statistiques", statsHtml, true));
    mountDiv.appendChild(buildPanel("description", "Description", "📝 Description", descHtml, true));
    mountDiv.appendChild(buildPanel("source", "Données source", "📑 Données source", renderTableHtml(accordionData.sourceTable), false));
    mountDiv.appendChild(buildPanel("result", accordionData.methodLabel || "Résultat", `🎯 Méthode analyse de données : ${accordionData.methodLabel}`, renderTableHtml(accordionData.resultTable), true));

    parentDiv.appendChild(mountDiv);
    return true;
  }

  /**
   * Exécute le workflow complet 100% pure JS sur une table Data analyst autonome (hors LocalExcelWidget)
   */
  async function processDataAnalystTable(table) {
    if (!table || table.getAttribute(CONFIG.PROCESSED_ATTR) === "processing") return;

    const container = getMessageContainer(table);
    const localWidget = container ? container.querySelector(".local-excel-widget") : null;
    if (localWidget) {
      table.setAttribute(CONFIG.PROCESSED_ATTR, "delegated");
      const fileInput = localWidget.querySelector('input[type="file"]');
      if (fileInput) {
        fileInput.click();
      } else {
        const calcBtn = Array.from(localWidget.querySelectorAll("button")).find((b) => /calculer|exécuter/i.test(b.textContent || ""));
        if (calcBtn) calcBtn.click();
      }
      return;
    }

    const bridge = window.eauditMissionTemplatesAPI;
    if (!bridge || typeof bridge.performSampling !== "function") {
      showNotification("⏳ Initialisation du module d'analyse JS...", "info");
      return;
    }

    try {
      table.setAttribute(CONFIG.PROCESSED_ATTR, "processing");
      const params = parseTableParams(table);
      let { method, sampleSize, monetaryColumn, interval, fixedRecords } = params;

      if (method === "calculate-size") {
        const formValues = await openParamModal("📐 Calculer la taille d'échantillon (Cochran / ISA)", [
          { name: "populationSize", label: "Taille de la population (N)", type: "number", defaultValue: 1000 },
          { name: "confidenceLevel", label: "Niveau de confiance (0.90, 0.95, 0.99)", type: "number", step: "0.01", defaultValue: 0.95 },
          { name: "tolerableError", label: "Erreur tolérée (ex: 0.05 = 5%)", type: "number", step: "0.01", defaultValue: 0.05 },
          { name: "expectedError", label: "Erreur attendue (ex: 0.02 = 2%)", type: "number", step: "0.01", defaultValue: 0.02 }
        ]);
        if (!formValues) {
          table.removeAttribute(CONFIG.PROCESSED_ATTR);
          return;
        }
        const calcRes = bridge.calculateSampleSize({
          populationSize: parseInt(formValues.populationSize, 10) || 1000,
          confidenceLevel: parseFloat(formValues.confidenceLevel) || 0.95,
          tolerableError: parseFloat(formValues.tolerableError) || 0.05,
          expectedError: parseFloat(formValues.expectedError) || 0.02
        });

        const persisted = await bridge.saveEchantillonnageState(table, {
          accordionData: calcRes.accordionData,
          source: "autotrigger"
        });
        if (!persisted) renderHtmlAccordionFallback(table, calcRes.accordionData);
        table.setAttribute(CONFIG.PROCESSED_ATTR, "completed");
        showNotification(calcRes.message, "success");
        return;
      }

      if (["random", "systematic", "monetary", "stratified", "with_replacement"].includes(method) && !sampleSize) {
        const formValues = await openParamModal("🎲 Paramètres d'échantillonnage", [
          { name: "sampleSize", label: "Taille de l'échantillon (nombre de lignes)", type: "number", defaultValue: 10 },
          ...(method === "systematic" ? [{ name: "interval", label: "Intervalle de sélection", type: "number", defaultValue: interval || 5 }] : [])
        ]);
        if (!formValues) {
          table.removeAttribute(CONFIG.PROCESSED_ATTR);
          return;
        }
        sampleSize = parseInt(formValues.sampleSize, 10) || 10;
        if (formValues.interval) interval = parseInt(formValues.interval, 10) || 5;
      }

      if (method === "fixed" && (!fixedRecords || fixedRecords.length === 0)) {
        const formValues = await openParamModal("📌 Enregistrements fixes", [
          { name: "fixedRecords", label: "Indices séparés par des virgules (base 0)", type: "text", defaultValue: "0, 2, 5, 10" }
        ]);
        if (!formValues) {
          table.removeAttribute(CONFIG.PROCESSED_ATTR);
          return;
        }
        fixedRecords = String(formValues.fixedRecords || "0, 2, 5")
          .split(",")
          .map((s) => parseInt(s.trim(), 10))
          .filter((n) => !Number.isNaN(n) && n >= 0);
      }

      updateTableCell(table, "📂 Sélectionnez votre fichier Excel ou CSV...");
      const file = await openFileDialog();
      if (!file) {
        updateTableCell(table, "📂 Cliquez ici pour sélectionner votre fichier Excel ou CSV...");
        table.removeAttribute(CONFIG.PROCESSED_ATTR);
        return;
      }

      if (file.size > CONFIG.MAX_FILE_SIZE) {
        throw new Error("Fichier trop volumineux (max 20 Mo)");
      }

      updateTableCell(table, `⏳ Traitement JS de ${file.name}...`);
      const parsed = await parseDataFileFront(file);
      const tableInput = {
        tableId: `table_${Date.now()}`,
        headers: parsed.headers,
        rows: parsed.rows
      };

      const isAnalysis = ["duplicates", "gaps", "benford", "threshold", "weekend", "round_amounts", "outliers", "period_changes"].includes(method);
      const res = isAnalysis
        ? bridge.performAnalysis(tableInput, {
            method,
            amountColumn: monetaryColumn || undefined,
            sequenceColumn: parsed.headers[0],
            dateColumn: parsed.headers.find((h) => /date/i.test(h)) || parsed.headers[0],
            filename: file.name
          })
        : bridge.performSampling(tableInput, {
            method,
            sampleSize: sampleSize || 10,
            interval: interval || 5,
            monetaryColumn: monetaryColumn || undefined,
            stratifyColumn: method === "stratified" ? monetaryColumn || undefined : undefined,
            fixedRecords: fixedRecords || [0, 1, 2],
            filename: file.name
          });

      const persisted = await bridge.saveEchantillonnageState(table, {
        accordionData: res.accordionData,
        source: "autotrigger"
      });
      if (!persisted) {
        renderHtmlAccordionFallback(table, res.accordionData);
      }

      table.setAttribute(CONFIG.PROCESSED_ATTR, "completed");
      updateTableCell(table, `✅ ${res.accordionData.methodLabel} terminé (${file.name})`);
      showNotification(res.message || "✅ Analyse terminée", "success");
    } catch (err) {
      console.error("❌ [EchantillonnageAutoTrigger V2.0]", err);
      updateTableCell(table, `❌ ${err.message || "Erreur de traitement"}`);
      table.removeAttribute(CONFIG.PROCESSED_ATTR);
      showNotification(`❌ ${err.message || "Erreur"}`, "error");
    }
  }

  function bindTableTrigger(table) {
    if (!isDataAnalystTable(table)) return;

    const container = getMessageContainer(table);
    const hasLocalWidget = Boolean(container && container.querySelector(".local-excel-widget"));

    if (hasLocalWidget && !table.getAttribute(CONFIG.PROCESSED_ATTR)) {
      table.setAttribute(CONFIG.PROCESSED_ATTR, "delegated");
    }

    const cell = table.querySelector("td");
    if (cell && !cell.dataset.echantillonnageClick) {
      cell.dataset.echantillonnageClick = "1";
      cell.style.cursor = "pointer";
      cell.title = "Cliquer pour importer un fichier Excel / CSV et lancer l'analyse";
      cell.addEventListener("click", () => {
        if (!hasLocalWidget && table.getAttribute(CONFIG.PROCESSED_ATTR) === "completed") {
          table.removeAttribute(CONFIG.PROCESSED_ATTR);
        }
        processDataAnalystTable(table);
      });
    }
  }

  function scanAndBind() {
    const tables = document.querySelectorAll(CONFIG.SELECTORS.CHAT_TABLES);
    tables.forEach((table) => {
      bindTableTrigger(table);
    });
  }

  function setupMutationObserver() {
    let scanTimer = null;
    const observer = new MutationObserver((mutations) => {
      const hasTableMutation = mutations.some((m) =>
        Array.from(m.addedNodes).some((n) => n.nodeType === Node.ELEMENT_NODE && (n.tagName === "TABLE" || Boolean(n.querySelector?.("table"))))
      );
      if (hasTableMutation && !scanTimer) {
        scanTimer = setTimeout(() => {
          scanTimer = null;
          scanAndBind();
        }, 350);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  window.EchantillonnageAutoTrigger = {
    version: "2.0.0",
    scan: scanAndBind,
    triggerFromContextMenu: function (table) {
      if (table) {
        table.removeAttribute(CONFIG.PROCESSED_ATTR);
        processDataAnalystTable(table);
      }
    },
    reset: function () {
      document.querySelectorAll(`[${CONFIG.PROCESSED_ATTR}]`).forEach((el) => el.removeAttribute(CONFIG.PROCESSED_ATTR));
      scanAndBind();
    }
  };

  function init() {
    setupMutationObserver();
    setTimeout(scanAndBind, 800);
    setInterval(scanAndBind, 3000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
