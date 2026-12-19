import type {
  Archive,
  HopfRetrievalHit,
  HopfT2Signature,
  MathCheckReport,
  ParadoxJunction,
} from '../types';
import {
  buildDeterministicHarmonicVector,
  computeEmeraldAttractorWeights,
  computeToroidalResonance,
  ensureHopfManifoldSynchronized,
  evaluateMathCheck,
  getFeatureFlags,
  locateParadoxJunctions,
  projectVectorToHopfT2Signature,
} from './hopfManifoldService';

export interface EmbedBatchResult {
  embeddings: number[][];
  model: string;
  fallbackUsed: boolean;
}

/**
 * Fetch real gemini-embedding-2 vectors from server proxy, gracefully falling back
 * to deterministic harmonic Clifford vectors if offline or key-restricted.
 */
export async function fetchBatchEmbeddings(
  texts: string[],
  headCount: number
): Promise<EmbedBatchResult> {
  const clean = texts.map((t) => (t || '').slice(0, 8000));
  if (clean.length === 0) {
    return { embeddings: [], model: 'harmonic-clifford-fallback', fallbackUsed: true };
  }
  try {
    const resp = await fetch('/api/gemini/embed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ texts: clean }),
    });
    if (resp.ok) {
      const data = await resp.json();
      if (
        Array.isArray(data.embeddings) &&
        data.embeddings.length === clean.length &&
        data.embeddings.every((v: unknown) => Array.isArray(v) && v.length > 0)
      ) {
        return {
          embeddings: data.embeddings,
          model: data.model || 'gemini-embedding-2',
          fallbackUsed: Boolean(data.fallbackUsed),
        };
      }
    }
  } catch {
    // Graceful deterministic fallback below
  }
  return {
    embeddings: clean.map((t) => buildDeterministicHarmonicVector(t, headCount)),
    model: 'harmonic-clifford-fallback',
    fallbackUsed: true,
  };
}

/**
 * Re-index Archive entities and syntheses with real neural embeddings (or deterministic harmonic fallback),
 * projecting into the Multi-Head Hopf-T2 Clifford Torus manifold and updating MathCheck + ParadoxJunctions.
 */
export async function recomputeArchiveHopfEmbeddings(
  archive: Archive,
  onProgress?: (msg: string) => void
): Promise<{
  archive: Archive;
  modelUsed: string;
  indexedCount: number;
  fallbackUsed: boolean;
}> {
  const flags = getFeatureFlags(archive);
  const headCount = flags.hopfHeadCount;
  const gain = flags.emeraldAttractorGain;

  const targets: {
    id: string;
    kind: HopfT2Signature['targetKind'];
    title: string;
    platform: string;
    text: string;
    rules: string[];
  }[] = [];

  (archive.entities || []).forEach((ent) => {
    const rules = (ent.invariants || []).map((i) => `${i.name}: ${i.rule}`);
    const body = [
      ent.name,
      ent.type,
      ent.summary,
      ...rules,
      ...(ent.components || []).map((c) => `${c.name}: ${c.description}`),
    ]
      .filter(Boolean)
      .join(' | ');
    targets.push({
      id: ent.id,
      kind: 'entity',
      title: ent.name,
      platform: ent.sourceFiles?.[0] || 'Archive',
      text: body,
      rules,
    });
  });

  (archive.axiomaticSyntheses || []).forEach((syn) => {
    targets.push({
      id: syn.id,
      kind: 'synthesis',
      title: syn.title,
      platform: 'Axiomatic Synthesis',
      text: [syn.title, syn.essence, syn.governingEquationsLatex, ...syn.governingAxioms].join(' | '),
      rules: [syn.governingEquationsLatex, ...syn.governingAxioms].filter(Boolean),
    });
  });

  (archive.connectorItems || []).slice(0, 40).forEach((item) => {
    targets.push({
      id: item.id,
      kind: 'connector',
      title: item.title,
      platform: item.platform,
      text: `${item.title}\n${item.content.slice(0, 2000)}`,
      rules: item.tags || [],
    });
  });

  const nextIndex: Record<string, HopfT2Signature> = { ...(archive.hopfIndex || {}) };
  const nextChecks: Record<string, MathCheckReport> = { ...(archive.mathCheckReports || {}) };
  let modelUsed = 'harmonic-clifford-fallback';
  let fallbackUsed = true;

  // Batch embed in chunks of 16
  const chunkSize = 16;
  for (let start = 0; start < targets.length; start += chunkSize) {
    const slice = targets.slice(start, start + chunkSize);
    if (onProgress) {
      onProgress(`Projecting batch ${Math.floor(start / chunkSize) + 1} / ${Math.max(1, Math.ceil(targets.length / chunkSize))} into (T^2)^${headCount}...`);
    }
    const batch = await fetchBatchEmbeddings(
      slice.map((t) => t.text),
      headCount
    );
    modelUsed = batch.model;
    fallbackUsed = batch.fallbackUsed;

    slice.forEach((t, idx) => {
      const sig = projectVectorToHopfT2Signature({
        targetId: t.id,
        targetKind: t.kind,
        title: t.title,
        sourcePlatform: t.platform,
        embedding: batch.embeddings[idx],
        fallbackText: t.text,
        headCount,
        attractorGain: gain,
        embeddingModel: batch.model,
      });
      nextIndex[t.id] = sig;
      nextChecks[t.id] = evaluateMathCheck({
        targetId: t.id,
        targetTitle: t.title,
        signature: sig,
        equationsOrRules: t.rules,
      });
    });
  }

  const paradoxJunctions = locateParadoxJunctions(archive, nextIndex);
  const synchronized = ensureHopfManifoldSynchronized({
    ...archive,
    hopfIndex: nextIndex,
    mathCheckReports: nextChecks,
    paradoxJunctions,
  });

  return {
    archive: synchronized,
    modelUsed,
    indexedCount: targets.length,
    fallbackUsed,
  };
}

