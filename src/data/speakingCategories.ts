import type { CefrLevel } from '../domain/types';

export type SpeakingCategoryId =
  | 'football_sports'
  | 'business_startups'
  | 'finance_investing'
  | 'world_news'
  | 'personal_growth'
  | 'tech_ai'
  | 'career_study'
  | 'cinema_music'
  | 'fitness_health'
  | 'gaming_internet'
  | 'travel_lifestyle'
  | 'social_debates';

export type SpeakingCefrBand = 'foundation' | 'fluency' | 'mastery';

export type SpeakingCategoryIconKey =
  | 'trophy'
  | 'briefcase'
  | 'trending_up'
  | 'globe'
  | 'flame'
  | 'cpu'
  | 'graduation_cap'
  | 'clapperboard'
  | 'dumbbell'
  | 'gamepad'
  | 'compass'
  | 'message_circle';

export interface SpeakingPromptItem {
  id: string;
  categoryId: SpeakingCategoryId;
  cefrBand: SpeakingCefrBand;
  angleLabel: string;
  prompt: string;
  talkingPoints: [string, string, string];
}

export interface SpeakingCategoryDefinition {
  id: SpeakingCategoryId;
  label: string;
  shortLabel: string;
  tagline: string;
  iconKey: SpeakingCategoryIconKey;
  placeholderExample: string;
  legacyAliases: readonly string[];
  prompts: readonly SpeakingPromptItem[];
}

export const DEFAULT_SPEAKING_INTEREST_IDS: readonly SpeakingCategoryId[] = [
  'football_sports',
  'business_startups',
  'tech_ai',
  'personal_growth',
];

const FALLBACK_FOR_YOU_IDS: readonly SpeakingCategoryId[] = [
  'football_sports',
  'business_startups',
  'finance_investing',
  'world_news',
  'personal_growth',
  'tech_ai',
];

