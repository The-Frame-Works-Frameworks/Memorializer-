import type {
  A2uiBoundValue,
  A2uiComponentDef,
  A2uiEnvelopeMessage,
  A2uiSurfaceState,
  ExecutionGatePrompt,
  ScoutGuideDossier,
} from '../types';

/**
 * Resolve a JSON-pointer or dot-separated path into an A2UI dataModel object.
 */
export function getDataModelAtPath(
  dataModel: Record<string, any>,
  rawPath?: string
): any {
  if (!rawPath) return dataModel;
  const parts = rawPath
    .replace(/^\/+/, '')
    .split(/[./]+/)
    .filter(Boolean);
  let cur: any = dataModel;
  for (const part of parts) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = cur[part];
  }
  return cur;
}

export function setDataModelAtPath(
  dataModel: Record<string, any>,
  rawPath: string | undefined,
  contents: Record<string, any>
): Record<string, any> {
  if (!rawPath || rawPath === '/' || rawPath === '') {
    return { ...dataModel, ...contents };
  }
  const parts = rawPath
    .replace(/^\/+/, '')
    .split(/[./]+/)
    .filter(Boolean);
  if (parts.length === 0) {
    return { ...dataModel, ...contents };
  }
  const nextRoot: Record<string, any> = { ...dataModel };
  let cursor = nextRoot;
  for (let i = 0; i < parts.length - 1; i++) {
    const key = parts[i];
    const existing = cursor[key];
    cursor[key] =
      existing && typeof existing === 'object' && !Array.isArray(existing)
        ? { ...existing }
        : {};
    cursor = cursor[key];
  }
  const lastKey = parts[parts.length - 1];
  const prevLeaf = cursor[lastKey];
  cursor[lastKey] =
    prevLeaf && typeof prevLeaf === 'object' && !Array.isArray(prevLeaf)
      ? { ...prevLeaf, ...contents }
      : { ...contents };
  return nextRoot;
}

export function resolveA2uiValue(
  bound: A2uiBoundValue | undefined,
  dataModel: Record<string, any>
): any {
  if (!bound) return undefined;
  if ('literalString' in bound) return bound.literalString;
  if ('literalNumber' in bound) return bound.literalNumber;
  if ('literalBoolean' in bound) return bound.literalBoolean;
  if ('path' in bound) return getDataModelAtPath(dataModel, bound.path);
  return undefined;
}

export function resolveBoundString(
  bound: A2uiBoundValue | undefined,
  dataModel: Record<string, any>,
  fallback = ''
): string {
  const val = resolveA2uiValue(bound, dataModel);
  if (val === undefined || val === null) return fallback;
  return String(val);
}

export function resolveBoundNumber(
  bound: A2uiBoundValue | undefined,
  dataModel: Record<string, any>,
  fallback = 0
): number {
  const val = resolveA2uiValue(bound, dataModel);
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
}

export function applyA2uiMessage(
  prev: Record<string, A2uiSurfaceState>,
  msg: A2uiEnvelopeMessage
): Record<string, A2uiSurfaceState> {
  const now = new Date().toISOString();

  if ('deleteSurface' in msg) {
    const { surfaceId } = msg.deleteSurface;
    if (!prev[surfaceId]) return prev;
    const next = { ...prev };
    delete next[surfaceId];
    return next;
  }

  if ('surfaceUpdate' in msg) {
    const { surfaceId, components } = msg.surfaceUpdate;
    const existing: A2uiSurfaceState = prev[surfaceId] || {
      surfaceId,
      rootId: null,
      ready: false,
      title: 'Dynamic Surface',
      sourceAgent: 'A.D.A.M.',
      anchorHint: 'rift',
      priority: 'normal',
      components: {},
      dataModel: {},
      updatedAt: now,
    };
    const mergedComponents: Record<string, A2uiComponentDef> = {
      ...existing.components,
    };
    (components || []).forEach((comp) => {
      if (comp && comp.id) {
        mergedComponents[comp.id] = comp;
      }
    });
    return {
      ...prev,
      [surfaceId]: {
        ...existing,
        components: mergedComponents,
        updatedAt: now,
      },
    };
  }

  if ('dataModelUpdate' in msg) {
    const { surfaceId, path, contents } = msg.dataModelUpdate;
    const existing: A2uiSurfaceState = prev[surfaceId] || {
      surfaceId,
      rootId: null,
      ready: false,
      title: 'Dynamic Surface',
      sourceAgent: 'A.D.A.M.',
      anchorHint: 'rift',
      priority: 'normal',
      components: {},
      dataModel: {},
      updatedAt: now,
    };
    return {
      ...prev,
      [surfaceId]: {
        ...existing,
        dataModel: setDataModelAtPath(existing.dataModel, path, contents || {}),
        updatedAt: now,
      },
    };
  }

  if ('beginRendering' in msg) {
    const {
      surfaceId,
      root,
      title,
      sourceAgent,
      anchorHint,
      priority,
    } = msg.beginRendering;
    const existing: A2uiSurfaceState = prev[surfaceId] || {
      surfaceId,
      rootId: root,
      ready: true,
      title: title || 'Dynamic Surface',
      sourceAgent: sourceAgent || 'A.D.A.M.',
      anchorHint: anchorHint || 'rift',
      priority: priority || 'normal',
      components: {},
      dataModel: {},
      updatedAt: now,
    };
    return {
      ...prev,
      [surfaceId]: {
        ...existing,
        rootId: root,
        ready: true,
        title: title || existing.title,
        sourceAgent: sourceAgent || existing.sourceAgent,
        anchorHint: anchorHint || existing.anchorHint,
        priority: priority || existing.priority,
        updatedAt: now,
      },
    };
  }

  return prev;
}

