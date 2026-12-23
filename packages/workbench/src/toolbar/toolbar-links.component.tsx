import { type CopyState, type IconName, useCopy, webWindow } from '@kromatv/ui/kit';
import type { ColorToken } from '@kromatv/ui/tokens';
import { useStorySource } from '../history/source';
import { openWebLink } from '../link';
import { IconTool, Sep } from './toolbar-menu.component';

const SOURCE_LABEL = 'Read this component’s source on GitHub';
const SOURCE_UNCOMMITTED = `${SOURCE_LABEL}, as it was at the last commit`;

const LINK_FACE: Record<CopyState, { label: string; glyph: IconName; ink: ColorToken }> = {
  idle: { label: 'Copy a link to this story', glyph: 'link', ink: 'textMuted' },
  copied: { label: 'Link copied', glyph: 'check', ink: 'success' },
  failed: { label: 'Could not copy the link', glyph: 'alert-triangle', ink: 'danger' },
};

/** Opens the story's source. Draws nothing where the host never said where its
 * code lives. */
function ViewSource() {
  const source = useStorySource();
  if (!source) {
    return null;
  }
  return (
    <IconTool
      glyph="brand-github"
      label={source.dirty ? SOURCE_UNCOMMITTED : SOURCE_LABEL}
      onPress={() => openWebLink(source.href)}
    />
  );
}

/** Copies the address of the story, and the rule that closes the links. Draws
 * neither where there is no clipboard. */
function CopyLink() {
  const { available, state, copy } = useCopy();
  if (!available) {
    return null;
  }
  return (
    <>
      <IconTool {...LINK_FACE[state]} onPress={() => copy(webWindow()?.location?.href)} />
      <Sep />
    </>
  );
}

export { CopyLink, ViewSource };
