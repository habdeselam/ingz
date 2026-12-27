# Cadence SLA Fluency Deep Research Extract

> Source: `docs/cadence_sla_fluency_review_spa.html` (parsed directly from embedded `REPORT_DATA`, benchmark datasets, and SPA content; boilerplate HTML/CSS/SVG stripped).
> Scope: Evidence-backed Second Language Acquisition (SLA) audit of Cadence (`FR-01`–`FR-12`) for B1/B2 Arabic/Darja & French learners.

---

## 1. Overview & Foundational Audit

| Headline KPI | Value | Detail |
| :--- | :--- | :--- |
| **Structural Flaws** | **6 Core** | Across decoding, pauses, L3 transfer, diffs & LLM drift |
| **Conserved Rules** | **6 / 6** | Zero grammar decks, zero XP, uncaptioned, accent-neutral |
| **Phase 1 Quick Wins** | **4–5 Wks** | Ranks 1–3 with zero extra vendors or token bloat |
| **B1→B2 Gap vs Spec** | **~2%** | 12 sessions (3–4h) vs 150–200 guided hours |

### 1.1 Six Structural Flaws

| Tag | Flaw | Diagnosis |
| :--- | :--- | :--- |
| Module 1 · Listening | **Tests Listening Instead of Decoding** | Linear watch → MCQ → transcript flow misses connected-speech training, and cc_load_policy=0 does not guarantee hidden YouTube captions. |
| Module 2 · Speaking | **700ms Pause Blind Spot** | Misses average mid-clause breakdowns of B1 (540ms) and B2 (500ms) speakers while risking miscalibrated linear penalties on filled pauses. |
| Module 3 · Thinking | **Generic Speed vs. Trilingual Transfer** | Treats Arabic/Darja & French interference as raw speed rather than layered L3 psychotypology (French à, depuis, V-adv-O, faux amis). |
| Module 4 · Writing | **Passive Diff Reading Trap** | Stopping at inline diffs rarely alters future drafts—AWE case studies show high emotional satisfaction with weak cognitive uptake. |
| Module 5 · Retention | **Streak Illusion & 3–4h Exam Cadence** | 4 consecutive clean sessions confuse massed practice with retention; 12 sessions is only ~2% of Cambridge's 150–200h B1→B2 window. |
| Module 5 · Assessment | **Zero-Shot LLM Drift & JSON Collapse** | Unanchored EVAL_MODEL faces verbosity bias, 15–33% severity variance, version shifts, and answer-first JSON reasoning loss. |

### 1.2 Six Conserved Product Principles

| Tag | Principle | Rule |
| :--- | :--- | :--- |
| Rule 1 · Pedagogy | **Zero Traditional Grammar Lessons** | All correction stays episodic, contextual, and ≤20 words—linked to active mistake patterns, never textbook chapters. |
| Rule 2 · Vocabulary | **Zero Flashcard Decks** | Upgraded collocations enter an invisible active_chunks queue and re-emerge inside fresh communicative prompts 3–8 days later. |
| Rule 3 · Motivation | **Zero XP / Streak Gamification** | Intrinsic motivation comes from 60-day longitudinal Mirror Tasks letting learners hear real MLR and pause gains. |
| Rule 4 · Listening | **Real Human Speech, Subtitles Hidden** | 45–90s authentic YouTube clips remain strictly uncaptioned on Play 1 and Play 2, hardened against user YouTube settings. |
| Rule 5 · Speaking | **Accent-Neutral Assessment** | Scores intelligibility, comprehensibility, fluency, phrasing & range—never penalizing Maghrebi or French accents. |
| Rule 6 · Grading | **Strict CEFR / IELTS Calibration** | No sycophantic praise ("Great job!"), anchored exemplars, deterministic ceiling caps, and transparent rubrics. |

### 1.3 Module Audit Summary

| # | Module | Spec Ref | Key Metric | Headline | Summary |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 01 | **Listening** | `FR-06 to FR-08` | 2× vocab recall | Input → Oral Retell → Input + 3–8s Micro-Decoding | Fixes cc_load_policy=0 leaks, upgrades difficulty to SPM + lexical coverage, and trains bottom-up jungle speech decoding. |
| 02 | **Speaking** | `FR-09 & FR-12` | 250ms VAD | Mid-Clause Pause Telemetry + Micro-4/3/2 Compression | Replaces 700ms ASR gaps with waveform VAD, adds 90s→60s→45s solo fluency drills, 45s retry, and 2-stage shadowing. |
| 03 | **Thinking in English** | `L3 Transfer` | 53-pp MCQ gap | Trilingual Interference Bursts + Latency CV | Replaces text-heavy prompts with non-verbal visual/audio triggers targeting Darija, MSA & French traps without MCQ masking. |
| 04 | **Writing** | `Active Uptake` | +23.3% gain | Focused 3-Fix Diff + Blind Micro-Rewrite Gate | Separates core repairs from Tone Upgrades, delays score reveal until memory rewrite, and queues chunks for 3–8 day reuse. |
| 05 | **Retention & Grading** | `FR-01–05, FR-11` | QWK 0.81 | 1-Shot Anchors, Rationale-First JSON & Spacing | Adds CEFR plus-levels, readiness gating, obligatory-context probes, deterministic caps, and 24-sample CI canary audits. |

---

## 2. Module 1 — Listening (`FR-06` to `FR-08`)

Audits Cadence's authentic YouTube listening pipeline (45–90s clips, captions hidden by default). A linear `watch -> MCQ -> transcript -> summary` flow tests outcomes rather than training bottom-up acoustic decoding.

### 2.1 Pedagogical Flow Redesign

#### Upgraded Flow (Sandwich + Micro-Decoding)

