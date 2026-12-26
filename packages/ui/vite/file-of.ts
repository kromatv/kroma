/** The file a module's id names, without the query a plugin put after it. */
export const fileOf = (id: string): string => id.replace(/\?.*/s, '');
