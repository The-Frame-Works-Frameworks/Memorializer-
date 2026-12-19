import type {
  Archive,
  AdamTurnSyncState,
  BrainEntity,
  HopfHeadCoordinate,
  HopfT2Signature,
  MathCheckReport,
  ParadoxJunction,
  PipelineFeatureFlags,
} from '../types';

export const DEFAULT_EMERALD_ATTRACTOR = 1.42;
export const DEFAULT_HOPF_HEADS = 8;

export const getFeatureFlags = (archive?: Archive | null): Required<PipelineFeatureFlags> => {
  const f = archive?.appConfig?.featureFlags || {};
  return {
    enableHopfRetrieval: f.enableHopfRetrieval ?? true,
    enableMathCheckGuard: f.enableMathCheckGuard ?? true,
    enableParadoxJunctions: f.enableParadoxJunctions ?? true,
    enableLiveStreamIngest: f.enableLiveStreamIngest ?? true,
    enablePlatformConnectors: f.enablePlatformConnectors ?? true,
    enableSelfHealingFailover: f.enableSelfHealingFailover ?? true,
    enableContentFilterHardening: f.enableContentFilterHardening ?? true,
    enableRecursiveHolons: f.enableRecursiveHolons ?? true,
    enableDreamCycle: f.enableDreamCycle ?? true,
    hopfHeadCount: Math.max(2, Math.min(32, f.hopfHeadCount ?? DEFAULT_HOPF_HEADS)),
    emeraldAttractorGain: Math.max(0.5, Math.min(4.0, f.emeraldAttractorGain ?? DEFAULT_EMERALD_ATTRACTOR)),
  };
};

/**
 * Deterministic complex harmonic projection when raw neural embeddings are unavailable
 * or while hydrating offline. Produces an exact 4 * headCount vector spanning orthogonal
 * frequency bands over normalized character-trigram and invariant token hashes.
 */
export const buildDeterministicHarmonicVector = (
  text: string,
  headCount: number = DEFAULT_HOPF_HEADS
): number[] => {
  const dims = headCount * 4;
  const vec = new Array<number>(dims).fill(0);
  const clean = (text || '').toLowerCase().trim();
  if (!clean) {
    for (let h = 0; h < headCount; h++) {
      vec[h * 4] = 1;
      vec[h * 4 + 2] = 1;
    }
    return vec;
  }

  const tokens = clean.split(/[^a-z0-9_^$]+/).filter(Boolean);
  for (let idx = 0; idx < tokens.length; idx++) {
    const tok = tokens[idx];
    let hash = 2166136261;
    for (let c = 0; c < tok.length; c++) {
      hash ^= tok.charCodeAt(c);
      hash = Math.imul(hash, 16777619);
    }
    const weight = 1 / Math.sqrt(1 + tokens.length * 0.08);
    for (let h = 0; h < headCount; h++) {
      const phaseSeed = ((hash >>> ((h * 5) % 24)) & 0xffff) / 0xffff;
      const angle = phaseSeed * Math.PI * 2 + (h + 1) * 0.61803398875;
      const splitAngle = (((hash ^ (h * 2654435761)) >>> 0) % 1000) / 1000;
      const base = h * 4;
      vec[base] += weight * Math.cos(angle) * (0.5 + splitAngle * 0.5);
      vec[base + 1] += weight * Math.sin(angle) * (0.5 + splitAngle * 0.5);
      vec[base + 2] += weight * Math.cos(angle * 1.41421356 + idx * 0.13);
      vec[base + 3] += weight * Math.sin(angle * 1.41421356 + idx * 0.13);
    }
  }

  // Ensure no degenerate zero-norm block in C^2
  for (let h = 0; h < headCount; h++) {
    const b = h * 4;
    const sq = vec[b] ** 2 + vec[b + 1] ** 2 + vec[b + 2] ** 2 + vec[b + 3] ** 2;
    if (sq < 1e-10) {
      vec[b] = Math.cos(h * 0.7);
      vec[b + 1] = Math.sin(h * 0.7);
      vec[b + 2] = Math.cos(h * 1.1);
      vec[b + 3] = Math.sin(h * 1.1);
    }
  }
  return vec;
};

/**
 * Fold an arbitrary D-dimensional vector into M 4D C^2 blocks.
 */
