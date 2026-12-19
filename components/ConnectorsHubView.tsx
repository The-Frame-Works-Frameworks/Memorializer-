import React, { useEffect, useState } from 'react';
import type { Archive, ConnectorPlatformId, ConnectorSourceItem } from '../types';
import {
  CONNECTOR_PLATFORM_META,
  fetchGitHubOAuthUrl,
  fetchGmailMessagesAsConnectorItems,
  fetchGoogleDocAsConnectorItem,
  ingestConnectorItemsIntoArchive,
  ingestGitHubRepo,
  listGoogleDocsFiles,
  parseDiscordOrSlackJson,
  parseMarkdownVaultFiles,
  parseNotionExportFiles,
} from '../services/connectorService';
import {
  getAccessToken,
  googleSignIn,
  subscribeToAccessToken,
} from '../lib/firebase';
import {
  appendSpreadsheetRows,
  calendarEventsToConnectorItems,
  createGoogleCalendarEvent,
  fetchSpreadsheetMetadata,
  listGoogleCalendarEvents,
  readSpreadsheetRangeAsConnectorItem,
  type WorkspaceCalendarEvent,
} from '../services/agentWebCapabilitiesService';
import {
  CheckIcon,
  CodeBracketIcon,
  FolderIcon,
  GlobeIcon,
  LayersIcon,
  RefreshCwIcon,
  SparklesIcon,
} from './Icons';

interface ConnectorsHubViewProps {
  archive: Archive;
  onUpdateArchive: (next: Archive) => void;
  onOpenDrivePicker?: () => void;
}

