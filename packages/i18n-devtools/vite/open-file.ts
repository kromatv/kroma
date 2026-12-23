import launchEditor from 'launch-editor';
import type { ViteDevServer } from 'vite';
import { launcherOf, resolveFile, within } from './editors.ts';

const POSITION = /:\d+(?::\d+)?$/;

/** Opens a file the dev server may serve in the editor named, or in the one
 *  that is running. False when it is refused or that editor is gone. */
export function openFile(file: string, editor: string, { config }: ViteDevServer): boolean {
  const at = resolveFile(file, config.root);
  if (!at || !within(at.replace(POSITION, ''), config.server.fs.allow)) {
    config.logger.warn(`[i18n] refused to open ${file}`);
    return false;
  }
  const launcher = editor ? launcherOf(editor) : null;
  if (editor && !launcher) {
    config.logger.warn(`[i18n] editor ${editor} is no longer available`);
    return false;
  }
  launchEditor(at, launcher ?? undefined, (name, error) => {
    config.logger.warn(`[i18n] could not open ${name}: ${error ?? 'no editor found'}`);
  });
  return true;
}
