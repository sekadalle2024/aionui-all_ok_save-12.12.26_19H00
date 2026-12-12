import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { exportEchantillonnageToExcel, formatSamplingNumber, registerEchantillonnageContext, type EchantillonnageAccordionData, type EchantillonnageSavedData, type SamplingPersistedSectionTable } from '../utils/echantillonnageEngine';
import { serializeCleanTableHtml } from '../utils/tablePersistence';

interface EchantillonnageAccordionRendererProps {
  data: EchantillonnageAccordionData;
  isDark?: boolean;
  messageId?: string;
  savedState?: EchantillonnageSavedData | null;
  onSaveSamplingData?: (messageId: string, data: EchantillonnageSavedData, options?: { syncOnly?: boolean }) => void;
}

const METHOD_EMOJIS: Record<string, string> = {
  random: '🎲',
  systematic: '📏',
  monetary: '💰',
  mus: '💰',
  stratified: '📊',
  fixed: '📌',
  with_replacement: '🔄',
  'calculate-size': '📐',
  duplicates: '🔍',
  gaps: '🔢',
  benford: '📐',
  threshold: '🎯',
  weekend: '📅',
  round_amounts: '🔵',
  outliers: '📈',
  period_changes: '📉',
};

const STAT_LABELS: Record<string, string> = {
  population_size: 'Population',
  sample_size: 'Échantillon',
  sampling_rate: 'Taux de sondage',
  population_total: 'Total population',
  sample_total: 'Total échantillon',
  population_mean: 'Moyenne population',
  sample_mean: 'Moyenne échantillon',
  population_std: 'Écart-type pop.',
  sample_std: 'Écart-type éch.',
  estimated_total: 'Total extrapolé',
  total_records: 'Enregistrements',
  duplicate_records: 'Doublons détectés',
  unique_duplicate_groups: 'Groupes doublons',
  missing_count: 'Numéros manquants',
  chi_square: 'Chi-deux (χ²)',
  conformity: 'Conformité Benford',
  suspicious_count: 'Transactions suspectes',
  total_suspicious_amount: 'Montant suspect',
  weekend_transactions: 'Opérations week-end',
  round_amounts_count: 'Montants ronds',
  outliers_count: 'Valeurs aberrantes',
  periods_analyzed: 'Périodes analysées',
  suspicious_periods: 'Périodes suspectes',
};

const PersistedSamplingTableHost: React.FC<{ tableHtml: string }> = ({ tableHtml }) => {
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
          tbl.setAttribute('data-echantillonnage-table-edited', 'true');
          window.claraverseSyncAPI?.forceSaveTable(tbl);
        }
      });
    });
  }, [tableHtml]);

  return <div ref={hostRef} />;
};

