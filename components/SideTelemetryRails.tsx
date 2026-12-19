import React, { useMemo, useRef, useState } from 'react';
import {
  HardDrive,
  Upload,
  Volume2,
  Sparkles,
  Bot,
  MessageSquare,
  FileCheck2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Send,
  X,
  Pause,
  Play,
  ShieldAlert,
  Check,
} from 'lucide-react';
import type { Archive } from '../types';
import { useAdamRiftSession } from '../hooks/useAdamRiftSession';
import { organizeChats } from '../services/geminiService';
import {
  extractFilesFromLocalList,
  pickAndDownloadDriveFiles,
} from '../services/intakeExtractionService';

interface LeftIntakeStickyPanelProps {
  archive: Archive;
  onUpdateArchive: (next: Archive) => void;
  onOpenDocuments?: () => void;
}

export const LeftIntakeStickyPanel: React.FC<LeftIntakeStickyPanelProps> = ({
  archive,
  onUpdateArchive,
  onOpenDocuments,
}) => {
  const {
    intakeStatus,
    setIntakeStatus,
    recordSystemEvent,
    triggerAuditoryTldr,
    isGeneratingTldr,
    isSpeaking,
    stopSpeechPlayback,
    ensureAudioUnlocked,
  } = useAdamRiftSession();

  const [collapsed, setCollapsed] = useState(true);
  const localFileInputRef = useRef<HTMLInputElement | null>(null);

  const stats = useMemo(() => {
    const docs = archive.sourceDocuments || [];
    const totalWords = docs.reduce(
      (sum, d) =>
        sum + (d.content ? d.content.trim().split(/\s+/).filter(Boolean).length : 0),
      0
    );
    const latestDoc = docs[0];
    return {
      docCount: docs.length,
      kWords: totalWords >= 1000 ? `${(totalWords / 1000).toFixed(1)}k` : `${totalWords}`,
      latestName:
        intakeStatus.lastUploadedNames[0] || latestDoc?.name || 'No uploads yet',
      entitiesCount: (archive.entities || []).filter((e) => !e.readOnly).length,
    };
  }, [archive.sourceDocuments, archive.entities, intakeStatus.lastUploadedNames]);

  const isBusy =
    intakeStatus.state === 'reading' ||
    intakeStatus.state === 'drive-auth' ||
    intakeStatus.state === 'organizing';

  const handleLocalUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || isBusy) return;
    setIntakeStatus({
      state: 'reading',
      message: `Reading ${fileList.length} local file(s)...`,
      lastUploadedNames: [],
    });

    try {
      const extracted = await extractFilesFromLocalList(fileList, (msg) =>
        setIntakeStatus((prev) => ({ ...prev, state: 'reading', message: msg }))
      );
      if (extracted.length === 0) {
        setIntakeStatus({
          state: 'error',
          message: 'No readable files found.',
          lastUploadedNames: [],
        });
        return;
      }

      setIntakeStatus({
        state: 'organizing',
        message: `Synthesizing ${extracted.length} file(s)...`,
        lastUploadedNames: extracted.map((f) => f.name),
      });

      const updatedArchive = await organizeChats(extracted, archive, []);
      onUpdateArchive(updatedArchive);

      const names = extracted.map((f) => f.name);
      setIntakeStatus({
        state: 'ready',
        message: `Ingested ${extracted.length} file(s)`,
        lastUploadedNames: names,
        lastUploadedAt: new Date().toISOString(),
      });
      recordSystemEvent(
        'upload',
        `Uploaded ${extracted.length} local file(s): ${names.slice(0, 3).join(', ')}`
      );
    } catch (err: any) {
      setIntakeStatus({
        state: 'error',
        message: err?.message || 'Local upload failed',
        lastUploadedNames: [],
      });
    } finally {
      if (localFileInputRef.current) localFileInputRef.current.value = '';
    }
  };

  const handleDriveUpload = async () => {
    if (isBusy) return;
    setIntakeStatus({
      state: 'drive-auth',
      message: 'Opening Google Drive...',
      lastUploadedNames: intakeStatus.lastUploadedNames,
    });

    try {
      const downloaded = await pickAndDownloadDriveFiles((msg) =>
        setIntakeStatus((prev) => ({ ...prev, state: 'reading', message: msg }))
      );
      if (!downloaded || downloaded.length === 0) {
        setIntakeStatus((prev) => ({
          ...prev,
          state: 'idle',
          message: 'Drive picker closed',
        }));
        return;
      }

      setIntakeStatus({
        state: 'organizing',
        message: `Organizing ${downloaded.length} Drive file(s)...`,
        lastUploadedNames: downloaded.map((f) => f.name),
      });

      const updatedArchive = await organizeChats(downloaded, archive, []);
      onUpdateArchive(updatedArchive);

      const names = downloaded.map((f) => f.name);
      setIntakeStatus({
        state: 'ready',
        message: `Drive synced ${downloaded.length} file(s)`,
        lastUploadedNames: names,
        lastUploadedAt: new Date().toISOString(),
      });
      recordSystemEvent(
        'upload',
        `Imported ${downloaded.length} Google Drive file(s): ${names.slice(0, 3).join(', ')}`
      );
    } catch (err: any) {
      setIntakeStatus({
        state: 'error',
        message: err?.message || 'Drive upload failed',
        lastUploadedNames: intakeStatus.lastUploadedNames,
      });
    }
  };

  const statusDotClass =
    intakeStatus.state === 'error'
      ? 'bg-rose-400'
      : intakeStatus.state === 'ready'
      ? 'bg-emerald-400'
      : isBusy
      ? 'bg-amber-300 animate-pulse'
      : 'bg-sky-400/80';

  if (collapsed) {
    return (
      <aside
        aria-label="Document Intake Sticky Panel"
        className="hidden lg:flex flex-col items-center gap-2 w-11 shrink-0 sticky top-4 self-start bg-charcoal/95 border border-white/15 rounded-lg py-2.5 px-1.5 z-20"
      >
        <input
          ref={localFileInputRef}
          type="file"
          multiple
          onChange={(e) => handleLocalUpload(e.target.files)}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          title="Expand Intake Panel"
          aria-label="Expand Intake Panel"
          className="p-1.5 text-slate-300 hover:text-amber-300 cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
        <span className={`w-2 h-2 rounded-full ${statusDotClass}`} title={intakeStatus.message} />
        <button
          type="button"
          onClick={handleDriveUpload}
          disabled={isBusy}
          title="Upload from Drive"
          className="p-1.5 rounded bg-void border border-white/10 hover:border-amber-400/50 text-sky-300 cursor-pointer"
        >
          <HardDrive className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => localFileInputRef.current?.click()}
          disabled={isBusy}
          title="Upload from Local"
          className="p-1.5 rounded bg-void border border-white/10 hover:border-amber-400/50 text-amber-300 cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            ensureAudioUnlocked();
            triggerAuditoryTldr('uploaded');
          }}
          title="Tell me about what was uploaded"
          className="p-1.5 rounded bg-void border border-white/10 hover:border-emerald-400/50 text-emerald-300 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            ensureAudioUnlocked();
            if (isSpeaking) stopSpeechPlayback();
            else triggerAuditoryTldr('last-event');
          }}
          title="Auditory TL;DR of last event"
          className="p-1.5 rounded bg-void border border-white/10 hover:border-amber-400/50 text-amber-200 cursor-pointer"
        >
          <Volume2 className="w-3.5 h-3.5" />
        </button>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Document Intake Sticky Panel"
      className="hidden lg:flex flex-col w-[156px] xl:w-[168px] shrink-0 sticky top-4 self-start bg-charcoal/95 border border-white/15 rounded-lg p-2.5 space-y-2.5 z-20"
    >
      <input
        ref={localFileInputRef}
        type="file"
        multiple
        onChange={(e) => handleLocalUpload(e.target.files)}
        className="hidden"
      />

      {/* Thin Title + Collapse */}
      <div className="flex items-center justify-between gap-1 border-b border-white/10 pb-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className={`w-2 h-2 rounded-full shrink-0 ${statusDotClass}`} />
          <span className="text-[10px] font-mono uppercase tracking-wider text-parchment font-semibold truncate">
            Intake
          </span>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          title="Minimize Intake Rail"
          aria-label="Minimize Intake Rail"
          className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Live Processing Status */}
      <div className="p-2 bg-void border border-white/10 rounded-md space-y-1">
        <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
          <span>STATUS</span>
          <span className="text-amber-300 uppercase">{intakeStatus.state}</span>
        </div>
        <div className="text-[11px] text-slate-200 leading-snug line-clamp-2">
          {isBusy && <Loader2 className="w-3 h-3 inline mr-1 animate-spin text-amber-300" />}
          {intakeStatus.message}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-1.5 text-center">
        <button
          type="button"
          onClick={onOpenDocuments}
          className="p-1.5 bg-void border border-white/10 hover:border-amber-400/40 rounded text-left cursor-pointer"
        >
          <div className="text-[9px] font-mono text-slate-400 uppercase">Docs</div>
          <div className="text-xs font-mono font-bold text-sky-300">{stats.docCount}</div>
        </button>
        <div className="p-1.5 bg-void border border-white/10 rounded text-left">
          <div className="text-[9px] font-mono text-slate-400 uppercase">Words</div>
          <div className="text-xs font-mono font-bold text-parchment">{stats.kWords}</div>
        </div>
      </div>

      <div className="px-1.5 py-1 bg-void/60 border border-white/5 rounded text-[10px] font-mono text-slate-400 truncate" title={stats.latestName}>
        Last: <span className="text-slate-200">{stats.latestName}</span>
      </div>

      {/* Action Buttons */}
      <div className="space-y-1.5 pt-0.5">
        <button
          type="button"
          onClick={handleDriveUpload}
          disabled={isBusy}
          className="w-full py-1.5 px-2 bg-void hover:bg-sky-500/15 border border-white/15 hover:border-sky-400/50 text-sky-200 text-[11px] font-medium rounded-md flex items-center gap-1.5 cursor-pointer disabled:opacity-40 transition-colors"
        >
          <HardDrive className="w-3.5 h-3.5 shrink-0 text-sky-300" />
          <span className="truncate">Upload Drive</span>
        </button>

        <button
          type="button"
          onClick={() => localFileInputRef.current?.click()}
          disabled={isBusy}
          className="w-full py-1.5 px-2 bg-void hover:bg-amber-400/15 border border-white/15 hover:border-amber-400/50 text-amber-100 text-[11px] font-medium rounded-md flex items-center gap-1.5 cursor-pointer disabled:opacity-40 transition-colors"
        >
          <Upload className="w-3.5 h-3.5 shrink-0 text-amber-300" />
          <span className="truncate">Upload Local</span>
        </button>

        <button
          type="button"
          onClick={() => {
            ensureAudioUnlocked();
            triggerAuditoryTldr('uploaded');
          }}
          disabled={isGeneratingTldr}
          title="AI explains what was uploaded aloud and in captions"
          className="w-full py-1.5 px-2 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/35 text-emerald-200 text-[11px] font-medium rounded-md flex items-center gap-1.5 cursor-pointer disabled:opacity-40 transition-colors"
        >
          {isGeneratingTldr ? (
            <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
          ) : (
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
          )}
          <span className="truncate">What Uploaded?</span>
        </button>

        <button
          type="button"
          onClick={() => {
            ensureAudioUnlocked();
            if (isSpeaking) stopSpeechPlayback();
            else triggerAuditoryTldr('last-event');
          }}
          disabled={isGeneratingTldr}
          title="Auditory TL;DR of the last thing that happened"
          className="w-full py-1.5 px-2 bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/45 text-amber-100 text-[11px] font-medium rounded-md flex items-center gap-1.5 cursor-pointer disabled:opacity-40 transition-colors"
        >
          <Volume2 className="w-3.5 h-3.5 shrink-0 text-amber-300" />
          <span className="truncate">
            {isSpeaking ? 'Stop Audio' : 'Auditory TL;DR'}
          </span>
        </button>
      </div>
    </aside>
  );
};

