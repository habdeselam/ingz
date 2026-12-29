import { selectModelTier } from '../config/models';
import {
  cefrIndex,
  computeSyntacticSubordinationRate,
  computeUpgradedClipCefr,
  estimateLexicalCoverage,
  estimateSyllablesPerMinute,
} from '../domain/cefr';
import { ListeningQuestionsResponseSchema, YouTubeVideoIdSchema } from '../domain/schemas';
import type {
  CefrLevel,
  ListeningClip,
  ListeningQuestion,
  ReductionWindow,
  TranscriptSegment,
} from '../domain/types';
import { sha256Hex, stableId } from '../lib/hash';
import { defaultMockCoachRepository } from '../repositories/mockCoachRepository';
import type { CoachRepository } from '../repositories/types';
import type { LLMAdapter } from './adapters/llmAdapter';
import {
  MockYouTubeTranscriptProvider,
  type LiveClipIngestParams,
  type LiveClipIngestResult,
  type TranscriptProvider,
  type YouTubeCandidate,
} from './adapters/youtubeAdapter';

export const MIN_CLIP_SEC = 45;
export const MAX_CLIP_SEC = 90;

const KNOWN_IDIOMS_AND_SLANG = [
  'cut corners',
  'bite the bullet',
  'on the fence',
  'fork where',
  'sweet spot',
  'call a spade a spade',
  'hill actually worth dying on',
  'reading the room',
  'hail mary',
  'wind up',
  'winding you up',
  'throw shade',
  'swiss army knife',
  'deadpan',
  'chasing ghosts',
  'rolling with the punch',
  'hold water',
  'poke holes',
  'switches off',
  'in a heartbeat',
  'down the stretch',
  'cobbled together',
  'blow up',
  'kick in',
  'heavy lifting',
  'break a sweat',
  'gloss over',
  'glossed over',
];

export interface SlicedTranscript {
  startSec: number;
  endSec: number;
  durationSec: number;
  segments: TranscriptSegment[];
  text: string;
}

const CONNECTED_SPEECH_PATTERNS: ReadonlyArray<{
  regex: RegExp;
  writtenForm: string;
  reducedHint: string;
  processLabel: string;
}> = [
  {
    regex: /\ba lot of\b/i,
    writtenForm: 'a lot of',
    reducedHint: 'uh-lo-ɾuv',
    processLabel: 'Flapping + Weak Form',
  },
  {
    regex: /\bgoing to\b/i,
    writtenForm: 'going to',
    reducedHint: 'gonna /gənə/',
    processLabel: 'Reduction / Elision',
  },
  {
    regex: /\bgot to\b/i,
    writtenForm: 'got to',
    reducedHint: 'go-ɾa /gɑːɾə/',
    processLabel: 'Flapping / Reduction',
  },
  {
    regex: /\bwould you\b/i,
    writtenForm: 'would you',
    reducedHint: '/wʊdʒʊ/',
    processLabel: 'Coalescence',
  },
  {
    regex: /\bkind of\b/i,
    writtenForm: 'kind of',
    reducedHint: 'kinda /kaɪndə/',
    processLabel: 'Weak Form',
  },
  {
    regex: /\bwant to\b/i,
    writtenForm: 'want to',
    reducedHint: 'wanna /wɒnə/',
    processLabel: 'Elision / Assimilation',
  },
  {
    regex: /\bhave to\b/i,
    writtenForm: 'have to',
    reducedHint: '/hæftə/',
    processLabel: 'Devoicing / Weak Form',
  },
];

/**
 * Extracts 1-2 short 3-8s "Window on Speech" reduction segments for post-submission micro-decoding.
 */
