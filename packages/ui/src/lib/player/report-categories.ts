import type { ReportCategory } from '@kromatv/client/reports';
import type { MessageKey } from '@kromatv/i18n';
import type { IconName } from '../icons/glyph';

export interface ReportCategoryMeta {
  key: ReportCategory;
  labelKey: MessageKey;
  hintKey: MessageKey;
  icon: IconName;
}

export const REPORT_CATEGORIES: readonly ReportCategoryMeta[] = [
  {
    key: 'metadata',
    labelKey: 'report.category.metadata',
    hintKey: 'report.category.metadataHint',
    icon: 'info-circle',
  },
  {
    key: 'video',
    labelKey: 'report.category.video',
    hintKey: 'report.category.videoHint',
    icon: 'video',
  },
  {
    key: 'audio',
    labelKey: 'report.category.audio',
    hintKey: 'report.category.audioHint',
    icon: 'volume',
  },
  {
    key: 'subtitles',
    labelKey: 'report.category.subtitles',
    hintKey: 'report.category.subtitlesHint',
    icon: 'message',
  },
  {
    key: 'other',
    labelKey: 'report.category.other',
    hintKey: 'report.category.otherHint',
    icon: 'dots-circle-horizontal',
  },
];