export function applyA2uiBatch(
  prev: Record<string, A2uiSurfaceState>,
  messages: A2uiEnvelopeMessage[]
): Record<string, A2uiSurfaceState> {
  return messages.reduce((acc, m) => applyA2uiMessage(acc, m), prev);
}

/**
 * Build interactive A2UI messages for a completed Scout Pathfinder dossier
 * so its atomic UI steps manifest directly from the Living Rift.
 */
export function buildScoutA2uiMessages(
  dossier: ScoutGuideDossier
): A2uiEnvelopeMessage[] {
  const surfaceId = `scout-${dossier.id}`;
  const formattedSteps = (dossier.steps || []).map((st) => ({
    id: st.id,
    label: `${st.stepNumber}. ${st.actionVerb} "${st.controlName}"`,
    sublabel: `${st.locationArea}${st.isInSubMenu && st.subMenuPath ? ` · ${st.subMenuPath}` : ''}${
      st.elementAbove ? ` · Above: ${st.elementAbove}` : ''
    }`,
    state: 'completed',
  }));

  return [
    {
      surfaceUpdate: {
        surfaceId,
        components: [
          {
            id: 'root',
            component: {
              Card: {
                title: { literalString: `Scout Vines · ${dossier.targetProduct}` },
                subtitle: { literalString: dossier.targetGoal },
                tone: 'sky',
                child: 'col',
              },
            },
          },
          {
            id: 'col',
            component: {
              Column: {
                children: ['meta-row', 'progress', 'steps', 'actions'],
                gap: 'sm',
              },
            },
          },
          {
            id: 'meta-row',
            component: {
              Row: {
                children: ['badge-sources', 'badge-steps'],
                gap: 'xs',
                justify: 'start',
              },
            },
          },
          {
            id: 'badge-sources',
            component: {
              Badge: {
                label: { path: '/meta/sourcesLabel' },
                tone: 'sky',
              },
            },
          },
          {
            id: 'badge-steps',
            component: {
              Badge: {
                label: { path: '/meta/stepsLabel' },
                tone: 'emerald',
              },
            },
          },
          {
            id: 'progress',
            component: {
              ProgressBar: {
                value: { literalNumber: 100 },
                label: { literalString: 'UI Vine Synthesis Ready' },
                tone: 'emerald',
              },
            },
          },
          {
            id: 'steps',
            component: {
              StepTicker: {
                stepsPath: '/steps',
              },
            },
          },
          {
            id: 'actions',
            component: {
              Row: {
                children: ['btn-tree', 'btn-speak', 'btn-close'],
                gap: 'xs',
                justify: 'between',
              },
            },
          },
          {
            id: 'btn-tree',
            component: {
              Button: {
                label: { literalString: 'Open Living Tree' },
                variant: 'primary',
                action: {
                  name: 'summon_manifest',
                  context: { manifestId: { literalString: 'graph' } },
                },
              },
            },
          },
          {
            id: 'btn-speak',
            component: {
              Button: {
                label: { literalString: 'Speak Steps' },
                variant: 'secondary',
                action: {
                  name: 'speak_surface',
                  context: {
                    text: { path: '/meta/spokenSummary' },
                  },
                },
              },
            },
          },
          {
            id: 'btn-close',
            component: {
              Button: {
                label: { literalString: 'Dissolve' },
                variant: 'ghost',
                action: { name: 'dismiss_surface' },
              },
            },
          },
        ],
      },
    },
    {
      dataModelUpdate: {
        surfaceId,
        contents: {
          meta: {
            sourcesLabel: `${(dossier.sourcesScanned || []).length} sources read`,
            stepsLabel: `${(dossier.steps || []).length} atomic vines`,
            spokenSummary: `Scout mapped ${dossier.steps.length} steps for ${dossier.targetProduct}: ${dossier.steps
              .slice(0, 3)
              .map((s) => `${s.actionVerb} ${s.controlName} in ${s.locationArea}`)
              .join(', then ')}.`,
          },
          steps: formattedSteps,
        },
      },
    },
    {
      beginRendering: {
        surfaceId,
        root: 'root',
        title: `Scout · ${dossier.targetProduct}`,
        sourceAgent: 'Scout Pathfinder',
        anchorHint: 'rift',
        priority: 'high',
      },
    },
  ];
}