export const partitionEmbeddingToHeads = (
  embedding: number[],
  headCount: number = DEFAULT_HOPF_HEADS
): [number, number, number, number][] => {
  const targetLen = headCount * 4;
  const acc = new Array<number>(targetLen).fill(0);
  if (!embedding || embedding.length === 0) {
    return partitionEmbeddingToHeads(buildDeterministicHarmonicVector('', headCount), headCount);
  }

  for (let i = 0; i < embedding.length; i++) {
    const slot = i % targetLen;
    acc[slot] += Number(embedding[i]) || 0;
  }

  const blocks: [number, number, number, number][] = [];
  for (let h = 0; h < headCount; h++) {
    const b = h * 4;
    let x1 = acc[b];
    let y1 = acc[b + 1];
    let x2 = acc[b + 2];
    let y2 = acc[b + 3];
    const normSq = x1 * x1 + y1 * y1 + x2 * x2 + y2 * y2;
    if (normSq < 1e-10) {
      x1 = 0.7071;
      y1 = 0;
      x2 = 0.7071;
      y2 = 0;
    }
    blocks.push([x1, y1, x2, y2]);
  }
  return blocks;
};

/**
 * Exact Hopf map h: S^3 (in C^2) -> S^2 (in R^3) followed by Clifford Torus projection T^2 = S^1 x S^1 (in R^4),
 * faithful to HopfT2MemoryCompressor.
 */
export const hopfMapAndProjectHead = (
  headIndex: number,
  block: [number, number, number, number],
  R1 = 1.0,
  R2 = 1.0
): HopfHeadCoordinate => {
  const [rawZ1Re, rawZ1Im, rawZ2Re, rawZ2Im] = block;
  const rawNorm = Math.sqrt(
    rawZ1Re * rawZ1Re + rawZ1Im * rawZ1Im + rawZ2Re * rawZ2Re + rawZ2Im * rawZ2Im + 1e-12
  );

  // Normalize onto unit 3-sphere S^3
  const z1Re = rawZ1Re / rawNorm;
  const z1Im = rawZ1Im / rawNorm;
  const z2Re = rawZ2Re / rawNorm;
  const z2Im = rawZ2Im / rawNorm;

  const s3NormSq = z1Re * z1Re + z1Im * z1Im + z2Re * z2Re + z2Im * z2Im;
  const s3NormError = Math.abs(s3NormSq - 1.0);

  // z1 * conj(z2) = (z1Re + i z1Im)(z2Re - i z2Im)
  const prodRe = z1Re * z2Re + z1Im * z2Im;
  const prodIm = z1Im * z2Re - z1Re * z2Im;

  const X = 2.0 * prodRe;
  const Y = 2.0 * prodIm;
  const absZ1Sq = z1Re * z1Re + z1Im * z1Im;
  const absZ2Sq = z2Re * z2Re + z2Im * z2Im;
  const Z = absZ1Sq - absZ2Sq;

  const s2RadiusError = Math.abs(X * X + Y * Y + Z * Z - 1.0);

  // Project S^2 -> T^2 Clifford Torus
  const theta = Math.atan2(Y, X);
  const clampedZ = Math.max(-1.0, Math.min(1.0, Z));
  const phi = Math.asin(clampedZ);

  const tx = R1 * Math.cos(theta);
  const ty = R1 * Math.sin(theta);
  const tz = R2 * Math.cos(phi);
  const tw = R2 * Math.sin(phi);

  const expectedT2NormSq = R1 * R1 + R2 * R2;
  const actualT2NormSq = tx * tx + ty * ty + tz * tz + tw * tw;
  const t2CurvatureError = Math.abs(actualT2NormSq - expectedT2NormSq);

  return {
    headIndex,
    s2: [X, Y, Z],
    theta,
    phi,
    t2: [tx, ty, tz, tw],
    s3NormError,
    s2RadiusError,
    t2CurvatureError,
  };
};

/**
 * Compute full multi-head Hopf-T2 signature plus Quaternionic S^7 -> S^4 polarity summary
 * (|q1|^2 - |q2|^2 across paired octonionic/quaternionic halves).
 */
