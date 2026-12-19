import React, { useState, useRef, useEffect } from 'react';
import type { Archive, BrainEntity, GeneratedImageItem, SourceDocument } from '../types';
import {
  generateOrEditImage,
  transcribeAudioBase64,
} from '../services/geminiService';
import { enrichCrossReferences } from '../services/secondBrainService';
import { XMarkIcon, RocketIcon, DownloadIcon, PlusIcon } from './Icons';

interface MultimodalStudioModalProps {
  archive: Archive;
  initialTab?: 'live' | 'image' | 'transcribe';
  onUpdateArchive: (updated: Archive) => void;
  onClose: () => void;
}

const float32ToPcm16Base64 = (float32: Float32Array): string => {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
};

export const MultimodalStudioModal: React.FC<MultimodalStudioModalProps> = ({
  archive,
  initialTab = 'live',
  onUpdateArchive,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'live' | 'image' | 'transcribe'>(
    initialTab
  );

  // ================= 1. LIVE VOICE CONVERSATION (gemini-3.8-live) =================
  const [isLiveConnected, setIsLiveConnected] = useState(false);
  const [liveStatus, setLiveStatus] = useState<string>('Ready to start real-time voice session');
  const [liveTranscripts, setLiveTranscripts] = useState<
    { speaker: 'You' | 'A.D.A.M.S BRAIN'; text: string }[]
  >([]);
  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const nextStartTimeRef = useRef<number>(0);

  const stopLiveSession = () => {
    try {
      wsRef.current?.close();
    } catch {}
    wsRef.current = null;
    try {
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    } catch {}
    mediaStreamRef.current = null;
    try {
      inputCtxRef.current?.close();
    } catch {}
    inputCtxRef.current = null;
    try {
      outputCtxRef.current?.close();
    } catch {}
    outputCtxRef.current = null;
    nextStartTimeRef.current = 0;
    setIsLiveConnected(false);
    setLiveStatus('Voice session ended.');
  };

  useEffect(() => {
    return () => {
      stopLiveSession();
    };
  }, []);

  const schedulePcm24kPlayback = (base64Pcm: string) => {
    const outCtx = outputCtxRef.current;
    if (!outCtx) return;

    const binary = atob(base64Pcm);
    const byteLength = binary.length;
    const int16 = new Int16Array(Math.floor(byteLength / 2));
    for (let i = 0; i < int16.length; i++) {
      const low = binary.charCodeAt(i * 2);
      const high = binary.charCodeAt(i * 2 + 1);
      int16[i] = (high << 8) | low;
    }

    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) {
      float32[i] = int16[i] / 32768;
    }

    const audioBuffer = outCtx.createBuffer(1, float32.length, 24000);
    audioBuffer.getChannelData(0).set(float32);

    const source = outCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(outCtx.destination);

    const now = outCtx.currentTime;
    const startAt = Math.max(now, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + audioBuffer.duration;
  };

  const startLiveSession = async () => {
    try {
      setLiveStatus('Connecting to Gemini 3.8 Live...');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/live`);
      wsRef.current = ws;

      ws.onopen = () => {
        setIsLiveConnected(true);
        setLiveStatus('Connected to gemini-3.8-live — Speak freely!');

        // Send brief context primer
        const topEntities = (archive.entities || [])
          .slice(0, 25)
          .map((e) => `${e.name} (${e.type}, ${e.status}): ${e.summary}`)
          .join('\n');
        if (topEntities) {
          ws.send(
            JSON.stringify({
              text: `Context of the user's A.D.A.M.S BRAIN entities:\n${topEntities}`,
            })
          );
        }

        const source = inputCtx.createMediaStreamSource(stream);
        const processor = inputCtx.createScriptProcessor(4096, 1, 1);
        source.connect(processor);
        processor.connect(inputCtx.destination);

        processor.onaudioprocess = (e) => {
          if (ws.readyState === WebSocket.OPEN) {
            const base64Audio = float32ToPcm16Base64(
              e.inputBuffer.getChannelData(0)
            );
            ws.send(JSON.stringify({ audio: base64Audio }));
          }
        };
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.audio) {
            schedulePcm24kPlayback(msg.audio);
          }
          if (msg.interrupted && outputCtxRef.current) {
            nextStartTimeRef.current = outputCtxRef.current.currentTime;
          }
          if (msg.inputTranscript) {
            setLiveTranscripts((prev) => [
              ...prev,
              { speaker: 'You', text: msg.inputTranscript },
            ]);
          }
          if (msg.outputTranscript) {
            setLiveTranscripts((prev) => [
              ...prev,
              { speaker: 'A.D.A.M.S BRAIN', text: msg.outputTranscript },
            ]);
          }
          if (msg.error) {
            setLiveStatus(`Live error: ${msg.error}`);
          }
        } catch {}
      };

      ws.onclose = () => {
        setIsLiveConnected(false);
        setLiveStatus('Voice session disconnected.');
      };
    } catch (err: any) {
      setLiveStatus(`Could not start microphone or Live session: ${err.message}`);
    }
  };

  // ================= 2. IMAGE STUDIO (gemini-nano-banana-2.1) =================
  const [imagePrompt, setImagePrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState('1:1');
  const [imageSize, setImageSize] = useState('1K');
  const [sourceImageBase64, setSourceImageBase64] = useState<string | null>(null);
  const [sourceImageMime, setSourceImageMime] = useState<string>('image/png');
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [latestImage, setLatestImage] = useState<GeneratedImageItem | null>(
    archive.generatedImages?.[0] || null
  );

  const handleUploadEditSourceImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSourceImageMime(file.type || 'image/png');
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const base64 = result.split(',')[1];
      if (base64) setSourceImageBase64(base64);
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateImage = async () => {
    if (!imagePrompt.trim()) return;
    setIsGeneratingImage(true);
    setImageError(null);
    try {
      const res = await generateOrEditImage({
        prompt: imagePrompt.trim(),
        aspectRatio,
        imageSize,
        base64ImageData: sourceImageBase64 || undefined,
        mimeType: sourceImageMime,
      });

      const newItem: GeneratedImageItem = {
        id: `img-${Date.now()}`,
        prompt: imagePrompt.trim(),
        imageUrl: res.imageUrl,
        aspectRatio,
        imageSize,
        createdAt: new Date().toISOString(),
      };
      setLatestImage(newItem);
      onUpdateArchive({
        ...archive,
        generatedImages: [newItem, ...(archive.generatedImages || [])],
      });
    } catch (err: any) {
      setImageError(err.message || 'Failed to generate image.');
    } finally {
      setIsGeneratingImage(false);
    }
  };

  // ================= 3. AUDIO TRANSCRIPTION (gemini-3.5-transcribe) =================
  const [isRecordingNote, setIsRecordingNote] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcribedText, setTranscribedText] = useState('');
  const [noteTitle, setNoteTitle] = useState('');
  const [transcribeStatus, setTranscribeStatus] = useState<string | null>(null);
  const noteRecorderRef = useRef<MediaRecorder | null>(null);

  const handleToggleNoteRecord = async () => {
    if (isRecordingNote && noteRecorderRef.current) {
      noteRecorderRef.current.stop();
      setIsRecordingNote(false);
      return;
    }
    try {
      setTranscribeStatus(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        await transcribeBlob(blob);
      };
      recorder.start();
      noteRecorderRef.current = recorder;
      setIsRecordingNote(true);
    } catch (err: any) {
      setTranscribeStatus(`Microphone error: ${err.message}`);
    }
  };

  const transcribeBlob = async (blob: Blob) => {
    setIsTranscribing(true);
    setTranscribeStatus('Transcribing audio with gemini-3.5-transcribe...');
    const reader = new FileReader();
    reader.onloadend = async () => {
      try {
        const base64 = String(reader.result || '').split(',')[1];
        const text = await transcribeAudioBase64(
          base64,
          blob.type || 'audio/webm'
        );
        setTranscribedText((prev) => (prev ? `${prev}\n\n${text}` : text));
        setTranscribeStatus('Transcription complete.');
      } catch (e: any) {
        setTranscribeStatus(`Error: ${e.message}`);
      } finally {
        setIsTranscribing(false);
      }
    };
    reader.readAsDataURL(blob);
  };

  const handleUploadAudioFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!noteTitle) setNoteTitle(file.name.replace(/\.[^.]+$/, ''));
    await transcribeBlob(file);
  };

  const handleSaveTranscriptToBrain = () => {
    if (!transcribedText.trim()) return;
    const today = new Date().toISOString().slice(0, 10);
    const docName = `${(noteTitle || `Voice-Memo-${Date.now()}`).trim()}.txt`;
    const newDoc: SourceDocument = {
      id: `doc-voice-${Date.now()}`,
      name: docName,
      content: transcribedText.trim(),
      ingestedAt: new Date().toISOString(),
      origin: 'voice',
    };
    const newSnippetId = `snip-voice-${Date.now()}`;
    const newEntity: BrainEntity = {
      id: `ent-voice-${Date.now()}`,
      name: noteTitle.trim() || `Voice Transcript (${today})`,
      type: 'Insight',
      summary: transcribedText.trim().slice(0, 320),
      status: 'in progress',
      firstSeen: today,
      lastSeen: today,
      sourceFiles: [docName],
      sourceSnippetIds: [newSnippetId],
      components: [],
      invariants: [],
      versions: [
        {
          version: 'v1.0',
          date: today,
          summary: 'Transcribed via gemini-3.5-transcribe',
          changes: [transcribedText.trim().slice(0, 200)],
          sourceFile: docName,
        },
      ],
    };

    const nextArchive = enrichCrossReferences({
      ...archive,
      globalInventory: [
        {
          id: newSnippetId,
          sourceFile: docName,
          snippet: transcribedText.trim(),
          category: 'insight',
          timestamp: today,
        },
        ...archive.globalInventory,
      ],
      entities: [newEntity, ...(archive.entities || [])],
      sourceDocuments: [newDoc, ...(archive.sourceDocuments || [])],
    });
    onUpdateArchive(nextArchive);
    setTranscribeStatus('Saved full transcript document & entity into your A.D.A.M.S BRAIN!');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] bg-void border border-gold/40 rounded-sm shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b border-white/10 bg-charcoal/80 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-gold">
              Multimodal AI Suite
            </span>
            <h2 className="text-2xl font-display text-parchment uppercase tracking-wide mt-0.5">
              Live Voice, Image Studio & Audio Transcription
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-parchment cursor-pointer"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        {/* Studio Tabs */}
        <div className="flex border-b border-white/10 bg-void px-5 gap-2 pt-3">
          <button
            onClick={() => setActiveTab('live')}
            className={`px-4 py-2 text-xs font-mono uppercase tracking-widest border-b-2 transition-all cursor-pointer ${
              activeTab === 'live'
                ? 'border-gold text-gold bg-gold/10'
                : 'border-transparent text-slate-400 hover:text-parchment'
            }`}
          >
            1. Voice Conversation (gemini-3.8-live)
          </button>
          <button
            onClick={() => setActiveTab('image')}
            className={`px-4 py-2 text-xs font-mono uppercase tracking-widest border-b-2 transition-all cursor-pointer ${
              activeTab === 'image'
                ? 'border-gold text-gold bg-gold/10'
                : 'border-transparent text-slate-400 hover:text-parchment'
            }`}
          >
            2. Create & Edit Images (gemini-nano-banana-2.1)
          </button>
          <button
            onClick={() => setActiveTab('transcribe')}
            className={`px-4 py-2 text-xs font-mono uppercase tracking-widest border-b-2 transition-all cursor-pointer ${
              activeTab === 'transcribe'
                ? 'border-gold text-gold bg-gold/10'
                : 'border-transparent text-slate-400 hover:text-parchment'
            }`}
          >
            3. Transcribe Audio (gemini-3.5-transcribe)
          </button>
        </div>

        <div className="flex-grow overflow-y-auto p-6 custom-scrollbar">
          {/* TAB 1: LIVE API VOICE CONVERSATION */}
          {activeTab === 'live' && (
            <div className="space-y-6">
              <div className="p-6 bg-charcoal/60 border border-gold/30 rounded-sm text-center space-y-4">
                <div className="text-xs font-mono uppercase tracking-widest text-gold">
                  Real-Time Bidirectional Voice Session • gemini-3.8-live
                </div>
                <p className="text-xs font-mono text-slate-300 max-w-xl mx-auto">
                  Talk directly with your A.D.A.M.S BRAIN in real time. Audio is captured at 16kHz PCM and played back seamlessly at 24kHz.
                </p>
                <div className="py-2">
                  {!isLiveConnected ? (
                    <button
                      onClick={startLiveSession}
                      className="px-8 py-3.5 bg-gold/20 border border-gold text-gold hover:bg-gold/30 text-xs font-mono uppercase tracking-widest rounded-sm cursor-pointer"
                    >
                      Start Live Voice Conversation
                    </button>
                  ) : (
                    <button
                      onClick={stopLiveSession}
                      className="px-8 py-3.5 bg-red-900/40 border border-red-500 text-red-300 hover:bg-red-900/60 text-xs font-mono uppercase tracking-widest rounded-sm cursor-pointer"
                    >
                      End Voice Session
                    </button>
                  )}
                </div>
                <div className="text-[11px] font-mono text-slate-400">
                  Status: <span className="text-parchment">{liveStatus}</span>
                </div>
              </div>

              {liveTranscripts.length > 0 && (
                <div className="p-4 bg-charcoal/40 border border-white/10 rounded-sm space-y-2 max-h-60 overflow-y-auto">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-gold mb-2">
                    Live Session Transcript
                  </div>
                  {liveTranscripts.map((t, i) => (
                    <div key={i} className="text-xs font-mono">
                      <span className="text-gold">{t.speaker}: </span>
                      <span className="text-slate-200">{t.text}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: IMAGE CREATION & EDITING (gemini-nano-banana-2.1) */}
          {activeTab === 'image' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <div>
                    <label className="block text-[10px] font-mono uppercase tracking-widest text-gold mb-1.5">
                      Image Creation or Edit Prompt (gemini-nano-banana-2.1)
                    </label>
                    <textarea
                      value={imagePrompt}
                      onChange={(e) => setImagePrompt(e.target.value)}
                      placeholder="Describe the architectural blueprint, diagram, or concept visual to generate or edit..."
                      className="w-full h-28 bg-charcoal border border-gold/30 rounded-sm p-3 text-xs font-mono text-parchment focus:outline-none focus:border-gold"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                        Aspect Ratio
                      </label>
                      <select
                        value={aspectRatio}
                        onChange={(e) => setAspectRatio(e.target.value)}
                        className="w-full bg-charcoal border border-white/15 rounded-sm px-3 py-2 text-xs font-mono text-parchment"
                      >
                        {['1:1', '16:9', '9:16', '4:3', '3:4', '4:1', '1:4'].map(
                          (r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          )
                        )}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                        Resolution
                      </label>
                      <select
                        value={imageSize}
                        onChange={(e) => setImageSize(e.target.value)}
                        className="w-full bg-charcoal border border-white/15 rounded-sm px-3 py-2 text-xs font-mono text-parchment"
                      >
                        {['1K', '2K', '4K'].map((sz) => (
                          <option key={sz} value={sz}>
                            {sz}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="p-3 bg-charcoal/50 border border-white/10 rounded-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400">
                        Optional Reference Image to Edit
                      </span>
                      {sourceImageBase64 && (
                        <button
                          onClick={() => setSourceImageBase64(null)}
                          className="text-[10px] font-mono text-red-400 hover:underline"
                        >
                          Clear Image
                        </button>
                      )}
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleUploadEditSourceImage}
                      className="mt-2 text-xs font-mono text-slate-400"
                    />
                  </div>

                  <button
                    onClick={handleGenerateImage}
                    disabled={isGeneratingImage || !imagePrompt.trim()}
                    className="w-full py-3 bg-gold/20 border border-gold text-gold hover:bg-gold/30 disabled:opacity-50 text-xs font-mono uppercase tracking-widest rounded-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RocketIcon className="w-4 h-4" />
                    {isGeneratingImage
                      ? 'Rendering with gemini-nano-banana-2.1...'
                      : sourceImageBase64
                      ? 'Edit Image with gemini-nano-banana-2.1'
                      : 'Generate Image with gemini-nano-banana-2.1'}
                  </button>

                  {imageError && (
                    <div className="p-3 bg-red-950/40 border border-red-700/50 text-red-300 text-xs font-mono rounded-sm">
                      {imageError}
                    </div>
                  )}
                </div>

                <div className="bg-charcoal/50 border border-white/10 rounded-sm p-4 flex flex-col items-center justify-center min-h-[280px]">
                  {latestImage ? (
                    <div className="w-full space-y-3">
                      <img
                        src={latestImage.imageUrl}
                        alt={latestImage.prompt}
                        className="w-full max-h-80 object-contain rounded-sm border border-gold/30"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-mono text-slate-300 truncate">
                          {latestImage.prompt}
                        </p>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() => {
                              const raw = latestImage.imageUrl.split(',')[1];
                              if (raw) {
                                setSourceImageBase64(raw);
                                setSourceImageMime('image/png');
                              }
                            }}
                            className="px-2.5 py-1 text-[10px] font-mono uppercase border border-gold/40 text-gold rounded-sm cursor-pointer"
                          >
                            Edit This
                          </button>
                          <a
                            href={latestImage.imageUrl}
                            download={`second-brain-${latestImage.id}.png`}
                            className="px-2.5 py-1 text-[10px] font-mono uppercase bg-gold/15 border border-gold text-gold rounded-sm flex items-center gap-1"
                          >
                            <DownloadIcon className="w-3 h-3" /> Save
                          </a>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs font-mono text-slate-500 text-center">
                      Generated or edited images will appear here and save to your A.D.A.M.S BRAIN.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: AUDIO TRANSCRIPTION (gemini-3.5-transcribe) */}
          {activeTab === 'transcribe' && (
            <div className="space-y-5">
              <div className="p-4 bg-charcoal/60 border border-gold/25 rounded-sm flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-mono uppercase tracking-widest text-gold">
                    Voice Memo & Phone Audio Transcriber (gemini-3.5-transcribe)
                  </div>
                  <p className="text-xs font-mono text-slate-400 mt-1">
                    Record from your microphone or upload audio files from your phone/device to transcribe directly into your A.D.A.M.S BRAIN.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    onClick={handleToggleNoteRecord}
                    disabled={isTranscribing}
                    className={`px-4 py-2 text-xs font-mono uppercase tracking-widest rounded-sm border cursor-pointer ${
                      isRecordingNote
                        ? 'bg-red-900/50 border-red-500 text-red-200'
                        : 'bg-gold/20 border-gold text-gold hover:bg-gold/30'
                    }`}
                  >
                    {isRecordingNote ? 'Stop & Transcribe' : 'Record Microphone'}
                  </button>
                  <label className="px-4 py-2 text-xs font-mono uppercase tracking-widest rounded-sm border border-white/20 bg-charcoal text-parchment hover:border-gold/40 cursor-pointer">
                    Upload Audio File
                    <input
                      type="file"
                      accept="audio/*"
                      onChange={handleUploadAudioFile}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {transcribeStatus && (
                <div className="text-xs font-mono text-gold px-3 py-2 bg-gold/10 border border-gold/30 rounded-sm">
                  {transcribeStatus}
                </div>
              )}

              <div>
                <label className="block text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                  Transcript Title
                </label>
                <input
                  type="text"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="e.g., Voice Memo — Architecture & Product Roadmap"
                  className="w-full bg-charcoal border border-white/15 rounded-sm px-3 py-2 text-xs font-mono text-parchment mb-3"
                />
                <label className="block text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                  Transcribed Text
                </label>
                <textarea
                  value={transcribedText}
                  onChange={(e) => setTranscribedText(e.target.value)}
                  placeholder="Transcribed audio will appear here..."
                  className="w-full h-44 bg-charcoal border border-white/15 rounded-sm p-3 text-xs font-mono text-parchment"
                />
              </div>

              <div className="flex justify-end">
                <button
                  onClick={handleSaveTranscriptToBrain}
                  disabled={!transcribedText.trim()}
                  className="px-6 py-2.5 bg-gold/20 border border-gold text-gold hover:bg-gold/30 disabled:opacity-50 text-xs font-mono uppercase tracking-widest rounded-sm flex items-center gap-2 cursor-pointer"
                >
                  <PlusIcon className="w-4 h-4" /> Save Full Transcript & Entity to A.D.A.M.S BRAIN
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
