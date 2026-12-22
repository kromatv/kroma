import type { ReportCategory } from '@kromatv/client/reports';
import type { MessageKey } from '@kromatv/i18n';
import {
  type Icon,
  IconDotsCircleHorizontal,
  IconInfoCircle,
  IconMessage,
  IconVideo,
  IconVolume,
} from '@tabler/icons-react';

export interface CategoryChoice {
  key: ReportCategory;
  labelKey: MessageKey;
  hintKey: MessageKey;
  Icon: Icon;
}

/** What can be wrong with a title, in the order the dialog lists it. */
export const CATEGORIES: readonly CategoryChoice[] = [
  {
    key: 'metadata',
    labelKey: 'report.category.metadata',
    hintKey: 'report.category.metadataHint',
    Icon: IconInfoCircle,
  },
  {
    key: 'video',
    labelKey: 'report.category.video',
    hintKey: 'report.category.videoHint',
    Icon: IconVideo,
  },
  {
    key: 'audio',
    labelKey: 'report.category.audio',
    hintKey: 'report.category.audioHint',
    Icon: IconVolume,
  },
  {
    key: 'subtitles',
    labelKey: 'report.category.subtitles',
    hintKey: 'report.category.subtitlesHint',
    Icon: IconMessage,
  },
  {
    key: 'other',
    labelKey: 'report.category.other',
    hintKey: 'report.category.otherHint',
    Icon: IconDotsCircleHorizontal,
  },
];
