import type { DriveTreeFile } from '../types';
import {
  formatUnifiedRecordAsTranscript,
  normalizeRawExport,
} from './exportNormalizationService';

declare global {
  interface Window {
    gapi?: any;
    google?: any;
  }
}

export interface PickedDriveItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  parents?: string[];
  fullPath?: string;
}

export interface DownloadedDriveFile {
  name: string;
  data: ArrayBuffer | string;
  isZip?: boolean;
  origin?: 'drive' | 'agent-gemini' | 'agent-claude' | 'agent-chatgpt';
  driveId?: string;
  folderPath?: string;
}

export interface DriveTreeScanProgress {
  phase: 'folders' | 'files' | 'mapping';
  foldersCount: number;
  filesCount: number;
  message: string;
}

export interface DriveDownloadProgress {
  current: number;
  total: number;
  fileName: string;
  phase: 'expanding' | 'downloading' | 'complete';
}

const ACCEPTED_EXTENSIONS =
  /\.(zip|json|txt|md|html|js|ts|tsx|jsx|py|csv|yaml|xml|pdf|docx|xlsx|xls|log|rtf|sql|sh|mp3|wav|m4a|webm|ogg)$/i;

export const isSupportedDriveItem = (item: {
  name: string;
  mimeType: string;
}): boolean => {
  if (shouldExcludeFile(item.name)) return false;
  if (item.mimeType === 'application/vnd.google-apps.folder') return true;
  const isDoc = item.mimeType === 'application/vnd.google-apps.document';
  const isSheet = item.mimeType === 'application/vnd.google-apps.spreadsheet';
  const isSlides = item.mimeType === 'application/vnd.google-apps.presentation';
  const isZip =
    item.name.toLowerCase().endsWith('.zip') ||
    item.mimeType === 'application/zip' ||
    item.mimeType === 'application/x-zip-compressed';
  return (
    isDoc ||
    isSheet ||
    isSlides ||
    isZip ||
    ACCEPTED_EXTENSIONS.test(item.name) ||
    item.mimeType.startsWith('text/') ||
    item.mimeType === 'application/json' ||
    item.mimeType === 'application/pdf'
  );
};

/**
 * Filter to exclude sensitive files based on user requirements.
 * Excludes any file with "law" in the name (case-insensitive).
 */
export const shouldExcludeFile = (name: string): boolean => {
  return /law/i.test(name);
};

// ============================================================================
// In-App Zero-Freeze Drive Browser Bridge
// ============================================================================

export interface DriveBrowserOpenRequest {
  accessToken: string;
  onPicked: (items: PickedDriveItem[]) => void;
  onCancel?: () => void;
  onAuthError?: () => void;
}

type DriveBrowserOpener = (req: DriveBrowserOpenRequest) => void;
let registeredBrowserOpener: DriveBrowserOpener | null = null;

export const registerDriveBrowserOpener = (
  opener: DriveBrowserOpener | null
) => {
  registeredBrowserOpener = opener;
};

let pickerApiLoaded = false;
let loadingPromise: Promise<void> | null = null;