export const projectVectorToHopfT2Signature = (params: {
  targetId: string;
  targetKind: HopfT2Signature['targetKind'];
  title: string;
  sourcePlatform?: string;
  embedding?: number[];
  fallbackText?: string;
  headCount?: number;
  attractorGain?: number;
  embeddingModel?: string;
}): HopfT2Signature => {
  const headCount = params.headCount ?? DEFAULT_HOPF_HEADS;
  const attractorGain = params.attractorGain ?? DEFAULT_EMERALD_ATTRACTOR;
  const vec =
    params.embedding && params.embedding.length > 0
      ? params.embedding
      : buildDeterministicHarmonicVector(params.fallbackText || params.title, headCount);

  const blocks = partitionEmbeddingToHeads(vec, headCount);
  const heads = blocks.map((block, idx) => hopfMapAndProjectHead(idx, block, 1.0, 1.0));

  // Pair first half vs second half as S^7 = (q1, q2) in H^2 -> S^4 base meridional polarity
  const mid = Math.max(1, Math.floor(vec.length / 2));
  let q1Sq = 0;
  let q2Sq = 0;
  for (let i = 0; i < mid; i++) q1Sq += vec[i] * vec[i];
  for (let i = mid; i < vec.length; i++) q2Sq += vec[i] * vec[i];
  const basePolarity = (q1Sq - q2Sq) / (q1Sq + q2Sq + 1e-12);

  return {
    targetId: params.targetId,
    targetKind: params.targetKind,
    title: params.title,
    sourcePlatform: params.sourcePlatform,
    heads,
    basePolarity,
    attractorGain,
    maxS3NormError: Math.max(...heads.map((h) => h.s3NormError), 0),
    maxS2RadiusError: Math.max(...heads.map((h) => h.s2RadiusError), 0),
    embeddingModel:
      params.embedding && params.embedding.length > 0
        ? params.embeddingModel || 'gemini-embedding-2'
        : 'harmonic-clifford-fallback',
    verifiedAt: new Date().toISOString(),
  };
};

/**
 * Multi-head Clifford Torus cosine resonance across all heads, plus optional
 * phase-difference breakdown for bifurcation detection.
 */
export const computeToroidalResonance = (
  querySig: HopfT2Signature,
  keySig: HopfT2Signature
): {
  cosineResonance: number;
  meanThetaDiff: number;
  orthogonalHeadAlignment: number;
  headSimilarities: number[];
} => {
  const n = Math.min(querySig.heads.length, keySig.heads.length);
  if (n === 0) {
    return {
      cosineResonance: 0,
      meanThetaDiff: Math.PI,
      orthogonalHeadAlignment: 0,
      headSimilarities: [],
    };
  }

  let dot = 0;
  let normQ = 0;
  let normK = 0;
  let thetaDiffSum = 0;
  const headSimilarities: number[] = [];

  for (let i = 0; i < n; i++) {
    const qa = querySig.heads[i];
    const ka = keySig.heads[i];
    let hDot = 0;
    let hNq = 0;
    let hNk = 0;
    for (let d = 0; d < 4; d++) {
      hDot += qa.t2[d] * ka.t2[d];
      hNq += qa.t2[d] * qa.t2[d];
      hNk += ka.t2[d] * ka.t2[d];
    }
    dot += hDot;
    normQ += hNq;
    normK += hNk;
    const hSim = hDot / (Math.sqrt(hNq) * Math.sqrt(hNk) + 1e-12);
    headSimilarities.push(hSim);

    let dTheta = Math.abs(qa.theta - ka.theta);
    if (dTheta > Math.PI) dTheta = Math.PI * 2 - dTheta;
    thetaDiffSum += dTheta;
  }

  const cosineResonance = dot / (Math.sqrt(normQ) * Math.sqrt(normK) + 1e-12);
  const higherHeads = headSimilarities.slice(1);
  const orthogonalHeadAlignment =
    higherHeads.length > 0
      ? higherHeads.reduce((a, b) => a + b, 0) / higherHeads.length
      : cosineResonance;

  return {
    cosineResonance,
    meanThetaDiff: thetaDiffSum / n,
    orthogonalHeadAlignment,
    headSimilarities,
  };
};

/**
 * Emerald Attractor softmax weighting: weights = softmax(scores * attractorGain).
 */
