import React, { useState } from 'react';
import type {
  Archive,
  AppCustomizationConfig,
  CustomDashboardModule,
} from '../types';
import { sendChatMessage, transcribeAudioBase64 } from '../services/geminiService';
import { XMarkIcon, PlusIcon, TrashIcon, RocketIcon } from './Icons';

interface SelfModifyModalProps {
  archive: Archive;
  onUpdateArchive: (updated: Archive) => void;
  onClose: () => void;
}

export const DEFAULT_APP_CONFIG: AppCustomizationConfig = {
  appTitle: 'A.D.A.M.S BRAIN',
  appSubtitle: 'Living A.D.A.M.S BRAIN Knowledge System',
  accentColor: '#d4af37',
  voidColor: '#050508',
  customEntityTypes: [],
  customCategories: [],
  customSystemInstruction:
    'You are a Master A.D.A.M.S BRAIN Architect and Neural Archivist. You transform raw chat exports and documents into a deeply structured, deduplicated living knowledge system of Entities, Components, Invariants, Version Timelines, and Relational Graphs.',
  customCss: '',
  customModules: [],
};

const PRESET_THEMES = [
  { name: 'DaVinci Gold', accent: '#d4af37', voidBg: '#050508' },
  { name: 'Cyber Emerald', accent: '#10b981', voidBg: '#020b08' },
  { name: 'Astral Cyan', accent: '#38bdf8', voidBg: '#030712' },
  { name: 'Crimson Obsidian', accent: '#f43f5e', voidBg: '#090406' },
  { name: 'Royal Violet', accent: '#a855f7', voidBg: '#07040e' },
];

