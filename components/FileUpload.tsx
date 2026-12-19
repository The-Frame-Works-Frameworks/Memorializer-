import React, { useState, useCallback, useEffect, useRef } from 'react';
import type {
  UploadedFile,
  ProposedDriveCategory,
  DriveTreeFile,
} from '../types';
import {
  UploadIcon,
  FileIcon,
  CodeBracketIcon,
  LinkIcon,
  FileTextIcon,
  FolderIcon,
  PlusIcon,
  TrashIcon,
  RocketIcon,
  SparklesIcon,
  LayersIcon,
} from './Icons';
import {
  initAuth,
  googleSignIn,
  getAccessToken,
  subscribeToAccessToken,
  clearAccessToken,
} from '../lib/firebase';
import {
  openGoogleDrivePicker,
  downloadDriveItems,
  scanEntireGoogleDrive,
  scanGoogleDriveFileTree,
  runDriveExportHunterAgent,
  parseLLMExportText,
  PickedDriveItem,
  DownloadedDriveFile,
  DriveDownloadProgress,
} from '../services/driveService';
import {
  proposeCategoriesFromFiles,
  proposeCategoriesFromDriveTree,
  transcribeAudioBase64,
} from '../services/geminiService';
import type { User } from 'firebase/auth';
import JSZip from 'jszip';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';

