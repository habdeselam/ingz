-- Dedicated English-Learning YouTube Channels Migration (000008)
-- Replaces legacy general-interest channels with 12 verified dedicated English-learning
-- channels covering A1-C2 across North American, British, Canadian, Australian, and
-- International accents. Preserves FK integrity by deactivating legacy rows instead of deleting.

update public.youtube_channels
set is_active = false
where channel_id in (
  'UCsooa4yRKGN_zEE8iknghZA', -- TED-Ed
  'UCHnyfMqiRRG1u-2MsSQLbXA', -- Veritasium
  'UCsXVk37bltHxD1rDPwtNM8Q', -- Kurzgesagt – In a Nutshell
  'UCLXo7UDZvByw2ixzpQCufnA', -- Vox
  'UCsBjURrPoezykLs9EqgamOA', -- Fireship
  'UCBJycsmduvYEL83R_U4JriQ'  -- Marques Brownlee
);

insert into public.youtube_channels (
  channel_id,
  title,
  topic_tags,
  accent_region,
  base_cefr_hint,
  is_active
)
values
  (
    'UCKyTokYo0nK2OA-az-sDijA',
    'VOA Learning English',
    array['listening', 'news', 'everyday', 'grammar', 'science']::text[],
    'north_american',
    'A1',
    true
  ),
  (
    'UCeTVoczn9NOZA9blls3YgUg',
    'Learn English with EnglishClass101.com',
    array['listening', 'conversation', 'career', 'everyday']::text[],
    'north_american',
    'A2',
    true
  ),
  (
    'UCZJJTxA36ZPNTJ1WFIByaeA',
    'Learn English with Bob the Canadian',
    array['listening', 'everyday', 'conversation', 'culture']::text[],
    'canadian',
    'A2',
    true
  ),
  (
    'UCHaHD477h-FeBbVh9Sh7syA',
    'BBC Learning English',
    array['listening', 'news', 'career', 'science', 'psychology']::text[],
    'british',
    'B1',
    true
  ),
  (
    'UCrRiVfHqBIIvSgKmgnSY66g',
    'mmmEnglish',
    array['listening', 'conversation', 'career', 'everyday']::text[],
    'australian',
    'B1',
    true
  ),
  (
    'UCxJGMJbjokfnr2-s4_RXPxQ',
    'Speak English With Vanessa',
    array['listening', 'conversation', 'psychology', 'career', 'everyday']::text[],
    'north_american',
    'B2',
    true
  ),
  (
    'UCLvWfeNuywHjhxI17zkMqBg',
    'English with Greg',
    array['listening', 'pronunciation', 'connected_speech', 'career']::text[],
    'british',
    'B2',
    true
  ),
  (
    'UCvn_XCl_mgQmt3sD753zdJA',
    'Rachel''s English',
    array['listening', 'pronunciation', 'connected_speech', 'conversation']::text[],
    'north_american',
    'B2',
    true
  ),
  (
    'UCz4tgANd4yy8Oe0iXCdSWfA',
    'English with Lucy',
    array['listening', 'idioms', 'connected_speech', 'culture', 'career']::text[],
    'british',
    'C1',
    true
  ),
  (
    'UCKgpamMlm872zkGDcBJHYDg',
    'Learn English With TV Series',
    array['listening', 'cinema', 'connected_speech', 'idioms', 'slang']::text[],
    'international',
    'C1',
    true
  ),
  (
    'UCGLGVRO_9qDc8VDGGMTcUiQ',
    'Speak English With Tiffani',
    array['listening', 'fluency', 'thinking', 'career', 'psychology']::text[],
    'north_american',
    'C1',
    true
  ),
  (
    'UC8pPDhxSn1nee70LRKJ0p3g',
    'English Addict with Mr Duncan',
    array['listening', 'idioms', 'culture', 'conversation', 'cinema']::text[],
    'british',
    'C2',
    true
  )
on conflict (channel_id) do update
set
  title = excluded.title,
  topic_tags = excluded.topic_tags,
  accent_region = excluded.accent_region,
  base_cefr_hint = excluded.base_cefr_hint,
  is_active = true;
