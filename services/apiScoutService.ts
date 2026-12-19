import type {
  Archive,
  FreeApiCatalogEntry,
  ThinkingAgent,
  VaultSecret,
} from '../types';

export interface SkillApiGap {
  id: string;
  label: string;
  query: string;
  reason: string;
  recommendedCategory: string;
}

export interface ApiProbeResult {
  ok: boolean;
  httpStatus: number;
  latencyMs: number;
  contentType: string;
  isJson: boolean;
  preview: string;
  probedAt: string;
}

export function isSafeExternalHttpUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export async function discoverFreeApis(params: {
  goalOrSkill?: string;
  entityNames?: string[];
  existingSecretKeys?: string[];
  includeZeroKey?: boolean;
  includeFreeTierKey?: boolean;
  useWebGrounding?: boolean;
}): Promise<{
  apis: FreeApiCatalogEntry[];
  citations: { title: string; uri: string }[];
}> {
  const resp = await fetch('/api/agents/api-scout/discover', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await resp.json();
  if (!resp.ok || !data?.ok) {
    throw new Error(data?.error || `API discovery failed (${resp.status})`);
  }
  return {
    apis: Array.isArray(data.apis) ? data.apis : [],
    citations: Array.isArray(data.citations) ? data.citations : [],
  };
}

export async function probeApiEndpoint(params: {
  url: string;
  method?: 'GET' | 'HEAD';
  secret?: VaultSecret;
  authHeaderName?: string;
  authPrefix?: string;
}): Promise<ApiProbeResult> {
  const resp = await fetch('/api/agents/api-scout/probe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await resp.json();
  if (!resp.ok && !data?.probedAt) {
    throw new Error(data?.error || `Endpoint probe failed (${resp.status})`);
  }
  return {
    ok: Boolean(data?.ok),
    httpStatus: Number(data?.httpStatus || 0),
    latencyMs: Number(data?.latencyMs || 0),
    contentType: String(data?.contentType || ''),
    isJson: Boolean(data?.isJson),
    preview: String(data?.preview || data?.error || ''),
    probedAt: String(data?.probedAt || new Date().toISOString()),
  };
}

export async function parseAndSealBatchEnvKeys(rawText: string): Promise<{
  sealedCount: number;
  secrets: VaultSecret[];
}> {
  const resp = await fetch('/api/agents/api-scout/parse-env-keys', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rawText }),
  });
  const data = await resp.json();
  if (!resp.ok || !data?.ok) {
    throw new Error(data?.error || `Batch key import failed (${resp.status})`);
  }
  return {
    sealedCount: Number(data.sealedCount || 0),
    secrets: Array.isArray(data.secrets) ? data.secrets : [],
  };
}

