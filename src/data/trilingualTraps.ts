import type { L1Transfer } from '../domain/types';

export type TrapSourceEngine = 'darija_l1' | 'msa_arabic' | 'french_l2' | 'co_interference';
export type TrapVisualType = 'spatial' | 'timeline' | 'stem' | 'taboo';

export interface TrilingualTrap {
  id: string;
  sourceEngine: TrapSourceEngine;
  badge: string;
  l1Transfer: L1Transfer;
  title: string;
  errorExample: string;
  targetExample: string;
  contrastiveTip: string; // <= 20 words, zero grammar textbook jargon
  visualType: TrapVisualType;
  spatialMode?: 'at' | 'over' | 'beside';
  stemText?: string;
  bannedWords?: string[];
  conceptPrompt: string;
  calqueRegex: RegExp;
  expectedRegex: RegExp;
}

/**
 * 8 empirically grounded Maghrebi trilingual interference traps
 * (Razza et al., 2026; Larsson et al., 2020/2025; Algerian EFL corpus N=40).
 * Zero MCQ options and zero L1->L2 translation prompts.
 */
export const TRILINGUAL_TRAPS: readonly TrilingualTrap[] = [
  {
    id: 'darija-f',
    sourceEngine: 'co_interference',
    badge: 'Darija + French',
    l1Transfer: 'darja',
    title: 'f- / à → in / at / on',
    errorExample: 'I am in the station.',
    targetExample: 'I am at the station.',
    contrastiveTip: 'Pinpoint locations take "at" (at home, at the station), not "in".',
    visualType: 'spatial',
    spatialMode: 'at',
    conceptPrompt: 'Say you are waiting right at the train station entrance.',
    calqueRegex: /\b(in home|in the station)\b/i,
    expectedRegex: /\bat\s+(home|the\s+station)\b/i,
  },
  {
    id: 'darija-fuq',
    sourceEngine: 'darija_l1',
    badge: 'Darija L1',
    l1Transfer: 'darja',
    title: 'fuq → on vs. over',
    errorExample: 'A bridge is on the river.',
    targetExample: 'A bridge is over the river.',
    contrastiveTip: 'Touching surfaces use "on"; suspended above without contact uses "over".',
    visualType: 'spatial',
    spatialMode: 'over',
    conceptPrompt: 'Describe where a bridge sits relative to the water below it.',
    calqueRegex: /\bon\s+the\s+(river|city)\b/i,
    expectedRegex: /\bover\s+(the\s+)?(river|city|box)\b/i,
  },
  {
    id: 'darija-hda',
    sourceEngine: 'darija_l1',
    badge: 'Darija L1',
    l1Transfer: 'darja',
    title: 'hda → by / near / beside',
    errorExample: 'Sit near to me.',
    targetExample: 'Sit beside me / near me.',
    contrastiveTip: 'Drop "to" after "near" — say "near me" or "beside me".',
    visualType: 'spatial',
    spatialMode: 'beside',
    conceptPrompt: 'Invite a teammate to take the empty chair right next to you.',
    calqueRegex: /\bnear\s+to\b/i,
    expectedRegex: /\b(beside|by|next\s+to|near)\s+(me|the\s+window)\b/i,
  },
  {
    id: 'fr-vadv',
    sourceEngine: 'french_l2',
    badge: 'French L2',
    l1Transfer: 'french',
    title: 'V-adv-O adverb placement',
    errorExample: 'I like so much this job.',
    targetExample: 'I really like this job.',
    contrastiveTip: 'Place adverbs before the verb — never split verb and object.',
    visualType: 'stem',
    stemText: 'I _____ like _____ .',
    conceptPrompt: 'Complete the sentence aloud saying you enjoy your work strongly.',
    calqueRegex: /\b(like\s+so\s+much|take\s+often)\b/i,
    expectedRegex: /\b(really|often|strongly)\s+(like|take|enjoy)\b/i,
  },
  {
    id: 'fr-depuis',
    sourceEngine: 'french_l2',
    badge: 'French L2',
    l1Transfer: 'french',
    title: 'depuis → since / for',
    errorExample: 'I live here since five years.',
    targetExample: 'I have lived here for five years.',
    contrastiveTip: 'French "depuis" + duration maps to "for" + have been/lived, never "since".',
    visualType: 'timeline',
    conceptPrompt: 'Say how long you have worked in your current field (use a number of years).',
    calqueRegex: /\bsince\s+(\d+|one|two|three|four|five|several)\s+(years?|months?)\b/i,
    expectedRegex: /\bfor\s+(\d+|one|two|three|four|five|several)\s+(years?|months?)\b/i,
  },
  {
    id: 'fr-faux',
    sourceEngine: 'french_l2',
    badge: 'French L2',
    l1Transfer: 'french',
    title: 'Faux amis (assister → attend)',
    errorExample: 'I assisted to the talk.',
    targetExample: 'I attended the talk.',
    contrastiveTip: '"Assist" means help; use "attend" for being present at a talk.',
    visualType: 'taboo',
    bannedWords: ['assist', 'assisted'],
    conceptPrompt: 'Describe being present at a live tech seminar without using the banned word.',
    calqueRegex: /\bassist(ed)?\s+to\b/i,
    expectedRegex: /\b(attend|attended|went\s+to|joined)\b/i,
  },
  {
    id: 'ar-bi',
    sourceEngine: 'msa_arabic',
    badge: 'MSA / Arabic',
    l1Transfer: 'arabic',
    title: 'Superfluous bi- & on time',
    errorExample: 'The train arrived in time (exact 9:00).',
    targetExample: 'The train arrived on time.',
    contrastiveTip: 'Exact schedule is "on time"; early enough before a deadline is "in time".',
    visualType: 'stem',
    stemText: 'The train arrived at exactly 9:00. It was _____ .',
    conceptPrompt: 'Finish the clause describing a punctual arrival.',
    calqueRegex: /\bin\s+time\b/i,
    expectedRegex: /\bon\s+time\b/i,
  },
  {
    id: 'ar-struct',
    sourceEngine: 'msa_arabic',
    badge: 'MSA / Arabic',
    l1Transfer: 'arabic',
    title: 'Present copula & articles (a/an)',
    errorExample: 'This my dream.',
    targetExample: 'This is a clear goal.',
    contrastiveTip: 'Always include "is/are" and "a/an" before singular countable nouns.',
    visualType: 'stem',
    stemText: 'Single wrench on bench → That is ___ ___ .',
    conceptPrompt: 'Name the single tool in one complete English sentence.',
    calqueRegex: /^(this|that)\s+(my|a|the)\b/i,
    expectedRegex: /\bis\s+(a|an)\s+\w+/i,
  },
];