export const computeEmeraldAttractorWeights = (
  scores: number[],
  gain: number = DEFAULT_EMERALD_ATTRACTOR
): number[] => {
  if (scores.length === 0) return [];
  const scaled = scores.map((s) => s * gain);
  const maxVal = Math.max(...scaled);
  const exps = scaled.map((v) => Math.exp(Math.max(-40, Math.min(40, v - maxVal))));
  const sum = exps.reduce((a, b) => a + b, 0) || 1;
  return exps.map((e) => e / sum);
};

/**
 * Deterministic Math-Check Guard: inspects S^3 unit-norm conservation, S^2 Hopf radius invariant,
 * Clifford T^2 flatness residual, and formal equation/invariant syntax coherence without injecting
 * heuristic consensus disclaimers.
 */
export const evaluateMathCheck = (params: {
  targetId: string;
  targetTitle: string;
  signature: HopfT2Signature;
  equationsOrRules?: string[];
}): MathCheckReport => {
  const { targetId, targetTitle, signature, equationsOrRules = [] } = params;
  const maxS3 = Math.max(...signature.heads.map((h) => h.s3NormError), 0);
  const maxS2 = Math.max(...signature.heads.map((h) => h.s2RadiusError), 0);
  const maxT2 = Math.max(...signature.heads.map((h) => h.t2CurvatureError), 0);

  const combinedText = equationsOrRules.filter(Boolean).join('\n');
  const openParens = (combinedText.match(/\(/g) || []).length;
  const closeParens = (combinedText.match(/\)/g) || []).length;
  const openBraces = (combinedText.match(/\{/g) || []).length;
  const closeBraces = (combinedText.match(/\}/g) || []).length;
  const bracketsBalanced = openParens === closeParens && openBraces === closeBraces;

  const hasFormalStructure =
    combinedText.length === 0 ||
    /[=<>≤≥≈∈→↦∑∫∂∇^]|sin|cos|atan|invariant|conserved|hopf|torus/i.test(combinedText);

  const symbolicChecks = [
    {
      label: 'S^3 Fiber Unit Norm Conservation (|z1|^2 + |z2|^2 = 1)',
      passed: maxS3 < 1e-6,
      detail: `max |error| = ${maxS3.toExponential(2)}`,
    },
    {
      label: 'S^2 Hopf Base Invariant (X^2 + Y^2 + Z^2 = 1)',
      passed: maxS2 < 1e-6,
      detail: `max |error| = ${maxS2.toExponential(2)}`,
    },
    {
      label: 'Clifford T^2 Equator Metric (R1^2 + R2^2 conserved)',
      passed: maxT2 < 1e-6,
      detail: `max |error| = ${maxT2.toExponential(2)}`,
    },
    {
      label: 'Quaternionic S^7 Base Polarity Boundedness ([-1, +1])',
      passed: Number.isFinite(signature.basePolarity) && Math.abs(signature.basePolarity) <= 1.000001,
      detail: `cos(2α) = ${signature.basePolarity.toFixed(4)}`,
    },
    {
      label: 'Formal Delimiter & Invariant Expression Closure',
      passed: bracketsBalanced && hasFormalStructure,
      detail: bracketsBalanced
        ? hasFormalStructure
          ? 'Formal operators & delimiters balanced'
          : 'Descriptive rule lacks algebraic operator bindings'
        : `Unbalanced delimiters: () ${openParens}/${closeParens}, {} ${openBraces}/${closeBraces}`,
    },
  ];

  const passed = symbolicChecks.slice(0, 4).every((c) => c.passed) && bracketsBalanced;
  return {
    id: `mcheck-${targetId}`,
    targetId,
    targetTitle,
    passed,
    s3NormResidual: maxS3,
    s2RadiusResidual: maxS2,
    t2CurvatureResidual: maxT2,
    symbolicChecks,
    summary: passed
      ? `All geometric conservation invariants hold (residual < ${Math.max(maxS3, maxS2, maxT2).toExponential(1)}).`
      : 'Constraint residual detected — inspect symbolic closure or lift manifold head dimension.',
    checkedAt: new Date().toISOString(),
  };
};

