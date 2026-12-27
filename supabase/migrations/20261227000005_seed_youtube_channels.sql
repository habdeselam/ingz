-- Seed curated real English-language YouTube channels (24-char UC... IDs)
-- Used by youtube-pipeline Edge Function for embeddable metadata lookup only.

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
    'UCsooa4yRKGN_zEE8iknghZA',
    'TED-Ed',
    array['science', 'psychology', 'career']::text[],
    'north_american',
    'B2',
    true
  ),
  (
    'UCHnyfMqiRRG1u-2MsSQLbXA',
    'Veritasium',
    array['science', 'technology', 'psychology']::text[],
    'north_american',
    'C1',
    true
  ),
  (
    'UCsXVk37bltHxD1rDPwtNM8Q',
    'Kurzgesagt – In a Nutshell',
    array['science', 'psychology', 'technology']::text[],
    'british',
    'B2',
    true
  ),
  (
    'UCLXo7UDZvByw2ixzpQCufnA',
    'Vox',
    array['design', 'cinema', 'career', 'science']::text[],
    'north_american',
    'B2',
    true
  ),
  (
    'UCsBjURrPoezykLs9EqgamOA',
    'Fireship',
    array['technology', 'entrepreneurship']::text[],
    'north_american',
    'C1',
    true
  ),
  (
    'UCBJycsmduvYEL83R_U4JriQ',
    'Marques Brownlee',
    array['technology', 'design', 'product']::text[],
    'north_american',
    'B1',
    true
  )
on conflict (channel_id) do nothing;
