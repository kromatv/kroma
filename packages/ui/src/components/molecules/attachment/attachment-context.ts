import { createContext } from 'react';
import type { TypeRole } from '#ui/core/tokens';
import type { RadiusToken } from '#ui/core/tokens/layout';
import { partContext } from '#ui/lib/parts/part-context';

/** Where an upload is: chosen and waiting, on its way, being read, failed, or in. */
type AttachmentState = 'idle' | 'uploading' | 'processing' | 'error' | 'done';

type AttachmentSize = 'md' | 'sm' | 'xs';

type AttachmentOrientation = 'horizontal' | 'vertical';

interface AttachmentShape {
  well: number;
  glyph: number;
  pad: number;
  gap: number;
  radius: RadiusToken;
  title: TypeRole;
  width: number;
}

const SHAPE: Readonly<Record<AttachmentSize, AttachmentShape>> = {
  md: { well: 40, glyph: 20, pad: 8, gap: 10, radius: 'lg', title: 'label', width: 176 },
  sm: { well: 32, glyph: 16, pad: 6, gap: 8, radius: 'md', title: 'meta', width: 144 },
  xs: { well: 24, glyph: 14, pad: 4, gap: 6, radius: 'sm', title: 'meta', width: 112 },
};

interface AttachmentPlace {
  shape: AttachmentShape;
  state: AttachmentState;
  vertical: boolean;
}

const [AttachmentContext, useAttachment] = partContext<AttachmentPlace>('Attachment.Root');

const GroupContext = createContext(false);

export type {
  AttachmentOrientation,
  AttachmentPlace,
  AttachmentShape,
  AttachmentSize,
  AttachmentState,
};
export { AttachmentContext, GroupContext, SHAPE, useAttachment };