export const loadGooglePickerApi = (): Promise<void> => {
  if (pickerApiLoaded && window.google?.picker) {
    return Promise.resolve();
  }
  if (loadingPromise) {
    return loadingPromise;
  }

  loadingPromise = new Promise<void>((resolve, reject) => {
    const timeoutId = window.setTimeout(() => {
      loadingPromise = null;
      reject(new Error('Google Picker script timed out.'));
    }, 6000);

    const finishResolve = () => {
      window.clearTimeout(timeoutId);
      pickerApiLoaded = true;
      resolve();
    };

    const finishReject = (msg: string) => {
      window.clearTimeout(timeoutId);
      loadingPromise = null;
      reject(new Error(msg));
    };

    const initPicker = () => {
      if (!window.gapi) {
        finishReject('Google API client failed to load.');
        return;
      }
      window.gapi.load('picker', {
        callback: finishResolve,
        onerror: () => finishReject('Failed to load Google Picker API.'),
      });
    };

    if (window.gapi) {
      initPicker();
      return;
    }

    const existingScript = document.querySelector(
      'script[src="https://apis.google.com/js/api.js"]'
    ) as HTMLScriptElement | null;
    if (existingScript) {
      existingScript.addEventListener('load', initPicker, { once: true });
      existingScript.addEventListener(
        'error',
        () => finishReject('Failed to load Google API script.'),
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://apis.google.com/js/api.js';
    script.async = true;
    script.defer = true;
    script.onload = initPicker;
    script.onerror = () => finishReject('Failed to load Google API script.');
    document.head.appendChild(script);
  });

  return loadingPromise;
};

export const openGoogleDrivePicker = async (
  accessToken: string,
  onPicked: (items: PickedDriveItem[]) => void,
  onCancel?: () => void
): Promise<void> => {
  // Always prefer our native zero-freeze in-app Google Drive Folder & File Browser
  // when mounted, avoiding Google Picker's cross-origin iframe freezes.
  if (registeredBrowserOpener) {
    registeredBrowserOpener({
      accessToken,
      onPicked,
      onCancel,
    });
    return;
  }

  await loadGooglePickerApi();

  const pickerOrigin =
    window.location.ancestorOrigins &&
    window.location.ancestorOrigins.length > 0
      ? window.location.ancestorOrigins[
          window.location.ancestorOrigins.length - 1
        ]
      : window.location.origin;

  const docsView = new window.google.picker.DocsView(
    window.google.picker.ViewId.DOCS
  )
    .setIncludeFolders(true)
    .setSelectFolderEnabled(true);

  const foldersView = new window.google.picker.DocsView(
    window.google.picker.ViewId.FOLDERS
  )
    .setIncludeFolders(true)
    .setSelectFolderEnabled(true);

  const pickerCallback = (data: any) => {
    if (data.action === window.google.picker.Action.PICKED) {
      const docs: PickedDriveItem[] = (data.docs || []).map((doc: any) => ({
        id: doc.id,
        name: doc.name,
        mimeType: doc.mimeType,
      }));
      onPicked(docs);
    } else if (data.action === window.google.picker.Action.CANCEL) {
      if (onCancel) onCancel();
    }
  };

  const picker = new window.google.picker.PickerBuilder()
    .addView(docsView)
    .addView(foldersView)
    .setAppId('231145551608')
    .enableFeature(window.google.picker.Feature.MULTISELECT_ENABLED)
    .setOAuthToken(accessToken)
    .setCallback(pickerCallback)
    .setOrigin(pickerOrigin)
    .build();

  picker.setVisible(true);
};

// ============================================================================
// Direct Drive REST Listing & Folder Navigation (Used by Drive Browser Modal)
// ============================================================================

export const listDriveFolderChildren = async (
  accessToken: string,
  folderId = 'root',
  searchQuery = '',
  mode: 'folder' | 'recent' = 'folder'
): Promise<PickedDriveItem[]> => {
  let q = '';
  if (searchQuery.trim()) {
    const escaped = searchQuery.trim().replace(/'/g, "\\'");
    q = `trashed = false and name contains '${escaped}'`;
  } else if (mode === 'recent') {
    q = `trashed = false and mimeType != 'application/vnd.google-apps.folder'`;
  } else {
    q = `'${folderId}' in parents and trashed = false`;
  }

  const orderBy =
    mode === 'recent' ? 'modifiedTime desc' : 'folder,modifiedTime desc';
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    q
  )}&orderBy=${encodeURIComponent(
    orderBy
  )}&fields=files(id,name,mimeType,modifiedTime,size,parents)&pageSize=200&supportsAllDrives=true&includeItemsFromAllDrives=true`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (res.status === 401 || res.status === 403) {
    throw new Error('AUTH_REQUIRED');
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(
      `Failed to read Google Drive folder (HTTP ${res.status})${
        errText ? `: ${errText.slice(0, 120)}` : ''
      }`
    );
  }

  const data = await res.json();
  const files: PickedDriveItem[] = (data.files || []).filter(
    (f: PickedDriveItem) => !shouldExcludeFile(f.name)
  );
  return files;
};

// ============================================================================
// Fast Metadata-Only File Tree Scanner (For Instant Category Discovery)
// ============================================================================

export const scanGoogleDriveFileTree = async (
  accessToken: string,
  onProgress?: (progress: DriveTreeScanProgress) => void,
  maxFiles = 500
): Promise<{
  treeFiles: DriveTreeFile[];
  foldersCount: number;
  excludedLawCount: number;
}> => {
  const folderMap = new Map<string, { name: string; parentId?: string }>();
  let nextFolderPageToken: string | undefined = undefined;
  let folderPages = 0;

  onProgress?.({
    phase: 'folders',
    foldersCount: 0,
    filesCount: 0,
    message: 'Scanning Google Drive folder structure...',
  });

  do {
    const q = encodeURIComponent(
      `trashed = false and mimeType = 'application/vnd.google-apps.folder'`
    );
    const pageParam = nextFolderPageToken
      ? `&pageToken=${encodeURIComponent(nextFolderPageToken)}`
      : '';
    const url = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=nextPageToken,files(id,name,parents)&pageSize=500&supportsAllDrives=true&includeItemsFromAllDrives=true${pageParam}`;

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (res.status === 401 || res.status === 403) {
      throw new Error('AUTH_REQUIRED');
    }
    if (!res.ok) {
      throw new Error(`Failed to read Google Drive folder tree (HTTP ${res.status})`);
    }
    const data = await res.json();
    for (const folder of data.files || []) {
      if (!shouldExcludeFile(folder.name)) {
        folderMap.set(folder.id, {
          name: folder.name,
          parentId: Array.isArray(folder.parents) ? folder.parents[0] : undefined,
        });
      }
    }
    nextFolderPageToken = data.nextPageToken;
    folderPages++;
    onProgress?.({
      phase: 'folders',
      foldersCount: folderMap.size,
      filesCount: 0,
      message: `Mapped ${folderMap.size} Drive folders...`,
    });
  } while (nextFolderPageToken && folderPages < 3 && folderMap.size < 1500);

  const resolveFolderPath = (parents?: string[]): string => {
    if (!parents || parents.length === 0) return 'My Drive';
    const parts: string[] = [];
    let currentId: string | undefined = parents[0];
    const visited = new Set<string>();
    while (currentId && !visited.has(currentId)) {
      visited.add(currentId);
      const entry = folderMap.get(currentId);
      if (!entry) break;
      parts.unshift(entry.name);
      currentId = entry.parentId;
    }
    return parts.length > 0 ? `My Drive / ${parts.join(' / ')}` : 'My Drive';
  };

  const treeFiles: DriveTreeFile[] = [];
  let nextFilePageToken: string | undefined = undefined;
  let filePages = 0;
  let excludedLawCount = 0;

  onProgress?.({
    phase: 'files',
    foldersCount: folderMap.size,
    filesCount: 0,
    message: `Reading Drive file tree across ${folderMap.size} folders...`,
  });

  do {
    const q = encodeURIComponent(
      `trashed = false and mimeType != 'application/vnd.google-apps.folder'`
    );
    const pageParam = nextFilePageToken
      ? `&pageToken=${encodeURIComponent(nextFilePageToken)}`
      : '';
    const url = `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime desc&fields=nextPageToken,files(id,name,mimeType,modifiedTime,size,parents)&pageSize=300&supportsAllDrives=true&includeItemsFromAllDrives=true${pageParam}`;

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (res.status === 401 || res.status === 403) {
      throw new Error('AUTH_REQUIRED');
    }
    if (!res.ok) {
      throw new Error(`Failed to scan Google Drive file tree (HTTP ${res.status})`);
    }
    const data = await res.json();
    const rawFiles: PickedDriveItem[] = data.files || [];

    for (const f of rawFiles) {
      if (shouldExcludeFile(f.name)) {
        excludedLawCount++;
        continue;
      }
      if (!isSupportedDriveItem(f)) continue;
      const folderPath = resolveFolderPath(f.parents);
      treeFiles.push({
        id: f.id,
        name: f.name,
        mimeType: f.mimeType,
        modifiedTime: f.modifiedTime,
        size: f.size,
        parents: f.parents,
        folderPath,
        fullPath: `${folderPath} / ${f.name}`,
      });
      if (treeFiles.length >= maxFiles) break;
    }

    nextFilePageToken = data.nextPageToken;
    filePages++;
    onProgress?.({
      phase: 'files',
      foldersCount: folderMap.size,
      filesCount: treeFiles.length,
      message: `Mapped ${treeFiles.length} compatible files across ${folderMap.size} folders...`,
    });
  } while (nextFilePageToken && filePages < 3 && treeFiles.length < maxFiles);

  onProgress?.({
    phase: 'mapping',
    foldersCount: folderMap.size,
    filesCount: treeFiles.length,
    message: `File tree mapped (${treeFiles.length} files in ${folderMap.size} folders). Determining categories...`,
  });

  return {
    treeFiles,
    foldersCount: folderMap.size,
    excludedLawCount,
  };
};

