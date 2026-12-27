import type { ReportCategory, ReportStatus, ReportSubjectKind } from '@kromatv/client/reports';
import type { MessageKey } from '@kromatv/i18n';
import type { ColorToken, ColorValue } from '@kromatv/ui/kit';

export interface Meta {
  labelKey: MessageKey;
  color: ColorToken;
}

const CATEGORY: Record<ReportCategory, Meta> = {
  metadata: { labelKey: 'report.category.metadata', color: 'info' },
  video: { labelKey: 'report.category.video', color: 'accent' },
  audio: { labelKey: 'report.category.audio', color: 'success' },
  subtitles: { labelKey: 'report.category.subtitles', color: 'hdr' },
  other: { labelKey: 'report.category.other', color: 'glyph' },
};

const STATUS: Record<ReportStatus, Meta> = {
  open: { labelKey: 'reports.status.open', color: 'accent' },
  resolved: { labelKey: 'reports.status.resolved', color: 'success' },
  dismissed: { labelKey: 'reports.status.dismissed', color: 'glyph' },
};

const KIND: Record<ReportSubjectKind, MessageKey> = {
  movie: 'reports.kind.movie',
  show: 'reports.kind.show',
  episode: 'reports.kind.episode',
};

export function categoryMeta(c: ReportCategory): Meta {
  return CATEGORY[c];
}

export function statusMeta(s: ReportStatus): Meta {
  return STATUS[s];
}

export function kindLabelKey(k: ReportSubjectKind): MessageKey {
  return KIND[k];
}

/** The wash a report chip sits on: its own colour at 13%. */
export function soft(tone: ColorToken): ColorValue {
  return `${tone}/13`;
}