| Step | Stage | Mechanism / Evidence |
| :--- | :--- | :--- |
| 01 | **10s Title/Topic Prediction Prompt** | Top-down schema activation (Vandergrift & Goh, 2012) |
| 02 | **Blind Play 1 (45–90s, Uncaptioned)** | Hardened youtube-nocookie.com + custom JS controls |
| 03 | **30s Ungraded Spoken Gist Retell** | Triggers noticing of lexical/acoustic gaps before replay (Nguyen & Boers, 2019) |
| 04 | **Blind Play 2 (Verification Pass)** | Lowers anxiety & boosts discourse overview (Field, 2013 sandwich format) |
| 05 | **Implicit-Meaning Questions (Stance / Tone)** | Paired with spoken retell rather than MCQ-only matching |
| 06 | **3–8s "Window on Speech" Micro-Decoding** | Blind micro-dictation on fast reductions, then synced transcript reveal (g = 0.87) |

#### Current Linear Spec (Baseline)

| Step | Stage | Risk / Missed Opportunity |
| :--- | :--- | :--- |
| 01 | **Watch 45–90s Clip Once (cc_load_policy=0)** | Risk: defers to logged-in user YouTube caption preferences |
| 02 | **Answer Implicit Comprehension Questions** | Risk: tests outcomes & guesses without repairing acoustic decoding |
| 03 | **Reveal Full Transcript Immediately** | Missed opportunity: no second blind listen or micro-dictation loop |
| 04 | **Post-Transcript Spoken / Written Summary** | Placed too late—forfeits output-driven noticing prior to Play 2 |

**Caption Lock & Ingestion Fix (`FR-06` / `FR-07`):** YouTube's official IFrame Player API confirms `cc_load_policy=0` defers to a viewer's personal YouTube caption preferences. Harden with `youtube-nocookie.com` + `controls=0` + `disablekb=1` + custom JS overlay, and pre-ingest transcripts asynchronously via a commercial `TranscriptProvider` to prevent cloud IP blocks.

### 2.2 Empirical Listening Benchmarks

#### Speech Rate

| Source / Corpus | Rate | Unit | Notes |
| :--- | :--- | :--- | :--- |
| Academic Lectures | 142 | WPM | Baseline formal speech |
| UK Broadcast (1990) | 170 | WPM | Tauroza & Allison baseline |
| UK Broadcast (2021) | 198 | WPM | +17% faster than 1990 |
| UK Broadcast SPM (2021) | 265 | syllables/min | Recommended `FR-08` metric |

#### Spoken Lexical Coverage (van Zeeland & Schmitt, 2013)

| Threshold | Known Words | Notes |
| :--- | :--- | :--- |
| Adequate Min | 90% | Lower bound for informal listening comprehension |
| Adequate Target | 95% | ~4,000 word families for 95% of TED Talks |
| Strong Min | 95% | Reliable inference threshold |
| Strong Optimal | 98% | Minimal lexical friction |

#### Caption Dependency & Mapping Effects

- **68%** max caption fixation (Yeldham, 2018 — caveat: replication needed to separate genuine reading from non-word fixations; Field, 2013 pilot high/low subgroup sizes were small).
- **g = 0.87** post-task caption mapping effect across 10 studies (Montero Perez et al., 2013).
- **r = 0.82** caption reliance effect (`p < .001`).

### 2.3 "Window on Speech" Micro-Decoder (Cauldwell, 2013 "Jungle Speech")

| Written Form | Reduced Spoken Form | Phonological Process |
| :--- | :--- | :--- |
| "World Cup" | `/wɜːlkʌp/` | Elision / Blending |
| "football" | `/fʊpbɔːl/` | Assimilation |
| "would you like" | `/wʊdʒʊlaɪk/` | Coalescence |
| "a lot of" | `uh-lo-ɾuv` | Flapping + Weak Form |
| "got to go" | `go-ɾa-go` | Flapping / Reduction |

### 2.4 Listening Architectural Matrix

#### Keep As-Is

| Action | Recommendation | Evidence & Rationale |
| :--- | :--- | :--- |
| **Keep** | Real 45–90s human YouTube clips only (FR-06) | Preserves phonetic reduction, speaker variability, and visual facial/gestural cues absent in TTS (Cauldwell, 2013). |
| **Keep** | Subtitles hidden by default; transcript post-submission | Directly counters caption-reading dependency documented in Yeldham (2018) and multi-speaker experiments (r = 0.82). |
| **Keep** | Implicit-meaning comprehension questions | Targets inference, stance, and tone to prevent superficial keyword matching. |

#### Modify

| Action | Recommendation | Evidence & Rationale |
| :--- | :--- | :--- |
| **Modify** | Harden hidden-subtitle enforcement (FR-06) | Do not rely solely on cc_load_policy=0, which defers to user YouTube caption preferences. Use youtube-nocookie.com + controls=0 + disablekb=1 + custom JS bar; QA with logged-in caption-on accounts. |
| **Modify** | Upgrade verified_cefr difficulty pipeline (FR-08) | Replace raw WPM with syllables/min (SPM), CEFR-band lexical coverage (aim for 90–95% known words), speaker count, and syntactic subordination alongside slang/idiom density. |
| **Modify** | Decouple transcript ingestion from live requests (FR-07) | Pre-ingest and cache transcripts/difficulty vectors offline via a commercial TranscriptProvider to avoid cloud RequestBlocked/IpBlocked errors from youtube-transcript-api. |

#### High-Impact Additions

| Action | Recommendation | Evidence & Rationale |
| :--- | :--- | :--- |
| **Add** | 3–8s "Window on Speech" Micro-Decoding Drill | Post-submission, loop 1–2 short reduction segments blind (micro-dictation/dictogloss), then play synced read-while-listening highlighting elision/flapping (Field, 2008; Montero Perez et al., 2013, g = 0.87). |
| **Add** | Input → Oral Gist Retell → Second Input ("Sandwich") | 10s prediction → Blind Play 1 → 30s ungraded spoken gist retell → Blind Play 2 → implicit questions. Almost doubles vocab recall (Nguyen & Boers, 2019) and lowers anxiety (Field, 2013). |
| **Add** | Multi-Accent Variety Rotation | Tag US, UK, Australian, Irish, Indian & global ELF speakers; rotate systematically at B2+ beyond General American podcasts. |