/**
 * Build an urgent A2UI ActionGate surface for a T3 / Pager / Execution gate.
 */
export function buildExecutionGateA2uiMessages(
  gate: ExecutionGatePrompt
): A2uiEnvelopeMessage[] {
  const surfaceId = `gate-${gate.gateId}`;
  return [
    {
      surfaceUpdate: {
        surfaceId,
        components: [
          {
            id: 'root',
            component: {
              Card: {
                title: { literalString: 'Critical Execution Gate' },
                subtitle: { literalString: gate.actorName },
                tone: gate.severity === 'CRITICAL' ? 'rose' : 'amber',
                child: 'col',
              },
            },
          },
          {
            id: 'col',
            component: {
              Column: {
                children: ['gate-widget'],
                gap: 'sm',
              },
            },
          },
          {
            id: 'gate-widget',
            component: {
              ActionGate: {
                gateId: { literalString: gate.gateId },
                title: { path: '/gate/title' },
                detail: { path: '/gate/detail' },
                severity: gate.severity,
                approveAction: 'approve_gate',
                rejectAction: 'reject_gate',
                pauseAction: 'pause_execution',
              },
            },
          },
        ],
      },
    },
    {
      dataModelUpdate: {
        surfaceId,
        contents: {
          gate: {
            title: gate.title,
            detail: gate.detail,
            status: gate.status,
          },
        },
      },
    },
    {
      beginRendering: {
        surfaceId,
        root: 'root',
        title: `Gate · ${gate.actorName}`,
        sourceAgent: gate.actorName,
        anchorHint: 'rift',
        priority: 'critical',
      },
    },
  ];
}

export async function generateA2uiSurfaceFromIntent(params: {
  intent: string;
  archiveSummary?: string;
}): Promise<{
  messages: A2uiEnvelopeMessage[];
  spokenSummary?: string;
}> {
  const resp = await fetch('/api/a2ui/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || `A2UI generation failed (${resp.status})`);
  }
  return {
    messages: Array.isArray(data.messages) ? data.messages : [],
    spokenSummary: data.spokenSummary,
  };
}

