import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronRight,
  Clock,
  FileText,
  Folder,
  FolderOpen,
  HardDrive,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import {
  type DriveBrowserOpenRequest,
  type PickedDriveItem,
  isSupportedDriveItem,
  listDriveFolderChildren,
  registerDriveBrowserOpener,
} from '../services/driveService';
import { clearAccessToken, googleSignIn } from '../lib/firebase';

interface BreadcrumbEntry {
  id: string;
  name: string;
}

const FOLDER_MIME = 'application/vnd.google-apps.folder';

export const DriveFolderBrowserModal: React.FC = () => {
  const [activeRequest, setActiveRequest] =
    useState<DriveBrowserOpenRequest | null>(null);
  const [token, setToken] = useState<string>('');
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbEntry[]>([
    { id: 'root', name: 'My Drive' },
  ]);
  const [mode, setMode] = useState<'folder' | 'recent'>('folder');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [items, setItems] = useState<PickedDriveItem[]>([]);
  const [selectedMap, setSelectedMap] = useState<Map<string, PickedDriveItem>>(
    () => new Map()
  );
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsReauth, setNeedsReauth] = useState(false);
  const [reauthing, setReauthing] = useState(false);

  useEffect(() => {
    registerDriveBrowserOpener((req) => {
      setActiveRequest(req);
      setToken(req.accessToken);
      setBreadcrumbs([{ id: 'root', name: 'My Drive' }]);
      setMode('folder');
      setSearchQuery('');
      setDebouncedQuery('');
      setSelectedMap(new Map());
      setErrorMsg(null);
      setNeedsReauth(false);
    });
    return () => registerDriveBrowserOpener(null);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(searchQuery), 280);
    return () => window.clearTimeout(t);
  }, [searchQuery]);

  const currentFolder = breadcrumbs[breadcrumbs.length - 1] || {
    id: 'root',
    name: 'My Drive',
  };

  const fetchCurrentFolder = useCallback(async () => {
    if (!activeRequest || !token) return;
    setLoading(true);
    setErrorMsg(null);
    setNeedsReauth(false);
    try {
      const list = await listDriveFolderChildren(
        token,
        currentFolder.id,
        debouncedQuery,
        mode
      );
      setItems(list);
    } catch (err: any) {
      if (err?.message === 'AUTH_REQUIRED') {
        setNeedsReauth(true);
        setErrorMsg(
          'Google Drive permission expired or needs Drive access consent. Click Re-authorize below to grant Drive access.'
        );
      } else {
        setErrorMsg(err?.message || 'Could not load Google Drive items.');
      }
    } finally {
      setLoading(false);
    }
  }, [activeRequest, token, currentFolder.id, debouncedQuery, mode]);

  useEffect(() => {
    if (activeRequest && token) {
      fetchCurrentFolder();
    }
  }, [activeRequest, token, fetchCurrentFolder]);

  const handleClose = useCallback(() => {
    if (!activeRequest) return;
    const cancelFn = activeRequest.onCancel;
    setActiveRequest(null);
    cancelFn?.();
  }, [activeRequest]);

  useEffect(() => {
    if (!activeRequest) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeRequest, handleClose]);

  const handleReauthorize = async () => {
    setReauthing(true);
    setErrorMsg(null);
    try {
      clearAccessToken();
      const res = await googleSignIn(true);
      if (res?.accessToken) {
        setToken(res.accessToken);
        setNeedsReauth(false);
      } else {
        setErrorMsg('No Google Drive token received. Please try again.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Google Drive re-authorization cancelled.');
    } finally {
      setReauthing(false);
    }
  };

  const toggleSelect = (item: PickedDriveItem) => {
    setSelectedMap((prev) => {
      const next = new Map(prev);
      if (next.has(item.id)) {
        next.delete(item.id);
      } else {
        next.set(item.id, item);
      }
      return next;
    });
  };

  const handleOpenFolder = (folder: PickedDriveItem) => {
    setMode('folder');
    setSearchQuery('');
    setDebouncedQuery('');
    setBreadcrumbs((prev) => [...prev, { id: folder.id, name: folder.name }]);
  };

  const handleConfirmSelected = () => {
    if (!activeRequest) return;
    const picked = Array.from(selectedMap.values());
    const onPicked = activeRequest.onPicked;
    setActiveRequest(null);
    onPicked(picked);
  };

  const handleUploadCurrentFolder = () => {
    if (!activeRequest) return;
    const onPicked = activeRequest.onPicked;
    setActiveRequest(null);
    onPicked([
      {
        id: currentFolder.id,
        name: currentFolder.name,
        mimeType: FOLDER_MIME,
      },
    ]);
  };

  if (!activeRequest) return null;

  const selectedCount = selectedMap.size;

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Google Drive Folder & File Browser"
    >
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col bg-[#0b0c10] border border-gold/40 rounded-md shadow-[0_0_50px_rgba(212,175,55,0.18)] overflow-hidden text-left">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 bg-charcoal/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-sm bg-gold/15 border border-gold/40 flex items-center justify-center text-gold shrink-0">
              <HardDrive className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-display uppercase tracking-wider text-parchment truncate">
                Google Drive Folder &amp; File Picker
              </h3>
              <p className="text-[10px] font-mono text-slate-400 truncate">
                Click a folder to browse inside, or check folders/files to upload directly (&quot;law&quot; files filtered)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close Google Drive picker"
            className="p-2 text-slate-400 hover:text-parchment rounded-sm hover:bg-white/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Toolbar: Mode + Search */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-white/10 bg-void/70 flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setMode('folder');
                setSearchQuery('');
              }}
              className={`px-2.5 py-1.5 rounded-sm text-[11px] font-mono uppercase tracking-wider flex items-center gap-1.5 border cursor-pointer ${
                mode === 'folder' && !debouncedQuery
                  ? 'bg-gold/20 border-gold/60 text-gold'
                  : 'bg-charcoal border-white/10 text-slate-400 hover:text-parchment'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Folder Tree
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('recent');
                setSearchQuery('');
              }}
              className={`px-2.5 py-1.5 rounded-sm text-[11px] font-mono uppercase tracking-wider flex items-center gap-1.5 border cursor-pointer ${
                mode === 'recent' && !debouncedQuery
                  ? 'bg-gold/20 border-gold/60 text-gold'
                  : 'bg-charcoal border-white/10 text-slate-400 hover:text-parchment'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              Recent Files
            </button>
          </div>

          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Drive files or folders..."
              className="w-full bg-charcoal border border-white/15 rounded-sm pl-8 pr-8 py-1.5 text-xs font-mono text-parchment focus:outline-none focus:border-gold/60"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-parchment cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={fetchCurrentFolder}
            disabled={loading}
            title="Refresh Drive listing"
            className="p-1.5 rounded-sm bg-charcoal border border-white/15 text-slate-300 hover:text-gold hover:border-gold/40 cursor-pointer self-end sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Breadcrumbs */}
        {mode === 'folder' && !debouncedQuery && (
          <div className="px-4 sm:px-5 py-2 border-b border-white/5 bg-charcoal/40 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1 flex-wrap text-xs font-mono">
              {breadcrumbs.map((crumb, idx) => (
                <React.Fragment key={crumb.id}>
                  {idx > 0 && (
                    <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setBreadcrumbs((prev) => prev.slice(0, idx + 1))
                    }
                    className={`px-1.5 py-0.5 rounded-sm cursor-pointer ${
                      idx === breadcrumbs.length - 1
                        ? 'text-gold font-semibold bg-gold/10'
                        : 'text-slate-300 hover:text-gold hover:bg-white/5'
                    }`}
                  >
                    {crumb.name}
                  </button>
                </React.Fragment>
              ))}
            </div>

            {currentFolder.id !== 'root' && (
              <button
                type="button"
                onClick={handleUploadCurrentFolder}
                className="px-2.5 py-1 bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/50 text-emerald-300 text-[10px] font-mono uppercase tracking-wider rounded-sm flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3 h-3" />
                Upload Entire &quot;{currentFolder.name}&quot; Folder
              </button>
            )}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-1.5 custom-scrollbar min-h-[260px]">
          {loading ? (
            <div className="h-56 flex flex-col items-center justify-center gap-3 text-gold">
              <Loader2 className="w-7 h-7 animate-spin" />
              <p className="text-xs font-mono uppercase tracking-widest text-slate-300">
                Loading Google Drive {mode === 'recent' ? 'recent files' : `"${currentFolder.name}"`}...
              </p>
            </div>
          ) : errorMsg ? (
            <div className="p-4 bg-red-950/40 border border-red-700/50 rounded-sm space-y-3">
              <div className="flex items-start gap-2.5 text-red-200 text-xs font-mono">
                <ShieldAlert className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
              <div className="flex items-center gap-2">
                {needsReauth && (
                  <button
                    type="button"
                    onClick={handleReauthorize}
                    disabled={reauthing}
                    className="px-3.5 py-1.5 bg-gold/20 border border-gold text-gold text-xs font-mono uppercase tracking-wider rounded-sm cursor-pointer"
                  >
                    {reauthing ? 'Re-authorizing...' : 'Re-authorize Google Drive'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={fetchCurrentFolder}
                  className="px-3.5 py-1.5 bg-charcoal border border-white/20 text-slate-200 text-xs font-mono uppercase tracking-wider rounded-sm cursor-pointer"
                >
                  Retry
                </button>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="h-48 flex flex-col items-center justify-center text-slate-400 font-mono text-xs gap-2">
              <Folder className="w-8 h-8 text-slate-600" />
              <span>No files or folders found here.</span>
            </div>
          ) : (
            items.map((item) => {
              const isFolder = item.mimeType === FOLDER_MIME;
              const supported = isSupportedDriveItem(item);
              const checked = selectedMap.has(item.id);
              const shortType = isFolder
                ? 'FOLDER'
                : item.mimeType.includes('document')
                ? 'GOOGLE DOC'
                : item.mimeType.includes('spreadsheet')
                ? 'SHEET'
                : item.mimeType.includes('presentation')
                ? 'SLIDES'
                : item.name.split('.').pop()?.toUpperCase() || 'FILE';

              return (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-3 px-3 py-2 rounded-sm border transition-all ${
                    checked
                      ? 'bg-gold/15 border-gold/60'
                      : supported
                      ? 'bg-charcoal/60 border-white/10 hover:border-gold/30'
                      : 'bg-charcoal/25 border-white/5 opacity-55'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!supported}
                      onChange={() => toggleSelect(item)}
                      aria-label={`Select ${item.name}`}
                      className="w-4 h-4 accent-[#d4af37] cursor-pointer shrink-0"
                    />
                    {isFolder ? (
                      <button
                        type="button"
                        onClick={() => handleOpenFolder(item)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left group cursor-pointer"
                      >
                        <Folder className="w-4 h-4 text-gold shrink-0" />
                        <span className="text-xs font-mono text-parchment group-hover:text-gold truncate">
                          {item.name}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500 group-hover:text-gold/80 shrink-0">
                          Open →
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!supported}
                        onClick={() => supported && toggleSelect(item)}
                        className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer disabled:cursor-not-allowed"
                      >
                        <FileText className="w-4 h-4 text-sky-300 shrink-0" />
                        <span className="text-xs font-mono text-parchment truncate">
                          {item.name}
                        </span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0 text-[10px] font-mono text-slate-400">
                    {item.modifiedTime && (
                      <span className="hidden sm:inline">
                        {item.modifiedTime.slice(0, 10)}
                      </span>
                    )}
                    <span className="px-1.5 py-0.5 rounded-sm bg-void border border-white/10 text-slate-300">
                      {shortType}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-white/10 bg-charcoal/80 flex items-center justify-between gap-3 flex-wrap">
          <div className="text-xs font-mono text-slate-400">
            {selectedCount > 0 ? (
              <span className="text-gold">
                {selectedCount} item{selectedCount === 1 ? '' : 's'} selected
                {Array.from(selectedMap.values()).some(
                  (i) => i.mimeType === FOLDER_MIME
                )
                  ? ' (folders will expand recursively)'
                  : ''}
              </span>
            ) : (
              <span>Check folders or files above, or open a folder to upload it whole.</span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 bg-void border border-white/15 hover:border-white/30 text-slate-300 text-xs font-mono uppercase tracking-wider rounded-sm cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={selectedCount === 0}
              onClick={handleConfirmSelected}
              className="px-4 py-2 bg-gold/20 hover:bg-gold/30 border border-gold text-gold disabled:opacity-40 disabled:cursor-not-allowed text-xs font-mono uppercase tracking-wider rounded-sm flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Selected ({selectedCount})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