#### Anti-Patterns to Avoid

| Action | Recommendation | Evidence & Rationale |
| :--- | :--- | :--- |
| **Avoid** | Visible captions on Play 1 or keyword-caption defaults | Intermediate viewers fixate heavily on full captions (up to 68%); keyword-caption evidence is mixed and often distracting. Keep Plays 1 & 2 strictly blind. |
| **Avoid** | Pre-teaching vocabulary lists before listening | Field (2008) warns pre-teaching enables top-down guessing without real acoustic decoding—and violates Cadence's zero-flashcard rule. |
| **Avoid** | MCQ-only comprehension checks | Adds artificial reading load and masks decoding breakdowns; pair 1–2 implicit MCQs with a spoken retell or micro-dictation. |

---

## 3. Module 2 — Speaking (`FR-09` & `FR-12`)

Cadence protects accent-neutral grading (`FR-09`) and verbatim filler retention, but its `>= 700ms` pause threshold misses average mid-clause breakdowns of both B1 (540ms) and B2 (500ms) speakers.

### 3.1 Pause-Cutoff Blind Spot & Aptis Corpus (Tavakoli et al., 2020)

Illustrative 10-second B2 utterance simulation (`REPORT_DATA.speakingPauses`) — at `700ms`, only `1/7` pauses (`0/5` mid-clause, `1/2` end-clause) are detected; at `250ms` SLA consensus, all `7/7` pauses are caught:

- Mid-clause pauses (encoding breakdown, `r = -0.745`): `340ms`, `560ms`, `480ms`, `290ms`, `520ms`
- End-clause pauses (content planning, Band 8–9 OK): `760ms`, `620ms`

| CEFR Level | Mean Mid-Clause Pause (ms) | Mean End-Clause Pause (ms) | Threshold Comparison |
| :--- | :--- | :--- | :--- |
| A2 | 1,250 ms | 1,550 ms | Caught by both 250ms and 700ms |
| B1 | 540 ms | 680 ms | **Missed by 700ms**, caught by 250ms VAD |
| B2 | 500 ms | 600 ms | **Missed by 700ms**, caught by 250ms VAD |

- **Speed plateau & filled-pause warning:** Aptis B2 (`172.06 syl/min`) and C1 (`172.18 syl/min`) match on speed; C1 speakers actually produce **more** filled pauses (`8.61/min`) than B2 (`5.29/min`).
- **Perceived fluency correlations (Kahng, 2012):** Mid-clause silent pause rate **`r = -0.745`**, between-clause rate `-0.447`, pause duration `-0.339`.

### 3.2 CEFR Speaking Variance Explained (Vasu, 2025)

| Temporal Metric | CEFR Variance Explained |
| :--- | :--- |
| Speech Rate | 43% |
| Silent Pause Length | 28% |
| Articulation Rate | 22% |
| Mean Length of Run (MLR) | 19% |
| Mid-Clause Pause Frequency | 11% |

### 3.3 ASR Accuracy & Word-Timestamp Benchmarks (2,400 Non-Native Samples)

| Provider | Match Error Rate (MER) | ≤50ms Timestamp Accuracy / Notes |
| :--- | :--- | :--- |
| Whisper | 5.4% | 15.7% (v1) / 25.8% (large-v3)* |
| AssemblyAI | 5.6% | Enable verbatim filler flags for disfluencies |
| Speechmatics | 7.4% | Enable verbatim filler flags for disfluencies |
| Deepgram | 8.0% | 13.1% (nova-3)* |
| RevAI | 8.6% | Enable verbatim filler flags for disfluencies |

- **Waveform VAD justification:** WhisperX averages `110.9ms` edge error (~150ms two-edge noise). CrisperWhisper reached `84.7 F1` synthetic / `79.5 F1` noisy word segmentation.
- *Caveat: word-timestamp percentages (Perit.ai) are non-peer-reviewed benchmarks.*

### 3.4 Solo Fluency Effect Sizes (Cohen's d)

| Intervention / Outcome | Cohen's d | Source / Trade-Off |
| :--- | :--- | :--- |
| 4/3/2 Final-Clause Pause | 2.35 | Tran & Saito (2021), `p <= .004` |
| 4/3/2 Articulation Rate | 1.54 | Tran & Saito (2021) |
| TTS Shadowing (N=45) | 1.28 | Alfaifi & Rahman (Dec 2026)* — no human/long-term comparison |
| 4/3/2 Mid-Clause Pause | 0.96 | Tran & Saito (2021) |

- **Crucial Trade-Off:** Injecting mid-drill grammar correction (`4/3/2+AE`) **blocked** significant mid-clause pause reduction (`p = .041` vs Bonferroni `alpha = .008`). Rounds 1–3 MUST stay uninterrupted.

### 3.5 Mobile Micro-4/3/2 Schedule & 2-Stage Shadowing Ladder

- **Micro-4/3/2 Compression (Weekly Mode):** `90s` Round 1 (build content & lexical map) -> `60s` Round 2 (compress pauses) -> `45s` Round 3 (peak MLR). Post-Round 3 only: show Round 1 vs Round 3 pause waveform + optional 45s upgraded retry.
- **2-Stage Shadowing Ladder:**
  1. **Synchronized Read-Shadow (`0.85x -> 1.0x`):** Transcript visible; rotate US/UK/AU cached TTS voices for personalized rewrites.
  2. **Blind Prosodic Shadow (`1.0x`, text hidden):** Mirror stress, linking & thought-group rhythm; add 10–15s face-visible YouTube clips from Module 1 (Hong et al., 2026; Jeong et al., 2026).

