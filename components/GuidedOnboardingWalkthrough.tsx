import React from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Cpu,
  FolderOpen,
  Sprout,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { useAdamRiftSession } from '../hooks/useAdamRiftSession';
import type { DynamicManifestId } from './DynamicWorkspaceView';

interface ProcedureStepSpec {
  id: string;
  shortLabel: string;
  title: string;
  firstAction: string;
  whyItMatters: string;
  spokenNarration: string;
  ctaLabel: string;
  icon: React.FC<{ className?: string }>;
  manifestTarget?: DynamicManifestId;
  actionKind?: 'drive-ingest' | 'tree-growth' | 'manifest';
}

const PROCEDURE_STEPS: ProcedureStepSpec[] = [
  {
    id: 'drive-tree-scan-first',
    shortLabel: '1. Scan Drive',
    title: 'Step 1 · Scan Your Google Drive First',
    firstAction:
      'Tap "Start Step 1: Scan Google Drive" right now. It reads only folder & file names in seconds so you can pick which categories to load.',
    whyItMatters:
      'No project setup needed first — scanning Drive automatically generates your projects, tasks, and Living Tree.',
    spokenNarration:
      'Step one: scan your Google Drive first. You do not need to create a project beforehand—scanning reads your file tree in seconds, lets you check categories, and auto-builds everything.',
    ctaLabel: 'Start Step 1: Scan Google Drive',
    icon: FolderOpen,
    actionKind: 'drive-ingest',
    manifestTarget: 'input',
  },
  {
    id: 'grow-living-tree',
    shortLabel: '2. Grow Tree',
    title: 'Step 2 · Process Corpus & Watch Living Tree Grow',
    firstAction:
      'Once your Drive files are staged, tap the glowing "Next" button to jump straight to the Living Tree as tasks and project branches grow live.',
    whyItMatters:
      'This is the core engine: digital gears turn your uploaded notes into butterflies carrying tasks and growing project branches.',
    spokenNarration:
      'Step two: process your staged files and watch the Living Tree grow in real time as tasks and project branches take shape.',
    ctaLabel: 'Open Living Tree',
    icon: Sprout,
    actionKind: 'tree-growth',
    manifestTarget: 'graph',
  },
  {
    id: 'agents-fill-gaps',
    shortLabel: '3. Talk & Swarm',
    title: 'Step 3 · Chat, Speak, or Run Gap-Fill Swarm',
    firstAction:
      'Use the Chat Box above anytime (or speak with Voice-In) to ask questions, steer agents, or fill missing capabilities.',
    whyItMatters:
      'Parallel workers analyze your corpus, deliberate until verified, and expand tools automatically.',
    spokenNarration:
      'Step three: chat or speak naturally anytime in the box above, or launch the autonomous swarm to fill gaps across your projects.',
    ctaLabel: 'Open Gap-Fill Swarm',
    icon: Cpu,
    actionKind: 'manifest',
    manifestTarget: 'gap-orchestrator',
  },
];

interface GuidedOnboardingWalkthroughProps {
  onSummonManifest: (target: DynamicManifestId) => void;
  onOpenDriveIngest?: () => void;
}

export const GuidedOnboardingWalkthrough: React.FC<
  GuidedOnboardingWalkthroughProps
