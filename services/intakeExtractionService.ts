import JSZip from 'jszip';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import * as pdfjsLib from 'pdfjs-dist';
import type { Archive, UploadedFile } from '../types';
import {
  downloadDriveItems,
  openGoogleDrivePicker,
  parseLLMExportText,
  shouldExcludeFile,
} from './driveService';
import { transcribeAudioBase64 } from './geminiService';
import { getAccessToken, googleSignIn, clearAccessToken } from '../lib/firebase';

pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js`;

const ACCEPTED_EXTENSIONS =
  /\.(json|txt|md|html|js|ts|tsx|jsx|py|csv|yaml|xml|pdf|docx|xlsx|xls|log|rtf|sql|sh)$/i;
const AUDIO_EXTENSIONS = /\.(mp3|wav|m4a|webm|ogg|aac|flac)$/i;

export async function extractSingleBufferContent(
  filename: string,
  data: ArrayBuffer | string
): Promise<string> {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  if (typeof data === 'string') {
    return parseLLMExportText(filename, data);
  }

  try {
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

    if (ext === 'pdf') {
      const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(data) });
      const pdf = await loadingTask.promise;
      let fullText = '';
      for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
        const page = await pdf.getPage(pageNum);
        const textContent = await page.getTextContent();
        const pageText = textContent.items
          .map((item: any) => item.str)
          .join(' ');
        fullText += `\n--- Page ${pageNum} ---\n${pageText}`;
      }
      return fullText.trim() || `[Empty PDF: ${filename}]`;
    }

    if (ext === 'docx') {
      const result = await mammoth.extractRawText({ arrayBuffer: data });
      return result.value.trim() || `[Empty DOCX: ${filename}]`;
    }

    if (ext === 'xlsx' || ext === 'xls') {
      const workbook = XLSX.read(data, { type: 'array' });
      let excelText = '';
      workbook.SheetNames.forEach((sheetName) => {
        const sheet = workbook.Sheets[sheetName];
        const csv = XLSX.utils.sheet_to_csv(sheet);
        excelText += `\n--- Sheet: ${sheetName} ---\n${csv}\n`;
      });
      return excelText.trim() || `[Empty Spreadsheet: ${filename}]`;
    }
  } catch (err) {
    console.warn(`Rich extraction fallback for ${filename}:`, err);
  }

  const decoded = new TextDecoder('utf-8', { fatal: false }).decode(data);
  return parseLLMExportText(filename, decoded);
}

export async function extractFilesFromLocalList(
  files: FileList | File[],
  onProgress?: (msg: string) => void
): Promise<UploadedFile[]> {
  const list = Array.from(files);
  const extracted: UploadedFile[] = [];

  for (let i = 0; i < list.length; i++) {
    const file = list[i];
    if (shouldExcludeFile(file.name)) continue;
    onProgress?.(`Reading (${i + 1}/${list.length}): ${file.name}`);

    const isZip =
      file.name.toLowerCase().endsWith('.zip') ||
      file.type === 'application/zip' ||
      file.type === 'application/x-zip-compressed';

    if (isZip) {
      try {
        const buf = await file.arrayBuffer();
        const zip = await JSZip.loadAsync(buf);
        const entries = Object.keys(zip.files);
        for (const name of entries) {
          const entry = zip.files[name];
          if (entry.dir || shouldExcludeFile(name)) continue;
          if (!ACCEPTED_EXTENSIONS.test(name) && !AUDIO_EXTENSIONS.test(name)) {
            continue;
          }
          const cleanName = name.split('/').pop() || name;
          const entryBuf = await entry.async('arraybuffer');
          const content = await extractSingleBufferContent(cleanName, entryBuf);
          extracted.push({ name: cleanName, content, origin: 'local' });
        }
      } catch (err) {
        console.warn(`ZIP extraction error for ${file.name}:`, err);
      }
    } else if (
      ACCEPTED_EXTENSIONS.test(file.name) ||
      AUDIO_EXTENSIONS.test(file.name) ||
      file.type.startsWith('text/')
    ) {
      const buf = await file.arrayBuffer();
      const content = await extractSingleBufferContent(file.name, buf);
      extracted.push({ name: file.name, content, origin: 'local' });
    }
  }

  return extracted;
}

export async function pickAndDownloadDriveFiles(
  onProgress?: (msg: string) => void
): Promise<UploadedFile[] | null> {
  let accessToken = await getAccessToken();
  if (!accessToken) {
    onProgress?.('Connecting Google Drive OAuth...');
    const signRes = await googleSignIn();
    accessToken = signRes?.accessToken || null;
  }
  if (!accessToken) {
    throw new Error('Google Drive authorization is required.');
  }

  return new Promise<UploadedFile[] | null>((resolve, reject) => {
    openGoogleDrivePicker(
      accessToken!,
      async (pickedItems) => {
        if (!pickedItems || pickedItems.length === 0) {
          resolve(null);
          return;
        }
        try {
          onProgress?.(`Downloading ${pickedItems.length} item(s) from Drive...`);
          const downloaded = await downloadDriveItems(
            pickedItems,
            accessToken!,
            onProgress,
            'drive'
          );
          const out: UploadedFile[] = [];
          for (const d of downloaded) {
            if (shouldExcludeFile(d.name)) continue;
            if (d.isZip && d.data instanceof ArrayBuffer) {
              const zip = await JSZip.loadAsync(d.data);
              for (const entryName of Object.keys(zip.files)) {
                const entry = zip.files[entryName];
                if (entry.dir || shouldExcludeFile(entryName)) continue;
                if (!ACCEPTED_EXTENSIONS.test(entryName) && !AUDIO_EXTENSIONS.test(entryName)) {
                  continue;
                }
                const cleanName = entryName.split('/').pop() || entryName;
                const entryBuf = await entry.async('arraybuffer');
                const content = await extractSingleBufferContent(cleanName, entryBuf);
                out.push({ name: cleanName, content, origin: d.origin || 'drive' });
              }
            } else {
              const content = await extractSingleBufferContent(d.name, d.data);
              out.push({ name: d.name, content, origin: d.origin || 'drive' });
            }
          }
          resolve(out);
        } catch (err: any) {
          if (err?.message === 'AUTH_REQUIRED') {
            clearAccessToken();
            reject(new Error('Google Drive session expired. Click Drive again to re-authorize.'));
          } else {
            reject(err);
          }
        }
      },
      () => resolve(null)
    );
  });
}

export function buildDeterministicUploadSummary(
  archive: Archive,
  targetDocNames?: string[]
): string {
  const docs = archive.sourceDocuments || [];
  const latestDocs = targetDocNames && targetDocNames.length > 0
    ? docs.filter((d) => targetDocNames.includes(d.name))
    : docs.slice(0, 3);
  const picked = latestDocs.length > 0 ? latestDocs : docs.slice(0, 3);

  if (picked.length === 0) {
    return 'No source documents have been uploaded yet. Use Upload from Drive or Upload from Local on the left rail to ingest files.';
  }

  const totalWords = picked.reduce(
    (sum, d) => sum + (d.content ? d.content.trim().split(/\s+/).filter(Boolean).length : 0),
    0
  );
  const firstDoc = picked[0];
  const execSummary =
    firstDoc.summary?.executiveSummary ||
    firstDoc.content.replace(/\s+/g, ' ').trim().slice(0, 220);

  const matchedEntities = (archive.entities || [])
    .filter((e) =>
      !e.readOnly &&
      picked.some((d) => (e.sourceFiles || []).includes(d.name))
    )
    .slice(0, 3)
    .map((e) => e.name);

  const docNamesStr = picked.map((d) => d.name).join(', ');
  const entityClause =
    matchedEntities.length > 0
      ? ` It extracted and linked ${matchedEntities.join(', ')}.`
      : '';

  return `Latest upload (${picked.length} file${picked.length === 1 ? '' : 's'}, ~${totalWords.toLocaleString()} words): ${docNamesStr}.${entityClause} ${execSummary}`;
}
