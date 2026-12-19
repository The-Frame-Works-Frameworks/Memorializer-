import React from 'react';
import { CornerUpLeft, Compass, Zap } from 'lucide-react';
import type {
  Archive,
  ExcursionFrame,
  ExoskeletonManifestTarget,
  ScoutNextJump,
} from '../types';
import { ensureExoskeletonState } from '../services/exoskeletonService';
import { ClickTargetCircle } from './ClickTargetCircle';

interface ExoskeletonTopHudProps {
  archive: Archive | null;
  onJumpManifest: (
    target: ExoskeletonManifestTarget,
    opts?: { entityId?: string; docName?: string }
  ) => void;
  onReturnFromExcursion: (excursion: ExcursionFrame) => void;
  onTriggerScoutJump: (jump: ScoutNextJump) => void;
  onOpenExoskeleton: () => void;
  busyParallel?: boolean;
}

export const ExoskeletonTopHud: React.FC<ExoskeletonTopHudProps> = ({
  archive,
  onJumpManifest,
  onReturnFromExcursion,
  onTriggerScoutJump,
  onOpenExoskeleton,
  busyParallel = false,
}) => {
  if (!archive) return null;

  const state = ensureExoskeletonState(archive);
  const goalTitle = state.primaryGoal?.title || 'Active Focus';
  const shortGoal =
    goalTitle.length > 32 ? `${goalTitle.slice(0, 30)}…` : goalTitle;

  const activeExcursion = [...state.excursionStack]
    .reverse()
    .find((e) => !e.resolved);

  const scout = state.scoutNextJump;

  return (
    <div
      className="fixed top-1 left-0 right-0 z-50 px-3 sm:px-5 pointer-events-none flex items-center justify-between gap-2"
      aria-label="Transparent Goal and Scout Top HUD"
    >
      {/* Left: Ultra-minimal Goal + Excursion Return (mostly transparent) */}
      <div className="pointer-events-auto flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-void/30 hover:bg-void/65 backdrop-blur-sm border border-white/10 transition-colors max-w-[52vw]">
        <button
          type="button"
          onClick={onOpenExoskeleton}
          className="inline-flex items-center gap-1.5 text-[11px] font-mono text-parchment/85 hover:text-gold truncate cursor-pointer"
          title={`Primary Goal: ${goalTitle} (Click to open Exoskeleton Nervous System)`}
          data-testid="top-hud-goal-button"
        >
          <Compass className="w-3 h-3 text-gold/85 shrink-0" />
          <span className="truncate">{shortGoal}</span>
        </button>

        {activeExcursion && (
          <ClickTargetCircle
            active={Boolean(scout?.actionType === 'return_anchor')}
            tone="cyan"
            hint={`Return to ${activeExcursion.originLabel}`}
          >
            <button
              type="button"
              onClick={() => onReturnFromExcursion(activeExcursion)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-[10px] font-mono text-cyan-200 whitespace-nowrap cursor-pointer"
              title={`Side Excursion: ${activeExcursion.title} (${activeExcursion.whyBranched}) — Click to return to ${activeExcursion.originLabel}`}
              data-testid="top-hud-return-excursion"
            >
              <CornerUpLeft className="w-2.5 h-2.5" />
              <span>↩ {activeExcursion.originLabel.slice(0, 14)}</span>
            </button>
          </ClickTargetCircle>
        )}
      </div>

      {/* Right: Always-Updating Scout Leap-Ahead Link */}
      {scout && (
        <div className="pointer-events-auto flex items-center">
          <ClickTargetCircle
            active={scout.actionType !== 'return_anchor'}
            tone={scout.actionType === 'parallel_handoff' ? 'emerald' : 'gold'}
            hint={scout.reason}
          >
            <button
              type="button"
              onClick={() => {
                if (scout.actionType === 'parallel_handoff') {
                  onTriggerScoutJump(scout);
                } else {
                  onJumpManifest(scout.targetManifest, {
                    entityId: scout.targetEntityId,
                    docName: scout.targetDocName,
                  });
                }
              }}
              disabled={busyParallel}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-void/35 hover:bg-void/75 backdrop-blur-sm border border-gold/35 hover:border-gold text-[11px] font-mono text-gold hover:text-parchment transition-all whitespace-nowrap cursor-pointer disabled:opacity-50"
              title={`${scout.reason} (Scout always updates next leap ahead)`}
              data-testid="top-hud-scout-next-jump"
            >
              <Zap className="w-3 h-3 text-emerald-300 shrink-0" />
              <span>Scout → {scout.label}</span>
            </button>
          </ClickTargetCircle>
        </div>
      )}
    </div>
  );
};
