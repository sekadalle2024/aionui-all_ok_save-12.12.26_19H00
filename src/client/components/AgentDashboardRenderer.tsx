import React, { useMemo, useState } from 'react';
import { BarChart3, Download, Eye, Layers, PieChart as PieChartIcon, Sparkles, Table as TableIcon, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import * as d3 from 'd3';

export interface DashboardKpiItem {
  label: string;
  value: string | number;
  delta?: string;
  sublabel?: string;
  tone?: 'neutral' | 'positive' | 'warning' | 'critical';
}

export interface DashboardChartSeries {
  key: string;
  label: string;
  color?: string;
}

export interface DashboardChartSpec {
  id: string;
  title: string;
  subtitle?: string;
  library: 'recharts' | 'd3';
  chartType: 'bar' | 'line' | 'area' | 'pie' | 'treemap' | 'heatmap';
  xKey: string;
  series: DashboardChartSeries[];
  data: Array<Record<string, string | number | null | undefined>>;
}

export interface DashboardVizPayload {
  title: string;
  subtitle?: string;
  preferredEngine?: 'both' | 'recharts' | 'd3';
  kpis?: DashboardKpiItem[];
  charts?: DashboardChartSpec[];
  insights?: string[];
  rawDataset?: Array<Record<string, unknown>>;
  markdownSummary?: string;
}

export interface AgentDashboardRendererProps {
  data: DashboardVizPayload;
  isDark: boolean;
}

const PALETTE = ['#0ea5e9', '#8b5cf6', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#f97316', '#6366f1'];

function formatMetricValue(val: string | number): string {
  if (typeof val === 'number') {
    return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(val);
  }
  return String(val);
}

function toNumericValue(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const cleaned = v.replace(/\s+/g, '').replace(',', '.').replace(/[^\d.-]/g, '');
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

interface D3ChartProps {
  spec: DashboardChartSpec;
  isDark: boolean;
  modeOverride?: 'bar' | 'pie' | 'treemap';
}

const D3InteractiveChart: React.FC<D3ChartProps> = ({ spec, isDark, modeOverride }) => {
  const [hoveredInfo, setHoveredInfo] = useState<{ label: string; value: number; x: number; y: number } | null>(null);
  const effectiveType = modeOverride || (spec.chartType === 'pie' ? 'pie' : spec.chartType === 'treemap' ? 'treemap' : 'bar');
  const primarySeries = spec.series[0] || { key: 'value', label: 'Valeur', color: PALETTE[0] };

  const items = useMemo(() => {
    return (spec.data || []).slice(0, 24).map((row, idx) => {
      const label = String(row[spec.xKey] ?? row.label ?? row.name ?? `Item ${idx + 1}`);
      const value = toNumericValue(row[primarySeries.key] ?? row.value ?? row.total ?? 0);
      return {
        label,
        value: Math.max(0, value),
        rawValue: toNumericValue(row[primarySeries.key] ?? row.value ?? row.total ?? 0),
        color: PALETTE[idx % PALETTE.length],
      };
    });
  }, [primarySeries.key, spec.data, spec.xKey]);

  const width = 560;
  const height = 270;
  const textColor = isDark ? '#cbd5e1' : '#334155';
  const gridColor = isDark ? 'rgba(148,163,184,0.18)' : 'rgba(100,116,139,0.18)';

  if (items.length === 0) {
    return <div className='h-[240px] flex items-center justify-center text-xs text-[var(--cp-text-muted)]'>Aucune donnée numérique exploitable pour D3.js.</div>;
  }

  if (effectiveType === 'pie') {
    const radius = Math.min(width, height) / 2 - 22;
    const pieGen = d3
      .pie<(typeof items)[number]>()
      .value((d) => Math.max(0.0001, d.value))
      .sort(null);
    const arcGen = d3
      .arc<d3.PieArcDatum<(typeof items)[number]>>()
      .innerRadius(radius * 0.48)
      .outerRadius(radius);
    const arcs = pieGen(items);
    const total = items.reduce((acc, it) => acc + it.value, 0) || 1;

    return (
      <div className='relative flex flex-col sm:flex-row items-center gap-4'>
        <svg viewBox={`0 0 ${width * 0.62} ${height}`} className='w-full sm:w-3/5 h-[250px] overflow-visible'>
          <g transform={`translate(${(width * 0.62) / 2}, ${height / 2})`}>
            {arcs.map((a, idx) => {
              const pathD = arcGen(a) || '';
              const pct = ((a.data.value / total) * 100).toFixed(1);
              return (
                <path
                  key={`${a.data.label}_${idx}`}
                  d={pathD}
                  fill={a.data.color}
                  stroke={isDark ? '#0f172a' : '#ffffff'}
                  strokeWidth={2}
                  className='transition-opacity duration-150 hover:opacity-80 cursor-pointer'
                  onMouseEnter={() => setHoveredInfo({ label: `${a.data.label} (${pct}%)`, value: a.data.rawValue, x: 16, y: 16 })}
                  onMouseLeave={() => setHoveredInfo(null)}
                />
              );
            })}
            <text textAnchor='middle' dy='-0.2em' fill={textColor} fontSize={11} fontWeight={600}>
              Total D3
            </text>
            <text textAnchor='middle' dy='1.2em' fill={textColor} fontSize={13} fontWeight={700}>
              {formatMetricValue(total)}
            </text>
          </g>
        </svg>

        <div className='w-full sm:w-2/5 max-h-[230px] overflow-y-auto space-y-1.5 pr-1'>
          {items.map((it, idx) => (
            <div key={`${it.label}_${idx}`} className='flex items-center justify-between gap-2 text-[11px]'>
              <div className='flex items-center gap-1.5 min-w-0'>
                <span className='w-2.5 h-2.5 rounded-xs shrink-0' style={{ backgroundColor: it.color }} />
                <span className='truncate text-[var(--cp-text-secondary)]'>{it.label}</span>
              </div>
              <span className='font-mono font-semibold text-[var(--cp-text-primary)] tabular-nums shrink-0'>{formatMetricValue(it.rawValue)}</span>
            </div>
          ))}
        </div>

        {hoveredInfo && (
          <div className='pointer-events-none absolute top-2 left-2 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)]/95 px-2.5 py-1.5 text-[11px] shadow-md'>
            <div className='font-semibold text-[var(--cp-text-primary)]'>{hoveredInfo.label}</div>
            <div className='font-mono text-[var(--cp-accent-bg)]'>{formatMetricValue(hoveredInfo.value)}</div>
          </div>
        )}
      </div>
    );
  }

  if (effectiveType === 'treemap') {
    const hierarchyData = d3
      .hierarchy<{ name: string; value?: number; color?: string; children?: Array<{ name: string; value: number; color: string }> }>({
        name: 'root',
        children: items.map((it) => ({ name: it.label, value: Math.max(1, it.value), color: it.color })),
      })
      .sum((d) => d.value || 0);

    const root = d3.treemap<{ name: string; value?: number; color?: string }>().size([width, height]).paddingInner(4)(hierarchyData);
    const leaves = root.leaves();

    return (
      <div className='relative'>
        <svg viewBox={`0 0 ${width} ${height}`} className='w-full h-[260px]'>
          {leaves.map((leaf, idx) => {
            const w = Math.max(0, leaf.x1 - leaf.x0);
            const h = Math.max(0, leaf.y1 - leaf.y0);
            const fill = leaf.data.color || PALETTE[idx % PALETTE.length];
            const val = leaf.value || 0;
            return (
              <g
                key={`${leaf.data.name}_${idx}`}
                transform={`translate(${leaf.x0}, ${leaf.y0})`}
                className='cursor-pointer'
                onMouseEnter={() => setHoveredInfo({ label: leaf.data.name, value: val, x: leaf.x0, y: leaf.y0 })}
                onMouseLeave={() => setHoveredInfo(null)}
              >
                <rect width={w} height={h} rx={6} fill={fill} fillOpacity={0.86} stroke={isDark ? '#0f172a' : '#ffffff'} strokeWidth={1.5} />
                {w > 54 && h > 30 && (
                  <>
                    <text x={8} y={18} fill='#ffffff' fontSize={11} fontWeight={600}>
                      {leaf.data.name.slice(0, Math.floor(w / 7))}
                    </text>
                    <text x={8} y={34} fill='rgba(255,255,255,0.9)' fontSize={10} fontFamily='monospace'>
                      {formatMetricValue(val)}
                    </text>
                  </>
                )}
              </g>
            );
          })}
        </svg>
        {hoveredInfo && (
          <div className='pointer-events-none absolute top-2 right-2 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)]/95 px-2.5 py-1.5 text-[11px] shadow-md'>
            <div className='font-semibold text-[var(--cp-text-primary)]'>{hoveredInfo.label}</div>
            <div className='font-mono text-[var(--cp-accent-bg)]'>{formatMetricValue(hoveredInfo.value)}</div>
          </div>
        )}
      </div>
    );
  }

  // Default D3 interactive bar chart using d3.scaleBand + d3.scaleLinear
  const margin = { top: 18, right: 16, bottom: 52, left: 56 };
  const innerW = width - margin.left - margin.right;
  const innerH = height - margin.top - margin.bottom;

  const xScale = d3
    .scaleBand<string>()
    .domain(items.map((d) => d.label))
    .range([0, innerW])
    .padding(0.24);

  const maxVal = d3.max(items, (d) => d.value) || 10;
  const yScale = d3.scaleLinear().domain([0, maxVal * 1.12]).nice().range([innerH, 0]);
  const yTicks = yScale.ticks(5);

  return (
    <div className='relative'>
      <svg viewBox={`0 0 ${width} ${height}`} className='w-full h-[265px] overflow-visible'>
        <g transform={`translate(${margin.left}, ${margin.top})`}>
          {yTicks.map((tick) => {
            const y = yScale(tick);
            return (
              <g key={tick} transform={`translate(0, ${y})`}>
                <line x1={0} x2={innerW} stroke={gridColor} strokeDasharray='3 3' />
                <text x={-8} dy='0.32em' textAnchor='end' fill={textColor} fontSize={10} fontFamily='monospace'>
                  {formatMetricValue(tick)}
                </text>
              </g>
            );
          })}

          {items.map((item, idx) => {
            const x = xScale(item.label) ?? 0;
            const bw = xScale.bandwidth();
            const y = yScale(item.value);
            const bh = Math.max(2, innerH - y);
            return (
              <g
                key={`${item.label}_${idx}`}
                className='cursor-pointer'
                onMouseEnter={() => setHoveredInfo({ label: item.label, value: item.rawValue, x, y })}
                onMouseLeave={() => setHoveredInfo(null)}
              >
                <rect x={x} y={y} width={bw} height={bh} rx={4} fill={item.color} className='transition-opacity duration-150 hover:opacity-80' />
                <text x={x + bw / 2} y={innerH + 14} textAnchor='end' transform={`rotate(-24, ${x + bw / 2}, ${innerH + 14})`} fill={textColor} fontSize={9.5}>
                  {item.label.length > 14 ? `${item.label.slice(0, 12)}…` : item.label}
                </text>
              </g>
            );
          })}
        </g>
      </svg>

      {hoveredInfo && (
        <div className='pointer-events-none absolute top-2 right-2 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)]/95 px-2.5 py-1.5 text-[11px] shadow-md'>
          <div className='font-semibold text-[var(--cp-text-primary)]'>{hoveredInfo.label}</div>
          <div className='font-mono text-[var(--cp-accent-bg)]'>
            {primarySeries.label} : {formatMetricValue(hoveredInfo.value)}
          </div>
        </div>
      )}
    </div>
  );
};

export const AgentDashboardRenderer: React.FC<AgentDashboardRendererProps> = ({ data, isDark }) => {
  const [engineMode, setEngineMode] = useState<'both' | 'recharts' | 'd3'>(data.preferredEngine || 'both');
  const [chartTypeOverrides, setChartTypeOverrides] = useState<Record<string, 'bar' | 'line' | 'area' | 'pie' | 'treemap'>>({});
  const [showDataTable, setShowDataTable] = useState(false);

  const charts = useMemo(() => data.charts || [], [data.charts]);
  const kpis = useMemo(() => data.kpis || [], [data.kpis]);
  const insights = useMemo(() => data.insights || [], [data.insights]);
  const rawRows = useMemo(() => {
    if (Array.isArray(data.rawDataset) && data.rawDataset.length > 0) return data.rawDataset;
    if (charts[0]?.data?.length) return charts[0].data;
    return [];
  }, [charts, data.rawDataset]);

  const handleExportCsv = () => {
    if (rawRows.length === 0) return;
    const keys = Array.from(new Set(rawRows.flatMap((r) => Object.keys(r || {}))));
    const csvLines = [keys.join(';'), ...rawRows.map((row) => keys.map((k) => `"${String(row[k] ?? '').replace(/"/g, '""')}"`).join(';'))];
    const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dashboard-eaudit-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderRechartsChart = (spec: DashboardChartSpec) => {
    const activeType = chartTypeOverrides[spec.id] || (spec.chartType === 'treemap' || spec.chartType === 'heatmap' ? 'bar' : spec.chartType);
    const axisStroke = isDark ? '#94a3b8' : '#64748b';
    const gridStroke = isDark ? 'rgba(148,163,184,0.15)' : 'rgba(100,116,139,0.18)';
    const seriesList = spec.series.length > 0 ? spec.series : [{ key: 'value', label: 'Valeur', color: PALETTE[0] }];

    const chartData = (spec.data || []).map((row, idx) => {
      const normalized: Record<string, string | number> = {
        [spec.xKey]: String(row[spec.xKey] ?? row.label ?? row.name ?? `#${idx + 1}`),
      };
      for (const s of seriesList) {
        normalized[s.key] = toNumericValue(row[s.key]);
      }
      return normalized;
    });

    if (chartData.length === 0) {
      return <div className='h-[240px] flex items-center justify-center text-xs text-[var(--cp-text-muted)]'>Aucune série Recharts disponible.</div>;
    }

    if (activeType === 'pie') {
      const firstKey = seriesList[0].key;
      return (
        <div className='w-full h-[265px]'>
          <ResponsiveContainer width='100%' height='100%'>
            <PieChart>
              <Pie data={chartData} dataKey={firstKey} nameKey={spec.xKey} cx='50%' cy='50%' innerRadius={48} outerRadius={86} paddingAngle={2}>
                {chartData.map((_, idx) => (
                  <Cell key={`cell_${idx}`} fill={PALETTE[idx % PALETTE.length]} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  backgroundColor: isDark ? '#0f172a' : '#ffffff',
                  borderColor: isDark ? '#334155' : '#e2e8f0',
                  borderRadius: '10px',
                  fontSize: '11px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      );
    }

    if (activeType === 'line') {
      return (
        <div className='w-full h-[265px]'>
          <ResponsiveContainer width='100%' height='100%'>
            <LineChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 18 }}>
              <CartesianGrid strokeDasharray='3 3' stroke={gridStroke} />
              <XAxis dataKey={spec.xKey} stroke={axisStroke} tick={{ fontSize: 10 }} />
              <YAxis stroke={axisStroke} tick={{ fontSize: 10 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: isDark ? '#0f172a' : '#ffffff',
                  borderColor: isDark ? '#334155' : '#e2e8f0',
                  borderRadius: '10px',
                  fontSize: '11px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              {seriesList.map((s, idx) => (
                <Line key={s.key} type='monotone' dataKey={s.key} name={s.label} stroke={s.color || PALETTE[idx % PALETTE.length]} strokeWidth={2.2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      );
    }

    if (activeType === 'area') {
      return (
        <div className='w-full h-[265px]'>
          <ResponsiveContainer width='100%' height='100%'>
            <AreaChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 18 }}>
              <CartesianGrid strokeDasharray='3 3' stroke={gridStroke} />
              <XAxis dataKey={spec.xKey} stroke={axisStroke} tick={{ fontSize: 10 }} />
              <YAxis stroke={axisStroke} tick={{ fontSize: 10 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: isDark ? '#0f172a' : '#ffffff',
                  borderColor: isDark ? '#334155' : '#e2e8f0',
                  borderRadius: '10px',
                  fontSize: '11px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              {seriesList.map((s, idx) => {
                const c = s.color || PALETTE[idx % PALETTE.length];
                return <Area key={s.key} type='monotone' dataKey={s.key} name={s.label} stroke={c} fill={c} fillOpacity={0.22} strokeWidth={2} />;
              })}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      );
    }

    return (
      <div className='w-full h-[265px]'>
        <ResponsiveContainer width='100%' height='100%'>
          <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 18 }}>
            <CartesianGrid strokeDasharray='3 3' stroke={gridStroke} />
            <XAxis dataKey={spec.xKey} stroke={axisStroke} tick={{ fontSize: 10 }} />
            <YAxis stroke={axisStroke} tick={{ fontSize: 10 }} />
            <Tooltip
              contentStyle={{
                backgroundColor: isDark ? '#0f172a' : '#ffffff',
                borderColor: isDark ? '#334155' : '#e2e8f0',
                borderRadius: '10px',
                fontSize: '11px',
              }}
            />
            <Legend wrapperStyle={{ fontSize: '11px' }} />
            {seriesList.map((s, idx) => (
              <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color || PALETTE[idx % PALETTE.length]} radius={[5, 5, 0, 0]} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  };

  return (
    <div className='my-2 rounded-2xl border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] overflow-hidden shadow-sm'>
      {/* Header */}
      <div className='px-4 py-3 border-b border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/70 flex flex-wrap items-center justify-between gap-2.5'>
        <div className='flex items-center gap-2.5 min-w-0'>
          <div className='w-8 h-8 rounded-xl bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] flex items-center justify-center shrink-0'>
            <BarChart3 className='w-4 h-4' />
          </div>
          <div className='min-w-0'>
            <h3 className='text-sm font-semibold text-[var(--cp-text-primary)] truncate'>{data.title || 'Dashboard Data Visualisation'}</h3>
            {data.subtitle && <p className='text-[11px] text-[var(--cp-text-muted)] truncate'>{data.subtitle}</p>}
          </div>
        </div>

        <div className='flex flex-wrap items-center gap-1.5'>
          <div className='inline-flex items-center rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] p-0.5 text-[11px]'>
            {(
              [
                { id: 'both', label: 'Recharts + D3.js' },
                { id: 'recharts', label: 'Recharts' },
                { id: 'd3', label: 'D3.js' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type='button'
                onClick={() => setEngineMode(opt.id)}
                className={`px-2 py-1 rounded-md font-medium cursor-pointer transition-colors ${engineMode === opt.id ? 'cp-accent-btn' : 'text-[var(--cp-text-secondary)] hover:text-[var(--cp-text-primary)]'}`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {rawRows.length > 0 && (
            <>
              <button type='button' onClick={() => setShowDataTable((v) => !v)} className='inline-flex items-center gap-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
                <TableIcon className='w-3 h-3' />
                <span>{showDataTable ? 'Masquer données' : `Données (${rawRows.length})`}</span>
              </button>
              <button type='button' onClick={handleExportCsv} className='inline-flex items-center gap-1 rounded-lg border border-[var(--cp-border-subtle)] bg-[var(--cp-surface-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--cp-text-primary)] hover:bg-[var(--cp-sidebar-hover)] cursor-pointer'>
                <Download className='w-3 h-3' />
                <span>CSV</span>
              </button>
            </>
          )}
        </div>
      </div>

      <div className='p-4 space-y-4'>
        {/* KPI Strip */}
        {kpis.length > 0 && (
          <div className='grid grid-cols-2 lg:grid-cols-4 gap-2.5'>
            {kpis.map((kpi, idx) => {
              const toneCls =
                kpi.tone === 'positive'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : kpi.tone === 'warning'
                    ? 'text-amber-600 dark:text-amber-400'
                    : kpi.tone === 'critical'
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-[var(--cp-accent-bg)]';
              return (
                <div key={`${kpi.label}_${idx}`} className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/55 p-3 space-y-1'>
                  <div className='text-[11px] font-medium text-[var(--cp-text-muted)] truncate'>{kpi.label}</div>
                  <div className='text-lg font-bold text-[var(--cp-text-primary)] font-mono tabular-nums truncate'>{formatMetricValue(kpi.value)}</div>
                  {(kpi.delta || kpi.sublabel) && (
                    <div className={`text-[10.5px] font-medium flex items-center gap-1 truncate ${toneCls}`}>
                      <TrendingUp className='w-3 h-3 shrink-0' />
                      <span className='truncate'>{kpi.delta || kpi.sublabel}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Charts Grid */}
        <div className='grid grid-cols-1 xl:grid-cols-2 gap-4'>
          {charts.map((spec) => {
            const showRecharts = engineMode === 'both' ? spec.library === 'recharts' || charts.length === 1 : engineMode === 'recharts';
            const showD3 = engineMode === 'both' ? spec.library === 'd3' || charts.length === 1 : engineMode === 'd3';

            return (
              <React.Fragment key={spec.id}>
                {showRecharts && (
                  <div className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/40 p-3.5 space-y-2.5'>
                    <div className='flex flex-wrap items-center justify-between gap-2'>
                      <div className='min-w-0'>
                        <div className='flex items-center gap-1.5'>
                          <span className='text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-400 font-semibold'>Recharts</span>
                          <h4 className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>{spec.title}</h4>
                        </div>
                        {spec.subtitle && <p className='text-[10.5px] text-[var(--cp-text-muted)] truncate mt-0.5'>{spec.subtitle}</p>}
                      </div>
                      <div className='flex items-center gap-1 text-[10.5px]'>
                        {(['bar', 'line', 'area', 'pie'] as const).map((t) => {
                          const current = chartTypeOverrides[spec.id] || (spec.chartType === 'treemap' || spec.chartType === 'heatmap' ? 'bar' : spec.chartType);
                          return (
                            <button
                              key={t}
                              type='button'
                              onClick={() => setChartTypeOverrides((prev) => ({ ...prev, [spec.id]: t }))}
                              className={`px-1.5 py-0.5 rounded border cursor-pointer capitalize ${current === t ? 'border-[var(--cp-accent-bg)] bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] font-semibold' : 'border-[var(--cp-border-subtle)] text-[var(--cp-text-muted)]'}`}
                            >
                              {t}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    {renderRechartsChart(spec)}
                  </div>
                )}

                {showD3 && (
                  <div className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/40 p-3.5 space-y-2.5'>
                    <div className='flex flex-wrap items-center justify-between gap-2'>
                      <div className='min-w-0'>
                        <div className='flex items-center gap-1.5'>
                          <span className='text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 font-semibold'>D3.js</span>
                          <h4 className='text-xs font-semibold text-[var(--cp-text-primary)] truncate'>{spec.title}</h4>
                        </div>
                        {spec.subtitle && <p className='text-[10.5px] text-[var(--cp-text-muted)] truncate mt-0.5'>{spec.subtitle}</p>}
                      </div>
                      <div className='flex items-center gap-1 text-[10.5px]'>
                        {(['bar', 'pie', 'treemap'] as const).map((t) => {
                          const cur = chartTypeOverrides[`d3_${spec.id}`] || (spec.chartType === 'pie' ? 'pie' : spec.chartType === 'treemap' ? 'treemap' : 'bar');
                          return (
                            <button
                              key={t}
                              type='button'
                              onClick={() => setChartTypeOverrides((prev) => ({ ...prev, [`d3_${spec.id}`]: t }))}
                              className={`px-1.5 py-0.5 rounded border cursor-pointer capitalize ${cur === t ? 'border-[var(--cp-accent-bg)] bg-[var(--cp-accent-soft-bg)] text-[var(--cp-accent-soft-text)] font-semibold' : 'border-[var(--cp-border-subtle)] text-[var(--cp-text-muted)]'}`}
                            >
                              {t === 'pie' ? 'donut' : t}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <D3InteractiveChart spec={spec} isDark={isDark} modeOverride={chartTypeOverrides[`d3_${spec.id}`] as 'bar' | 'pie' | 'treemap' | undefined} />
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Insights */}
        {insights.length > 0 && (
          <div className='rounded-xl border border-[var(--cp-border-subtle)] bg-[var(--cp-canvas-bg)]/50 p-3.5 space-y-1.5'>
            <div className='flex items-center gap-1.5 text-xs font-semibold text-[var(--cp-text-primary)]'>
              <Sparkles className='w-3.5 h-3.5 text-[var(--cp-accent-bg)]' />
              <span>Synthèse analytique du Dashboard</span>
            </div>
            <ul className='list-disc pl-5 space-y-1 text-xs text-[var(--cp-text-secondary)]'>
              {insights.map((ins, i) => (
                <li key={i}>{ins}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Raw Data Table */}
        {showDataTable && rawRows.length > 0 && (
          <div className='rounded-xl border border-[var(--cp-border-subtle)] overflow-x-auto'>
            <table className='min-w-full text-xs'>
              <thead className='bg-[var(--cp-canvas-bg)] border-b border-[var(--cp-border-subtle)]'>
                <tr>
                  {Object.keys(rawRows[0] || {}).map((col) => (
                    <th key={col} className='px-3 py-2 text-left font-semibold text-[var(--cp-text-secondary)] whitespace-nowrap'>
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className='divide-y divide-[var(--cp-border-subtle)]'>
                {rawRows.slice(0, 40).map((row, idx) => (
                  <tr key={idx} className='hover:bg-[var(--cp-sidebar-hover)]/40'>
                    {Object.keys(rawRows[0] || {}).map((col) => (
                      <td key={col} className='px-3 py-1.5 text-[var(--cp-text-primary)] whitespace-nowrap'>
                        {String(row[col] ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default AgentDashboardRenderer;
