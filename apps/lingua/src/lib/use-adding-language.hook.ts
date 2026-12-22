import { useState } from 'react';
import { addLanguageCommand, syncCommand } from '#site/lib/command-actions';
import { useCommands } from '#site/lib/use-command-menu.hook';
import type { SyncDrive } from '#site/lib/use-sync-now.hook';
import type { ProjectView } from '#site/lib/views';

/** Whether the viewer is picking a language to add to the project on the page. `add` is null when they cannot: nobody signed in, or its `lingua.json` could not be read. */
export function useAddingLanguage({ viewer, project }: ProjectView) {
  const [open, setOpen] = useState(false);
  const canAdd = viewer !== null && project.error === null;
  return { open, add: canAdd ? () => setOpen(true) : null, close: () => setOpen(false) };
}

/** Lends the command menu what a project's page can do: add a language, and sync the repository. */
export function useProjectCommands(
  project: string,
  { add, drive }: { add: (() => void) | null; drive: SyncDrive | null },
): void {
  useCommands([
    ...(add ? [addLanguageCommand(add)] : []),
    ...(drive ? [syncCommand(project, drive.run)] : []),
  ]);
}
