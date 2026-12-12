import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx-republish';
import { Calculator, ChevronRight, Download, FileSpreadsheet, Play, Upload } from 'lucide-react';
import { computeLeadBalanceFromFile, exportLeadBalanceToExcel, filterAccountsBySyscohadaSection, formatBalanceNumber, registerLeadBalanceContext, SYSCOHADA_SECTIONS, type LeadBalanceCommonAccount, type LeadBalanceComputationResult, type LeadBalancePersistedSectionTable, type LeadBalanceSavedData, type SyscohadaSectionConfig } from '../utils/leadBalanceEngine';
import { calculateSampleSizeLocal, exportEchantillonnageToExcel, METHOD_LABELS, parseSamplingDataFile, performAnalysisLocal, performSamplingLocal, type AnalysisMethodKey, type EchantillonnageAccordionData, type EchantillonnageSavedData, type SamplingInputTable } from '../utils/echantillonnageEngine';
import { serializeCleanTableHtml } from '../utils/tablePersistence';
import EchantillonnageAccordionRenderer from './EchantillonnageAccordionRenderer';

interface LocalExcelWidgetProps {
  messageId?: string;
  format: string;
  isDark?: boolean;
  method?: string;
  sampleSize?: number | null;
  interval?: number | null;
  fixedRecords?: number[] | null;
  monetaryColumn?: string | null;
  initialLeadData?: LeadBalanceSavedData | null;
  onSaveLeadBalanceData?: (messageId: string, data: LeadBalanceSavedData, options?: { syncOnly?: boolean }) => void;
  initialSamplingData?: EchantillonnageSavedData | null;
  onSaveSamplingData?: (messageId: string, data: EchantillonnageSavedData, options?: { syncOnly?: boolean }) => void;
}

const PersistedLeadTableHost: React.FC<{ tableHtml: string }> = ({ tableHtml }) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const appliedHtmlRef = useRef<string>('');

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    if (host.contains(document.activeElement)) return;

    const existingTables = Array.from(host.querySelectorAll('table'));
    if (existingTables.length > 0 && existingTables.map((t) => serializeCleanTableHtml(t)).join('\n') === tableHtml) {
      appliedHtmlRef.current = tableHtml;
      return;
    }

    if (appliedHtmlRef.current === tableHtml && existingTables.length > 0) {
      return;
    }

    host.innerHTML = tableHtml;
    appliedHtmlRef.current = tableHtml;

    host.querySelectorAll('select').forEach((sel) => {
      const selectedAttr = sel.getAttribute('data-selected-value');
      if (selectedAttr !== null) {
        sel.value = selectedAttr;
      } else {
        const selectedOpt = sel.querySelector('option[selected]') as HTMLOptionElement | null;
        if (selectedOpt) sel.value = selectedOpt.value;
      }
      sel.addEventListener('change', () => {
        sel.setAttribute('data-selected-value', sel.value);
        Array.from(sel.options).forEach((opt) => {
          if (opt.value === sel.value) opt.setAttribute('selected', 'selected');
          else opt.removeAttribute('selected');
        });
        const tbl = sel.closest('table');
        if (tbl) {
          tbl.setAttribute('data-lead-table-edited', 'true');
          window.claraverseSyncAPI?.forceSaveTable(tbl);
        }
      });
    });
  }, [tableHtml]);

  return <div ref={hostRef} />;
};