> = ({ onSummonManifest, onOpenDriveIngest }) => {
  const {
    tutorialActive,
    tutorialStep,
    setTutorialStep,
    dismissTutorial,
    speakResponse,
    activeSentiment,
    ensureAudioUnlocked,
    awakenVoiceAndRift,
    replayCorpusTransmutation,
  } = useAdamRiftSession();

  if (!tutorialActive) return null;

  const safeIndex = Math.max(
    0,
    Math.min(PROCEDURE_STEPS.length - 1, tutorialStep)
  );
  const step = PROCEDURE_STEPS[safeIndex];
  const StepIcon = step.icon;

  const handleSelectStep = (idx: number, shouldSpeak = false) => {
    const clamped = Math.max(0, Math.min(PROCEDURE_STEPS.length - 1, idx));
    setTutorialStep(clamped);
    if (shouldSpeak) {
      ensureAudioUnlocked();
      speakResponse(
        PROCEDURE_STEPS[clamped].spokenNarration,
        activeSentiment
      ).catch(() => {});
    }
  };

  const handlePrimaryAction = async () => {
    ensureAudioUnlocked();
    if (step.actionKind === 'drive-ingest') {
      setTutorialStep(1);
      if (onOpenDriveIngest) {
        onOpenDriveIngest();
        return;
      }
      onSummonManifest('input');
      return;
    }
    if (step.actionKind === 'tree-growth') {
      replayCorpusTransmutation();
      onSummonManifest('graph');
      return;
    }
    if (!step.manifestTarget) {
      await awakenVoiceAndRift({ triggerGreeting: false });
      speakResponse(step.spokenNarration, activeSentiment).catch(() => {});
      return;
    }
    onSummonManifest(step.manifestTarget);
  };

  return (
    <section
      aria-label="Start Here Procedure"
      className="w-full max-w-2xl mx-auto mt-4 bg-charcoal/90 border border-white/15 rounded-2xl p-4 sm:p-5 text-left shadow-2xl backdrop-blur-md"
    >
      {/* Clear header & ordered 3-step roadmap strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-mono uppercase tracking-wider text-amber-300 font-semibold mr-1">
            Procedure:
          </span>
          {PROCEDURE_STEPS.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectStep(idx, false)}
              className={`px-2 py-0.5 rounded-full text-[11px] font-mono transition-colors cursor-pointer ${
                idx === safeIndex
                  ? 'bg-amber-400/20 border border-amber-400/60 text-amber-100'
                  : 'bg-void/70 border border-white/10 text-slate-400 hover:text-slate-200'
              }`}
            >
              {item.shortLabel}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              ensureAudioUnlocked();
              speakResponse(step.spokenNarration, activeSentiment).catch(() => {});
            }}
            title="Hear A.D.A.M. explain this step"
            aria-label="Speak step"
            className="p-1.5 text-amber-300 hover:text-amber-100 cursor-pointer rounded-md hover:bg-white/5"
          >
            <Volume2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={dismissTutorial}
            title="Hide procedure card"
            aria-label="Hide procedure card"
            className="p-1.5 text-slate-400 hover:text-white cursor-pointer rounded-md hover:bg-white/5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Zero-ambiguity notice on Step 1 */}
      {safeIndex === 0 && (
        <div className="mt-3 px-3 py-1.5 rounded-lg bg-sky-500/10 border border-sky-400/25 text-[11px] text-sky-200 leading-snug">
          No need to create a project first — scanning your Google Drive automatically builds your projects and Living Tree.
        </div>
      )}

      <div className="pt-3 space-y-3">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <StepIcon className="w-4 h-4 text-amber-300 shrink-0" />
            <h3 className="text-sm font-semibold text-parchment">
              {step.title}
            </h3>
          </div>
          <p className="text-xs text-slate-200 leading-relaxed">
            {step.firstAction}
          </p>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            {step.whyItMatters}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="px-4 py-2 bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/70 text-amber-100 text-xs font-semibold rounded-lg cursor-pointer inline-flex items-center gap-1.5 shadow-[0_0_22px_rgba(245,158,11,0.2)] transition-colors"
            >
              <span>{step.ctaLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            {safeIndex === 0 && (
              <button
                type="button"
                onClick={() => onSummonManifest('input')}
                className="px-3 py-2 bg-void/80 hover:bg-white/5 border border-white/15 text-slate-300 text-xs rounded-lg cursor-pointer inline-flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5 text-slate-400" />
                <span>Or Upload Local Files</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safeIndex === 0}
              onClick={() => handleSelectStep(safeIndex - 1, false)}
              className="px-2 py-1.5 bg-void border border-white/10 hover:border-white/25 text-[11px] text-slate-300 rounded-md disabled:opacity-35 cursor-pointer inline-flex items-center gap-0.5"
            >
              <ChevronLeft className="w-3 h-3" />
              Back
            </button>
            {safeIndex < PROCEDURE_STEPS.length - 1 ? (
              <button
                type="button"
                onClick={() => handleSelectStep(safeIndex + 1, false)}
                className="px-2.5 py-1.5 bg-void border border-white/15 hover:border-sky-400/50 text-[11px] text-parchment rounded-md cursor-pointer inline-flex items-center gap-0.5"
              >
                Next
                <ChevronRight className="w-3 h-3" />
              </button>
            ) : (
              <button
                type="button"
                onClick={dismissTutorial}
                className="px-2.5 py-1.5 bg-emerald-500/15 border border-emerald-400/45 text-[11px] text-emerald-200 rounded-md cursor-pointer"
              >
                Done
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