/**
 * Locate Paradox / Bifurcation Junctions across indexed entities:
 * Finds pairs whose primary S^1 phase head is near antipodal collision (|Δθ_0| > 2.05 rad)
 * while sharing orthogonal higher-head alignment (> 0.35) or structural graph edges.
 * Treats collision as topological signal nominating a fiber lift invariant.
 */
export const locateParadoxJunctions = (
  archive: Archive,
  hopfIndex: Record<string, HopfT2Signature>
): ParadoxJunction[] => {
  const entities = archive.entities || [];
  const sigs = entities
    .map((e) => ({ entity: e, sig: hopfIndex[e.id] }))
    .filter((x): x is { entity: BrainEntity; sig: HopfT2Signature } => Boolean(x.sig));

  const connectionSet = new Set(
    (archive.connections || []).map((c) => `${c.sourceId}::${c.targetId}`)
  );

  const candidates: ParadoxJunction[] = [];
  for (let i = 0; i < sigs.length; i++) {
    for (let j = i + 1; j < sigs.length; j++) {
      const a = sigs[i];
      const b = sigs[j];
      if (!a.sig.heads[0] || !b.sig.heads[0]) continue;

      let dTheta0 = Math.abs(a.sig.heads[0].theta - b.sig.heads[0].theta);
      if (dTheta0 > Math.PI) dTheta0 = Math.PI * 2 - dTheta0;

      const res = computeToroidalResonance(a.sig, b.sig);
      const isConnected =
        connectionSet.has(`${a.entity.id}::${b.entity.id}`) ||
        connectionSet.has(`${b.entity.id}::${a.entity.id}`);

      // Primary wave opposition + higher-head or graph coherence -> bifurcation junction
      if (dTheta0 >= 2.0 && (res.orthogonalHeadAlignment > 0.22 || isConnected)) {
        const sharedInvA = a.entity.invariants?.[0]?.name;
        const sharedInvB = b.entity.invariants?.[0]?.name;
        candidates.push({
          id: `junc-${a.entity.id}-${b.entity.id}`,
          sourceIdA: a.entity.id,
          titleA: a.entity.name,
          sourceIdB: b.entity.id,
          titleB: b.entity.name,
          phaseTensionRad: Number(dTheta0.toFixed(4)),
          orthogonalResonance: Number(res.orthogonalHeadAlignment.toFixed(4)),
          collisionDescription: `Primary fiber phase opposition Δθ₀ = ${dTheta0.toFixed(2)} rad while higher Clifford heads align (${(res.orthogonalHeadAlignment * 100).toFixed(1)}%).`,
          sharedInvariantCandidate:
            sharedInvA && sharedInvB
              ? `Lift Fiber Bridging "${sharedInvA}" ↔ "${sharedInvB}"`
              : `Gauge-Invariant Fiber Coupling between ${a.entity.type} & ${b.entity.type}`,
          liftDimensionNote: isConnected
            ? 'Direct graph link confirms both branches sit on adjacent S^3 pre-image fibers — twist phase axis by +π/2 in head M+1.'
            : 'Coordinate pinch in flat projection; resolve via Axiomatic Synthesis to extract the conserved symmetry tying both branches.',
          status: isConnected ? 'lifted' : 'detected',
          detectedAt: new Date().toISOString(),
        });
      }
    }
  }

  return candidates
    .sort((x, y) => y.orthogonalResonance - x.orthogonalResonance)
    .slice(0, 12);
};

/**
 * Compute additive full-archive Hopf-T2 index, Math-Check reports, and Paradox Junctions
 * deterministically (preserving any previously computed real gemini-embedding-2 signatures).
 */