### 3.6 Speaking Architectural Matrix

#### Keep As-Is

| Action | Recommendation | Evidence & Rationale |
| :--- | :--- | :--- |
| **Keep** | Accent-neutral grading rubric (FR-09) | Aligns with Munro & Derwing (1995, 2015), Levis (2005), CEFR 2020 Phonological Control, and IELTS Band 8–9. |
| **Keep** | SHA-256 cached neural TTS shadowing (0.85x / 1.0x) | Supported for immediate prosodic adaptation (d = 1.28, Alfaifi & Rahman, 2026) while keeping unit costs minimal (FR-11). |
| **Keep** | Verbatim filler preservation in STT | Prevents ASR from silently laundering disfluencies as reported in Speak reviews. |

#### Modify

| Action | Recommendation | Evidence & Rationale |
| :--- | :--- | :--- |
| **Modify** | Lower pause cutoff 700ms → 250ms + Mid/End split | Compute silent pauses via waveform VAD + clause-boundary tagging. B1/B2 mean pauses are 500–680ms; mid-clause silent pauses predict perceived fluency at r = -0.745. |
| **Modify** | Expand metrics & split intelligibility vs comprehensibility | Include Speech Rate, Articulation Rate, MLR, Phonation Time Ratio, and Mid-Clause Pause Rate (respecting B2–C1 speed plateau). |
| **Modify** | Harden STT + iOS Safari PWA audio stack (FR-12) | Use verbatim filler flags (CrisperWhisper / AssemblyAI disfluencies / Deepgram filler_words) + VAD; call mediaRecorder.start(1000) and cleanly tear down AudioContext on iOS Safari audio/mp4. |

#### High-Impact Additions

| Action | Recommendation | Evidence & Rationale |
| :--- | :--- | :--- |
| **Add** | Solo 90s→60s→45s (Micro-4/3/2) Compression Drill | Weekly mode repeating the same talk 3× under shrinking timers with zero mid-drill correction (De Jong & Perfetti, 2011; Tran & Saito, 2021) + Round 1 vs 3 waveform. |
| **Add** | Mandatory 45s Unscripted Corrective Retry | Cap standard feedback to 2–3 high-leverage upgrades, hide full rewrite, show 3 keyword bullets + 2 target chunks, require immediate re-record (Lynch, 2007). |
| **Add** | Human-Clip Prosodic Shadowing Bridge | Shadow 10–15s face-visible segments from Module 1 YouTube clips, leveraging human convergence (Hong et al., 2026) & facial cues (Jeong et al., 2026). |

#### Anti-Patterns to Avoid

| Action | Recommendation | Evidence & Rationale |
| :--- | :--- | :--- |
| **Avoid** | Linearly penalizing raw filler counts or end-clause pauses | Aptis/TEEP data show filled pauses do not decline linearly (C1 8.61/min vs B2 5.29/min); Band 8–9 permits content-related boundary pauses. |
| **Avoid** | Jumping straight into blind shadowing on new rewrites | Causes overload and mumbling (Hamada, 2019). Enforce 2-step ladder: Sync Read-Shadow → Blind Prosodic Shadow. |
| **Avoid** | Interrupting 4/3/2 rounds with mid-drill corrections | Rule monitoring disrupts online encoding and blocked mid-clause pause reduction (p = .041 vs α = .008, Tran & Saito, 2021). |

---

## 4. Module 3 — Thinking in English (`L3 Psychotypology`)

For Maghrebi learners, L3 research shows French frequently acts alongside Darija/MSA as an intermediate transfer engine via psychotypology (Bardel & Falk, 2007; De Angelis, 2007).

### 4.1 Trilingual Interference Taxonomy (8 Traps)

| ID | Engine | Trap Title | Typical Calque Error | English Target | Empirical Reason | Non-Verbal Impulse Cue |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `darija-f` | Co-Interference (Darija + French) | **f- / à → in / at / on** | "I arrived in home / I am in the station." | at home · at the station · in Oran · on Monday | Darija collapses location onto f- while French à spans both in and at. Qualitative co-interference noted in Razza et al. (2026). | Non-verbal cue: Point marker ON a map pin → elicit exact preposition without translation. |
| `darija-fuq` | Darija (L1) (Darija L1) | **fuq → on vs. over (64% error)** | "A bridge is on the river / Clouds are on the city." | on the table (contact) vs. over the river (above) | Razza et al. (2026): over hit a 64% error rate vs 11% for at in uncued free production (53-pp gap masked by MCQ). | Non-verbal cue: Suspended arc ABOVE box with no contact → elicit "over". |
| `darija-hda` | Darija (L1) (Darija L1) | **hda → by / near / beside** | "Sit near to me / Park in front the bank." | by the window · beside me · near me (no "to") | Single Darija spatial anchor hda maps to three English distinctions with distinct distance/register nuances. | Non-verbal cue: Adjacent horizontal proximity → elicit "beside / next to". |
| `fr-vadv` | French (L2) (French L2) | **V-adv-O Adverb Placement** | "I like so much this job." / "I take often the bus." | I really like this job. / I often take the bus. | 83.9% of manner-adverb placement errors in French learners project verb-raising order; largely vanishes by C1 (Larsson et al., 2020/2025). | Stem: I _____ like _____ → (complete orally in 3s). Unfinished English clause stem blocks French word-order calque. |
| `fr-depuis` | French (L2) (French L2) | **depuis → since / for + tense** | "I live here since five years." | I have lived here for five years / since 2021. | French uses one word (depuis) + present tense for both starting points and durations. | Non-verbal timeline bar: "[2021 ——— NOW]" (since) vs "[← 5 yrs →]" (for). |
| `fr-faux` | French (L2) (French L2) | **Faux Amis & Missing "to"** | "I assisted to the talk." / "I wish become fluent." | I attended the talk. / I want to become fluent. | Algerian EFL corpora document assister→assist, sympathique→sympathy, and French-driven infinitive "to" omission. | BANNED: assist / attend?. Describe being present at a live university seminar without using "assist". |
| `ar-bi` | Arabic / MSA (MSA / Arabic) | **Superfluous bi- & fi alwaqt** | "Marry with him" · "Enjoy in it" · "In time (punctual)" | marry him · enjoy it · on time (punctual) | MSA preposition bi- inserts redundant "with/in"; fi alwaqt maps to "in time" (early enough) instead of "on time" (punctual). | Stem: The train arrived exactly at 9:00. It was _____ .. Audio reaction prompt isolating on time vs in time under zero-L1 framing. |
| `ar-struct` | Arabic / MSA (MSA / Arabic) | **Zero-Copula, Articles & Resumptives** | "This my dream." / "The book that I read it." | This is my dream. / The book (that) I read. | No Arabic a/an (122 errors, N=40) or present copula; resumptive pronoun copies object; wa-chaining overuses "and". | Stem: Picture flash: Single wrench on bench → "That is ___ ___.". Forces rapid copula + indefinite article retrieval. |