export const SPEAKING_CATEGORIES: readonly SpeakingCategoryDefinition[] = [
  {
    id: 'football_sports',
    label: 'Football & Sports',
    shortLabel: 'Football',
    tagline: 'Match breakdowns, tactics, transfers, and rivalry debates.',
    iconKey: 'trophy',
    placeholderExample: "e.g. Real Madrid's last match, Champions League, F1",
    legacyAliases: ['football', 'sports'],
    prompts: [
      {
        id: 'fb-f1',
        categoryId: 'football_sports',
        cefrBand: 'foundation',
        angleLabel: 'Match recap',
        prompt:
          "Tell me about yesterday's Real Madrid match—or the last big game you watched. Who played best and which goal changed the mood?",
        talkingPoints: ['Final score and mood', 'Best player on the pitch', 'One moment you loved'],
      },
      {
        id: 'fb-f2',
        categoryId: 'football_sports',
        cefrBand: 'foundation',
        angleLabel: 'Dream seat',
        prompt:
          'You win two front-row tickets to any stadium tonight. Which match do you pick and which friend sits next to you?',
        talkingPoints: ['Stadium and teams', 'Why that rivalry hits hard', 'Who you bring along'],
      },
      {
        id: 'fb-f3',
        categoryId: 'football_sports',
        cefrBand: 'foundation',
        angleLabel: 'Player pick',
        prompt:
          'Which athlete right now always makes you stop scrolling to watch highlights, and what move makes them special?',
        talkingPoints: [
          'Player name and club',
          'Their signature move',
          'Your favorite recent clip',
        ],
      },
      {
        id: 'fb-f4',
        categoryId: 'football_sports',
        cefrBand: 'foundation',
        angleLabel: 'Coach call',
        prompt:
          'If you coached your favorite team for one match this weekend, what one rule or lineup change would you make first?',
        talkingPoints: [
          'Who starts or rests',
          'Simple tactic on the field',
          'What score you expect',
        ],
      },
      {
        id: 'fb-fl1',
        categoryId: 'football_sports',
        cefrBand: 'fluency',
        angleLabel: 'Post-match take',
        prompt:
          "Break down Real Madrid's latest Champions League or league match like a pundit: did the scoreboard match the tactics, or did one late swing steal it?",
        talkingPoints: [
          'Key tactical turning point',
          'Coach subs that worked or flopped',
          'Player who outperformed the hype',
        ],
      },
      {
        id: 'fb-fl2',
        categoryId: 'football_sports',
        cefrBand: 'fluency',
        angleLabel: 'Hot take',
        prompt:
          'Defend one controversial football opinion—like VAR killing emotion, a superstar being overrated, or a young talent deserving the Ballon d’Or ahead of veterans.',
        talkingPoints: [
          'Your bold claim upfront',
          'One match or stat proving it',
          'Counterargument you dismiss',
        ],
      },
      {
        id: 'fb-fl3',
        categoryId: 'football_sports',
        cefrBand: 'fluency',
        angleLabel: 'Transfer desk',
        prompt:
          'Your club hands you €100M for a single summer signing. Do you buy one proven superstar or three hungry under-23 prospects?',
        talkingPoints: [
          'Squad weakness you must fix',
          'Short-term trophy vs resale value',
          'Dressing room risk factor',
        ],
      },
      {
        id: 'fb-fl4',
        categoryId: 'football_sports',
        cefrBand: 'fluency',
        angleLabel: 'Fandom culture',
        prompt:
          'Why does losing a derby or an F1 title race ruin a fan’s whole week even when we know none of the athletes personally?',
        talkingPoints: [
          'Identity and shared rituals',
          'City or friend-group bragging rights',
          'Where passion crosses the line',
        ],
      },
      {
        id: 'fb-m1',
        categoryId: 'football_sports',
        cefrBand: 'mastery',
        angleLabel: 'System critique',
        prompt:
          'Modern football leans hard on pressing traps, inverted fullbacks, and xG dashboards. Has tactical optimization sharpened the game or squeezed out improvisation?',
        talkingPoints: [
          'Rise of rigid positional play',
          'What street flair gets lost',
          'Clubs still striking the balance',
        ],
      },
      {
        id: 'fb-m2',
        categoryId: 'football_sports',
        cefrBand: 'mastery',
        angleLabel: 'Ownership ethics',
        prompt:
          'When sovereign wealth funds or private-equity groups buy historic clubs, where should supporters draw the line between silverware and identity?',
        talkingPoints: [
          'Financial reality of modern leagues',
          'Supporter-owned vs investor models',
          'Long-term cultural erosion',
        ],
      },
      {
        id: 'fb-m3',
        categoryId: 'football_sports',
        cefrBand: 'mastery',
        angleLabel: 'Calendar overload',
        prompt:
          'Expanding tournaments and 70-match seasons protect broadcast revenue while breaking elite players. Pitch a realistic calendar overhaul that stakeholders might actually sign.',
        talkingPoints: [
          'Injury surge vs broadcast money',
          'Which fixtures get cut first',
          'Power gap between players and UEFA',
        ],
      },
      {
        id: 'fb-m4',
        categoryId: 'football_sports',
        cefrBand: 'mastery',
        angleLabel: 'Legacy debate',
        prompt:
          'How much weight should international trophies carry against ten seasons of domestic dominance when ranking all-time greats across eras?',
        talkingPoints: [
          'Sample size of knockout tournaments',
          'Supporting cast bias',
          'Era adjustments in sport science',
        ],
      },
    ],
  },
  {
    id: 'business_startups',
    label: 'Business & Startups',
    shortLabel: 'Business',
    tagline: 'Side hustles, founder stories, brand flops, and sharp pitches.',
    iconKey: 'briefcase',
    placeholderExample: 'e.g. side hustles, brand flops, launching a startup',
    legacyAliases: ['entrepreneurship', 'business'],
    prompts: [
      {
        id: 'bs-f1',
        categoryId: 'business_startups',
        cefrBand: 'foundation',
        angleLabel: 'Local idea',
        prompt:
          'There is a small business missing in your neighborhood that everyone would use every week. What is it and who buys from you first?',
        talkingPoints: [
          'The everyday gap you spotted',
          'Who your first customers are',
          'One thing that beats competitors',
        ],
      },
      {
        id: 'bs-f2',
        categoryId: 'business_startups',
        cefrBand: 'foundation',
        angleLabel: 'Brand loyalty',
        prompt:
          'Name one brand you never hesitate to pay for again and again. What do they nail that cheaper options always mess up?',
        talkingPoints: [
          'Brand name and product',
          'Trust or speed factor',
          'Cheaper rival that disappointed',
        ],
      },
      {
        id: 'bs-f3',
        categoryId: 'business_startups',
        cefrBand: 'foundation',
        angleLabel: 'First $1,000',
        prompt:
          'If you had one month and a laptop to earn your first $1,000 online with zero ads, what skill or service would you sell?',
        talkingPoints: [
          'Exact offer in one line',
          'Where you find three buyers',
          'How you deliver it fast',
        ],
      },
      {
        id: 'bs-f4',
        categoryId: 'business_startups',
        cefrBand: 'foundation',
        angleLabel: 'Bad customer service',
        prompt:
          'Tell the story of a shop, app, or delivery company that lost your trust in five minutes—and how they could have saved the sale.',
        talkingPoints: ['What went wrong first', 'How support replied', 'Easy fix they missed'],
      },
      {
        id: 'bs-fl1',
        categoryId: 'business_startups',
        cefrBand: 'fluency',
        angleLabel: 'Brand autopsy',
        prompt:
          'Pick a hyped startup or viral product that collapsed once the trend cooled. Was the flaw bad unit economics, weak retention, or pure marketing ego?',
        talkingPoints: [
          'Why people jumped in early',
          'Crack beneath the hype',
          'Lesson for founders today',
        ],
      },
      {
        id: 'bs-fl2',
        categoryId: 'business_startups',
        cefrBand: 'fluency',
        angleLabel: 'Founder trade-off',
        prompt:
          'You just hit $10K/month running a solo micro-SaaS. Do you bootstrap slowly and keep 100% control, or raise VC cash to race bigger rivals?',
        talkingPoints: [
          'Speed vs ownership dilution',
          'Burnout risk as solo founder',
          'Exit path you actually want',
        ],
      },
      {
        id: 'bs-fl3',
        categoryId: 'business_startups',
        cefrBand: 'fluency',
        angleLabel: 'Creator economy',
        prompt:
          'Are creator-led brands (energy drinks, clothing drops, courses) building real moats, or just renting attention until the algorithm shifts?',
        talkingPoints: [
          'Trust advantage over legacy ads',
          'Supply chain and quality risk',
          'One creator brand built to last',
        ],
      },
      {
        id: 'bs-fl4',
        categoryId: 'business_startups',
        cefrBand: 'fluency',
        angleLabel: 'Pricing pushback',
        prompt:
          'Your best freelance client asks for a 30% discount while expecting the exact same turnaround. Walk through how you respond without losing respect.',
        talkingPoints: [
          'Hold price or trim scope',
          'Reframe cost as ROI',
          'Clean walk-away boundary',
        ],
      },
      {
        id: 'bs-m1',
        categoryId: 'business_startups',
        cefrBand: 'mastery',
        angleLabel: 'Distribution moat',
        prompt:
          'AI collapsed the cost of shipping software overnight. When anyone can clone features in a weekend, what actually forms a defensible business moat?',
        talkingPoints: [
          'Distribution and trust loops',
          'Proprietary data and switching costs',
          'Why feature roadmaps commoditize',
        ],
      },
      {
        id: 'bs-m2',
        categoryId: 'business_startups',
        cefrBand: 'mastery',
        angleLabel: 'Pricing psychology',
        prompt:
          'Subscription fatigue is pushing consumers toward backlash. Which industries genuinely earn recurring revenue, and which ones are abusing lock-in?',
        talkingPoints: [
          'Ongoing value vs rent-seeking',
          'Churn backlash in consumer tech',
          'Hybrid usage pricing alternatives',
        ],
      },
      {
        id: 'bs-m3',
        categoryId: 'business_startups',
        cefrBand: 'mastery',
        angleLabel: 'Blitzscaling critique',
        prompt:
          'When a market winner subsidizes prices below cost to kill local competitors, is that healthy innovation for shoppers or delayed monopoly extraction?',
        talkingPoints: [
          'Short-term consumer surplus',
          'Post-dominance price hikes',
          'Small-business ecosystem fallout',
        ],
      },
      {
        id: 'bs-m4',
        categoryId: 'business_startups',
        cefrBand: 'mastery',
        angleLabel: 'Founder transparency',
        prompt:
          'Building in public attracts loyal early adopters yet hands competitors your conversion playbook. Where does radical transparency turn strategically naive?',
        talkingPoints: [
          'Community trust upside',
          'Copycat and investor noise',
          'What stays strictly internal',
        ],
      },
    ],
  },
  {
    id: 'finance_investing',
    label: 'Finance & Money',
    shortLabel: 'Finance',
    tagline: 'First paychecks, investing debates, housing, and money traps.',
    iconKey: 'trending_up',
    placeholderExample: 'e.g. first salary, crypto vs stocks, renting vs buying',
    legacyAliases: ['finance', 'investing', 'money'],
    prompts: [
      {
        id: 'fi-f1',
        categoryId: 'finance_investing',
        cefrBand: 'foundation',
        angleLabel: 'Worth every cent',
        prompt:
          'What is the smartest small purchase you made this year that genuinely improved your daily routine—and one impulse buy you regret?',
        talkingPoints: [
          'Smart buy and daily payoff',
          'Regret purchase and trigger',
          'Rule you use before paying',
        ],
      },
      {
        id: 'fi-f2',
        categoryId: 'finance_investing',
        cefrBand: 'foundation',
        angleLabel: 'First paycheck',
        prompt:
          'Imagine your very first full-time paycheck lands in your bank account tomorrow. How do you split it between fun, savings, and family?',
        talkingPoints: [
          'Fixed bills and savings slice',
          'One guilt-free reward',
          'Why cash buffer matters early',
        ],
      },
      {
        id: 'fi-f3',
        categoryId: 'finance_investing',
        cefrBand: 'foundation',
        angleLabel: 'Split the bill',
        prompt:
          'At dinner with friends, one person ordered steak and drinks while another had salad. Should everyone split equally or pay for their own plate?',
        talkingPoints: [
          'Fairness vs avoiding awkwardness',
          'How student budgets change it',
          'Easy line to say at the table',
        ],
      },
      {
        id: 'fi-f4',
        categoryId: 'finance_investing',
        cefrBand: 'foundation',
        angleLabel: 'Subscription leak',
        prompt:
          'Most people pay for apps or streaming services they barely open. Which subscription deserves its spot every month and which gets cut first?',
        talkingPoints: [
          'One app you use daily',
          'Hidden monthly money leaks',
          'Simple audit habit once a month',
        ],
      },
      {
        id: 'fi-fl1',
        categoryId: 'finance_investing',
        cefrBand: 'fluency',
        angleLabel: 'Rent vs buy',
        prompt:
          'For someone in their mid-20s, is buying an apartment as early as possible still the smartest move—or does renting and investing give way more freedom?',
        talkingPoints: [
          'Career mobility in your 20s',
          'Maintenance and mortgage lock-in',
          'Compounding ETFs vs equity',
        ],
      },
      {
        id: 'fi-fl2',
        categoryId: 'finance_investing',
        cefrBand: 'fluency',
        angleLabel: 'Crypto reality check',
        prompt:
          'A friend wants to throw half their savings into a trending meme coin because a group chat says it will triple. Talk them through how you would handle that.',
        talkingPoints: [
          'FOMO vs risk sizing',
          'Difference between betting and investing',
          'Exit rule before buying anything',
        ],
      },
      {
        id: 'fi-fl3',
        categoryId: 'finance_investing',
        cefrBand: 'fluency',
        angleLabel: 'Lifestyle creep',
        prompt:
          'Why do so many people double their salary between 22 and 29 yet somehow end up just as stressed at the end of every month?',
        talkingPoints: [
          'Automatic upgrades in rent and food',
          'Social comparison on Instagram',
          'Pay-yourself-first guardrail',
        ],
      },
      {
        id: 'fi-fl4',
        categoryId: 'finance_investing',
        cefrBand: 'fluency',
        angleLabel: 'Finfluencer filter',
        prompt:
          'Short-form finance videos promise passive income and fast wealth to 20-year-olds. Which advice actually holds up and which triggers immediate red flags?',
        talkingPoints: [
          'Boring habits that actually compound',
          'Scam or hype language cues',
          'Incentives behind paid courses',
        ],
      },
      {
        id: 'fi-m1',
        categoryId: 'finance_investing',
        cefrBand: 'mastery',
        angleLabel: 'Silent inflation',
        prompt:
          'When official inflation cools down but housing, groceries, and tuition stay painfully high, how does that break the traditional career-ladder contract for Gen Z?',
        talkingPoints: [
          'CPI basket vs lived expenses',
          'Asset owners vs wage earners',
          'Long-run trust in institutions',
        ],
      },
      {
        id: 'fi-m2',
        categoryId: 'finance_investing',
        cefrBand: 'mastery',
        angleLabel: 'Passive bubble',
        prompt:
          'Trillions now flow blindly into index funds every payday. Does passive dominance protect retail investors, or quietly distort price discovery across markets?',
        talkingPoints: [
          'Low-fee compounding advantage',
          'Concentration inside mega-caps',
          'Who still prices risk actively',
        ],
      },
      {
        id: 'fi-m3',
        categoryId: 'finance_investing',
        cefrBand: 'mastery',
        angleLabel: 'Buy now, pay later',
        prompt:
          'Frictionless BNPL apps split even takeout and sneakers into four payments. Are they helpful cash-flow tools or behavioral traps engineered for overspending?',
        talkingPoints: [
          'Zero-interest illusion',
          'Late-fee spirals on thin budgets',
          'Regulation vs personal responsibility',
        ],
      },
      {
        id: 'fi-m4',
        categoryId: 'finance_investing',
        cefrBand: 'mastery',
        angleLabel: 'Wealth optics',
        prompt:
          'High-income professionals often stay financially fragile chasing visible status while quiet savers build real leverage. How do status games warp risk tolerance?',
        talkingPoints: [
          'Visible consumption vs liquid runway',
          'Optionality over luxury badges',
          'Cultural pressure in fast-growing cities',
        ],
      },
    ],
  },
  {
    id: 'world_news',
    label: 'World News & Society',
    shortLabel: 'World News',
    tagline: 'Headlines, energy shifts, cities, media trust, and global change.',
    iconKey: 'globe',
    placeholderExample: 'e.g. global headlines, energy shift, cost of living',
    legacyAliases: ['news', 'politics', 'society'],
    prompts: [
      {
        id: 'wn-f1',
        categoryId: 'world_news',
        cefrBand: 'foundation',
        angleLabel: 'This week’s headline',
        prompt:
          'What is one big news story from your country or abroad that people kept talking about this week? Give me the short version.',
        talkingPoints: [
          'What happened in two lines',
          'Where you heard about it',
          'Why people reacted strongly',
        ],
      },
      {
        id: 'wn-f2',
        categoryId: 'world_news',
        cefrBand: 'foundation',
        angleLabel: 'City upgrade',
        prompt:
          'If your city gave you a budget to fix one everyday problem—traffic, parks, buses, or housing—what gets fixed first?',
        talkingPoints: [
          'Problem you face every day',
          'How your fix looks',
          'Who benefits the most',
        ],
      },
      {
        id: 'wn-f3',
        categoryId: 'world_news',
        cefrBand: 'foundation',
        angleLabel: 'News habits',
        prompt:
          'Do you catch up on world news through short videos, friends, podcasts, or proper articles—and which source do you trust most?',
        talkingPoints: [
          'Your main news channel',
          'One thing that annoys you',
          'When you mute the news',
        ],
      },
      {
        id: 'wn-f4',
        categoryId: 'world_news',
        cefrBand: 'foundation',
        angleLabel: 'Green swap',
        prompt:
          'People talk about electric cars, solar panels, and less plastic. Which green change feels easy where you live, and which still feels unrealistic?',
        talkingPoints: [
          'Easy habit right now',
          'Obstacle like cost or buses',
          'One practical city change',
        ],
      },
      {
        id: 'wn-fl1',
        categoryId: 'world_news',
        cefrBand: 'fluency',
        angleLabel: 'News fatigue',
        prompt:
          'Staying informed feels like a responsibility, yet doomscrolling ruins your focus by 9 AM. Where do you draw the line between awareness and overload?',
        talkingPoints: [
          'Outrage algorithms amplifying panic',
          'Weekly digest vs live feeds',
          'Acting locally vs worrying globally',
        ],
      },
      {
        id: 'wn-fl2',
        categoryId: 'world_news',
        cefrBand: 'fluency',
        angleLabel: 'Misinformation test',
        prompt:
          'A dramatic breaking-news clip explodes in your family WhatsApp group. Walk me through the exact steps you take before believing or sharing it.',
        talkingPoints: [
          'Check date and original uploader',
          'Cross-check independent outlets',
          'How to push back politely',
        ],
      },
      {
        id: 'wn-fl3',
        categoryId: 'world_news',
        cefrBand: 'fluency',
        angleLabel: 'Cost-of-living squeeze',
        prompt:
          'Young adults everywhere complain about rising rent and groceries while older generations say it was just as hard before. Who has the stronger case?',
        talkingPoints: [
          'Housing-to-income ratio shift',
          'New costs like digital tools',
          'Fairness across generations',
        ],
      },
      {
        id: 'wn-fl4',
        categoryId: 'world_news',
        cefrBand: 'fluency',
        angleLabel: 'Tourism tension',
        prompt:
          'Viral travel reels pack historic cities with tourists and push up local rents via short-term rentals. How should popular cities balance visitors and locals?',
        talkingPoints: [
          'Local jobs and small businesses',
          'Priced-out residents and crowds',
          'Smart caps or tourist taxes',
        ],
      },
      {
        id: 'wn-m1',
        categoryId: 'world_news',
        cefrBand: 'mastery',
        angleLabel: 'Media fragmentation',
        prompt:
          'When citizens live inside completely separate algorithmic feeds with incompatible facts, can a society still debate major policies productively?',
        talkingPoints: [
          'Collapse of shared broadcast anchors',
          'Emotional outrage over nuance',
          'Rebuilding slow, credible media',
        ],
      },
      {
        id: 'wn-m2',
        categoryId: 'world_news',
        cefrBand: 'mastery',
        angleLabel: 'Climate trade-off',
        prompt:
          'Developing economies argue they need affordable energy to industrialize now, while wealthy nations push rapid decarbonization. How do you broker a fair compromise?',
        talkingPoints: [
          'Historical emissions asymmetry',
          'Solar leapfrogging vs grid reliability',
          'Financing gaps and credibility',
        ],
      },
      {
        id: 'wn-m3',
        categoryId: 'world_news',
        cefrBand: 'mastery',
        angleLabel: 'Brain drain vs diaspora',
        prompt:
          'Skilled graduates leaving home for higher salaries abroad boost remittances yet drain local industries. What actually reverses that cycle beyond patriotic slogans?',
        talkingPoints: [
          'Infrastructure and career ceilings',
          'Circular talent networks',
          'Policy levers that actually retain',
        ],
      },
      {
        id: 'wn-m4',
        categoryId: 'world_news',
        cefrBand: 'mastery',
        angleLabel: 'Supply-chain fragility',
        prompt:
          'Global trade made electronics and clothes cheaper for decades, yet single chokepoints can freeze whole sectors overnight. Is regionalization worth higher consumer prices?',
        talkingPoints: [
          'Efficiency vs strategic resilience',
          'Who absorbs higher retail costs',
          'Real limits of reshoring',
        ],
      },
    ],
  },
  {
    id: 'personal_growth',
    label: 'Personal Growth',
    shortLabel: 'Growth',
    tagline: 'Discipline, habits, focus, burnout, and real self-improvement.',
    iconKey: 'flame',
    placeholderExample: 'e.g. discipline vs motivation, dopamine detox, deep work',
    legacyAliases: ['psychology', 'self-improvement'],
    prompts: [
      {
        id: 'pg-f1',
        categoryId: 'personal_growth',
        cefrBand: 'foundation',
        angleLabel: 'Small habit win',
        prompt:
          'Tell me about one tiny daily habit that actually stuck for more than a month—and why it felt easier than big New Year goals.',
        talkingPoints: [
          'The habit in one sentence',
          'Time of day you do it',
          'How your energy shifted',
        ],
      },
      {
        id: 'pg-f2',
        categoryId: 'personal_growth',
        cefrBand: 'foundation',
        angleLabel: 'Phone boundary',
        prompt:
          'What is the first app you open after waking up? Imagine locking it until noon for seven days—what happens to your mornings?',
        talkingPoints: [
          'Your morning phone reflex',
          'What replaces that scrolling',
          'Hardest part of staying offline',
        ],
      },
      {
        id: 'pg-f3',
        categoryId: 'personal_growth',
        cefrBand: 'foundation',
        angleLabel: 'Energy drain',
        prompt:
          'When you finish a day feeling completely tired without getting much done, what usually stole your focus?',
        talkingPoints: [
          'Top distraction trigger',
          'How you reset quickly',
          'One simple rule for tomorrow',
        ],
      },
      {
        id: 'pg-f4',
        categoryId: 'personal_growth',
        cefrBand: 'foundation',
        angleLabel: 'Hard lesson',
        prompt:
          'Share one mistake from the last year that annoyed you at the time, but taught you a lesson you are now grateful for.',
        talkingPoints: ['What went wrong briefly', 'Your first reaction', 'Rule you follow now'],
      },
      {
        id: 'pg-fl1',
        categoryId: 'personal_growth',
        cefrBand: 'fluency',
        angleLabel: 'Discipline vs mood',
        prompt:
          'Everyone loves talking about motivation, yet progress mostly happens on tired Tuesday nights. What keeps you moving when your mood disappears?',
        talkingPoints: [
          'Environment beating willpower',
          'Minimum viable daily rep',
          'Separating rest from excuses',
        ],
      },
      {
        id: 'pg-fl2',
        categoryId: 'personal_growth',
        cefrBand: 'fluency',
        angleLabel: 'Productivity trap',
        prompt:
          'Have self-improvement videos quietly turned into procrastination in disguise—color-coding apps and reading summaries instead of shipping real work?',
        talkingPoints: [
          'Feeling busy vs moving forward',
          'Classic signs of fake progress',
          'Cutting inputs to focus on output',
        ],
      },
      {
        id: 'pg-fl3',
        categoryId: 'personal_growth',
        cefrBand: 'fluency',
        angleLabel: 'Outgrowing circles',
        prompt:
          'Your mindset starts shifting in your 20s, and suddenly old routines or friend-group habits drag you backward. How do you evolve without becoming arrogant?',
        talkingPoints: [
          'Quiet boundaries vs big speeches',
          'Keeping loyalty while growing',
          'Finding peers who stretch you',
        ],
      },
      {
        id: 'pg-fl4',
        categoryId: 'personal_growth',
        cefrBand: 'fluency',
        angleLabel: 'Perfectionism tax',
        prompt:
          'Tell me about a project or idea you delayed far too long trying to make it spotless—and what changed the moment you let an imperfect version ship.',
        talkingPoints: [
          'Fear disguised as high standards',
          'Feedback only real users give',
          'Speed building real confidence',
        ],
      },
      {
        id: 'pg-m1',
        categoryId: 'personal_growth',
        cefrBand: 'mastery',
        angleLabel: 'Identity shift',
        prompt:
          'People obsess over tactics while clinging to outdated stories about who they are. How do you deliberately dismantle a limiting identity without faking confidence?',
        talkingPoints: [
          'Evidence-based self-belief',
          'Small commitments proving change',
          'Friction from familiar expectations',
        ],
      },
      {
        id: 'pg-m2',
        categoryId: 'personal_growth',
        cefrBand: 'mastery',
        angleLabel: 'Optimization backlash',
        prompt:
          'When every hour—sleep, reading, workouts, friendships—gets tracked as an optimization metric, does self-improvement quietly strip away joy and spontaneity?',
        talkingPoints: [
          'Quantified life vs lived texture',
          'Diminishing returns past 80%',
          'Making space for unmeasured play',
        ],
      },
      {
        id: 'pg-m3',
        categoryId: 'personal_growth',
        cefrBand: 'mastery',
        angleLabel: 'Comfort creep',
        prompt:
          'Modern convenience removed almost all physical discomfort and waiting. How does voluntary friction—hard workouts, boredom, blunt feedback—sharpen resilience?',
        talkingPoints: [
          'Instant gratification dulling patience',
          'Choosing productive struggle',
          'Avoiding performative suffering',
        ],
      },
      {
        id: 'pg-m4',
        categoryId: 'personal_growth',
        cefrBand: 'mastery',
        angleLabel: 'Solitude vs isolation',
        prompt:
          'Constant notifications erased accidental silence. Distinguish between healthy solitude that sharpens judgment and avoidance that turns into isolation.',
        talkingPoints: [
          'Hearing your own priorities clearly',
          'When solitude becomes hiding',
          'Balancing deep focus with community',
        ],
      },
    ],
  },
  {
    id: 'tech_ai',
    label: 'Tech & AI',
    shortLabel: 'Tech & AI',
    tagline: 'AI agents, apps we live in, privacy, coding, and future gadgets.',
    iconKey: 'cpu',
    placeholderExample: 'e.g. AI agents, coding jobs, smartphone addiction',
    legacyAliases: ['technology', 'science', 'ai'],
    prompts: [
      {
        id: 'ta-f1',
        categoryId: 'tech_ai',
        cefrBand: 'foundation',
        angleLabel: 'Daily AI use',
        prompt:
          'How did you actually use AI this week—for study, work, cooking, or fun—and when did it give you a really bad answer?',
        talkingPoints: [
          'One helpful prompt you ran',
          'One funny or wrong answer',
          'Whether it saved real time',
        ],
      },
      {
        id: 'ta-f2',
        categoryId: 'tech_ai',
        cefrBand: 'foundation',
        angleLabel: 'One app only',
        prompt:
          'If your phone could keep only three apps besides calls and maps, which three survive and which popular app dies immediately?',
        talkingPoints: [
          'Your three essential apps',
          'App you secretly waste hours on',
          'How your week feels lighter',
        ],
      },
      {
        id: 'ta-f3',
        categoryId: 'tech_ai',
        cefrBand: 'foundation',
        angleLabel: 'Overhyped gadget',
        prompt:
          'What modern gadget or tech feature feels way more expensive or hyped than it deserves—smart watches, VR headsets, or tiny cameras?',
        talkingPoints: [
          'Gadget everyone hyped up',
          'Why people drop it fast',
          'Simple tool that beats it',
        ],
      },
      {
        id: 'ta-f4',
        categoryId: 'tech_ai',
        cefrBand: 'foundation',
        angleLabel: 'Phone privacy',
        prompt:
          'You mention a pair of shoes out loud and see an ad ten minutes later. Does free software justify tracking, or does it creep you out?',
        talkingPoints: [
          'Creepy ad coincidence you saw',
          'Convenience vs private data',
          'One setting you switch off',
        ],
      },
      {
        id: 'ta-fl1',
        categoryId: 'tech_ai',
        cefrBand: 'fluency',
        angleLabel: 'Junior jobs & AI',
        prompt:
          'AI tools now write clean code, draft copy, and build decks in seconds. Should universities change how they train beginners, or do fundamentals matter even more?',
        talkingPoints: [
          'Debugging vs blind copy-pasting',
          'Shrinking entry-level training ramps',
          'Human taste and judgment edge',
        ],
      },
      {
        id: 'ta-fl2',
        categoryId: 'tech_ai',
        cefrBand: 'fluency',
        angleLabel: 'Dead internet fear',
        prompt:
          'Social feeds are filling up with AI-generated comments, fake podcasts, and synthetic images. What makes you trust that a creator is genuinely human now?',
        talkingPoints: [
          'Telltale signs of AI slop',
          'Rise of smaller private groups',
          'Value of live, messy authenticity',
        ],
      },
      {
        id: 'ta-fl3',
        categoryId: 'tech_ai',
        cefrBand: 'fluency',
        angleLabel: 'Brain outsourcing',
        prompt:
          'GPS weakened our sense of direction and spellcheck weakened spelling. Which human skill are we dangerously close to outsourcing to AI permanently?',
        talkingPoints: [
          'Drafting, memory, or deep reading',
          'Trade-off between speed and mastery',
          'Tasks you refuse to automate',
        ],
      },
      {
        id: 'ta-fl4',
        categoryId: 'tech_ai',
        cefrBand: 'fluency',
        angleLabel: 'Open vs closed AI',
        prompt:
          'Should the strongest AI models stay locked inside a few giant labs for safety, or be released open-weight so startups and researchers can inspect them?',
        talkingPoints: [
          'Misuse risk vs transparency',
          'Big-tech monopoly danger',
          'Local startups building on open models',
        ],
      },
      {
        id: 'ta-m1',
        categoryId: 'tech_ai',
        cefrBand: 'mastery',
        angleLabel: 'Agent accountability',
        prompt:
          'When autonomous AI agents start booking flights, negotiating refunds, and executing code unsupervised, who bears legal and moral blame when one spirals?',
        talkingPoints: [
          'User intent vs vendor guardrails',
          'Audit trails and rollback design',
          'Liability parallels with self-driving',
        ],
      },
      {
        id: 'ta-m2',
        categoryId: 'tech_ai',
        cefrBand: 'mastery',
        angleLabel: 'Compute geopolitics',
        prompt:
          'Advanced AI runs on fragile semiconductor supply chains and massive electricity grids. How does energy infrastructure quietly decide which regions lead the next decade?',
        talkingPoints: [
          'Chip bottlenecks and fab concentration',
          'Data-center power vs consumer grids',
          'Sovereign AI ambitions',
        ],
      },
      {
        id: 'ta-m3',
        categoryId: 'tech_ai',
        cefrBand: 'mastery',
        angleLabel: 'Attention architecture',
        prompt:
          'Platforms optimize ruthlessly for watch time rather than user regret. Would regulating recommender algorithms actually improve public well-being, or just break discovery?',
        talkingPoints: [
          'Revealed preference vs long-term regret',
          'Transparency vs algorithmic censorship',
          'Subscription incentives as an exit',
        ],
      },
      {
        id: 'ta-m4',
        categoryId: 'tech_ai',
        cefrBand: 'mastery',
        angleLabel: 'Post-search web',
        prompt:
          'Instant AI answers bypass the open web links that funded journalists, docs authors, and bloggers. What economic pact keeps original human knowledge worth publishing?',
        talkingPoints: [
          'Collapse of referral traffic',
          'Licensing deals vs scraping tension',
          'Why training data dries up without humans',
        ],
      },
    ],
  },
  {
    id: 'career_study',
    label: 'Career & Study',
    shortLabel: 'Career',
    tagline: 'First jobs, degrees vs skills, remote work, and salary moves.',
    iconKey: 'graduation_cap',
    placeholderExample: 'e.g. landing a first job, uni vs self-taught, remote work',
    legacyAliases: ['career', 'education', 'work'],
    prompts: [
      {
        id: 'cs-f1',
        categoryId: 'career_study',
        cefrBand: 'foundation',
        angleLabel: 'Dream workday',
        prompt:
          'Describe your ideal workday from 9 AM to 5 PM—where you sit, who you talk to, and what kind of task flies by without checking the clock.',
        talkingPoints: [
          'Home, office, or hybrid setup',
          'Solo deep work vs teamwork',
          'Task that genuinely excites you',
        ],
      },
      {
        id: 'cs-f2',
        categoryId: 'career_study',
        cefrBand: 'foundation',
        angleLabel: 'Best boss vibe',
        prompt:
          'What makes a manager or teacher awesome to work with—and what single habit instantly ruins your motivation?',
        talkingPoints: [
          'Clear trust without micromanaging',
          'Worst classroom or boss habit',
          'Feedback style you prefer',
        ],
      },
      {
        id: 'cs-f3',
        categoryId: 'career_study',
        cefrBand: 'foundation',
        angleLabel: 'Interview curveball',
        prompt:
          'In a job interview, someone asks: "Tell me about one thing you learned completely on your own." What story do you tell right now?',
        talkingPoints: [
          'Skill you picked up solo',
          'How you practiced it daily',
          'Result you can point to',
        ],
      },
      {
        id: 'cs-f4',
        categoryId: 'career_study',
        cefrBand: 'foundation',
        angleLabel: 'Study style',
        prompt:
          'Do you learn faster by watching a tutorial, reading notes, or jumping straight into a messy project and making mistakes?',
        talkingPoints: [
          'Your natural learning style',
          'One course that bored you',
          'Fastest way you memorize skills',
        ],
      },
      {
        id: 'cs-fl1',
        categoryId: 'career_study',
        cefrBand: 'fluency',
        angleLabel: 'Degree vs portfolio',
        prompt:
          'If an 18-year-old asked whether to invest four years in a university degree or grind real projects and certifications instead, what honest advice would you give?',
        talkingPoints: [
          'Credentials vs proof of work',
          'Hidden network value of campus',
          'Depends heavily on the field',
        ],
      },
      {
        id: 'cs-fl2',
        categoryId: 'career_study',
        cefrBand: 'fluency',
        angleLabel: 'Remote trade-off',
        prompt:
          'Remote work saves hours of commuting, yet early-career grads miss informal coaching around real desks. How should hybrid teams actually solve that?',
        talkingPoints: [
          'Autonomy and focus wins at home',
          'Silent cost of fewer mentor moments',
          'Smart hybrid rhythm per week',
        ],
      },
      {
        id: 'cs-fl3',
        categoryId: 'career_study',
        cefrBand: 'fluency',
        angleLabel: 'Job hopping',
        prompt:
          'Companies reward external hires with bigger raises than loyal employees who stay three years. Is strategic job-hopping fair game in your 20s?',
        talkingPoints: [
          'Pay compression penalty for loyalty',
          'Skill breadth from new teams',
          'When staying pays off longer term',
        ],
      },
      {
        id: 'cs-fl4',
        categoryId: 'career_study',
        cefrBand: 'fluency',
        angleLabel: 'Networking without cringe',
        prompt:
          'Most LinkedIn outreach feels fake and transactional. How do you actually build warm connections with people two steps ahead of you?',
        talkingPoints: [
          'Leading with genuine curiosity or help',
          'Why copy-paste messages flop',
          'Following up after real value',
        ],
      },
      {
        id: 'cs-m1',
        categoryId: 'career_study',
        cefrBand: 'mastery',
        angleLabel: 'Specialist vs generalist',
        prompt:
          'Hyper-specialized roles command higher starting pay, yet industries pivot ruthlessly every five years. How do you build a T-shaped career that stays antifragile?',
        talkingPoints: [
          'Deep spike plus adjacent fluency',
          'Obsolescence risk in narrow niches',
          'Timing your pivots deliberately',
        ],
      },
      {
        id: 'cs-m2',
        categoryId: 'career_study',
        cefrBand: 'mastery',
        angleLabel: 'Credential inflation',
        prompt:
          'Entry-level job postings routinely demand master’s degrees and three years of experience. Is credential inflation a lazy HR filter or a genuine signal shortage?',
        talkingPoints: [
          'Application spam forcing crude filters',
          'Locking out sharp non-traditional talent',
          'Work-sample hiring alternatives',
        ],
      },
      {
        id: 'cs-m3',
        categoryId: 'career_study',
        cefrBand: 'mastery',
        angleLabel: 'Passion myth',
        prompt:
          'Does "follow your passion" set young adults up for disappointment, compared to building rare competence first and letting passion grow out of mastery?',
        talkingPoints: [
          'Survivorship bias in dream careers',
          'Autonomy earned via scarce skill',
          'Minimum genuine curiosity still needed',
        ],
      },
      {
        id: 'cs-m4',
        categoryId: 'career_study',
        cefrBand: 'mastery',
        angleLabel: 'Four-day week',
        prompt:
          'Pilot trials of the four-day workweek often report equal output and lower burnout. Where does that model break down outside well-funded white-collar teams?',
        talkingPoints: [
          'Shift, retail, and healthcare friction',
          'Hidden intensity inside four packed days',
          'Margin pressure for thin-margin SMEs',
        ],
      },
    ],
  },
  {
    id: 'cinema_music',
    label: 'Cinema, Music & Culture',
    shortLabel: 'Culture',
    tagline: 'Movies, series, albums, anime, concerts, and pop-culture takes.',
    iconKey: 'clapperboard',
    placeholderExample: 'e.g. overrated movies, anime, hip-hop, concert culture',
    legacyAliases: ['cinema', 'design', 'music', 'culture'],
    prompts: [
      {
        id: 'cm-f1',
        categoryId: 'cinema_music',
        cefrBand: 'foundation',
        angleLabel: 'Rewatch classic',
        prompt:
          'What movie, series, or anime can you rewatch anytime without getting bored—and what single scene gives you chills every time?',
        talkingPoints: [
          'Title and genre',
          'Character you relate to most',
          'Why the ending hits hard',
        ],
      },
      {
        id: 'cm-f2',
        categoryId: 'cinema_music',
        cefrBand: 'foundation',
        angleLabel: 'Soundtrack mode',
        prompt:
          'Walk me through your go-to playlist for a late-night drive, a tough gym set, or studying with headphones on.',
        talkingPoints: [
          'Artists or genre you play',
          'How the mood changes your energy',
          'One track you never skip',
        ],
      },
      {
        id: 'cm-f3',
        categoryId: 'cinema_music',
        cefrBand: 'foundation',
        angleLabel: 'Spoiler rule',
        prompt:
          'How long should people wait before posting big plot spoilers online—one weekend, one month, or never without a warning?',
        talkingPoints: [
          'Last time you got spoiled',
          'Rule for viral finale nights',
          'Fair warning before talking',
        ],
      },
      {
        id: 'cm-f4',
        categoryId: 'cinema_music',
        cefrBand: 'foundation',
        angleLabel: 'Live concert vibe',
        prompt:
          'If you go to a concert, do you record clips for stories or keep your phone in your pocket the whole night?',
        talkingPoints: [
          'Memory vs filming the moment',
          'Best live clip you ever saw',
          'Crowd energy with phones down',
        ],
      },
      {
        id: 'cm-fl1',
        categoryId: 'cinema_music',
        cefrBand: 'fluency',
        angleLabel: 'Overrated hit',
        prompt:
          'Pitch your honest take on a massively hyped movie, TV finale, or album that left you cold—what did fans celebrate that didn’t land for you?',
        talkingPoints: [
          'Hype gap vs actual payoff',
          'Specific writing or pacing flaw',
          'Alternative you think deserved it',
        ],
      },
      {
        id: 'cm-fl2',
        categoryId: 'cinema_music',
        cefrBand: 'fluency',
        angleLabel: 'Sequel fatigue',
        prompt:
          'Studios pour giant budgets into remakes, reboots, and universe crossovers while original scripts fight for scraps. Are audiences actually partly to blame?',
        talkingPoints: [
          'Safe nostalgia ticket sales',
          'Risk aversion after streaming shifts',
          'Recent original gem that broke out',
        ],
      },
      {
        id: 'cm-fl3',
        categoryId: 'cinema_music',
        cefrBand: 'fluency',
        angleLabel: 'Two-minute songs',
        prompt:
          'Streaming payouts and TikTok hooks pushed pop and rap songs shorter with zero slow intros. Has attention culture helped catchy hooks or hurt real albums?',
        talkingPoints: [
          'Immediate chorus chasing replays',
          'Missing slow builds and bridges',
          'Artists resisting the short-track trend',
        ],
      },
      {
        id: 'cm-fl4',
        categoryId: 'cinema_music',
        cefrBand: 'fluency',
        angleLabel: 'Binge vs weekly',
        prompt:
          'Do you miss weekly episode drops where everyone debated theories between Sundays, or is full-season bingeing strictly superior?',
        talkingPoints: [
          'Shared cultural momentum',
          'Patience vs forgetting subplots',
          'Shows built for weekly suspense',
        ],
      },
      {
        id: 'cm-m1',
        categoryId: 'cinema_music',
        cefrBand: 'mastery',
        angleLabel: 'Aesthetic flatness',
        prompt:
          'From minimalist app icons to beige interiors and uniform color grading, modern design often looks strangely identical. Why does commercial polish converge toward sameness?',
        talkingPoints: [
          'Algorithmic testing averaging out risk',
          'Global brand legibility',
          'Appetite for rougher craft returning',
        ],
      },
      {
        id: 'cm-m2',
        categoryId: 'cinema_music',
        cefrBand: 'mastery',
        angleLabel: 'Global pop export',
        prompt:
          'Non-English media—from K-pop and Korean cinema to Spanish reggaeton and anime—now dominates global charts. What cracked the old Hollywood monopoly?',
        talkingPoints: [
          'Streaming removing distribution gates',
          'Subtitles normalized for younger viewers',
          'Distinct voice outperforming generic clones',
        ],
      },
      {
        id: 'cm-m3',
        categoryId: 'cinema_music',
        cefrBand: 'mastery',
        angleLabel: 'Fan entitlement',
        prompt:
          'Online fandoms now petition studios to rewrite endings and harass actors over creative twists. Where does passionate critique tip into creative censorship?',
        talkingPoints: [
          'Direct line from fans to creators',
          'Algorithmic outrage loops',
          'Protecting daring storytelling choices',
        ],
      },
      {
        id: 'cm-m4',
        categoryId: 'cinema_music',
        cefrBand: 'mastery',
        angleLabel: 'Art after AI',
        prompt:
          'Once a model can imitate any brushstroke, beat, or script template in seconds, does human authorship gain higher scarcity value—or blur into curation?',
        talkingPoints: [
          'Lived experience behind real art',
          'Difference between craft and output',
          'Taste becoming the primary signature',
        ],
      },
    ],
  },
  {
    id: 'fitness_health',
    label: 'Fitness & Health',
    shortLabel: 'Fitness',
    tagline: 'Gym consistency, sleep, nutrition myths, and mental stamina.',
    iconKey: 'dumbbell',
    placeholderExample: 'e.g. gym consistency, sleep habits, nutrition myths',
    legacyAliases: ['fitness', 'health'],
    prompts: [
      {
        id: 'fh-f1',
        categoryId: 'fitness_health',
        cefrBand: 'foundation',
        angleLabel: 'Go-to workout',
        prompt:
          'What sport, gym routine, or simple walk clears your head fastest after a stressful day?',
        talkingPoints: [
          'Activity you actually enjoy',
          'Morning vs evening energy',
          'Mood shift right after',
        ],
      },
      {
        id: 'fh-f2',
        categoryId: 'fitness_health',
        cefrBand: 'foundation',
        angleLabel: 'Sleep check',
        prompt:
          'Be honest about your sleep schedule lately—what usually keeps you awake past midnight and what helps you knock out fast?',
        talkingPoints: [
          'Late-night habit keeping you up',
          'How next morning feels',
          'Easy bedtime reset to try',
        ],
      },
      {
        id: 'fh-f3',
        categoryId: 'fitness_health',
        cefrBand: 'foundation',
        angleLabel: 'Quick meal',
        prompt:
          'You come home hungry with 15 minutes to cook something actually healthy instead of ordering fast food. What hits the pan?',
        talkingPoints: [
          'Ingredients always in your kitchen',
          'How fast it comes together',
          'Why it beats takeaway',
        ],
      },
      {
        id: 'fh-f4',
        categoryId: 'fitness_health',
        cefrBand: 'foundation',
        angleLabel: 'Beginner gym tip',
        prompt:
          'Give one honest tip to a friend walking into the gym for the very first time so they don’t quit after week two.',
        talkingPoints: [
          'Simple plan instead of ego lifting',
          'Nobody is staring at you',
          'Tracking tiny weekly wins',
        ],
      },
      {
        id: 'fh-fl1',
        categoryId: 'fitness_health',
        cefrBand: 'fluency',
        angleLabel: 'Fitness myth',
        prompt:
          'Social media pushes crazy supplements, ice baths, and hyper-strict diets. Call out one overhyped health trend and explain what basics beat it every time.',
        talkingPoints: [
          'Trend that gets hyped online',
          'Why influencers love selling it',
          'Boring fundamentals that win',
        ],
      },
      {
        id: 'fh-fl2',
        categoryId: 'fitness_health',
        cefrBand: 'fluency',
        angleLabel: 'All-or-nothing trap',
        prompt:
          'Why do so many people crush their fitness plan for three weeks, miss two days, and suddenly throw the whole routine away for six months?',
        talkingPoints: [
          'Guilt turning a slip into quitting',
          'Never-miss-twice rule',
          'Sustainable pace vs crash plans',
        ],
      },
      {
        id: 'fh-fl3',
        categoryId: 'fitness_health',
        cefrBand: 'fluency',
        angleLabel: 'Body standards online',
        prompt:
          'Edited lighting, filters, and unlabelled enhancers distort what looks "normal" in the gym. How does that hit younger lifters and runners mentally?',
        talkingPoints: [
          'Unrealistic timeline expectations',
          'Comparison stealing joy from progress',
          'Focusing on performance over mirrors',
        ],
      },
      {
        id: 'fh-fl4',
        categoryId: 'fitness_health',
        cefrBand: 'fluency',
        angleLabel: 'Caffeine cycle',
        prompt:
          'Coffee and energy drinks fuel late-night study and early workouts—until tolerance creeps up. Should you treat caffeine strategically or quit cold turkey?',
        talkingPoints: [
          'Sleep debt masked by stimulants',
          'Cutoff window before bed',
          'Energy payoff of cycling off',
        ],
      },
      {
        id: 'fh-m1',
        categoryId: 'fitness_health',
        cefrBand: 'mastery',
        angleLabel: 'Wearable anxiety',
        prompt:
          'Sleep rings and heart-rate trackers promise better self-knowledge yet sometimes spark anxiety over a "bad recovery score." When does data stop serving well-being?',
        talkingPoints: [
          'Nocebo effect of low morning scores',
          'Listening to cues vs dashboards',
          'Where tracking genuinely catches issues',
        ],
      },
      {
        id: 'fh-m2',
        categoryId: 'fitness_health',
        cefrBand: 'mastery',
        angleLabel: 'Longevity hype',
        prompt:
          'Tech billionaires spend millions chasing extreme anti-aging protocols while millions still lack basic preventative care. How should we separate credible science from wellness theater?',
        talkingPoints: [
          'Sleep, strength, cardio still dominate',
          'Early hype vs clinical trials',
          'Inequality inside wellness culture',
        ],
      },
      {
        id: 'fh-m3',
        categoryId: 'fitness_health',
        cefrBand: 'mastery',
        angleLabel: 'Ultra-processed food',
        prompt:
          'Cheap ultra-processed snacks are engineered for maximum cravings and dominate busy urban diets. Is fixing public nutrition a personal discipline issue or a design-and-policy failure?',
        talkingPoints: [
          'Food environments shaping defaults',
          'Price gap vs whole ingredients',
          'Smart labeling without nanny-state backlash',
        ],
      },
      {
        id: 'fh-m4',
        categoryId: 'fitness_health',
        cefrBand: 'mastery',
        angleLabel: 'Preventive mindset',
        prompt:
          'Healthcare systems pour money into treating burnout and chronic disease after the crash rather than reshaping daily work and movement early. What flips that incentive?',
        talkingPoints: [
          'Short-term budgets vs decade payoffs',
          'Urban walkability and work hours',
          'Making healthy defaults effortless',
        ],
      },
    ],
  },
  {
    id: 'gaming_internet',
    label: 'Gaming & Internet',
    shortLabel: 'Gaming',
    tagline: 'Esports, EA FC, streamers, memes, and digital culture.',
    iconKey: 'gamepad',
    placeholderExample: 'e.g. EA FC, esports, streamer culture, short-form feeds',
    legacyAliases: ['gaming', 'internet'],
    prompts: [
      {
        id: 'gi-f1',
        categoryId: 'gaming_internet',
        cefrBand: 'foundation',
        angleLabel: 'Favorite game',
        prompt:
          'Tell me about one game—console, PC, or mobile—that kept you hooked way past bedtime and what made playing it so addictive.',
        talkingPoints: [
          'Game genre and vibe',
          'Best moment with friends',
          'Why you kept saying one more round',
        ],
      },
      {
        id: 'gi-f2',
        categoryId: 'gaming_internet',
        cefrBand: 'foundation',
        angleLabel: 'Co-op chaos',
        prompt:
          'Is gaming way better solo with a great story, or laughing in voice chat with friends on a chaotic Friday night?',
        talkingPoints: [
          'Story focus vs squad banter',
          'Funniest match fail you remember',
          'Type of teammate you prefer',
        ],
      },
      {
        id: 'gi-f3',
        categoryId: 'gaming_internet',
        cefrBand: 'foundation',
        angleLabel: 'Creator pick',
        prompt:
          'Who is one YouTuber or streamer whose videos feel worth 20 minutes of your time—and why haven’t you unsubscribed?',
        talkingPoints: [
          'What they talk about or play',
          'Humor or honesty style',
          'Video that hooked you first',
        ],
      },
      {
        id: 'gi-f4',
        categoryId: 'gaming_internet',
        cefrBand: 'foundation',
        angleLabel: 'Retro pick',
        prompt:
          'If you could bring back one classic childhood game with modern graphics and zero pay-to-win tricks, which one wins?',
        talkingPoints: [
          'Classic title and memory',
          'Simple fun modern games miss',
          'One upgrade you would add',
        ],
      },
      {
        id: 'gi-fl1',
        categoryId: 'gaming_internet',
        cefrBand: 'fluency',
        angleLabel: 'Microtransaction trap',
        prompt:
          'Paying $70 for a game and still seeing loot boxes, skins, and battle passes pushes players over the edge. Are microtransactions ruining modern titles or funding bigger worlds?',
        talkingPoints: [
          'Cosmetic skins vs pay-to-win',
          'FOMO timers pushing young spenders',
          'Free-to-play model done fairly',
        ],
      },
      {
        id: 'gi-fl2',
        categoryId: 'gaming_internet',
        cefrBand: 'fluency',
        angleLabel: 'Esports legitimacy',
        prompt:
          'Top esports pros train ten hours a day and sell out real arenas. Should competitive gaming sit alongside traditional sports—or is it fundamentally different?',
        talkingPoints: [
          'Reflex, tactics, and pressure parity',
          'Game patches changing the meta',
          'Physical stamina distinction',
        ],
      },
      {
        id: 'gi-fl3',
        categoryId: 'gaming_internet',
        cefrBand: 'fluency',
        angleLabel: 'Parasocial feeds',
        prompt:
          'Viewers spend hours watching livestreamers eat, react, and argue as if they are real roommates. Why does parasocial internet culture hook our generation so easily?',
        talkingPoints: [
          'Frictionless fake friendship',
          'Loneliness in busy cities',
          'Healthy boundary for fans',
        ],
      },
      {
        id: 'gi-fl4',
        categoryId: 'gaming_internet',
        cefrBand: 'fluency',
        angleLabel: 'Short-form brain',
        prompt:
          'Swiping through 15-second clips destroys patience for long movies, books, and slow conversations. Did you ever notice your own focus shrinking—and how do you fight back?',
        talkingPoints: [
          'Dopamine slot-machine scroll loop',
          'Symptom you spotted yourself',
          'Practical fix that actually stuck',
        ],
      },
      {
        id: 'gi-m1',
        categoryId: 'gaming_internet',
        cefrBand: 'mastery',
        angleLabel: 'Digital ownership',
        prompt:
          'Digital storefronts let publishers revoke games and kill online servers years after players paid full price. Should software preservation carry stronger consumer ownership rights?',
        talkingPoints: [
          'License vs actual purchase',
          'Cultural loss of dead live-service titles',
          'Server end-of-life mandate ideas',
        ],
      },
      {
        id: 'gi-m2',
        categoryId: 'gaming_internet',
        cefrBand: 'mastery',
        angleLabel: 'Meme diplomacy',
        prompt:
          'Internet irony and memes now shape elections, product launches, and brand reputations faster than press releases. What gets lost when serious debates collapse into punchlines?',
        talkingPoints: [
          'Speed and compression of humor',
          'Cynicism shielding bad arguments',
          'Why audiences distrust polished PR',
        ],
      },
      {
        id: 'gi-m3',
        categoryId: 'gaming_internet',
        cefrBand: 'mastery',
        angleLabel: 'Live-service fatigue',
        prompt:
          'Publishers chase infinite "forever games" that treat leisure like a second job full of daily quests. Why are tight, finished 15-hour indie hits staging such a fierce comeback?',
        talkingPoints: [
          'Respecting players’ scarce evenings',
          'Corporate quarterlies chasing retention',
          'Authorship beating checklist bloat',
        ],
      },
      {
        id: 'gi-m4',
        categoryId: 'gaming_internet',
        cefrBand: 'mastery',
        angleLabel: 'Cozy web revival',
        prompt:
          'Public social feeds feel increasingly performative and crowded with ads, driving people into Discord servers and tiny group chats. Is the era of the giant town square ending?',
        talkingPoints: [
          'Context collapse on mass platforms',
          'High trust inside curated dark social',
          'Loss of serendipitous discovery',
        ],
      },
    ],
  },
  {
    id: 'travel_lifestyle',
    label: 'Travel & Lifestyle',
    shortLabel: 'Travel',
    tagline: 'Solo trips, moving abroad in your 20s, food spots, and daily pace.',
    iconKey: 'compass',
    placeholderExample: 'e.g. solo trips, moving abroad in your 20s, food culture',
    legacyAliases: ['travel', 'lifestyle', 'food'],
    prompts: [
      {
        id: 'tl-f1',
        categoryId: 'travel_lifestyle',
        cefrBand: 'foundation',
        angleLabel: 'Weekend escape',
        prompt:
          'Pick one city, mountain, or beach you visited—or dream of visiting soon. What is the first food you order and the first street you walk down?',
        talkingPoints: ['Place and vibe', 'First dish you grab', 'One spot off the tourist map'],
      },
      {
        id: 'tl-f2',
        categoryId: 'travel_lifestyle',
        cefrBand: 'foundation',
        angleLabel: 'Pack light',
        prompt:
          'You leave for five days with only a backpack. What three items always come first, and what do people usually overpack for no reason?',
        talkingPoints: [
          'Must-pack essentials',
          'Useless item staying home',
          'Why light bags feel freer',
        ],
      },
      {
        id: 'tl-f3',
        categoryId: 'travel_lifestyle',
        cefrBand: 'foundation',
        angleLabel: 'Local gem',
        prompt:
          'A foreign friend lands in your hometown tonight for 24 hours. Skip the boring guidebook—where do you take them to eat and hang out?',
        talkingPoints: [
          'Best authentic local food',
          'Sunset or night hang spot',
          'One local quirk to expect',
        ],
      },
      {
        id: 'tl-f4',
        categoryId: 'travel_lifestyle',
        cefrBand: 'foundation',
        angleLabel: 'Travel chaos',
        prompt:
          'Share a funny or stressful moment from a trip—a missed bus, weird meal, or lost bag—that turned into a story you laugh about now.',
        talkingPoints: [
          'What went sideways fast',
          'Who helped fix it',
          'Lesson you still remember',
        ],
      },
      {
        id: 'tl-fl1',
        categoryId: 'travel_lifestyle',
        cefrBand: 'fluency',
        angleLabel: 'Solo travel test',
        prompt:
          'Does every 20-something owe themselves at least one solo trip, or does travel only hit hard when you share the memories with close friends?',
        talkingPoints: [
          'Self-reliance and spontaneous plans',
          'Quiet dinners feeling lonely sometimes',
          'Mix of solo days and group trips',
        ],
      },
      {
        id: 'tl-fl2',
        categoryId: 'travel_lifestyle',
        cefrBand: 'fluency',
        angleLabel: 'Moving abroad',
        prompt:
          'Moving to another country in your 20s promises higher pay and fresh horizons, yet quietly steals family dinners and familiar ease. How do you weigh that trade?',
        talkingPoints: [
          'Career upside and worldview expansion',
          'Homesickness nobody posts online',
          'Reversibility vs staying roots',
        ],
      },
      {
        id: 'tl-fl3',
        categoryId: 'travel_lifestyle',
        cefrBand: 'fluency',
        angleLabel: 'Aesthetic travel',
        prompt:
          'Many travelers rush through ten Instagram landmarks in three days just to prove they went. How do you experience a city deeply without turning vacation into a checklist?',
        talkingPoints: [
          'Slow cafés and neighborhood walks',
          'Skipping viral 90-minute queues',
          'Talking with locals instead of guides',
        ],
      },
      {
        id: 'tl-fl4',
        categoryId: 'travel_lifestyle',
        cefrBand: 'fluency',
        angleLabel: 'Slow vs fast city',
        prompt:
          'Fast megacities offer ambition and late-night life; smaller coastal or mountain towns offer calm and lower rent. Which environment brings out your best self right now?',
        talkingPoints: [
          'Energy and opportunity trade-off',
          'Pace of friendships in each',
          'Whether that choice flips at 30',
        ],
      },
      {
        id: 'tl-m1',
        categoryId: 'travel_lifestyle',
        cefrBand: 'mastery',
        angleLabel: 'Digital nomad friction',
        prompt:
          'Remote workers earning Western salaries settle in lower-cost cities, boosting cafés while pricing locals out of apartments. Who holds ethical responsibility for that spillover?',
        talkingPoints: [
          'Spending power mismatch',
          'Municipal housing and tax policy',
          'Genuine integration vs bubble living',
        ],
      },
      {
        id: 'tl-m2',
        categoryId: 'travel_lifestyle',
        cefrBand: 'mastery',
        angleLabel: 'Cultural homogenization',
        prompt:
          'Independent bakeries and bookshops in Lisbon, Tokyo, and Casablanca increasingly converge on the exact same minimalist coffee-shop aesthetic. Is global taste flattening local soul?',
        talkingPoints: [
          'Visual contagion of Instagram design',
          'Economic survival for young owners',
          'What genuinely resists sameness',
        ],
      },
      {
        id: 'tl-m3',
        categoryId: 'travel_lifestyle',
        cefrBand: 'mastery',
        angleLabel: 'Minimalism privilege',
        prompt:
          'Minimalism sells serenity to people who already own safety nets and can rebuy anything overnight. Critique where aesthetic simplicity ignores practical scarcity.',
        talkingPoints: [
          'Security enabling fewer possessions',
          'Replacing clutter with intentionality',
          'Consumer backlash against fast trends',
        ],
      },
      {
        id: 'tl-m4',
        categoryId: 'travel_lifestyle',
        cefrBand: 'mastery',
        angleLabel: 'Flight guilt vs horizon',
        prompt:
          'Frequent flyers champion empathy gained from crossing borders while burning disproportionate carbon. How do you reconcile broadening your worldview with environmental restraint?',
        talkingPoints: [
          'Longer stays over weekend hops',
          'Rail networks vs budget aviation',
          'Systemic tech vs personal guilt',
        ],
      },
    ],
  },
  {
    id: 'social_debates',
    label: 'Social Life & Debates',
    shortLabel: 'Social',
    tagline: 'Friendships, dating apps, family pressure, and honest hot takes.',
    iconKey: 'message_circle',
    placeholderExample: 'e.g. friendships in your 20s, dating apps, hot takes',
    legacyAliases: ['relationships', 'social', 'debates'],
    prompts: [
      {
        id: 'sd-f1',
        categoryId: 'social_debates',
        cefrBand: 'foundation',
        angleLabel: 'Real friend test',
        prompt:
          'What is one small sign that proves someone is a genuinely loyal friend—not just fun when everything is going well?',
        talkingPoints: [
          'Showing up on bad days',
          'Honest advice over fake hype',
          'Keeping secrets safe',
        ],
      },
      {
        id: 'sd-f2',
        categoryId: 'social_debates',
        cefrBand: 'foundation',
        angleLabel: 'Group chat drama',
        prompt:
          'A friend cancels dinner plans ten minutes before you arrive—for the third time. What do you text back, and do you invite them next week?',
        talkingPoints: [
          'Polite but clear message',
          'Difference between busy and rude',
          'When you stop chasing plans',
        ],
      },
      {
        id: 'sd-f3',
        categoryId: 'social_debates',
        cefrBand: 'foundation',
        angleLabel: 'Small talk hack',
        prompt:
          'You walk into a party knowing only one person. What easy opener beats the boring question "So what do you do?"',
        talkingPoints: [
          'Natural question about the night',
          'Listening trick that builds warmth',
          'How to exit politely',
        ],
      },
      {
        id: 'sd-f4',
        categoryId: 'social_debates',
        cefrBand: 'foundation',
        angleLabel: 'Phone at dinner',
        prompt:
          'Should friends stack their phones face-down during dinner, or is checking quick notifications totally normal now?',
        talkingPoints: [
          'Respect for people across the table',
          'Emergency exceptions like family',
          'Rule your circle agrees on',
        ],
      },
      {
        id: 'sd-fl1',
        categoryId: 'social_debates',
        cefrBand: 'fluency',
        angleLabel: 'Adult friendships',
        prompt:
          'Making close friends after university feels ten times harder because shared schedules disappear. What actually works to turn an acquaintance into a real friend?',
        talkingPoints: [
          'Repetition around shared activities',
          'Making the first awkward invite',
          'Quality circle over huge contact list',
        ],
      },
      {
        id: 'sd-fl2',
        categoryId: 'social_debates',
        cefrBand: 'fluency',
        angleLabel: 'Dating apps burnout',
        prompt:
          'Swiping turns real people into profiles with endless "next option" illusions. Are dating apps genuinely helping singles meet, or quietly raising unrealistic cynicism?',
        talkingPoints: [
          'Paradox of choice lowering patience',
          'Real-life organic signals apps miss',
          'Healthy limits if you still swipe',
        ],
      },
      {
        id: 'sd-fl3',
        categoryId: 'social_debates',
        cefrBand: 'fluency',
        angleLabel: 'Family expectations',
        prompt:
          'Parents often measure success by stability, marriage, or traditional titles while people in their 20s chase flexibility. How do you defend your path warmly without starting a war?',
        talkingPoints: [
          'Respecting the fear behind their advice',
          'Showing tangible progress instead of arguing',
          'Keeping love separate from approval',
        ],
      },
      {
        id: 'sd-fl4',
        categoryId: 'social_debates',
        cefrBand: 'fluency',
        angleLabel: 'Voice note debate',
        prompt:
          'Four-minute voice notes: thoughtful mini-podcast from a friend, or wildly disrespectful to someone’s time? Pick a side and defend it.',
        talkingPoints: [
          'Nuance and tone vs skimmability',
          'When text is strictly better',
          'Ideal maximum voice-note length',
        ],
      },
      {
        id: 'sd-m1',
        categoryId: 'social_debates',
        cefrBand: 'mastery',
        angleLabel: 'Disappearing third places',
        prompt:
          'Cafés cost too much for daily loitering, libraries stay hushed, and gyms run on headphones. Without cheap "third places," where does spontaneous community even happen anymore?',
        talkingPoints: [
          'Commercialization of casual hangouts',
          'Run clubs and hobby circles filling gaps',
          'Civic cost of rising isolation',
        ],
      },
      {
        id: 'sd-m2',
        categoryId: 'social_debates',
        cefrBand: 'mastery',
        angleLabel: 'Therapy-speak overuse',
        prompt:
          'Words like "toxic," "gaslighting," and "boundary" migrated from clinics into everyday breakups and group chats. Does sharper vocabulary improve empathy or excuse avoiding hard talks?',
        talkingPoints: [
          'Legitimate awareness of unhealthy habits',
          'Weaponizing labels to cut off repair',
          'Messy human compromise still required',
        ],
      },
      {
        id: 'sd-m3',
        categoryId: 'social_debates',
        cefrBand: 'mastery',
        angleLabel: 'Public call-out culture',
        prompt:
          'Social platforms deliver instant accountability for bad behavior yet offer zero path back from an old mistake. How do societies balance justice with room for genuine change?',
        talkingPoints: [
          'Voice for people without institutions',
          'Disproportionate permanence online',
          'Incentive to apologize vs double down',
        ],
      },
      {
        id: 'sd-m4',
        categoryId: 'social_debates',
        cefrBand: 'mastery',
        angleLabel: 'Radical honesty',
        prompt:
          'People praise blunt honesty until it bruises pride, yet polite evasion destroys trust slowly. Where is the pragmatic line between tactless ego and caring candor?',
        talkingPoints: [
          'Motive and timing shaping impact',
          'Private feedback vs public flexing',
          'Long-term respect earned through tact',
        ],
      },
    ],
  },
];

