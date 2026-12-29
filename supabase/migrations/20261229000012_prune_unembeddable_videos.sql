-- Prune confirmed non-embeddable, unavailable, and hygiene-outlier videos
-- from public.listening_video_catalog and purge any matching cached clips.

update public.listening_video_catalog
set is_active = false
where youtube_video_id in (
  '-d5pZfmo9rs', '0kW9r3sH23g', '1ex_I7W_1Uo', '4Gt9FcNuv7U', '6AQk2RelHD0', '81eOVtFkHHI', 'AKlO27g9vuk', 'B8EGj8GY2oM', 'BAT32TuTpuY', 'BBIidStL9Wc',
  'CYU_nUZUGVc', 'D9UfyDdmysk', 'DQeRCLNEBdk', 'DTGiMpY_xVM', 'EH1ml65d-1E', 'FVQ2ZnfO7ZA', 'GY_i3A8m2QE', 'JH0uQ0Lyuq0', 'KfXG5g9tV1E', 'Nf4oy4D2oCo',
  'OlIQht5Wyc8', 'RSSK7vSH_O4', 'WEHgizK6ft4', 'YZNCXUQOxh4', 'ZFiHhctQC9c', 'ZbIahW7cbkk', '_3MyZJ3kVBE', 'aH4YxH-MKwo', 'cf9DkWJUw7U', 'doC1328t9-Y',
  'e6Q6-lUqQZY', 'fRseMUZ2NOM', 'hPviuXZ9jTU', 'jYlZiPTppww', 'lpXy9UKMIZ0', 'n5_Ot5z6nds', 'oVckHQ1C77c', 'qbnOK73u4Sw', 'qbpmpsys824', 'sZG7JprcHx0',
  'tVPngYsAzHA', 'uet_kU-5TWQ', 'vipoWinIzPw', 'yZfzOFJLIk4'
);

delete from public.listening_clips
where youtube_video_id in (
  '-d5pZfmo9rs', '0kW9r3sH23g', '1ex_I7W_1Uo', '4Gt9FcNuv7U', '6AQk2RelHD0', '81eOVtFkHHI', 'AKlO27g9vuk', 'B8EGj8GY2oM', 'BAT32TuTpuY', 'BBIidStL9Wc',
  'CYU_nUZUGVc', 'D9UfyDdmysk', 'DQeRCLNEBdk', 'DTGiMpY_xVM', 'EH1ml65d-1E', 'FVQ2ZnfO7ZA', 'GY_i3A8m2QE', 'JH0uQ0Lyuq0', 'KfXG5g9tV1E', 'Nf4oy4D2oCo',
  'OlIQht5Wyc8', 'RSSK7vSH_O4', 'WEHgizK6ft4', 'YZNCXUQOxh4', 'ZFiHhctQC9c', 'ZbIahW7cbkk', '_3MyZJ3kVBE', 'aH4YxH-MKwo', 'cf9DkWJUw7U', 'doC1328t9-Y',
  'e6Q6-lUqQZY', 'fRseMUZ2NOM', 'hPviuXZ9jTU', 'jYlZiPTppww', 'lpXy9UKMIZ0', 'n5_Ot5z6nds', 'oVckHQ1C77c', 'qbnOK73u4Sw', 'qbpmpsys824', 'sZG7JprcHx0',
  'tVPngYsAzHA', 'uet_kU-5TWQ', 'vipoWinIzPw', 'yZfzOFJLIk4'
);

update public.youtube_playlists p
set video_count = coalesce((
    select count(*)
    from public.listening_video_catalog c
    where c.playlist_id = p.id and c.is_active = true
  ), 0),
  is_active = exists (
    select 1
    from public.listening_video_catalog c
    where c.playlist_id = p.id and c.is_active = true
  );
