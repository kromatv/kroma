-- The name and the summary the `tvshow.nfo` file in a show's folder gives each
-- of its seasons (LIB-126), behind the ones of the season's own `season.nfo`.
-- `season` is the number at the end of `subject_id`.
CREATE TABLE seasons_beside (
    subject_id TEXT PRIMARY KEY,
    season     INTEGER NOT NULL,
    library    TEXT NOT NULL,
    nfo        TEXT NOT NULL,
    edit       TEXT NOT NULL
);
-- Which reader read each file, so a server that reads more of a file than the
-- one before reads every file again at its next scan.
ALTER TABLE text_beside ADD COLUMN reader INTEGER;
DROP VIEW title_texts;
CREATE VIEW title_texts AS
    SELECT 'season' AS subject_kind, subject_id, edit, -1 AS precedence FROM seasons_beside
    UNION ALL
    SELECT subject_kind, subject_id, edit, 0 AS precedence FROM text_beside
    UNION ALL
    SELECT subject_kind, subject_id, edit, 1 AS precedence FROM title_edits;