### 4.2 Empirical Evidence & Metrics

- **Uncued Production vs. MCQ Gap (Razza, Soussi, & Moujtahid, 2026):** `over` hit **64% error** vs `at` **11% error** (**53-pp gap**), vanishing in MCQ (`p = .668`). Task format effect: `chi^2 = 32.02` (`p = .001`, `V = .52`). Uncued free production: `chi^2(6) = 30.47` (`p < .001`). *Caveat: French co-interference on in/at alongside Darija f- is framed as a qualitative hypothesis needing independent verification.*
- **French `V-adv-O` Transfer:** **83.9%** of manner-adverb placement errors project verb-raising order (Larsson et al., 2020/2025).
- **Algerian EFL Corpus (`N = 40`):** **122** indefinite article deletions (no Arabic `a/an`), **60** singular/plural errors, zero-copula sentences, and resumptive pronouns.
- **Interleaving > Blocking (Nakata & Suzuki, 2019):** Interleaving contrasting forms boosts 1-week delayed retention for B1/B2 learners with prior familiarity (keep blocking for A1/A2 only).
- **Taboo Bypass (`eta^2 = .75`):** Rapid circumlocution banning obvious French cognates or Arabic calques trains lexical problem-solving and IELTS Band 7–8 paraphrase agility.
- **Latency CV (`SD / Mean`) Conceptual Model (Segalowitz & Segalowitz, 1993; Suzuki, 2017):** Distinguishes *Translating Faster* (`CV ≈ 0.41`: `[1.1, 2.4, 0.9, 2.7, 1.0, 2.2, 1.2, 2.5]s`) from *Direct L2 Access* (`CV ≈ 0.14`: `[1.2, 1.4, 1.1, 1.3, 1.0, 1.2, 1.1, 1.2]s`). Measure onset via VAD voice onset paired with adaptive p75 timers (no punitive 2–3s panic timers; MacIntyre & Gardner, 1994).

### 4.3 Thinking in English Architectural Matrix

#### Keep As-Is

| Action | Recommendation | Evidence & Rationale |
| :--- | :--- | :--- |
| **Keep** | Timed anti-translation impulse drills | Directly exercises the weakest RHM pathway (Concept → L2 production) under realistic online constraints. |
| **Keep** | Millisecond response_latency_ms telemetry | Objective behavioral marker of lexical/syntactic retrieval efficiency. |
| **Keep** | Explicit Arabic/Darja/French transfer tracking | Tailored directly to the target Maghrebi learner ecology. |

#### Modify

| Action | Recommendation | Evidence & Rationale |
| :--- | :--- | :--- |
| **Modify** | Replace text-heavy prompts with non-verbal visual/audio cues | Offloads reading & conceptualization so time pressure isolates the Formulator rather than triggering anxiety-induced L1 panic (MacIntyre & Gardner, 1994). |
| **Modify** | Add Coefficient of Variation (CV) & voice-onset timing | Measure stimulus-to-VAD onset; declining CV = SD/Mean separates direct retrieval from translating faster (Segalowitz & Segalowitz, 1993), calibrated to bilingual baselines. |
| **Modify** | Separate L1 Darja/MSA vs. L2 French psychotypology tags | Enables sharper contrastive prompts targeting French à / depuis / V-adv-O transfer separately from Arabic calques. |

#### High-Impact Additions

| Action | Recommendation | Evidence & Rationale |
| :--- | :--- | :--- |
| **Add** | Interleaved Trilingual Interference Bursts (6–8 items, ~90s) | Uncued spoken/typed triggers mixing spatial visuals, timelines, S-adv-V-O stems, copula cues & faux amis (Razza et al., 2026; Nakata & Suzuki, 2019). |
| **Add** | Rapid Circumlocution / "Taboo-Word" Bypass Drill | Ban obvious French cognates or literal Arabic calques, training lexical problem-solving (η² = .75) and IELTS Band 7–8 paraphrase agility. |
| **Add** | Post-Burst 1-Tap Contrastive Micro-Repair | After the 6-item burst ends (never mid-burst), surface 1–2 triggered calques with one crisp spoken echo—zero grammar lecture. |

#### Anti-Patterns to Avoid

| Action | Recommendation | Evidence & Rationale |
| :--- | :--- | :--- |
| **Avoid** | Multiple-choice or word-bank impulse drills | Recognition options statistically erased preposition gaps (p = .668, Razza et al., 2026), creating false confidence. |
| **Avoid** | Fixed, punitive 2–3s countdowns at B1 | Triggers panic retrieval blocking. Anchor adaptive timers to the user's p75 baseline latency, stepping down 10% at ≥80% accuracy. |
| **Avoid** | L1-to-L2 translation prompts | Directly reinforces L1→L2 lexical mediation that Cadence is designed to bypass. |

