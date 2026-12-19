import type { SourceDocument } from '../types';

export interface DocumentMatchExcerpt {
  id: string;
  lineNumber: number;
  field: 'content' | 'summary' | 'name';
  text: string;
}

export interface DocumentSearchHit {
  doc: SourceDocument;
  score: number;
  totalMatchCount: number;
  matchedFields: Array<'name' | 'summary' | 'content'>;
  excerpts: DocumentMatchExcerpt[];
}

export interface HighlightSegment {
  text: string;
  matched: boolean;
}

/**
 * Parse a query string into normalized search tokens, supporting quoted phrases
 * like `"sticky royalty"` alongside individual keywords.
 */
export function parseSearchTokens(rawQuery: string): string[] {
  const trimmed = rawQuery.trim();
  if (!trimmed) return [];

  const tokens: string[] = [];
  const regex = /"([^"]+)"|(\S+)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(trimmed)) !== null) {
    const token = (match[1] || match[2] || '').trim().toLowerCase();
    if (token && !tokens.includes(token)) {
      tokens.push(token);
    }
  }
  return tokens;
}

/**
 * Split `text` into matched / unmatched segments for safe React highlighting
 * without dangerouslySetInnerHTML.
 */
export function splitHighlightSegments(
  text: string,
  tokens: string[]
): HighlightSegment[] {
  if (!text || tokens.length === 0) {
    return [{ text, matched: false }];
  }

  const sorted = [...tokens]
    .filter((t) => t.length > 0)
    .sort((a, b) => b.length - a.length);
  if (sorted.length === 0) {
    return [{ text, matched: false }];
  }

  const escaped = sorted.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const pattern = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(pattern);

  const lowerSet = new Set(sorted.map((t) => t.toLowerCase()));
  return parts
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      matched: lowerSet.has(part.toLowerCase()),
    }));
}

function countOccurrences(haystackLower: string, needleLower: string): number {
  if (!needleLower || !haystackLower) return 0;
  let count = 0;
  let pos = 0;
  while (true) {
    const idx = haystackLower.indexOf(needleLower, pos);
    if (idx === -1) break;
    count += 1;
    pos = idx + Math.max(1, needleLower.length);
  }
  return count;
}

