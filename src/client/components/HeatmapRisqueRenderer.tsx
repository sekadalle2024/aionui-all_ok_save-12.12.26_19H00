import React, { useMemo, useState } from 'react';

interface HeatmapRisqueRendererProps {
  data: unknown;
  isDark?: boolean;
}

const HeatmapRisqueRenderer: React.FC<HeatmapRisqueRendererProps> = ({ data, isDark = false }) => {
  const [openSection, setOpenSection] = useState<'matrix' | 'table' | 'all'>('all');

  const parsed = useMemo(() => {
    const arr = Array.isArray(data) ? data : [data];
    const first = arr[0] as Record<string, unknown> | undefined;
    const dataObj = (first?.data && typeof first.data === 'object' ? first.data : first) as Record<string, unknown> | undefined;
    if (!dataObj) return { header: null as Record<string, unknown> | null, risks: [] as Record<string, unknown>[] };

    const cartoKey = Object.keys(dataObj).find((k) => k.toLowerCase().includes('etape') && k.toLowerCase().includes('cartographie')) || Object.keys(dataObj)[0];
    const tables = Array.isArray(dataObj[cartoKey]) ? (dataObj[cartoKey] as Record<string, unknown>[]) : [];
    let header: Record<string, unknown> | null = null;
    let risks: Record<string, unknown>[] = [];

    for (const t of tables) {
      if (!t || typeof t !== 'object') continue;
      const firstKey = Object.keys(t)[0];
      if (!firstKey) continue;
      const val = t[firstKey];
      if (Array.isArray(val)) {
        risks = val as Record<string, unknown>[];
      } else if (val && typeof val === 'object') {
        header = val as Record<string, unknown>;
      }
    }

    return { header, risks };
  }, [data]);

  const getBadgeClass = (val: string) => {
    const low = val.toLowerCase();
    if (low.includes('critique') || low.includes('élevé') || low.includes('eleve') || low.includes('fort')) {
      return 'bg-red-600 text-white';
    }
    if (low.includes('moyen') || low.includes('modér') || low.includes('moder')) {
      return 'bg-yellow-400 text-gray-900';
    }
    if (low.includes('faible') || low.includes('mineur')) {
      return 'bg-green-600 text-white';
    }
    return isDark ? 'bg-gray-700 text-gray-200' : 'bg-gray-100 text-gray-800';
  };

  const columns = parsed.risks.length > 0 ? Object.keys(parsed.risks[0]) : [];

  return (
    <div className='my-3 space-y-4'>
      {parsed.header && (
        <div className='overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700'>
          <table className='min-w-full'>
            <thead>
              <tr>
                <th>Rubrique</th>
                <th>Description</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(parsed.header).map(([k, v]) => (
                <tr key={k}>
                  <td className='font-semibold'>{k}</td>
                  <td>{String(v ?? '-')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className='flex gap-2 flex-wrap'>
        <button type='button' onClick={() => setOpenSection('all')} className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${openSection === 'all' ? 'bg-[#6b1102] text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300'}`}>
          Vue complète ({parsed.risks.length} risques)
        </button>
        <button type='button' onClick={() => setOpenSection('matrix')} className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${openSection === 'matrix' ? 'bg-[#6b1102] text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300'}`}>
          Matrice Heatmap
        </button>
        <button type='button' onClick={() => setOpenSection('table')} className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${openSection === 'table' ? 'bg-[#6b1102] text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300'}`}>
          Tableau détaillé
        </button>
      </div>

      {(openSection === 'all' || openSection === 'matrix') && parsed.risks.length > 0 && (
        <div className='p-4 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900'>
          <div className='text-sm font-bold text-[#6b1102] dark:text-[#ff6b5b] mb-3'>Cartographie synthétique des risques</div>
          <div className='grid grid-cols-1 sm:grid-cols-3 gap-3'>
            {[
              { label: 'Risques Critiques / Élevés', color: 'border-red-500 bg-red-50 dark:bg-red-950/30', match: (s: string) => /critique|élev|elev|fort/i.test(s) },
              { label: 'Risques Moyens / Modérés', color: 'border-yellow-500 bg-yellow-50 dark:bg-yellow-950/30', match: (s: string) => /moyen|modér|moder/i.test(s) },
              { label: 'Risques Faibles', color: 'border-green-500 bg-green-50 dark:bg-green-950/30', match: (s: string) => /faible|mineur/i.test(s) },
            ].map((bucket) => {
              const items = parsed.risks.filter((r) => {
                const crit = String(r['Criticité nette'] ?? r['Criticité brute'] ?? r['Criticité'] ?? r['Priorité'] ?? '');
                return bucket.match(crit);
              });
              return (
                <div key={bucket.label} className={`p-3 rounded-lg border-l-4 ${bucket.color}`}>
                  <div className='text-xs font-bold uppercase tracking-wide text-gray-700 dark:text-gray-200 mb-2'>
                    {bucket.label} ({items.length})
                  </div>
                  <ul className='space-y-1 text-xs text-gray-700 dark:text-gray-300'>
                    {items.slice(0, 6).map((item, idx) => (
                      <li key={idx} className='truncate'>
                        • {String(item['Risque identifié'] || item['Risque'] || item['Tâche clé'] || item['Processus'] || `Risque ${idx + 1}`)}
                      </li>
                    ))}
                    {items.length === 0 && <li className='italic text-gray-400'>Aucun</li>}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {(openSection === 'all' || openSection === 'table') && parsed.risks.length > 0 && (
        <div className='overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700'>
          <table className='min-w-full'>
            <thead>
              <tr>
                {columns.map((col) => (
                  <th key={col}>{col}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {parsed.risks.map((row, rIdx) => (
                <tr key={rIdx}>
                  {columns.map((col) => {
                    const val = String(row[col] ?? '-');
                    const isRiskCol = /critic|probab|impact|priorit/i.test(col);
                    return <td key={col}>{isRiskCol ? <span className={`inline-block px-2 py-0.5 rounded text-xs font-semibold ${getBadgeClass(val)}`}>{val}</span> : val}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default HeatmapRisqueRenderer;
