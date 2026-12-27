const keyOf = ({ origin }: URL) => `kroma-open-known ${origin}`;

/** Whether the reader already chose to go to this page's server from this browser. */
export const isKnown = (page: URL) => localStorage.getItem(keyOf(page)) !== null;

export const remember = (page: URL) => localStorage.setItem(keyOf(page), '');