const listFolderContents = async (
  folderId: string,
  accessToken: string,
  depth = 0,
  folderLabel = ''
): Promise<PickedDriveItem[]> => {
  if (depth > 4) return [];

  const q = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,mimeType,modifiedTime,size,parents)&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (res.status === 401 || res.status === 403) {
    throw new Error('AUTH_REQUIRED');
  }
  if (!res.ok) {
    throw new Error(
      `Failed to list Drive folder contents (HTTP ${res.status})`
    );
  }

  const data = await res.json();
  const files: PickedDriveItem[] = data.files || [];
  const results: PickedDriveItem[] = [];

  for (const item of files) {
    if (shouldExcludeFile(item.name)) continue;
    if (item.mimeType === 'application/vnd.google-apps.folder') {
      const nextLabel = folderLabel ? `${folderLabel}/${item.name}` : item.name;
      const nested = await listFolderContents(
        item.id,
        accessToken,
        depth + 1,
        nextLabel
      );
      results.push(...nested);
    } else {
      results.push({
        ...item,
        fullPath: folderLabel ? `${folderLabel}/${item.name}` : item.name,
      });
    }
  }

  return results;
};

/**
 * Scans the user's entire Google Drive for non-trashed readable documents, spreadsheets,
 * JSON chat exports, Markdown notes, text files, PDFs, DOCX, and archives.
 */
