import React, { useMemo, useState } from 'react';
import {
  Search,
  Sparkles,
  Wrench,
  ShieldCheck,
  LifeBuoy,
  ClipboardList,
  Plus,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Wand2,
  FlaskConical,
  TrendingUp,
} from 'lucide-react';
import type {
  Archive,
  GapOrchestrationRun,
  SkillBenchmarkResult,
  SynthesizedAgentSkill,
  TaskCardRecord,
} from '../types';
import {
  escalateTaskCardToKarma,
  getSearchableSkillRoster,
  modifySkillInPlainLanguage,
  promoteTaskCardToSkill,
  runSkillBenchmarkReplay,
  verifyDeliverableWithIntermediary,
} from '../services/karmaAgentService';
import { morphTaskCardIslandToSkill } from '../services/exoskeletonService';

interface SkillRosterAndKarmaHubProps {
  archive: Archive;
  activeRun?: GapOrchestrationRun | null;
  onUpdateArchive: (updated: Archive) => void;
}

export const SkillRosterAndKarmaHub: React.FC<SkillRosterAndKarmaHubProps> = ({
  archive,
  activeRun,
  onUpdateArchive,
}) => {
  const [subView, setSubView] = useState<'skills' | 'cards' | 'karma' | 'benchmark'>('skills');
  const [skillQuery, setSkillQuery] = useState('');
  const [selectedSkillId, setSelectedSkillId] = useState<string>('');
  const [plainInstruction, setPlainInstruction] = useState('');
  const [creatingNewSkill, setCreatingNewSkill] = useState(false);
  const [skillBusy, setSkillBusy] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Task Card & Karma escalation controls
  const [cardQuery, setCardQuery] = useState('');
  const [expandedCardId, setExpandedCardId] = useState<string>('');
  const [karmaNoteByCard, setKarmaNoteByCard] = useState<Record<string, string>>({});
  const [escalatingCardId, setEscalatingCardId] = useState<string | null>(null);
  const [auditingRun, setAuditingRun] = useState(false);
  const [benchmarkBusy, setBenchmarkBusy] = useState(false);
  const [benchmarkSkillId, setBenchmarkSkillId] = useState<string>('');

  const roster = useMemo(() => getSearchableSkillRoster(archive), [archive]);

  const filteredSkills = useMemo(() => {
    const q = skillQuery.trim().toLowerCase();
    if (!q) return roster;
    return roster.filter(
      (sk) =>
        sk.name.toLowerCase().includes(q) ||
        sk.description.toLowerCase().includes(q) ||
        (sk.personaSection || '').toLowerCase().includes(q) ||
        (sk.boilerplateTemplate || '').toLowerCase().includes(q) ||
        (sk.useCaseId || '').toLowerCase().includes(q) ||
        (sk.searchKeywords || []).some((k) => k.toLowerCase().includes(q)) ||
        (sk.karmaWorkarounds || []).some((w) => w.toLowerCase().includes(q))
    );
  }, [roster, skillQuery]);

  const activeSkill: SynthesizedAgentSkill | null = useMemo(() => {
    if (creatingNewSkill) return null;
    return (
      filteredSkills.find((s) => s.id === selectedSkillId) ||
      filteredSkills[0] ||
      null
    );
  }, [filteredSkills, selectedSkillId, creatingNewSkill]);

  const allTaskCards: TaskCardRecord[] = useMemo(() => {
    const map = new Map<string, TaskCardRecord>();
    for (const c of activeRun?.taskCards || []) map.set(c.cardId, c);
    for (const c of archive.taskCards || []) {
      if (!map.has(c.cardId)) map.set(c.cardId, c);
    }
    return Array.from(map.values());
  }, [archive.taskCards, activeRun?.taskCards]);

  const filteredCards = useMemo(() => {
    const q = cardQuery.trim().toLowerCase();
    if (!q) return allTaskCards;
    return allTaskCards.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.useCaseId.toLowerCase().includes(q) ||
        c.writtenPersona.toLowerCase().includes(q) ||
        c.assignedSkills.some((s) => s.toLowerCase().includes(q)) ||
        c.status.toLowerCase().includes(q)
    );
  }, [allTaskCards, cardQuery]);

  const allKarmaTickets = useMemo(() => {
    const map = new Map<string, any>();
    for (const t of activeRun?.karmaTickets || []) map.set(t.ticketId, t);
    for (const t of archive.karmaTickets || []) {
      if (!map.has(t.ticketId)) map.set(t.ticketId, t);
    }
    return Array.from(map.values());
  }, [archive.karmaTickets, activeRun?.karmaTickets]);

  const allVerdicts = useMemo(() => {
    const map = new Map<string, any>();
    if (activeRun?.intermediaryVerdict) {
      map.set(activeRun.intermediaryVerdict.verdictId, activeRun.intermediaryVerdict);
    }
    for (const v of archive.intermediaryVerdicts || []) {
      if (!map.has(v.verdictId)) map.set(v.verdictId, v);
    }
    return Array.from(map.values());
  }, [archive.intermediaryVerdicts, activeRun?.intermediaryVerdict]);

  const handleRewriteSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plainInstruction.trim() || skillBusy) return;
    setSkillBusy(true);
    setErrorBanner(null);
    setStatusBanner(null);
    try {
      const { skill: updated } = await modifySkillInPlainLanguage({
        skill: creatingNewSkill ? null : activeSkill,
        instruction: plainInstruction.trim(),
      });
      const existing = archive.synthesizedSkills || [];
      const nextSkills = existing.some((s) => s.id === updated.id)
        ? existing.map((s) => (s.id === updated.id ? updated : s))
        : [updated, ...existing];
      onUpdateArchive({
        ...archive,
        synthesizedSkills: nextSkills.slice(0, 100),
      });
      setCreatingNewSkill(false);
      setSelectedSkillId(updated.id);
      setPlainInstruction('');
      setStatusBanner(`Rewrote boilerplate & persona section for "${updated.name}".`);
    } catch (err: any) {
      setErrorBanner(err?.message || 'Plain-language skill rewrite failed.');
    } finally {
      setSkillBusy(false);
    }
  };

  const handleToggleAutoApply = (skill: SynthesizedAgentSkill) => {
    const existing = archive.synthesizedSkills || [];
    const updated: SynthesizedAgentSkill = {
      ...skill,
      autoApply: !(skill.autoApply ?? true),
    };
    const nextSkills = existing.some((s) => s.id === skill.id)
      ? existing.map((s) => (s.id === skill.id ? updated : s))
      : [updated, ...existing];
    onUpdateArchive({ ...archive, synthesizedSkills: nextSkills.slice(0, 100) });
  };

  const handlePromoteCard = (card: TaskCardRecord) => {
    const skill = promoteTaskCardToSkill(card);
    const existingSkills = archive.synthesizedSkills || [];
    const nextSkills = existingSkills.some((s) => s.id === skill.id)
      ? existingSkills.map((s) => (s.id === skill.id ? skill : s))
      : [skill, ...existingSkills];
    const nextCards = allTaskCards.map((c) =>
      c.cardId === card.cardId ? { ...c, promotedSkillId: skill.id } : c
    );
    onUpdateArchive({
      ...archive,
      synthesizedSkills: nextSkills.slice(0, 100),
      taskCards: nextCards.slice(0, 120),
    });
    setStatusBanner(`Promoted Task Card "${card.title}" into reusable Skill "${skill.name}".`);
    setSubView('skills');
    setSelectedSkillId(skill.id);
  };

  const handleMorphIslandToSkill = (card: TaskCardRecord) => {
    const { archive: nextArchive, skill } = morphTaskCardIslandToSkill(
      { ...archive, taskCards: allTaskCards },
      card.cardId
    );
    onUpdateArchive(nextArchive);
    if (skill) {
      setStatusBanner(
        `Task Card Island "${card.title}" morphed in-place into Learned Skill "${skill.name}" (retains SPOOLS & Provenance).`
      );
    }
  };

  const handleEscalateCardToKarma = async (card: TaskCardRecord) => {
    if (escalatingCardId) return;
    setEscalatingCardId(card.cardId);
    setErrorBanner(null);
    setStatusBanner(null);
    try {
      const note =
        (karmaNoteByCard[card.cardId] || '').trim() ||
        card.obstaclesEncountered?.[0]?.description ||
        'Blocked or needs deeper Paid-API circumvention strategy & Persona skill amendment';
      const res = await escalateTaskCardToKarma({
        taskCard: card,
        obstacleNote: note,
        preferPaidTier: archive.appConfig?.paidApiEscalationEnabled ?? true,
      });

      const nextCards = allTaskCards.map((c) =>
        c.cardId === card.cardId ? res.updatedTaskCard : c
      );
      const nextTickets = [
        res.ticket,
        ...(archive.karmaTickets || []).filter((t) => t.ticketId !== res.ticket.ticketId),
      ].slice(0, 80);
      const nextSkills = [
        ...res.karmaSkills,
        ...(archive.synthesizedSkills || []).filter(
          (s) => !res.karmaSkills.some((ks) => ks.id === s.id)
        ),
      ].slice(0, 100);

      onUpdateArchive({
        ...archive,
        taskCards: nextCards.slice(0, 120),
        karmaTickets: nextTickets,
        synthesizedSkills: nextSkills,
      });
      setStatusBanner(
        `Karma Help Desk instantiated fix (${res.ticket.escalationTier}) and attached Persona skill "${res.karmaSkills[0]?.name}".`
      );
      setSubView('karma');
    } catch (err: any) {
      setErrorBanner(err?.message || 'Karma escalation failed.');
    } finally {
      setEscalatingCardId(null);
    }
  };

  const handleReAuditLatestRun = async () => {
    if (!activeRun || auditingRun) return;
    setAuditingRun(true);
    setErrorBanner(null);
    try {
      const leadCard: TaskCardRecord = activeRun.taskCards?.[0] || {
        cardId: `card-${activeRun.id}-audit`,
        runId: activeRun.id,
        title: activeRun.deliverable.title,
        useCaseId: 'code_engineering',
        rawUserPrompt: activeRun.focusPrompt || activeRun.selectedGap.title,
        inferredTrueIntent: activeRun.selectedGap.targetIntention,
        engagedMasterPromptSummary: 'A.D.A.M.S Universal Master Prompt (Engaged)',
        writtenPersona: 'Swarm Quorum Synthesizer',
        assignedSkills: (activeRun.synthesizedSkills || []).map((s) => s.name),
        karmaCustomSkills: [],
        priorWorkflowConstraints: ['Preserve Step-1 Scan Drive clarity & Whole-Build continuity'],
        preparationsTaken: ['Gap Priority Scan', 'Parallel Dispatch'],
        toolsUtilized: [activeRun.routerUsed || 'Swarm Pool'],
        stepsReport: [],
        obstaclesEncountered: [],
        status: 'AUDIT_PENDING',
        createdAt: activeRun.startedAt,
      };
      const verdict = await verifyDeliverableWithIntermediary({
        taskCard: leadCard,
        deliverableTitle: activeRun.deliverable.title,
        deliverableSummary: activeRun.deliverable.shortDescription,
        deliverableCode:
          activeRun.deliverable.annex?.completeCode || activeRun.deliverable.copyPastePayload,
        priorConstraints: leadCard.priorWorkflowConstraints,
      });
      onUpdateArchive({
        ...archive,
        intermediaryVerdicts: [
          verdict,
          ...(archive.intermediaryVerdicts || []).filter(
            (v) => v.verdictId !== verdict.verdictId
          ),
        ].slice(0, 80),
      });
      setStatusBanner(
        `Independent Intermediary Verdict: ${verdict.decision} (${verdict.overDeliveryScore}/100 over-delivery).`
      );
    } catch (err: any) {
      setErrorBanner(err?.message || 'Independent verification failed.');
    } finally {
      setAuditingRun(false);
    }
  };

  const handleRunBenchmarkReplay = async (targetSkill?: SynthesizedAgentSkill | null) => {
    const sk =
      targetSkill ||
      roster.find((s) => s.id === (benchmarkSkillId || selectedSkillId)) ||
      activeSkill ||
      roster[0];
    if (!sk || benchmarkBusy) return;
    if (allTaskCards.length === 0) {
      setErrorBanner(
        'No saved Task Cards found yet — run an AI Task Completion or Swarm first to create historical replay cases.'
      );
      setSubView('benchmark');
      return;
    }
    setBenchmarkSkillId(sk.id);
    setSubView('benchmark');
    setBenchmarkBusy(true);
    setErrorBanner(null);
    setStatusBanner(null);
    try {
      const bench: SkillBenchmarkResult = await runSkillBenchmarkReplay({
        skill: sk,
        taskCards: allTaskCards.slice(0, 3),
      });
      onUpdateArchive({
        ...archive,
        skillBenchmarks: [
          bench,
          ...(archive.skillBenchmarks || []).filter((b) => b.benchmarkId !== bench.benchmarkId),
        ].slice(0, 40),
      });
      setStatusBanner(
        `Benchmark Replay complete for "${sk.name}": ${bench.scoreDelta >= 0 ? '+' : ''}${bench.scoreDelta}% delta (${bench.avgBaselineScore}% → ${bench.avgUpdatedScore}%).`
      );
    } catch (err: any) {
      setErrorBanner(err?.message || 'Benchmark replay failed.');
    } finally {
      setBenchmarkBusy(false);
    }
  };

  return (
    <section className="bg-void border border-gold/25 rounded-md p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-gold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Composable Skill Roster, Task Cards &amp; Karma Help Desk</span>
          </div>
          <p className="text-xs text-slate-400">
            All agents share the engaged Universal Master Prompt; Skills dynamically inject their Persona section &amp; amend via Karma instead of fragmented MoE silos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubView('skills')}
            className={`px-3 py-1.5 text-xs font-mono rounded-sm border cursor-pointer inline-flex items-center gap-1.5 ${
              subView === 'skills'
                ? 'bg-gold/15 border-gold text-gold'
                : 'bg-charcoal border-white/10 text-slate-400 hover:text-parchment'
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            Skills ({roster.length})
          </button>
          <button
            type="button"
            onClick={() => setSubView('cards')}
            className={`px-3 py-1.5 text-xs font-mono rounded-sm border cursor-pointer inline-flex items-center gap-1.5 ${
              subView === 'cards'
                ? 'bg-cyan-500/15 border-cyan-400 text-cyan-200'
                : 'bg-charcoal border-white/10 text-slate-400 hover:text-parchment'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            Task Cards ({allTaskCards.length})
          </button>
          <button
            type="button"
            onClick={() => setSubView('karma')}
            className={`px-3 py-1.5 text-xs font-mono rounded-sm border cursor-pointer inline-flex items-center gap-1.5 ${
              subView === 'karma'
                ? 'bg-amber-500/15 border-amber-400 text-amber-200'
                : 'bg-charcoal border-white/10 text-slate-400 hover:text-parchment'
            }`}
          >
            <LifeBuoy className="w-3.5 h-3.5" />
            Karma &amp; Verifier ({allKarmaTickets.length}/{allVerdicts.length})
          </button>
          <button
            type="button"
            onClick={() => setSubView('benchmark')}
            className={`px-3 py-1.5 text-xs font-mono rounded-sm border cursor-pointer inline-flex items-center gap-1.5 ${
              subView === 'benchmark'
                ? 'bg-emerald-500/15 border-emerald-400 text-emerald-200'
                : 'bg-charcoal border-white/10 text-slate-400 hover:text-parchment'
            }`}
          >
            <FlaskConical className="w-3.5 h-3.5" />
            Benchmark Lab ({(archive.skillBenchmarks || []).length})
          </button>
        </div>
      </div>

      {statusBanner && (
        <div className="p-2.5 bg-emerald-950/35 border border-emerald-500/40 rounded text-xs text-emerald-200 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            {statusBanner}
          </span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-[11px] font-mono text-slate-300 hover:text-white cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {errorBanner && (
        <div className="p-2.5 bg-rose-950/35 border border-rose-500/40 rounded text-xs text-rose-200 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            {errorBanner}
          </span>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="text-[11px] font-mono text-slate-300 hover:text-white cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: SEARCHABLE SKILL ROSTER + PLAIN LANGUAGE BOILERPLATE EDITOR */}
      {subView === 'skills' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={skillQuery}
                  onChange={(e) => setSkillQuery(e.target.value)}
                  placeholder="Search skills, personas, triggers, keywords..."
                  className="w-full bg-charcoal border border-white/15 focus:border-gold/60 rounded-sm pl-8 pr-3 py-2 text-xs text-parchment focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setCreatingNewSkill(true);
                  setSelectedSkillId('');
                }}
                className="px-2.5 py-2 bg-gold/15 border border-gold/50 text-gold hover:bg-gold/25 text-xs font-mono rounded-sm inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                New Skill
              </button>
            </div>

            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {filteredSkills.map((sk) => {
                const selected = !creatingNewSkill && activeSkill?.id === sk.id;
                return (
                  <button
                    key={sk.id}
                    type="button"
                    onClick={() => {
                      setCreatingNewSkill(false);
                      setSelectedSkillId(sk.id);
                    }}
                    className={`w-full text-left p-2.5 rounded-sm border transition-colors cursor-pointer space-y-1 ${
                      selected
                        ? 'bg-gold/10 border-gold/60 text-parchment'
                        : 'bg-charcoal border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold truncate">{sk.name}</span>
                      <span className="text-[10px] font-mono text-cyan-300 shrink-0">
                        {sk.isKarmaAssigned ? 'KARMA' : sk.useCaseId || 'CORE'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 line-clamp-2">{sk.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-7 bg-charcoal border border-white/10 rounded-sm p-3.5 space-y-3">
            {creatingNewSkill ? (
              <div className="space-y-1">
                <div className="text-xs font-mono text-gold uppercase">
                  Create Reusable Skill &amp; Persona From Plain Language
                </div>
                <p className="text-xs text-slate-300">
                  Describe the capability you want in plain English—the system will write both its runtime Persona section (appended onto agents&apos; Master Prompt) and executable boilerplate playbook.
                </p>
              </div>
            ) : activeSkill ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2 pb-2 border-b border-white/10">
                  <div>
                    <div className="text-sm font-semibold text-parchment">{activeSkill.name}</div>
                    <div className="text-[11px] font-mono text-slate-400">
                      Use Case: {activeSkill.useCaseId || 'general'} · Created by {activeSkill.createdByAgentName}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={benchmarkBusy}
                      onClick={() => handleRunBenchmarkReplay(activeSkill)}
                      className="px-2.5 py-1 text-[11px] font-mono rounded-sm border bg-sky-500/15 border-sky-400/50 text-sky-200 hover:bg-sky-500/25 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <FlaskConical className="w-3 h-3" />
                      Benchmark Replay
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleAutoApply(activeSkill)}
                      className={`px-2.5 py-1 text-[11px] font-mono rounded-sm border cursor-pointer ${
                        activeSkill.autoApply ?? true
                          ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                          : 'bg-void border-white/15 text-slate-400'
                      }`}
                    >
                      {(activeSkill.autoApply ?? true) ? 'Auto-Engaged on Match' : 'Manual Attach Only'}
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] font-mono uppercase text-cyan-300">
                    Persona Section (Injected Into Shared Master Prompt)
                  </div>
                  <pre className="p-2.5 bg-void border border-white/10 rounded text-[11px] font-mono text-slate-200 whitespace-pre-wrap max-h-28 overflow-y-auto">
                    {activeSkill.personaSection || `PERSONA MODULE [${activeSkill.name}]: ${activeSkill.description}`}
                  </pre>
                </div>

                <div className="space-y-1">
                  <div className="text-[11px] font-mono uppercase text-gold">
                    Actual Boilerplate Skill Playbook
                  </div>
                  <pre className="p-2.5 bg-void border border-white/10 rounded text-[11px] font-mono text-slate-300 whitespace-pre-wrap max-h-36 overflow-y-auto">
                    {activeSkill.boilerplateTemplate || activeSkill.description}
                  </pre>
                </div>

                {activeSkill.plainLanguageEditHistory && activeSkill.plainLanguageEditHistory.length > 0 && (
                  <div className="text-[11px] font-mono text-slate-400">
                    Last plain-language edit: &ldquo;{activeSkill.plainLanguageEditHistory[0].instruction}&rdquo;
                  </div>
                )}
              </div>
            ) : null}

            <form onSubmit={handleRewriteSkill} className="space-y-2 pt-2 border-t border-white/10">
              <label className="block text-[11px] font-mono uppercase text-slate-300">
                {creatingNewSkill
                  ? 'Describe New Skill Boilerplate in Plain Language'
                  : 'Modify This Actual Boilerplate Skill in Plain Language'}
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={plainInstruction}
                  onChange={(e) => setPlainInstruction(e.target.value)}
                  placeholder={
                    creatingNewSkill
                      ? 'e.g., Audit accessibility touch targets and never hide Drive scan buttons...'
                      : 'e.g., Add mobile breakpoint verification and explicit Paid-API retry spacing...'
                  }
                  className="flex-1 bg-void border border-white/15 focus:border-gold rounded-sm px-3 py-2 text-xs text-parchment focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={skillBusy || !plainInstruction.trim()}
                  className="px-3.5 py-2 bg-gold/20 hover:bg-gold/30 border border-gold text-gold text-xs font-mono rounded-sm inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  {skillBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5" />
                  )}
                  {creatingNewSkill ? 'Compile Skill' : 'Rewrite Boilerplate'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB 2: TASK CARDS -> PROMOTE TO SKILL OR ESCALATE TO KARMA */}
      {subView === 'cards' && (
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={cardQuery}
              onChange={(e) => setCardQuery(e.target.value)}
              placeholder="Filter Task Cards by title, composed Persona, Skill, or status..."
              className="w-full bg-charcoal border border-white/15 focus:border-cyan-400/60 rounded-sm pl-8 pr-3 py-2 text-xs text-parchment focus:outline-none"
            />
          </div>

          {filteredCards.length === 0 ? (
            <div className="p-4 bg-charcoal border border-white/10 rounded text-xs text-slate-400 text-center">
              Run Scan &amp; Fill Top Corpus Gap above to generate live Task Cards with Persona compositions, preparation reports, and Skill auto-promotions.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
              {filteredCards.map((card) => {
                const isOpen = expandedCardId === card.cardId;
                return (
                  <div
                    key={card.cardId}
                    className="p-3 bg-charcoal border border-white/10 rounded-sm space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setExpandedCardId(isOpen ? '' : card.cardId)}
                        className="text-left flex-1 min-w-0 cursor-pointer"
                      >
                        <div className="font-semibold text-parchment truncate flex flex-wrap items-center gap-1.5">
                          <span>{card.title}</span>
                          {card.islandStatus === 'morphed_to_skill' ? (
                            <span className="px-1.5 py-0.5 text-[10px] font-mono bg-emerald-500/20 border border-emerald-400/60 text-emerald-200 rounded-sm">
                              LEARNED SKILL (MORPHED IN-PLACE)
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 text-[10px] font-mono bg-cyan-500/15 border border-cyan-400/40 text-cyan-200 rounded-sm">
                              TASK CARD ISLAND{card.spindleDesignation ? ` · ${card.spindleDesignation}` : ''}
                            </span>
                          )}
                          {card.karmaCustomSkills?.length > 0 && (
                            <span className="px-1.5 py-0.5 text-[10px] font-mono bg-amber-500/20 border border-amber-400/50 text-amber-200 rounded-sm">
                              KARMA REWORK AMENDMENT
                            </span>
                          )}
                          {card.promotedSkillId && card.islandStatus !== 'morphed_to_skill' && (
                            <span className="px-1.5 py-0.5 text-[10px] font-mono bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 rounded-sm">
                              Skill Auto-Promoted
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          UseCase: {card.useCaseId} · Skills: {card.assignedSkills.join(', ') || 'Base'} · Status: {card.status}
                          {card.knownCapabilities && card.knownCapabilities.length > 0
                            ? ` · Knows: ${card.knownCapabilities.slice(0, 2).join(' · ')}`
                            : ''}
                        </div>
                      </button>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {card.islandStatus !== 'morphed_to_skill' && (
                          <button
                            type="button"
                            onClick={() => handleMorphIslandToSkill(card)}
                            className="px-2.5 py-1 bg-gold/20 hover:bg-gold/30 border border-gold text-gold text-[11px] font-mono rounded-sm cursor-pointer"
                          >
                            Morph → Skill Here
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handlePromoteCard(card)}
                          className="px-2.5 py-1 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 text-[11px] font-mono rounded-sm cursor-pointer"
                        >
                          {card.promotedSkillId ? 'Re-Sync Skill' : 'Promote to Skill'}
                        </button>
                        <button
                          type="button"
                          disabled={escalatingCardId === card.cardId}
                          onClick={() => handleEscalateCardToKarma(card)}
                          className="px-2.5 py-1 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-200 text-[11px] font-mono rounded-sm inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          {escalatingCardId === card.cardId && (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          )}
                          Send to Karma Desk
                        </button>
                      </div>
                    </div>

                    {isOpen && (
                      <div className="pt-2 border-t border-white/10 space-y-2 text-[11px]">
                        <div>
                          <span className="font-mono text-cyan-300 uppercase">
                            {card.karmaAmendedPersona
                              ? 'Written + Karma-Amended Task Persona: '
                              : 'Written Task Persona: '}
                          </span>
                          <pre className="mt-1 p-2 bg-void border border-white/10 rounded font-mono text-slate-300 whitespace-pre-wrap max-h-28 overflow-y-auto">
                            {card.karmaAmendedPersona || card.writtenPersona}
                          </pre>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          <div className="p-2 bg-void border border-white/10 rounded">
                            <div className="font-mono text-slate-400 uppercase mb-1">Preparations Taken</div>
                            <ul className="list-disc pl-4 text-slate-300 space-y-0.5">
                              {card.preparationsTaken.map((p, idx) => (
                                <li key={idx}>{p}</li>
                              ))}
                            </ul>
                          </div>
                          <div className="p-2 bg-void border border-white/10 rounded">
                            <div className="font-mono text-slate-400 uppercase mb-1">Steps Report ({card.stepsReport.length})</div>
                            <ul className="list-disc pl-4 text-slate-300 space-y-0.5">
                              {card.stepsReport.map((st) => (
                                <li key={st.stepNumber}>
                                  [{st.phase}] {st.action} — <span className="text-emerald-300">{st.outcome}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                        <input
                          type="text"
                          value={karmaNoteByCard[card.cardId] || ''}
                          onChange={(e) =>
                            setKarmaNoteByCard((prev) => ({
                              ...prev,
                              [card.cardId]: e.target.value,
                            }))
                          }
                          placeholder="Optional blocker note if escalating to Karma Help Desk..."
                          className="w-full bg-void border border-white/15 rounded px-2.5 py-1.5 text-xs text-parchment focus:outline-none"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: KARMA HELP DESK + INDEPENDENT DELIVERABLE VERIFICATION INTERMEDIARY */}
      {subView === 'karma' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          {/* Karma Help Desk */}
          <div className="p-3 bg-charcoal border border-amber-400/25 rounded-sm space-y-2.5">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
              <div className="font-mono uppercase text-amber-300 inline-flex items-center gap-1.5">
                <LifeBuoy className="w-3.5 h-3.5" />
                <span>The Karma Help Desk Escalations ({allKarmaTickets.length})</span>
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                Paced Paid-API Tier
              </span>
            </div>

            {allKarmaTickets.length === 0 ? (
              <p className="text-slate-400">
                No blockers escalated yet. Stalled Task Cards automatically route here—or escalate any Task Card manually from the Task Cards tab.
              </p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {allKarmaTickets.map((t) => (
                  <div key={t.ticketId} className="p-2.5 bg-void border border-white/10 rounded space-y-1.5">
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                      <span className="text-amber-300">{t.escalationTier}</span>
                      <span className="text-emerald-300">{t.status}</span>
                    </div>
                    <div className="text-parchment font-medium">{t.blockerRootCause}</div>
                    <div className="space-y-1">
                      {(t.strategyOptions || []).map((opt: any) => (
                        <div key={opt.id} className="text-[11px] text-slate-300">
                          <span className="font-mono text-cyan-300">[{opt.kind} #{opt.priorityRank}]</span>{' '}
                          {opt.title} ({opt.estimatedLoadImpact} load)
                        </div>
                      ))}
                    </div>
                    <div className="text-[11px] text-emerald-200">
                      Instantiated Outcome: {t.instantiatedOutcome}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Independent Deliverable Verification Intermediary */}
          <div className="p-3 bg-charcoal border border-emerald-400/25 rounded-sm space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
              <div className="font-mono uppercase text-emerald-300 inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Independent Verification Intermediary ({allVerdicts.length})</span>
              </div>
              {activeRun && (
                <button
                  type="button"
                  disabled={auditingRun}
                  onClick={handleReAuditLatestRun}
                  className="px-2.5 py-1 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/50 text-emerald-200 text-[11px] font-mono rounded-sm cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
                >
                  {auditingRun && <Loader2 className="w-3 h-3 animate-spin" />}
                  Re-Audit Latest
                </button>
              )}
            </div>

            {allVerdicts.length === 0 ? (
              <p className="text-slate-400">
                Decoupled from both the issuing prompt &amp; executing worker—verifies Functional Legitimacy, Prompt Spec, True Intent &amp; Over-Delivery before release.
              </p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {allVerdicts.map((v) => (
                  <div key={v.verdictId} className="p-2.5 bg-void border border-white/10 rounded space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
                      <span className="text-emerald-300 font-semibold">{v.decision}</span>
                      <span className="text-gold tabular-nums">Over-Delivery: {v.overDeliveryScore}/100</span>
                    </div>
                    <div className="flex flex-wrap gap-2 text-[10px] font-mono">
                      <span className={v.legitimacyPassed ? 'text-emerald-300' : 'text-rose-300'}>
                        Legitimacy: {v.legitimacyPassed ? 'PASS' : 'FAIL'}
                      </span>
                      <span className={v.promptFulfilled ? 'text-emerald-300' : 'text-rose-300'}>
                        Prompt: {v.promptFulfilled ? 'PASS' : 'FAIL'}
                      </span>
                      <span className={v.intentFulfilled ? 'text-emerald-300' : 'text-rose-300'}>
                        True Intent: {v.intentFulfilled ? 'PASS' : 'FAIL'}
                      </span>
                    </div>
                    <p className="text-slate-300 text-[11px]">{v.adjudicationNotes}</p>
                    {v.overDeliveryHighlights?.length > 0 && (
                      <ul className="list-disc pl-4 text-[11px] text-cyan-200">
                        {v.overDeliveryHighlights.map((h: string, i: number) => (
                          <li key={i}>{h}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: SKILL BENCHMARK & SELF-HEALING REPLAY LAB */}
      {subView === 'benchmark' && (
        <div className="space-y-4 text-xs">
          <div className="p-3.5 bg-charcoal border border-emerald-400/30 rounded-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="font-mono uppercase text-[11px] text-emerald-300 inline-flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5" />
                Skill Benchmark &amp; Self-Healing Replay Lab
              </div>
              <p className="text-slate-300">
                Replay up to 3 historical Task Cards against your updated Skill Persona &amp; boilerplate rules to quantify confidence uplift and defects prevented.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={benchmarkSkillId || activeSkill?.id || roster[0]?.id || ''}
                onChange={(e) => setBenchmarkSkillId(e.target.value)}
                className="bg-void border border-white/15 rounded-sm px-2.5 py-1.5 text-xs font-mono text-parchment focus:outline-none"
              >
                {roster.map((sk) => (
                  <option key={sk.id} value={sk.id}>
                    {sk.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={benchmarkBusy || allTaskCards.length === 0}
                onClick={() => handleRunBenchmarkReplay()}
                className="px-3.5 py-1.5 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/60 text-emerald-100 rounded-sm text-xs font-mono inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {benchmarkBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FlaskConical className="w-3.5 h-3.5" />
                )}
                {benchmarkBusy
                  ? 'Replaying Task Cards...'
                  : `Replay ${Math.min(3, allTaskCards.length)} Card(s)`}
              </button>
            </div>
          </div>

          {(archive.skillBenchmarks || []).length === 0 ? (
            <div className="p-5 bg-charcoal border border-white/10 rounded-sm text-center text-slate-400">
              Select a Skill above and click Replay to measure before-and-after confidence scores against saved Task Cards.
            </div>
          ) : (
            <div className="space-y-3 max-h-[28rem] overflow-y-auto pr-1">
              {(archive.skillBenchmarks || []).map((bench) => (
                <div
                  key={bench.benchmarkId}
                  className="p-3.5 bg-charcoal border border-white/15 rounded-sm space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
                    <div>
                      <div className="font-semibold text-parchment text-sm">
                        {bench.skillName}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                        {bench.casesTested} card(s) replayed · Defects {bench.defectsBeforeCount} →{' '}
                        <span className="text-emerald-300">{bench.defectsAfterCount}</span> ·{' '}
                        {new Date(bench.testedAt).toLocaleString()}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                      <span className="px-2 py-0.5 rounded-sm bg-void border border-white/15 text-slate-300">
                        {bench.avgBaselineScore}% → {bench.avgUpdatedScore}%
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-sm border font-semibold ${
                          bench.scoreDelta >= 0
                            ? 'bg-emerald-950/60 border-emerald-400/50 text-emerald-200'
                            : 'bg-rose-950/60 border-rose-400/50 text-rose-200'
                        }`}
                      >
                        {bench.scoreDelta >= 0 ? `+${bench.scoreDelta}%` : `${bench.scoreDelta}%`}
                      </span>
                    </div>
                  </div>

                  <p className="text-slate-200">{bench.verdictSummary}</p>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    {bench.caseComparisons.map((cc) => (
                      <div
                        key={cc.taskCardId}
                        className="p-2.5 bg-void border border-white/10 rounded space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-medium text-parchment truncate">
                            {cc.title}
                          </span>
                          <span className="font-mono text-[10px] text-emerald-300 shrink-0 tabular-nums">
                            {cc.delta >= 0 ? `+${cc.delta}%` : `${cc.delta}%`}
                          </span>
                        </div>
                        <div className="space-y-1 font-mono text-[10px] tabular-nums">
                          <div className="flex items-center justify-between text-slate-400">
                            <span>Baseline</span>
                            <span>{cc.baselineConfidence}%</span>
                          </div>
                          <div className="h-1 bg-charcoal rounded overflow-hidden">
                            <div
                              className="h-full bg-slate-500"
                              style={{ width: `${cc.baselineConfidence}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-emerald-300">
                            <span>With Updated Skill</span>
                            <span>{cc.updatedConfidence}%</span>
                          </div>
                          <div className="h-1 bg-charcoal rounded overflow-hidden">
                            <div
                              className="h-full bg-emerald-400"
                              style={{ width: `${cc.updatedConfidence}%` }}
                            />
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-300 leading-snug">
                          {cc.updatedNotes}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