---

## 5. Module 4 — Writing (`Active Uptake`)

Passive diff acceptance (Grammarly-style) yields high satisfaction but weak transfer. Cadence splits focused repairs (max 3 fixes) from tone upgrades and gates the CEFR score behind a blind micro-rewrite.

### 5.1 "Lock It In" Blind Micro-Rewrite Gate

1. **Tab 1 — Focused Repair Diff (3 / 3 cap):** Isolate top 3 discrete L1/clarity fixes with `<=20`-word contrastive tags (e.g., *assisted to -> attended*, *like so much this -> really like this*, *since three years -> for three years*).
2. **Tab 2 — Tone Upgrades & Chunk Pinning:** Default to prompt-matched tone; let learners pin 1 upgraded collocation into `active_chunks` for 3–8 day contextual re-elicitation (zero flashcards):

| Tone | Rewritten Example | Pinned Chunk |
| :--- | :--- | :--- |
| **conversational** | Last week I went to a tech meetup in Oran. I'm genuinely into this field—I've been working in it for three years now—and our team is looking to cut server costs soon. | `cut server costs` |
| **concise** | I attended an Oran tech meetup last week. With three years in the field, I'm focused on helping our team slash server costs. | `slash server costs` |
| **professional** | Following last week's technical meetup in Oran—and drawing on three years of hands-on experience in the field—our team aims to reduce infrastructure spend. | `reduce infrastructure spend` |

3. **Blind Micro-Rewrite Gate:** Hide diff after inspection; learner reconstructs repaired sentences (+ pinned chunk if chosen) from memory before unlocking the strict CEFR score (Cambridge English delayed-score guideline).

### 5.2 Empirical Writing Benchmarks

#### Involvement Load Hypothesis Plus Gains (Yanagisawa & Webb, 2021/2022, SSLA)

| Condition | Mean Learning Gain | Significance |
| :--- | :--- | :--- |
| Passive Evaluation | +8.3% | Baseline (`p <= .024`) |
| Sentence Varied Use | +15.3% | ~1.8× passive |
| Communicative Need | +20.9% | ~2.5× passive |
| Composition Varied Use | +23.3% | ~2.8× passive — captured by `active_chunks` (+3–8 days) |

#### Direct Error Correction vs. Holistic Reformulation (Santos, López-Serrano, & Manchón, 2010)

| Feedback Type | Immediate T-Unit Accuracy | Statistical Contrast |
| :--- | :--- | :--- |
| Direct Error Correction | 91.66% | `Z = -2.380`, `p = .017` |
| Holistic Reformulation | 84.15% | Diluted error-level uptake |

- **84%** of Write & Improve users valued instant feedback but disliked vague whole-sentence flags.

### 5.3 Writing Architectural Matrix

#### Keep As-Is