export const scanEntireGoogleDrive = async (
  accessToken: string,
  maxFiles = 45,
  onProgress?: (statusText: string) => void,
  onDownloadProgress?: (progress: DriveDownloadProgress) => void
): Promise<DownloadedDriveFile[]> => {
  if (onProgress) {
    onProgress('Scanning Google Drive file tree for documents, notes, and chat logs...');
  }

  const q = encodeURIComponent(
    `trashed = false and mimeType != 'application/vnd.google-apps.folder'`
  );
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime desc&fields=files(id,name,mimeType,modifiedTime,size)&pageSize=150&supportsAllDrives=true&includeItemsFromAllDrives=true`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (res.status === 401 || res.status === 403) {
    throw new Error('AUTH_REQUIRED');
  }
  if (!res.ok) {
    throw new Error(`Failed to scan Google Drive (HTTP ${res.status})`);
  }

  const data = await res.json();
  const allFiles: PickedDriveItem[] = data.files || [];

  const supportedItems = allFiles
    .filter((f) => isSupportedDriveItem(f))
    .slice(0, maxFiles);

  if (onProgress) {
    onProgress(`Found ${supportedItems.length} compatible Drive files. Downloading...`);
  }

  return downloadDriveItems(
    supportedItems,
    accessToken,
    onProgress,
    'drive',
    onDownloadProgress
  );
};

/**
 * Specialized LLM Export Retrieval Agent that searches Google Drive for
 * Gemini / AI Studio, Claude, or ChatGPT exports and downloads them.
 */
export const runDriveExportHunterAgent = async (
  agentType: 'gemini' | 'claude' | 'chatgpt' | 'all',
  accessToken: string,
  onProgress?: (statusText: string) => void
): Promise<DownloadedDriveFile[]> => {
  let queryClause = '';
  let originTag: DownloadedDriveFile['origin'] = 'drive';

  if (agentType === 'gemini') {
    originTag = 'agent-gemini';
    queryClause = `trashed = false and (name contains 'Gemini' or name contains 'AI Studio' or name contains 'Prompt' or name contains 'Takeout' or name contains 'Saved' or mimeType = 'application/vnd.google-apps.document')`;
  } else if (agentType === 'claude') {
    originTag = 'agent-claude';
    queryClause = `trashed = false and (name contains 'claude' or name contains 'Claude' or name contains 'anthropic' or name = 'conversations.json' or name contains 'chat')`;
  } else if (agentType === 'chatgpt') {
    originTag = 'agent-chatgpt';
    queryClause = `trashed = false and (name = 'conversations.json' or name contains 'chatgpt' or name contains 'ChatGPT' or name contains 'openai' or name contains 'export')`;
  } else {
    originTag = 'agent-gemini';
    queryClause = `trashed = false and (name = 'conversations.json' or name contains 'Gemini' or name contains 'AI Studio' or name contains 'Claude' or name contains 'ChatGPT' or name contains 'chat' or name contains 'export')`;
  }

  if (onProgress) {
    onProgress(`Agent scanning Google Drive for ${agentType.toUpperCase()} chat exports...`);
  }

  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
    queryClause
  )}&orderBy=modifiedTime desc&fields=files(id,name,mimeType,modifiedTime)&pageSize=40&supportsAllDrives=true&includeItemsFromAllDrives=true`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (res.status === 401 || res.status === 403) {
    throw new Error('AUTH_REQUIRED');
  }
  if (!res.ok) {
    throw new Error(`Export retrieval agent failed (HTTP ${res.status})`);
  }

  const data = await res.json();
  const matched: PickedDriveItem[] = (data.files || []).slice(0, 25);

  if (matched.length === 0) {
    return [];
  }

  return downloadDriveItems(matched, accessToken, onProgress, originTag);
};

