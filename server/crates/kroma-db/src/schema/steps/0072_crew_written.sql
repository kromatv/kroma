-- Who else made a title, as a person writes it, or as its `.nfo` file lists its
-- writers in `<credits>` and `<writer>` (LIB-127): what a person wrote, else
-- what the file says, each one a name and a job.
DROP VIEW title_shown;
CREATE VIEW title_shown AS
    SELECT subject_kind, subject_id,
           COALESCE(MAX(CASE precedence WHEN 1 THEN json_extract(edit, '$.title') END),
                    MAX(CASE precedence WHEN 0 THEN json_extract(edit, '$.title') END)) AS title,
           COALESCE(MAX(CASE precedence WHEN 1 THEN json_extract(edit, '$.year') END),
                    MAX(CASE precedence WHEN 0 THEN json_extract(edit, '$.year') END)) AS year,
           COALESCE(MAX(CASE precedence WHEN 1 THEN json_extract(edit, '$.overview') END),
                    MAX(CASE precedence WHEN 0 THEN json_extract(edit, '$.overview') END)) AS overview,
           COALESCE(MAX(CASE precedence WHEN 1 THEN json_extract(edit, '$.genres') END),
                    MAX(CASE precedence WHEN 0 THEN json_extract(edit, '$.genres') END)) AS genres,
           COALESCE(MAX(CASE precedence WHEN 1 THEN json_extract(edit, '$.directors') END),
                    MAX(CASE precedence WHEN 0 THEN json_extract(edit, '$.directors') END)) AS directors,
           COALESCE(MAX(CASE precedence WHEN 1 THEN json_extract(edit, '$.contentRating') END),
                    MAX(CASE precedence WHEN 0 THEN json_extract(edit, '$.contentRating') END)) AS content_rating,
           COALESCE(MAX(CASE precedence WHEN 1 THEN json_extract(edit, '$.cast') END),
                    MAX(CASE precedence WHEN 0 THEN json_extract(edit, '$.cast') END)) AS actors,
           COALESCE(MAX(CASE precedence WHEN 1 THEN json_extract(edit, '$.crew') END),
                    MAX(CASE precedence WHEN 0 THEN json_extract(edit, '$.crew') END)) AS crew
      FROM title_texts
     GROUP BY subject_kind, subject_id;