export function extractReductionWindows(
  segments: TranscriptSegment[],
  clipStartSec: number,
): ReductionWindow[] {
  const windows: ReductionWindow[] = [];
  for (const seg of segments) {
    if (windows.length >= 2) break;
    const match = CONNECTED_SPEECH_PATTERNS.find((p) => p.regex.test(seg.text));
    if (!match) continue;
    const start = Math.max(clipStartSec, Math.floor(seg.startSec));
    const end = Math.min(start + 8, Math.max(start + 4, Math.ceil(seg.startSec + seg.durationSec)));
    windows.push({
      startSec: start,
      endSec: end,
      writtenForm: match.writtenForm,
      reducedHint: match.reducedHint,
      processLabel: match.processLabel,
      transcriptSnippet: seg.text.trim(),
    });
  }

  if (windows.length === 0 && segments.length > 0) {
    const first = segments[0];
    const start = Math.max(clipStartSec, Math.floor(first.startSec));
    const end = Math.min(
      start + 6,
      Math.max(start + 4, Math.ceil(first.startSec + first.durationSec)),
    );
    windows.push({
      startSec: start,
      endSec: end,
      writtenForm: first.text.trim().split(/\s+/).slice(0, 4).join(' ') || 'opening phrase',
      reducedHint: 'listen for linked stress & weak function words',
      processLabel: 'Connected Speech',
      transcriptSnippet: first.text.trim(),
    });
  }
  return windows;
}

export class YouTubePipelineService {
  private readonly transcriptProvider: TranscriptProvider;
  private readonly llm: LLMAdapter;
  private readonly repository: CoachRepository;
  private readonly mockCatalog = new MockYouTubeTranscriptProvider();

  constructor(
    transcriptProvider: TranscriptProvider,
    llm: LLMAdapter,
    repository: CoachRepository = defaultMockCoachRepository,
  ) {
    this.transcriptProvider = transcriptProvider;
    this.llm = llm;
    this.repository = repository;
  }

  public async fetchCandidateVideos(
    targetCefr: CefrLevel,
    interests: string[],
    seenAccents: string[] = [],
  ): Promise<YouTubeCandidate[]> {
    const all = this.mockCatalog.getSeededCandidates();
    const targetIdx = cefrIndex(targetCefr);
    const interestSet = new Set(interests.map((tag) => tag.toLowerCase()));
    const seenAccentSet = new Set(seenAccents.map((a) => a.toLowerCase()));
    const rotateAccents = targetIdx >= cefrIndex('B2');

    return [...all].sort((a, b) => {
      const aOverlap = a.topicTags.filter((tag) => interestSet.has(tag.toLowerCase())).length;
      const bOverlap = b.topicTags.filter((tag) => interestSet.has(tag.toLowerCase())).length;
      const aDist = Math.abs(cefrIndex(a.cefrHint) - targetIdx);
      const bDist = Math.abs(cefrIndex(b.cefrHint) - targetIdx);
      if (aDist !== bDist) return aDist - bDist;
      if (rotateAccents) {
        const aUnseen = seenAccentSet.has(a.accentRegion.toLowerCase()) ? 1 : 0;
        const bUnseen = seenAccentSet.has(b.accentRegion.toLowerCase()) ? 1 : 0;
        if (aUnseen !== bUnseen) return aUnseen - bUnseen;
      }
      return bOverlap - aOverlap;
    });
  }

  /**
   * Carves a sentence-aligned slice STRICTLY between 45 and 90 seconds inclusive.
   * Returns null if source transcript cannot reach at least 45 seconds.
   */
  public sliceTranscript(
    segments: TranscriptSegment[],
    minSec = MIN_CLIP_SEC,
    maxSec = MAX_CLIP_SEC,
    startIndex = 0,
  ): SlicedTranscript | null {
    if (segments.length === 0) return null;
    const boundedMin = Math.max(MIN_CLIP_SEC, minSec);
    const boundedMax = Math.min(MAX_CLIP_SEC, maxSec);
    const safeStartIdx = Math.max(0, Math.min(startIndex, segments.length - 1));

    const first = segments[safeStartIdx];
    const startSec = Math.floor(first.startSec);
    const selected: TranscriptSegment[] = [];
    let endSec = startSec;

    for (let i = safeStartIdx; i < segments.length; i += 1) {
      const seg = segments[i];
      const segEnd = Math.ceil(seg.startSec + seg.durationSec);
      const candidateDuration = segEnd - startSec;
      if (candidateDuration > boundedMax && selected.length > 0) {
        break;
      }
      if (candidateDuration <= boundedMax) {
        selected.push(seg);
        endSec = segEnd;
      }
      if (candidateDuration >= boundedMin && candidateDuration >= 60) {
        break;
      }
    }

    const durationSec = endSec - startSec;
    if (durationSec < boundedMin) {
      // Try starting earlier if startIndex left insufficient runway.
      if (safeStartIdx > 0) {
        return this.sliceTranscript(segments, minSec, maxSec, 0);
      }
      return null;
    }

    const clampedEnd = Math.min(endSec, startSec + boundedMax);
    const finalDuration = clampedEnd - startSec;
    if (finalDuration < MIN_CLIP_SEC || finalDuration > MAX_CLIP_SEC) {
      return null;
    }

    return {
      startSec,
      endSec: clampedEnd,
      durationSec: finalDuration,
      segments: selected,
      text: selected.map((s) => s.text.trim()).join(' '),
    };
  }