const CATEGORY_MAP = new Map<SpeakingCategoryId, SpeakingCategoryDefinition>(
  SPEAKING_CATEGORIES.map((category) => [category.id, category]),
);

const ALIAS_TO_CATEGORY_ID = new Map<string, SpeakingCategoryId>();
for (const category of SPEAKING_CATEGORIES) {
  ALIAS_TO_CATEGORY_ID.set(category.id.toLowerCase(), category.id);
  for (const alias of category.legacyAliases) {
    ALIAS_TO_CATEGORY_ID.set(alias.toLowerCase(), category.id);
  }
}

export function cefrToSpeakingBand(cefr: CefrLevel): SpeakingCefrBand {
  if (cefr === 'A1' || cefr === 'A2') return 'foundation';
  if (cefr === 'B1' || cefr === 'B2') return 'fluency';
  return 'mastery';
}

export function formatSpeakingBandLabel(band: SpeakingCefrBand): string {
  if (band === 'foundation') return 'A1–A2';
  if (band === 'fluency') return 'B1–B2';
  return 'C1–C2';
}

export function isSpeakingCategoryId(value: string): value is SpeakingCategoryId {
  return CATEGORY_MAP.has(value as SpeakingCategoryId);
}

export function getSpeakingCategoryById(id: SpeakingCategoryId): SpeakingCategoryDefinition {
  return CATEGORY_MAP.get(id) ?? SPEAKING_CATEGORIES[0];
}

