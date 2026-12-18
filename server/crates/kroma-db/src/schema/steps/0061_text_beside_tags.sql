-- The tags a `.nfo` file lists in `<tag>` (LIB-104). Forgetting when each file
-- was modified reads every one again at the next scan, so the files read
-- before give their tags too.
UPDATE text_beside SET modified = NULL WHERE modified IS NOT NULL;
