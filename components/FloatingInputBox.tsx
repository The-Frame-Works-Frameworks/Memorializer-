import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  Minus,
  Paperclip,
  Send,
  GripHorizontal,
  Loader2,
  FolderPlus,
  FilePlus2,
  Sparkles,
  AudioLines,
  Mic,
  MicOff,
} from 'lucide-react';
import { ThreeHalosMark } from './ThreeHalosMark';
import { useAdamRiftSession } from '../hooks/useAdamRiftSession';

export type FloatingInputMode = 'ask' | 'project' | 'note' | 'adam';

interface FloatingInputBoxProps {
  onAskOrManifest: (query: string) => Promise<void> | void;
  onCreateProject: (params: { title: string; summary: string; firstStep?: string }) => void;
  onSaveQuickNote: (params: { title: string; text: string }) => void;
  onSpeakToAdam: (message: string) => Promise<void> | void;
  onUploadFiles: (files: FileList) => Promise<void> | void;
  isBusy?: boolean;
}

type WidgetState = 'reduced' | 'compact' | 'expanded';

const DEFAULT_MARGIN = 16;

export const FloatingInputBox: React.FC<FloatingInputBoxProps> = ({
  onAskOrManifest,
  onCreateProject,
  onSaveQuickNote,
  onSpeakToAdam,
  onUploadFiles,
  isBusy = false,
}) => {
  const [widgetState, setWidgetState] = useState<WidgetState>('reduced');
  const [mode, setMode] = useState<FloatingInputMode>('adam');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [firstStep, setFirstStep] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const {
    manifestA2uiFromPrompt,
    isGeneratingA2ui,
    isListening,
    toggleVoiceListening,
  } = useAdamRiftSession();

  // Moveable fixed viewport coordinates (anchored cleanly at bottom-left corner on startup)
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    if (typeof window === 'undefined') return { x: 184, y: 600 };
    const startX = window.innerWidth >= 1024 ? 184 : DEFAULT_MARGIN;
    return { x: startX, y: Math.max(84, window.innerHeight - 68) };
  });

  const panelRef = useRef<HTMLDivElement | null>(null);
  const dragMetaRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    moved: false,
  });

  const clampPosition = useCallback((nextX: number, nextY: number) => {
    if (typeof window === 'undefined') return { x: nextX, y: nextY };
    const elWidth = panelRef.current?.offsetWidth || 56;
    const elHeight = panelRef.current?.offsetHeight || 48;
    const maxX = Math.max(8, window.innerWidth - elWidth - 8);
    const maxY = Math.max(8, window.innerHeight - elHeight - 8);
    return {
      x: Math.min(maxX, Math.max(8, nextX)),
      y: Math.min(maxY, Math.max(8, nextY)),
    };
  }, []);

  // Re-clamp when state size changes or viewport resizes
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      setPos((prev) => clampPosition(prev.x, prev.y));
    });
    const onResize = () => setPos((prev) => clampPosition(prev.x, prev.y));
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
    };
  }, [widgetState, clampPosition]);

  const startDrag = (e: React.PointerEvent) => {
    dragMetaRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
      moved: false,
    };

    const handleMove = (ev: PointerEvent) => {
      if (!dragMetaRef.current.active) return;
      const dx = ev.clientX - dragMetaRef.current.startX;
      const dy = ev.clientY - dragMetaRef.current.startY;
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
        dragMetaRef.current.moved = true;
      }
      if (dragMetaRef.current.moved) {
        setPos(
          clampPosition(
            dragMetaRef.current.origX + dx,
            dragMetaRef.current.origY + dy
          )
        );
      }
    };

    const handleUp = () => {
      dragMetaRef.current.active = false;
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanText = text.trim();
    const cleanTitle = title.trim();
    if ((!cleanText && !cleanTitle) || submitting || isBusy) return;

    setSubmitting(true);
    setFeedback(null);
    try {
      if (mode === 'project') {
        const projTitle =
          cleanTitle ||
          cleanText
            .split('\n')[0]
            .replace(/^[#*\-\s]+/, '')
            .slice(0, 54) ||
          'Untitled Project';
        onCreateProject({
          title: projTitle,
          summary: cleanText || `Active project: ${projTitle}`,
          firstStep: firstStep.trim() || undefined,
        });
        setFeedback(`Project "${projTitle}" added to workspace.`);
      } else if (mode === 'note') {
        onSaveQuickNote({
          title: cleanTitle,
          text: cleanText || cleanTitle,
        });
        setFeedback('Saved into Documents & Brain.');
      } else if (mode === 'adam') {
        await onSpeakToAdam(cleanText || cleanTitle);
        setFeedback('Sent to A.D.A.M.');
      } else {
        await onAskOrManifest(cleanText || cleanTitle);
      }
      setTitle('');
      setText('');
      setFirstStep('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFilePicked = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await onUploadFiles(files);
      setFeedback(`Imported ${files.length} file(s).`);
    } catch (err: any) {
      setFeedback(err?.message || 'Import failed.');
    } finally {
      setSubmitting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div
      ref={panelRef}
      style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
      className="fixed z-40 select-none"
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        onChange={(e) => handleFilePicked(e.target.files)}
        className="hidden"
      />

      {widgetState === 'reduced' && (
        <button
          type="button"
          onPointerDown={startDrag}
          onClick={() => {
            if (!dragMetaRef.current.moved) {
              setWidgetState('compact');
            }
          }}
          title="Input Options & Quick Composer (drag to move, tap to open)"
          aria-label="Open Floating Input Box"
          className={`h-11 px-3.5 rounded-full bg-charcoal/95 border shadow-xl flex items-center gap-2 cursor-grab active:cursor-grabbing touch-none transition-colors ${
            isListening
              ? 'border-sky-400/55 text-parchment hover:border-amber-400/60'
              : 'border-white/20 hover:border-amber-400/60 text-parchment'
          }`}
        >
          <ThreeHalosMark className="w-4 h-4" tone={isListening ? 'cool' : 'warm'} />
          <span className="text-xs font-medium tracking-tight">Input</span>
        </button>
      )}

      {widgetState === 'compact' && (
        <div className="w-[min(92vw,420px)] bg-charcoal border border-white/20 rounded-xl shadow-2xl overflow-hidden">
          {/* Moveable Grip Bar */}
          <div
            onPointerDown={startDrag}
            className="px-3 py-1.5 bg-[#141925] border-b border-white/10 flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing touch-none"
          >
            <div className="flex items-center gap-2 text-[11px] font-mono text-slate-300">
              <GripHorizontal className="w-3.5 h-3.5 text-slate-500" />
              <ThreeHalosMark className="w-3.5 h-3.5" tone="warm" />
              <span>Input</span>
            </div>

            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'project', label: 'Project' },
                  { id: 'ask', label: 'Ask' },
                  { id: 'adam', label: 'A.D.A.M.' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => setMode(m.id)}
                  className={`px-2 py-0.5 text-[10px] font-sans rounded cursor-pointer transition-colors ${
                    mode === m.id
                      ? 'bg-amber-400/15 text-amber-200 border border-amber-400/40'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => setWidgetState('expanded')}
                title="Expand Input"
                aria-label="Expand Input"
                className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => setWidgetState('reduced')}
                title="Reduce to Floating Button"
                aria-label="Reduce to Floating Button"
                className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-2 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Import files"
              aria-label="Attach files"
              className="p-2 text-slate-400 hover:text-amber-300 rounded-md hover:bg-white/5 cursor-pointer shrink-0"
            >
              <Paperclip className="w-4 h-4" />
            </button>
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                mode === 'project'
                  ? 'New project title or next thing to build...'
                  : mode === 'adam'
                  ? 'Speak across the rift to A.D.A.M...'
                  : 'Ask Brain or summon a workspace view...'
              }
              className="flex-1 min-w-0 bg-void border border-white/10 focus:border-amber-400/50 rounded-md px-2.5 py-2 text-xs text-parchment placeholder:text-slate-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={submitting || isBusy || !text.trim()}
              aria-label="Send input"
              className="h-9 px-3 bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/45 text-amber-200 rounded-md disabled:opacity-40 cursor-pointer flex items-center gap-1.5 text-xs font-medium shrink-0"
            >
              {submitting || isBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
            </button>
          </form>

          {feedback && (
            <div className="px-3 pb-2 text-[11px] font-mono text-emerald-300">
              {feedback}
            </div>
          )}
        </div>
      )}

      {widgetState === 'expanded' && (
        <div className="w-[min(92vw,420px)] md:w-[min(31vw,420px)] bg-charcoal border border-white/20 rounded-xl shadow-2xl overflow-hidden">
          <div
            onPointerDown={startDrag}
            className="px-3.5 py-2 bg-[#141925] border-b border-white/10 flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing touch-none"
          >
            <div className="flex items-center gap-2 text-xs font-medium text-parchment">
              <GripHorizontal className="w-4 h-4 text-slate-500" />
              <ThreeHalosMark className="w-4 h-4" tone="warm" />
              <span>Workspace Input</span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => {
                  toggleVoiceListening();
                }}
                title={isListening ? 'Mute Voice Input' : 'Enable Voice Input'}
                aria-label={isListening ? 'Mute Voice Input' : 'Enable Voice Input'}
                className={`p-1.5 rounded cursor-pointer ${
                  isListening
                    ? 'text-sky-300 bg-sky-500/15'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {isListening ? (
                  <Mic className="w-3.5 h-3.5" />
                ) : (
                  <MicOff className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => setWidgetState('compact')}
                title="Collapse to compact bar"
                aria-label="Collapse to compact bar"
                className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <Minimize2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => setWidgetState('reduced')}
                title="Reduce to Floating Button"
                aria-label="Reduce to Floating Button"
                className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-3.5 space-y-3">
            {/* Clean Mode Selector matching flat minimal style */}
            <div className="grid grid-cols-4 gap-1 bg-void p-1 rounded-lg border border-white/10 text-[11px]">
              {(
                [
                  { id: 'project', label: 'Project', Icon: FolderPlus },
                  { id: 'note', label: 'Doc / Note', Icon: FilePlus2 },
                  { id: 'ask', label: 'Ask / Open', Icon: Sparkles },
                  { id: 'adam', label: 'A.D.A.M.', Icon: AudioLines },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMode(id)}
                  className={`py-1.5 px-2 rounded-md flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                    mode === id
                      ? 'bg-amber-400/15 text-amber-200 border border-amber-400/40 font-medium'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            {(mode === 'project' || mode === 'note') && (
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  mode === 'project' ? 'Project name...' : 'Document title (optional)...'
                }
                className="w-full bg-void border border-white/15 focus:border-amber-400/50 rounded-md px-3 py-2 text-xs text-parchment placeholder:text-slate-500 focus:outline-none"
              />
            )}

            <textarea
              rows={4}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                mode === 'project'
                  ? 'Describe the project goal, scope, or messy notes to turn into an actionable project...'
                  : mode === 'note'
                  ? 'Paste raw notes, threads, or specs to ingest into Documents...'
                  : mode === 'adam'
                  ? 'Speak directly to A.D.A.M. across the Rift...'
                  : 'Ask a question or summon any module ("documents", "tree", "agents", "vault")...'
              }
              className="w-full bg-void border border-white/15 focus:border-amber-400/50 rounded-md px-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none resize-y"
            />

            {mode === 'project' && (
              <input
                type="text"
                value={firstStep}
                onChange={(e) => setFirstStep(e.target.value)}
                placeholder="First concrete step or milestone (optional)..."
                className="w-full bg-void border border-white/15 focus:border-amber-400/50 rounded-md px-3 py-2 text-xs text-parchment placeholder:text-slate-500 focus:outline-none"
              />
            )}

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={submitting || isBusy}
                className="px-3 py-2 bg-void hover:bg-white/5 border border-white/15 text-xs text-slate-300 rounded-md flex items-center gap-1.5 cursor-pointer"
              >
                <Paperclip className="w-3.5 h-3.5" />
                Attach Files
              </button>

              <div className="flex items-center gap-1.5">
                {(mode === 'ask' || mode === 'adam') && (
                  <button
                    type="button"
                    disabled={submitting || isGeneratingA2ui || !text.trim()}
                    onClick={async () => {
                      const clean = text.trim();
                      if (!clean) return;
                      setText('');
                      await manifestA2uiFromPrompt(clean);
                    }}
                    title="Manifest dynamic A2UI widget out of the Rift"
                    className="px-2.5 py-2 bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/50 text-sky-200 text-xs font-mono rounded-md disabled:opacity-40 cursor-pointer flex items-center gap-1"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    A2UI
                  </button>
                )}

                <button
                  type="submit"
                  disabled={submitting || isBusy || (!text.trim() && !title.trim())}
                  className="px-4 py-2 bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/50 text-amber-200 text-xs font-medium rounded-md disabled:opacity-40 cursor-pointer flex items-center gap-1.5"
                >
                  {submitting || isBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  {mode === 'project'
                    ? 'Create Project'
                    : mode === 'note'
                    ? 'Save Document'
                    : mode === 'adam'
                    ? 'Send to A.D.A.M.'
                    : 'Submit'}
                </button>
              </div>
            </div>

            {feedback && (
              <div className="px-2.5 py-1.5 bg-emerald-950/40 border border-emerald-500/35 text-[11px] font-mono text-emerald-200 rounded">
                {feedback}
              </div>
            )}
          </form>
        </div>
      )}
    </div>
  );
};
