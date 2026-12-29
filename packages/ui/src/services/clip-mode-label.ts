import type { MessageKey } from '@kromatv/i18n';
import type { ClipMode } from './preview-clips';

/** What a settings row calls each way. */
export const CLIP_MODE_LABEL = {
  sound: 'settings.previewClipsWithSound',
  silent: 'settings.previewClipsWithoutSound',
  off: 'settings.previewClipsOff',
} as const satisfies Record<ClipMode, MessageKey>;
