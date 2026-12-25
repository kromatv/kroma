WITH acts(user_id, title, item, at, started) AS (
    SELECT w.user_id, COALESCE(i.show_id, i.id), i.id, unixepoch(w.watched_at) * 1000, 1
      FROM watched w JOIN items i ON i.id = w.item_id
    UNION ALL
    SELECT p.user_id, COALESCE(i.show_id, i.id), i.id, unixepoch(p.updated_at) * 1000, {started}
      FROM progress p JOIN items i ON i.id = p.item_id
    UNION ALL
    SELECT h.user_id, COALESCE(i.show_id, i.id), i.id, h.ended_at, 0
      FROM play_history h JOIN items i ON i.id = h.item_id
),
followers(user_id, title) AS (
    SELECT user_id, title
      FROM acts
     WHERE user_id IS NOT NULL
     GROUP BY user_id, title
    HAVING MAX(started) = 1 AND MAX(at) > ?3
),
played(item, at) AS (
    SELECT item, MAX(at) FROM acts GROUP BY item
)
SELECT i.id AS item, i.show_id AS show, i.season, i.episode, i.episode_end,
       m.tmdb_id AS tmdb, played.at AS last_played
  FROM items i
  JOIN played ON played.item = i.id
  LEFT JOIN metadata_core m
    ON m.subject_kind = CASE WHEN i.show_id IS NULL THEN 'item' ELSE 'show' END
   AND m.subject_id = COALESCE(i.show_id, i.id)
 WHERE i.library = ?1
   AND (?4 IS NULL OR i.id = ?4)
   AND i.kind IN ('movie', 'episode')
   AND i.absent_since IS NULL
   AND played.at <= ?2
   AND EXISTS (SELECT 1 FROM watched w WHERE w.item_id = i.id)
   AND NOT EXISTS (
        SELECT 1 FROM followers f
         WHERE f.title = COALESCE(i.show_id, i.id)
           AND NOT EXISTS (SELECT 1 FROM watched w
                            WHERE w.user_id = f.user_id AND w.item_id = i.id))
   AND NOT EXISTS (
        SELECT 1 FROM my_list l
         WHERE l.item_id IN (i.id, i.show_id)
           AND NOT EXISTS (SELECT 1 FROM watched w
                            WHERE w.user_id = l.user_id AND w.item_id = i.id))