interface RightAgentTaskStickyPanelProps {
  archive: Archive;
  onOpenViewDeliverable: () => void;
  onOpenChat: () => void;
  onOpenAgents?: () => void;
}

export const RightAgentTaskStickyPanel: React.FC<RightAgentTaskStickyPanelProps> = ({
  archive,
  onOpenViewDeliverable,
  onOpenChat,
  onOpenAgents,
}) => {
  const {
    sendThresholdTurn,
    triggerAuditoryTldr,
    recordSystemEvent,
    isThinking,
    isGeneratingTldr,
    isSpeaking,
    stopSpeechPlayback,
    ensureAudioUnlocked,
    executionTicks,
    executionPaused,
    pendingGates,
    pauseExecution,
    resumeExecution,
    resolveExecutionGate,
    manifestA2uiFromPrompt,
  } = useAdamRiftSession();

  const [collapsed, setCollapsed] = useState(true);
  const [promptOpen, setPromptOpen] = useState(false);
  const [promptDraft, setPromptDraft] = useState('');

  const stats = useMemo(() => {
    const agents = archive.agents || [];
    const runningAgents = agents.filter((a) => a.status === 'RUNNING').length;
    const workItems = archive.workItems || [];
    const doneTasks = workItems.filter((w) => w.status === 'Done').length;
    const blockedTasks = workItems.filter((w) => w.blocked || w.taskState === 'BLOCKED').length;
    const pendingApprovals = (archive.approvals || []).filter((a) => a.status === 'PENDING').length;
    const pct = workItems.length > 0 ? Math.round((doneTasks / workItems.length) * 100) : 0;

    let deliverablesCount = 0;
    Object.values(archive.conversationSummaries || {}).forEach((s) => {
      deliverablesCount += (s.deliverables || []).length;
    });

    const latestRun = (archive.runs || []).slice(-1)[0];
    const activeStatus =
      runningAgents > 0 || isThinking
        ? 'running'
        : pendingApprovals > 0
        ? 'approval'
        : blockedTasks > 0
        ? 'blocked'
        : doneTasks > 0
        ? 'active'
        : 'idle';

    return {
      totalAgents: agents.length,
      runningAgents,
      totalTasks: workItems.length,
      doneTasks,
      blockedTasks,
      pendingApprovals,
      pct,
      deliverablesCount,
      latestRunTitle:
        latestRun?.workItemTitle ||
        workItems.find((w) => w.status !== 'Done')?.title ||
        'Ready for dispatch',
      activeStatus,
    };
  }, [archive, isThinking]);

  const statusDotClass =
    stats.activeStatus === 'running'
      ? 'bg-sky-400 animate-pulse'
      : stats.activeStatus === 'approval'
      ? 'bg-amber-400'
      : stats.activeStatus === 'blocked'
      ? 'bg-rose-400'
      : stats.activeStatus === 'active'
      ? 'bg-emerald-400'
      : 'bg-slate-400';

  const handleQuickPromptSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = promptDraft.trim();
    if (!clean || isThinking) return;
    ensureAudioUnlocked();
    setPromptDraft('');
    setPromptOpen(false);
    recordSystemEvent('agent', `Prompted A.D.A.M./Agents: "${clean.slice(0, 70)}"`);
    await sendThresholdTurn({ userMessage: clean, reason: 'chat' });
  };

  if (collapsed) {
    return (
      <aside
        aria-label="Agent & Task Completion Sticky Panel"
        className="hidden lg:flex flex-col items-center gap-2 w-11 shrink-0 sticky top-4 self-start bg-charcoal/95 border border-white/15 rounded-lg py-2.5 px-1.5 z-20"
      >
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          title="Expand Agent & Task Panel"
          aria-label="Expand Agent & Task Panel"
          className="p-1.5 text-slate-300 hover:text-amber-300 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className={`w-2 h-2 rounded-full ${statusDotClass}`} title={`Tasks: ${stats.doneTasks}/${stats.totalTasks}`} />
        <button
          type="button"
          onClick={() => setPromptOpen((v) => !v)}
          title="Prompting"
          className="p-1.5 rounded bg-void border border-white/10 hover:border-amber-400/50 text-amber-300 cursor-pointer"
        >
          <MessageSquare className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onOpenViewDeliverable}
          title="View Deliverable"
          className="p-1.5 rounded bg-void border border-white/10 hover:border-emerald-400/50 text-emerald-300 cursor-pointer"
        >
          <FileCheck2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            ensureAudioUnlocked();
            if (isSpeaking) stopSpeechPlayback();
            else triggerAuditoryTldr('agent-task');
          }}
          title="Agent & Task Auditory TL;DR"
          className="p-1.5 rounded bg-void border border-white/10 hover:border-sky-400/50 text-sky-300 cursor-pointer"
        >
          <Volume2 className="w-3.5 h-3.5" />
        </button>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Agent & Task Completion Sticky Panel"
      className="hidden lg:flex flex-col w-[156px] xl:w-[168px] shrink-0 sticky top-4 self-start bg-charcoal/95 border border-white/15 rounded-lg p-2.5 space-y-2.5 z-20 relative"
    >
      {/* Thin Title + Collapse */}
      <div className="flex items-center justify-between gap-1 border-b border-white/10 pb-1.5">
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          title="Minimize Agent Rail"
          aria-label="Minimize Agent Rail"
          className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-[10px] font-mono uppercase tracking-wider text-parchment font-semibold truncate">
            Process
          </span>
          <span className={`w-2 h-2 rounded-full shrink-0 ${statusDotClass}`} />
        </div>
      </div>

      {/* Live Completion Status + 1-Click Pause/Resume */}
      <div className="p-2 bg-void border border-white/10 rounded-md space-y-1.5">
        <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
          <span>TASKS</span>
          <span className="text-emerald-300 font-bold">
            {stats.doneTasks}/{stats.totalTasks} ({stats.pct}%)
          </span>
        </div>
        <div className="h-1.5 w-full bg-charcoal rounded-full overflow-hidden border border-white/10">
          <div
            className="h-full bg-emerald-400 transition-all duration-300"
            style={{ width: `${stats.pct}%` }}
          />
        </div>
        <div className="flex items-center justify-between gap-1">
          <span className="text-[10px] text-slate-300 truncate" title={stats.latestRunTitle}>
            {stats.latestRunTitle}
          </span>
          {(executionTicks.some((t) => t.state === 'running') || executionPaused) && (
            <button
              type="button"
              onClick={() =>
                executionPaused
                  ? resumeExecution(executionTicks[0]?.runId || 'active', executionTicks[0]?.actorName)
                  : pauseExecution(executionTicks[0]?.runId || 'active', executionTicks[0]?.actorName)
              }
              title={executionPaused ? 'Resume Execution' : '1-Click Pause Execution'}
              className={`px-1.5 py-0.5 rounded border text-[9px] font-mono uppercase flex items-center gap-0.5 cursor-pointer shrink-0 ${
                executionPaused
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                  : 'bg-amber-400/15 border-amber-400/50 text-amber-200'
              }`}
            >
              {executionPaused ? (
                <>
                  <Play className="w-2.5 h-2.5" /> Go
                </>
              ) : (
                <>
                  <Pause className="w-2.5 h-2.5" /> Pause
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* 1-Click Approve / Reject Critical Gate */}
      {pendingGates.length > 0 && (
        <div className="p-2 bg-rose-950/40 border border-rose-500/60 rounded-md space-y-1.5 animate-fade-in">
          <div className="flex items-center gap-1 text-[10px] font-mono text-rose-300 font-semibold">
            <ShieldAlert className="w-3 h-3 shrink-0 animate-pulse" />
            <span className="truncate">GATE ({pendingGates[0].severity})</span>
          </div>
          <div className="text-[10px] text-parchment font-medium leading-snug line-clamp-2">
            {pendingGates[0].title}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => resolveExecutionGate(pendingGates[0].gateId, 'approve')}
              className="flex-1 py-1 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 text-[10px] font-mono rounded flex items-center justify-center gap-0.5 cursor-pointer"
            >
              <Check className="w-3 h-3" /> OK
            </button>
            <button
              type="button"
              onClick={() => resolveExecutionGate(pendingGates[0].gateId, 'reject')}
              className="flex-1 py-1 bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/50 text-rose-200 text-[10px] font-mono rounded flex items-center justify-center gap-0.5 cursor-pointer"
            >
              <X className="w-3 h-3" /> No
            </button>
          </div>
        </div>
      )}

      {/* Live Agent / Scout Execution Ticker */}
      {executionTicks.length > 0 && (
        <div className="p-1.5 bg-void border border-white/10 rounded-md space-y-1">
          <div className="flex items-center justify-between text-[9px] font-mono uppercase text-slate-400">
            <span>LIVE TICKER</span>
            <span className="text-sky-300">{executionTicks.length}</span>
          </div>
          <div className="space-y-1 max-h-28 overflow-y-auto pr-0.5">
            {executionTicks.slice(0, 4).map((tick) => (
              <div
                key={tick.id}
                className="text-[10px] leading-tight border-l-2 pl-1.5 py-0.5 border-white/15"
                style={{
                  borderColor:
                    tick.state === 'running'
                      ? '#38BDF8'
                      : tick.state === 'waiting_approval'
                      ? '#FB7185'
                      : tick.state === 'paused'
                      ? '#FBBF24'
                      : tick.state === 'completed'
                      ? '#34D399'
                      : '#64748B',
                }}
              >
                <div className="flex items-center justify-between gap-1 font-mono text-[9px] text-slate-400">
                  <span className="truncate">{tick.actorName}</span>
                  {tick.stepNumber && tick.totalSteps && (
                    <span>
                      {tick.stepNumber}/{tick.totalSteps}
                    </span>
                  )}
                </div>
                <div className="text-slate-200 line-clamp-2">{tick.stepLabel}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Compact Telemetry Grid */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={onOpenAgents}
          className="p-1.5 bg-void border border-white/10 hover:border-amber-400/40 rounded text-left cursor-pointer"
        >
          <div className="text-[9px] font-mono text-slate-400 uppercase">Agents</div>
          <div className="text-xs font-mono font-bold text-amber-300">
            {stats.runningAgents}/{stats.totalAgents}
          </div>
        </button>
        <button
          type="button"
          onClick={onOpenViewDeliverable}
          className="p-1.5 bg-void border border-white/10 hover:border-emerald-400/40 rounded text-left cursor-pointer"
        >
          <div className="text-[9px] font-mono text-slate-400 uppercase">Deliv.</div>
          <div className="text-xs font-mono font-bold text-emerald-300">
            {stats.deliverablesCount}
          </div>
        </button>
      </div>

      {/* Action Buttons: Prompting + View Deliverable + Auditory TL;DR */}
      <div className="space-y-1.5 pt-0.5">
        <button
          type="button"
          onClick={() => setPromptOpen((v) => !v)}
          className="w-full py-1.5 px-2 bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/45 text-amber-100 text-[11px] font-medium rounded-md flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <MessageSquare className="w-3.5 h-3.5 shrink-0 text-amber-300" />
          <span className="truncate">Prompting</span>
        </button>

        <button
          type="button"
          onClick={onOpenChat}
          className="w-full py-1.5 px-2 bg-void hover:bg-white/5 border border-white/15 hover:border-amber-400/40 text-slate-200 text-[11px] font-medium rounded-md flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <Bot className="w-3.5 h-3.5 shrink-0 text-sky-300" />
          <span className="truncate">Brain Chat</span>
        </button>

        <button
          type="button"
          onClick={onOpenViewDeliverable}
          className="w-full py-1.5 px-2 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/35 text-emerald-200 text-[11px] font-medium rounded-md flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">View Deliverable</span>
        </button>

        <button
          type="button"
          onClick={() => {
            ensureAudioUnlocked();
            if (isSpeaking) stopSpeechPlayback();
            else triggerAuditoryTldr('agent-task');
          }}
          disabled={isGeneratingTldr}
          title="Auditory TL;DR of agent & task completion status"
          className="w-full py-1.5 px-2 bg-void hover:bg-sky-500/15 border border-white/15 hover:border-sky-400/50 text-sky-200 text-[11px] font-medium rounded-md flex items-center gap-1.5 cursor-pointer disabled:opacity-40 transition-colors"
        >
          {isGeneratingTldr ? (
            <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
          ) : (
            <Volume2 className="w-3.5 h-3.5 shrink-0 text-sky-300" />
          )}
          <span className="truncate">
            {isSpeaking ? 'Stop Audio' : 'Auditory TL;DR'}
          </span>
        </button>
      </div>

      {/* Inline Quick Prompt + A2UI Manifest Popover */}
      {promptOpen && (
        <form
          onSubmit={handleQuickPromptSubmit}
          className="p-2 bg-void border border-amber-400/45 rounded-md space-y-1.5 animate-fade-in"
        >
          <div className="flex items-center justify-between text-[10px] font-mono text-amber-300">
            <span>QUICK PROMPT</span>
            <button
              type="button"
              onClick={() => setPromptOpen(false)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
          <textarea
            rows={2}
            value={promptDraft}
            onChange={(e) => setPromptDraft(e.target.value)}
            placeholder="Prompt A.D.A.M. or spawn A2UI..."
            className="w-full bg-charcoal border border-white/15 rounded px-2 py-1 text-[11px] text-parchment focus:border-amber-400/60 focus:outline-none resize-none"
          />
          <div className="flex items-center gap-1">
            <button
              type="submit"
              disabled={isThinking || !promptDraft.trim()}
              className="flex-1 py-1 bg-amber-400/20 border border-amber-400/50 text-amber-100 text-[10px] font-mono uppercase rounded flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <Send className="w-3 h-3" /> Speak
            </button>
            <button
              type="button"
              disabled={!promptDraft.trim()}
              onClick={() => {
                const clean = promptDraft.trim();
                if (!clean) return;
                setPromptDraft('');
                setPromptOpen(false);
                manifestA2uiFromPrompt(clean);
              }}
              title="Compile prompt into an interactive A2UI surface by the Rift"
              className="px-2 py-1 bg-sky-500/20 border border-sky-400/50 text-sky-100 text-[10px] font-mono uppercase rounded cursor-pointer disabled:opacity-40"
            >
              A2UI
            </button>
          </div>
        </form>
      )}
    </aside>
  );
};

/**
 * Compact mobile/tablet strip for screens below `lg` so both side-rail capabilities
 * remain one tap away without taking horizontal canvas width.
 */
export const MobileTelemetryStrip: React.FC<{
  archive: Archive;
  onUpdateArchive: (next: Archive) => void;
  onOpenViewDeliverable: () => void;
  onOpenChat: () => void;
}> = ({ archive, onUpdateArchive, onOpenViewDeliverable, onOpenChat }) => {
  const {
    intakeStatus,
    setIntakeStatus,
    recordSystemEvent,
    triggerAuditoryTldr,
    isGeneratingTldr,
    ensureAudioUnlocked,
  } = useAdamRiftSession();
  const localRef = useRef<HTMLInputElement | null>(null);

  const doneTasks = (archive.workItems || []).filter((w) => w.status === 'Done').length;
  const totalTasks = (archive.workItems || []).length;
  const docsCount = (archive.sourceDocuments || []).length;

  const onLocal = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setIntakeStatus({ state: 'reading', message: `Reading ${files.length} file(s)...`, lastUploadedNames: [] });
    try {
      const extracted = await extractFilesFromLocalList(files);
      if (extracted.length > 0) {
        const updated = await organizeChats(extracted, archive, []);
        onUpdateArchive(updated);
        const names = extracted.map((f) => f.name);
        setIntakeStatus({ state: 'ready', message: `Ingested ${extracted.length}`, lastUploadedNames: names });
        recordSystemEvent('upload', `Uploaded ${names.join(', ')}`);
      }
    } catch (err: any) {
      setIntakeStatus({ state: 'error', message: err?.message || 'Upload failed', lastUploadedNames: [] });
    }
  };

  const onMobileDrive = async () => {
    setIntakeStatus({ state: 'drive-auth', message: 'Connecting Drive...', lastUploadedNames: [] });
    try {
      const downloaded = await pickAndDownloadDriveFiles((msg) =>
        setIntakeStatus((prev) => ({ ...prev, state: 'reading', message: msg }))
      );
      if (downloaded && downloaded.length > 0) {
        const updated = await organizeChats(downloaded, archive, []);
        onUpdateArchive(updated);
        const names = downloaded.map((f) => f.name);
        setIntakeStatus({ state: 'ready', message: `Drive synced ${downloaded.length}`, lastUploadedNames: names });
        recordSystemEvent('upload', `Drive uploaded ${names.join(', ')}`);
      } else {
        setIntakeStatus((prev) => ({ ...prev, state: 'idle', message: 'Drive closed' }));
      }
    } catch (err: any) {
      setIntakeStatus({ state: 'error', message: err?.message || 'Drive upload failed', lastUploadedNames: [] });
    }
  };

  return (
    <div className="flex lg:hidden flex-wrap items-center justify-between gap-2 px-3 py-2 mb-3 bg-charcoal border border-white/15 rounded-lg text-[11px]">
      <input ref={localRef} type="file" multiple onChange={(e) => onLocal(e.target.files)} className="hidden" />
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="font-mono text-sky-300">Docs:{docsCount}</span>
        <button
          type="button"
          onClick={onMobileDrive}
          className="px-2 py-1 bg-void border border-sky-400/35 rounded text-sky-200 cursor-pointer"
        >
          Drive
        </button>
        <button
          type="button"
          onClick={() => localRef.current?.click()}
          className="px-2 py-1 bg-void border border-white/15 rounded text-amber-200 cursor-pointer"
        >
          Local
        </button>
        <button
          type="button"
          onClick={() => {
            ensureAudioUnlocked();
            triggerAuditoryTldr('uploaded');
          }}
          disabled={isGeneratingTldr}
          className="px-2 py-1 bg-void border border-emerald-500/35 rounded text-emerald-200 cursor-pointer"
        >
          Audio TL;DR
        </button>
      </div>
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="font-mono text-emerald-300">Tasks:{doneTasks}/{totalTasks}</span>
        <button
          type="button"
          onClick={onOpenChat}
          className="px-2 py-1 bg-amber-400/15 border border-amber-400/45 rounded text-amber-100 cursor-pointer"
        >
          Prompt/Chat
        </button>
        <button
          type="button"
          onClick={onOpenViewDeliverable}
          className="px-2 py-1 bg-void border border-white/15 rounded text-emerald-200 cursor-pointer"
        >
          Deliverable
        </button>
      </div>
    </div>
  );
};
