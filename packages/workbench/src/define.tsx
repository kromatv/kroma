// Takes the facts and returns the component, so a host writes no hooks: the state, the lens and
// the router are made once, here.

import { type ReactNode, useMemo, useState } from 'react';
import { type Registry, storyEntries } from './discovery/entry';
import type { Page } from './page/page';
import { slug } from './story/registry';
import { pathRouter, type WorkbenchRouter } from './router/router';
import type { StorySource } from './history/source';
import type { Choice, ToolbarLens } from './toolbar/toolbar.component';
import { Workbench } from './workbench.component';

// A context every story needs to render (KROMA's translator) whose value is worth changing while
// looking. The workbench holds the state, wraps the tree and adds a lens.
interface ProviderSpec<T extends string> {
  name: string;
  glyph?: NonNullable<ToolbarLens['glyph']>;
  // Defaults to a slug of `name`.
  id?: string;
  // The first value is the default.
  values: readonly { value: T; label: string }[];
  initial?: T;
  // Gets the value, a setter and the tree, so the provider keeps the shape the app gave it.
  render: (value: T, set: (next: T) => void, children: ReactNode) => ReactNode;
}

interface WorkbenchDefinition<T extends string = string> {
  // From `indexVite`, which fetches a story when it is opened, or from `discoverVite` and
  // `discoverMetro`, which compile them all.
  stories: Registry;
  // From `discoverPagesVite` or `discoverPagesMetro`.
  pages?: readonly Page[];
  brand?: ReactNode;
  title?: string;
  footer?: ReactNode;
  // Defaults to `pathRouter()`. A mount inside a host's router wants `memoryRouter()` or
  // `tanstackRouter()`; a shell loaded from files wants `searchParamsRouter()`.
  router?: WorkbenchRouter;
  provider?: ProviderSpec<T>;
  lenses?: readonly ToolbarLens[];
  // Where the stories' code is published and at which revision. Without it there is no link to a
  // source.
  source?: StorySource;
}

// Made once, outside any render: a router is a hook, and a new one per render would lose the
// location.
function defineWorkbench<T extends string = string>(
  definition: WorkbenchDefinition<T>,
): () => ReactNode {
  const { pages, brand, title, footer, provider, source, lenses = [] } = definition;
  // Out here: made again in a render, it would fetch the open story each time.
  const stories = storyEntries(definition.stories);
  const router = definition.router ?? pathRouter();

  const shared = { stories, pages, brand, title, footer, router, source };

  if (!provider) {
    return function ConfiguredWorkbench() {
      return <Workbench {...shared} lenses={lenses} />;
    };
  }

  const first = provider.values[0]?.value as T;
  const choices: Choice<string>[] = provider.values.map(({ value, label }) => ({ value, label }));
  const lensId = provider.id ?? slug(provider.name);

  return function ConfiguredWorkbench() {
    const [value, setValue] = useState<T>(provider.initial ?? first);
    const all = useMemo<ToolbarLens[]>(
      () => [
        {
          id: lensId,
          name: provider.name,
          glyph: provider.glyph,
          choices,
          value,
          onChange: (next) => setValue(next as T),
        },
        ...lenses,
      ],
      [value],
    );
    return provider.render(value, setValue, <Workbench {...shared} lenses={all} />);
  };
}

export type { ProviderSpec, WorkbenchDefinition };
export { defineWorkbench };