export const downloadDriveItems = async (
  items: PickedDriveItem[],
  accessToken: string,
  onProgress?: (statusText: string) => void,
  origin: DownloadedDriveFile['origin'] = 'drive',
  onDownloadProgress?: (progress: DriveDownloadProgress) => void
): Promise<DownloadedDriveFile[]> => {
  const flatFiles: PickedDriveItem[] = [];

  for (const item of items) {
    if (item.mimeType === 'application/vnd.google-apps.folder') {
      if (onProgress) onProgress(`Scanning Drive folder "${item.name}"...`);
      onDownloadProgress?.({
        current: 0,
        total: Math.max(1, items.length),
        fileName: item.name,
        phase: 'expanding',
      });
      const folderFiles = await listFolderContents(
        item.id,
        accessToken,
        0,
        item.name
      );
      flatFiles.push(...folderFiles);
    } else {
      flatFiles.push(item);
    }
  }

  const eligibleFiles = flatFiles.filter(
    (file) => !shouldExcludeFile(file.name) && isSupportedDriveItem(file)
  );

  const concurrency = 6;
  const downloaded: DownloadedDriveFile[] = [];

  for (let batchStart = 0; batchStart < eligibleFiles.length; batchStart += concurrency) {
    const batch = eligibleFiles.slice(batchStart, batchStart + concurrency);
    const batchPromises = batch.map(async (file, idxWithinBatch) => {
      const i = batchStart + idxWithinBatch;
      const isGoogleDoc = file.mimeType === 'application/vnd.google-apps.document';
      const isGoogleSheet =
        file.mimeType === 'application/vnd.google-apps.spreadsheet';
      const isGoogleSlides =
        file.mimeType === 'application/vnd.google-apps.presentation';
      const isZip =
        file.name.toLowerCase().endsWith('.zip') ||
        file.mimeType === 'application/zip' ||
        file.mimeType === 'application/x-zip-compressed';

      if (onProgress) {
        onProgress(
          `Downloading (${i + 1}/${eligibleFiles.length}): ${file.name}...`
        );
      }
      onDownloadProgress?.({
        current: i + 1,
        total: eligibleFiles.length,
        fileName: file.name,
        phase: 'downloading',
      });

      if (isGoogleDoc || isGoogleSlides) {
        const res = await fetch(
          `https://www.googleapis.com/drive/v3/files/${file.id}/export?mimeType=text/plain`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        if (res.status === 401 || res.status === 403) {
          throw new Error('AUTH_REQUIRED');
        }
        if (!res.ok) return null;
        const text = await res.text();
        return {
          name: file.name.endsWith('.txt') ? file.name : `${file.name}.txt`,
          data: text,
          origin,
          driveId: file.id,
          folderPath: file.fullPath,
        };
      } else if (isGoogleSheet) {
        const res = await fetch(
          `https://www.googleapis.com/drive/v3/files/${file.id}/export?mimeType=text/csv`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        if (res.status === 401 || res.status === 403) {
          throw new Error('AUTH_REQUIRED');
        }
        if (!res.ok) return null;
        const text = await res.text();
        return {
          name: file.name.endsWith('.csv') ? file.name : `${file.name}.csv`,
          data: text,
          origin,
          driveId: file.id,
          folderPath: file.fullPath,
        };
      } else {
        const res = await fetch(
          `https://www.googleapis.com/drive/v3/files/${file.id}?alt=media&supportsAllDrives=true`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        if (res.status === 401 || res.status === 403) {
          throw new Error('AUTH_REQUIRED');
        }
        if (!res.ok) return null;
        const buffer = await res.arrayBuffer();
        return {
          name: file.name,
          data: buffer,
          isZip,
          origin,
          driveId: file.id,
          folderPath: file.fullPath,
        };
      }
    });

    const results = await Promise.all(batchPromises);
    for (const r of results) {
      if (r) downloaded.push(r);
    }
  }

  onDownloadProgress?.({
    current: eligibleFiles.length,
    total: eligibleFiles.length,
    fileName: 'Completed',
    phase: 'complete',
  });

  return downloaded;
};

/**
 * Multi-format LLM Export Parser (Claude, ChatGPT, Gemini / AI Studio / Takeout).
 * Converts raw JSON exports into structured human-readable transcripts.
 */
export const parseLLMExportText = (filename: string, rawText: string): string => {
  try {
    const trimmed = rawText.trim();
    if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
      return rawText;
    }
    const normalized = normalizeRawExport(filename, trimmed);
    if (normalized.records.length > 0) {
      return normalized.records
        .map((rec) => formatUnifiedRecordAsTranscript(rec))
        .join('\n\n============================================================\n\n');
    }
    return rawText;
  } catch {
    return rawText;
  }
};

export const openDrivePickerAndImport = async (): Promise<
  { name: string; content: string }[]
> => {
  const { getAccessToken, googleSignIn } = await import('../lib/firebase');
  let token = await getAccessToken();
  if (!token) {
    const res = await googleSignIn();
    token = res?.accessToken || null;
  }
  if (!token) {
    throw new Error('Google Drive authentication is required to import playbooks.');
  }

  const pickedItems = await new Promise<PickedDriveItem[]>((resolve) => {
    openGoogleDrivePicker(
      token!,
      (items) => resolve(items),
      () => resolve([])
    );
  });

  if (pickedItems.length === 0) return [];

  const downloaded = await downloadDriveItems(pickedItems, token);
  const decoder = new TextDecoder('utf-8');

  return downloaded.map((f) => ({
    name: f.name,
    content:
      typeof f.data === 'string'
        ? f.data
        : decoder.decode(new Uint8Array(f.data)),
  }));
};