export function resolveFavoriteCategoryIds(rawInterests: readonly string[]): SpeakingCategoryId[] {
  const seen = new Set<SpeakingCategoryId>();
  const resolved: SpeakingCategoryId[] = [];
  for (const raw of rawInterests) {
    const mapped = ALIAS_TO_CATEGORY_ID.get(raw.trim().toLowerCase());
    if (mapped && !seen.has(mapped)) {
      seen.add(mapped);
      resolved.push(mapped);
    }
  }
  return resolved;
}

export function toggleInterestWithCategoryId(
  currentInterests: readonly string[],
  categoryId: SpeakingCategoryId,
): string[] {
  const category = getSpeakingCategoryById(categoryId);
  const matchingTokens = new Set<string>([
    categoryId.toLowerCase(),
    ...category.legacyAliases.map((alias) => alias.toLowerCase()),
  ]);

  const hasCategory = currentInterests.some((item) =>
    matchingTokens.has(item.trim().toLowerCase()),
  );
  if (hasCategory) {
    const next = currentInterests.filter((item) => !matchingTokens.has(item.trim().toLowerCase()));
    return next.length > 0 ? next : [...currentInterests];
  }

  return [...currentInterests, categoryId];
}

export function getSpeakingPromptsForSelection(
  selection: SpeakingCategoryId | 'for_you',
  cefr: CefrLevel,
  favoriteCategoryIds: readonly SpeakingCategoryId[],
): SpeakingPromptItem[] {
  const band = cefrToSpeakingBand(cefr);

  if (selection !== 'for_you') {
    const category = getSpeakingCategoryById(selection);
    const bandMatched = category.prompts.filter((item) => item.cefrBand === band);
    return bandMatched.length > 0 ? bandMatched : [...category.prompts];
  }

  const activeIds = favoriteCategoryIds.length > 0 ? favoriteCategoryIds : FALLBACK_FOR_YOU_IDS;
  const buckets = activeIds.map((id) => {
    const category = getSpeakingCategoryById(id);
    const matched = category.prompts.filter((item) => item.cefrBand === band);
    return matched.length > 0 ? matched : [...category.prompts];
  });

  const interleaved: SpeakingPromptItem[] = [];
  const maxLen = Math.max(0, ...buckets.map((bucket) => bucket.length));
  for (let i = 0; i < maxLen; i += 1) {
    for (const bucket of buckets) {
      if (i < bucket.length) {
        interleaved.push(bucket[i]);
      }
    }
  }
  return interleaved;
}

