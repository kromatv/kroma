// By function (Layout, Input), not by atomic level: that would spread the inputs over three
// branches.

import { Box, styles } from '@kromatv/ui/kit';
import { type ReactNode, useState } from 'react';
import { ScrollView } from 'react-native';
import { RULE_TOP } from '../chrome';
import type { StoryEntry } from '../discovery/entry';
import type { WorkbenchLayout } from '../layout';
import type { Page } from '../page/page';
import { groupBy } from '../story/registry';
import { Branch, Brand, Leaf, SearchButton } from './sidebar-rows.component';

interface SidebarProps {
  stories: readonly StoryEntry[];
  pages?: readonly Page[];
  selected: string;
  onSelect: (id: string) => void;
  onOpenPage?: (id: string) => void;
  onSearch: () => void;
  // Slots: this package has no design system of its own.
  brand?: ReactNode;
  title?: string;
  footer?: ReactNode;
  layout: WorkbenchLayout;
  onClose?: () => void;
}

interface TreeGroup {
  group: string;
  entries: readonly StoryEntry[];
}

function tree(stories: readonly StoryEntry[]): TreeGroup[] {
  return groupBy(stories, (story) => story.group).map(({ key: group, items }) => ({
    group,
    entries: items,
  }));
}

// Articles too: they share the ids, and a guide would otherwise open the first component's branch.
function revealPath(
  groups: readonly TreeGroup[],
  pages: readonly Page[] | undefined,
  selected: string,
): Set<string> {
  const open = new Set<string>();
  const page = pages?.find((entry) => entry.id === selected);
  if (page) {
    open.add(page.group);
    return open;
  }
  for (const { group, entries } of groups) {
    if (entries.some((story) => story.id === selected)) {
      open.add(group);
    }
  }
  // A link to a story that has moved still opens something.
  if (open.size === 0 && groups[0]) {
    open.add(groups[0].group);
  }
  return open;
}

function Sidebar({
  stories,
  pages,
  onOpenPage,
  selected,
  onSelect,
  onSearch,
  brand,
  title = 'Workbench',
  footer,
  layout,
  onClose,
}: Readonly<SidebarProps>) {
  const groups = tree(stories);
  // Here and not in the shell, so it survives a change of story.
  const [open, setOpen] = useState(() => revealPath(groups, pages, selected));
  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) {
        next.add(key);
      }
      return next;
    });

  // Added, never reset: the branches someone opened stay open.
  const path = revealPath(groups, pages, selected);
  if (![...path].every((key) => open.has(key))) {
    setOpen(new Set([...open, ...path]));
  }

  return (
    <Box
      flex={onClose ? undefined : true}
      w={onClose ? layout.navWidth : undefined}
      bg="surface1"
      shrink={0}
      style={onClose ? s.drawer : s.border}
    >
      <Brand brand={brand} title={title} count={stories.length} onClose={onClose} />
      <Box px={12} pb={10}>
        <SearchButton onPress={onSearch} />
      </Box>
      {/* No indicator: in a browser it lies on the resize seam, and the cursor flickered between
          the two. */}
      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.list}
        showsVerticalScrollIndicator={false}
      >
        {groupBy(pages ?? [], (page) => page.group).map(({ key: group, items }) => (
          <Section
            key={group}
            group={group}
            count={items.length}
            open={open.has(group)}
            onToggle={() => toggle(group)}
          >
            {items.map((page) => (
              <Leaf
                key={page.id}
                name={page.title}
                active={page.id === selected}
                onPress={() => onOpenPage?.(page.id)}
              />
            ))}
          </Section>
        ))}
        {groups.map(({ group, entries }) => (
          <Section
            key={group}
            group={group}
            count={entries.length}
            open={open.has(group)}
            onToggle={() => toggle(group)}
          >
            {entries.map((story) => (
              <Leaf
                key={story.id}
                name={story.name}
                active={story.id === selected}
                onPress={() => onSelect(story.id)}
              />
            ))}
          </Section>
        ))}
      </ScrollView>
      {footer ? (
        // Outside the ScrollView, so it stays put.
        <Box px={16} py={12} style={RULE_TOP}>
          {footer}
        </Box>
      ) : null}
    </Box>
  );
}

function Section({
  group,
  count,
  open,
  onToggle,
  children,
}: Readonly<{
  group: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}>) {
  return (
    <Box>
      <Branch label={group} count={count} open={open} onPress={onToggle} />
      {open ? children : null}
    </Box>
  );
}

const s = styles({
  scroll: { flex: true },
  list: { pb: 32, pe: 10 },
  border: { borderEndWidth: 1, borderEndColor: 'border' },
  drawer: { borderEndWidth: 1, borderEndColor: 'borderStrong', shadow: 'pop' },
});

export { Sidebar };