const LocalExcelWidget: React.FC<LocalExcelWidgetProps> = ({ messageId, format, isDark = false, method = 'random', sampleSize, interval, fixedRecords, monetaryColumn, initialLeadData, onSaveLeadBalanceData, initialSamplingData, onSaveSamplingData }) => {
  const normalizedInitialMethod = method === 'fraud' ? 'duplicates' : method || 'random';
  const [fileName, setFileName] = useState<string>(() => initialLeadData?.fileName || initialSamplingData?.accordionData.filename || '');
  const [headers, setHeaders] = useState<string[]>(() => initialSamplingData?.accordionData.sourceTable?.headers || []);
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [sampledRows, setSampledRows] = useState<Record<string, unknown>[]>([]);
  const [samplingTableInput, setSamplingTableInput] = useState<SamplingInputTable | null>(() => {
    const src = initialSamplingData?.accordionData.sourceTable;
    return src ? { tableId: `table_${Date.now()}`, headers: src.headers, rows: src.rows } : null;
  });
  const [samplingData, setSamplingData] = useState<EchantillonnageAccordionData | null>(() => initialSamplingData?.accordionData || null);
  const [activeMethod, setActiveMethod] = useState<string>(() => initialSamplingData?.accordionData.methodKey || normalizedInitialMethod);
  const [leadResult, setLeadResult] = useState<LeadBalanceComputationResult | null>(() =>
    initialLeadData
      ? {
          success: true,
          message: `✅ Lead Balance restaurée (${initialLeadData.fileName})`,
          results: initialLeadData.results,
          html: '',
        }
      : null
  );
  const [openSections, setOpenSections] = useState<Record<string, boolean>>(() => initialLeadData?.openSections || {});
  const [sectionTables, setSectionTables] = useState<Record<string, LeadBalancePersistedSectionTable>>(() => initialLeadData?.sectionTables || {});
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [sizeInput, setSizeInput] = useState<number>(sampleSize || 10);
  const [intervalInput, setIntervalInput] = useState<number>(interval || 5);
  const [columnInput, setColumnInput] = useState<string>(monetaryColumn || '');
  const [fixedInput, setFixedInput] = useState<string>(() => (fixedRecords && fixedRecords.length > 0 ? fixedRecords.join(', ') : '0, 5, 10'));
  const [popSizeInput, setPopSizeInput] = useState<number>(1000);
  const [confidenceInput, setConfidenceInput] = useState<number>(0.95);
  const [tolerableErrorInput, setTolerableErrorInput] = useState<number>(0.05);
  const [expectedErrorInput, setExpectedErrorInput] = useState<number>(0.01);
  const [thresholdInput, setThresholdInput] = useState<number>(10000);
  const [zScoreInput, setZScoreInput] = useState<number>(3.0);

  const rootRef = useRef<HTMLDivElement>(null);
  const lastPersistedAtRef = useRef<number>(initialLeadData?.updatedAt || 0);
  const lastSamplingPersistedAtRef = useRef<number>(initialSamplingData?.updatedAt || 0);
  const sectionTablesRef = useRef<Record<string, LeadBalancePersistedSectionTable>>(initialLeadData?.sectionTables || {});
  const openSectionsRef = useRef<Record<string, boolean>>(initialLeadData?.openSections || {});
  const frozenOverrideAtOpenRef = useRef<Record<string, string | null>>({});
  const openPersistTimerRef = useRef<number | null>(null);
  const leadSourceRef = useRef<'widget' | 'menu'>(initialLeadData?.source || 'widget');

  const isLeadBalance = format === 'local_lead_balance';
  const isDataAnalyst = format === 'local_data_analyst';

  useEffect(() => {
    sectionTablesRef.current = sectionTables;
  }, [sectionTables]);

  useEffect(() => {
    openSectionsRef.current = openSections;
  }, [openSections]);

  useEffect(() => {
    if (!isDataAnalyst || !initialSamplingData) return;
    if (initialSamplingData.updatedAt <= lastSamplingPersistedAtRef.current) return;
    lastSamplingPersistedAtRef.current = initialSamplingData.updatedAt;
    setSamplingData(initialSamplingData.accordionData);
    if (initialSamplingData.accordionData.filename) {
      setFileName(initialSamplingData.accordionData.filename);
    }
    if (initialSamplingData.accordionData.sourceTable) {
      setHeaders(initialSamplingData.accordionData.sourceTable.headers);
      setSamplingTableInput({
        tableId: `table_${Date.now()}`,
        headers: initialSamplingData.accordionData.sourceTable.headers,
        rows: initialSamplingData.accordionData.sourceTable.rows,
      });
    }
    if (initialSamplingData.accordionData.methodKey) {
      setActiveMethod(initialSamplingData.accordionData.methodKey);
    }
  }, [isDataAnalyst, initialSamplingData]);

  useEffect(() => {
    if (!isLeadBalance || !initialLeadData) return;
    if (initialLeadData.updatedAt <= lastPersistedAtRef.current) return;

    lastPersistedAtRef.current = initialLeadData.updatedAt;
    leadSourceRef.current = initialLeadData.source || 'widget';
    setFileName(initialLeadData.fileName || '');
    setLeadResult({
      success: true,
      message: `✅ Lead Balance restaurée (${initialLeadData.fileName})`,
      results: initialLeadData.results,
      html: '',
    });
    if (initialLeadData.openSections) {
      setOpenSections(initialLeadData.openSections);
    }
    const nextTables = initialLeadData.sectionTables || {};
    sectionTablesRef.current = nextTables;
    setSectionTables(nextTables);

    // Prepare frozen overrides for any sections currently open at hydration time
    const nextFrozen: Record<string, string | null> = {};
    const targetOpen = initialLeadData.openSections || openSectionsRef.current;
    Object.keys(targetOpen).forEach((k) => {
      if (targetOpen[k]) {
        nextFrozen[k] = nextTables[k]?.tableHtml ?? null;
      }
    });
    frozenOverrideAtOpenRef.current = nextFrozen;
  }, [isLeadBalance, initialLeadData]);

  useEffect(() => {
    if (!isLeadBalance || !messageId) return;
    const handleTablesPersisted = (ev: Event) => {
      const detail = (ev as CustomEvent<{ messageId?: string; leadBalanceData?: LeadBalanceSavedData }>).detail;
      if (!detail || detail.messageId !== messageId || !detail.leadBalanceData) return;
      lastPersistedAtRef.current = detail.leadBalanceData.updatedAt;
      const nextTables = detail.leadBalanceData.sectionTables || {};
      sectionTablesRef.current = nextTables;
      setSectionTables(nextTables);
    };
    document.addEventListener('eaudit:lead-balance:tables-persisted', handleTablesPersisted);
    return () => {
      document.removeEventListener('eaudit:lead-balance:tables-persisted', handleTablesPersisted);
    };
  }, [isLeadBalance, messageId]);

  useEffect(() => {
    return () => {
      if (openPersistTimerRef.current) {
        window.clearTimeout(openPersistTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isLeadBalance && leadResult) {
      registerLeadBalanceContext(rootRef.current, leadResult.results, fileName || 'lead_balance', sectionTables);
    }
  }, [isLeadBalance, leadResult, fileName, sectionTables]);

  const toggleSection = (key: string) => {
    const wasOpen = Boolean(openSectionsRef.current[key]);
    let capturedSectionTables = sectionTablesRef.current;
    let capturedEdit = false;

    if (wasOpen && rootRef.current) {
      const secEl = rootRef.current.querySelector(`[data-lead-section-id="${key}"]`);
      if (secEl) {
        const tables = Array.from(secEl.querySelectorAll('table'));
        const shouldCapture = tables.length > 0 && (Boolean(capturedSectionTables[key]) || tables.some((t) => t.hasAttribute('data-lead-table-edited') || Boolean(t.querySelector('[contenteditable], [data-editable], select, input'))));
        if (shouldCapture) {
          tables.forEach((t) => t.setAttribute('data-lead-table-edited', 'true'));
          const tableHtml = tables.map((t) => serializeCleanTableHtml(t)).join('\n');
          if (capturedSectionTables[key]?.tableHtml !== tableHtml) {
            capturedSectionTables = {
              ...capturedSectionTables,
              [key]: { tableHtml, updatedAt: Date.now() },
            };
            sectionTablesRef.current = capturedSectionTables;
            setSectionTables(capturedSectionTables);
            capturedEdit = true;
          }
        }
      }
      delete frozenOverrideAtOpenRef.current[key];
    } else if (!wasOpen) {
      frozenOverrideAtOpenRef.current[key] = capturedSectionTables[key]?.tableHtml ?? null;
    }

    const nextOpen = { ...openSectionsRef.current, [key]: !wasOpen };
    openSectionsRef.current = nextOpen;
    setOpenSections(nextOpen);

    if (isLeadBalance && leadResult && messageId && onSaveLeadBalanceData) {
      const persistNow = () => {
        const now = Date.now();
        lastPersistedAtRef.current = now;
        onSaveLeadBalanceData(
          messageId,
          {
            fileName: fileName || 'lead_balance',
            results: leadResult.results,
            openSections: openSectionsRef.current,
            sectionTables: sectionTablesRef.current,
            source: leadSourceRef.current,
            updatedAt: now,
          },
          { syncOnly: true }
        );
      };

      if (openPersistTimerRef.current) {
        window.clearTimeout(openPersistTimerRef.current);
        openPersistTimerRef.current = null;
      }

      if (capturedEdit) {
        persistNow();
      } else {
        openPersistTimerRef.current = window.setTimeout(() => {
          openPersistTimerRef.current = null;
          persistNow();
        }, 250);
      }
    }
  };

  const getSectionOverrideHtml = (key: string): string | null => {
    if (Object.prototype.hasOwnProperty.call(frozenOverrideAtOpenRef.current, key)) {
      return frozenOverrideAtOpenRef.current[key];
    }
    return sectionTables[key]?.tableHtml ?? null;
  };

  const persistComputedSampling = (accordionData: EchantillonnageAccordionData, sourceName: string, methodUsed: string) => {
    const now = Date.now();
    lastSamplingPersistedAtRef.current = now;
    setSamplingData(accordionData);

    if (messageId && onSaveSamplingData) {
      onSaveSamplingData(
        messageId,
        {
          accordionData,
          openSections: {
            cover: true,
            statistics: true,
            description: false,
            source: false,
            result: true,
          },
          sectionTables: {},
          source: 'widget',
          updatedAt: now,
        },
        { syncOnly: true }
      );
    }

    document.dispatchEvent(
      new CustomEvent('claraverse:echantillonnage:success', {
        detail: {
          filename: sourceName,
          method: methodUsed,
          sampleSize: accordionData.statistics?.sample_size,
          populationSize: accordionData.statistics?.population_size,
          timestamp: now,
        },
      })
    );
  };

  const executeSamplingOrAnalysis = (tableInput: SamplingInputTable, targetMethod: string, sourceFileName: string) => {
    const analysisMethods = new Set(['duplicates', 'gaps', 'benford', 'threshold', 'weekend', 'round_amounts', 'outliers', 'period_changes']);

    if (targetMethod === 'calculate-size') {
      const effectivePop = tableInput.rows.length > 0 ? tableInput.rows.length : popSizeInput;
      const calcRes = calculateSampleSizeLocal({
        populationSize: effectivePop,
        confidenceLevel: confidenceInput,
        tolerableError: tolerableErrorInput,
        expectedError: expectedErrorInput,
      });
      persistComputedSampling(calcRes.accordionData, sourceFileName || 'Calcul taille', targetMethod);
      return;
    }

    if (analysisMethods.has(targetMethod)) {
      const analysisRes = performAnalysisLocal(tableInput, {
        method: targetMethod as AnalysisMethodKey,
        amountColumn: columnInput || undefined,
        sequenceColumn: columnInput || undefined,
        dateColumn: columnInput || undefined,
        threshold: thresholdInput,
        zScoreThreshold: zScoreInput,
        filename: sourceFileName,
      });
      persistComputedSampling(analysisRes.accordionData, sourceFileName, targetMethod);
      return;
    }

    const parsedFixed = fixedInput
      .split(',')
      .map((s) => Number.parseInt(s.trim(), 10))
      .filter((n) => Number.isFinite(n) && n >= 0);

    const samplingRes = performSamplingLocal(tableInput, {
      method: targetMethod,
      sampleSize: sizeInput,
      interval: intervalInput,
      confidenceLevel: confidenceInput,
      tolerableError: tolerableErrorInput,
      expectedError: expectedErrorInput,
      monetaryColumn: targetMethod === 'monetary' || targetMethod === 'mus' ? columnInput : undefined,
      stratifyColumn: targetMethod === 'stratified' ? columnInput : undefined,
      fixedRecords: parsedFixed.length > 0 ? parsedFixed : [0, 5, 10],
      filename: sourceFileName,
    });
    persistComputedSampling(samplingRes.accordionData, sourceFileName, targetMethod);
  };

  const handleCalculateSizeOnly = () => {
    setError('');
    try {
      const calcRes = calculateSampleSizeLocal({
        populationSize: popSizeInput,
        confidenceLevel: confidenceInput,
        tolerableError: tolerableErrorInput,
        expectedError: expectedErrorInput,
      });
      persistComputedSampling(calcRes.accordionData, fileName || 'Calcul taille échantillon', 'calculate-size');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du calcul.');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setError('');
    setIsProcessing(true);
    try {
      if (isLeadBalance) {
        const computed = await computeLeadBalanceFromFile(file);
        const nextOpen = { common_accounts: false, only_n: false, only_n_1: false };
        const now = Date.now();
        lastPersistedAtRef.current = now;
        leadSourceRef.current = 'widget';
        frozenOverrideAtOpenRef.current = {};
        sectionTablesRef.current = {};
        openSectionsRef.current = nextOpen;

        setFileName(file.name);
        setLeadResult(computed);
        setOpenSections(nextOpen);
        setSectionTables({});

        if (messageId && onSaveLeadBalanceData) {
          onSaveLeadBalanceData(
            messageId,
            {
              fileName: file.name,
              results: computed.results,
              openSections: nextOpen,
              sectionTables: {},
              source: 'widget',
              updatedAt: now,
            },
            { syncOnly: true }
          );
        }

        document.dispatchEvent(
          new CustomEvent('claraverse:lead-balance:success', {
            detail: {
              filename: file.name,
              timestamp: now,
              results: computed.results,
            },
          })
        );
      } else if (isDataAnalyst) {
        const parsed = await parseSamplingDataFile(file);
        setFileName(file.name);
        setHeaders(parsed.headers);
        setSamplingTableInput(parsed);
        setPopSizeInput(parsed.rows.length);
        executeSamplingOrAnalysis(parsed, activeMethod, file.name);
      } else {
        const buffer = await file.arrayBuffer();
        const wb = XLSX.read(buffer, { type: 'array' });
        const firstSheet = wb.SheetNames[0];
        if (!firstSheet) throw new Error('Aucune feuille trouvée dans le classeur.');
        const ws = wb.Sheets[firstSheet];
        const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
        if (jsonRows.length === 0) throw new Error('La feuille Excel est vide.');
        const cols = Object.keys(jsonRows[0]);
        setFileName(file.name);
        setHeaders(cols);
        setRows(jsonRows);
        setSampledRows(jsonRows.slice(0, 50));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de lire le fichier Excel.');
    } finally {
      setIsProcessing(false);
      input.value = '';
    }
  };

  const handleExportSample = () => {
    if (isLeadBalance) {
      if (!leadResult) return;
      exportLeadBalanceToExcel(leadResult.results, fileName || 'lead_balance');
      return;
    }
    if (isDataAnalyst && samplingData) {
      exportEchantillonnageToExcel(samplingData, fileName || samplingData.filename);
      return;
    }
    if (sampledRows.length === 0) return;
    const ws = XLSX.utils.json_to_sheet(sampledRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Résultat');
    XLSX.writeFile(wb, `eaudit-resultat-${Date.now()}.xlsx`);
  };

  const syscohadaGrouped = useMemo(() => {
    if (!leadResult) return null;
    const common = leadResult.results.common_accounts;
    const buildGroup = (type: 'bilan' | 'resultat', nature: SyscohadaSectionConfig['nature']) =>
      SYSCOHADA_SECTIONS.filter((sec) => sec.type === type && sec.nature === nature)
        .map((section) => {
          const accounts = filterAccountsBySyscohadaSection(common, section);
          const totalN = accounts.reduce((sum, acc) => sum + acc.Solde_N, 0);
          const totalN1 = accounts.reduce((sum, acc) => sum + acc.Solde_N_1, 0);
          const totalEcart = accounts.reduce((sum, acc) => sum + acc.Ecart, 0);
          return { section, accounts, totalN, totalN1, totalEcart };
        })
        .filter((item) => item.accounts.length > 0);

    return {
      actif: buildGroup('bilan', 'actif'),
      passif: buildGroup('bilan', 'passif'),
      charge: buildGroup('resultat', 'charge'),
      produit: buildGroup('resultat', 'produit'),
    };
  }, [leadResult]);

  const renderSyscohadaSectionList = (
    items: Array<{
      section: SyscohadaSectionConfig;
      accounts: LeadBalanceCommonAccount[];
      totalN: number;
      totalN1: number;
      totalEcart: number;
    }>,
    sheetN: string,
    sheetN1: string
  ) => {
    if (items.length === 0) {
      return <div className='px-3 py-2 text-xs text-gray-500 dark:text-gray-400 italic'>Aucun compte dans cette catégorie.</div>;
    }
    return items.map(({ section, accounts, totalN, totalN1, totalEcart }) => {
      const isOpen = Boolean(openSections[section.id]);
      const ecartPositive = totalEcart >= 0;
      return (
        <div key={section.id} data-lead-section-id={section.id} data-lead-section-title={section.title} className='border border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden bg-white dark:bg-gray-900'>
          <button type='button' onClick={() => toggleSection(section.id)} className='w-full flex items-center justify-between px-3.5 py-2.5 text-left text-xs sm:text-sm font-medium bg-gray-50 hover:bg-gray-100 dark:bg-gray-800/80 dark:hover:bg-gray-800 text-gray-800 dark:text-gray-100 transition-colors cursor-pointer'>
            <span className='flex items-center gap-2'>
              <span>{section.icon}</span>
              <span>
                {section.title} ({accounts.length} comptes)
              </span>
            </span>
            <span className='flex items-center gap-3'>
              <span className={`hidden sm:inline text-xs font-semibold ${ecartPositive ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>Écart: {formatBalanceNumber(totalEcart)}</span>
              <ChevronRight className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-90' : ''}`} />
            </span>
          </button>

          {isOpen && (
            <div className='border-t border-gray-200 dark:border-gray-700'>
              <div className='flex flex-wrap gap-4 px-3.5 py-2 text-xs bg-gray-50/70 dark:bg-gray-800/40 border-b border-gray-200 dark:border-gray-700'>
                <span>
                  <strong>Total {sheetN}:</strong> {formatBalanceNumber(totalN)}
                </span>
                <span>
                  <strong>Total {sheetN1}:</strong> {formatBalanceNumber(totalN1)}
                </span>
                <span className={ecartPositive ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-red-600 dark:text-red-400 font-semibold'}>
                  <strong>Écart:</strong> {formatBalanceNumber(totalEcart)}
                </span>
              </div>
              <div className='overflow-x-auto max-h-96'>
                {(() => {
                  const overrideHtml = getSectionOverrideHtml(section.id);
                  if (overrideHtml) {
                    return <PersistedLeadTableHost tableHtml={overrideHtml} />;
                  }
                  return (
                    <table className='min-w-full text-xs border-collapse'>
                      <thead className='bg-gray-800 text-white sticky top-0'>
                        <tr>
                          <th className='px-3 py-2 text-left font-semibold'>Compte</th>
                          <th className='px-3 py-2 text-left font-semibold'>Intitulé</th>
                          <th className='px-3 py-2 text-right font-semibold'>Solde {sheetN}</th>
                          <th className='px-3 py-2 text-right font-semibold'>Solde {sheetN1}</th>
                          <th className='px-3 py-2 text-right font-semibold'>Écart</th>
                          <th className='px-3 py-2 text-right font-semibold'>Var %</th>
                        </tr>
                      </thead>
                      <tbody className='divide-y divide-gray-200 dark:divide-gray-700'>
                        {accounts.map((acc) => {
                          const pos = acc.Ecart >= 0;
                          const varStr = acc.Variation !== null && Number.isFinite(acc.Variation) ? `${acc.Variation.toFixed(2)}%` : 'N/A';
                          return (
                            <tr key={acc.Compte} className='hover:bg-gray-50 dark:hover:bg-gray-800/60'>
                              <td className='px-3 py-1.5 font-mono text-gray-900 dark:text-gray-100'>{acc.Compte}</td>
                              <td className='px-3 py-1.5 text-gray-800 dark:text-gray-200'>{acc.Intitule_N}</td>
                              <td className='px-3 py-1.5 text-right font-mono'>{formatBalanceNumber(acc.Solde_N)}</td>
                              <td className='px-3 py-1.5 text-right font-mono'>{formatBalanceNumber(acc.Solde_N_1)}</td>
                              <td className={`px-3 py-1.5 text-right font-mono font-semibold ${pos ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>{formatBalanceNumber(acc.Ecart)}</td>
                              <td className={`px-3 py-1.5 text-right font-mono font-semibold ${pos ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>{varStr}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className='bg-gray-100 dark:bg-gray-800 font-semibold border-t-2 border-gray-400 dark:border-gray-600'>
                          <td colSpan={2} className='px-3 py-2'>
                            TOTAL {section.title}
                          </td>
                          <td className='px-3 py-2 text-right font-mono'>{formatBalanceNumber(totalN)}</td>
                          <td className='px-3 py-2 text-right font-mono'>{formatBalanceNumber(totalN1)}</td>
                          <td className={`px-3 py-2 text-right font-mono ${ecartPositive ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>{formatBalanceNumber(totalEcart)}</td>
                          <td />
                        </tr>
                      </tfoot>
                    </table>
                  );
                })()}
              </div>
            </div>
          )}
        </div>
      );
    });
  };

  const sheetN = leadResult?.results.totals.sheet_names.n || 'N';
  const sheetN1 = leadResult?.results.totals.sheet_names.n_1 || 'N-1';
  const canExport = isLeadBalance ? Boolean(leadResult) : isDataAnalyst ? Boolean(samplingData) : sampledRows.length > 0;

  return (
    <div ref={rootRef} className='local-excel-widget mt-3 p-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/60 space-y-3'>
      <div className='flex items-center justify-between flex-wrap gap-2'>
        <div className='flex items-center gap-2 text-sm font-semibold text-gray-800 dark:text-gray-100'>
          <FileSpreadsheet className='w-4 h-4 text-[#800020] dark:text-[#ff6b5b]' />
          <span>{isDataAnalyst ? `Data Analyst — ${METHOD_LABELS[activeMethod] || activeMethod}` : isLeadBalance ? 'Lead Balance SYSCOHADA (Balance N vs N-1)' : 'Import Balance / Données Excel'}</span>
        </div>

        <div className='flex items-center gap-2 flex-wrap'>
          {isDataAnalyst && (
            <select
              value={activeMethod}
              onChange={(e) => {
                const nextM = e.target.value;
                setActiveMethod(nextM);
                if (samplingTableInput && nextM !== 'calculate-size') {
                  try {
                    executeSamplingOrAnalysis(samplingTableInput, nextM, fileName);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Erreur');
                  }
                }
              }}
              className='px-2 py-1 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-xs text-gray-800 dark:text-gray-100'
            >
              <optgroup label='Échantillonnage Audit'>
                <option value='random'>Aléatoire simple</option>
                <option value='systematic'>Systématique</option>
                <option value='monetary'>Monétaire (MUS)</option>
                <option value='stratified'>Stratifié</option>
                <option value='fixed'>Enregistrements fixes</option>
                <option value='with_replacement'>Avec remise</option>
                <option value='calculate-size'>Calculer taille échantillon</option>
              </optgroup>
              <optgroup label='Analyse & Détection Fraude'>
                <option value='duplicates'>Détection doublons</option>
                <option value='gaps'>Trous de séquence</option>
                <option value='benford'>Loi de Benford</option>
                <option value='threshold'>Seuil de détection</option>
                <option value='weekend'>Transactions week-end</option>
                <option value='round_amounts'>Montants ronds</option>
                <option value='outliers'>Valeurs aberrantes</option>
                <option value='period_changes'>Variations périodiques</option>
              </optgroup>
            </select>
          )}

          {isDataAnalyst && activeMethod !== 'calculate-size' && (
            <>
              {['random', 'systematic', 'monetary', 'mus', 'stratified', 'with_replacement'].includes(activeMethod) && (
                <label className='flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300'>
                  <span>Taille :</span>
                  <input type='number' min={1} value={sizeInput} onChange={(e) => setSizeInput(Math.max(1, Number(e.target.value) || 1))} className='w-16 px-2 py-1 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-xs' />
                </label>
              )}

              {activeMethod === 'systematic' && (
                <label className='flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300'>
                  <span>Intervalle :</span>
                  <input type='number' min={1} value={intervalInput} onChange={(e) => setIntervalInput(Math.max(1, Number(e.target.value) || 1))} className='w-16 px-2 py-1 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-xs' />
                </label>
              )}

              {activeMethod === 'fixed' && (
                <label className='flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300'>
                  <span>Indices :</span>
                  <input type='text' value={fixedInput} onChange={(e) => setFixedInput(e.target.value)} placeholder='0, 5, 10' className='w-28 px-2 py-1 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-xs' />
                </label>
              )}

              {['monetary', 'mus', 'stratified', 'gaps', 'benford', 'threshold', 'weekend', 'round_amounts', 'outliers', 'period_changes'].includes(activeMethod) && (
                <label className='flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300'>
                  <span>Colonne :</span>
                  {headers.length > 0 ? (
                    <select value={columnInput} onChange={(e) => setColumnInput(e.target.value)} className='px-2 py-1 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-xs'>
                      <option value=''>Auto-détection</option>
                      {headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input type='text' value={columnInput} onChange={(e) => setColumnInput(e.target.value)} placeholder='Auto' className='w-24 px-2 py-1 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-xs' />
                  )}
                </label>
              )}

              {activeMethod === 'threshold' && (
                <label className='flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300'>
                  <span>Seuil :</span>
                  <input type='number' min={1} value={thresholdInput} onChange={(e) => setThresholdInput(Math.max(1, Number(e.target.value) || 10000))} className='w-20 px-2 py-1 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-xs' />
                </label>
              )}

              {activeMethod === 'outliers' && (
                <label className='flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300'>
                  <span>Z-Score :</span>
                  <input type='number' step='0.5' min={0.5} value={zScoreInput} onChange={(e) => setZScoreInput(Math.max(0.5, Number(e.target.value) || 3))} className='w-16 px-2 py-1 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-xs' />
                </label>
              )}

              {samplingTableInput && (
                <button
                  type='button'
                  onClick={() => {
                    setError('');
                    try {
                      executeSamplingOrAnalysis(samplingTableInput, activeMethod, fileName);
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Erreur');
                    }
                  }}
                  className='inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-800 text-white text-xs font-medium cursor-pointer transition-colors'
                >
                  <Play className='w-3 h-3' />
                  <span>Recalculer</span>
                </button>
              )}
            </>
          )}

          {activeMethod !== 'calculate-size' && (
            <label className='inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#800020] hover:bg-[#a31535] text-white text-xs font-medium cursor-pointer transition-colors'>
              <Upload className='w-3.5 h-3.5' />
              <span>{isProcessing ? 'Calcul en cours...' : fileName ? 'Changer le fichier' : isLeadBalance ? 'Sélectionner Balance (.xlsx/.xls)' : 'Sélectionner Excel (.xlsx/.csv)'}</span>
              <input type='file' accept={isLeadBalance ? '.xlsx,.xls' : '.xlsx,.xls,.csv'} className='hidden' onChange={handleFileChange} />
            </label>
          )}

          {canExport && (
            <button type='button' onClick={handleExportSample} className='inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer transition-colors'>
              <Download className='w-3.5 h-3.5' />
              <span>{isLeadBalance || isDataAnalyst ? 'Exporter Excel (.xlsx)' : `Exporter (${sampledRows.length})`}</span>
            </button>
          )}
        </div>
      </div>

      {isDataAnalyst && activeMethod === 'calculate-size' && (
        <div className='p-3 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 flex flex-wrap items-end gap-3 text-xs'>
          <label className='flex flex-col gap-1'>
            <span className='font-semibold text-gray-700 dark:text-gray-300'>Taille population (N)</span>
            <input type='number' min={1} value={popSizeInput} onChange={(e) => setPopSizeInput(Math.max(1, Number(e.target.value) || 1))} className='w-28 px-2.5 py-1.5 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800' />
          </label>
          <label className='flex flex-col gap-1'>
            <span className='font-semibold text-gray-700 dark:text-gray-300'>Confiance (0.90 / 0.95 / 0.99)</span>
            <select value={confidenceInput} onChange={(e) => setConfidenceInput(Number(e.target.value))} className='px-2.5 py-1.5 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800'>
              <option value={0.9}>90 %</option>
              <option value={0.95}>95 %</option>
              <option value={0.99}>99 %</option>
            </select>
          </label>
          <label className='flex flex-col gap-1'>
            <span className='font-semibold text-gray-700 dark:text-gray-300'>Erreur tolérable (ex: 0.05)</span>
            <input type='number' step='0.01' min={0.01} max={0.5} value={tolerableErrorInput} onChange={(e) => setTolerableErrorInput(Number(e.target.value) || 0.05)} className='w-24 px-2.5 py-1.5 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800' />
          </label>
          <label className='flex flex-col gap-1'>
            <span className='font-semibold text-gray-700 dark:text-gray-300'>Erreur attendue (ex: 0.01)</span>
            <input type='number' step='0.01' min={0} max={0.5} value={expectedErrorInput} onChange={(e) => setExpectedErrorInput(Number(e.target.value) || 0.01)} className='w-24 px-2.5 py-1.5 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800' />
          </label>
          <button type='button' onClick={handleCalculateSizeOnly} className='inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#800020] hover:bg-[#a31535] text-white font-semibold cursor-pointer transition-colors'>
            <Calculator className='w-3.5 h-3.5' />
            <span>Calculer la taille optimale</span>
          </button>
        </div>
      )}

      {isDataAnalyst && !samplingData && activeMethod !== 'calculate-size' && !error && (
        <div className='text-xs text-gray-600 dark:text-gray-400'>
          Importez un fichier Excel (.xlsx, .xls) ou CSV pour exécuter l&apos;analyse <strong>{METHOD_LABELS[activeMethod] || activeMethod}</strong> en JavaScript côté navigateur et afficher l&apos;accordéon complet (Statistiques, Description, Données source, Résultats).
        </div>
      )}

      {isLeadBalance && !leadResult && !error && (
        <div className='text-xs text-gray-600 dark:text-gray-400'>
          Importez un classeur Excel contenant au moins 2 onglets (<strong>Onglet 1 : Balance N</strong> et <strong>Onglet 2 : Balance N-1</strong>) avec les colonnes Numéro/Compte, Intitulé, Solde Débit et Solde Crédit. Traitement 100% local en JavaScript.
        </div>
      )}

      {error && <div className='text-xs text-red-600 dark:text-red-400 font-medium'>{error}</div>}

      {isLeadBalance && leadResult && syscohadaGrouped && (
        <div className='space-y-4'>
          <div className='rounded-xl overflow-hidden border border-[#6b1102]/30 bg-gradient-to-r from-[#800020] to-[#600018] text-white px-4 py-3'>
            <div className='text-sm sm:text-base font-bold'>Lead par Section Comptable - SYSCOHADA Révisé</div>
            <div className='text-xs opacity-90 mt-0.5'>
              Fichier : <strong>{fileName}</strong> · Analyse comparative <strong>{sheetN}</strong> vs <strong>{sheetN1}</strong>
            </div>
            <div className='grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 text-xs'>
              <div className='bg-white/10 rounded-lg px-2.5 py-1.5'>
                <div className='opacity-80'>Comptes communs</div>
                <div className='font-bold text-sm'>{leadResult.results.totals.common.count}</div>
              </div>
              <div className='bg-white/10 rounded-lg px-2.5 py-1.5'>
                <div className='opacity-80'>Nouveaux ({sheetN})</div>
                <div className='font-bold text-sm'>{leadResult.results.totals.only_n.count}</div>
              </div>
              <div className='bg-white/10 rounded-lg px-2.5 py-1.5'>
                <div className='opacity-80'>Supprimés ({sheetN1})</div>
                <div className='font-bold text-sm'>{leadResult.results.totals.only_n_1.count}</div>
              </div>
              <div className='bg-white/10 rounded-lg px-2.5 py-1.5'>
                <div className='opacity-80'>Écart global commun</div>
                <div className='font-bold text-sm'>{formatBalanceNumber(leadResult.results.totals.common.ecart)}</div>
              </div>
            </div>
          </div>

          <div className='border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden bg-white dark:bg-gray-900'>
            <div className='px-4 py-2.5 bg-slate-800 text-white font-bold text-xs sm:text-sm'>COMPTES DE BILAN</div>
            <div className='p-3 space-y-3'>
              <div className='space-y-2'>
                <div className='px-3 py-1.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 font-semibold text-xs'>ACTIF</div>
                {renderSyscohadaSectionList(syscohadaGrouped.actif, sheetN, sheetN1)}
              </div>
              <div className='space-y-2'>
                <div className='px-3 py-1.5 rounded-md bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 font-semibold text-xs'>PASSIF</div>
                {renderSyscohadaSectionList(syscohadaGrouped.passif, sheetN, sheetN1)}
              </div>
            </div>
          </div>

          <div className='border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden bg-white dark:bg-gray-900'>
            <div className='px-4 py-2.5 bg-emerald-700 text-white font-bold text-xs sm:text-sm'>COMPTE DE RÉSULTAT</div>
            <div className='p-3 space-y-3'>
              <div className='space-y-2'>
                <div className='px-3 py-1.5 rounded-md bg-red-50 dark:bg-red-950/60 text-red-800 dark:text-red-300 font-semibold text-xs'>CHARGES</div>
                {renderSyscohadaSectionList(syscohadaGrouped.charge, sheetN, sheetN1)}
              </div>
              <div className='space-y-2'>
                <div className='px-3 py-1.5 rounded-md bg-green-50 dark:bg-green-950/60 text-green-800 dark:text-green-300 font-semibold text-xs'>PRODUITS</div>
                {renderSyscohadaSectionList(syscohadaGrouped.produit, sheetN, sheetN1)}
              </div>
            </div>
          </div>

          <div className='space-y-2.5'>
            <div data-lead-section-id='common_accounts' data-lead-section-title='Comptes communs' className='border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden bg-white dark:bg-gray-900'>
              <button type='button' onClick={() => toggleSection('common_accounts')} className='w-full flex items-center justify-between px-4 py-2.5 bg-gradient-to-r from-[#800020] to-[#600018] text-white text-xs sm:text-sm font-semibold cursor-pointer'>
                <span>1. Comptes communs aux deux périodes ({leadResult.results.totals.common.count} comptes)</span>
                <ChevronRight className={`w-4 h-4 transition-transform ${openSections.common_accounts ? 'rotate-90' : ''}`} />
              </button>
              {openSections.common_accounts && (
                <div>
                  <div className='px-4 py-2 text-xs bg-emerald-50 dark:bg-emerald-950/40 border-b border-gray-200 dark:border-gray-700 flex flex-wrap gap-4'>
                    <span>
                      <strong>Total Solde {sheetN}:</strong> {formatBalanceNumber(leadResult.results.totals.common.solde_n)}
                    </span>
                    <span>
                      <strong>Total Solde {sheetN1}:</strong> {formatBalanceNumber(leadResult.results.totals.common.solde_n_1)}
                    </span>
                    <span className={leadResult.results.totals.common.ecart >= 0 ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-red-600 dark:text-red-400 font-semibold'}>
                      <strong>Écart:</strong> {formatBalanceNumber(leadResult.results.totals.common.ecart)}
                    </span>
                  </div>
                  <div className='overflow-x-auto max-h-96'>
                    {(() => {
                      const overrideHtml = getSectionOverrideHtml('common_accounts');
                      if (overrideHtml) {
                        return <PersistedLeadTableHost tableHtml={overrideHtml} />;
                      }
                      return (
                        <table className='min-w-full text-xs border-collapse'>
                          <thead className='bg-gray-800 text-white sticky top-0'>
                            <tr>
                              <th className='px-2.5 py-2 text-left'>Compte</th>
                              <th className='px-2.5 py-2 text-left'>Intitulé {sheetN}</th>
                              <th className='px-2.5 py-2 text-left'>Intitulé {sheetN1}</th>
                              <th className='px-2.5 py-2 text-right'>Solde Débit {sheetN}</th>
                              <th className='px-2.5 py-2 text-right'>Solde Crédit {sheetN}</th>
                              <th className='px-2.5 py-2 text-right'>Solde Net {sheetN}</th>
                              <th className='px-2.5 py-2 text-right'>Solde Débit {sheetN1}</th>
                              <th className='px-2.5 py-2 text-right'>Solde Crédit {sheetN1}</th>
                              <th className='px-2.5 py-2 text-right'>Solde Net {sheetN1}</th>
                              <th className='px-2.5 py-2 text-right'>Écart</th>
                              <th className='px-2.5 py-2 text-right'>Variation %</th>
                            </tr>
                          </thead>
                          <tbody className='divide-y divide-gray-200 dark:divide-gray-700'>
                            {leadResult.results.common_accounts.map((row) => {
                              const pos = row.Ecart >= 0;
                              const varStr = row.Variation !== null && Number.isFinite(row.Variation) ? `${row.Variation.toFixed(2)}%` : 'N/A';
                              return (
                                <tr key={row.Compte} className='hover:bg-gray-50 dark:hover:bg-gray-800/60'>
                                  <td className='px-2.5 py-1.5 font-mono'>{row.Compte}</td>
                                  <td className='px-2.5 py-1.5'>{row.Intitule_N}</td>
                                  <td className='px-2.5 py-1.5'>{row.Intitule_N_1}</td>
                                  <td className='px-2.5 py-1.5 text-right font-mono'>{formatBalanceNumber(row.Solde_Debit_N)}</td>
                                  <td className='px-2.5 py-1.5 text-right font-mono'>{formatBalanceNumber(row.Solde_Credit_N)}</td>
                                  <td className='px-2.5 py-1.5 text-right font-mono font-semibold'>{formatBalanceNumber(row.Solde_N)}</td>
                                  <td className='px-2.5 py-1.5 text-right font-mono'>{formatBalanceNumber(row.Solde_Debit_N_1)}</td>
                                  <td className='px-2.5 py-1.5 text-right font-mono'>{formatBalanceNumber(row.Solde_Credit_N_1)}</td>
                                  <td className='px-2.5 py-1.5 text-right font-mono font-semibold'>{formatBalanceNumber(row.Solde_N_1)}</td>
                                  <td className={`px-2.5 py-1.5 text-right font-mono font-semibold ${pos ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>{formatBalanceNumber(row.Ecart)}</td>
                                  <td className={`px-2.5 py-1.5 text-right font-mono font-semibold ${pos ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>{varStr}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      );
                    })()}
                  </div>
                </div>
              )}
            </div>

            <div data-lead-section-id='only_n' data-lead-section-title={`Nouveaux ${sheetN}`} className='border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden bg-white dark:bg-gray-900'>
              <button type='button' onClick={() => toggleSection('only_n')} className='w-full flex items-center justify-between px-4 py-2.5 bg-gradient-to-r from-[#800020] to-[#600018] text-white text-xs sm:text-sm font-semibold cursor-pointer'>
                <span>
                  2. Comptes uniquement en {sheetN} - Nouveaux ({leadResult.results.totals.only_n.count} comptes)
                </span>
                <ChevronRight className={`w-4 h-4 transition-transform ${openSections.only_n ? 'rotate-90' : ''}`} />
              </button>
              {openSections.only_n && (
                <div>
                  <div className='px-4 py-2 text-xs bg-amber-50 dark:bg-amber-950/40 border-b border-gray-200 dark:border-gray-700'>
                    <strong>Total Solde Net:</strong> {formatBalanceNumber(leadResult.results.totals.only_n.solde)}
                  </div>
                  <div className='overflow-x-auto max-h-80'>
                    {(() => {
                      const overrideHtml = getSectionOverrideHtml('only_n');
                      if (overrideHtml) {
                        return <PersistedLeadTableHost tableHtml={overrideHtml} />;
                      }
                      return (
                        <table className='min-w-full text-xs border-collapse'>
                          <thead className='bg-gray-800 text-white sticky top-0'>
                            <tr>
                              <th className='px-3 py-2 text-left'>Compte</th>
                              <th className='px-3 py-2 text-left'>Intitulé</th>
                              <th className='px-3 py-2 text-right'>Solde Débit</th>
                              <th className='px-3 py-2 text-right'>Solde Crédit</th>
                              <th className='px-3 py-2 text-right'>Solde Net</th>
                            </tr>
                          </thead>
                          <tbody className='divide-y divide-gray-200 dark:divide-gray-700'>
                            {leadResult.results.only_n.map((row) => (
                              <tr key={row.Compte} className='hover:bg-gray-50 dark:hover:bg-gray-800/60'>
                                <td className='px-3 py-1.5 font-mono'>{row.Compte}</td>
                                <td className='px-3 py-1.5'>{row.Intitule}</td>
                                <td className='px-3 py-1.5 text-right font-mono'>{formatBalanceNumber(row.Solde_Debit)}</td>
                                <td className='px-3 py-1.5 text-right font-mono'>{formatBalanceNumber(row.Solde_Credit)}</td>
                                <td className='px-3 py-1.5 text-right font-mono font-semibold'>{formatBalanceNumber(row.Solde_Net)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      );
                    })()}
                  </div>
                </div>
              )}
            </div>

            <div data-lead-section-id='only_n_1' data-lead-section-title={`Supprimés ${sheetN1}`} className='border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden bg-white dark:bg-gray-900'>
              <button type='button' onClick={() => toggleSection('only_n_1')} className='w-full flex items-center justify-between px-4 py-2.5 bg-gradient-to-r from-[#800020] to-[#600018] text-white text-xs sm:text-sm font-semibold cursor-pointer'>
                <span>
                  3. Comptes uniquement en {sheetN1} - Supprimés ({leadResult.results.totals.only_n_1.count} comptes)
                </span>
                <ChevronRight className={`w-4 h-4 transition-transform ${openSections.only_n_1 ? 'rotate-90' : ''}`} />
              </button>
              {openSections.only_n_1 && (
                <div>
                  <div className='px-4 py-2 text-xs bg-amber-50 dark:bg-amber-950/40 border-b border-gray-200 dark:border-gray-700'>
                    <strong>Total Solde Net:</strong> {formatBalanceNumber(leadResult.results.totals.only_n_1.solde)}
                  </div>
                  <div className='overflow-x-auto max-h-80'>
                    {(() => {
                      const overrideHtml = getSectionOverrideHtml('only_n_1');
                      if (overrideHtml) {
                        return <PersistedLeadTableHost tableHtml={overrideHtml} />;
                      }
                      return (
                        <table className='min-w-full text-xs border-collapse'>
                          <thead className='bg-gray-800 text-white sticky top-0'>
                            <tr>
                              <th className='px-3 py-2 text-left'>Compte</th>
                              <th className='px-3 py-2 text-left'>Intitulé</th>
                              <th className='px-3 py-2 text-right'>Solde Débit</th>
                              <th className='px-3 py-2 text-right'>Solde Crédit</th>
                              <th className='px-3 py-2 text-right'>Solde Net</th>
                            </tr>
                          </thead>
                          <tbody className='divide-y divide-gray-200 dark:divide-gray-700'>
                            {leadResult.results.only_n_1.map((row) => (
                              <tr key={row.Compte} className='hover:bg-gray-50 dark:hover:bg-gray-800/60'>
                                <td className='px-3 py-1.5 font-mono'>{row.Compte}</td>
                                <td className='px-3 py-1.5'>{row.Intitule}</td>
                                <td className='px-3 py-1.5 text-right font-mono'>{formatBalanceNumber(row.Solde_Debit)}</td>
                                <td className='px-3 py-1.5 text-right font-mono'>{formatBalanceNumber(row.Solde_Credit)}</td>
                                <td className='px-3 py-1.5 text-right font-mono font-semibold'>{formatBalanceNumber(row.Solde_Net)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      );
                    })()}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {isDataAnalyst && samplingData && <EchantillonnageAccordionRenderer data={samplingData} isDark={isDark} messageId={messageId} savedState={initialSamplingData} onSaveSamplingData={onSaveSamplingData} />}

      {!isLeadBalance && !isDataAnalyst && fileName && sampledRows.length > 0 && (
        <div className='space-y-2'>
          <div className='text-xs text-gray-600 dark:text-gray-400'>
            Fichier : <strong>{fileName}</strong> · {rows.length} ligne(s) totales · {sampledRows.length} ligne(s) affichée(s)
          </div>
          <div className='overflow-x-auto max-h-80 rounded-lg border border-gray-200 dark:border-gray-700'>
            <table className='min-w-full'>
              <thead>
                <tr>
                  {headers.map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sampledRows.map((row, idx) => (
                  <tr key={idx}>
                    {headers.map((h) => (
                      <td key={h}>{String(row[h] ?? '')}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default LocalExcelWidget;