| Action | Recommendation | Evidence & Rationale |
| :--- | :--- | :--- |
| **Keep** | Raw draft editor + inline <del>/<ins> word diff | Delivers word-level precision (fixing Write & Improve's whole-sentence flags) plus WCAG non-color clarity. |
| **Keep** | Three tone toggles (conversational, concise, professional) | Trains register control required for B2→C1 pragmatics and IELTS Lexical Resource. |
| **Keep** | Explicit French, Arabic & Darja transfer detection | High-salience contrastive noticing calibrated to Maghrebi writers. |

#### Modify

| Action | Recommendation | Evidence & Rationale |
| :--- | :--- | :--- |
| **Modify** | Split Focused Repair Diff (max 3) from Tone Reformulations | Curbs unfocused WCF overload (Kang & Han, 2015), LLM over-correction (Wu et al., 2023), and reformulation dilution (Santos et al., 2010). |
| **Modify** | Differentiate Direct vs. Indirect feedback by error type | Direct <del>/<ins> for grammatical/L1-transfer errors; lighter indirect cues for mechanical slips or already-improving patterns (Van Beuningen et al., 2012). |
| **Modify** | Enforce ≤20-word Contrastive Tags into Mistake Memory | Zero textbook jargon (e.g., "French depuis → for + duration with have been") piped straight to FR-05. |

#### High-Impact Additions

| Action | Recommendation | Evidence & Rationale |
| :--- | :--- | :--- |
| **Add** | Mandatory Blind Micro-Rewrite Gate + Delayed Score Reveal | Hide diff after inspection; require memory rewrite of 2–3 repaired sentences + 1 pinned chunk before unlocking CEFR score (Shintani et al., 2014; Cambridge English). |
| **Add** | Delayed Contextual Chunk Re-Elicitation (Zero Flashcards) | Queue 1–2 pinned tone collocations into active_chunks; re-elicit 3–8 days later inside a brand-new prompt (+23.3% ILH+ gain, Yanagisawa & Webb, 2021/2022; Wu, 2021). |
| **Add** | Optional 60s Keyword Outline + Writing→Speaking Handoff | Reduces working-memory load (Ellis & Yuan, 2004); feed a repaired 100-word stance into a next-day 60s spoken defense. |

#### Anti-Patterns to Avoid

| Action | Recommendation | Evidence & Rationale |
| :--- | :--- | :--- |
| **Avoid** | One-click "Accept All Changes" or passive diff-and-exit | Grammarly case studies (Koltovskaia, 2020) show effortless acceptance fosters superficial engagement with weak transfer. |
| **Avoid** | Dumping all 3 full tone rewrites next to a dozen edits | Induces AWE overload (Ranalli, 2018); default to the single prompt-matched tone, keeping others behind intentional tabs. |
| **Avoid** | Rewarding word count or mechanical discourse linkers | LLMs exhibit verbosity bias; stacking "moreover/furthermore" signals Band 6 rigidity rather than Band 7–8 coherence. |

---

## 6. Module 5 — Long-Term Retention & Anti-Drift LLM Assessment (`FR-01`–`FR-05`, `FR-11`)

### 6.1 Exam Cadence vs. Cambridge Guided Learning Hours

| Milestone | Incremental Hours | Note |
| :--- | :--- | :--- |
| `FR-03` Current Spec (12 Sessions) | 3–4 hrs (midpoint 3.5h) | ~2% of B1→B2 guided hours |
| B1 → B2 Jump | 150–200 hrs (midpoint 175h) | Cambridge English |
| B2 → C1 Jump | ~200 hrs | Cambridge English |
| C1 → C2 Jump | 300–400 hrs (midpoint 350h) | Cambridge English |

- **Elder & O'Loughlin (2003):** 10–12 weeks intensive ≈ 0.5 IELTS band.
- **Fix `FR-03`:** Move to CEFR plus-levels (`B1.1 -> B1.2 -> B2.1 -> B2.2`), gate exams on `>=20` sessions AND trailing formative avg `>=75`, and require 2 consecutive `<45` exams before demotion.

### 6.2 Automated Grading Agreement (QWK) & Severity Variance

| Rater / System | QWK | Notes |
| :--- | :--- | :--- |
| 1-Shot GPT-4 (CEFR) | 0.81 | Yancey et al. (2023); zero-shot failed to beat char-length baseline |
| Hybrid Speaking (RANLP) | 0.84 | Combined acoustic + lexical features |
| XGBoost (85-feature) | 0.84 | Engineered feature baseline |
| Human–Human Raters | 0.87 | Reference ceiling |

- **Severity variance:** Trained human raters `~1%` range vs LLM judges `15–33%` range (up to `133/1,000` shift per silent version update).

### 6.3 Optimal Spacing Ridgeline (Cepeda et al., 2008, `N = 1,354`) & HLR Decay

| Target Retention Delay | Optimal Lag (days) | Lag as % of Delay |
| :--- | :--- | :--- |
| 7d Target | 3 days | 43% |
| 35d Target | 8 days | 23% |
| 70d Target | 12 days | 17% |
| 350d Target | 27 days | 8% |

- **Time-Gated Mistake Memory:** Replace massed 4-session streaks with obligatory-context probes at `>=24h -> >=3d -> >=10–14d -> silent +30d/+90d audit`.
- **Duolingo HLR Model (Settles & Meeder, 2016):** `p = 2^(-Delta / h)` (example: `Delta = 10d`, `h = 14d` -> `p = 61.0%` recall; `<50%` overdue, `50–75%` optimal review window, `>=75%` defer).

### 6.4 Rationale-First JSON Schema (Tam et al., 2024, EMNLP) & Deterministic Guards

100% of GPT-3.5 Turbo JSON outputs emitted answer keys before reason, collapsing chain-of-thought. Enforce field ordering `evidence_quotes -> criterion_rationales -> c1_marker_count -> scores`:

```json
{
  "evidence_quotes": [
    "I assisted to the seminar...",
    "freedom to focus [mid-clause 560ms]"
  ],
  "criterion_rationales": {
    "range": "Uses B2 connectors, lacks C1 idiomatic precision.",
    "fluency": "2 mid-clause pauses >250ms; strong MLR."
  },
  "c1_marker_count": 0,
  "scores": {
    "cefr_band": "B1.2",
    "overall": 74,
    "sub_scores": { "fluency": 72, "phrasing": 70, "range": 78 }
  }
}
```

**Four Deterministic Code-Level Guardrails:**

1. **Minimum Input Floor:** Mark `<15s` audio or `<40` words unscorable instead of hallucinating a CEFR band.
2. **C1 Ceiling Cap:** Cap at `B2.2` unless `>=2` verbatim C1 markers are quoted in evidence fields.
3. **3-Pass Boundary Averaging:** Average 3 `EVAL_MODEL` calls inside `75–85` or `40–50` score bands.
4. **CI Canary & Shadow Audit:** Pin immutable snapshots + 24-sample Maghrebi canary + monthly 5% `FAST` vs `EVAL` bias audit.

### 6.5 Retention & Assessment Architectural Matrix

#### Keep As-Is

| Action | Recommendation | Evidence & Rationale |
| :--- | :--- | :--- |
| **Keep** | Independent per-skill CEFR levels & Placement (FR-01, FR-02) | Accurately models spiky learner profiles (e.g., B2 listening with B1 speaking). |
| **Keep** | Split FAST_MODEL / EVAL_MODEL & pgvector HNSW (FR-04, FR-11) | Two-year cost sustainability with <20ms cosine similarity lookup latency. |
| **Keep** | Strict Zod validation with deterministic fallback | Prevents crashed sessions on malformed LLM outputs. |

#### Modify

| Action | Recommendation | Evidence & Rationale |
| :--- | :--- | :--- |
| **Modify** | CEFR Plus-Levels + Readiness-Gated Re-tests (FR-03) | Split A2–B2 into .1/.2 sub-levels; require ≥20 sessions + trailing avg ≥75; require 2 consecutive <45 exams before demotion. |
| **Modify** | Obligatory-Context Time-Gated Mistake Memory (FR-05) | Increment only when target structure is actually attempted accurately (no avoidance); gate at ≥24h → ≥3d → ≥10–14d + silent +30d/+90d audits. |
| **Modify** | Whitelist 60-Day Longitudinal "Mirror Tasks" (FR-04) | Exempt scheduled diagnostic re-recordings, 90/60/45s repeats, and Mistake Memory probes from cosine <0.85 blocking. |

#### High-Impact Additions

| Action | Recommendation | Evidence & Rationale |
| :--- | :--- | :--- |
| **Add** | 1-Shot-Per-Band Anchor Bank + 24-Sample CI Canary | Prompt-cache 6 A1–C2 anchor exemplars inside EVAL_MODEL (QWK → 0.81, Yancey et al., 2023), pin immutable snapshots, test on Maghrebi golden set. |
| **Add** | Rationale-First Schema + Ceiling Caps + 3-Pass Boundary Avg | Order evidence_quotes → rationales → scores (Tam et al., 2024); cap B2.2 without ≥2 C1 markers; average 3 runs on 75–85 / 40–50 boundaries. |
| **Add** | Monthly FAST vs. EVAL Drift Shadow-Audit | Offline-rescore a 5% random sample of daily FAST_MODEL sessions with EVAL_MODEL, tracking Mean Signed Bias (especially Coherence). |

#### Anti-Patterns to Avoid

| Action | Recommendation | Evidence & Rationale |
| :--- | :--- | :--- |
| **Avoid** | Zero-shot LLM grading or floating -latest model aliases | Zero-shot GPT-4 failed to beat a character-length classifier; silent version updates shifted severity up to 133/1,000 points. |
| **Avoid** | Streak-only Mistake Memory & blanket cosine <0.85 | Consecutive streaks track massed monitoring; blanket similarity blocking breaks compression repeats and Mirror Tasks. |
| **Avoid** | Length-sensitive prompts or sycophantic praise templates | Strip "Great job!" openers and reward tight, accurate B2 responses over rambling B1 answers. |

---

## 7. Prioritized Top-5 Engineering Roadmap

- **Phase 1 (Ranks 1–3):** `4.0–5.0` engineering weeks — immediate jump in active spoken/written fluency with zero extra vendors or token bloat.
- **Full Roadmap (Ranks 1–5):** `8.0–10.0` engineering weeks — locks in strict two-year CEFR calibration plus a defensible Arabic/Darja + French SLA moat.

| Rank | Workstream | Module | Effort | Weeks | Impact Tier | Phase |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **#1** | **250ms VAD Fluency Engine + Micro-4/3/2 Compression Drill** | Speaking | Low–Medium | 1.5–2 | Extreme | Phase 1 |
| **#2** | **Active-Uptake Writing Gate + Delayed Chunk Re-Elicitation** | Writing | Low | 1–1 | Very High | Phase 1 |
| **#3** | **Input–Output–Input Listening, 3–8s Micro-Decoding & Caption Lock** | Listening | Low–Medium | 1.5–2 | Very High | Phase 1 |
| **#4** | **EVAL_MODEL Anchors, Rationale-First Schema & Time-Gated Retention** | Retention & Assessment | Medium | 2–2 | High (Integrity) | Phase 2 |
| **#5** | **Trilingual Maghrebi Interference Engine + CV Latency Tracking** | Thinking in English | Medium–High | 2–3 | High (Moat) | Phase 2 |

### Rank #1 — 250ms VAD Fluency Engine + Micro-4/3/2 Compression Drill (`Speaking`, 1.5–2 wks)

- **Core Mechanism:** Waveform VAD (>= 250ms) + mid/end-clause tagging, Speech Rate, MLR & PTR; remove linear filler penalties; add 90s→60s→45s compression (zero mid-drill correction), 45s retry, and iOS Safari audio/mp4 timeslice fix.
- **SLA & Psychometric Impact (Extreme):** Eliminates the B1/B2 pause blind spot (500–540ms), aligns rubrics with CEFR/IELTS validity, and ships the strongest solo proceduralization drill (4-week transfer).

### Rank #2 — Active-Uptake Writing Gate + Delayed Chunk Re-Elicitation (`Writing`, 1–1 wks)

- **Core Mechanism:** Cap inline diff to top 2–3 transfer/clarity fixes (Tone Toggles in Tab 2). Mandatory Blind Micro-Rewrite before CEFR score reveal. Queue pinned collocations in active_chunks for 3–8 day contextual reuse.
- **SLA & Psychometric Impact (Very High):** Breaks passive diff skimming, activates revision-based transfer (Shintani et al., 2014), and captures +15.3% to +23.3% ILH+ gains with zero flashcards.

### Rank #3 — Input–Output–Input Listening, 3–8s Micro-Decoding & Caption Lock (`Listening`, 1.5–2 wks)

- **Core Mechanism:** 10s Prediction → Blind Play 1 → 30s Ungraded Spoken Retell → Blind Play 2 → Implicit Questions → 3–8s Window on Speech loop. Harden youtube-nocookie.com + controls=0 + disablekb=1 and upgrade FR-08 to SPM + coverage + speaker count.
- **SLA & Psychometric Impact (Very High):** Almost doubles incidental vocabulary recall (Nguyen & Boers, 2019), actively trains bottom-up connected-speech decoding, and closes the cc_load_policy=0 leak.

### Rank #4 — EVAL_MODEL Anchors, Rationale-First Schema & Time-Gated Retention (`Retention & Assessment`, 2–2 wks)

- **Core Mechanism:** Prompt-cached 1-shot-per-band (A1–C2) anchors, evidence_quotes→rationale→scores Zod order, immutable snapshots, CEFR ceiling caps, 3-pass boundary averaging, 24-sample CI canary, B1.1–B2.2 plus-levels + readiness gating, and 1d→3d→10d→30d/90d probes.
- **SLA & Psychometric Impact (High (Integrity)):** Lifts CEFR grading toward human-grade QWK (~0.81), prevents version drift and outlier demotions, and replaces streak illusions with durable retention.

### Rank #5 — Trilingual Maghrebi Interference Engine + CV Latency Tracking (`Thinking in English`, 2–3 wks)

- **Core Mechanism:** Non-verbal visual cues (over/on/at/by, since/for), audio reaction stems, and taboo-cognate circumlocution in interleaved 6–8 item bursts tagging Darja/MSA vs. French separately. VAD voice-onset + CV tracking with adaptive p75 timers.
- **SLA & Psychometric Impact (High (Moat)):** Directly dismantles fossilized Arabic/Darja + French transfer without panic anxiety or MCQ masking, measuring genuine cognitive restructuring (CV).
