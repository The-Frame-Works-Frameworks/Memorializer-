import React, { useState } from 'react';
import {
  CheckCircle2,
  Circle,
  AlertTriangle,
  ShieldAlert,
  Pause,
  Check,
  X,
  Loader2,
  Sparkles,
  Code2,
  Lightbulb,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import type {
  A2uiBoundValue,
  A2uiSurfaceState,
  A2uiUserAction,
} from '../types';
import {
  getDataModelAtPath,
  resolveA2uiValue,
  resolveBoundNumber,
  resolveBoundString,
} from '../services/a2uiEngine';

interface A2uiSurfaceRendererProps {
  surface: A2uiSurfaceState;
  onAction: (action: A2uiUserAction) => void;
  onUpdateLocalData?: (surfaceId: string, path: string, value: any) => void;
  onDismiss?: (surfaceId: string) => void;
}

const toneBorderMap = {
  amber: 'border-amber-400/45 bg-charcoal/95',
  sky: 'border-sky-400/45 bg-charcoal/95',
  emerald: 'border-emerald-400/45 bg-charcoal/95',
  rose: 'border-rose-500/60 bg-charcoal/95',
  neutral: 'border-white/20 bg-charcoal/95',
};

const badgeToneMap = {
  amber: 'bg-amber-400/15 border-amber-400/40 text-amber-200',
  sky: 'bg-sky-400/15 border-sky-400/40 text-sky-200',
  emerald: 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200',
  rose: 'bg-rose-500/15 border-rose-400/45 text-rose-200',
  neutral: 'bg-void border-white/15 text-slate-300',
};

export const A2uiSurfaceRenderer: React.FC<A2uiSurfaceRendererProps> = ({
  surface,
  onAction,
  onUpdateLocalData,
  onDismiss,
}) => {
  const [fieldDrafts, setFieldDrafts] = useState<Record<string, string>>({});

  if (!surface.ready || !surface.rootId) return null;

  const interpolateTemplate = (tpl: string): string => {
    return tpl.replace(/\{\{\s*([A-Za-z0-9_./-]+)\s*\}\}/g, (_match, rawKey) => {
      const formVal = surface.dataModel?.form?.[rawKey];
      const directVal = getDataModelAtPath(surface.dataModel, rawKey);
      const val = formVal !== undefined ? formVal : directVal;
      if (val === undefined || val === null) return '';
      if (typeof val === 'boolean') return val ? 'true' : 'false';
      return String(val);
    });
  };

  const fireAction = (
    sourceComponentId: string,
    actionName: string,
    contextSpec?: Record<string, A2uiBoundValue>
  ) => {
    const resolvedContext: Record<string, any> = {};
    if (contextSpec) {
      Object.entries(contextSpec).forEach(([k, v]) => {
        if ('literalString' in v) resolvedContext[k] = v.literalString;
        else if ('literalNumber' in v) resolvedContext[k] = v.literalNumber;
        else if ('literalBoolean' in v) resolvedContext[k] = v.literalBoolean;
        else if ('path' in v)
          resolvedContext[k] = resolveBoundString(v, surface.dataModel, '');
      });
    }
    if (typeof resolvedContext.commandTemplate === 'string') {
      resolvedContext.command = interpolateTemplate(resolvedContext.commandTemplate);
    }
    if (typeof resolvedContext.labelTemplate === 'string') {
      resolvedContext.label = interpolateTemplate(resolvedContext.labelTemplate);
    }
    onAction({
      surfaceId: surface.surfaceId,
      sourceComponentId,
      actionName,
      context: resolvedContext,
      timestamp: new Date().toISOString(),
    });
  };

  const renderNode = (
    nodeId: string,
    visited: Set<string> = new Set()
  ): React.ReactNode => {
    if (!nodeId || visited.has(nodeId)) return null;
    const def = surface.components[nodeId];
    if (!def) return null;

    const nextVisited = new Set(visited);
    nextVisited.add(nodeId);
    const c = def.component;

    if (c.Card) {
      const title = resolveBoundString(c.Card.title, surface.dataModel, '');
      const subtitle = resolveBoundString(c.Card.subtitle, surface.dataModel, '');
      const tone = c.Card.tone || 'amber';
      return (
        <div
          key={nodeId}
          className={`rounded-lg border p-3 shadow-2xl space-y-2.5 ${toneBorderMap[tone]}`}
        >
          {(title || subtitle || onDismiss) && (
            <div className="flex items-start justify-between gap-2 pb-1.5 border-b border-white/10">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-amber-300 shrink-0" />
                  <span className="text-[10px] font-mono uppercase tracking-wider text-amber-300 truncate">
                    A2UI · {surface.sourceAgent}
                  </span>
                </div>
                {title && (
                  <h4 className="text-xs font-semibold text-parchment truncate mt-0.5">
                    {title}
                  </h4>
                )}
                {subtitle && (
                  <p className="text-[11px] text-slate-400 line-clamp-2 mt-0.5">
                    {subtitle}
                  </p>
                )}
              </div>
              {onDismiss && (
                <button
                  type="button"
                  onClick={() => onDismiss(surface.surfaceId)}
                  aria-label="Dissolve A2UI surface"
                  className="p-1 text-slate-400 hover:text-white cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
          {c.Card.child && renderNode(c.Card.child, nextVisited)}
        </div>
      );
    }

    if (c.Column) {
      const gap =
        c.Column.gap === 'xs'
          ? 'space-y-1'
          : c.Column.gap === 'md'
          ? 'space-y-3'
          : 'space-y-2';
      return (
        <div key={nodeId} className={gap}>
          {(c.Column.children || []).map((childId) =>
            renderNode(childId, nextVisited)
          )}
        </div>
      );
    }

    if (c.Row) {
      const gap =
        c.Row.gap === 'xs'
          ? 'gap-1.5'
          : c.Row.gap === 'md'
          ? 'gap-3'
          : 'gap-2';
      const justify =
        c.Row.justify === 'between'
          ? 'justify-between'
          : c.Row.justify === 'end'
          ? 'justify-end'
          : 'justify-start';
      return (
        <div
          key={nodeId}
          className={`flex flex-wrap items-center ${gap} ${justify}`}
        >
          {(c.Row.children || []).map((childId) =>
            renderNode(childId, nextVisited)
          )}
        </div>
      );
    }

    if (c.Text) {
      const value = resolveBoundString(c.Text.text, surface.dataModel, '');
      const hint = c.Text.usageHint || 'body';
      const cls =
        hint === 'h1'
          ? 'text-sm font-semibold text-parchment'
          : hint === 'h2' || hint === 'h3'
          ? 'text-xs font-semibold text-parchment'
          : hint === 'mono'
          ? 'text-[11px] font-mono text-amber-200'
          : hint === 'caption'
          ? 'text-[10px] text-slate-400'
          : 'text-xs text-slate-200 leading-relaxed';
      return (
        <div key={nodeId} className={cls}>
          {value}
        </div>
      );
    }

    if (c.Badge) {
      const label = resolveBoundString(c.Badge.label, surface.dataModel, '');
      const tone = c.Badge.tone || 'neutral';
      return (
        <span
          key={nodeId}
          className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-mono ${badgeToneMap[tone]}`}
        >
          {label}
        </span>
      );
    }

    if (c.ProgressBar) {
      const pct = Math.max(
        0,
        Math.min(100, resolveBoundNumber(c.ProgressBar.value, surface.dataModel, 0))
      );
      const label = resolveBoundString(
        c.ProgressBar.label,
        surface.dataModel,
        ''
      );
      const barColor =
        c.ProgressBar.tone === 'emerald'
          ? 'bg-emerald-400'
          : c.ProgressBar.tone === 'sky'
          ? 'bg-sky-400'
          : c.ProgressBar.tone === 'rose'
          ? 'bg-rose-400'
          : 'bg-amber-400';
      return (
        <div key={nodeId} className="space-y-1">
          {label && (
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-300">
              <span className="truncate">{label}</span>
              <span>{Math.round(pct)}%</span>
            </div>
          )}
          <div className="h-1.5 w-full bg-void border border-white/10 rounded-full overflow-hidden">
            <div
              className={`h-full ${barColor} transition-all duration-300`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      );
    }

    if (c.MetricRow) {
      const label = resolveBoundString(
        c.MetricRow.label,
        surface.dataModel,
        ''
      );
      const val = resolveBoundString(c.MetricRow.value, surface.dataModel, '');
      return (
        <div
          key={nodeId}
          className="flex items-center justify-between px-2 py-1 bg-void border border-white/10 rounded text-[11px]"
        >
          <span className="text-slate-400 font-mono">{label}</span>
          <span className="text-parchment font-mono font-semibold">{val}</span>
        </div>
      );
    }

    if (c.StepTicker) {
      const rawSteps = resolveBoundString(
        { path: c.StepTicker.stepsPath },
        surface.dataModel,
        ''
      );
      // Resolve array directly from dataModel
      const parts = c.StepTicker.stepsPath
        .replace(/^\/+/, '')
        .split(/[./]+/)
        .filter(Boolean);
      let arr: any = surface.dataModel;
      for (const p of parts) arr = arr?.[p];
      const steps: Array<{
        id?: string;
        label: string;
        sublabel?: string;
        state?: string;
      }> = Array.isArray(arr) ? arr : rawSteps ? [{ label: rawSteps }] : [];

      return (
        <div
          key={nodeId}
          className="max-h-44 overflow-y-auto space-y-1.5 pr-1"
        >
          {steps.map((st, idx) => {
            const stState = st.state || 'running';
            return (
              <div
                key={st.id || idx}
                className="flex items-start gap-2 p-1.5 bg-void/90 border border-white/10 rounded text-[11px]"
              >
                {stState === 'completed' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                ) : stState === 'waiting_approval' ? (
                  <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5 animate-pulse" />
                ) : stState === 'paused' ? (
                  <Pause className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                ) : stState === 'running' ? (
                  <Loader2 className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5 animate-spin" />
                ) : (
                  <Circle className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="text-parchment font-medium leading-snug">
                    {st.label}
                  </div>
                  {st.sublabel && (
                    <div className="text-[10px] font-mono text-slate-400 leading-snug mt-0.5">
                      {st.sublabel}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    if (c.ActionGate) {
      const gateId = resolveBoundString(
        c.ActionGate.gateId,
        surface.dataModel,
        ''
      );
      const title = resolveBoundString(
        c.ActionGate.title,
        surface.dataModel,
        'Approval Gate'
      );
      const detail = resolveBoundString(
        c.ActionGate.detail,
        surface.dataModel,
        ''
      );
      const sev = c.ActionGate.severity || 'CRITICAL';
      return (
        <div
          key={nodeId}
          className={`p-2.5 rounded-md border space-y-2 ${
            sev === 'CRITICAL'
              ? 'bg-rose-950/35 border-rose-500/60'
              : 'bg-amber-950/30 border-amber-400/50'
          }`}
        >
          <div className="flex items-start gap-2">
            <AlertTriangle
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                sev === 'CRITICAL' ? 'text-rose-400' : 'text-amber-300'
              }`}
            />
            <div className="min-w-0">
              <div className="text-[10px] font-mono uppercase tracking-wider text-rose-300">
                {sev} HUMAN GATE
              </div>
              <div className="text-xs font-semibold text-parchment mt-0.5">
                {title}
              </div>
              {detail && (
                <div className="text-[11px] text-slate-300 mt-1 leading-snug">
                  {detail}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={() =>
                fireAction(nodeId, c.ActionGate!.approveAction, {
                  gateId: { literalString: gateId },
                })
              }
              className="flex-1 py-1.5 px-2 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 text-[11px] font-mono uppercase rounded flex items-center justify-center gap-1 cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" /> Approve
            </button>
            <button
              type="button"
              onClick={() =>
                fireAction(nodeId, c.ActionGate!.rejectAction, {
                  gateId: { literalString: gateId },
                })
              }
              className="flex-1 py-1.5 px-2 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/50 text-rose-200 text-[11px] font-mono uppercase rounded flex items-center justify-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" /> Reject
            </button>
            {c.ActionGate.pauseAction && (
              <button
                type="button"
                onClick={() =>
                  fireAction(nodeId, c.ActionGate!.pauseAction!, {
                    gateId: { literalString: gateId },
                  })
                }
                title="Pause Execution"
                className="py-1.5 px-2 bg-void border border-white/20 hover:border-amber-400/50 text-amber-200 text-[11px] font-mono rounded cursor-pointer"
              >
                <Pause className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      );
    }

    if (c.Button) {
      const label = resolveBoundString(
        c.Button.label,
        surface.dataModel,
        'Run'
      );
      const variant = c.Button.variant || 'secondary';
      const btnCls =
        variant === 'primary'
          ? 'bg-amber-400/20 hover:bg-amber-400/30 border-amber-400/55 text-amber-100'
          : variant === 'danger'
          ? 'bg-rose-500/20 hover:bg-rose-500/30 border-rose-400/55 text-rose-100'
          : variant === 'ghost'
          ? 'bg-transparent hover:bg-white/5 border-white/15 text-slate-300'
          : 'bg-void hover:bg-white/5 border-white/20 text-parchment';
      return (
        <button
          key={nodeId}
          type="button"
          onClick={() =>
            fireAction(
              nodeId,
              c.Button!.action.name,
              c.Button!.action.context
            )
          }
          className={`px-2.5 py-1.5 rounded border text-[11px] font-medium cursor-pointer transition-colors ${btnCls}`}
        >
          {label}
        </button>
      );
    }

    if (c.TextField) {
      const label = resolveBoundString(c.TextField.label, surface.dataModel, '');
      const placeholder = resolveBoundString(
        c.TextField.placeholder,
        surface.dataModel,
        'Type here...'
      );
      const currentVal =
        fieldDrafts[nodeId] ??
        resolveBoundString({ path: c.TextField.valuePath }, surface.dataModel, '');

      const submitField = () => {
        if (!c.TextField?.submitAction) return;
        fireAction(nodeId, c.TextField.submitAction, {
          value: { literalString: currentVal },
          path: { literalString: c.TextField.valuePath },
        });
        setFieldDrafts((prev) => ({ ...prev, [nodeId]: '' }));
      };

      return (
        <div key={nodeId} className="space-y-1">
          {label && (
            <label className="block text-[10px] font-mono text-slate-400">
              {label}
            </label>
          )}
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={currentVal}
              placeholder={placeholder}
              onChange={(e) => {
                const val = e.target.value;
                setFieldDrafts((prev) => ({ ...prev, [nodeId]: val }));
                onUpdateLocalData?.(
                  surface.surfaceId,
                  c.TextField!.valuePath,
                  val
                );
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  submitField();
                }
              }}
              className="flex-1 bg-void border border-white/15 focus:border-amber-400/55 rounded px-2.5 py-1.5 text-xs text-parchment focus:outline-none"
            />
            {c.TextField.submitAction && (
              <button
                type="button"
                onClick={submitField}
                className="px-2.5 py-1.5 bg-amber-400/20 border border-amber-400/50 text-amber-100 text-[11px] rounded cursor-pointer"
              >
                Send
              </button>
            )}
          </div>
        </div>
      );
    }

    if (c.Chart) {
      const title = resolveBoundString(c.Chart.title, surface.dataModel, '');
      const rawData = getDataModelAtPath(surface.dataModel, c.Chart.dataPath);
      const data = Array.isArray(rawData) ? rawData : [];
      const chartType = c.Chart.chartType || 'area';
      const height = Math.max(120, Math.min(260, c.Chart.height || 155));
      const xKey = c.Chart.xKey || 'label';
      const series =
        c.Chart.series && c.Chart.series.length > 0
          ? c.Chart.series
          : [{ key: 'value', label: 'Value', color: '#f59e0b' }];

      return (
        <div
          key={nodeId}
          className="p-2.5 bg-void/90 border border-white/10 rounded-md space-y-1.5"
        >
          {title && (
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-300">
              {title}
            </div>
          )}
          {data.length === 0 ? (
            <div className="h-[110px] flex items-center justify-center text-[11px] font-mono text-slate-500">
              No chart points yet
            </div>
          ) : (
            <div style={{ width: '100%', height }}>
              <ResponsiveContainer width="100%" height="100%">
                {chartType === 'bar' ? (
                  <BarChart
                    data={data}
                    margin={{ top: 6, right: 8, left: -20, bottom: 0 }}
                  >
                    <CartesianGrid
                      stroke="rgba(255,255,255,0.06)"
                      strokeDasharray="3 3"
                    />
                    <XAxis
                      dataKey={xKey}
                      tick={{ fill: '#94a3b8', fontSize: 10 }}
                      axisLine={{ stroke: 'rgba(255,255,255,0.12)' }}
                    />
                    <YAxis
                      tick={{ fill: '#94a3b8', fontSize: 10 }}
                      axisLine={{ stroke: 'rgba(255,255,255,0.12)' }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0b0e14',
                        borderColor: 'rgba(255,255,255,0.18)',
                        fontSize: '11px',
                      }}
                    />
                    {series.map((s) => (
                      <Bar
                        key={s.key}
                        dataKey={s.key}
                        name={s.label}
                        fill={s.color || '#f59e0b'}
                        radius={[3, 3, 0, 0]}
                      />
                    ))}
                  </BarChart>
                ) : chartType === 'line' ? (
                  <LineChart
                    data={data}
                    margin={{ top: 6, right: 8, left: -20, bottom: 0 }}
                  >
                    <CartesianGrid
                      stroke="rgba(255,255,255,0.06)"
                      strokeDasharray="3 3"
                    />
                    <XAxis
                      dataKey={xKey}
                      tick={{ fill: '#94a3b8', fontSize: 10 }}
                      axisLine={{ stroke: 'rgba(255,255,255,0.12)' }}
                    />
                    <YAxis
                      tick={{ fill: '#94a3b8', fontSize: 10 }}
                      axisLine={{ stroke: 'rgba(255,255,255,0.12)' }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0b0e14',
                        borderColor: 'rgba(255,255,255,0.18)',
                        fontSize: '11px',
                      }}
                    />
                    {series.map((s) => (
                      <Line
                        key={s.key}
                        type="monotone"
                        dataKey={s.key}
                        name={s.label}
                        stroke={s.color || '#38bdf8'}
                        strokeWidth={2}
                        dot={false}
                      />
                    ))}
                  </LineChart>
                ) : (
                  <AreaChart
                    data={data}
                    margin={{ top: 6, right: 8, left: -20, bottom: 0 }}
                  >
                    <CartesianGrid
                      stroke="rgba(255,255,255,0.06)"
                      strokeDasharray="3 3"
                    />
                    <XAxis
                      dataKey={xKey}
                      tick={{ fill: '#94a3b8', fontSize: 10 }}
                      axisLine={{ stroke: 'rgba(255,255,255,0.12)' }}
                    />
                    <YAxis
                      tick={{ fill: '#94a3b8', fontSize: 10 }}
                      axisLine={{ stroke: 'rgba(255,255,255,0.12)' }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0b0e14',
                        borderColor: 'rgba(255,255,255,0.18)',
                        fontSize: '11px',
                      }}
                    />
                    {series.map((s) => (
                      <Area
                        key={s.key}
                        type="monotone"
                        dataKey={s.key}
                        name={s.label}
                        stroke={s.color || '#f59e0b'}
                        fill={s.color || '#f59e0b'}
                        fillOpacity={0.22}
                        strokeWidth={2}
                      />
                    ))}
                  </AreaChart>
                )}
              </ResponsiveContainer>
            </div>
          )}
        </div>
      );
    }

    if (c.Toggle) {
      const label = resolveBoundString(c.Toggle.label, surface.dataModel, 'Toggle');
      const checked = Boolean(
        resolveA2uiValue({ path: c.Toggle.checkedPath }, surface.dataModel)
      );
      return (
        <button
          key={nodeId}
          type="button"
          onClick={() => {
            const nextVal = !checked;
            onUpdateLocalData?.(surface.surfaceId, c.Toggle!.checkedPath, nextVal);
            fireAction(nodeId, c.Toggle!.toggleAction, {
              ...(c.Toggle!.context || {}),
              enabled: { literalBoolean: nextVal },
            });
          }}
          className="w-full flex items-center justify-between px-2.5 py-1.5 bg-void border border-white/10 hover:border-amber-400/40 rounded text-[11px] cursor-pointer"
        >
          <span className="text-slate-200">{label}</span>
          <span
            className={`px-2 py-0.5 rounded font-mono text-[10px] ${
              checked
                ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-200'
                : 'bg-charcoal border border-white/15 text-slate-400'
            }`}
          >
            {checked ? 'ON' : 'OFF'}
          </span>
        </button>
      );
    }

    if (c.CodeBlock) {
      const label = resolveBoundString(c.CodeBlock.label, surface.dataModel, '');
      const rawCode = resolveBoundString(c.CodeBlock.code, surface.dataModel, '');
      const code = rawCode.includes('{{') ? interpolateTemplate(rawCode) : rawCode;
      return (
        <div
          key={nodeId}
          className="p-2 bg-void border border-white/10 rounded space-y-1"
        >
          {label && (
            <div className="flex items-center gap-1.5 text-[10px] font-mono text-sky-300">
              <Code2 className="w-3 h-3" />
              <span>{label}</span>
            </div>
          )}
          <pre className="text-[10px] font-mono text-slate-300 overflow-x-auto max-h-40 whitespace-pre-wrap leading-relaxed">
            {code}
          </pre>
        </div>
      );
    }

    if (c.Select) {
      const label = resolveBoundString(c.Select.label, surface.dataModel, '');
      const options = Array.isArray(c.Select.options) ? c.Select.options : [];
      const currentVal = resolveBoundString(
        { path: c.Select.valuePath },
        surface.dataModel,
        options[0]?.value || ''
      );
      return (
        <div key={nodeId} className="space-y-1">
          {label && (
            <label className="block text-[10px] font-mono text-slate-400">
              {label}
            </label>
          )}
          {options.length <= 4 ? (
            <div className="flex flex-wrap gap-1 p-1 bg-void border border-white/10 rounded-md">
              {options.map((opt) => {
                const active = opt.value === currentVal;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      onUpdateLocalData?.(
                        surface.surfaceId,
                        c.Select!.valuePath,
                        opt.value
                      )
                    }
                    className={`flex-1 min-w-[76px] px-2 py-1 rounded text-[11px] font-mono cursor-pointer transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-amber-400/20 border border-amber-400/55 text-amber-100 font-semibold'
                        : 'bg-transparent border border-transparent text-slate-400 hover:text-parchment'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          ) : (
            <select
              value={currentVal}
              onChange={(e) =>
                onUpdateLocalData?.(
                  surface.surfaceId,
                  c.Select!.valuePath,
                  e.target.value
                )
              }
              className="w-full bg-void border border-white/15 focus:border-amber-400/60 rounded px-2.5 py-1.5 text-xs font-mono text-parchment focus:outline-none"
            >
              {options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          )}
        </div>
      );
    }

    if (c.Slider) {
      const label = resolveBoundString(c.Slider.label, surface.dataModel, 'Value');
      const hint = resolveBoundString(c.Slider.hint, surface.dataModel, '');
      const min = Number.isFinite(c.Slider.min) ? c.Slider.min : 1;
      const max = Number.isFinite(c.Slider.max) ? c.Slider.max : 10;
      const step = Number.isFinite(c.Slider.step) ? c.Slider.step! : 1;
      const val = resolveBoundNumber(
        { path: c.Slider.valuePath },
        surface.dataModel,
        Math.round((min + max) / 2)
      );
      return (
        <div
          key={nodeId}
          className="p-2 bg-void border border-white/10 rounded space-y-1.5"
        >
          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
            <span className="text-slate-300">{label}</span>
            <span className="text-amber-200 font-semibold">
              {val}
              {c.Slider.unit ? ` ${c.Slider.unit}` : ''}
            </span>
          </div>
          <input
            type="range"
            min={min}
            max={max}
            step={step}
            value={val}
            onChange={(e) =>
              onUpdateLocalData?.(
                surface.surfaceId,
                c.Slider!.valuePath,
                Number(e.target.value)
              )
            }
            className="w-full accent-amber-400 cursor-pointer"
          />
          {hint && (
            <div className="text-[10px] font-mono text-slate-400">{hint}</div>
          )}
        </div>
      );
    }

    if (c.Callout) {
      const title = resolveBoundString(c.Callout.title, surface.dataModel, '');
      const body = resolveBoundString(c.Callout.body, surface.dataModel, '');
      const tone = c.Callout.tone || 'proactive';
      const boxCls =
        tone === 'warn'
          ? 'bg-amber-950/25 border-amber-400/40 text-amber-100'
          : tone === 'tip'
          ? 'bg-emerald-950/25 border-emerald-400/40 text-emerald-100'
          : 'bg-sky-950/25 border-sky-400/40 text-sky-100';
      return (
        <div
          key={nodeId}
          className={`p-2.5 border rounded-md space-y-1 text-[11px] ${boxCls}`}
        >
          <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold">
            <Lightbulb className="w-3.5 h-3.5 shrink-0" />
            <span>{title || 'Proactive Guidance'}</span>
          </div>
          <p className="text-slate-200 leading-relaxed">{body}</p>
        </div>
      );
    }

    return null;
  };

  return <div className="w-full">{renderNode(surface.rootId)}</div>;
};
