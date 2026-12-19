import React from 'react';
import { ArrowUpRight, Compass, Layers, Loader2, Zap } from 'lucide-react';
import type {
  AnticipatoryOptionChoice,
  AnticipatoryReplyPayload,
  ExoskeletonManifestTarget,
} from '../types';
import { ClickTargetCircle } from './ClickTargetCircle';

interface AnticipatoryActionStripProps {
  anticipatory?: AnticipatoryReplyPayload;
  onJumpManifest: (
    manifestId: ExoskeletonManifestTarget,
    opts?: { entityId?: string; docName?: string }
  ) => void;
  onSelectOption?: (option: AnticipatoryOptionChoice) => void;
  onRunParallelHandoff?: (taskTitle: string) => void;
  busyParallel?: boolean;
  compact?: boolean;
}

export const AnticipatoryActionStrip: React.FC<AnticipatoryActionStripProps> = ({
  anticipatory,
  onJumpManifest,
  onSelectOption,
  onRunParallelHandoff,
  busyParallel = false,
  compact = false,
}) => {
  if (!anticipatory) return null;

  const {
    definitiveLink,
    options = [],
    nextPlannedSteps = [],
    handoffSuggestion,
    targetClickCue,
  } = anticipatory;

  const hasContent =
    Boolean(definitiveLink) ||
    options.length > 0 ||
    nextPlannedSteps.length > 0 ||
    Boolean(handoffSuggestion);

  if (!hasContent) return null;

  const ringTone = targetClickCue?.ringColor || 'gold';

  return (
    <div
      className={`rounded-md border border-gold/25 bg-void/75 ${
        compact ? 'p-2.5 space-y-2' : 'p-3.5 space-y-2.5'
      } text-left`}
      data-testid="anticipatory-action-strip"
    >
      {/* Row 1: Definitive Deep-Link (or Options) + Default 1-Click Parallel Handoff */}
      <div className="flex flex-wrap items-center gap-3">
        {definitiveLink && (
          <ClickTargetCircle
            active={
              targetClickCue
                ? targetClickCue.ringColor !== 'emerald'
                : true
            }
            tone={ringTone === 'cyan' ? 'cyan' : 'gold'}
            hint={definitiveLink.reason || 'Definitive direct jump'}
          >
            <button
              type="button"
              onClick={() =>
                onJumpManifest(definitiveLink.manifestId, {
                  entityId: definitiveLink.entityId,
                  docName: definitiveLink.docName,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gold/20 hover:bg-gold/30 border border-gold text-[11px] font-mono font-semibold text-parchment cursor-pointer transition-colors"
              title={definitiveLink.reason || 'Jump straight to resolution'}
              data-testid="anticipatory-definitive-link"
            >
              <Compass className="w-3.5 h-3.5 text-gold shrink-0" />
              <span>{definitiveLink.label}</span>
              <ArrowUpRight className="w-3 h-3 text-gold shrink-0" />
            </button>
          </ClickTargetCircle>
        )}

        {handoffSuggestion && onRunParallelHandoff && (
          <ClickTargetCircle
            active={Boolean(handoffSuggestion.defaultArmed)}
            tone="emerald"
            hint={`${handoffSuggestion.reason} (${handoffSuggestion.estimatedSpeedup})`}
          >
            <button
              type="button"
              disabled={busyParallel}
              onClick={() => onRunParallelHandoff(handoffSuggestion.taskTitle)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/70 text-[11px] font-mono font-semibold text-emerald-100 cursor-pointer disabled:opacity-50 transition-colors"
              title={`${handoffSuggestion.reason} · ${handoffSuggestion.estimatedSpeedup}`}
              data-testid="anticipatory-parallel-handoff"
            >
              {busyParallel ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-300 shrink-0" />
              ) : (
                <Zap className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              )}
              <span>
                1-Click Parallel: {handoffSuggestion.taskTitle.slice(0, 28)}
              </span>
              {handoffSuggestion.estimatedSpeedup && (
                <span className="text-[10px] text-emerald-300/90">
                  ({handoffSuggestion.estimatedSpeedup})
                </span>
              )}
            </button>
          </ClickTargetCircle>
        )}

        {options.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {options.slice(0, 3).map((opt, idx) => (
              <button
                key={`${opt.label}-${idx}`}
                type="button"
                onClick={() => {
                  if (onSelectOption) {
                    onSelectOption(opt);
                  } else if (opt.manifestId) {
                    onJumpManifest(opt.manifestId);
                  }
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-charcoal hover:bg-white/10 border border-cyan-400/35 hover:border-cyan-300 text-[11px] font-mono text-cyan-200 cursor-pointer transition-colors"
                title={opt.actionPrompt}
                data-testid={`anticipatory-option-${idx}`}
              >
                <Layers className="w-3 h-3 text-cyan-300 shrink-0" />
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Row 2: Next 2-3 Planned Progression Steps Batched in Single Message */}
      {nextPlannedSteps.length > 0 && (
        <div className="pt-1.5 border-t border-white/10 space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-gold/80">
            Least-Steps Batched Plan (Next {Math.min(3, nextPlannedSteps.length)} Moves)
          </div>
          <ol className="space-y-0.5 text-[11px] font-mono text-slate-300 leading-snug">
            {nextPlannedSteps.slice(0, 3).map((step, idx) => (
              <li key={idx} className="flex items-start gap-1.5">
                <span className="text-cyan-300 font-semibold shrink-0">
                  →
                </span>
                <span>{step.replace(/^\d+[\.\)]\s*/, '')}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
};