  public estimateWpm(transcriptText: string, durationSec: number): number {
    if (durationSec <= 0) return 0;
    const words = transcriptText.trim().split(/\s+/).filter(Boolean).length;
    return Math.round((words / durationSec) * 60);
  }

  /**
   * Analyzes slang & idiom density alongside WPM so clip difficulty reflects
   * BOTH speaking speed AND idiomatic load.
   */
  public analyzeSlangDensity(transcriptText: string): {
    slangDensityScore: number;
    idiomCount: number;
    idiomsFound: string[];
  } {
    const lower = transcriptText.toLowerCase();
    const idiomsFound = KNOWN_IDIOMS_AND_SLANG.filter((phrase) => lower.includes(phrase));
    const wordCount = Math.max(1, lower.split(/\s+/).filter(Boolean).length);
    const slangDensityScore = Math.min(
      1,
      Math.round(((idiomsFound.length * 14) / wordCount) * 1000) / 1000,
    );
    return {
      slangDensityScore,
      idiomCount: idiomsFound.length,
      idiomsFound,
    };
  }

  public async verifyClipDifficulty(
    slice: SlicedTranscript,
    candidate: YouTubeCandidate,
  ): Promise<ListeningClip> {
    YouTubeVideoIdSchema.parse(candidate.youtubeVideoId);
    const wpm = this.estimateWpm(slice.text, slice.durationSec);
    const spm = estimateSyllablesPerMinute(slice.text, slice.durationSec);
    const lexicalCoverage = estimateLexicalCoverage(slice.text);
    const subordinationRate = computeSyntacticSubordinationRate(slice.text);
    const slang = this.analyzeSlangDensity(slice.text);
    const verifiedCefr = computeUpgradedClipCefr({
      wpm,
      spm,
      lexicalCoverage,
      slangDensityScore: slang.slangDensityScore,
      idiomCount: slang.idiomCount,
      speakerCount: 1,
      subordinationRate,
    });
    const reductionWindows = extractReductionWindows(slice.segments, slice.startSec);
    const contentHash = await sha256Hex(
      `clip:${candidate.youtubeVideoId}:${slice.startSec}:${slice.endSec}:${verifiedCefr}`,
    );

    const cached = await this.repository.getListeningClipByHash(contentHash);
    if (cached) return cached;

    const clip: ListeningClip = {
      id: stableId('clip'),
      youtubeVideoId: candidate.youtubeVideoId,
      title: candidate.title,
      speakerLabel: candidate.speakerLabel,
      accentRegion: candidate.accentRegion,
      startSec: slice.startSec,
      endSec: slice.endSec,
      durationSec: slice.durationSec,
      sourceDurationSec: candidate.sourceDurationSec ?? null,
      publishedAt: candidate.publishedAt ?? null,
      transcriptText: slice.text,
      transcriptSegments: slice.segments,
      transcriptSource: this.transcriptProvider.source,
      wpm,
      spm,
      lexicalCoverage,
      speakerCount: 1,
      reductionWindows,
      slangDensityScore: slang.slangDensityScore,
      idiomCount: slang.idiomCount,
      verifiedCefr,
      topicTags: candidate.topicTags,
      contentHash,
    };

    return this.repository.upsertListeningClip(clip);
  }

  public async buildClipFromCandidate(
    candidate: YouTubeCandidate,
    startIndex = 0,
  ): Promise<ListeningClip | null> {
    const segments = await this.transcriptProvider.fetchTranscript(candidate.youtubeVideoId);
    const slice = this.sliceTranscript(segments, MIN_CLIP_SEC, MAX_CLIP_SEC, startIndex);
    if (!slice) return null;
    return this.verifyClipDifficulty(slice, candidate);
  }