/**
 * Hybrid Vector + Multi-Head Hopf-T2 Emerald Attractor + 1-2 Hop GraphRAG Retrieval.
 */
export async function retrieveHybridHopfContext(
  archive: Archive,
  query: string,
  options?: {
    topK?: number;
    maxGraphHops?: 1 | 2;
    useRemoteEmbedding?: boolean;
  }
): Promise<{
  hits: HopfRetrievalHit[];
  promptContext: string;
  querySignature: HopfT2Signature;
  modelUsed: string;
}> {
  const flags = getFeatureFlags(archive);
  const topK = options?.topK ?? 6;
  const maxHops = options?.maxGraphHops ?? 2;

  const syncedArchive = ensureHopfManifoldSynchronized(archive);
  const index = syncedArchive.hopfIndex || {};
  const checks = syncedArchive.mathCheckReports || {};
  const junctions = syncedArchive.paradoxJunctions || [];

  let queryEmbedding: number[] = buildDeterministicHarmonicVector(query, flags.hopfHeadCount);
  let modelUsed = 'harmonic-clifford-fallback';

  if (options?.useRemoteEmbedding !== false && query.trim().length > 2) {
    const res = await fetchBatchEmbeddings([query], flags.hopfHeadCount);
    if (res.embeddings[0] && res.embeddings[0].length > 0) {
      queryEmbedding = res.embeddings[0];
      modelUsed = res.model;
    }
  }

  const querySignature = projectVectorToHopfT2Signature({
    targetId: 'query-probe',
    targetKind: 'stream',
    title: query.slice(0, 64) || 'Query Probe',
    sourcePlatform: 'A.D.A.M. Probe',
    embedding: queryEmbedding,
    fallbackText: query,
    headCount: flags.hopfHeadCount,
    attractorGain: flags.emeraldAttractorGain,
    embeddingModel: modelUsed,
  });

  const sigList = Object.values(index);
  if (sigList.length === 0) {
    return {
      hits: [],
      promptContext: 'No Hopf-T2 signatures indexed yet.',
      querySignature,
      modelUsed,
    };
  }

  const rawScores = sigList.map((sig) => computeToroidalResonance(querySignature, sig).cosineResonance);
  const attractorWeights = computeEmeraldAttractorWeights(rawScores, flags.emeraldAttractorGain);

  const entityMap = new Map((syncedArchive.entities || []).map((e) => [e.id, e]));
  const synthMap = new Map((syncedArchive.axiomaticSyntheses || []).map((s) => [s.id, s]));
  const connMap = new Map((syncedArchive.connectorItems || []).map((c) => [c.id, c]));

  const scored = sigList
    .map((sig, idx) => ({
      sig,
      score: rawScores[idx],
      weight: attractorWeights[idx],
      hops: 0,
    }))
    .sort((a, b) => b.score - a.score);

  const topSeeds = scored.slice(0, Math.min(3, scored.length));
  const bestHopMap = new Map<string, number>();
  topSeeds.forEach((s) => bestHopMap.set(s.sig.targetId, 0));

  // GraphRAG 1-2 hop traversal along EntityConnection edges
  const connections = syncedArchive.connections || [];
  let frontier = new Set<string>(topSeeds.map((s) => s.sig.targetId));
  for (let hop = 1; hop <= maxHops; hop++) {
    const nextFrontier = new Set<string>();
    connections.forEach((edge) => {
      if (frontier.has(edge.sourceId) && !bestHopMap.has(edge.targetId)) {
        bestHopMap.set(edge.targetId, hop);
        nextFrontier.add(edge.targetId);
      }
      if (frontier.has(edge.targetId) && !bestHopMap.has(edge.sourceId)) {
        bestHopMap.set(edge.sourceId, hop);
        nextFrontier.add(edge.sourceId);
      }
    });
    frontier = nextFrontier;
    if (frontier.size === 0) break;
  }

  // Build unified hit list blending direct toroidal seeds & graph-reachable neighbors
  const byId = new Map(scored.map((s) => [s.sig.targetId, s]));
  const selectedRows = new Map<string, { sig: HopfT2Signature; score: number; weight: number; hops: number }>();
  scored.slice(0, topK).forEach((row) => selectedRows.set(row.sig.targetId, row));
  bestHopMap.forEach((hops, id) => {
    const row = byId.get(id);
    if (row && !selectedRows.has(id) && selectedRows.size < topK + 3) {
      selectedRows.set(id, { ...row, hops });
    }
  });

  const hits: HopfRetrievalHit[] = Array.from(selectedRows.values())
    .sort((a, b) => {
      const boostA = a.score + (a.hops > 0 ? 0.08 / a.hops : 0.05);
      const boostB = b.score + (b.hops > 0 ? 0.08 / b.hops : 0.05);
      return boostB - boostA;
    })
    .slice(0, topK)
    .map(({ sig, score, weight, hops }) => {
      const ent = entityMap.get(sig.targetId);
      const syn = synthMap.get(sig.targetId);
      const con = connMap.get(sig.targetId);
      const check = checks[sig.targetId];
      const junction = junctions.find(
        (j) => j.sourceIdA === sig.targetId || j.sourceIdB === sig.targetId
      );

      const excerpt = ent
        ? ent.summary
        : syn
        ? syn.essence
        : con
        ? con.content.slice(0, 260)
        : sig.title;

      const sharedInvariants = ent
        ? (ent.invariants || []).map((i) => `${i.name}: ${i.rule}`).slice(0, 3)
        : syn
        ? (syn.governingAxioms || []).slice(0, 3)
        : [];

      return {
        targetId: sig.targetId,
        targetKind: sig.targetKind,
        title: sig.title,
        excerpt: excerpt.slice(0, 280),
        toroidalResonance: Number(score.toFixed(4)),
        attractorWeight: Number(weight.toFixed(4)),
        graphHops: hops,
        mathVerified: check ? check.passed : true,
        sharedInvariants,
        paradoxJunctionNote: junction
          ? `${junction.titleA} ↔ ${junction.titleB} (Δθ₀=${junction.phaseTensionRad} rad): ${junction.sharedInvariantCandidate}`
          : undefined,
        sourceProvenance: sig.sourcePlatform || sig.targetKind,
      };
    });

  const promptContext = [
    `[HOPF-T2 MANIFOLD RESONANCE · Gain=${flags.emeraldAttractorGain} · Heads=${flags.hopfHeadCount} · Model=${modelUsed}]`,
    ...hits.map(
      (h, i) =>
        `#${i + 1} ${h.title} (${h.targetKind}, R=${h.toroidalResonance.toFixed(3)}, w=${(h.attractorWeight * 100).toFixed(1)}%, hop=${h.graphHops}, math=${h.mathVerified ? 'CLOSED' : 'RESIDUAL'})\n` +
        `   Summary: ${h.excerpt}\n` +
        (h.sharedInvariants.length > 0 ? `   Invariants: ${h.sharedInvariants.join(' | ')}\n` : '') +
        (h.paradoxJunctionNote ? `   Bifurcation Junction: ${h.paradoxJunctionNote}\n` : '')
    ),
  ].join('\n');

  return {
    hits,
    promptContext,
    querySignature,
    modelUsed,
  };
}

/**
 * Call Gemini formal mathematical verification & junction lift solver on backend.
 */
export async function requestServerMathCheck(params: {
  title: string;
  equationsOrRules?: string[];
  junction?: ParadoxJunction & { summaryA?: string; summaryB?: string };
}): Promise<{
  mathematicallyClosed: boolean;
  conservedInvariant: string;
  liftResolution: string;
  residualOrGap: string;
}> {
  const resp = await fetch('/api/hopf/math-check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: params.title,
      equationsOrRules: params.equationsOrRules || [],
      junctionPair: params.junction
        ? {
            titleA: params.junction.titleA,
            titleB: params.junction.titleB,
            summaryA: params.junction.summaryA || '',
            summaryB: params.junction.summaryB || '',
            phaseTensionRad: params.junction.phaseTensionRad,
            orthogonalResonance: params.junction.orthogonalResonance,
          }
        : null,
    }),
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.error || `Math check failed (${resp.status})`);
  }
  return resp.json();
}
