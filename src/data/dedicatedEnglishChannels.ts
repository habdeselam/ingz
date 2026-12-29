import { cefrIndex } from '../domain/cefr';
import type { CefrLevel, YouTubeChannel } from '../domain/types';

/**
 * 11 curated YouTube channels covering CEFR A1-C2 and 4+ accents,
 * powering the 2023+, 5-35 min English-listening catalog.
 */
export const DEDICATED_ENGLISH_CHANNELS: readonly YouTubeChannel[] = [
  {
    id: 'ch-voa-learning-english',
    channelId: 'UCKyTokYo0nK2OA-az-sDijA',
    title: 'VOA Learning English',
    topicTags: ['listening', 'news', 'everyday', 'podcast', 'beginner'],
    accentRegion: 'north_american',
    baseCefrHint: 'A1',
    focusSummary: 'Slow, clearly articulated American English podcasts and news.',
  },
  {
    id: 'ch-easy-english-languages',
    channelId: 'UCvgLaFuTGGRXl0eyvBRCifA',
    title: 'Easy English (Easy Languages)',
    topicTags: ['listening', 'street_interviews', 'conversation', 'everyday'],
    accentRegion: 'international',
    baseCefrHint: 'A1',
    focusSummary: 'Super Easy and Main street interviews with real speakers in natural settings.',
  },
  {
    id: 'ch-englishclass101',
    channelId: 'UCeTVoczn9NOZA9blls3YgUg',
    title: 'EnglishClass101',
    topicTags: ['listening', 'conversation', 'everyday', 'beginner'],
    accentRegion: 'north_american',
    baseCefrHint: 'A2',
    focusSummary: 'Structured dialogues and three-step listening lessons tagged by level.',
  },
  {
    id: 'ch-bbc-learning-english',
    channelId: 'UCHaHD477h-FeBbVh9Sh7syA',
    title: 'BBC Learning English',
    topicTags: ['listening', 'news', 'science', 'career', 'culture'],
    accentRegion: 'british',
    baseCefrHint: 'B1',
    focusSummary:
      'Real Easy English, 6 Minute English, and news breakdowns in crisp British English.',
  },
  {
    id: 'ch-bob-the-canadian',
    channelId: 'UCZJJTxA36ZPNTJ1WFIByaeA',
    title: 'Learn English with Bob the Canadian',
    topicTags: ['listening', 'everyday', 'conversation', 'culture'],
    accentRegion: 'canadian',
    baseCefrHint: 'B1',
    focusSummary: '5-15 minute practical vlogs in a clear, neutral Canadian accent.',
  },
  {
    id: 'ch-learn-english-tv-series',
    channelId: 'UCKgpamMlm872zkGDcBJHYDg',
    title: 'Learn English with TV Series',
    topicTags: ['listening', 'cinema', 'connected_speech', 'slang', 'podcast'],
    accentRegion: 'international',
    baseCefrHint: 'B2',
    focusSummary:
      'Movie, TV, and podcast scene breakdowns teaching fast connected speech and slang.',
  },
  {
    id: 'ch-speak-english-vanessa',
    channelId: 'UCxJGMJbjokfnr2-s4_RXPxQ',
    title: 'Speak English with Vanessa',
    topicTags: ['listening', 'conversation', 'everyday', 'fluency'],
    accentRegion: 'north_american',
    baseCefrHint: 'B2',
    focusSummary: 'Practical conversational American English with natural phrasing and rhythm.',
  },
  {
    id: 'ch-ted-ed',
    channelId: 'UCsooa4yRKGN_zEE8iknghZA',
    title: 'TED-Ed',
    topicTags: ['listening', 'science', 'history', 'philosophy', 'ideas'],
    accentRegion: 'north_american',
    baseCefrHint: 'C1',
    focusSummary: 'Animated lectures on science, ethics, and ideas with crisp advanced vocabulary.',
  },
  {
    id: 'ch-rachels-english',
    channelId: 'UCvn_XCl_mgQmt3sD753zdJA',
    title: "Rachel's English",
    topicTags: ['listening', 'pronunciation', 'connected_speech', 'conversation'],
    accentRegion: 'north_american',
    baseCefrHint: 'C1',
    focusSummary:
      'Deep dives into linking, reductions, and stress patterns in fast American speech.',
  },
  {
    id: 'ch-ted-talks',
    channelId: 'UCAuUUnT6oDeKwE6v1NGQxug',
    title: 'TED Talks',
    topicTags: ['listening', 'ideas', 'psychology', 'technology', 'rhetoric'],
    accentRegion: 'international',
    baseCefrHint: 'C2',
    focusSummary: 'Authentic native public speaking with varied accents and complex argumentation.',
  },
  {
    id: 'ch-crash-course',
    channelId: 'UCX6b17PVsYBQ0ip5gyeme-Q',
    title: 'Crash Course',
    topicTags: ['listening', 'science', 'history', 'politics', 'ai'],
    accentRegion: 'north_american',
    baseCefrHint: 'C2',
    focusSummary: 'Fast-paced educational lectures that build rapid advanced listening stamina.',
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
