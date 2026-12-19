import React, { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import type { ModelLayerStatus } from '../types';
import type { DynamicManifestId } from './DynamicWorkspaceView';
import { ThreeHalosMark } from './ThreeHalosMark';
import { useAdamRiftSession } from '../hooks/useAdamRiftSession';
import {
  FileText,
  Upload,
  Bot,
  ListChecks,
  Sprout,
  Compass,
  Lock,
  Terminal,
  Globe,
  Zap,
  Clock,
  Layers,
  AudioLines,
  SlidersHorizontal,
  Sparkles,
  LogIn,
  LogOut,
  X,
  Rocket,
  Box,
  MessageSquare,
  TrendingUp,
  KeyRound,
} from 'lucide-react';

interface HeaderProps {
  onReset: () => void;
  onViewChange?: (view: 'threshold' | 'upload' | 'archive') => void;
  onQuickManifest?: (target: DynamicManifestId | 'feed') => void;
  onOpenChat?: () => void;
  currentView?: 'threshold' | 'upload' | 'archive';
  hasArchive?: boolean;
  user?: User | null;
  onLogin?: () => void;
  onLogout?: () => void;
  appTitle?: string;
  onOpenSelfModify?: () => void;
  onOpenMultimodalStudio?: () => void;
  modelStatus?: ModelLayerStatus | null;
}

export const Header: React.FC<HeaderProps> = ({
  onReset,
  onViewChange,
  onQuickManifest,
  onOpenChat,
  currentView,
  hasArchive,
  user,
  onLogin,
  onLogout,
  appTitle,
  onOpenSelfModify,
  onOpenMultimodalStudio,
  modelStatus,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const { replayGenesisWelcome, restartTutorial } = useAdamRiftSession();

  const badgeText = modelStatus?.activeBadge || 'AI: Gemini API';
  const tooltipText =
    modelStatus?.tooltip ||
    'Live Providers: Gemini API • Live Voice: Gemini Live WebSocket';

  // Close expanding 3-Halos menu on outside click or Escape
  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const navigateManifest = (target: DynamicManifestId | 'feed') => {
    setMenuOpen(false);
    if (onQuickManifest) {
      onQuickManifest(target);
    }
  };

  const menuSections: {
    group: string;
    items: {
      label: string;
      desc: string;
      Icon: React.FC<{ className?: string }>;
      onSelect: () => void;
    }[];
  }[] = [
    {
      group: 'Workspace',
      items: [
        {
          label: 'Projects Home',
          desc: 'Active builds, steps & infinite project feed',
          Icon: Layers,
          onSelect: () => navigateManifest('feed'),
        },
        {
          label: '4D Propagation & Assimilation',
          desc: 'Living Tree visualizer, 4D absorption & Adam Veto',
          Icon: Sparkles,
          onSelect: () => navigateManifest('propagation'),
        },
        {
          label: 'Export Normalizer & Android',
          desc: 'Normalize ChatGPT, Gemini & AI Studio JSON + Android Agent Bridge',
          Icon: Layers,
          onSelect: () => navigateManifest('export-normalizer'),
        },
        {
          label: 'Exoskeleton Nervous System',
          desc: 'Goal HUD, E.T.H.E.R. -> SPINDLE -> SPOOLS, Latent & Virtual Screens',
          Icon: Compass,
          onSelect: () => navigateManifest('exoskeleton'),
        },
        {
          label: 'Brain Chat Box',
          desc: 'Query all projects, docs & modify workspace with AI',
          Icon: MessageSquare,
          onSelect: () => {
            setMenuOpen(false);
            if (onOpenChat) onOpenChat();
          },
        },
        {
          label: 'Archive Growth (Recharts)',
          desc: 'Entity count & document density analytics over time',
          Icon: TrendingUp,
          onSelect: () => navigateManifest('growth'),
        },
        {
          label: 'Documents',
          desc: 'Ingested files, summaries & deliverables',
          Icon: FileText,
          onSelect: () => navigateManifest('documents'),
        },
        {
          label: 'Input & Import',
          desc: 'Drop files, paste notes, or Google Drive',
          Icon: Upload,
          onSelect: () => navigateManifest('input'),
        },
        {
          label: 'Living Tree',
          desc: 'D3 projects, branches, leaves & Scout vines',
          Icon: Sprout,
          onSelect: () => navigateManifest('graph'),
        },
        {
          label: 'Replay Welcome & Guide',
          desc: 'Full-screen Egg-Rift flash & 4-step walkthrough',
          Icon: Sparkles,
          onSelect: () => {
            setMenuOpen(false);
            restartTutorial();
            replayGenesisWelcome();
          },
        },
      ],
    },
    {
      group: 'Execution & Agents',
      items: [
        {
          label: 'Thinking Agents',
          desc: 'Autonomous roster & agent runs',
          Icon: Bot,
          onSelect: () => navigateManifest('agents'),
        },
        {
          label: 'Work Queue',
          desc: 'Prioritized tasks & assignments',
          Icon: ListChecks,
          onSelect: () => navigateManifest('work-queue'),
        },
        {
          label: 'Scout Pathfinder',
          desc: 'Granular UI walkthroughs from docs & Reddit',
          Icon: Compass,
          onSelect: () => navigateManifest('scout'),
        },
        {
          label: 'Web Agent & Pager',
          desc: 'Chromium injector & phone daemon',
          Icon: Terminal,
          onSelect: () => navigateManifest('web-agent'),
        },
        {
          label: 'API & Key Scout',
          desc: 'Auto-grab free APIs, probe endpoints & seal keys',
          Icon: KeyRound,
          onSelect: () => navigateManifest('api-scout'),
        },
        {
          label: 'Termux Processes & API',
          desc: 'Android Termux telemetry charts, PIDs & Termux:API',
          Icon: Terminal,
          onSelect: () => navigateManifest('termux'),
        },
      ],
    },
    {
      group: 'System & Connections',
      items: [
        {
          label: 'Vault',
          desc: 'Scoped credentials & T3 approvals',
          Icon: Lock,
          onSelect: () => navigateManifest('vault'),
        },
        {
          label: 'Connectors',
          desc: 'GitHub, Drive, Notion, Calendar & Sheets',
          Icon: Globe,
          onSelect: () => navigateManifest('connectors'),
        },
        {
          label: 'Synthesis Lab',
          desc: 'Axiomatic variable reduction',
          Icon: Zap,
          onSelect: () => navigateManifest('axiomatic'),
        },
        {
          label: 'Timeline',
          desc: 'Version history across projects',
          Icon: Clock,
          onSelect: () => navigateManifest('timeline'),
        },
        {
          label: 'Upgrade Nexus (20)',
          desc: 'Heatmap, canvas, dream cycle, oracle & white paper',
          Icon: Rocket,
          onSelect: () => navigateManifest('upgrades'),
        },
        {
          label: '3D Hologram',
          desc: 'Interactive Three.js spatial constellation',
          Icon: Box,
          onSelect: () => navigateManifest('3d'),
        },
        {
          label: 'Memory Lattice',
          desc: '8-region structural schematic',
          Icon: Layers,
          onSelect: () => navigateManifest('lattice'),
        },
      ],
    },
  ];

  return (
    <header className="w-full max-w-6xl mx-auto relative z-30 px-4 py-3 border-b border-white/10">
      <div className="flex items-center justify-between gap-3">
        {/* Left: Expanding 3-Stacked-Halos Menu Trigger + Clean Brand */}
        <div className="flex items-center gap-3 min-w-0" ref={menuContainerRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-expanded={menuOpen}
            aria-label="Open 3 Stacked Halos navigation menu"
            className={`h-11 px-2.5 rounded-lg border flex items-center gap-2 transition-colors cursor-pointer shrink-0 ${
              menuOpen
                ? 'bg-amber-400/10 border-amber-400/50 text-parchment'
                : 'bg-charcoal border-white/15 hover:border-white/30 text-parchment'
            }`}
          >
            <ThreeHalosMark
              className="w-5 h-5"
              expanded={menuOpen}
              tone="warm"
            />
            <span className="text-[11px] font-mono text-slate-300 hidden sm:inline">
              {menuOpen ? 'Close' : 'Menu'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              if (onQuickManifest) onQuickManifest('feed');
              else if (hasArchive && onViewChange) onViewChange('archive');
              else onReset();
            }}
            className="text-base sm:text-lg font-semibold tracking-tight text-parchment truncate cursor-pointer text-left"
          >
            {appTitle || 'A.D.A.M.S BRAIN'}
          </button>

          {/* Expanding 3-Stacked-Halos Menu Panel — only exists when opened */}
          {menuOpen && (
            <div className="absolute left-4 right-4 top-full mt-2 bg-charcoal border border-white/20 rounded-xl shadow-2xl p-4 animate-fade-in z-50">
              <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-white/10">
                <div className="flex items-center gap-2 text-xs font-medium text-parchment">
                  <ThreeHalosMark className="w-4 h-4" expanded tone="warm" />
                  <span>Workspace Destinations</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {onOpenChat && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenChat();
                      }}
                      className="px-2.5 py-1 text-xs rounded-md border bg-amber-400/15 border-amber-400/50 text-amber-100 hover:bg-amber-400/25 flex items-center gap-1.5 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      Chat Box
                    </button>
                  )}
                  {onViewChange && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onViewChange('threshold');
                      }}
                      className={`px-2.5 py-1 text-xs rounded-md border flex items-center gap-1.5 cursor-pointer ${
                        currentView === 'threshold'
                          ? 'bg-amber-400/15 border-amber-400/50 text-amber-200'
                          : 'bg-void border-white/15 text-slate-300 hover:text-white'
                      }`}
                    >
                      <AudioLines className="w-3.5 h-3.5" />
                      Full Rift View
                    </button>
                  )}
                  {onOpenMultimodalStudio && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenMultimodalStudio();
                      }}
                      className="px-2.5 py-1 text-xs rounded-md bg-void border border-white/15 text-slate-300 hover:text-white flex items-center gap-1.5 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Studio
                    </button>
                  )}
                  {onOpenSelfModify && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenSelfModify();
                      }}
                      className="px-2.5 py-1 text-xs rounded-md bg-void border border-white/15 text-slate-300 hover:text-white flex items-center gap-1.5 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      Customize
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setMenuOpen(false)}
                    aria-label="Close menu"
                    className="p-1 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {menuSections.map((section) => (
                  <div key={section.group} className="space-y-1.5">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 px-1">
                      {section.group}
                    </div>
                    <div className="space-y-1">
                      {section.items.map(({ label, desc, Icon, onSelect }) => (
                        <button
                          key={label}
                          type="button"
                          onClick={onSelect}
                          className="w-full text-left px-2.5 py-2 rounded-lg bg-void/70 hover:bg-white/[0.06] border border-white/10 hover:border-amber-400/40 transition-colors flex items-start gap-2.5 cursor-pointer"
                        >
                          <Icon className="w-4 h-4 text-amber-300 mt-0.5 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-parchment">
                              {label}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {desc}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Top Right: Live Status Indicator + Quick Chat + Login / Account */}
        <div className="flex items-center gap-2.5 shrink-0">
          {onOpenChat && (
            <button
              type="button"
              onClick={onOpenChat}
              className="h-10 px-3 bg-charcoal border border-amber-400/35 hover:border-amber-400 text-amber-200 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Brain Chat</span>
            </button>
          )}
          <div
            title={tooltipText}
            className="px-2.5 py-1.5 rounded-lg border border-white/10 bg-charcoal text-[11px] font-mono text-slate-300 cursor-help flex items-center gap-1.5"
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                modelStatus?.killSwitchActive
                  ? 'bg-red-500'
                  : badgeText === 'AI: Vertex'
                  ? 'bg-emerald-400'
                  : 'bg-amber-400'
              }`}
            />
            <span className="hidden md:inline">{badgeText}</span>
          </div>

          {user ? (
            <div className="flex items-center gap-2">
              <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 bg-charcoal border border-white/10 rounded-lg text-xs text-slate-200 max-w-[160px]">
                <span className="w-5 h-5 rounded-full bg-amber-400/20 border border-amber-400/40 text-amber-200 text-[10px] font-semibold flex items-center justify-center shrink-0">
                  {(user.displayName || user.email || 'U')[0].toUpperCase()}
                </span>
                <span className="truncate">
                  {user.displayName || user.email || 'Account'}
                </span>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="h-10 px-3 bg-charcoal border border-white/15 hover:border-white/35 text-slate-200 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onLogin}
              className="h-10 px-3.5 bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/50 text-amber-100 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Login</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};