import * as pdfjsLib from 'pdfjs-dist';
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js`;
const pdfjs = pdfjsLib;

interface FileUploadProps {
  onFilesChange: (files: UploadedFile[]) => void;
  onApprovedCategoriesChange?: (categories: ProposedDriveCategory[]) => void;
  onInspectRawFile?: (
    file: UploadedFile,
    initialTab?: 'raw' | 'markdown' | 'summary' | 'deliverables'
  ) => void;
  onProceedToTreeSynthesis?: () => void;
}

const ACCEPTED_EXTENSIONS =
  /\.(json|txt|md|html|js|ts|tsx|jsx|py|csv|yaml|xml|pdf|docx|xlsx|xls|log|rtf|sql|sh)$/i;
const AUDIO_EXTENSIONS = /\.(mp3|wav|m4a|webm|ogg|aac|flac)$/i;

export const FileUpload: React.FC<FileUploadProps> = ({
  onFilesChange,
  onApprovedCategoriesChange,
  onInspectRawFile,
  onProceedToTreeSynthesis,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingMessage, setProcessingMessage] = useState<string>(
    'Processing files...'
  );
  const [showImport, setShowImport] = useState(false);
  const [showPaste, setShowPaste] = useState(false);
  const [importContent, setImportContent] = useState('');
  const [pasteContent, setPasteContent] = useState('');
  const [importStatus, setImportStatus] = useState<{
    msg: string;
    type: 'error' | 'success';
  } | null>(null);

  // Google Drive Auth & Picker state
  const [needsAuth, setNeedsAuth] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Full Google Drive File Tree Scan & Category Proposal state
  const [proposedCategories, setProposedCategories] = useState<
    ProposedDriveCategory[]
  >([]);
  const [driveTreeFiles, setDriveTreeFiles] = useState<DriveTreeFile[]>([]);
  const [driveTreeStats, setDriveTreeStats] = useState<{
    foldersCount: number;
    filesCount: number;
    excludedLawCount: number;
  } | null>(null);
  const [drivePipelineStage, setDrivePipelineStage] = useState<
    | 'idle'
    | 'auth'
    | 'scanning-tree'
    | 'proposing-categories'
    | 'awaiting-category-upload'
    | 'downloading'
    | 'complete'
  >('idle');
  const [downloadProgress, setDownloadProgress] =
    useState<DriveDownloadProgress | null>(null);
  const [isProposingCategories, setIsProposingCategories] = useState(false);
  const [newCustomCatTitle, setNewCustomCatTitle] = useState('');
  const [newCustomCatDesc, setNewCustomCatDesc] = useState('');

  const uploadedFilesRef = useRef<UploadedFile[]>(uploadedFiles);
  useEffect(() => {
    uploadedFilesRef.current = uploadedFiles;
  }, [uploadedFiles]);

  // Phone / Folder file input refs
  const phoneFilesInputRef = useRef<HTMLInputElement | null>(null);
  const folderTreeInputRef = useRef<HTMLInputElement | null>(null);
  const agentFileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeAgentUploadType, setActiveAgentUploadType] = useState<
    'agent-gemini' | 'agent-claude' | 'agent-chatgpt'
  >('agent-gemini');

  useEffect(() => {
    const unsubAuth = initAuth(
      (authedUser, accessToken) => {
        setUser(authedUser);
        setToken(accessToken);
        setNeedsAuth(false);
      },
      () => {
        setNeedsAuth(true);
      }
    );
    const unsubToken = subscribeToAccessToken((newToken) => {
      setToken(newToken);
      setNeedsAuth(!newToken);
    });
    return () => {
      unsubAuth();
      unsubToken();
    };
  }, []);

  const updateProposedCategories = (next: ProposedDriveCategory[]) => {
    setProposedCategories(next);
    if (onApprovedCategoriesChange) {
      onApprovedCategoriesChange(next);
    }
  };

  // Helper to extract text from different formats (including Claude, ChatGPT, Gemini exports, PDFs, DOCX, Sheets, Audio)
  const extractContent = async (
    filename: string,
    data: ArrayBuffer | string
  ): Promise<string> => {
    const ext = filename.split('.').pop()?.toLowerCase() || '';

    if (typeof data === 'string') {
      return parseLLMExportText(filename, data);
    }

    try {
      // Transcribe audio files (e.g. phone voice memos) via gemini-3.5-transcribe
      if (AUDIO_EXTENSIONS.test(filename)) {
        const bytes = new Uint8Array(data);
        let binary = '';
        for (let i = 0; i < bytes.byteLength; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
        const base64Audio = btoa(binary);
        const mimeMap: Record<string, string> = {
          mp3: 'audio/mp3',
          wav: 'audio/wav',
          m4a: 'audio/mp4',
          webm: 'audio/webm',
          ogg: 'audio/ogg',
        };
        const transcript = await transcribeAudioBase64(
          base64Audio,
          mimeMap[ext] || 'audio/mp3',
          `Transcribe this audio file (${filename}) accurately.`
        );
        return `--- AUDIO TRANSCRIPT (${filename}) ---\n${transcript}`;
      }

      if (ext === 'json' || filename.toLowerCase().includes('conversation')) {
        const rawText = new TextDecoder('utf-8').decode(data);
        return parseLLMExportText(filename, rawText);
      }

      if (ext === 'pdf') {
        const loadingTask = pdfjs.getDocument({ data });
        const pdf = await loadingTask.promise;
        let fullText = '';
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const textContent = await page.getTextContent();
          const pageText = textContent.items
            .map((item: any) => item.str)
            .join(' ');
          fullText += `--- Page ${i} ---\n${pageText}\n\n`;
        }
        return fullText;
      } else if (ext === 'docx') {
        const result = await mammoth.extractRawText({ arrayBuffer: data });
        return result.value;
      } else if (ext === 'xlsx' || ext === 'xls') {
        const workbook = XLSX.read(data, { type: 'array' });
        let fullText = '';
        workbook.SheetNames.forEach((sheetName) => {
          const sheet = workbook.Sheets[sheetName];
          const csv = XLSX.utils.sheet_to_csv(sheet);
          fullText += `--- Sheet: ${sheetName} ---\n${csv}\n\n`;
        });
        return fullText;
      } else {
        const raw = new TextDecoder('utf-8').decode(data);
        return parseLLMExportText(filename, raw);
      }
    } catch (e) {
      console.error(`Error parsing ${filename}:`, e);
      return `[Error extracting content from ${filename}: ${(e as Error).message}]`;
    }
  };

  const processBufferOrZip = async (
    name: string,
    data: ArrayBuffer | string,
    isZip?: boolean,
    origin: UploadedFile['origin'] = 'local'
  ): Promise<UploadedFile[]> => {
    const results: UploadedFile[] = [];
    if (isZip && typeof data !== 'string') {
      try {
        const zip = await JSZip.loadAsync(data);
        const entries = Object.keys(zip.files);
        for (const filename of entries) {
          const zipEntry = zip.files[filename];
          if (
            zipEntry.dir ||
            filename.includes('__MACOSX') ||
            filename.split('/').pop()?.startsWith('.')
          ) {
            continue;
          }
          if (
            ACCEPTED_EXTENSIONS.test(filename) ||
            AUDIO_EXTENSIONS.test(filename)
          ) {
            const buffer = await zipEntry.async('arraybuffer');
            const content = await extractContent(filename, buffer);
            const cleanName = filename.split('/').pop() || filename;
            results.push({ name: cleanName, content, origin });
          }
        }
      } catch (zipErr) {
        console.error(`Failed to unzip file ${name}:`, zipErr);
      }
    } else if (
      ACCEPTED_EXTENSIONS.test(name) ||
      AUDIO_EXTENSIONS.test(name) ||
      typeof data === 'string'
    ) {
      try {
        const content = await extractContent(name, data);
        results.push({ name, content, origin });
      } catch (readErr) {
        console.error(`Failed to read file ${name}:`, readErr);
      }
    }
    return results;
  };

  const runCategoryDiscoveryOnFiles = async (filesToAnalyze: UploadedFile[]) => {
    if (filesToAnalyze.length === 0) return;
    setIsProposingCategories(true);
    setProcessingMessage(
      'AI is analyzing discovered files and proposing Categories for your review...'
    );
    try {
      const proposed = await proposeCategoriesFromFiles(filesToAnalyze);
      updateProposedCategories(proposed);
    } catch (err) {
      console.error('Category proposal failed:', err);
    } finally {
      setIsProposingCategories(false);
    }
  };

  const appendExtractedFiles = async (
    newFiles: UploadedFile[],
    proposeCategories = false
  ) => {
    const current = uploadedFilesRef.current;
    const existingNames = new Set(current.map((f) => f.name));
    const dedupedNew = newFiles.filter((f) => !existingNames.has(f.name));
    const combined = [...current, ...dedupedNew];
    uploadedFilesRef.current = combined;
    setUploadedFiles(combined);
    onFilesChange(combined);

    if (proposeCategories && combined.length > 0) {
      await runCategoryDiscoveryOnFiles(combined);
    }
  };

  const processFiles = useCallback(
    async (
      files: FileList,
      origin: UploadedFile['origin'] = 'local',
      autoPropose = false
    ) => {
      setIsProcessing(true);
      setProcessingMessage(
        origin === 'phone'
          ? 'Ingesting phone files, documents & transcribing voice memos...'
          : 'Processing files (extracting text from docs/pdf/sheets/exports)...'
      );
      const fileList = Array.from(files);
      const processedFiles: UploadedFile[] = [];

      try {
        for (let i = 0; i < fileList.length; i++) {
          const file = fileList[i];
          setProcessingMessage(
            `Processing (${i + 1}/${fileList.length}): ${file.name}...`
          );
          const isZip =
            file.name.endsWith('.zip') ||
            file.type === 'application/zip' ||
            file.type === 'application/x-zip-compressed';
          if (
            isZip ||
            ACCEPTED_EXTENSIONS.test(file.name) ||
            AUDIO_EXTENSIONS.test(file.name) ||
            file.type.startsWith('text/')
          ) {
            const buffer = await file.arrayBuffer();
            const extracted = await processBufferOrZip(
              file.name,
              buffer,
              isZip,
              origin
            );
            processedFiles.push(...extracted);
          }
        }

        await appendExtractedFiles(processedFiles, autoPropose);
        setImportStatus({
          msg: `Ingested ${processedFiles.length} file(s) ready for A.D.A.M.S BRAIN synthesis.`,
          type: 'success',
        });
      } catch (error) {
        console.error('Global file processing error:', error);
      } finally {
        setIsProcessing(false);
      }
    },
    [uploadedFiles, onFilesChange]
  );

  const processDownloadedDriveFiles = async (
    downloadedFiles: DownloadedDriveFile[],
    proposeCategoriesAfter = false
  ) => {
    const processedFiles: UploadedFile[] = [];
    for (const item of downloadedFiles) {
      setProcessingMessage(`Extracting content from ${item.name}...`);
      const extracted = await processBufferOrZip(
        item.name,
        item.data,
        item.isZip,
        item.origin || 'drive'
      );
      processedFiles.push(...extracted);
    }

    if (processedFiles.length === 0) {
      setImportStatus({
        msg: 'No supported chat logs or documents found in the selected Google Drive items.',
        type: 'error',
      });
      return;
    }

    await appendExtractedFiles(processedFiles, proposeCategoriesAfter);
    setImportStatus({
      msg: `Imported ${processedFiles.length} file(s) from Google Drive.${
        proposeCategoriesAfter
          ? ' Review and customize the proposed categories below!'
          : ''
      }`,
      type: 'success',
    });
  };

  const ensureDriveAccessToken = async (
    forceConsent = false
  ): Promise<string | null> => {
    if (!forceConsent) {
      const existing = token || (await getAccessToken());
      if (existing) {
        setNeedsAuth(false);
        return existing;
      }
    }

    setDrivePipelineStage('auth');
    setProcessingMessage('Waiting for Google Drive sign-in & permissions...');
    setIsLoggingIn(true);
    try {
      const result = await googleSignIn(forceConsent);
      if (!result?.accessToken) {
        setImportStatus({
          msg: 'Google sign-in did not return a Drive access token. Click Sign in with Google and allow Drive permissions.',
          type: 'error',
        });
        setDrivePipelineStage('idle');
        return null;
      }
      setToken(result.accessToken);
      setUser(result.user);
      setNeedsAuth(false);
      return result.accessToken;
    } catch (err: any) {
      setImportStatus({
        msg:
          err?.message ||
          'Google sign-in was cancelled or blocked by popup blocker.',
        type: 'error',
      });
      setDrivePipelineStage('idle');
      return null;
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handlePickedDriveItems = useCallback(
    async (items: PickedDriveItem[], activeToken: string) => {
      if (items.length === 0) return;
      setIsProcessing(true);
      setImportStatus(null);
      setDrivePipelineStage('downloading');
      setDownloadProgress({
        current: 0,
        total: items.length,
        fileName: items[0]?.name || 'Drive folder',
        phase: 'expanding',
      });
      setProcessingMessage(
        `Expanding ${items.length} selected Drive item(s) and downloading files...`
      );

      try {
        const downloadedFiles = await downloadDriveItems(
          items,
          activeToken,
          (statusText) => setProcessingMessage(statusText),
          'drive',
          (prog) => setDownloadProgress(prog)
        );
        await processDownloadedDriveFiles(
          downloadedFiles,
          driveTreeFiles.length === 0
        );
        setDrivePipelineStage('complete');
      } catch (err: any) {
        if (err instanceof Error && err.message === 'AUTH_REQUIRED') {
          clearAccessToken();
          setNeedsAuth(true);
          setImportStatus({
            msg: 'Google Drive session expired or lacked Drive scope. Re-authorizing...',
            type: 'error',
          });
          const refreshed = await ensureDriveAccessToken(true);
          if (refreshed) {
            await handlePickedDriveItems(items, refreshed);
            return;
          }
        } else {
          setImportStatus({
            msg: `Google Drive import failed: ${(err as Error).message}`,
            type: 'error',
          });
        }
        setDrivePipelineStage('idle');
      } finally {
        setIsProcessing(false);
        setDownloadProgress(null);
      }
    },
    [driveTreeFiles.length]
  );

  // Fast Two-Stage Google Drive File Tree Scan -> Category Selection -> Selective Upload
  const handleScanDriveTreeForCategories = async () => {
    setImportStatus(null);
    let activeToken = await ensureDriveAccessToken(false);
    if (!activeToken) return;

    setIsProcessing(true);
    setDownloadProgress(null);
    setDrivePipelineStage('scanning-tree');
    setProcessingMessage('Scanning Google Drive file tree metadata...');

    const runTreeScan = async (tok: string) => {
      const treeResult = await scanGoogleDriveFileTree(tok, (prog) => {
        setProcessingMessage(prog.message);
        setDriveTreeStats({
          foldersCount: prog.foldersCount,
          filesCount: prog.filesCount,
          excludedLawCount: 0,
        });
      });

      setDriveTreeFiles(treeResult.treeFiles);
      setDriveTreeStats({
        foldersCount: treeResult.foldersCount,
        filesCount: treeResult.treeFiles.length,
        excludedLawCount: treeResult.excludedLawCount,
      });

      if (treeResult.treeFiles.length === 0) {
        setImportStatus({
          msg: 'No compatible documents, notes, or chat logs found in your Google Drive tree.',
          type: 'error',
        });
        setDrivePipelineStage('idle');
        return;
      }

      setDrivePipelineStage('proposing-categories');
      setIsProposingCategories(true);
      setProcessingMessage(
        `Mapped ${treeResult.treeFiles.length} files across ${treeResult.foldersCount} folders. Grouping categories from file tree...`
      );
      const proposed = await proposeCategoriesFromDriveTree(
        treeResult.treeFiles
      );
      updateProposedCategories(proposed);
      setDrivePipelineStage('awaiting-category-upload');
      setImportStatus({
        msg: `Scanned ${treeResult.treeFiles.length} files across ${treeResult.foldersCount} folders! Check or deny categories below, then click "Upload Approved Categories".`,
        type: 'success',
      });
    };

    try {
      await runTreeScan(activeToken);
    } catch (err: any) {
      if (err instanceof Error && err.message === 'AUTH_REQUIRED') {
        clearAccessToken();
        setNeedsAuth(true);
        const refreshed = await ensureDriveAccessToken(true);
        if (refreshed) {
          try {
            await runTreeScan(refreshed);
            return;
          } catch (retryErr: any) {
            setImportStatus({
              msg: `Drive tree scan failed after re-auth: ${retryErr.message}`,
              type: 'error',
            });
          }
        }
      } else {
        setImportStatus({
          msg: `Drive file tree scan failed: ${err.message}`,
          type: 'error',
        });
      }
      setDrivePipelineStage('idle');
    } finally {
      setIsProposingCategories(false);
      setIsProcessing(false);
    }
  };

  // Resolve which DriveTreeFiles belong to currently approved categories
  const getApprovedDriveTreeFiles = useCallback((): DriveTreeFile[] => {
    if (driveTreeFiles.length === 0) return [];
    const approvedCats = proposedCategories.filter((c) => c.approved);
    if (approvedCats.length === 0) return [];

    const byId = new Map<string, DriveTreeFile>();
    const treeById = new Map(driveTreeFiles.map((tf) => [tf.id, tf]));
    const treeByName = new Map<string, DriveTreeFile[]>();
    for (const tf of driveTreeFiles) {
      const key = tf.name.toLowerCase();
      if (!treeByName.has(key)) treeByName.set(key, []);
      treeByName.get(key)!.push(tf);
    }

    for (const cat of approvedCats) {
      for (const id of cat.matchedFileIds || []) {
        const found = treeById.get(id);
        if (found) byId.set(found.id, found);
      }
      for (const fname of cat.matchedFileNames || []) {
        const matches = treeByName.get(fname.toLowerCase()) || [];
        for (const m of matches) byId.set(m.id, m);
      }
      for (const hint of cat.folderHints || []) {
        const lowerHint = hint.toLowerCase();
        for (const tf of driveTreeFiles) {
          if (tf.folderPath.toLowerCase().startsWith(lowerHint)) {
            byId.set(tf.id, tf);
          }
        }
      }
    }

    return Array.from(byId.values());
  }, [driveTreeFiles, proposedCategories]);

  // Download & stage only the files from approved Drive categories
  const handleUploadApprovedDriveCategories = async () => {
    const selectedTreeFiles = getApprovedDriveTreeFiles();
    if (selectedTreeFiles.length === 0) {
      setImportStatus({
        msg: 'Approve at least one category with matched Drive files before uploading.',
        type: 'error',
      });
      return;
    }

    const activeToken = await ensureDriveAccessToken(false);
    if (!activeToken) return;

    const batchLimit = 75;
    const filesToDownload = selectedTreeFiles.slice(0, batchLimit);

    setImportStatus(null);
    setIsProcessing(true);
    setDrivePipelineStage('downloading');
    setDownloadProgress({
      current: 0,
      total: filesToDownload.length,
      fileName: filesToDownload[0]?.name || 'Drive files',
      phase: 'downloading',
    });
    setProcessingMessage(
      `Uploading ${filesToDownload.length} Drive file(s) from approved categories...`
    );

    try {
      const pickedItems: PickedDriveItem[] = filesToDownload.map((f) => ({
        id: f.id,
        name: f.name,
        mimeType: f.mimeType,
        modifiedTime: f.modifiedTime,
        size: f.size,
        fullPath: f.fullPath,
      }));
      const downloaded = await downloadDriveItems(
        pickedItems,
        activeToken,
        (statusText) => setProcessingMessage(statusText),
        'drive',
        (prog) => setDownloadProgress(prog)
      );
      await processDownloadedDriveFiles(downloaded, false);
      setDrivePipelineStage('complete');
    } catch (err: any) {
      if (err instanceof Error && err.message === 'AUTH_REQUIRED') {
        clearAccessToken();
        setNeedsAuth(true);
        const refreshed = await ensureDriveAccessToken(true);
        if (refreshed) {
          setImportStatus({
            msg: 'Drive permissions refreshed. Click "Upload & Stage Approved Categories" again to download.',
            type: 'success',
          });
        }
      } else {
        setImportStatus({
          msg: `Category upload failed: ${err.message}`,
          type: 'error',
        });
      }
      setDrivePipelineStage('awaiting-category-upload');
    } finally {
      setIsProcessing(false);
      setDownloadProgress(null);
    }
  };

  // Quick Sync Recent Drive Files (direct download + categories)
  const handleScanEntireDrive = async () => {
    setImportStatus(null);
    const activeToken = await ensureDriveAccessToken(false);
    if (!activeToken) return;

    setIsProcessing(true);
    setDrivePipelineStage('downloading');
    setDownloadProgress({
      current: 0,
      total: 45,
      fileName: 'Scanning recent Drive files...',
      phase: 'expanding',
    });
    try {
      const downloaded = await scanEntireGoogleDrive(
        activeToken,
        45,
        (statusText) => setProcessingMessage(statusText),
        (prog) => setDownloadProgress(prog)
      );
      await processDownloadedDriveFiles(downloaded, true);
      setDrivePipelineStage('complete');
    } catch (err: any) {
      if (err instanceof Error && err.message === 'AUTH_REQUIRED') {
        clearAccessToken();
        setNeedsAuth(true);
        setImportStatus({
          msg: 'Session expired. Please re-authorize Google Drive.',
          type: 'error',
        });
      } else {
        setImportStatus({
          msg: `Drive sync failed: ${err.message}`,
          type: 'error',
        });
      }
      setDrivePipelineStage('idle');
    } finally {
      setIsProcessing(false);
      setDownloadProgress(null);
    }
  };

  // Run LLM Export Hunter Agent on Google Drive
  const handleRunDriveExportAgent = async (
    agentType: 'gemini' | 'claude' | 'chatgpt' | 'all'
  ) => {
    setImportStatus(null);
    const activeToken = await ensureDriveAccessToken(false);
    if (!activeToken) return;

    setIsProcessing(true);
    setDrivePipelineStage('downloading');
    try {
      const downloaded = await runDriveExportHunterAgent(
        agentType,
        activeToken,
        (statusText) => setProcessingMessage(statusText)
      );
      if (downloaded.length === 0) {
        setImportStatus({
          msg: `No ${agentType.toUpperCase()} export files found in Google Drive. You can also upload a local export file using the button on the card.`,
          type: 'error',
        });
        setDrivePipelineStage('idle');
      } else {
        await processDownloadedDriveFiles(downloaded, true);
        setDrivePipelineStage('complete');
      }
    } catch (err: any) {
      setImportStatus({
        msg: `Agent scan error: ${err.message}`,
        type: 'error',
      });
      setDrivePipelineStage('idle');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleLoginAndOpenDrive = async (openPickerAfterLogin = true) => {
    setImportStatus(null);
    const activeToken = await ensureDriveAccessToken(false);
    if (!activeToken) return;
    if (openPickerAfterLogin) {
      await openGoogleDrivePicker(
        activeToken,
        (items) => {
          handlePickedDriveItems(items, activeToken);
        },
        () => {
          setImportStatus({
            msg: 'Google Drive folder picker closed.',
            type: 'success',
          });
        }
      );
    } else {
      setImportStatus({
        msg: 'Google Drive connected! Click "Scan Drive Tree & Select Categories" or "Pick Drive Folders / Files".',
        type: 'success',
      });
    }
  };

  const handleOpenDrivePicker = async () => {
    setImportStatus(null);
    const activeToken = await ensureDriveAccessToken(false);
    if (!activeToken) return;

    try {
      await openGoogleDrivePicker(
        activeToken,
        (items) => {
          handlePickedDriveItems(items, activeToken);
        },
        () => {
          setImportStatus({
            msg: 'Drive folder picker closed.',
            type: 'success',
          });
        }
      );
    } catch (err) {
      setImportStatus({
        msg: `Could not open Drive browser: ${(err as Error).message}`,
        type: 'error',
      });
    }
  };

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        processFiles(e.dataTransfer.files, 'local', false);
      }
    },
    [processFiles]
  );

  const handleAddCustomProposedCategory = () => {
    if (!newCustomCatTitle.trim()) return;
    const titleText = newCustomCatTitle.trim();
    const descText =
      newCustomCatDesc.trim() || 'User-defined custom category for ingestion';
    const tokens = `${titleText} ${descText}`
      .toLowerCase()
      .split(/[\s,;/]+/)
      .filter((t) => t.length >= 3);

    let matchedNames = uploadedFiles.map((f) => f.name);
    let matchedIds: string[] | undefined = undefined;

    if (driveTreeFiles.length > 0) {
      const treeMatches =
        tokens.length > 0
          ? driveTreeFiles.filter((tf) =>
              tokens.some(
                (tok) =>
                  tf.name.toLowerCase().includes(tok) ||
                  tf.folderPath.toLowerCase().includes(tok)
              )
            )
          : driveTreeFiles;
      const effective = treeMatches.length > 0 ? treeMatches : driveTreeFiles;
      matchedNames = Array.from(new Set(effective.map((m) => m.name)));
      matchedIds = Array.from(new Set(effective.map((m) => m.id)));
    }

    const customCat: ProposedDriveCategory = {
      id: `custom-cat-${Date.now()}`,
      title: titleText,
      description: descText,
      matchedFileNames: matchedNames,
      matchedFileIds: matchedIds,
      approved: true,
      isCustom: true,
    };
    updateProposedCategories([customCat, ...proposedCategories]);
    setNewCustomCatTitle('');
    setNewCustomCatDesc('');
  };

  const handleManualImport = async () => {
    setImportStatus(null);
    const text = importContent.trim();
    if (!text) return;

    try {
      const parsedTranscript = parseLLMExportText('imported-export.json', text);
      const newFile: UploadedFile = {
        name: `llm-export-${Date.now()}.txt`,
        content: parsedTranscript,
        origin: 'paste',
      };
      await appendExtractedFiles([newFile], false);
      setImportStatus({
        msg: 'Successfully parsed and staged LLM export payload.',
        type: 'success',
      });
      setImportContent('');
      setShowImport(false);
    } catch (e) {
      setImportStatus({ msg: (e as Error).message, type: 'error' });
    }
  };

  const handlePasteSubmit = async () => {
    setImportStatus(null);
    const text = pasteContent.trim();
    if (!text) return;

    const newFile: UploadedFile = {
      name: `pasted-content-${new Date().getTime()}.txt`,
      content: parseLLMExportText('pasted.txt', text),
      origin: 'paste',
    };

    await appendExtractedFiles([newFile], false);
    setPasteContent('');
    setShowPaste(false);
    setImportStatus({ msg: 'Content successfully staged.', type: 'success' });
  };

  return (
    <div className="w-full max-w-5xl flex flex-col items-center">
      <h2 className="text-3xl sm:text-5xl font-display font-bold mb-2 text-parchment tracking-tight uppercase">
        Universal Knowledge Ingestion Hub
      </h2>
      <p className="mb-8 text-gold/70 font-mono tracking-[0.2em] uppercase text-[10px]">
        Full Google Drive Scanner • Gemini / Claude / ChatGPT Export Agents • Phone & Folder Mass Ingest
      </p>

      {/* Hidden specialized inputs */}
      <input
        ref={phoneFilesInputRef}
        type="file"
        multiple
        accept="*/*"
        onChange={(e) =>
          e.target.files && processFiles(e.target.files, 'phone', true)
        }
        className="hidden"
      />
      <input
        ref={folderTreeInputRef}
        type="file"
        multiple
        // @ts-ignore
        webkitdirectory="true"
        directory="true"
        onChange={(e) =>
          e.target.files && processFiles(e.target.files, 'phone', true)
        }
        className="hidden"
      />
      <input
        ref={agentFileInputRef}
        type="file"
        multiple
        accept=".zip,.json,.txt,.md,.html"
        onChange={(e) =>
          e.target.files &&
          processFiles(e.target.files, activeAgentUploadType, true)
        }
        className="hidden"
      />

      {/* Primary Drag & Drop Zone */}
      <div
        onDrop={handleDrop}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onDragEnter={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDragging(false);
        }}
        className={`relative w-full p-10 sm:p-12 border border-dashed rounded-sm transition-all duration-300 group ${
          isDragging
            ? 'border-gold bg-gold/10'
            : 'border-gold/30 bg-charcoal/40 hover:bg-charcoal/70 hover:border-gold/60'
        }`}
      >
        <input
          type="file"
          multiple
          onChange={(e) =>
            e.target.files && processFiles(e.target.files, 'local', false)
          }
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
          id="file-upload"
          accept=".zip,.json,.txt,.md,.html,.pdf,.docx,.xlsx,.xls,.mp3,.wav,.m4a,.webm"
        />
        <label
          htmlFor="file-upload"
          className="flex flex-col items-center justify-center text-center cursor-pointer"
        >
          <div className="w-14 h-14 mb-4 rounded-sm flex items-center justify-center bg-void text-gold border border-gold/30">
            <UploadIcon className="w-6 h-6" />
          </div>
          <p className="text-xl font-display text-parchment mb-1 uppercase tracking-wide">
            Deposit Files, Archives, Docs, or Audio Memos
          </p>
          <p className="text-[11px] text-slate-400 font-mono tracking-widest uppercase">
            Drag & Drop or Click • Preserves Full Original Documents for Reading
          </p>
        </label>
      </div>

      {/* SECTION 1: GOOGLE DRIVE FILE TREE SCAN + PICKER */}
      <div className="w-full mt-6 bg-charcoal/60 border border-gold/30 rounded-sm p-5">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start gap-3 text-left">
            <div className="w-10 h-10 rounded-sm bg-gold/15 border border-gold/30 flex items-center justify-center text-gold shrink-0">
              <FolderIcon className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-display uppercase tracking-wider text-parchment">
                  Google Drive File-Tree Scanner &amp; Folder Picker
                </h3>
                {!needsAuth && token && (
                  <span className="text-[9px] font-mono uppercase px-2 py-0.5 bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 rounded-sm">
                    Connected{user?.email ? `: ${user.email}` : ''}
                  </span>
                )}
              </div>
              <p className="text-xs font-mono text-slate-400 mt-1">
                Fast Scan inspects your Drive file tree first (seconds!) so you can approve or deny categories before downloading, or browse folders directly with the Drive Folder Picker.
              </p>
              <div className="mt-2 flex items-center gap-1.5 text-[9px] font-mono text-amber-500 uppercase tracking-tighter">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                Security Filter Active: &quot;law&quot; files excluded by user policy
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {needsAuth || !token ? (
              <button
                type="button"
                onClick={() => handleLoginAndOpenDrive(false)}
                disabled={isLoggingIn || isProcessing}
                className="gsi-material-button flex items-center gap-2.5 bg-white text-slate-800 hover:bg-slate-100 disabled:opacity-50 px-4 py-2 rounded-sm text-xs font-medium shadow transition-all cursor-pointer"
              >
                <div className="w-4 h-4 flex-shrink-0">
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    className="w-full h-full block"
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                </div>
                <span>{isLoggingIn ? 'Signing in...' : 'Sign in with Google'}</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={handleScanDriveTreeForCategories}
              disabled={isProcessing || isLoggingIn}
              className="px-4 py-2 bg-gold/20 hover:bg-gold/30 border border-gold text-gold disabled:opacity-50 text-xs font-mono uppercase tracking-widest rounded-sm flex items-center gap-2 transition-all cursor-pointer"
            >
              <RocketIcon className="w-3.5 h-3.5" />
              Scan Drive Tree &amp; Select Categories
            </button>

            <button
              type="button"
              onClick={handleOpenDrivePicker}
              disabled={isProcessing || isLoggingIn}
              className="px-4 py-2 bg-void hover:border-gold/50 border border-white/20 text-parchment disabled:opacity-50 text-xs font-mono uppercase tracking-widest rounded-sm flex items-center gap-2 transition-all cursor-pointer"
            >
              <FolderIcon className="w-3.5 h-3.5 text-gold" />
              Pick Drive Folders / Files
            </button>

            <button
              type="button"
              onClick={handleScanEntireDrive}
              disabled={isProcessing || isLoggingIn}
              className="px-4 py-2 bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500 text-emerald-400 disabled:opacity-50 text-xs font-mono uppercase tracking-widest rounded-sm flex items-center gap-2 transition-all cursor-pointer"
            >
              <RocketIcon className="w-3.5 h-3.5" />
              Quick Sync Recent Drive
            </button>
          </div>
        </div>

        {/* Live Drive Pipeline Progress Bar */}
        {(drivePipelineStage !== 'idle' || isProcessing || isProposingCategories) && (
          <div className="mt-4 pt-4 border-t border-white/10 text-left space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-wider">
              <div className="flex items-center gap-2 flex-wrap">
                {[
                  { id: 'auth', label: '1. Authorize' },
                  { id: 'scanning-tree', label: '2. Scan Tree' },
                  { id: 'proposing-categories', label: '3. Categories' },
                  { id: 'downloading', label: '4. Upload Files' },
                  { id: 'complete', label: '5. Staged' },
                ].map((step) => {
                  const active = drivePipelineStage === step.id || (step.id === 'proposing-categories' && drivePipelineStage === 'awaiting-category-upload');
                  return (
                    <span
                      key={step.id}
                      className={`px-2 py-0.5 rounded-sm border ${
                        active
                          ? 'bg-gold/25 border-gold text-gold font-semibold'
                          : 'bg-void/60 border-white/10 text-slate-400'
                      }`}
                    >
                      {step.label}
                    </span>
                  );
                })}
              </div>
              {driveTreeStats && (
                <span className="text-slate-300">
                  {driveTreeStats.foldersCount} folders • {driveTreeStats.filesCount} compatible files
                </span>
              )}
            </div>

            {downloadProgress && downloadProgress.total > 0 && (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-mono text-emerald-300">
                  <span className="truncate">
                    {downloadProgress.phase === 'expanding'
                      ? `Scanning folder: ${downloadProgress.fileName}`
                      : `Uploading (${downloadProgress.current}/${downloadProgress.total}): ${downloadProgress.fileName}`}
                  </span>
                  <span>
                    {Math.min(
                      100,
                      Math.round(
                        (downloadProgress.current / downloadProgress.total) * 100
                      )
                    )}
                    %
                  </span>
                </div>
                <div className="w-full h-2 bg-void rounded-full overflow-hidden border border-white/10">
                  <div
                    className="h-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all duration-300"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.max(
                          6,
                          Math.round(
                            (downloadProgress.current / downloadProgress.total) * 100
                          )
                        )
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {(isProcessing || isProposingCategories) && (
              <div className="text-xs font-mono text-gold animate-pulse">
                {processingMessage}
              </div>
            )}
          </div>
        )}
      </div>

      {/* SECTION 2: LLM EXPORT RETRIEVAL AGENTS & PHONE MASS INGEST */}
      <div className="w-full mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* LLM Export Retrieval Agents Card */}
        <div className="bg-charcoal/50 border border-white/10 rounded-sm p-5 text-left flex flex-col justify-between">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-gold mb-1">
              Autonomous Retrieval Agents
            </div>
            <h3 className="text-base font-display text-parchment uppercase tracking-wide">
              Gemini, Claude & ChatGPT Export Agents
            </h3>
            <p className="text-xs font-mono text-slate-400 mt-1">
              Dispatch specialized agents to hunt Google Drive for exported chat logs or parse local export archives (Claude `conversations.json`, Gemini Takeout/AI Studio, ChatGPT).
            </p>
          </div>

          <div className="mt-4 space-y-2">
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleRunDriveExportAgent('gemini')}
                disabled={isProcessing}
                className="px-2.5 py-2 bg-void border border-gold/30 hover:bg-gold/15 text-gold text-[10px] font-mono uppercase tracking-wider rounded-sm cursor-pointer"
              >
                Hunt Gemini Drive
              </button>
              <button
                type="button"
                onClick={() => handleRunDriveExportAgent('claude')}
                disabled={isProcessing}
                className="px-2.5 py-2 bg-void border border-amber-500/30 hover:bg-amber-500/15 text-amber-300 text-[10px] font-mono uppercase tracking-wider rounded-sm cursor-pointer"
              >
                Hunt Claude Drive
              </button>
              <button
                type="button"
                onClick={() => handleRunDriveExportAgent('chatgpt')}
                disabled={isProcessing}
                className="px-2.5 py-2 bg-void border border-emerald-500/30 hover:bg-emerald-500/15 text-emerald-300 text-[10px] font-mono uppercase tracking-wider rounded-sm cursor-pointer"
              >
                Hunt ChatGPT Drive
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setActiveAgentUploadType('agent-gemini');
                  agentFileInputRef.current?.click();
                }}
                className="px-2 py-1.5 bg-charcoal border border-white/10 hover:border-gold/40 text-slate-300 text-[10px] font-mono uppercase rounded-sm cursor-pointer"
              >
                + Gemini Export File
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveAgentUploadType('agent-claude');
                  agentFileInputRef.current?.click();
                }}
                className="px-2 py-1.5 bg-charcoal border border-white/10 hover:border-amber-400/40 text-slate-300 text-[10px] font-mono uppercase rounded-sm cursor-pointer"
              >
                + Claude Export File
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveAgentUploadType('agent-chatgpt');
                  agentFileInputRef.current?.click();
                }}
                className="px-2 py-1.5 bg-charcoal border border-white/10 hover:border-emerald-400/40 text-slate-300 text-[10px] font-mono uppercase rounded-sm cursor-pointer"
              >
                + ChatGPT Export File
              </button>
            </div>
          </div>
        </div>

        {/* Phone & Device Folder Mass Ingest Card */}
        <div className="bg-charcoal/50 border border-white/10 rounded-sm p-5 text-left flex flex-col justify-between">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-gold mb-1">
              Mobile & Local Storage
            </div>
            <h3 className="text-base font-display text-parchment uppercase tracking-wide">
              Ingest All Phone Files & Device Folders
            </h3>
            <p className="text-xs font-mono text-slate-400 mt-1">
              Select all files from your phone storage (Notes, Downloads, PDFs, Docs, Voice Memos with automatic AI audio transcription) or ingest an entire folder tree at once.
            </p>
          </div>

          <div className="mt-4 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => phoneFilesInputRef.current?.click()}
              disabled={isProcessing}
              className="flex-1 px-4 py-2.5 bg-gold/15 border border-gold/40 hover:bg-gold/25 text-gold text-xs font-mono uppercase tracking-widest rounded-sm cursor-pointer"
            >
              Ingest All Phone Files
            </button>
            <button
              type="button"
              onClick={() => folderTreeInputRef.current?.click()}
              disabled={isProcessing}
              className="flex-1 px-4 py-2.5 bg-void border border-white/20 hover:border-gold/40 text-parchment text-xs font-mono uppercase tracking-widest rounded-sm cursor-pointer"
            >
              Ingest Entire Folder Tree
            </button>
          </div>
        </div>
      </div>

      {/* Paste Raw Content / Import JSON Toggles */}
      <div className="w-full mt-4 flex flex-wrap justify-between items-center gap-3">
        {uploadedFiles.length > 0 && (
          <button
            type="button"
            onClick={() => runCategoryDiscoveryOnFiles(uploadedFiles)}
            disabled={isProposingCategories || isProcessing}
            className="text-[10px] font-mono uppercase tracking-widest px-3 py-1.5 rounded-sm border border-gold/40 bg-gold/10 text-gold hover:bg-gold/20 cursor-pointer"
          >
            {isProposingCategories
              ? 'Discovering Categories...'
              : 'Preview & Customize Proposed Categories for Staged Files'}
          </button>
        )}

        <div className="flex gap-3 ml-auto">
          <button
            onClick={() => {
              setShowPaste(!showPaste);
              setShowImport(false);
            }}
            className={`text-[10px] font-mono uppercase tracking-widest flex items-center gap-2 transition-all px-3 py-1.5 rounded-sm border cursor-pointer ${
              showPaste
                ? 'bg-gold/20 text-gold border-gold'
                : 'text-slate-400 border-white/10 hover:border-gold/30 hover:text-parchment'
            }`}
          >
            <FileTextIcon className="w-3 h-3" />
            {showPaste ? 'Cancel Paste' : 'Paste Raw Content'}
          </button>
          <button
            onClick={() => {
              setShowImport(!showImport);
              setShowPaste(false);
            }}
            className={`text-[10px] font-mono uppercase tracking-widest flex items-center gap-2 transition-all px-3 py-1.5 rounded-sm border cursor-pointer ${
              showImport
                ? 'bg-gold/20 text-gold border-gold'
                : 'text-slate-400 border-white/10 hover:border-gold/30 hover:text-parchment'
            }`}
          >
            <CodeBracketIcon className="w-3 h-3" />
            {showImport ? 'Hide Export JSON Paste' : 'Paste Claude / Gemini / ChatGPT JSON'}
          </button>
        </div>
      </div>

      {importStatus && (
        <div
          className={`w-full mt-4 text-xs font-mono px-4 py-2.5 rounded-sm border text-left ${
            importStatus.type === 'error'
              ? 'text-red-300 bg-red-950/40 border-red-800/50'
              : 'text-emerald-300 bg-emerald-950/40 border-emerald-800/50'
          }`}
        >
          {importStatus.msg}
        </div>
      )}

      {showPaste && (
        <div className="w-full mt-4 p-5 bg-charcoal/60 rounded-sm border border-gold/30 text-left">
          <label className="block text-[10px] uppercase tracking-[0.2em] font-mono text-gold mb-2">
            Paste Raw Notes, Chat Transcript, or Document:
          </label>
          <textarea
            value={pasteContent}
            onChange={(e) => setPasteContent(e.target.value)}
            placeholder="Paste any chat log, document, or note here..."
            className="w-full h-56 bg-void border border-white/15 rounded-sm p-4 text-xs font-mono text-parchment focus:outline-none focus:border-gold"
          />
          <div className="flex justify-end mt-3">
            <button
              onClick={handlePasteSubmit}
              className="px-6 py-2 bg-gold/20 border border-gold text-gold text-xs font-mono uppercase tracking-widest rounded-sm cursor-pointer"
            >
              Stage Pasted Document
            </button>
          </div>
        </div>
      )}

      {showImport && (
        <div className="w-full mt-4 p-5 bg-charcoal/60 rounded-sm border border-gold/30 text-left">
          <label className="block text-[10px] uppercase tracking-[0.2em] font-mono text-gold mb-2 flex items-center gap-2">
            <LinkIcon className="w-3 h-3" />
            Paste Claude / Gemini / ChatGPT Export JSON:
          </label>
          <textarea
            value={importContent}
            onChange={(e) => setImportContent(e.target.value)}
            placeholder="Paste raw JSON from Claude conversations.json, ChatGPT conversations.json, or Gemini AI Studio..."
            className="w-full h-40 bg-void border border-white/15 rounded-sm p-4 text-xs font-mono text-parchment focus:outline-none focus:border-gold"
          />
          <div className="flex justify-end mt-3">
            <button
              onClick={handleManualImport}
              className="px-6 py-2 bg-gold/20 border border-gold text-gold text-xs font-mono uppercase tracking-widest rounded-sm cursor-pointer"
            >
              Parse & Stage Export
            </button>
          </div>
        </div>
      )}

      {(isProcessing || isProposingCategories) && (
        <div className="mt-5 text-gold text-xs font-mono animate-pulse">
          {processingMessage}
        </div>
      )}

      {/* SECTION 3: INTERACTIVE CATEGORY PROPOSAL & APPROVAL WORKBENCH */}
      {proposedCategories.length > 0 && (
        <div className="w-full mt-8 p-6 bg-charcoal/70 border border-gold/40 rounded-sm text-left space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-gold">
                Interactive Category Selection {driveTreeFiles.length > 0 ? '(From Drive File Tree)' : ''}
              </span>
              <h3 className="text-xl font-display text-parchment uppercase mt-0.5">
                Discovered Categories ({proposedCategories.filter((c) => c.approved).length} Approved / {proposedCategories.length} Total)
              </h3>
              <p className="text-xs font-mono text-slate-400">
                {driveTreeFiles.length > 0
                  ? 'Select or deny which Drive categories to upload, or add a custom category, then click Upload & Stage Approved Categories.'
                  : 'Approve or deny discovered categories, remove unwanted ones, or add your own custom categories before synthesizing your A.D.A.M.S BRAIN.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {driveTreeFiles.length > 0 && (
                <button
                  type="button"
                  onClick={handleUploadApprovedDriveCategories}
                  disabled={isProcessing || getApprovedDriveTreeFiles().length === 0}
                  className="px-4 py-2 text-xs font-mono uppercase tracking-wider bg-emerald-600/25 hover:bg-emerald-600/35 border border-emerald-400 text-emerald-200 disabled:opacity-40 rounded-sm flex items-center gap-2 cursor-pointer"
                >
                  <UploadIcon className="w-3.5 h-3.5" />
                  Upload &amp; Stage Approved ({Math.min(75, getApprovedDriveTreeFiles().length)} files)
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  updateProposedCategories(
                    proposedCategories.map((c) => ({ ...c, approved: true }))
                  )
                }
                className="px-3 py-1.5 text-[10px] font-mono uppercase border border-gold/40 text-gold rounded-sm cursor-pointer"
              >
                Approve All
              </button>
              <button
                type="button"
                onClick={() =>
                  updateProposedCategories(
                    proposedCategories.map((c) => ({ ...c, approved: false }))
                  )
                }
                className="px-3 py-1.5 text-[10px] font-mono uppercase border border-white/15 text-slate-400 rounded-sm cursor-pointer"
              >
                Deny All
              </button>
            </div>
          </div>

          {/* Add Custom Category Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-void/80 p-3.5 border border-white/10 rounded-sm">
            <input
              type="text"
              value={newCustomCatTitle}
              onChange={(e) => setNewCustomCatTitle(e.target.value)}
              placeholder="Add Custom Category Title..."
              className="bg-charcoal border border-white/15 rounded-sm px-3 py-2 text-xs font-mono text-parchment"
            />
            <input
              type="text"
              value={newCustomCatDesc}
              onChange={(e) => setNewCustomCatDesc(e.target.value)}
              placeholder="Custom Category Description / Rule..."
              className="bg-charcoal border border-white/15 rounded-sm px-3 py-2 text-xs font-mono text-parchment"
            />
            <button
              type="button"
              onClick={handleAddCustomProposedCategory}
              className="px-4 py-2 bg-gold/15 border border-gold/40 text-gold text-xs font-mono uppercase tracking-widest rounded-sm flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <PlusIcon className="w-3.5 h-3.5" /> Add Custom Category
            </button>
          </div>

          {/* Proposed Category Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {proposedCategories.map((cat) => (
              <div
                key={cat.id}
                className={`p-4 rounded-sm border transition-all flex flex-col justify-between gap-3 ${
                  cat.approved
                    ? 'bg-void/90 border-gold/40'
                    : 'bg-void/40 border-white/10 opacity-60'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cat.approved}
                        onChange={() =>
                          updateProposedCategories(
                            proposedCategories.map((c) =>
                              c.id === cat.id
                                ? { ...c, approved: !c.approved }
                                : c
                            )
                          )
                        }
                        className="accent-[#d4af37] w-4 h-4"
                      />
                      <span className="font-display text-base text-parchment uppercase">
                        {cat.title}
                      </span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-[9px] font-mono uppercase px-2 py-0.5 rounded-sm border ${
                          cat.approved
                            ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                            : 'bg-red-950/60 border-red-500/40 text-red-300'
                        }`}
                      >
                        {cat.approved ? 'Approved' : 'Denied'}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateProposedCategories(
                            proposedCategories.filter((c) => c.id !== cat.id)
                          )
                        }
                        className="p-1 text-slate-500 hover:text-red-400 cursor-pointer"
                        title="Subtract / Remove Category"
                      >
                        <TrashIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs font-mono text-slate-400 mt-1.5">
                    {cat.description}
                  </p>
                </div>

                {cat.matchedFileNames.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-2 border-t border-white/5">
                    {cat.matchedFileNames.slice(0, 5).map((fname, idx) => (
                      <span
                        key={idx}
                        className="text-[10px] font-mono px-2 py-0.5 bg-charcoal border border-white/10 text-slate-300 rounded-sm truncate max-w-[180px]"
                      >
                        {fname}
                      </span>
                    ))}
                    {cat.matchedFileNames.length > 5 && (
                      <span className="text-[10px] font-mono text-gold">
                        +{cat.matchedFileNames.length - 5} more
                      </span>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 4: STAGED FILES LIST WITH "VIEW FULL DOCUMENT" BUTTON */}
      {uploadedFiles.length > 0 && (
        <div className="w-full mt-8 text-left">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-[11px] uppercase tracking-[0.25em] font-mono text-gold flex items-center gap-2">
              <FileIcon className="w-3.5 h-3.5" /> Staged Source Documents ({uploadedFiles.length})
            </h3>
            <button
              type="button"
              onClick={() => {
                setUploadedFiles([]);
                onFilesChange([]);
                updateProposedCategories([]);
              }}
              className="text-[10px] font-mono uppercase tracking-widest text-slate-500 hover:text-red-400 cursor-pointer"
            >
              Clear Staged Files
            </button>
          </div>
          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-72 overflow-y-auto pr-1 custom-scrollbar">
            {uploadedFiles.map((file, index) => (
              <li
                key={index}
                className="flex items-center justify-between gap-2 bg-charcoal/60 p-3 rounded-sm border border-white/10 hover:border-gold/40 transition-all"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-7 h-7 rounded-sm bg-void border border-white/10 flex items-center justify-center text-gold shrink-0">
                    <FileIcon className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <p
                      className="text-xs font-mono text-parchment truncate"
                      title={file.name}
                    >
                      {file.name}
                    </p>
                    <p className="text-[9px] font-mono uppercase text-slate-500 flex items-center gap-1.5">
                      <span>
                        {file.origin || 'local'} • {file.content.length.toLocaleString()} chars
                      </span>
                      {file.summary && (
                        <span className="text-emerald-400 font-bold">
                          • Summarized
                        </span>
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {onInspectRawFile && (
                    <>
                      <button
                        type="button"
                        onClick={() => onInspectRawFile(file, 'summary')}
                        className="px-2 py-1 text-[9px] font-mono uppercase tracking-wider bg-gold/20 border border-gold text-gold hover:bg-gold/30 rounded-sm flex items-center gap-1 cursor-pointer"
                        title="AI Summarize Conversation Log (Main Points, Decisions, Action Items)"
                      >
                        <SparklesIcon className="w-3 h-3" />
                        AI Summary
                      </button>
                      <button
                        type="button"
                        onClick={() => onInspectRawFile(file, 'deliverables')}
                        className="px-2 py-1 text-[9px] font-mono uppercase tracking-wider bg-emerald-950/60 border border-emerald-500/50 text-emerald-300 hover:bg-emerald-900/50 rounded-sm flex items-center gap-1 cursor-pointer"
                        title="Extract Chronological Deliverables, Delta Context & Copy-Pasteable Annex Tables"
                      >
                        <LayersIcon className="w-3 h-3" />
                        Deliverables
                      </button>
                      <button
                        type="button"
                        onClick={() => onInspectRawFile(file, 'raw')}
                        className="px-2 py-1 text-[9px] font-mono uppercase tracking-wider bg-void border border-white/15 text-slate-300 hover:border-gold/40 hover:text-gold rounded-sm cursor-pointer"
                      >
                        Full Doc
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const next = uploadedFiles.filter((_, idx) => idx !== index);
                      setUploadedFiles(next);
                      onFilesChange(next);
                    }}
                    className="p-1 text-slate-500 hover:text-red-400 cursor-pointer"
                    title="Remove file"
                  >
                    <TrashIcon className="w-3.5 h-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {/* Pop-Up Next-Step Guidance CTA whenever files are staged */}
      {uploadedFiles.length > 0 && !isProcessing && onProceedToTreeSynthesis && (
        <div
          role="region"
          aria-label="Next Step: Grow Living Tree"
          className="fixed bottom-5 right-4 left-4 sm:left-auto sm:w-[470px] z-[95] bg-[#0b0e17]/95 backdrop-blur-md border border-gold/70 rounded-md p-4 shadow-[0_0_45px_rgba(212,175,55,0.28)] animate-fade-in text-left"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm bg-emerald-950/70 border border-emerald-400/50 text-emerald-300 text-[9px] font-mono uppercase tracking-widest">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Next Step Ready • Core Engine
              </div>
              <h4 className="text-sm font-display uppercase tracking-wide text-parchment">
                {uploadedFiles.length} File{uploadedFiles.length === 1 ? '' : 's'} Staged — Grow Your Living Tree
              </h4>
              <p className="text-[11px] font-mono text-slate-300 leading-relaxed">
                Move automatically to the Living Tree and watch the mechanical-digital engine morph your tasks and project branches into butterflies growing the canopy in real time.
              </p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onProceedToTreeSynthesis}
              className="w-full px-4 py-2.5 bg-gradient-to-r from-amber-500/25 via-gold/30 to-emerald-500/25 hover:from-amber-500/35 hover:to-emerald-500/35 border border-gold text-gold font-mono text-xs uppercase tracking-widest rounded-sm flex items-center justify-center gap-2 shadow-[0_0_25px_rgba(212,175,55,0.25)] cursor-pointer transition-all"
            >
              <RocketIcon className="w-4 h-4" />
              Next: Process Corpus &amp; Watch Living Tree Grow →
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
