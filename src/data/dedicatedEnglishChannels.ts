import { cefrIndex } from '../domain/cefr';
import type { CefrLevel, YouTubeChannel } from '../domain/types';

/**
 * 12 verified dedicated English-learning YouTube channels (all 24-char UC... IDs
 * confirmed live via YouTube Atom feeds) ordered across CEFR A1-C2 and multiple accents.
 */
export const DEDICATED_ENGLISH_CHANNELS: readonly YouTubeChannel[] = [
  {
    id: 'ch-voa-learning-english',
    channelId: 'UCKyTokYo0nK2OA-az-sDijA',
    title: 'VOA Learning English',
    topicTags: ['listening', 'news', 'everyday', 'grammar', 'science'],
    accentRegion: 'north_american',
    baseCefrHint: 'A1',
    focusSummary: 'Slow, clear American news and everyday listening stories.',
  },
  {
    id: 'ch-englishclass101',
    channelId: 'UCeTVoczn9NOZA9blls3YgUg',
    title: 'Learn English with EnglishClass101.com',
    topicTags: ['listening', 'conversation', 'career', 'everyday'],
    accentRegion: 'north_american',
    baseCefrHint: 'A2',
    focusSummary: 'Structured everyday dialogues and practical listening drills.',
  },
  {
    id: 'ch-bob-the-canadian',
    channelId: 'UCZJJTxA36ZPNTJ1WFIByaeA',
    title: 'Learn English with Bob the Canadian',
    topicTags: ['listening', 'everyday', 'conversation', 'culture'],
    accentRegion: 'canadian',
    baseCefrHint: 'A2',
    focusSummary: 'Real-world Canadian English listening on everyday situations.',
  },
  {
    id: 'ch-bbc-learning-english',
    channelId: 'UCHaHD477h-FeBbVh9Sh7syA',
    title: 'BBC Learning English',
    topicTags: ['listening', 'news', 'career', 'science', 'psychology'],
    accentRegion: 'british',
    baseCefrHint: 'B1',
    focusSummary: 'Structured British 6-Minute English and real-news listening.',
  },
  {
    id: 'ch-mmmenglish',
    channelId: 'UCrRiVfHqBIIvSgKmgnSY66g',
    title: 'mmmEnglish',
    topicTags: ['listening', 'conversation', 'career', 'everyday'],
    accentRegion: 'australian',
    baseCefrHint: 'B1',
    focusSummary: 'Clear Australian pronunciation, shadowing, and conversation listening.',
  },
  {
    id: 'ch-speak-english-vanessa',
    channelId: 'UCxJGMJbjokfnr2-s4_RXPxQ',
    title: 'Speak English With Vanessa',
    topicTags: ['listening', 'conversation', 'psychology', 'career', 'everyday'],
    accentRegion: 'north_american',
    baseCefrHint: 'B2',
    focusSummary: 'Natural American conversations and fluency listening routines.',
  },
  {
    id: 'ch-english-with-greg',
    channelId: 'UCLvWfeNuywHjhxI17zkMqBg',
    title: 'English with Greg',
    topicTags: ['listening', 'pronunciation', 'connected_speech', 'career'],
    accentRegion: 'british',
    baseCefrHint: 'B2',
    focusSummary: 'British connected speech, fast reductions, and listening ear training.',
  },
  {
    id: 'ch-rachels-english',
    channelId: 'UCvn_XCl_mgQmt3sD753zdJA',
    title: "Rachel's English",
    topicTags: ['listening', 'pronunciation', 'connected_speech', 'conversation'],
    accentRegion: 'north_american',
    baseCefrHint: 'B2',
    focusSummary: 'Deep breakdowns of American reductions, linking, and natural rhythm.',
  },
  {
    id: 'ch-english-with-lucy',
    channelId: 'UCz4tgANd4yy8Oe0iXCdSWfA',
    title: 'English with Lucy',
    topicTags: ['listening', 'idioms', 'connected_speech', 'culture', 'career'],
    accentRegion: 'british',
    baseCefrHint: 'C1',
    focusSummary: 'Advanced British idioms, natural expressions, and nuanced listening.',
  },
  {
    id: 'ch-learn-english-tv-series',
    channelId: 'UCKgpamMlm872zkGDcBJHYDg',
    title: 'Learn English With TV Series',
    topicTags: ['listening', 'cinema', 'connected_speech', 'idioms', 'slang'],
    accentRegion: 'international',
    baseCefrHint: 'C1',
    focusSummary: 'Fast native speech, slang, and connected reductions from real media.',
  },
  {
    id: 'ch-speak-english-tiffani',
    channelId: 'UCGLGVRO_9qDc8VDGGMTcUiQ',
    title: 'Speak English With Tiffani',
    topicTags: ['listening', 'fluency', 'thinking', 'career', 'psychology'],
    accentRegion: 'north_american',
    baseCefrHint: 'C1',
    focusSummary: 'Structured fluency frameworks and natural American thought patterns.',
  },
  {
    id: 'ch-english-addict',
    channelId: 'UC8pPDhxSn1nee70LRKJ0p3g',
    title: 'English Addict with Mr Duncan',
    topicTags: ['listening', 'idioms', 'culture', 'conversation', 'cinema'],
    accentRegion: 'british',
    baseCefrHint: 'C2',
    focusSummary: 'Unscripted British cultural nuance, humor, and idiom-dense listening.',
  },
];

export function sortDedicatedChannelsForCefr(
  channels: readonly YouTubeChannel[],
  targetCefr: CefrLevel,
): YouTubeChannel[] {
  const targetIdx = cefrIndex(targetCefr);
  return [...channels].sort((a, b) => {
    const aDist = Math.abs(cefrIndex(a.baseCefrHint) - targetIdx);
    const bDist = Math.abs(cefrIndex(b.baseCefrHint) - targetIdx);
    if (aDist !== bDist) return aDist - bDist;
    return a.title.localeCompare(b.title);
  });
}