const SamplingAccordionPanel: React.FC<{
  title: string;
  sectionId: string;
  sectionTitle?: string;
  isOpen: boolean;
  onToggle: () => void;
  isDark: boolean;
  index: number;
  totalPanels: number;
  children: React.ReactNode;
}> = ({ title, sectionId, sectionTitle, isOpen, onToggle, isDark, index, totalPanels, children }) => {
  const isFirst = index === 0;
  const isLast = index === totalPanels - 1;
  const activeGradient = 'linear-gradient(135deg, #800020 0%, #a31535 100%)';

  return (
    <div data-echantillonnage-section-id={sectionId} data-echantillonnage-section-title={sectionTitle || title}>
      <button
        type='button'
        onClick={onToggle}
        style={{
          background: isOpen ? activeGradient : isDark ? '#1e293b' : '#f8fafc',
          color: isOpen ? '#ffffff' : isDark ? '#e2e8f0' : '#800020',
          cursor: 'pointer',
          padding: '13px 18px',
          width: '100%',
          textAlign: 'left',
          border: 'none',
          borderTop: isFirst ? 'none' : `1px solid ${isDark ? '#334155' : '#cbd5e1'}`,
          outline: 'none',
          fontSize: '14px',
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderRadius: isFirst ? '8px 8px 0 0' : isLast && !isOpen ? '0 0 8px 8px' : '0',
        }}
        aria-expanded={isOpen}
      >
        <span>{title}</span>
        <span style={{ fontSize: '19px', fontWeight: 400, lineHeight: 1, minWidth: '20px', textAlign: 'center' }}>{isOpen ? '−' : '+'}</span>
      </button>

      {isOpen && (
        <div
          style={{
            background: isDark ? '#0f172a' : '#ffffff',
            borderRadius: isLast ? '0 0 8px 8px' : '0',
            borderTop: `1px solid ${isDark ? '#334155' : '#e2e8f0'}`,
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
};

const PaginatedSamplingDataTable: React.FC<{
  headers: string[];
  rows: string[][];
  isDark: boolean;
  overrideHtml?: string | null;
  emptyText: string;
}> = ({ headers, rows, isDark, overrideHtml, emptyText }) => {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [showAll, setShowAll] = useState(false);
  const pageSize = 50;

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      row.some((cell) =>
        String(cell ?? '')
          .toLowerCase()
          .includes(q)
      )
    );
  }, [rows, search]);

  useEffect(() => {
    setPage(1);
  }, [search, rows.length]);

  if (overrideHtml) {
    return (
      <div style={{ overflowX: 'auto', maxHeight: '440px', padding: '12px' }}>
        <PersistedSamplingTableHost tableHtml={overrideHtml} />
      </div>
    );
  }

  if (headers.length === 0 || rows.length === 0) {
    return <div style={{ padding: '18px', textAlign: 'center', fontSize: '13px', color: isDark ? '#94a3b8' : '#64748b' }}>{emptyText}</div>;
  }

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleRows = showAll ? filteredRows : filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div style={{ padding: '12px 14px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
        <input
          type='text'
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder='Filtrer dans la table...'
          style={{
            padding: '5px 10px',
            fontSize: '12px',
            borderRadius: '6px',
            border: `1px solid ${isDark ? '#475569' : '#cbd5e1'}`,
            background: isDark ? '#1e293b' : '#ffffff',
            color: isDark ? '#f8fafc' : '#0f172a',
            minWidth: '200px',
          }}
        />
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: isDark ? '#cbd5e1' : '#475569' }}>
          <span>{filteredRows.length} ligne(s)</span>
          {filteredRows.length > pageSize && (
            <button
              type='button'
              onClick={() => setShowAll((prev) => !prev)}
              style={{
                padding: '4px 8px',
                borderRadius: '5px',
                border: `1px solid ${isDark ? '#475569' : '#cbd5e1'}`,
                background: isDark ? '#1e293b' : '#f8fafc',
                color: isDark ? '#e2e8f0' : '#334155',
                cursor: 'pointer',
                fontSize: '11px',
              }}
            >
              {showAll ? 'Paginer (50/page)' : `Tout afficher (${filteredRows.length})`}
            </button>
          )}
        </div>
      </div>

      <div style={{ overflowX: 'auto', maxHeight: '420px', borderRadius: '6px', border: `1px solid ${isDark ? '#334155' : '#e2e8f0'}` }}>
        <table className='min-w-full border-collapse' style={{ width: '100%', fontSize: '12.5px' }}>
          <thead>
            <tr>
              {headers.map((h, idx) => (
                <th
                  key={`${h}-${idx}`}
                  style={{
                    padding: '9px 12px',
                    textAlign: 'left',
                    background: '#800020',
                    color: '#ffffff',
                    border: '1px solid #600018',
                    whiteSpace: 'nowrap',
                    fontWeight: 600,
                    position: 'sticky',
                    top: 0,
                  }}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row, rIdx) => (
              <tr key={rIdx} style={{ background: rIdx % 2 === 0 ? (isDark ? '#0f172a' : '#ffffff') : isDark ? '#1e293b' : '#f8fafc' }}>
                {headers.map((_, cIdx) => {
                  const rawCell = row[cIdx] ?? '';
                  const cellStr = String(rawCell);
                  const isAlert = cellStr.includes('⚠️') || cellStr.includes('SUSPECT') || cellStr.includes('MANQUANT') || cellStr.includes('NON CONFORME');
                  return (
                    <td
                      key={cIdx}
                      style={{
                        padding: '7px 12px',
                        border: `1px solid ${isDark ? '#334155' : '#e2e8f0'}`,
                        color: isAlert ? '#dc2626' : isDark ? '#e2e8f0' : '#0f172a',
                        background: isAlert ? (isDark ? 'rgba(220,38,38,0.18)' : '#fee2e2') : undefined,
                        fontWeight: isAlert ? 700 : undefined,
                      }}
                    >
                      {cellStr}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!showAll && totalPages > 1 && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px', marginTop: '8px', fontSize: '12px', color: isDark ? '#cbd5e1' : '#475569' }}>
          <button type='button' disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} style={{ padding: '4px 10px', borderRadius: '5px', border: `1px solid ${isDark ? '#475569' : '#cbd5e1'}`, cursor: safePage <= 1 ? 'not-allowed' : 'pointer', opacity: safePage <= 1 ? 0.5 : 1 }}>
            Précédent
          </button>
          <span>
            Page {safePage} / {totalPages}
          </span>
          <button type='button' disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} style={{ padding: '4px 10px', borderRadius: '5px', border: `1px solid ${isDark ? '#475569' : '#cbd5e1'}`, cursor: safePage >= totalPages ? 'not-allowed' : 'pointer', opacity: safePage >= totalPages ? 0.5 : 1 }}>
            Suivant
          </button>
        </div>
      )}
    </div>
  );
};

const EchantillonnageAccordionRenderer: React.FC<EchantillonnageAccordionRendererProps> = ({ data, isDark = false, messageId, savedState, onSaveSamplingData }) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const initialOpen = savedState?.openSections ?? {
    cover: true,
    statistics: true,
    description: false,
    source: false,
    result: true,
  };
  const [openSections, setOpenSections] = useState<Record<string, boolean>>(initialOpen);
  const [sectionTables, setSectionTables] = useState<Record<string, SamplingPersistedSectionTable>>(() => savedState?.sectionTables || {});

  const openSectionsRef = useRef(openSections);
  const sectionTablesRef = useRef(sectionTables);
  const frozenOverrideAtOpenRef = useRef<Record<string, string | null>>({});
  const openPersistTimerRef = useRef<number | null>(null);
  const lastUpdatedAtRef = useRef<number>(savedState?.updatedAt || 0);

  useEffect(() => {
    openSectionsRef.current = openSections;
  }, [openSections]);

  useEffect(() => {
    sectionTablesRef.current = sectionTables;
  }, [sectionTables]);

  useEffect(() => {
    registerEchantillonnageContext(rootRef.current, data, data.filename, sectionTables);
  }, [data, sectionTables]);

  useEffect(() => {
    if (!savedState) return;
    if (savedState.updatedAt <= lastUpdatedAtRef.current) return;
    lastUpdatedAtRef.current = savedState.updatedAt;
    if (savedState.openSections) {
      openSectionsRef.current = savedState.openSections;
      setOpenSections(savedState.openSections);
    }
    const nextTables = savedState.sectionTables || {};
    sectionTablesRef.current = nextTables;
    setSectionTables(nextTables);
  }, [savedState]);

  useEffect(() => {
    if (!messageId) return;
    const handleTablesPersisted = (ev: Event) => {
      const detail = (ev as CustomEvent<{ messageId?: string; samplingData?: EchantillonnageSavedData }>).detail;
      if (!detail || detail.messageId !== messageId || !detail.samplingData) return;
      lastUpdatedAtRef.current = detail.samplingData.updatedAt;
      const nextTables = detail.samplingData.sectionTables || {};
      sectionTablesRef.current = nextTables;
      setSectionTables(nextTables);
    };
    document.addEventListener('eaudit:echantillonnage:tables-persisted', handleTablesPersisted);
    return () => {
      document.removeEventListener('eaudit:echantillonnage:tables-persisted', handleTablesPersisted);
    };
  }, [messageId]);

  useEffect(() => {
    return () => {
      if (openPersistTimerRef.current) {
        window.clearTimeout(openPersistTimerRef.current);
      }
    };
  }, []);

  const toggleSection = (key: string) => {
    const wasOpen = Boolean(openSectionsRef.current[key]);
    let capturedSectionTables = sectionTablesRef.current;
    let capturedEdit = false;

    if (wasOpen && rootRef.current && (key === 'source' || key === 'result')) {
      const secEl = rootRef.current.querySelector(`[data-echantillonnage-section-id="${key}"]`);
      if (secEl) {
        const tables = Array.from(secEl.querySelectorAll('table'));
        const shouldCapture = tables.length > 0 && (Boolean(capturedSectionTables[key]) || tables.some((t) => t.hasAttribute('data-echantillonnage-table-edited') || Boolean(t.querySelector('[contenteditable], [data-editable], select, input'))));
        if (shouldCapture) {
          tables.forEach((t) => t.setAttribute('data-echantillonnage-table-edited', 'true'));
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
    } else if (!wasOpen && (key === 'source' || key === 'result')) {
      frozenOverrideAtOpenRef.current[key] = capturedSectionTables[key]?.tableHtml ?? null;
    }

    const nextOpen = { ...openSectionsRef.current, [key]: !wasOpen };
    openSectionsRef.current = nextOpen;
    setOpenSections(nextOpen);

    if (messageId && onSaveSamplingData) {
      const persistNow = () => {
        const now = Date.now();
        lastUpdatedAtRef.current = now;
        onSaveSamplingData(
          messageId,
          {
            accordionData: data,
            openSections: openSectionsRef.current,
            sectionTables: sectionTablesRef.current,
            source: savedState?.source || 'widget',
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
        }, 220);
      }
    }
  };

  const getSectionOverrideHtml = (key: string): string | null => {
    if (Object.prototype.hasOwnProperty.call(frozenOverrideAtOpenRef.current, key)) {
      return frozenOverrideAtOpenRef.current[key];
    }
    return sectionTables[key]?.tableHtml ?? null;
  };

  const emoji = METHOD_EMOJIS[data.methodKey] || '📊';
  const statEntries = Object.entries(data.statistics || {}).filter(([, val]) => val !== undefined && val !== null && typeof val !== 'object');
  const descEntries = Object.entries(data.description || {});
  const totalPanels = 5; // Cover + 4 required sections in exact order

  return (
    <div
      ref={rootRef}
      className='echantillonnage-accordion-widget'
      style={{
        margin: '12px 0',
        borderRadius: '8px',
        border: `1px solid ${isDark ? '#334155' : '#cbd5e1'}`,
        overflow: 'hidden',
        boxShadow: isDark ? '0 4px 20px rgba(0,0,0,0.4)' : '0 4px 20px rgba(0,0,0,0.08)',
      }}
    >
      {/* 0. Page de couverture (modèle CiaAccordionRenderer) */}
      <SamplingAccordionPanel title='📋 Couverture' sectionId='cover' sectionTitle='Couverture' isOpen={Boolean(openSections.cover)} onToggle={() => toggleSection('cover')} isDark={isDark} index={0} totalPanels={totalPanels}>
        <div
          style={{
            background: 'linear-gradient(135deg, #800020 0%, #a31535 100%)',
            color: '#ffffff',
            padding: '32px 24px',
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '10px',
          }}
        >
          <div style={{ fontSize: '36px', lineHeight: 1 }}>{emoji}</div>
          <div style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '2.5px', textTransform: 'uppercase', opacity: 0.85 }}>{data.type === 'analysis' ? 'Analyse de Données & Détection Fraude' : 'Échantillonnage Audit'}</div>
          <div style={{ fontSize: '22px', fontWeight: 800, lineHeight: 1.3 }}>{data.methodLabel}</div>
          {data.filename && <div style={{ fontSize: '12.5px', opacity: 0.9 }}>📄 {data.filename}</div>}
          <button
            type='button'
            onClick={() => exportEchantillonnageToExcel(data, data.filename)}
            style={{
              marginTop: '6px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 14px',
              borderRadius: '6px',
              border: '1px solid rgba(255,255,255,0.35)',
              background: 'rgba(255,255,255,0.16)',
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <Download className='w-3.5 h-3.5' />
            <span>Exporter Excel (.xlsx)</span>
          </button>
        </div>
      </SamplingAccordionPanel>

      {/* 1. Position 1 : Statistiques */}
      <SamplingAccordionPanel title='📈 Statistiques' sectionId='statistics' sectionTitle='Statistiques' isOpen={Boolean(openSections.statistics)} onToggle={() => toggleSection('statistics')} isDark={isDark} index={1} totalPanels={totalPanels}>
        <div style={{ padding: '16px' }}>
          {statEntries.length === 0 ? (
            <div style={{ fontSize: '13px', color: isDark ? '#94a3b8' : '#64748b' }}>Aucune statistique disponible.</div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: '10px' }}>
              {statEntries.map(([key, value]) => {
                const label = STAT_LABELS[key] || key.replace(/_/g, ' ');
                let displayVal = String(value);
                if (typeof value === 'number') {
                  displayVal = key === 'sampling_rate' || key === 'round_percentage' ? `${value.toFixed(2)} %` : formatSamplingNumber(value, Number.isInteger(value) ? 0 : 2);
                }
                return (
                  <div
                    key={key}
                    style={{
                      textAlign: 'center',
                      padding: '12px 10px',
                      background: isDark ? '#1e293b' : '#fdf2f4',
                      borderRadius: '8px',
                      border: `1px solid ${isDark ? '#334155' : '#f5ccd4'}`,
                    }}
                  >
                    <div style={{ fontSize: '10.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', color: isDark ? '#cbd5e1' : '#64748b' }}>{label}</div>
                    <div style={{ fontSize: '18px', fontWeight: 800, color: isDark ? '#fda4af' : '#800020', marginTop: '4px' }}>{displayVal}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </SamplingAccordionPanel>

      {/* 2. Position 2 : Description */}
      <SamplingAccordionPanel title='📝 Description' sectionId='description' sectionTitle='Description' isOpen={Boolean(openSections.description)} onToggle={() => toggleSection('description')} isDark={isDark} index={2} totalPanels={totalPanels}>
        <div style={{ padding: '14px 16px' }}>
          <div style={{ display: 'grid', gap: '8px' }}>
            {descEntries.map(([key, val]) => (
              <div
                key={key}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '2px',
                  padding: '9px 12px',
                  borderRadius: '6px',
                  background: isDark ? '#1e293b' : '#f8fafc',
                  border: `1px solid ${isDark ? '#334155' : '#e2e8f0'}`,
                }}
              >
                <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: isDark ? '#fda4af' : '#800020' }}>{key}</span>
                <span style={{ fontSize: '13px', color: isDark ? '#e2e8f0' : '#1e293b', lineHeight: 1.5 }}>{String(val)}</span>
              </div>
            ))}
          </div>
        </div>
      </SamplingAccordionPanel>

      {/* 3. Position 3 : Données source */}
      <SamplingAccordionPanel title={`📑 Données source (${data.sourceTable?.rows.length ?? 0} lignes)`} sectionId='source' sectionTitle='Données source' isOpen={Boolean(openSections.source)} onToggle={() => toggleSection('source')} isDark={isDark} index={3} totalPanels={totalPanels}>
        <PaginatedSamplingDataTable headers={data.sourceTable?.headers || []} rows={data.sourceTable?.rows || []} isDark={isDark} overrideHtml={getSectionOverrideHtml('source')} emptyText='Aucune donnée source disponible pour cette opération.' />
      </SamplingAccordionPanel>

      {/* 4. Position 4 : Méthode analyse de données : [Méthode] */}
      <SamplingAccordionPanel title={`🎯 Méthode analyse de données : ${data.methodLabel} (${data.resultTable?.rows.length ?? 0} lignes)`} sectionId='result' sectionTitle={data.methodLabel} isOpen={Boolean(openSections.result)} onToggle={() => toggleSection('result')} isDark={isDark} index={4} totalPanels={totalPanels}>
        <PaginatedSamplingDataTable headers={data.resultTable?.headers || []} rows={data.resultTable?.rows || []} isDark={isDark} overrideHtml={getSectionOverrideHtml('result')} emptyText='Aucun résultat sélectionné.' />
      </SamplingAccordionPanel>
    </div>
  );
};

export default EchantillonnageAccordionRenderer;
