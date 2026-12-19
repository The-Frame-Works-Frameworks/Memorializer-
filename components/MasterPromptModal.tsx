import React, { useMemo, useState } from 'react';
import {
  composeAgentJobPrompt,
  DEFAULT_STARTER_SKILLS,
  HOW_TO_ACT_DIRECTIVE,
  IDENTITY_ASSETS,
  JOB_BASED_MASTER_PROMPT,
  MASTER_IDENTITY_PROMPT,
  USE_CASE_PROMPT_PROFILES,
} from '../services/masterPrompt';
import type { Archive, UseCasePromptId } from '../types';
import { XMarkIcon, CheckIcon, SparklesIcon } from './Icons';

interface MasterPromptModalProps {
  onClose: () => void;
  archive?: Archive;
  onUpdateArchive?: (updated: Archive) => void;
}

export const MasterPromptModal: React.FC<MasterPromptModalProps> = ({
  onClose,
  archive,
  onUpdateArchive,
}) => {
  const [activeTab, setActiveTab] = useState<'how-to-act' | 'persona-matrix' | 'identity'>(
    'how-to-act'
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedUseCase, setSelectedUseCase] =
    useState<UseCasePromptId>('code_engineering');
  const [selectedSkillIds, setSelectedSkillIds] = useState<string[]>(
    DEFAULT_STARTER_SKILLS.map((s) => s.id)
  );

  const cfg = archive?.appConfig;
  const howToActEngaged = cfg?.howToActEngaged ?? true;
  const protectWholeBuild = cfg?.protectWholeBuild ?? true;
  const honorIntentOverRestraint = cfg?.honorIntentOverRestraint ?? true;
  const paidApiEscalationEnabled = cfg?.paidApiEscalationEnabled ?? true;

  const toggleFlag = (
    key:
      | 'howToActEngaged'
      | 'protectWholeBuild'
      | 'honorIntentOverRestraint'
      | 'paidApiEscalationEnabled'
  ) => {
    if (!archive || !onUpdateArchive) return;
    const baseCfg = archive.appConfig || {
      appTitle: 'A.D.A.M.S BRAIN',
      appSubtitle: 'Dynamic Knowledge System',
      accentColor: '#d4af37',
      voidColor: '#050507',
      customEntityTypes: [],
      customCategories: [],
      customSystemInstruction: '',
      customCss: '',
      customModules: [],
    };
    const current = baseCfg[key] ?? true;
    onUpdateArchive({
      ...archive,
      appConfig: {
        ...baseCfg,
        [key]: !current,
      },
    });
  };

  const fullSkillPool = useMemo(() => {
    const combined = [
      ...(archive?.synthesizedSkills || []),
      ...DEFAULT_STARTER_SKILLS,
    ];
    const seen = new Set<string>();
    return combined.filter((s) => {
      if (!s?.id || seen.has(s.id)) return false;
      seen.add(s.id);
      return true;
    });
  }, [archive?.synthesizedSkills]);

  const activeSkillsForPreview = useMemo(
    () => fullSkillPool.filter((s) => selectedSkillIds.includes(s.id)),
    [fullSkillPool, selectedSkillIds]
  );

  const composedPreview = useMemo(
    () =>
      composeAgentJobPrompt({
        useCaseId: selectedUseCase,
        taskTitle: 'Live Composed Job Preview',
        assignedSkills: activeSkillsForPreview.filter((s) => !s.isKarmaAssigned),
        karmaAmendedSkills: activeSkillsForPreview.filter((s) => s.isKarmaAssigned),
        engageMasterPrompt: howToActEngaged,
        protectWholeBuild,
        honorIntentOverRestraint,
      }),
    [
      selectedUseCase,
      activeSkillsForPreview,
      howToActEngaged,
      protectWholeBuild,
      honorIntentOverRestraint,
    ]
  );

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2200);
    } catch {
      // Clipboard blocked silently
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-void/90 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-5xl max-h-[92vh] bg-charcoal border border-gold/30 rounded-sm flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="p-4 sm:p-5 bg-void/90 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-gold">
              Master Prompt Studio · Composable Skill Personas
            </div>
            <h3 className="text-xl sm:text-2xl font-display text-parchment">
              A.D.A.M.S BRAIN — How To Act, Personas &amp; Visual Identity
            </h3>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="px-2.5 py-1 bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-[11px] font-mono rounded-sm">
              {howToActEngaged ? 'Auto-Engaged on A.D.A.M. & Swarm' : 'Manual Mode'}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Master Prompt Modal"
              className="p-2 bg-void border border-white/15 text-slate-400 hover:text-parchment rounded-sm cursor-pointer"
            >
              <XMarkIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-4 sm:px-5 pt-3 bg-void/60 border-b border-white/10 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('how-to-act')}
            className={`px-3.5 py-2 text-xs font-mono border-b-2 cursor-pointer transition-colors ${
              activeTab === 'how-to-act'
                ? 'border-gold text-gold'
                : 'border-transparent text-slate-400 hover:text-parchment'
            }`}
          >
            1. How-To-Act Prompt (Copy + Engaged)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('persona-matrix')}
            className={`px-3.5 py-2 text-xs font-mono border-b-2 cursor-pointer transition-colors ${
              activeTab === 'persona-matrix'
                ? 'border-cyan-400 text-cyan-300'
                : 'border-transparent text-slate-400 hover:text-parchment'
            }`}
          >
            2. Use-Case Persona &amp; Skill Assembler
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('identity')}
            className={`px-3.5 py-2 text-xs font-mono border-b-2 cursor-pointer transition-colors ${
              activeTab === 'identity'
                ? 'border-amber-400 text-amber-200'
                : 'border-transparent text-slate-400 hover:text-parchment'
            }`}
          >
            3. Visual Identity &amp; 7 Artifacts
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 custom-scrollbar">
          {activeTab === 'how-to-act' && (
            <>
              {archive && onUpdateArchive && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                  {[
                    {
                      key: 'howToActEngaged' as const,
                      label: 'Auto-Engage Master Prompt',
                      val: howToActEngaged,
                    },
                    {
                      key: 'protectWholeBuild' as const,
                      label: 'Whole-Build Continuity Guard',
                      val: protectWholeBuild,
                    },
                    {
                      key: 'honorIntentOverRestraint' as const,
                      label: 'Intent Over Unintentional Restraint',
                      val: honorIntentOverRestraint,
                    },
                    {
                      key: 'paidApiEscalationEnabled' as const,
                      label: 'Karma Paid-API Escalation',
                      val: paidApiEscalationEnabled,
                    },
                  ].map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => toggleFlag(item.key)}
                      className={`p-2.5 rounded-sm border text-left cursor-pointer transition-colors ${
                        item.val
                          ? 'bg-emerald-500/10 border-emerald-400/45 text-emerald-100'
                          : 'bg-void border-white/10 text-slate-400'
                      }`}
                    >
                      <div className="font-mono text-[10px] uppercase">
                        {item.val ? 'ENGAGED' : 'OFF'}
                      </div>
                      <div className="font-medium mt-0.5">{item.label}</div>
                    </button>
                  ))}
                </div>
              )}

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-mono text-gold uppercase">
                    Standalone Copy-Paste &ldquo;How to Act&rdquo; Prompt (Code &amp; Content Agents)
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyText('how-to-act', HOW_TO_ACT_DIRECTIVE)}
                    className="px-3.5 py-1.5 bg-gold/20 border border-gold text-gold hover:bg-gold/30 text-xs font-mono rounded-sm inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedId === 'how-to-act' ? (
                      <CheckIcon className="w-3.5 h-3.5" />
                    ) : (
                      <SparklesIcon className="w-3.5 h-3.5" />
                    )}
                    {copiedId === 'how-to-act' ? 'Copied How-To-Act Prompt' : 'Copy How-To-Act Prompt'}
                  </button>
                </div>
                <pre className="p-4 bg-void border border-gold/25 rounded-sm text-xs font-mono text-slate-100 whitespace-pre-wrap leading-relaxed max-h-72 overflow-y-auto select-all">
                  {HOW_TO_ACT_DIRECTIVE}
                </pre>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-mono text-cyan-300 uppercase">
                    Active Universal Job-Based Master Prompt (Engaged Automatically on A.D.A.M. &amp; Agents)
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyText('job-master', JOB_BASED_MASTER_PROMPT)}
                    className="px-3 py-1 bg-void border border-cyan-400/40 text-cyan-200 hover:bg-cyan-500/15 text-xs font-mono rounded-sm cursor-pointer"
                  >
                    {copiedId === 'job-master' ? 'Copied Master Prompt' : 'Copy Full Job Master Prompt'}
                  </button>
                </div>
                <pre className="p-4 bg-void border border-white/10 rounded-sm text-xs font-mono text-slate-300 whitespace-pre-wrap leading-relaxed max-h-56 overflow-y-auto">
                  {JOB_BASED_MASTER_PROMPT}
                </pre>
              </div>
            </>
          )}

          {activeTab === 'persona-matrix' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {USE_CASE_PROMPT_PROFILES.map((profile) => (
                  <button
                    key={profile.id}
                    type="button"
                    onClick={() => setSelectedUseCase(profile.id)}
                    className={`px-3 py-1.5 text-xs font-mono rounded-sm border cursor-pointer ${
                      selectedUseCase === profile.id
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100'
                        : 'bg-void border-white/10 text-slate-400 hover:text-parchment'
                    }`}
                  >
                    {profile.label}
                  </button>
                ))}
              </div>

              <div className="space-y-2">
                <div className="text-xs font-mono uppercase text-slate-400">
                  Injected Skill Persona Modules (Replaces 500 Siloed MoE Agents)
                </div>
                <div className="flex flex-wrap gap-2">
                  {fullSkillPool.map((sk) => {
                    const active = selectedSkillIds.includes(sk.id);
                    return (
                      <button
                        key={sk.id}
                        type="button"
                        onClick={() =>
                          setSelectedSkillIds((prev) =>
                            active ? prev.filter((id) => id !== sk.id) : [...prev, sk.id]
                          )
                        }
                        className={`px-2.5 py-1 text-[11px] font-mono rounded-sm border cursor-pointer ${
                          active
                            ? sk.isKarmaAssigned
                              ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                              : 'bg-gold/15 border-gold text-gold'
                            : 'bg-void border-white/10 text-slate-400'
                        }`}
                      >
                        {sk.isKarmaAssigned ? '[Karma] ' : ''}
                        {sk.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-mono uppercase text-cyan-300">
                    Live Assembled Agent Prompt (Shared Master + Skill Personas + Karma Amendments)
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyText('composed', composedPreview.systemPrompt)}
                    className="px-3 py-1.5 bg-cyan-500/20 border border-cyan-400/50 text-cyan-100 text-xs font-mono rounded-sm cursor-pointer"
                  >
                    {copiedId === 'composed' ? 'Copied Assembled Prompt' : 'Copy Assembled Prompt'}
                  </button>
                </div>
                <pre className="p-4 bg-void border border-white/10 rounded-sm text-xs font-mono text-slate-200 whitespace-pre-wrap leading-relaxed max-h-80 overflow-y-auto select-all">
                  {composedPreview.systemPrompt}
                </pre>
              </div>
            </div>
          )}

          {activeTab === 'identity' && (
            <>
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-mono text-slate-400">
                  <span>Copy-Ready Visual Design &amp; Identity Prompt</span>
                  <button
                    type="button"
                    onClick={() => handleCopyText('identity', MASTER_IDENTITY_PROMPT)}
                    className="px-3 py-1 bg-gold/20 border border-gold text-gold text-xs font-mono rounded-sm cursor-pointer"
                  >
                    {copiedId === 'identity' ? 'Copied Identity Prompt' : 'Copy Identity Prompt'}
                  </button>
                </div>
                <pre className="p-4 bg-void border border-white/10 rounded-sm text-xs font-mono text-slate-200 whitespace-pre-wrap leading-relaxed max-h-64 overflow-y-auto select-all">
                  {MASTER_IDENTITY_PROMPT}
                </pre>
              </div>

              <div className="space-y-3">
                <h4 className="text-sm font-display uppercase tracking-wider text-gold">
                  Reference Image Assignments &amp; Palette Tokens
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {IDENTITY_ASSETS.map((asset) => (
                    <div
                      key={asset.id}
                      className="p-3.5 bg-void/80 border border-white/10 rounded-sm flex gap-3.5 items-start"
                    >
                      <div className="w-20 h-24 shrink-0 bg-charcoal border border-white/10 rounded-sm overflow-hidden flex items-center justify-center">
                        <img
                          src={asset.assetPath}
                          alt={asset.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="text-xs font-mono font-semibold text-parchment leading-snug">
                          {asset.title}
                        </div>
                        <div className="text-[11px] font-mono text-cyan-glow/90">
                          {asset.role}
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed">
                          {asset.directive}
                        </p>
                        <div className="text-[10px] font-mono text-gold/80 pt-1">
                          {asset.paletteTokens.join(' · ')}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