export function buildCustomChartA2uiMessages(params: {
  title: string;
  subtitle?: string;
  tone?: 'amber' | 'sky' | 'emerald' | 'rose' | 'neutral';
  summaryText: string;
  chartType?: 'area' | 'bar' | 'line' | 'none';
  chartData?: { label: string; value: number; secondary?: number }[];
  steps?: { label: string; sublabel?: string; state?: string }[];
  buttons?: {
    label: string;
    actionName: string;
    context?: Record<string, string>;
  }[];
  sourceAgent?: string;
}): A2uiEnvelopeMessage[] {
  const surfaceId = `custom-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 5)}`;
  const hasChart =
    params.chartType !== 'none' &&
    Array.isArray(params.chartData) &&
    params.chartData.length > 0;
  const colChildren: string[] = ['summary'];
  if (hasChart) colChildren.push('chart');
  if (params.steps && params.steps.length > 0) colChildren.push('steps');
  if (params.buttons && params.buttons.length > 0) colChildren.push('btn-row');

  const components: A2uiComponentDef[] = [
    {
      id: 'root',
      component: {
        Card: {
          title: { literalString: params.title },
          subtitle: { literalString: params.subtitle || 'Live AI Control Surface' },
          tone: params.tone || 'amber',
          child: 'col',
        },
      },
    },
    {
      id: 'col',
      component: {
        Column: {
          children: colChildren,
          gap: 'sm',
        },
      },
    },
    {
      id: 'summary',
      component: {
        Text: {
          text: { literalString: params.summaryText },
          usageHint: 'body',
        },
      },
    },
  ];

  if (hasChart) {
    const hasSecondary = (params.chartData || []).some(
      (pt) => typeof pt.secondary === 'number'
    );
    components.push({
      id: 'chart',
      component: {
        Chart: {
          title: { literalString: params.title },
          chartType:
            params.chartType && params.chartType !== 'none'
              ? params.chartType
              : 'bar',
          dataPath: '/chartData',
          xKey: 'label',
          series: hasSecondary
            ? [
                { key: 'value', label: 'Primary', color: '#f59e0b' },
                { key: 'secondary', label: 'Secondary', color: '#38bdf8' },
              ]
            : [{ key: 'value', label: 'Metric', color: '#f59e0b' }],
          height: 150,
        },
      },
    });
  }

  if (params.steps && params.steps.length > 0) {
    components.push({
      id: 'steps',
      component: {
        StepTicker: {
          stepsPath: '/steps',
        },
      },
    });
  }

  if (params.buttons && params.buttons.length > 0) {
    const btnIds: string[] = [];
    params.buttons.slice(0, 4).forEach((b, idx) => {
      const id = `btn-${idx}`;
      btnIds.push(id);
      const contextSpec: Record<string, A2uiBoundValue> = {};
      if (b.context) {
        Object.entries(b.context).forEach(([k, v]) => {
          contextSpec[k] = { literalString: String(v) };
        });
      }
      components.push({
        id,
        component: {
          Button: {
            label: { literalString: b.label },
            variant: idx === 0 ? 'primary' : 'secondary',
            action: {
              name: b.actionName,
              context: contextSpec,
            },
          },
        },
      });
    });
    components.push({
      id: 'btn-row',
      component: {
        Row: {
          children: btnIds,
          gap: 'xs',
          justify: 'start',
        },
      },
    });
  }

  return [
    { surfaceUpdate: { surfaceId, components } },
    {
      dataModelUpdate: {
        surfaceId,
        contents: {
          chartData: params.chartData || [],
          steps: (params.steps || []).map((st, idx) => ({
            id: `st-${idx}`,
            label: st.label,
            sublabel: st.sublabel,
            state: st.state || 'completed',
          })),
        },
      },
    },
    {
      beginRendering: {
        surfaceId,
        root: 'root',
        title: params.title,
        sourceAgent: params.sourceAgent || 'A.D.A.M. Omnicontrol',
        anchorHint: 'rift',
        priority: 'high',
      },
    },
  ];
}

export function buildCapabilitiesSummaryA2uiMessages(stats: {
  enabledUpgradeCount: number;
  totalUpgradeCount: number;
  entityCount: number;
  docCount: number;
  workReadyCount: number;
  sourceFileCount?: number;
}): A2uiEnvelopeMessage[] {
  return buildCustomChartA2uiMessages({
    title: 'A.D.A.M. System & Upgrade Telemetry',
    subtitle: `${stats.enabledUpgradeCount}/${stats.totalUpgradeCount} upgrades active · ${stats.sourceFileCount ?? 40}+ inspected source modules`,
    tone: 'emerald',
    summaryText:
      'Live workspace telemetry, upgrade activation controls, and code introspection shortcuts directly on the Rift.',
    chartType: 'bar',
    chartData: [
      { label: 'Upgrades', value: stats.enabledUpgradeCount },
      { label: 'Projects', value: stats.entityCount },
      { label: 'Docs', value: stats.docCount },
      { label: 'Ready Tasks', value: stats.workReadyCount },
    ],
    steps: [
      {
        label: 'Activate & Expand All 20 Upgrade Engines',
        sublabel: 'Runs Monetization Oracle, Dream Cycle, Charter Scaling & Hygiene Scan live.',
        state: stats.enabledUpgradeCount >= stats.totalUpgradeCount ? 'completed' : 'running',
      },
      {
        label: 'Self-Code & Limitation Introspection',
        sublabel: 'Read workspace source modules and stage reversible patch proposals in Brain Chat.',
        state: 'completed',
      },
    ],
    buttons: [
      {
        label: 'Activate All 20',
        actionName: 'activate_upgrade',
        context: { upgradeId: 'ALL' },
      },
      {
        label: 'Termux Telemetry',
        actionName: 'summon_manifest',
        context: { manifestId: 'termux' },
      },
      {
        label: 'Upgrade Nexus',
        actionName: 'summon_manifest',
        context: { manifestId: 'upgrades' },
      },
      {
        label: 'Open Brain Chat',
        actionName: 'open_chat',
      },
    ],
    sourceAgent: 'System Self-Monitor',
  });
}