export function buildFallbackCustomPrompt(
  category: SpeakingCategoryDefinition,
  cefr: CefrLevel,
  focusTopic: string,
): { prompt: string; angleLabel: string; talkingPoints: [string, string, string] } {
  const band = cefrToSpeakingBand(cefr);
  const cleanTopic = focusTopic.trim();

  if (cleanTopic.length > 0) {
    if (band === 'foundation') {
      return {
        prompt: `Tell me about ${cleanTopic} in simple steps—what stood out to you most and how did you feel about it?`,
        angleLabel: 'Custom spotlight',
        talkingPoints: ['What happened first', 'Best or worst part', 'Your honest reaction'],
      };
    }
    if (band === 'fluency') {
      return {
        prompt: `Break down ${cleanTopic} like you're explaining it to a friend over coffee—what was the key turning point and your honest take?`,
        angleLabel: 'Custom spotlight',
        talkingPoints: [
          'Quick context upfront',
          'Key turning point or surprise',
          'What happens next',
        ],
      };
    }
    return {
      prompt: `Take a sharp stance on ${cleanTopic}: what detail did most people miss, and how does it shift the bigger picture in ${category.label}?`,
      angleLabel: 'Custom spotlight',
      talkingPoints: [
        'Blind spot most people missed',
        'Trade-off or deeper incentive',
        'Second-order consequence',
      ],
    };
  }

  const pick = category.prompts.find((item) => item.cefrBand === band) ?? category.prompts[0];
  return {
    prompt: pick.prompt,
    angleLabel: pick.angleLabel,
    talkingPoints: [...pick.talkingPoints] as [string, string, string],
  };
}
