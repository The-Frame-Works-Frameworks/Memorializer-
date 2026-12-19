import React, { useEffect, useRef, useState } from 'react';
import {
  Captions,
  ChevronDown,
  ChevronUp,
  Minimize2,
  Play,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAdamRiftSession } from '../hooks/useAdamRiftSession';

type CaptionMode = 'pill' | 'live' | 'history';

export const FloatingAdamCaptions: React.FC = () => {
  const {
    messages,
    latestAdamMessage,
    isThinking,
    isSpeaking,
    voiceEnabled,
    setVoiceEnabled,
    activeSentiment,
    spokenPreviewWord,
    errorMsg,
    ensureAudioUnlocked,
    stopSpeechPlayback,
    speakResponse,
    awakenGreeting,
    isListening,
    liveUserTranscript,
    liveSpeculativeRaces,
  } = useAdamRiftSession();

  const [mode, setMode] = useState<CaptionMode>('live');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (mode === 'history' && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, mode]);

  const activeRaceList = Object.values(liveSpeculativeRaces || {});
  const latestRaceEvents = activeRaceList[activeRaceList.length - 1] || [];
  const activeBranchRacing = latestRaceEvents.some(
    (e) => e.stage === 'BRANCH_STARTED' || e.stage === 'CRITIC_TIEBREAKER'
  );
  const activeRaceTaskTitle = latestRaceEvents[0]?.taskTitle || '';

  const isTalkingOrActive =
    isSpeaking ||
    isThinking ||
    activeBranchRacing ||
    Boolean(spokenPreviewWord) ||
    Boolean(liveUserTranscript);

  const activeCaptionText = isThinking
    ? 'Thinking across the rift...'
    : activeBranchRacing
    ? `Racing speculative branches on "${activeRaceTaskTitle}"...`
    : latestAdamMessage?.text || 'Quiet — tap play or speak anytime.';

  return (
    <div
      aria-label="A.D.A.M. Closed Captions"
      className={`fixed bottom-16 right-3 sm:bottom-4 sm:right-4 z-40 transition-all duration-300 ${
        mode === 'history'
          ? 'w-[min(92vw,360px)]'
          : mode === 'live'
          ? 'w-[min(86vw,300px)]'
          : 'w-auto'
      } ${
        isTalkingOrActive
          ? 'opacity-95'
          : mode === 'history'
          ? 'opacity-70 hover:opacity-95'
          : 'opacity-15 hover:opacity-90'
      }`}
    >
      {mode === 'pill' && (
        <button
          type="button"
          onClick={() => setMode('live')}
          title="Open A.D.A.M. Closed Captions (CC)"
          aria-label="Open A.D.A.M. Closed Captions"
          className={`h-9 px-3 rounded-full border backdrop-blur-md flex items-center gap-1.5 cursor-pointer transition-colors ${
            isTalkingOrActive
              ? 'bg-void/70 border-amber-400/50 text-amber-200'
              : 'bg-void/15 border-white/8 text-slate-300'
          }`}
        >
          <Captions className="w-3.5 h-3.5" />
          <span className="text-[11px] font-mono">
            {isSpeaking
              ? 'Speaking'
              : activeBranchRacing
              ? 'CC · Racing'
              : isListening
              ? 'CC · Mic'
              : 'CC'}
          </span>
        </button>
      )}

      {mode === 'live' && (
        <div
          className={`rounded-2xl border backdrop-blur-md overflow-hidden transition-colors ${
            isTalkingOrActive
              ? 'bg-void/75 border-amber-400/40 shadow-xl'
              : 'bg-void/15 border-white/8'
          }`}
        >
          <div className="px-2.5 py-1 flex items-center justify-between gap-2 border-b border-white/8">
            <div className="flex items-center gap-1.5 text-[10px] font-mono text-amber-200/90">
              <Captions className="w-3 h-3 text-amber-300" />
              <span>
                {isSpeaking
                  ? 'CC · A.D.A.M.'
                  : activeBranchRacing
                  ? 'CC · Racing'
                  : isThinking
                  ? 'CC · Thinking'
                  : isListening
                  ? 'CC · Listening'
                  : 'CC'}
              </span>
            </div>

            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => {
                  ensureAudioUnlocked();
                  if (isSpeaking) stopSpeechPlayback();
                  else if (latestAdamMessage)
                    speakResponse(
                      latestAdamMessage.text,
                      latestAdamMessage.ttsSentiment || activeSentiment
                    );
                  else awakenGreeting();
                }}
                title={isSpeaking ? 'Stop speech' : 'Play latest caption'}
                aria-label={isSpeaking ? 'Stop speech' : 'Play latest caption'}
                className="p-1 text-amber-300/90 hover:text-amber-100 cursor-pointer"
              >
                {isSpeaking ? (
                  <Square className="w-3 h-3" />
                ) : (
                  <Play className="w-3 h-3" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  ensureAudioUnlocked();
                  setVoiceEnabled((v) => {
                    if (v) stopSpeechPlayback();
                    return !v;
                  });
                }}
                title={voiceEnabled ? 'Mute voice' : 'Unmute voice'}
                aria-label={voiceEnabled ? 'Mute voice' : 'Unmute voice'}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                {voiceEnabled ? (
                  <Volume2 className="w-3 h-3" />
                ) : (
                  <VolumeX className="w-3 h-3" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setMode('history')}
                title="Expand CC transcript history"
                aria-label="Expand CC transcript history"
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <ChevronUp className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setMode('pill')}
                title="Minimize CC to corner pill"
                aria-label="Minimize CC to corner pill"
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <Minimize2 className="w-3 h-3" />
              </button>
            </div>
          </div>

          <div className="px-3 py-2 space-y-1">
            <p className="text-xs text-parchment/95 leading-snug line-clamp-3">
              {activeCaptionText}
            </p>
            {activeBranchRacing && (
              <div className="text-[10px] font-mono text-sky-300 truncate">
                ⚡ {latestRaceEvents.length} speculative branch(es) live
              </div>
            )}
            {isSpeaking && spokenPreviewWord && (
              <div className="text-[10px] font-mono text-amber-300 truncate">
                › {spokenPreviewWord}
              </div>
            )}
            {errorMsg && (
              <div className="text-[10px] font-mono text-rose-400 truncate">
                {errorMsg}
              </div>
            )}
          </div>
        </div>
      )}

      {mode === 'history' && (
        <div className="rounded-2xl border border-white/15 bg-void/75 backdrop-blur-md shadow-2xl overflow-hidden flex flex-col">
          <div className="px-3 py-1.5 border-b border-white/10 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-mono text-amber-200">
              <Captions className="w-3.5 h-3.5 text-amber-300" />
              <span>A.D.A.M. Closed Captions</span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setMode('live')}
                title="Collapse to compact CC"
                aria-label="Collapse to compact CC"
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setMode('pill')}
                title="Minimize CC to corner pill"
                aria-label="Minimize CC to corner pill"
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <Minimize2 className="w-3 h-3" />
              </button>
            </div>
          </div>

          <div
            ref={scrollRef}
            className="p-2.5 space-y-2 max-h-56 overflow-y-auto custom-scrollbar"
          >
            {messages.length === 0 ? (
              <p className="text-[11px] text-slate-400 text-center py-3">
                No captions yet — speak or type below to start.
              </p>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`px-2.5 py-2 rounded-xl border text-xs leading-relaxed ${
                    m.role === 'adam'
                      ? 'bg-void/65 border-amber-400/20 text-parchment'
                      : 'bg-white/5 border-white/10 text-slate-300 ml-5'
                  }`}
                >
                  <div className="text-[9px] font-mono text-slate-400 mb-0.5 flex items-center justify-between">
                    <span>{m.role === 'adam' ? 'A.D.A.M.' : 'YOU'}</span>
                    <span>
                      {new Date(m.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <div>{m.text}</div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