export function detectSkillApiGaps(archive: Archive): SkillApiGap[] {
  const textCorpus = [
    ...(archive.entities || []).map((e) => `${e.name} ${e.summary} ${e.type}`),
    ...(archive.workItems || []).map((w) => `${w.title} ${w.nextAction || ''}`),
    ...(archive.agents || []).map((a) => `${a.name} ${(a.skills || []).join(' ')}`),
  ]
    .join(' ')
    .toLowerCase();

  const existingKeys = new Set(
    (archive.vaultSecrets || []).map((s) => s.key.toUpperCase())
  );

  const candidates: (SkillApiGap & {
    pattern: RegExp;
    coveredByKeys: string[];
  })[] = [
    {
      id: 'gap-scrape-search',
      label: 'Web Scraping & Live Search',
      query: 'web search scraper markdown reader zero-key free api',
      reason: 'Gives agents live web reading and search citations without hitting paywalls.',
      recommendedCategory: 'Scraping / Search',
      pattern: /\b(web|scrape|crawl|search|research|reddit|news|article|url|browser)\b/,
      coveredByKeys: ['JINA_READER_PUBLIC', 'TAVILY_API_KEY', 'BRAVE_SEARCH_API_KEY', 'FIRECRAWL_API_KEY'],
    },
    {
      id: 'gap-free-llm',
      label: 'Zero-Cost Open-Model Routing',
      query: 'free llm inference api groq openrouter huggingface no credit card',
      reason: 'Unlocks secondary worker LLM throughput alongside built-in Gemini inference.',
      recommendedCategory: 'LLM / Inference',
      pattern: /\b(inference|model|llm|worker|reasoning|classify|generate|agent|hive)\b/,
      coveredByKeys: ['GROQ_API_KEY', 'OPENROUTER_API_KEY', 'HUGGINGFACE_API_TOKEN'],
    },
    {
      id: 'gap-research-docs',
      label: 'Scientific & Research Corpora',
      query: 'arxiv wikipedia hacker news public knowledge zero-key api',
      reason: 'Directly feeds papers, structured definitions, and tech threads into research entities.',
      recommendedCategory: 'Research / Knowledge',
      pattern: /\b(paper|arxiv|math|theory|physics|science|wiki|invariant|proof|axiom)\b/,
      coveredByKeys: ['ARXIV_PUBLIC_API', 'WIKIPEDIA_REST_PUBLIC', 'HN_ALGOLIA_PUBLIC'],
    },
    {
      id: 'gap-finance-market',
      label: 'Market, Crypto & FX Telemetry',
      query: 'coingecko frankfurter forex finance market zero-key api',
      reason: 'Provides live pricing and currency conversion for monetization and finance builds.',
      recommendedCategory: 'Finance / Market',
      pattern: /\b(price|market|monetiz|revenue|crypto|fx|currency|finance|roi|trade)\b/,
      coveredByKeys: ['COINGECKO_PUBLIC_API', 'FRANKFURTER_FX_PUBLIC'],
    },
    {
      id: 'gap-github-dev',
      label: 'GitHub & Developer Tooling',
      query: 'github public repository metadata developer api',
      reason: 'Inspects open repositories, releases, and scaffolds directly from URLs.',
      recommendedCategory: 'Developer / Code',
      pattern: /\b(github|repo|code|build|deploy|sdk|scaffold|git|software)\b/,
      coveredByKeys: ['GITHUB_PUBLIC_REST'],
    },
    {
      id: 'gap-geo-weather',
      label: 'Geolocation & Weather Data',
      query: 'open-meteo nominatim geocoding weather zero-key api',
      reason: 'Adds location lookup and forecast tools for physical/field apps.',
      recommendedCategory: 'Weather / Geo',
      pattern: /\b(weather|climate|location|map|geo|address|city|route|field)\b/,
      coveredByKeys: ['OPEN_METEO_PUBLIC', 'OSM_NOMINATIM_PUBLIC'],
    },
    {
      id: 'gap-email-ops',
      label: 'Transactional Notifications & Email',
      query: 'resend free email notification api',
      reason: 'Allows approved agents to send summaries and deliverables cleanly.',
      recommendedCategory: 'Email / Notifications',
      pattern: /\b(email|mail|notify|digest|newsletter|outreach|alert)\b/,
      coveredByKeys: ['RESEND_API_KEY'],
    },
  ];

  const matched = candidates.filter((c) => {
    const alreadyWired = c.coveredByKeys.some((k) => existingKeys.has(k));
    if (alreadyWired) return false;
    return c.pattern.test(textCorpus);
  });

  if (matched.length > 0) {
    return matched.slice(0, 5).map(({ id, label, query, reason, recommendedCategory }) => ({
      id,
      label,
      query,
      reason,
      recommendedCategory,
    }));
  }

  return candidates.slice(0, 4).map(({ id, label, query, reason, recommendedCategory }) => ({
    id,
    label,
    query,
    reason,
    recommendedCategory,
  }));
}

function appendSkillsToAgents(
  agents: ThinkingAgent[],
  entry: FreeApiCatalogEntry,
  targetAgentIds?: string[]
): ThinkingAgent[] {
  const effectiveTargets = new Set(
    targetAgentIds && targetAgentIds.length > 0
      ? targetAgentIds
      : entry.recommendedAgentIds.length > 0
      ? entry.recommendedAgentIds
      : ['agent-api-keymaster', 'agent-builder']
  );

  const skillTag = `api:${entry.envVarName.toLowerCase()}`;
  const primarySkill = entry.recommendedSkills?.[0];

  return agents.map((agent) => {
    if (!effectiveTargets.has(agent.id)) return agent;
    const existingLower = new Set((agent.skills || []).map((s) => s.toLowerCase()));
    const additions: string[] = [];
    if (!existingLower.has(skillTag.toLowerCase())) additions.push(skillTag);
    if (primarySkill && !existingLower.has(primarySkill.toLowerCase())) {
      additions.push(primarySkill);
    }
    if (additions.length === 0) return agent;
    return {
      ...agent,
      skills: [...(agent.skills || []), ...additions],
    };
  });
}

