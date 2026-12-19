import React, { useState, useEffect } from 'react';
import {
  Compass,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FolderTree,
  Globe,
  Loader2,
  MousePointerClick,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  X,
} from 'lucide-react';
import type {
  Archive,
  ScoutActionStep,
  ScoutGuideDossier,
} from '../types';
import { runScoutWalkthrough } from '../services/agentWebCapabilitiesService';

interface ScoutLauncherModalProps {
  archive: Archive;
  initialProduct?: string;
  initialGoal?: string;
  initialEntityId?: string;
  initialWorkItemId?: string;
  initialComponentName?: string;
  onClose: () => void;
  onSaveDossier: (dossier: ScoutGuideDossier) => void;
}

export const ScoutLauncherModal: React.FC<ScoutLauncherModalProps> = ({
  archive,
  initialProduct = '',
  initialGoal = '',
  initialEntityId = '',
  initialWorkItemId = '',
  initialComponentName = '',
  onClose,
  onSaveDossier,
}) => {
  const [targetProduct, setTargetProduct] = useState(initialProduct);
  const [targetGoal, setTargetGoal] = useState(initialGoal);
  const [urlsText, setUrlsText] = useState('');
  const [walkthroughNotes, setWalkthroughNotes] = useState('');
  const [includeReddit, setIncludeReddit] = useState(true);
  const [linkedEntityId, setLinkedEntityId] = useState(initialEntityId);
  const [linkedWorkItemId, setLinkedWorkItemId] = useState(initialWorkItemId);
  const [linkedComponentName, setLinkedComponentName] = useState(initialComponentName);
  const [isRunning, setIsRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setTargetProduct(initialProduct);
    setTargetGoal(initialGoal);
    setLinkedEntityId(initialEntityId);
    setLinkedWorkItemId(initialWorkItemId);
    setLinkedComponentName(initialComponentName);
  }, [initialProduct, initialGoal, initialEntityId, initialWorkItemId, initialComponentName]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetGoal.trim() && !targetProduct.trim()) {
      setErrorMsg('Provide at least a Target Product or Target Goal.');
      return;
    }
    setErrorMsg(null);
    setIsRunning(true);
    try {
      const targetUrls = urlsText
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const dossier = await runScoutWalkthrough({
        targetGoal: targetGoal.trim() || `Navigate ${targetProduct.trim()}`,
        targetProduct: targetProduct.trim() || undefined,
        targetUrls,
        walkthroughNotes: walkthroughNotes.trim() || undefined,
        includeReddit,
        linkedEntityId: linkedEntityId || undefined,
        linkedWorkItemId: linkedWorkItemId || undefined,
        linkedComponentName: linkedComponentName.trim() || undefined,
      });
      onSaveDossier(dossier);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Scout Agent failed to synthesize UI vines.');
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="p-4 bg-[#07090d] border border-teal-500/35 rounded-sm space-y-3">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
        <div className="flex items-center gap-2">
          <Compass className="w-4 h-4 text-teal-400" />
          <span className="text-xs font-mono uppercase tracking-widest text-teal-300 font-semibold">
            Deploy Scout Pathfinder · Grow Action Vines
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Scout Launcher"
          className="p-1 text-slate-400 hover:text-parchment rounded-sm"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <p className="text-[11px] font-mono text-slate-400 leading-relaxed">
        Reads Help sections, GitHub READMEs, walkthrough URLs, and live Reddit threads to map exact singular UI clicks—screen region, sub-menu breadcrumb, and what sits directly above &amp; below each control.
      </p>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1">
              Target Product / Platform
            </label>
            <input
              type="text"
              value={targetProduct}
              onChange={(e) => setTargetProduct(e.target.value)}
              placeholder="e.g., Supabase, Stripe Dashboard, n8n, Google AI Studio"
              className="w-full bg-void border border-white/15 rounded-sm px-3 py-1.5 text-xs text-parchment focus:border-teal-400/60 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1">
              Target Goal / Exact UI Task
            </label>
            <input
              type="text"
              value={targetGoal}
              onChange={(e) => setTargetGoal(e.target.value)}
              placeholder="e.g., Enable webhook signing secret or configure OAuth redirect URI"
              className="w-full bg-void border border-white/15 rounded-sm px-3 py-1.5 text-xs text-parchment focus:border-teal-400/60 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1">
              Anchor Project Limb (Entity)
            </label>
            <select
              value={linkedEntityId}
              onChange={(e) => setLinkedEntityId(e.target.value)}
              className="w-full bg-void border border-white/15 rounded-sm px-2.5 py-1.5 text-xs font-mono text-slate-200"
            >
              <option value="">Root Heartwood Core</option>
              {(archive.entities || []).map((ent) => (
                <option key={ent.id} value={ent.id}>
                  {ent.name} ({ent.type})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1">
              Anchor Task Leaf (Work Item)
            </label>
            <select
              value={linkedWorkItemId}
              onChange={(e) => setLinkedWorkItemId(e.target.value)}
              className="w-full bg-void border border-white/15 rounded-sm px-2.5 py-1.5 text-xs font-mono text-slate-200"
            >
              <option value="">Attach directly to Limb / Branch</option>
              {(archive.workItems || []).map((wi) => (
                <option key={wi.id} value={wi.id}>
                  {wi.title.slice(0, 48)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1">
              Component Branch (Optional)
            </label>
            <input
              type="text"
              value={linkedComponentName}
              onChange={(e) => setLinkedComponentName(e.target.value)}
              placeholder="e.g., Auth Gateway"
              className="w-full bg-void border border-white/15 rounded-sm px-2.5 py-1.5 text-xs text-parchment focus:border-teal-400/60 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1">
              Help / README / Docs / Walkthrough URLs (one per line)
            </label>
            <textarea
              rows={3}
              value={urlsText}
              onChange={(e) => setUrlsText(e.target.value)}
              placeholder={'https://docs.example.com/guide\nhttps://github.com/owner/repo'}
              className="w-full bg-void border border-white/15 rounded-sm px-3 py-2 text-xs font-mono text-slate-200 focus:border-teal-400/60 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-1">
              Walkthrough Transcript / Help Snippet (Optional)
            </label>
            <textarea
              rows={3}
              value={walkthroughNotes}
              onChange={(e) => setWalkthroughNotes(e.target.value)}
              placeholder="Paste relevant video transcript or help excerpt for precision UI extraction..."
              className="w-full bg-void border border-white/15 rounded-sm px-3 py-2 text-xs text-slate-200 focus:border-teal-400/60 focus:outline-none"
            />
          </div>
        </div>

        {errorMsg && (
          <div className="px-3 py-2 bg-rose-950/60 border border-rose-500/40 rounded-sm text-xs text-rose-200 font-mono">
            {errorMsg}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="flex items-center gap-2 text-xs font-mono text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeReddit}
              onChange={(e) => setIncludeReddit(e.target.checked)}
              className="accent-teal-400"
            />
            <Globe className="w-3.5 h-3.5 text-teal-400" />
            Include live Reddit search for UI layout quirks &amp; hidden menus
          </label>

          <button
            type="submit"
            disabled={isRunning}
            className="inline-flex items-center gap-2 px-4 py-2 bg-teal-500/15 hover:bg-teal-500/25 border border-teal-400/50 text-teal-200 text-xs font-mono uppercase tracking-wider rounded-sm transition-colors disabled:opacity-50"
          >
            {isRunning ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Scouting Docs, Reddit &amp; UI...
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                Run Scout &amp; Sprout Vines
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};

interface VineStepSpatialCardProps {
  dossier: ScoutGuideDossier;
  step: ScoutActionStep;
  onSelectStep: (step: ScoutActionStep) => void;
}

export const VineStepSpatialCard: React.FC<VineStepSpatialCardProps> = ({
  dossier,
  step,
  onSelectStep,
}) => {
  const sortedSteps = [...(dossier.steps || [])].sort(
    (a, b) => (a.stepNumber || 0) - (b.stepNumber || 0)
  );
  const currentIdx = sortedSteps.findIndex((s) => s.id === step.id);
  const prevStep = currentIdx > 0 ? sortedSteps[currentIdx - 1] : null;
  const nextStep =
    currentIdx >= 0 && currentIdx < sortedSteps.length - 1
      ? sortedSteps[currentIdx + 1]
      : null;

  return (
    <div className="space-y-4">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-widest text-teal-300 mb-1">
          <span>
            Action Vine · Step {step.stepNumber} of {sortedSteps.length}
          </span>
          <span className="px-1.5 py-0.5 bg-teal-950/70 border border-teal-500/40 rounded-sm text-teal-200">
            {step.controlType}
          </span>
        </div>
        <h3 className="font-display text-xl text-parchment leading-snug">
          {step.actionVerb}{' '}
          <span className="text-teal-300">“{step.controlName}”</span>
        </h3>
        <p className="text-[11px] font-mono text-slate-400 mt-1">
          {dossier.targetProduct} · {dossier.targetGoal}
        </p>
      </div>

      {/* Screen Location & Sub-Menu Breadcrumb */}
      <div className="p-3 bg-void border border-white/10 rounded-sm space-y-2 text-xs">
        <div className="flex items-start justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
            Screen Area
          </span>
          <span className="font-mono text-parchment text-right">
            {step.locationArea}
          </span>
        </div>

        <div className="flex items-start justify-between gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500 flex items-center gap-1">
            <FolderTree className="w-3 h-3" /> Sub-Menu
          </span>
          {step.isInSubMenu ? (
            <span className="font-mono text-amber-300 text-right">
              Yes — {step.subMenuPath || 'Nested Menu'}
            </span>
          ) : (
            <span className="font-mono text-emerald-300 text-right">
              Top-Level Visible
            </span>
          )}
        </div>

        {step.visualCue && (
          <div className="flex items-start justify-between gap-2 pt-1 border-t border-white/5">
            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
              Visual Cue
            </span>
            <span className="text-slate-300 text-right">{step.visualCue}</span>
          </div>
        )}
      </div>

      {/* Spatial Neighbor Blueprint: ABOVE / TARGET / BELOW */}
      <div>
        <div className="text-[10px] font-mono uppercase tracking-widest text-teal-300/80 mb-1.5">
          Spatial Neighbors (Above &amp; Below)
        </div>
        <div className="border border-white/10 rounded-sm overflow-hidden text-xs font-mono">
          <div className="px-3 py-2 bg-white/[0.02] border-b border-white/10 flex items-center gap-2 text-slate-400">
            <ChevronUp className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span className="text-[10px] uppercase text-slate-500 w-12 shrink-0">
              Above
            </span>
            <span className="text-slate-300 truncate">
              {step.elementAbove || 'Top of container'}
            </span>
          </div>

          <div className="px-3 py-2.5 bg-teal-500/15 border-b border-white/10 flex items-center gap-2 text-teal-200 font-semibold">
            <MousePointerClick className="w-3.5 h-3.5 text-teal-300 shrink-0" />
            <span className="text-[10px] uppercase text-teal-300 w-12 shrink-0">
              Press
            </span>
            <span className="truncate">
              {step.actionVerb} “{step.controlName}”
            </span>
          </div>

          <div className="px-3 py-2 bg-white/[0.02] flex items-center gap-2 text-slate-400">
            <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span className="text-[10px] uppercase text-slate-500 w-12 shrink-0">
              Below
            </span>
            <span className="text-slate-300 truncate">
              {step.elementBelow || 'Bottom of container'}
            </span>
          </div>
        </div>
      </div>

      {/* Expected Outcome */}
      <div className="p-3 bg-void border border-white/10 rounded-sm">
        <div className="text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-1">
          Expected Outcome
        </div>
        <p className="text-xs text-slate-200 leading-relaxed">
          {step.expectedOutcome}
        </p>
      </div>

      {/* Prev / Next Vine Step Navigation */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={!prevStep}
          onClick={() => prevStep && onSelectStep(prevStep)}
          className="flex items-center justify-center gap-1.5 py-2 px-3 bg-void border border-white/10 hover:border-teal-400/50 text-xs font-mono text-slate-200 rounded-sm disabled:opacity-35"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          Prev Step
        </button>
        <button
          type="button"
          disabled={!nextStep}
          onClick={() => nextStep && onSelectStep(nextStep)}
          className="flex items-center justify-center gap-1.5 py-2 px-3 bg-teal-500/15 hover:bg-teal-500/25 border border-teal-400/40 text-xs font-mono text-teal-200 rounded-sm disabled:opacity-35"
        >
          Next Step
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Sources Scanned & Caveats */}
      {(dossier.sourcesScanned?.length > 0 || dossier.caveats?.length > 0) && (
        <div className="space-y-2 pt-2 border-t border-white/10">
          {dossier.caveats?.length > 0 && (
            <div className="p-2.5 bg-amber-950/30 border border-amber-500/30 rounded-sm space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-amber-300">
                <AlertTriangle className="w-3 h-3" /> Scout Caveats &amp; Reddit Quirks
              </div>
              <ul className="space-y-1 text-[11px] text-amber-100/90 list-disc pl-4">
                {dossier.caveats.slice(0, 3).map((c, idx) => (
                  <li key={idx}>{c}</li>
                ))}
              </ul>
            </div>
          )}

          {dossier.sourcesScanned?.length > 0 && (
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500 mb-1">
                Scanned Sources ({dossier.sourcesScanned.length})
              </div>
              <ul className="space-y-1 max-h-28 overflow-y-auto pr-1 custom-scrollbar">
                {dossier.sourcesScanned.map((src) => (
                  <li
                    key={src.id}
                    className="flex items-center justify-between gap-2 text-[11px] font-mono px-2 py-1 bg-void border border-white/5 rounded-sm"
                  >
                    <span className="flex items-center gap-1.5 truncate text-slate-300">
                      {src.status === 'FAILED' ? (
                        <XCircle className="w-3 h-3 text-rose-400 shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-3 h-3 text-teal-400 shrink-0" />
                      )}
                      <span className="truncate">{src.title}</span>
                    </span>
                    {src.url && (
                      <a
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${src.title}`}
                        className="text-slate-400 hover:text-teal-300 shrink-0"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