function extractLineNumberAtOffset(content: string, offset: number): number {
  if (offset <= 0) return 1;
  let line = 1;
  for (let i = 0; i < offset && i < content.length; i++) {
    if (content.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

function extractExcerptsFromContent(
  content: string,
  contentLower: string,
  tokens: string[],
  maxExcerpts = 3
): DocumentMatchExcerpt[] {
  if (!content || tokens.length === 0) return [];

  const offsets: Array<{ index: number; len: number }> = [];

  for (const token of tokens) {
    let searchFrom = 0;
    let perTokenFound = 0;
    while (perTokenFound < 4) {
      const idx = contentLower.indexOf(token, searchFrom);
      if (idx === -1) break;
      offsets.push({ index: idx, len: token.length });
      searchFrom = idx + Math.max(1, token.length);
      perTokenFound += 1;
    }
  }

  offsets.sort((a, b) => a.index - b.index);

  const chosenWindows: Array<{ start: number; end: number; anchor: number }> = [];
  const halfWindow = 78;

  for (const hit of offsets) {
    if (chosenWindows.length >= maxExcerpts) break;
    const rawStart = Math.max(0, hit.index - halfWindow);
    const rawEnd = Math.min(content.length, hit.index + hit.len + halfWindow);

    const overlaps = chosenWindows.some(
      (w) => rawStart <= w.end + 20 && rawEnd >= w.start - 20
    );
    if (!overlaps) {
      chosenWindows.push({ start: rawStart, end: rawEnd, anchor: hit.index });
    }
  }

  return chosenWindows.map((win, idx) => {
    let snippet = content.slice(win.start, win.end).replace(/\s+/g, ' ').trim();
    if (win.start > 0) snippet = `…${snippet}`;
    if (win.end < content.length) snippet = `${snippet}…`;
    return {
      id: `excerpt-${idx}-${win.anchor}`,
      lineNumber: extractLineNumberAtOffset(content, win.anchor),
      field: 'content',
      text: snippet,
    };
  });
}

/**
 * Perform full-text ranked search across ingested `sourceDocuments`.
 * Uses all normalized query tokens (multi-word queries require all tokens to
 * appear somewhere across the document name, summary metadata, or raw log content).
 */
export function searchSourceDocuments(
  docs: readonly SourceDocument[],
  rawQuery: string,
  options?: {
    originFilter?: string;
    maxExcerptsPerDoc?: number;
  }
): DocumentSearchHit[] {
  const originFilter = options?.originFilter || 'all';
  const maxExcerpts = options?.maxExcerptsPerDoc ?? 3;
  const tokens = parseSearchTokens(rawQuery);
  const fullPhrase = rawQuery.trim().toLowerCase();

  const originFiltered =
    originFilter === 'all'
      ? docs
      : docs.filter((d) => (d.origin || 'local') === originFilter);

  if (tokens.length === 0) {
    return [...originFiltered]
      .sort((a, b) => (b.ingestedAt || '').localeCompare(a.ingestedAt || ''))
      .map((doc) => ({
        doc,
        score: 0,
        totalMatchCount: 0,
        matchedFields: [],
        excerpts: doc.summary?.executiveSummary
          ? [
              {
                id: `summary-${doc.id}`,
                lineNumber: 1,
                field: 'summary',
                text: doc.summary.executiveSummary.slice(0, 180),
              },
            ]
          : doc.content
          ? [
              {
                id: `preview-${doc.id}`,
                lineNumber: 1,
                field: 'content',
                text: doc.content.slice(0, 180).replace(/\s+/g, ' ').trim(),
              },
            ]
          : [],
      }));
  }

  const hits: DocumentSearchHit[] = [];

  for (const doc of originFiltered) {
    const nameLower = (doc.name || '').toLowerCase();
    const summaryText = [
      doc.summary?.title || '',
      doc.summary?.executiveSummary || '',
      doc.summary?.platformDetected || '',
      (doc.summary?.keyEntitiesMentioned || []).join(' '),
      (doc.summary?.mainPoints || []).map((m) => `${m.topic} ${m.summary}`).join(' '),
    ]
      .filter(Boolean)
      .join(' ');
    const summaryLower = summaryText.toLowerCase();
    const content = doc.content || '';
    const contentLower = content.toLowerCase();

    // Every token must match at least one searchable field
    const allTokensMatched = tokens.every(
      (token) =>
        nameLower.includes(token) ||
        summaryLower.includes(token) ||
        contentLower.includes(token)
    );
    if (!allTokensMatched) continue;

    let score = 0;
    let totalMatchCount = 0;
    const matchedFieldsSet = new Set<'name' | 'summary' | 'content'>();

    if (fullPhrase.length > 2) {
      if (nameLower.includes(fullPhrase)) score += 60;
      if (summaryLower.includes(fullPhrase)) score += 35;
      if (contentLower.includes(fullPhrase)) score += 25;
    }

    for (const token of tokens) {
      const nameHits = countOccurrences(nameLower, token);
      const summaryHits = countOccurrences(summaryLower, token);
      const contentHits = countOccurrences(contentLower, token);

      if (nameHits > 0) matchedFieldsSet.add('name');
      if (summaryHits > 0) matchedFieldsSet.add('summary');
      if (contentHits > 0) matchedFieldsSet.add('content');

      totalMatchCount += nameHits + summaryHits + contentHits;
      score += nameHits * 25 + Math.min(summaryHits, 10) * 10 + Math.min(contentHits, 30) * 3;
    }

    const excerpts = extractExcerptsFromContent(content, contentLower, tokens, maxExcerpts);

    if (excerpts.length === 0 && summaryText) {
      const summaryExcerpts = extractExcerptsFromContent(
        summaryText,
        summaryLower,
        tokens,
        1
      );
      summaryExcerpts.forEach((ex) => {
        excerpts.push({ ...ex, field: 'summary' });
      });
    }

    hits.push({
      doc,
      score,
      totalMatchCount,
      matchedFields: Array.from(matchedFieldsSet),
      excerpts,
    });
  }

  hits.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return (b.doc.ingestedAt || '').localeCompare(a.doc.ingestedAt || '');
  });

  return hits;
}