export const SelfModifyModal: React.FC<SelfModifyModalProps> = ({
  archive,
  onUpdateArchive,
  onClose,
}) => {
  const currentConfig: AppCustomizationConfig = {
    ...DEFAULT_APP_CONFIG,
    ...(archive.appConfig || {}),
  };

  const [activeTab, setActiveTab] = useState<'ai' | 'manual' | 'modules'>('ai');
  const [config, setConfig] = useState<AppCustomizationConfig>(currentConfig);

  // AI Architect state
  const [aiPrompt, setAiPrompt] = useState('');
  const [isAiRunning, setIsAiRunning] = useState(false);
  const [aiFeedback, setAiFeedback] = useState<string | null>(null);

  // Audio recording for voice self-modification command
  const [isRecording, setIsRecording] = useState(false);
  const [mediaRecorderRef, setMediaRecorderRef] = useState<MediaRecorder | null>(null);

  // Manual inputs
  const [newEntityType, setNewEntityType] = useState('');
  const [newCategoryTitle, setNewCategoryTitle] = useState('');
  const [newCategoryDesc, setNewCategoryDesc] = useState('');

  // Custom module creator
  const [modTitle, setModTitle] = useState('');
  const [modContent, setModContent] = useState('');
  const [modType, setModType] = useState<'markdown' | 'checklist' | 'metrics'>('markdown');

  const saveConfigAndArchive = (
    nextConfig: AppCustomizationConfig,
    extraCategories?: { title: string; description: string }[]
  ) => {
    setConfig(nextConfig);
    let nextCategories = [...archive.categories];
    if (extraCategories && extraCategories.length > 0) {
      extraCategories.forEach((cat) => {
        if (
          !nextCategories.some(
            (c) => c.title.toLowerCase() === cat.title.toLowerCase()
          )
        ) {
          nextCategories.push({
            id: `cat-custom-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            title: cat.title,
            description: cat.description || 'Custom category',
            manifest: `### ${cat.title}\n${cat.description || ''}`,
            items: [],
            subCategories: [],
          });
        }
      });
    }

    onUpdateArchive({
      ...archive,
      categories: nextCategories,
      appConfig: nextConfig,
    });
  };

  const handleRunAiArchitect = async () => {
    if (!aiPrompt.trim()) return;
    setIsAiRunning(true);
    setAiFeedback(null);
    try {
      const result = await sendChatMessage(
        archive,
        `USER APP MODIFICATION REQUEST: ${aiPrompt}\n\nPlease alter the application configuration, theme, modules, or categories as requested and explain what you changed.`,
        [],
        'gemini-4-argon',
        'You are the Self-Modifying App Architect for A.D.A.M.S BRAIN. Whenever the user asks to change how the app looks, works, categorizes, or displays widgets, set didModifyApp=true and populate the appropriate fields.',
        true
      );

      const updatedConfig: AppCustomizationConfig = {
        ...config,
        appTitle: result.appTitle || config.appTitle,
        appSubtitle: result.appSubtitle || config.appSubtitle,
        accentColor: result.accentColor || config.accentColor,
        voidColor: result.voidColor || config.voidColor,
        customCss:
          result.customCss !== undefined
            ? `${config.customCss}\n${result.customCss}`.trim()
            : config.customCss,
        customEntityTypes: Array.from(
          new Set([
            ...config.customEntityTypes,
            ...(result.customEntityTypesToAdd || []),
          ])
        ),
        customCategories: Array.from(
          new Set([
            ...config.customCategories,
            ...(result.customCategoriesToAdd || []).map((c) => c.title),
          ])
        ),
        customModules: result.customModuleToAdd?.title
          ? [
              {
                id: `mod-${Date.now()}`,
                title: result.customModuleToAdd.title,
                content: result.customModuleToAdd.content || '',
                type: result.customModuleToAdd.type || 'markdown',
                createdBy: 'ai',
              },
              ...config.customModules,
            ]
          : config.customModules,
      };

      saveConfigAndArchive(updatedConfig, result.customCategoriesToAdd);
      setAiFeedback(result.reply);
      setAiPrompt('');
    } catch (err: any) {
      setAiFeedback(`Error: ${err.message || 'Failed to run AI App Architect.'}`);
    } finally {
      setIsAiRunning(false);
    }
  };

  const handleToggleVoiceCommand = async () => {
    if (isRecording && mediaRecorderRef) {
      mediaRecorderRef.stop();
      setIsRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = async () => {
          const base64 = String(reader.result || '').split(',')[1];
          if (base64) {
            setIsAiRunning(true);
            try {
              const text = await transcribeAudioBase64(
                base64,
                 blob.type || 'audio/webm',
                'Transcribe this voice command for modifying the app.'
              );
              setAiPrompt((prev) => (prev ? `${prev} ${text}` : text));
            } catch (e: any) {
              setAiFeedback(`Transcription error: ${e.message}`);
            } finally {
              setIsAiRunning(false);
            }
          }
        };
        reader.readAsDataURL(blob);
      };
      recorder.start();
      setMediaRecorderRef(recorder);
      setIsRecording(true);
    } catch (e: any) {
      setAiFeedback(`Microphone error: ${e.message}`);
    }
  };

  const handleAddCustomModule = () => {
    if (!modTitle.trim()) return;
    const newMod: CustomDashboardModule = {
      id: `mod-${Date.now()}`,
      title: modTitle.trim(),
      content: modContent.trim(),
      type: modType,
      createdBy: 'user',
    };
    const next = {
      ...config,
      customModules: [newMod, ...config.customModules],
    };
    saveConfigAndArchive(next);
    setModTitle('');
    setModContent('');
  };

  const handleDeleteModule = (id: string) => {
    const next = {
      ...config,
      customModules: config.customModules.filter((m) => m.id !== id),
    };
    saveConfigAndArchive(next);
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
        {/* Header */}
        <div className="p-5 border-b border-white/10 bg-charcoal/80 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-gold">
              User & AI Self-Modification Engine
            </span>
            <h2 className="text-2xl font-display text-parchment uppercase tracking-wide mt-0.5">
              Alter & Evolve Application
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-parchment cursor-pointer"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="flex border-b border-white/10 bg-void px-5 gap-2 pt-3">
          <button
            onClick={() => setActiveTab('ai')}
            className={`px-4 py-2 text-xs font-mono uppercase tracking-widest border-b-2 transition-all cursor-pointer ${
              activeTab === 'ai'
                ? 'border-gold text-gold bg-gold/10'
                : 'border-transparent text-slate-400 hover:text-parchment'
            }`}
          >
            1. AI Self-Modification Architect (gemini-4-argon)
          </button>
          <button
            onClick={() => setActiveTab('manual')}
            className={`px-4 py-2 text-xs font-mono uppercase tracking-widest border-b-2 transition-all cursor-pointer ${
              activeTab === 'manual'
                ? 'border-gold text-gold bg-gold/10'
                : 'border-transparent text-slate-400 hover:text-parchment'
            }`}
          >
            2. User Theme, Taxonomy & Rules Editor
          </button>
          <button
            onClick={() => setActiveTab('modules')}
            className={`px-4 py-2 text-xs font-mono uppercase tracking-widest border-b-2 transition-all cursor-pointer ${
              activeTab === 'modules'
                ? 'border-gold text-gold bg-gold/10'
                : 'border-transparent text-slate-400 hover:text-parchment'
            }`}
          >
            3. Custom Dashboard Modules ({config.customModules.length})
          </button>
        </div>

        {/* Body */}
        <div className="flex-grow overflow-y-auto p-6 space-y-6 custom-scrollbar">
          {activeTab === 'ai' && (
            <div className="space-y-5">
              <div className="p-4 bg-charcoal/60 border border-gold/25 rounded-sm">
                <p className="text-xs font-mono text-slate-300 leading-relaxed">
                  Instruct the AI to alter the app itself: change the visual theme, inject custom CSS, add new Entity types or Categories, modify the extraction prompt, or build custom Dashboard widgets/modules.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {[
                    'Add a "Weekly Launch Checklist" module to my Dashboard and add a "Protocol" entity type',
                    'Switch the app theme to Cyber Emerald (#10b981) and rename the header to "Sovereign Cortex"',
                    'Add custom categories for "AI Agents", "Hardware Builds", and "Patent Drafts"',
                  ].map((sample, i) => (
                    <button
                      key={i}
                      onClick={() => setAiPrompt(sample)}
                      className="text-[10px] font-mono px-2.5 py-1 bg-void border border-white/10 hover:border-gold/40 text-slate-300 hover:text-gold rounded-sm text-left cursor-pointer"
                    >
                      "{sample}"
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-[10px] font-mono uppercase tracking-widest text-gold">
                    Describe How You Want the AI to Alter the App
                  </label>
                  <button
                    type="button"
                    onClick={handleToggleVoiceCommand}
                    className={`px-3 py-1 text-[10px] font-mono uppercase tracking-widest rounded-sm border cursor-pointer ${
                      isRecording
                        ? 'bg-red-900/40 border-red-500 text-red-300'
                        : 'bg-charcoal border-white/15 text-slate-300 hover:border-gold/40 hover:text-gold'
                    }`}
                  >
                    {isRecording ? 'Stop Recording (Transcribing...)' : 'Dictate via Mic (gemini-3.5-transcribe)'}
                  </button>
                </div>
                <textarea
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="e.g., Add a custom dashboard module tracking my active LLM APIs, add 'Dataset' as an entity type, and give cards a subtle gold glow..."
                  className="w-full h-32 bg-charcoal border border-gold/30 rounded-sm p-3 text-xs font-mono text-parchment focus:outline-none focus:border-gold"
                />
                <div className="flex justify-end mt-3">
                  <button
                    onClick={handleRunAiArchitect}
                    disabled={isAiRunning || !aiPrompt.trim()}
                    className="px-6 py-2.5 bg-gold/15 border border-gold text-gold hover:bg-gold/25 disabled:opacity-50 text-xs font-mono uppercase tracking-widest rounded-sm flex items-center gap-2 cursor-pointer"
                  >
                    <RocketIcon className="w-4 h-4" />
                    {isAiRunning ? 'AI Altering Application...' : 'Execute AI Self-Modification'}
                  </button>
                </div>
              </div>

              {aiFeedback && (
                <div className="p-4 bg-charcoal border border-gold/30 rounded-sm text-xs font-mono text-slate-200 whitespace-pre-wrap">
                  <div className="text-[10px] uppercase tracking-widest text-gold mb-1">
                    AI Architect Execution Report
                  </div>
                  {aiFeedback}
                </div>
              )}
            </div>
          )}

          {activeTab === 'manual' && (
            <div className="space-y-6">
              {/* Branding & Theme */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                    Application Title
                  </label>
                  <input
                    type="text"
                    value={config.appTitle}
                    onChange={(e) =>
                      setConfig({ ...config, appTitle: e.target.value })
                    }
                    className="w-full bg-charcoal border border-white/15 rounded-sm px-3 py-2 text-xs font-mono text-parchment"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                    Application Subtitle
                  </label>
                  <input
                    type="text"
                    value={config.appSubtitle}
                    onChange={(e) =>
                      setConfig({ ...config, appSubtitle: e.target.value })
                    }
                    className="w-full bg-charcoal border border-white/15 rounded-sm px-3 py-2 text-xs font-mono text-parchment"
                  />
                </div>
              </div>

              {/* Theme Presets & Color Pickers */}
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-2">
                  Theme Palette & Accent Color
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  {PRESET_THEMES.map((t) => (
                    <button
                      key={t.name}
                      onClick={() =>
                        setConfig({
                          ...config,
                          accentColor: t.accent,
                          voidColor: t.voidBg,
                        })
                      }
                      className="px-3 py-1.5 rounded-sm border border-white/15 bg-charcoal hover:border-white/40 text-xs font-mono text-parchment flex items-center gap-2 cursor-pointer"
                    >
                      <span
                        className="w-3 h-3 rounded-full inline-block"
                        style={{ backgroundColor: t.accent }}
                      />
                      {t.name}
                    </button>
                  ))}
                  <div className="flex items-center gap-2 ml-auto">
                    <span className="text-[10px] font-mono text-slate-400">
                      Accent:
                    </span>
                    <input
                      type="color"
                      value={config.accentColor}
                      onChange={(e) =>
                        setConfig({ ...config, accentColor: e.target.value })
                      }
                      className="w-8 h-8 bg-transparent border-0 cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              {/* Custom Entity Types */}
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-2">
                  Custom Entity Types
                </label>
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    value={newEntityType}
                    onChange={(e) => setNewEntityType(e.target.value)}
                    placeholder="Add custom entity type (e.g., Protocol, Dataset, Patent)..."
                    className="flex-grow bg-charcoal border border-white/15 rounded-sm px-3 py-1.5 text-xs font-mono text-parchment"
                  />
                  <button
                    onClick={() => {
                      if (!newEntityType.trim()) return;
                      setConfig({
                        ...config,
                        customEntityTypes: Array.from(
                          new Set([
                            ...config.customEntityTypes,
                            newEntityType.trim(),
                          ])
                        ),
                      });
                      setNewEntityType('');
                    }}
                    className="px-4 py-1.5 bg-gold/15 border border-gold/40 text-gold text-xs font-mono uppercase rounded-sm cursor-pointer"
                  >
                    Add Type
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {config.customEntityTypes.map((t) => (
                    <span
                      key={t}
                      className="px-2.5 py-1 bg-charcoal border border-gold/30 text-gold text-xs font-mono rounded-sm flex items-center gap-2"
                    >
                      {t}
                      <button
                        onClick={() =>
                          setConfig({
                            ...config,
                            customEntityTypes: config.customEntityTypes.filter(
                              (x) => x !== t
                            ),
                          })
                        }
                        className="text-slate-400 hover:text-red-400"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              {/* Add Custom Archive Category */}
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-2">
                  Create Custom Archive Category
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={newCategoryTitle}
                    onChange={(e) => setNewCategoryTitle(e.target.value)}
                    placeholder="Category Title..."
                    className="bg-charcoal border border-white/15 rounded-sm px-3 py-1.5 text-xs font-mono text-parchment"
                  />
                  <input
                    type="text"
                    value={newCategoryDesc}
                    onChange={(e) => setNewCategoryDesc(e.target.value)}
                    placeholder="Description..."
                    className="bg-charcoal border border-white/15 rounded-sm px-3 py-1.5 text-xs font-mono text-parchment"
                  />
                  <button
                    onClick={() => {
                      if (!newCategoryTitle.trim()) return;
                      saveConfigAndArchive(
                        {
                          ...config,
                          customCategories: Array.from(
                            new Set([
                              ...config.customCategories,
                              newCategoryTitle.trim(),
                            ])
                          ),
                        },
                        [
                          {
                            title: newCategoryTitle.trim(),
                            description:
                              newCategoryDesc.trim() || 'User-defined category',
                          },
                        ]
                      );
                      setNewCategoryTitle('');
                      setNewCategoryDesc('');
                    }}
                    className="px-4 py-1.5 bg-gold/15 border border-gold/40 text-gold text-xs font-mono uppercase rounded-sm cursor-pointer"
                  >
                    + Add Category to Brain
                  </button>
                </div>
              </div>

              {/* Custom AI Extraction System Instruction */}
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                  AI Extraction System Instruction
                </label>
                <textarea
                  value={config.customSystemInstruction}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      customSystemInstruction: e.target.value,
                    })
                  }
                  className="w-full h-24 bg-charcoal border border-white/15 rounded-sm p-3 text-xs font-mono text-parchment"
                />
              </div>

              {/* Custom Live CSS */}
              <div>
                <label className="block text-[10px] font-mono uppercase tracking-widest text-slate-400 mb-1">
                  Live Custom CSS Overrides
                </label>
                <textarea
                  value={config.customCss}
                  onChange={(e) =>
                    setConfig({ ...config, customCss: e.target.value })
                  }
                  placeholder="/* Inject custom CSS styles here */"
                  className="w-full h-24 bg-charcoal border border-white/15 rounded-sm p-3 text-xs font-mono text-parchment"
                />
              </div>

              <div className="flex justify-between pt-2">
                <button
                  onClick={() => saveConfigAndArchive(DEFAULT_APP_CONFIG)}
                  className="px-4 py-2 text-xs font-mono uppercase tracking-widest border border-white/15 text-slate-400 hover:text-parchment rounded-sm cursor-pointer"
                >
                  Reset to Defaults
                </button>
                <button
                  onClick={() => {
                    saveConfigAndArchive(config);
                    onClose();
                  }}
                  className="px-6 py-2 bg-gold/20 border border-gold text-gold text-xs font-mono uppercase tracking-widest rounded-sm cursor-pointer"
                >
                  Save & Apply Changes
                </button>
              </div>
            </div>
          )}

          {activeTab === 'modules' && (
            <div className="space-y-6">
              <div className="p-4 bg-charcoal/70 border border-white/10 rounded-sm space-y-3">
                <h4 className="text-xs font-mono uppercase tracking-widest text-gold">
                  Create Custom Dashboard Widget / Module
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    value={modTitle}
                    onChange={(e) => setModTitle(e.target.value)}
                    placeholder="Widget Title..."
                    className="sm:col-span-2 bg-void border border-white/15 rounded-sm px-3 py-2 text-xs font-mono text-parchment"
                  />
                  <select
                    value={modType}
                    onChange={(e) => setModType(e.target.value as any)}
                    className="bg-void border border-white/15 rounded-sm px-3 py-2 text-xs font-mono text-parchment"
                  >
                    <option value="markdown">Markdown Note / Panel</option>
                    <option value="checklist">Action Checklist (1 item per line)</option>
                    <option value="metrics">Key Metrics (Label: Value per line)</option>
                  </select>
                </div>
                <textarea
                  value={modContent}
                  onChange={(e) => setModContent(e.target.value)}
                  placeholder="Enter Markdown content, checklist items (one per line), or Key: Value metrics..."
                  className="w-full h-24 bg-void border border-white/15 rounded-sm p-3 text-xs font-mono text-parchment"
                />
                <div className="flex justify-end">
                  <button
                    onClick={handleAddCustomModule}
                    className="px-4 py-2 bg-gold/15 border border-gold/40 text-gold text-xs font-mono uppercase tracking-widest rounded-sm flex items-center gap-1.5 cursor-pointer"
                  >
                    <PlusIcon className="w-3.5 h-3.5" /> Add Module to Dashboard
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {config.customModules.length === 0 ? (
                  <p className="text-xs font-mono text-slate-500 text-center py-6">
                    No custom modules added yet. Create one above or ask the AI Architect to build one for you.
                  </p>
                ) : (
                  config.customModules.map((m) => (
                    <div
                      key={m.id}
                      className="p-4 bg-charcoal/50 border border-white/10 rounded-sm flex items-start justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-display text-parchment">
                            {m.title}
                          </span>
                          <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 bg-gold/10 border border-gold/30 text-gold rounded-sm">
                            {m.type} • by {m.createdBy}
                          </span>
                        </div>
                        <pre className="text-xs font-mono text-slate-400 mt-2 whitespace-pre-wrap">
                          {m.content}
                        </pre>
                      </div>
                      <button
                        onClick={() => handleDeleteModule(m.id)}
                        className="p-1.5 text-slate-500 hover:text-red-400 cursor-pointer"
                      >
                        <TrashIcon className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