function upsertDiscoveredApiList(
  existingList: FreeApiCatalogEntry[],
  updatedEntry: FreeApiCatalogEntry
): FreeApiCatalogEntry[] {
  const idx = existingList.findIndex(
    (item) => item.id === updatedEntry.id || item.envVarName === updatedEntry.envVarName
  );
  if (idx === -1) return [updatedEntry, ...existingList];
  const next = [...existingList];
  next[idx] = updatedEntry;
  return next;
}

export function wireZeroKeyApiIntoArchive(
  archive: Archive,
  entry: FreeApiCatalogEntry,
  targetAgentIds?: string[]
): Archive {
  const existingSecrets = archive.vaultSecrets || [];
  const allowedAgentIds =
    targetAgentIds && targetAgentIds.length > 0
      ? targetAgentIds
      : entry.recommendedAgentIds.length > 0
      ? entry.recommendedAgentIds
      : ['*'];

  const existingSecret = existingSecrets.find(
    (s) => s.key.toUpperCase() === entry.envVarName.toUpperCase()
  );

  const secretId = existingSecret?.id || `secret-zero-${entry.id}-${Date.now().toString(36)}`;
  const zeroKeyHandle: VaultSecret = existingSecret
    ? {
        ...existingSecret,
        allowedDomains: Array.from(
          new Set([...(existingSecret.allowedDomains || []), entry.allowedDomain.toLowerCase()])
        ),
        allowedAgentIds:
          existingSecret.allowedAgentIds?.includes('*')
            ? ['*']
            : Array.from(new Set([...(existingSecret.allowedAgentIds || []), ...allowedAgentIds])),
        updatedAt: new Date().toISOString(),
      }
    : {
        id: secretId,
        key: entry.envVarName,
        value: '[PUBLIC_ZERO_KEY]',
        secretPreview: 'Public Zero-Key',
        description: `${entry.name} (${entry.freeTierLimit}) · Test: ${entry.testEndpoint}`,
        category: 'api_key',
        updatedAt: new Date().toISOString(),
        accessTier: 'T0_OPEN_READ',
        allowedAgentIds,
        allowedRoles: [],
        allowedDomains: [entry.allowedDomain.toLowerCase()],
        allowedMethods: ['GET'],
        maxRequestsPerHour: 120,
        criticalGatePolicy: {
          blockFinancial: true,
          blockDelete: true,
          blockCoreArchitecture: true,
        },
        exceptions: [],
      };

  const nextSecrets = existingSecret
    ? existingSecrets.map((s) => (s.id === existingSecret.id ? zeroKeyHandle : s))
    : [zeroKeyHandle, ...existingSecrets];

  const updatedEntry: FreeApiCatalogEntry = {
    ...entry,
    status: 'WIRED_VAULT',
    linkedSecretId: zeroKeyHandle.id,
  };

  return {
    ...archive,
    vaultSecrets: nextSecrets,
    discoveredApis: upsertDiscoveredApiList(archive.discoveredApis || [], updatedEntry),
    agents: appendSkillsToAgents(archive.agents || [], updatedEntry, targetAgentIds),
  };
}

export function wireSealedKeyApiIntoArchive(
  archive: Archive,
  entry: FreeApiCatalogEntry,
  sealedSecret: VaultSecret,
  targetAgentIds?: string[]
): Archive {
  const existingSecrets = archive.vaultSecrets || [];
  const filteredSecrets = existingSecrets.filter(
    (s) => s.id !== sealedSecret.id && s.key.toUpperCase() !== sealedSecret.key.toUpperCase()
  );

  const updatedEntry: FreeApiCatalogEntry = {
    ...entry,
    status: 'WIRED_VAULT',
    linkedSecretId: sealedSecret.id,
  };

  return {
    ...archive,
    vaultSecrets: [sealedSecret, ...filteredSecrets],
    discoveredApis: upsertDiscoveredApiList(archive.discoveredApis || [], updatedEntry),
    agents: appendSkillsToAgents(archive.agents || [], updatedEntry, targetAgentIds),
  };
}