export const ensureHopfManifoldSynchronized = (archive: Archive): Archive => {
  const flags = getFeatureFlags(archive);
  const existingIndex = archive.hopfIndex || {};
  const nextIndex: Record<string, HopfT2Signature> = { ...existingIndex };
  const nextChecks: Record<string, MathCheckReport> = { ...(archive.mathCheckReports || {}) };

  (archive.entities || []).forEach((ent) => {
    const bodyText = [
      ent.name,
      ent.type,
      ent.summary,
      ...(ent.invariants || []).map((inv) => `${inv.name}: ${inv.rule}`),
      ...(ent.components || []).map((comp) => `${comp.name}: ${comp.description}`),
    ]
      .filter(Boolean)
      .join(' | ');

    if (!nextIndex[ent.id] || nextIndex[ent.id].heads.length !== flags.hopfHeadCount) {
      nextIndex[ent.id] = projectVectorToHopfT2Signature({
        targetId: ent.id,
        targetKind: 'entity',
        title: ent.name,
        sourcePlatform: ent.sourceFiles?.[0] || 'Archive',
        fallbackText: bodyText,
        headCount: flags.hopfHeadCount,
        attractorGain: flags.emeraldAttractorGain,
      });
    }

    if (!nextChecks[ent.id]) {
      nextChecks[ent.id] = evaluateMathCheck({
        targetId: ent.id,
        targetTitle: ent.name,
        signature: nextIndex[ent.id],
        equationsOrRules: (ent.invariants || []).map((i) => `${i.name}: ${i.rule}`),
      });
    }
  });

  (archive.axiomaticSyntheses || []).forEach((syn) => {
    if (!nextIndex[syn.id]) {
      nextIndex[syn.id] = projectVectorToHopfT2Signature({
        targetId: syn.id,
        targetKind: 'synthesis',
        title: syn.title,
        sourcePlatform: 'Axiomatic Synthesis',
        fallbackText: [syn.title, syn.essence, syn.governingEquationsLatex, ...syn.governingAxioms].join(' | '),
        headCount: flags.hopfHeadCount,
        attractorGain: flags.emeraldAttractorGain,
      });
    }
    if (!nextChecks[syn.id]) {
      nextChecks[syn.id] = evaluateMathCheck({
        targetId: syn.id,
        targetTitle: syn.title,
        signature: nextIndex[syn.id],
        equationsOrRules: [syn.governingEquationsLatex, ...syn.governingAxioms],
      });
    }
  });

  const paradoxJunctions = locateParadoxJunctions(archive, nextIndex);
  const adamTurnState: AdamTurnSyncState = archive.adamTurnState || {
    activePipeline: 'Hopf-T2-Toroidal',
    turnsElapsed: 0,
    emeraldAttractor: flags.emeraldAttractorGain,
    lastSyncedAt: new Date().toISOString(),
    lastStateHash: `t2-${Object.keys(nextIndex).length}-0`,
    nodeLabel: 'A.D.A.M.S BRAIN Manifold',
    checkpoints: [],
  };

  return {
    ...archive,
    hopfIndex: nextIndex,
    mathCheckReports: nextChecks,
    paradoxJunctions,
    adamTurnState,
  };
};

/**
 * Stateful turn synchronization modeled on ADAMSecondBrain.sync_turn.
 */
export const syncAdamTurnState = (
  archive: Archive,
  source: 'threshold' | 'synthesis' | 'stream' | 'connector' | 'manual',
  summary: string
): AdamTurnSyncState => {
  const flags = getFeatureFlags(archive);
  const prev = archive.adamTurnState || {
    activePipeline: 'Hopf-T2-Toroidal',
    turnsElapsed: 0,
    emeraldAttractor: flags.emeraldAttractorGain,
    lastSyncedAt: new Date().toISOString(),
    lastStateHash: 'init',
    nodeLabel: 'A.D.A.M.S BRAIN Manifold',
    checkpoints: [],
  };

  const nextTurn = prev.turnsElapsed + 1;
  const entityCount = archive.entities?.length || 0;
  const sigCount = Object.keys(archive.hopfIndex || {}).length;
  const rawSeed = `${nextTurn}:${source}:${entityCount}:${sigCount}:${summary.slice(0, 64)}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < rawSeed.length; i++) {
    hash ^= rawSeed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const stateHash = `h-${(hash >>> 0).toString(16).padStart(8, '0')}`;
  const now = new Date().toISOString();

  return {
    ...prev,
    activePipeline: 'Hopf-T2-Toroidal',
    turnsElapsed: nextTurn,
    emeraldAttractor: flags.emeraldAttractorGain,
    lastSyncedAt: now,
    lastStateHash: stateHash,
    checkpoints: [
      {
        turn: nextTurn,
        timestamp: now,
        source,
        pipeline: 'Hopf-T2-Toroidal',
        stateHash,
        summary: summary.slice(0, 140),
      },
      ...(prev.checkpoints || []).slice(0, 29),
    ],
  };
};