  public async ingestLiveClip(params: LiveClipIngestParams): Promise<LiveClipIngestResult> {
    if (!this.transcriptProvider.ingestLiveClip) {
      throw new Error('Live clip ingestion is not supported by the active transcript provider.');
    }
    return this.transcriptProvider.ingestLiveClip(params);
  }

  /**
   * Generates implicit-meaning comprehension questions + summary prompt.
   * Cached by normalized SHA-256 hash of (videoId, startSec, endSec, verifiedCefr)
   * so repeated learners reuse the cached question set with zero extra LLM calls.
   */
  public async generateQuestions(
    clip: ListeningClip,
    targetCefr: CefrLevel,
  ): Promise<{ data: ListeningQuestion; fromCache: boolean }> {
    const cacheHash = await sha256Hex(
      `lq:v2:${clip.youtubeVideoId}:${clip.startSec}:${clip.endSec}:${clip.verifiedCefr}:${targetCefr}`,
    );
    const cached = await this.repository.getListeningQuestionsByHash(cacheHash);
    if (cached) {
      return { data: cached, fromCache: true };
    }

    if (this.repository.mode === 'supabase' && this.transcriptProvider.ingestLiveClip) {
      const ingested = await this.transcriptProvider.ingestLiveClip({
        videoId: clip.youtubeVideoId,
        targetCefr,
      });
      return { data: ingested.questionSet, fromCache: false };
    }

    const slang = this.analyzeSlangDensity(clip.transcriptText);
    const res = await this.llm.completeJson({
      tier: selectModelTier('daily'),
      task: 'listening_questions',
      systemPrompt:
        'Generate implicit-meaning listening comprehension questions (inference, speaker attitude, implied consequence) plus a summary prompt. Return strict JSON.',
      userPrompt: JSON.stringify({
        title: clip.title,
        wpm: clip.wpm,
        slangDensityScore: clip.slangDensityScore,
        idiomCount: clip.idiomCount,
        idiomsFound: slang.idiomsFound,
        verifiedCefr: clip.verifiedCefr,
        transcriptText: clip.transcriptText,
      }),
    });

    const parsed = ListeningQuestionsResponseSchema.parse(JSON.parse(res.rawJson));
    const entry: ListeningQuestion = {
      id: stableId('lq'),
      clipId: clip.id,
      targetCefr,
      cacheHash,
      questions: parsed.questions,
      summaryPrompt: parsed.summaryPrompt,
      modelUsed: res.modelUsed,
    };

    await this.repository.saveListeningQuestions(entry);
    return { data: entry, fromCache: false };
  }
}

/**
 * Constructs a strictly sanitized, privacy-enhanced YouTube embed URL with
 * subtitles forced off by default (`cc_load_policy=0`) and native controls/keyboard shortcuts
 * disabled (`controls=0`, `disablekb=1`, `fs=0`) so logged-in caption preferences cannot leak
 * captions during blind Plays 1-2.
 */
export function buildSubtitleFreeYouTubeEmbedUrl(
  videoId: string,
  startSec: number,
  endSec: number,
  origin?: string,
  options?: { fullVideo?: boolean },
): string {
  const safeId = YouTubeVideoIdSchema.parse(videoId);
  const fullVideo = Boolean(options?.fullVideo);
  const safeStart = fullVideo ? 0 : Math.max(0, Math.floor(startSec));
  const safeEnd = Math.max(safeStart + 1, Math.floor(endSec));
  const params = new URLSearchParams({
    start: String(safeStart),
    cc_load_policy: '0',
    iv_load_policy: '3',
    controls: '0',
    disablekb: '1',
    fs: '0',
    rel: '0',
    modestbranding: '1',
    enablejsapi: '1',
  });
  if (!fullVideo) {
    params.set('end', String(safeEnd));
  }
  const resolvedOrigin =
    origin ??
    (typeof window !== 'undefined' && /^https?:\/\//.test(window.location.origin)
      ? window.location.origin
      : undefined);
  if (resolvedOrigin) {
    params.set('origin', resolvedOrigin);
  }
  return `https://www.youtube-nocookie.com/embed/${safeId}?${params.toString()}`;
}
