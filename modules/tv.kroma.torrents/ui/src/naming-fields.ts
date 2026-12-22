import type { NamingTemplatesView } from './api.gen';

export type NamingFieldKey = Exclude<keyof NamingTemplatesView, 'case'>;

export const NAMING_FIELDS = [
  { key: 'movieFolder', labelKey: 'naming.movieFolder' },
  { key: 'movieFile', labelKey: 'naming.movieFile' },
  { key: 'seriesFolder', labelKey: 'naming.seriesFolder' },
  { key: 'seasonFolder', labelKey: 'naming.seasonFolder' },
  { key: 'episodeFile', labelKey: 'naming.episodeFile' },
] as const satisfies readonly { key: NamingFieldKey; labelKey: string }[];

export const NAMING_CASES = [
  { value: 'default', labelKey: 'naming.caseDefault' },
  { value: 'upper', labelKey: 'naming.caseUpper' },
  { value: 'lower', labelKey: 'naming.caseLower' },
] as const;
