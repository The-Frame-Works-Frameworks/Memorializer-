import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { TrendingUp, Layers, FileText, Sparkles } from 'lucide-react';
import type { Archive } from '../types';

interface ArchiveGrowthChartWidgetProps {
  archive: Archive;
  compact?: boolean;
  onSelectDateBucket?: (dateKey: string) => void;
}

interface GrowthDataPoint {
  date: string;
  label: string;
  cumulativeEntities: number;
  cumulativeDocs: number;
  newEntities: number;
  newDocs: number;
  documentDensity: number; // Avg words-per-doc density index (words / 100) + snippet factor
  wordsCount: number;
  snippetsCount: number;
  tasksCompleted: number;
}

function normalizeDateKey(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }
  const parsed = Date.parse(trimmed);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }
  return null;
}

function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const m = Math.max(0, Math.min(11, parseInt(parts[1], 10) - 1));
  const d = parseInt(parts[2], 10);
  return `${monthNames[m]} ${d}`;
}

export const ArchiveGrowthChartWidget: React.FC<ArchiveGrowthChartWidgetProps> = ({
  archive,
  compact = false,
}) => {
  const [chartMode, setChartMode] = useState<'cumulative' | 'density'>('cumulative');

  const { series, summary } = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const entities = (archive.entities || []).filter((e) => !e.readOnly);
    const docs = archive.sourceDocuments || [];
    const snippets = archive.globalInventory || [];
    const workItems = archive.workItems || [];

    const bucketMap = new Map<
      string,
      {
        newEntities: number;
        newDocs: number;
        wordsCount: number;
        snippetsCount: number;
        tasksCompleted: number;
      }
    >();

    const ensureBucket = (dateKey: string) => {
      let b = bucketMap.get(dateKey);
      if (!b) {
        b = {
          newEntities: 0,
          newDocs: 0,
          wordsCount: 0,
          snippetsCount: 0,
          tasksCompleted: 0,
        };
        bucketMap.set(dateKey, b);
      }
      return b;
    };

    entities.forEach((ent) => {
      const dk =
        normalizeDateKey(ent.firstSeen) ||
        normalizeDateKey(ent.versions?.[0]?.date) ||
        normalizeDateKey(ent.lastSeen) ||
        today;
      ensureBucket(dk).newEntities += 1;
    });

    let totalWords = 0;
    docs.forEach((doc) => {
      const dk = normalizeDateKey(doc.ingestedAt) || today;
      const wc = doc.content ? doc.content.trim().split(/\s+/).filter(Boolean).length : 0;
      totalWords += wc;
      const b = ensureBucket(dk);
      b.newDocs += 1;
      b.wordsCount += wc;
    });

    snippets.forEach((snip) => {
      const dk = normalizeDateKey(snip.timestamp) || today;
      ensureBucket(dk).snippetsCount += 1;
    });

    workItems.forEach((wi) => {
      if (wi.status === 'Done') {
        const dk = normalizeDateKey(wi.updatedAt) || today;
        ensureBucket(dk).tasksCompleted += 1;
      }
    });

    if (bucketMap.size === 0) {
      ensureBucket(today);
    }

    const sortedDates = Array.from(bucketMap.keys()).sort();

    // Ensure at least 4 points for clean area rendering when newly initialized
    if (sortedDates.length === 1) {
      const anchor = new Date(sortedDates[0] + 'T12:00:00Z');
      for (let offset = 3; offset >= 1; offset--) {
        const prev = new Date(anchor);
        prev.setUTCDate(prev.getUTCDate() - offset);
        const pk = prev.toISOString().slice(0, 10);
        if (!bucketMap.has(pk)) {
          ensureBucket(pk);
        }
      }
    }

    const finalDates = Array.from(bucketMap.keys()).sort().slice(-24);

    let runningEntities = 0;
    let runningDocs = 0;
    let runningWords = 0;
    let runningSnippets = 0;

    const points: GrowthDataPoint[] = finalDates.map((dk) => {
      const b = bucketMap.get(dk)!;
      runningEntities += b.newEntities;
      runningDocs += b.newDocs;
      runningWords += b.wordsCount;
      runningSnippets += b.snippetsCount;

      // Document density combines docs footprint + k-words + knowledge snippets
      const avgWordsPerDoc = runningDocs > 0 ? runningWords / runningDocs : 0;
      const densityScore = Number(
        (runningDocs + avgWordsPerDoc / 250 + runningSnippets * 0.25).toFixed(1)
      );

      return {
        date: dk,
        label: formatShortDate(dk),
        cumulativeEntities: runningEntities,
        cumulativeDocs: runningDocs,
        newEntities: b.newEntities,
        newDocs: b.newDocs,
        documentDensity: densityScore,
        wordsCount: b.wordsCount,
        snippetsCount: b.snippetsCount,
        tasksCompleted: b.tasksCompleted,
      };
    });

    const latest = points[points.length - 1];
    const avgWords = docs.length > 0 ? Math.round(totalWords / docs.length) : 0;
    const densityIndex = latest ? latest.documentDensity : 0;
    const growthDelta =
      points.length >= 2
        ? points[points.length - 1].cumulativeEntities - points[0].cumulativeEntities
        : entities.length;

    return {
      series: points,
      summary: {
        entityCount: entities.length,
        docCount: docs.length,
        avgWords,
        densityIndex,
        growthDelta,
      },
    };
  }, [archive]);

  return (
    <div className="bg-charcoal border border-white/15 rounded-lg p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-md bg-amber-400/15 border border-amber-400/40 flex items-center justify-center text-amber-300">
            <TrendingUp className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-parchment tracking-tight flex items-center gap-2">
              Archive Growth &amp; Document Density
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-emerald-300">
                +{summary.growthDelta} entities
              </span>
            </h3>
            <p className="text-[11px] font-mono text-slate-400">
              Chronological entity expansion vs. ingested document &amp; word density
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 bg-void border border-white/10 rounded-md p-1">
          <button
            type="button"
            onClick={() => setChartMode('cumulative')}
            className={`px-2.5 py-1 text-[11px] font-mono rounded cursor-pointer transition-colors ${
              chartMode === 'cumulative'
                ? 'bg-amber-400/20 text-amber-200 border border-amber-400/45'
                : 'text-slate-400 hover:text-parchment border border-transparent'
            }`}
          >
            Cumulative
          </button>
          <button
            type="button"
            onClick={() => setChartMode('density')}
            className={`px-2.5 py-1 text-[11px] font-mono rounded cursor-pointer transition-colors ${
              chartMode === 'density'
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/45'
                : 'text-slate-400 hover:text-parchment border border-transparent'
            }`}
          >
            Intake &amp; Density
          </button>
        </div>
      </div>

      {/* Compact KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="p-2.5 bg-void border border-white/10 rounded-md flex items-center justify-between">
          <div>
            <div className="text-[10px] font-mono uppercase text-slate-400">Entities</div>
            <div className="text-base font-bold font-mono text-amber-300">
              {summary.entityCount}
            </div>
          </div>
          <Layers className="w-4 h-4 text-amber-400/60" />
        </div>
        <div className="p-2.5 bg-void border border-white/10 rounded-md flex items-center justify-between">
          <div>
            <div className="text-[10px] font-mono uppercase text-slate-400">Documents</div>
            <div className="text-base font-bold font-mono text-sky-300">
              {summary.docCount}
            </div>
          </div>
          <FileText className="w-4 h-4 text-sky-400/60" />
        </div>
        <div className="p-2.5 bg-void border border-white/10 rounded-md flex items-center justify-between">
          <div>
            <div className="text-[10px] font-mono uppercase text-slate-400">Density Index</div>
            <div className="text-base font-bold font-mono text-emerald-300">
              {summary.densityIndex}
            </div>
          </div>
          <Sparkles className="w-4 h-4 text-emerald-400/60" />
        </div>
        <div className="p-2.5 bg-void border border-white/10 rounded-md flex items-center justify-between">
          <div>
            <div className="text-[10px] font-mono uppercase text-slate-400">Avg Words/Doc</div>
            <div className="text-base font-bold font-mono text-parchment">
              {summary.avgWords.toLocaleString()}
            </div>
          </div>
          <TrendingUp className="w-4 h-4 text-slate-400/70" />
        </div>
      </div>

      {/* Recharts Canvas */}
      <div className={compact ? 'h-52 w-full' : 'h-64 w-full'}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={series}
            margin={{ top: 10, right: 12, left: -12, bottom: 4 }}
          >
            <defs>
              <linearGradient id="entityGrowthFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#d4af37" stopOpacity={0.38} />
                <stop offset="95%" stopColor="#d4af37" stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id="densityFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#34d399" stopOpacity={0.32} />
                <stop offset="95%" stopColor="#34d399" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.07)" />
            <XAxis
              dataKey="label"
              stroke="#94a3b8"
              tick={{ fill: '#94a3b8', fontSize: 10, fontFamily: 'monospace' }}
              tickLine={false}
            />
            <YAxis
              yAxisId="left"
              stroke="#d4af37"
              tick={{ fill: '#d4af37', fontSize: 10, fontFamily: 'monospace' }}
              tickLine={false}
              allowDecimals={false}
            />
            <YAxis
              yAxisId="right"
              orientation="right"
              stroke="#34d399"
              tick={{ fill: '#34d399', fontSize: 10, fontFamily: 'monospace' }}
              tickLine={false}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload || payload.length === 0) return null;
                const d = payload[0].payload as GrowthDataPoint;
                return (
                  <div className="bg-[#0e131e] border border-white/20 rounded-md p-2.5 text-[11px] font-mono space-y-1 shadow-xl">
                    <div className="text-amber-300 font-semibold border-b border-white/10 pb-1">
                      {d.date}
                    </div>
                    <div className="text-parchment flex justify-between gap-4">
                      <span>Entities (total / new):</span>
                      <span className="text-amber-300 font-bold">
                        {d.cumulativeEntities} (+{d.newEntities})
                      </span>
                    </div>
                    <div className="text-slate-300 flex justify-between gap-4">
                      <span>Documents (total / new):</span>
                      <span className="text-sky-300 font-bold">
                        {d.cumulativeDocs} (+{d.newDocs})
                      </span>
                    </div>
                    <div className="text-slate-300 flex justify-between gap-4">
                      <span>Document Density:</span>
                      <span className="text-emerald-300 font-bold">{d.documentDensity}</span>
                    </div>
                    <div className="text-slate-400 flex justify-between gap-4">
                      <span>Words / Snippets / Done:</span>
                      <span>
                        {d.wordsCount.toLocaleString()}w · {d.snippetsCount}s · {d.tasksCompleted}✓
                      </span>
                    </div>
                  </div>
                );
              }}
            />
            <Legend
              wrapperStyle={{ fontSize: '11px', fontFamily: 'monospace', paddingTop: '6px' }}
            />

            {chartMode === 'cumulative' ? (
              <>
                <Area
                  yAxisId="left"
                  type="monotone"
                  dataKey="cumulativeEntities"
                  name="Entity Count"
                  stroke="#d4af37"
                  strokeWidth={2}
                  fill="url(#entityGrowthFill)"
                />
                <Area
                  yAxisId="right"
                  type="monotone"
                  dataKey="documentDensity"
                  name="Document Density"
                  stroke="#34d399"
                  strokeWidth={2}
                  fill="url(#densityFill)"
                />
                <Bar
                  yAxisId="left"
                  dataKey="cumulativeDocs"
                  name="Documents"
                  fill="rgba(56, 189, 248, 0.35)"
                  radius={[3, 3, 0, 0]}
                  barSize={14}
                />
              </>
            ) : (
              <>
                <Bar
                  yAxisId="left"
                  dataKey="newEntities"
                  name="New Entities"
                  fill="#d4af37"
                  radius={[3, 3, 0, 0]}
                  barSize={14}
                />
                <Bar
                  yAxisId="left"
                  dataKey="newDocs"
                  name="Docs Ingested"
                  fill="#38bdf8"
                  radius={[3, 3, 0, 0]}
                  barSize={14}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="documentDensity"
                  name="Density Index"
                  stroke="#34d399"
                  strokeWidth={2}
                  dot={{ r: 3, fill: '#34d399' }}
                />
              </>
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
