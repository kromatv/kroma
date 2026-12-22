import { Box, EmptyState, type IconName } from '@kromatv/ui/kit';

interface BrowseEmptyProps {
  icon: IconName;
  title: string;
  hint?: string;
}

/** What a browse screen says in place of its grid when it has nothing to show. */
export function BrowseEmpty({ icon, title, hint }: Readonly<BrowseEmptyProps>) {
  return (
    <Box flex px={64}>
      <EmptyState.Root size="tv" layout="fill" icon={icon}>
        <EmptyState.Title>{title}</EmptyState.Title>
        {hint ? <EmptyState.Hint>{hint}</EmptyState.Hint> : null}
      </EmptyState.Root>
    </Box>
  );
}
