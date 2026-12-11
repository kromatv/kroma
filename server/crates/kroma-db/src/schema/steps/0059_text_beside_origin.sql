-- The countries, the original language and the runtime a `.nfo` file gives in
-- `<country>`, `<originallanguage>` and `<runtime>` (LIB-102). Forgetting when
-- each file was modified reads every one again at the next scan, so the files
-- read before give them too.
UPDATE text_beside SET modified = NULL WHERE modified IS NOT NULL;
