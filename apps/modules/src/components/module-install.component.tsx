import { ListRow } from '@kromatv/ui/kit/molecules/list-row';

/** Where a module is installed from, and what its file is for. */
export function ModuleInstall({ name }: Readonly<{ name: string }>) {
  return (
    <ListRow.Group>
      <ListRow.Root icon="server">
        <ListRow.Label>Install it from your server</ListRow.Label>
        <ListRow.Hint>
          {`Open Admin, Modules, then ${name}. The .kmod file is for a server that cannot reach this site.`}
        </ListRow.Hint>
      </ListRow.Root>
    </ListRow.Group>
  );
}
