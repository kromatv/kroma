SELECT i.id AS item,
       i.kind,
       COALESCE(s.title, i.show_title, i.title) AS title,
       COALESCE(s.year, i.year) AS year,
       i.library,
       i.show_id AS show,
       i.season,
       i.episode,
       i.episode_end,
       i.episode_title,
       m.tmdb_id AS tmdb,
       m.poster_url AS poster
  FROM items i
  LEFT JOIN shows s ON s.id = i.show_id
  LEFT JOIN metadata_core m
    ON m.subject_kind = CASE WHEN i.show_id IS NULL THEN 'item' ELSE 'show' END
   AND m.subject_id = COALESCE(i.show_id, i.id)
 WHERE i.id IN ({listed})
