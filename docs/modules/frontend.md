# Build the page

A module's page is a React bundle the KROMA web client loads when it starts.
It renders inside the app, with the app's design system and theme. This guide
places the page in the navigation, lists what a page may import, and keeps the
bundle light.

## Before you begin

- A module with a page, such as the one
  [Write your first module](first-module.md) creates. A page lives in `ui/`,
  and the project's `package.json` depends on `@kromatv/sdk`.

## Place the page

`ui/src/module.tsx` exports the module's frontend, built by `defineModule`:

```tsx
import { defineModule } from '@kromatv/sdk';
import { lazy } from 'react';

export default defineModule({
  pages: [
    {
      path: 'notes',
      component: lazy(() => import('./NotesPage')),
      nav: {
        label: 'nav.notes',
        icon: 'puzzle',
        section: 'system',
        requires: 'settings.manage',
      },
    },
  ],
});
```

- `path` is the page's address. The link in the navigation is made from
  `section` and `path`, so the page and its link cannot disagree.
- `section` picks where the link goes. An admin group is `management`,
  `media`, `acquisition`, `system` or `maintenance`, or `admin` for the
  general one. `library` puts it in the main sidebar.
- `label` is a key of the module's `locales/`.
- `icon` is a name from
  [`module-icons.ts`](../../clients/web/src/modules/module-icons.ts).
- `requires` shows the link only to accounts with that permission. It hides a
  link and protects nothing: give the routes the page calls their own
  `requires`.

`defineModule` takes the module's id, version and dependencies from
`module.json`, and its strings from `locales/`. The build passes them in, so
the page never repeats them. Besides `pages`, it takes `settingsPanels` and
`slots`, which add to pages of the app that leave room for a module.

## Draw the page

Import components from `@kromatv/ui/kit`, and the module's hooks from
`@kromatv/sdk`. The page reaches its component through the hooks in
`ui/src/api.gen.ts`; see [Routes and the generated client](routes.md).

The admin renders every module page inside a loading state, the module's
scope, and an error boundary. A page does not draw its own loading or error
state: a hook that is still waiting shows the first, one that failed shows the
second with a retry, and a route that answered `403` shows the access-denied
panel.

## What a page may import

The app provides these, and the bundle never carries them: `@kromatv/sdk`,
`@kromatv/ui/kit` and `@kromatv/ui/tokens`, `@kromatv/core`,
`@kromatv/client` and each `@kromatv/client/<domain>`, `@kromatv/i18n`,
`react`, `react-dom`, `react-native`, `@tanstack/react-query`,
`@tanstack/react-router` and `react-call`. So there is one React, one design
system and one query cache on the page, and a module's `<Text>` renders in the
app's theme.

Outside the KROMA repository these packages are type declarations only. A
deeper kit import, such as `@kromatv/ui/kit/atoms/button`, is folded onto
`@kromatv/ui/kit`, and any other `@kromatv/*` import fails the build. Anything
else the page imports, such as `zod` or an icon set, is bundled.

## Keep the entry light

The web client loads the entry of every enabled module when it starts, so keep
`module.tsx` to `defineModule` and `lazy()`. The kit and the page's own code
then load when one of the module's pages, slots or panels first renders. An
entry that imports the kit at its top level makes every page of the app load
it, whether or not the module shows anything there.

`kroma build` bundles the page into `fe/`, and `module.json` declares its entry
with `"feRemote": { "module": "./remoteEntry.js" }`. The build also writes
`fe/shared.json`, the list of what the entry reads from the app when it loads.
The client loads the entry from `/modules/<id>@<revision>/`, an address that
changes with the bundle's content and is cached for a year.

## Next steps

- [Translate a module](strings.md)
- [Test a module](testing.md#test-the-page)