export const ConnectorsHubView: React.FC<ConnectorsHubViewProps> = ({
  archive,
  onUpdateArchive,
  onOpenDrivePicker,
}) => {
  const [activePlatform, setActivePlatform] = useState<ConnectorPlatformId>('obsidian');
  const [stagedItems, setStagedItems] = useState<ConnectorSourceItem[]>([]);
  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [commitResult, setCommitResult] = useState<string | null>(null);

  // GitHub state
  const [ghRepoInput, setGhRepoInput] = useState('');
  const [ghToken, setGhToken] = useState('');
  const [ghOAuthInfo, setGhOAuthInfo] = useState<{
    configured: boolean;
    url: string | null;
    note?: string;
  } | null>(null);

  // Google Workspace state (in-memory token only)
  const [googleToken, setGoogleToken] = useState<string | null>(null);
  const [gdocsQuery, setGdocsQuery] = useState('');
  const [gdocsList, setGdocsList] = useState<{ id: string; name: string; modifiedTime?: string }[]>([]);
  const [gdocDirectId, setGdocDirectId] = useState('');
  const [gmailQuery, setGmailQuery] = useState('');

  // Google Calendar & Sheets state
  const [calendarEvents, setCalendarEvents] = useState<WorkspaceCalendarEvent[]>([]);
  const [newCalSummary, setNewCalSummary] = useState('');
  const [newCalStart, setNewCalStart] = useState(new Date(Date.now() + 3600000).toISOString().slice(0, 16));
  const [newCalEnd, setNewCalEnd] = useState(new Date(Date.now() + 7200000).toISOString().slice(0, 16));
  const [newCalDesc, setNewCalDesc] = useState('');

  const [sheetIdInput, setSheetIdInput] = useState('');
  const [sheetTabs, setSheetTabs] = useState<string[]>([]);
  const [sheetTitle, setSheetTitle] = useState('');
  const [selectedSheetTab, setSelectedSheetTab] = useState('');
  const [sheetCellRange, setSheetCellRange] = useState('A1:F30');
  const [appendRowCsv, setAppendRowCsv] = useState('');

  // Mandatory explicit confirmation dialog before any mutating Workspace action
  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  useEffect(() => {
    getAccessToken().then((t) => {
      if (t) setGoogleToken(t);
    });
    const unsub = subscribeToAccessToken((t) => setGoogleToken(t));
    const handleMessage = (ev: MessageEvent) => {
      if (ev.data?.type === 'OAUTH_AUTH_SUCCESS' && ev.data?.provider === 'github') {
        if (ev.data.accessToken) {
          setGhToken(ev.data.accessToken);
          setBusyMsg('GitHub OAuth token received for this session.');
        } else if (ev.data.error) {
          setErrorMsg(ev.data.error);
        }
      }
    };
    window.addEventListener('message', handleMessage);
    return () => {
      unsub();
      window.removeEventListener('message', handleMessage);
    };
  }, []);

  const handleGoogleWorkspaceConnect = async () => {
    setErrorMsg(null);
    setBusyMsg('Connecting Google Workspace session...');
    try {
      const res = await googleSignIn();
      if (res?.accessToken) {
        setGoogleToken(res.accessToken);
        setBusyMsg(`Connected Google Workspace (${res.user.email || 'Authenticated'}).`);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Google sign-in failed or was cancelled.');
      setBusyMsg(null);
    }
  };

  const handleSearchGoogleDocs = async () => {
    if (!googleToken) return;
    setErrorMsg(null);
    setBusyMsg('Searching your Google Docs...');
    try {
      const files = await listGoogleDocsFiles(googleToken, gdocsQuery);
      setGdocsList(files);
      setBusyMsg(`Found ${files.length} Google Doc(s).`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to list Google Docs.');
      setBusyMsg(null);
    }
  };

  const handleStageGoogleDoc = async (docId: string) => {
    if (!googleToken || !docId.trim()) return;
    setErrorMsg(null);
    setBusyMsg('Reading Google Doc content...');
    try {
      const item = await fetchGoogleDocAsConnectorItem(googleToken, docId);
      setStagedItems((prev) => [item, ...prev.filter((p) => p.id !== item.id)]);
      setBusyMsg(`Staged Google Doc "${item.title}" ready for diff review.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to read Google Doc.');
      setBusyMsg(null);
    }
  };

  const handleFetchGmailThreads = async () => {
    if (!googleToken) return;
    setErrorMsg(null);
    setBusyMsg('Reading matching Gmail threads...');
    try {
      const items = await fetchGmailMessagesAsConnectorItems(googleToken, gmailQuery, 10);
      setStagedItems(items);
      setBusyMsg(`Staged ${items.length} Gmail message(s) ready for diff review.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to read Gmail messages.');
      setBusyMsg(null);
    }
  };

  const handleFetchCalendarEvents = async () => {
    if (!googleToken) return;
    setErrorMsg(null);
    setBusyMsg('Loading upcoming Google Calendar events...');
    try {
      const evs = await listGoogleCalendarEvents(googleToken, 15);
      setCalendarEvents(evs);
      setStagedItems(calendarEventsToConnectorItems(evs));
      setBusyMsg(`Loaded & staged ${evs.length} Calendar event(s).`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to read Google Calendar.');
      setBusyMsg(null);
    }
  };

  const handleRequestCreateCalendarEvent = () => {
    if (!googleToken || !newCalSummary.trim()) return;
    const startIso = new Date(newCalStart).toISOString();
    const endIso = new Date(newCalEnd).toISOString();
    setPendingConfirm({
      title: `Create Google Calendar event "${newCalSummary.trim()}"?`,
      description: `This will write a new event to your primary Google Calendar from ${startIso} to ${endIso}.`,
      confirmLabel: 'Confirm & Create Event',
      onConfirm: async () => {
        setBusyMsg('Creating Google Calendar event...');
        const created = await createGoogleCalendarEvent(googleToken, {
          summary: newCalSummary.trim(),
          description: newCalDesc.trim(),
          startIso,
          endIso,
        });
        setNewCalSummary('');
        setNewCalDesc('');
        setBusyMsg(`Created Calendar event "${created.summary}".`);
        await handleFetchCalendarEvents();
      },
    });
  };

  const handleLoadSheetMetadata = async () => {
    if (!googleToken || !sheetIdInput.trim()) return;
    setErrorMsg(null);
    setBusyMsg('Inspecting Spreadsheet tab names...');
    try {
      const meta = await fetchSpreadsheetMetadata(googleToken, sheetIdInput);
      setSheetTitle(meta.title);
      setSheetTabs(meta.sheets);
      setSelectedSheetTab(meta.sheets[0] || '');
      setBusyMsg(`Found ${meta.sheets.length} sheet tab(s) in "${meta.title}".`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to inspect Google Spreadsheet.');
      setBusyMsg(null);
    }
  };

  const handleReadSheetRange = async () => {
    if (!googleToken || !sheetIdInput.trim() || !selectedSheetTab) return;
    setErrorMsg(null);
    const fullRange = `${selectedSheetTab}!${sheetCellRange.trim() || 'A1:F30'}`;
    setBusyMsg(`Reading range ${fullRange}...`);
    try {
      const { item, rows } = await readSpreadsheetRangeAsConnectorItem(
        googleToken,
        sheetIdInput,
        fullRange,
        sheetTitle
      );
      setStagedItems((prev) => [item, ...prev.filter((p) => p.id !== item.id)]);
      setBusyMsg(`Staged ${rows.length} row(s) from "${fullRange}".`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to read Google Sheets range.');
      setBusyMsg(null);
    }
  };

  const handleRequestAppendSheetRow = () => {
    if (!googleToken || !sheetIdInput.trim() || !selectedSheetTab || !appendRowCsv.trim()) return;
    const cells = appendRowCsv.split(',').map((c) => c.trim());
    const fullRange = `${selectedSheetTab}!A1`;
    setPendingConfirm({
      title: `Append row to Google Sheet "${sheetTitle || sheetIdInput}" (${selectedSheetTab})?`,
      description: `This will append [${cells.join(' | ')}] into tab "${selectedSheetTab}".`,
      confirmLabel: 'Confirm & Append Row',
      onConfirm: async () => {
        setBusyMsg(`Appending row to ${selectedSheetTab}...`);
        const res = await appendSpreadsheetRows(googleToken, sheetIdInput, fullRange, [cells]);
        setAppendRowCsv('');
        setBusyMsg(`Appended ${res.updatedRows || 1} row(s) to ${res.updatedRange || selectedSheetTab}.`);
      },
    });
  };

  const handleObsidianFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusyMsg('Parsing Obsidian Markdown notes & [[wikilinks]]...');
    setErrorMsg(null);
    try {
      const items = await parseMarkdownVaultFiles(Array.from(files));
      setStagedItems(items);
      setBusyMsg(`Staged ${items.length} Markdown notes ready for diff review.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to parse Obsidian vault files.');
      setBusyMsg(null);
    }
  };

  const handleNotionFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusyMsg('Parsing Notion workspace export...');
    setErrorMsg(null);
    try {
      const items = await parseNotionExportFiles(Array.from(files));
      setStagedItems(items);
      setBusyMsg(`Staged ${items.length} Notion pages/tables.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to parse Notion export.');
      setBusyMsg(null);
    }
  };

  const handleChatJsonFiles = async (
    files: FileList | null,
    hint: 'discord' | 'slack'
  ) => {
    if (!files || files.length === 0) return;
    setBusyMsg(`Parsing ${hint.toUpperCase()} thread dump JSON...`);
    setErrorMsg(null);
    try {
      const items = await parseDiscordOrSlackJson(Array.from(files), hint);
      setStagedItems(items);
      setBusyMsg(`Staged ${items.length} ${hint.toUpperCase()} channel thread digest(s).`);
    } catch (err: any) {
      setErrorMsg(err?.message || `Invalid ${hint} JSON file.`);
      setBusyMsg(null);
    }
  };

  const handleGitHubOAuth = async () => {
    setErrorMsg(null);
    try {
      const info = await fetchGitHubOAuthUrl();
      setGhOAuthInfo(info);
      if (info.configured && info.url) {
        window.open(info.url, 'github_oauth_popup', 'width=600,height=720');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to start GitHub OAuth.');
    }
  };

  const handleGitHubIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ghRepoInput.trim()) return;
    setBusyMsg(`Fetching repository metadata, README, issues & commits for ${ghRepoInput}...`);
    setErrorMsg(null);
    try {
      const res = await ingestGitHubRepo({
        repo: ghRepoInput.trim(),
        token: ghToken.trim() || undefined,
      });
      setStagedItems(res.items);
      setBusyMsg(`Staged ${res.items.length} artifacts from ${res.repo}.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'GitHub repository fetch failed.');
      setBusyMsg(null);
    }
  };

  const handleCommitStaged = () => {
    if (stagedItems.length === 0) return;
    const { archive: nextArchive, addedDocs, addedEdges } = ingestConnectorItemsIntoArchive(
      archive,
      stagedItems
    );
    onUpdateArchive(nextArchive);
    setCommitResult(
      `Committed ${addedDocs} document(s) & ${addedEdges} wikilink/cross-reference edge(s) to A.D.A.M.S BRAIN and projected into (T²)ᴹ.`
    );
    setStagedItems([]);
    setBusyMsg(null);
  };

  const ingestedCountByPlatform = (pid: ConnectorPlatformId) =>
    (archive.connectorItems || []).filter((i) => i.platform === pid).length;

  return (
    <div className="space-y-5 text-slate-200">
      <div className="p-4 sm:p-5 bg-[#07090E] border border-white/15 rounded-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-gold">
            Multi-Platform Knowledge Connectors · Normalized Graph &amp; Hopf-T² Ingest
          </div>
          <h3 className="text-xl sm:text-2xl font-display uppercase tracking-wide text-parchment">
            External Vaults, Chat Archives, Code &amp; Workspace Sync
          </h3>
          <p className="text-xs font-mono text-slate-400">
            Stage external knowledge sources, preview normalized diffs and wikilink edges, then commit cleanly into the Second Brain manifold.
          </p>
        </div>

        <div className="text-xs font-mono tabular-nums text-slate-300 bg-[#040508] border border-white/10 px-3.5 py-2 rounded-sm shrink-0">
          Total External Items Synced: {(archive.connectorItems || []).length}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left 4 cols: Platform Selector */}
        <div className="lg:col-span-4 bg-[#0B0E14] border border-white/15 rounded-sm divide-y divide-white/10">
          {CONNECTOR_PLATFORM_META.map((plat) => {
            const count = ingestedCountByPlatform(plat.id);
            const active = activePlatform === plat.id;
            return (
              <button
                key={plat.id}
                type="button"
                onClick={() => {
                  setActivePlatform(plat.id);
                  setErrorMsg(null);
                  setCommitResult(null);
                }}
                className={`w-full px-4 py-3 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  active ? 'bg-gold/15 text-parchment' : 'hover:bg-white/5 text-slate-300'
                }`}
              >
                <div>
                  <div className="text-xs font-mono font-semibold">{plat.label}</div>
                  <div className="text-[10px] font-mono text-slate-400">{plat.category}</div>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-cyan-300">
                  {count > 0 ? `${count} synced` : active ? 'Active' : 'Configure'}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right 8 cols: Connector Configuration & Staged Diff Preview */}
        <div className="lg:col-span-8 space-y-4">
          <div className="p-5 bg-[#07090E] border border-white/15 rounded-sm space-y-4 text-xs font-mono">
            {activePlatform === 'obsidian' && (
              <div className="space-y-3">
                <div className="text-sm font-display uppercase text-gold flex items-center gap-2">
                  <FolderIcon className="w-4 h-4" /> Obsidian &amp; Markdown Vault Ingest
                </div>
                <p className="text-slate-300 leading-relaxed">
                  Select a folder of <code>.md</code> notes or a zipped Obsidian vault (<code>.zip</code>). Automatically parses YAML frontmatter tags and <code>[[wikilinks]]</code> into graph edges.
                </p>
                <div className="flex flex-wrap gap-3">
                  <label className="px-4 py-2 bg-cyan-950/50 border border-cyan-500/50 text-cyan-300 hover:bg-cyan-900/50 rounded-sm cursor-pointer whitespace-nowrap">
                    Select Vault .md / .zip Files
                    <input
                      type="file"
                      multiple
                      accept=".md,.markdown,.txt,.zip"
                      onChange={(e) => handleObsidianFiles(e.target.files)}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            )}

            {activePlatform === 'notion' && (
              <div className="space-y-3">
                <div className="text-sm font-display uppercase text-gold flex items-center gap-2">
                  <LayersIcon className="w-4 h-4" /> Notion Workspace Export Ingest
                </div>
                <p className="text-slate-300 leading-relaxed">
                  Upload a Notion Markdown &amp; CSV export (<code>.zip</code> or individual <code>.md/.csv</code> files). UUID suffixes are normalized cleanly and internal page links become EntityConnections.
                </p>
                <label className="inline-block px-4 py-2 bg-cyan-950/50 border border-cyan-500/50 text-cyan-300 hover:bg-cyan-900/50 rounded-sm cursor-pointer">
                  Upload Notion Export (.zip / .md / .csv)
                  <input
                    type="file"
                    multiple
                    accept=".zip,.md,.markdown,.csv,.txt"
                    onChange={(e) => handleNotionFiles(e.target.files)}
                    className="hidden"
                  />
                </label>
              </div>
            )}

            {(activePlatform === 'discord' || activePlatform === 'slack') && (
              <div className="space-y-3">
                <div className="text-sm font-display uppercase text-gold flex items-center gap-2">
                  <SparklesIcon className="w-4 h-4" />{' '}
                  {activePlatform === 'discord' ? 'DiscordChatExporter' : 'Slack Workspace'} JSON Dump
                </div>
                <p className="text-slate-300 leading-relaxed">
                  Upload exported channel <code>.json</code> logs. Messages are threaded into chronological digests and projected into Hopf-T² resonance space.
                </p>
                <label className="inline-block px-4 py-2 bg-cyan-950/50 border border-cyan-500/50 text-cyan-300 hover:bg-cyan-900/50 rounded-sm cursor-pointer">
                  Select {activePlatform === 'discord' ? 'Discord' : 'Slack'} JSON Export(s)
                  <input
                    type="file"
                    multiple
                    accept=".json"
                    onChange={(e) => handleChatJsonFiles(e.target.files, activePlatform)}
                    className="hidden"
                  />
                </label>
              </div>
            )}

            {activePlatform === 'github' && (
              <div className="space-y-3">
                <div className="text-sm font-display uppercase text-gold flex items-center gap-2">
                  <CodeBracketIcon className="w-4 h-4" /> GitHub Repository, Issues &amp; Commits
                </div>
                <p className="text-slate-300 leading-relaxed">
                  Ingest README architecture, open/closed issues, and commit history from any public repository or private repo via session PAT / popup OAuth.
                </p>
                <form onSubmit={handleGitHubIngest} className="space-y-2.5">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={ghRepoInput}
                      onChange={(e) => setGhRepoInput(e.target.value)}
                      placeholder="owner/repo or https://github.com/owner/repo"
                      className="flex-1 bg-[#040508] border border-white/15 rounded-sm px-3 py-2 text-parchment focus:outline-none focus:border-cyan-400"
                    />
                    <button
                      type="submit"
                      disabled={!ghRepoInput.trim()}
                      className="px-4 py-2 bg-emerald-950/60 border border-emerald-400/60 text-emerald-300 hover:bg-emerald-900/60 rounded-sm cursor-pointer disabled:opacity-40 whitespace-nowrap"
                    >
                      Fetch Repo Artifacts
                    </button>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                    <input
                      type="password"
                      value={ghToken}
                      onChange={(e) => setGhToken(e.target.value)}
                      placeholder="Optional GitHub Personal Access Token (session memory only)"
                      className="flex-1 bg-[#040508] border border-white/15 rounded-sm px-3 py-1.5 text-slate-300 focus:outline-none focus:border-gold"
                    />
                    <button
                      type="button"
                      onClick={handleGitHubOAuth}
                      className="px-3 py-1.5 bg-[#040508] border border-white/15 text-slate-200 hover:border-cyan-400 rounded-sm cursor-pointer whitespace-nowrap"
                    >
                      GitHub OAuth Popup
                    </button>
                  </div>
                  {ghOAuthInfo && !ghOAuthInfo.configured && (
                    <div className="text-[11px] text-amber-300 bg-[#040508] border border-amber-500/30 p-2.5 rounded-sm">
                      {ghOAuthInfo.note}
                    </div>
                  )}
                </form>
              </div>
            )}

            {(activePlatform === 'google-drive' ||
              activePlatform === 'google-docs' ||
              activePlatform === 'gmail' ||
              activePlatform === 'google-calendar' ||
              activePlatform === 'google-sheets') && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-sm font-display uppercase text-gold flex items-center gap-2">
                    <GlobeIcon className="w-4 h-4" /> Google Workspace Sync ({activePlatform.replace('-', ' ')})
                  </div>
                  <button
                    type="button"
                    onClick={handleGoogleWorkspaceConnect}
                    className="px-3.5 py-1.5 bg-white text-slate-900 hover:bg-slate-100 font-sans font-medium text-xs rounded-sm inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shadow-sm"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 48 48" aria-hidden="true">
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                    </svg>
                    <span>{googleToken ? 'Reconnect Google Workspace' : 'Sign in with Google'}</span>
                  </button>
                </div>

                {activePlatform === 'google-drive' && (
                  <div className="space-y-3">
                    <p className="text-slate-300 leading-relaxed">
                      Browse and ingest files stored in Google Drive directly into your A.D.A.M.S BRAIN repository.
                    </p>
                    {onOpenDrivePicker && (
                      <button
                        type="button"
                        onClick={onOpenDrivePicker}
                        className="px-4 py-2 bg-cyan-950/50 border border-cyan-500/50 text-cyan-300 hover:bg-cyan-900/50 rounded-sm cursor-pointer whitespace-nowrap"
                      >
                        Open Google Drive Workspace Picker
                      </button>
                    )}
                  </div>
                )}

                {activePlatform === 'google-docs' && (
                  <div className="space-y-3">
                    <p className="text-slate-300 leading-relaxed">
                      Search your Google Docs or paste a Document URL/ID to extract structured paragraphs and tables into the Second Brain manifold.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={gdocsQuery}
                        onChange={(e) => setGdocsQuery(e.target.value)}
                        placeholder="Filter Docs by title..."
                        className="flex-1 bg-[#040508] border border-white/15 rounded-sm px-3 py-2 text-parchment focus:outline-none focus:border-cyan-400"
                      />
                      <button
                        type="button"
                        onClick={handleSearchGoogleDocs}
                        disabled={!googleToken}
                        className="px-4 py-2 bg-cyan-950/50 border border-cyan-500/50 text-cyan-300 hover:bg-cyan-900/50 rounded-sm cursor-pointer disabled:opacity-40 whitespace-nowrap"
                      >
                        List Google Docs
                      </button>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={gdocDirectId}
                        onChange={(e) => setGdocDirectId(e.target.value)}
                        placeholder="Or paste Google Doc URL / Document ID..."
                        className="flex-1 bg-[#040508] border border-white/15 rounded-sm px-3 py-1.5 text-slate-300 focus:outline-none focus:border-gold"
                      />
                      <button
                        type="button"
                        onClick={() => handleStageGoogleDoc(gdocDirectId)}
                        disabled={!googleToken || !gdocDirectId.trim()}
                        className="px-3 py-1.5 bg-emerald-950/60 border border-emerald-400/50 text-emerald-300 rounded-sm cursor-pointer disabled:opacity-40 whitespace-nowrap"
                      >
                        Stage Doc by ID
                      </button>
                    </div>
                    {gdocsList.length > 0 && (
                      <div className="divide-y divide-white/10 border border-white/10 rounded-sm bg-[#040508] max-h-48 overflow-y-auto">
                        {gdocsList.map((doc) => (
                          <div key={doc.id} className="p-2.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-parchment truncate">{doc.name}</div>
                              <div className="text-[10px] text-slate-500">{doc.modifiedTime?.slice(0, 10) || doc.id}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleStageGoogleDoc(doc.id)}
                              className="px-2.5 py-1 text-[10px] bg-emerald-950/50 border border-emerald-400/50 text-emerald-300 rounded-sm cursor-pointer shrink-0"
                            >
                              Stage Doc
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {activePlatform === 'gmail' && (
                  <div className="space-y-3">
                    <p className="text-slate-300 leading-relaxed">
                      Query read-only Gmail messages (e.g., <code>subject:architecture</code> or leave empty for recent threads) and stage normalized email insights for Hopf-T² projection.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={gmailQuery}
                        onChange={(e) => setGmailQuery(e.target.value)}
                        placeholder="Gmail search query (optional, e.g. from:someone@domain.com)..."
                        className="flex-1 bg-[#040508] border border-white/15 rounded-sm px-3 py-2 text-parchment focus:outline-none focus:border-cyan-400"
                      />
                      <button
                        type="button"
                        onClick={handleFetchGmailThreads}
                        disabled={!googleToken}
                        className="px-4 py-2 bg-cyan-950/50 border border-cyan-500/50 text-cyan-300 hover:bg-cyan-900/50 rounded-sm cursor-pointer disabled:opacity-40 whitespace-nowrap"
                      >
                        Fetch Gmail Threads
                      </button>
                    </div>
                  </div>
                )}

                {activePlatform === 'google-calendar' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-slate-300 leading-relaxed">
                        Load upcoming Google Calendar events into the Knowledge Brain or create an event (always asks explicit confirmation).
                      </p>
                      <button
                        type="button"
                        onClick={handleFetchCalendarEvents}
                        disabled={!googleToken}
                        className="px-4 py-2 bg-cyan-950/50 border border-cyan-500/50 text-cyan-300 hover:bg-cyan-900/50 rounded-sm cursor-pointer disabled:opacity-40 whitespace-nowrap"
                      >
                        Load Upcoming Events
                      </button>
                    </div>

                    {calendarEvents.length > 0 && (
                      <div className="divide-y divide-white/10 border border-white/10 rounded-sm bg-[#040508] max-h-40 overflow-y-auto">
                        {calendarEvents.map((ev) => (
                          <div key={ev.id} className="p-2.5 flex items-center justify-between gap-2">
                            <span className="text-parchment truncate">{ev.summary}</span>
                            <span className="text-[11px] text-slate-400 tabular-nums shrink-0">{ev.start.slice(0, 16)}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="p-3 bg-[#040508] border border-white/10 rounded-sm space-y-2.5">
                      <div className="text-[11px] text-gold font-semibold">Propose New Calendar Event</div>
                      <input
                        type="text"
                        value={newCalSummary}
                        onChange={(e) => setNewCalSummary(e.target.value)}
                        placeholder="Event title (e.g. Architecture Synthesis Review)"
                        className="w-full bg-[#07090E] border border-white/15 rounded-sm px-3 py-1.5 text-parchment outline-none focus:border-gold"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="datetime-local"
                          value={newCalStart}
                          onChange={(e) => setNewCalStart(e.target.value)}
                          className="bg-[#07090E] border border-white/15 rounded-sm px-2.5 py-1.5 text-parchment"
                        />
                        <input
                          type="datetime-local"
                          value={newCalEnd}
                          onChange={(e) => setNewCalEnd(e.target.value)}
                          className="bg-[#07090E] border border-white/15 rounded-sm px-2.5 py-1.5 text-parchment"
                        />
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={newCalDesc}
                          onChange={(e) => setNewCalDesc(e.target.value)}
                          placeholder="Optional agenda / invariant notes..."
                          className="flex-1 bg-[#07090E] border border-white/15 rounded-sm px-3 py-1.5 text-slate-300 outline-none focus:border-gold"
                        />
                        <button
                          type="button"
                          onClick={handleRequestCreateCalendarEvent}
                          disabled={!googleToken || !newCalSummary.trim()}
                          className="px-4 py-1.5 bg-gold/20 border border-gold text-gold rounded-sm cursor-pointer disabled:opacity-40 whitespace-nowrap"
                        >
                          Schedule Event
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {activePlatform === 'google-sheets' && (
                  <div className="space-y-4">
                    <p className="text-slate-300 leading-relaxed">
                      Inspect any Google Spreadsheet tab structure, stage cell ranges into the Second Brain, or append rows (gated by explicit confirmation).
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={sheetIdInput}
                        onChange={(e) => setSheetIdInput(e.target.value)}
                        placeholder="Paste Google Sheets URL or Spreadsheet ID..."
                        className="flex-1 bg-[#040508] border border-white/15 rounded-sm px-3 py-2 text-parchment outline-none focus:border-cyan-400"
                      />
                      <button
                        type="button"
                        onClick={handleLoadSheetMetadata}
                        disabled={!googleToken || !sheetIdInput.trim()}
                        className="px-4 py-2 bg-cyan-950/50 border border-cyan-500/50 text-cyan-300 rounded-sm cursor-pointer disabled:opacity-40 whitespace-nowrap"
                      >
                        Inspect Sheet Tabs
                      </button>
                    </div>

                    {sheetTabs.length > 0 && (
                      <div className="p-3 bg-[#040508] border border-white/10 rounded-sm space-y-3">
                        <div className="flex flex-col sm:flex-row gap-2">
                          <select
                            value={selectedSheetTab}
                            onChange={(e) => setSelectedSheetTab(e.target.value)}
                            className="bg-[#07090E] border border-white/15 rounded-sm px-3 py-1.5 text-parchment"
                          >
                            {sheetTabs.map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={sheetCellRange}
                            onChange={(e) => setSheetCellRange(e.target.value)}
                            placeholder="A1:F30"
                            className="w-32 bg-[#07090E] border border-white/15 rounded-sm px-3 py-1.5 text-parchment"
                          />
                          <button
                            type="button"
                            onClick={handleReadSheetRange}
                            disabled={!googleToken}
                            className="px-4 py-1.5 bg-emerald-950/60 border border-emerald-400/50 text-emerald-300 rounded-sm cursor-pointer whitespace-nowrap"
                          >
                            Stage Range to Brain
                          </button>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-white/10">
                          <input
                            type="text"
                            value={appendRowCsv}
                            onChange={(e) => setAppendRowCsv(e.target.value)}
                            placeholder="Comma-separated row cells to append (e.g. Entity, Status, 0.94)"
                            className="flex-1 bg-[#07090E] border border-white/15 rounded-sm px-3 py-1.5 text-slate-300 outline-none focus:border-gold"
                          />
                          <button
                            type="button"
                            onClick={handleRequestAppendSheetRow}
                            disabled={!googleToken || !appendRowCsv.trim()}
                            className="px-4 py-1.5 bg-gold/20 border border-gold text-gold rounded-sm cursor-pointer disabled:opacity-40 whitespace-nowrap"
                          >
                            Append Row
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {busyMsg && (
              <div className="p-2.5 bg-cyan-950/30 border border-cyan-500/40 rounded-sm text-cyan-300 flex items-center gap-2">
                <RefreshCwIcon className="w-3.5 h-3.5 shrink-0" />
                <span>{busyMsg}</span>
              </div>
            )}

            {errorMsg && (
              <div className="p-2.5 bg-rose-950/40 border border-rose-500/40 rounded-sm text-rose-300">
                {errorMsg}
              </div>
            )}

            {commitResult && (
              <div className="p-2.5 bg-emerald-950/40 border border-emerald-500/40 rounded-sm text-emerald-300 flex items-center gap-2">
                <CheckIcon className="w-4 h-4 shrink-0" />
                <span>{commitResult}</span>
              </div>
            )}
          </div>

          {/* Staged Diff Preview before Archive Commit */}
          {stagedItems.length > 0 && (
            <div className="p-4 bg-[#07090E] border border-emerald-500/35 rounded-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-mono uppercase tracking-wider text-emerald-300">
                  Staged Normalized Diff Preview ({stagedItems.length} item(s))
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setStagedItems([])}
                    className="px-3 py-1 text-[11px] font-mono bg-[#040508] border border-white/15 text-slate-400 hover:text-parchment rounded-sm cursor-pointer"
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    onClick={handleCommitStaged}
                    className="px-4 py-1.5 text-xs font-mono font-semibold bg-emerald-950/70 border border-emerald-400 text-emerald-300 hover:bg-emerald-900/70 rounded-sm cursor-pointer whitespace-nowrap"
                  >
                    Commit to A.D.A.M.S BRAIN
                  </button>
                </div>
              </div>

              <div className="divide-y divide-white/10 border border-white/10 rounded-sm bg-[#040508] max-h-[300px] overflow-y-auto">
                {stagedItems.map((item) => (
                  <div key={item.id} className="p-3 space-y-1 text-xs font-mono">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-parchment font-semibold truncate">{item.title}</span>
                      <span className="text-[10px] text-cyan-300 shrink-0">
                        {item.links.length} links · {item.tags.length} tags
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 line-clamp-2">{item.content}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Explicit Confirmation Modal for Mutating Google Workspace APIs */}
      {pendingConfirm && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-[#0B0E14] border border-gold/50 rounded-sm p-5 space-y-4">
            <h4 className="font-display text-xl text-gold">{pendingConfirm.title}</h4>
            <p className="text-xs font-mono text-slate-300 leading-relaxed">
              {pendingConfirm.description}
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="px-4 py-2 text-xs font-mono border border-white/20 text-slate-300 hover:text-parchment rounded-sm cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const action = pendingConfirm.onConfirm;
                  setPendingConfirm(null);
                  try {
                    await action();
                  } catch (err: any) {
                    setErrorMsg(err?.message || 'Workspace action failed.');
                    setBusyMsg(null);
                  }
                }}
                className="px-4 py-2 text-xs font-mono bg-gold/20 border border-gold text-gold hover:bg-gold/30 rounded-sm cursor-pointer"
              >
                {pendingConfirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
