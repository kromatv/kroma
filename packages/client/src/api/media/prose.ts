import { z } from 'zod';

const SPACE_RUN = / {2,}/gu;

/** Copy a metadata provider wrote, a synopsis or a biography, with each run of
 *  spaces read as one. TMDB's French text often puts two after a full stop,
 *  and every client keeps white space as written, so it drew a wider gap. */
export const Prose = z.string().transform((text) => text.replace(SPACE_RUN, ' '));
