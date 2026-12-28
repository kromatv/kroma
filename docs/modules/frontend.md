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
      component: lazy(() => import('./notes-page')),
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
  general one. `library` puts it in the main sidebar, under Your space, for
  every account.
- A page in an admin group reaches the module's routes at
  `/api/admin/m/<id>`, which only an admin reaches. A `library` page reaches
  them at `/api/module/<id>`, which any signed-in account reaches, so each
  route checks who calls it: take the `User` and keep what it reads and
  writes to that account. A server from 0.1.40 renders a `library` page this
  way.
- `label` is a key of the module's `locales/`.
- `icon` is the name of any [Tabler icon](https://tabler.io/icons), as in
  `notebook`. The phone and tablet apps carry only the icons KROMA itself
  uses, and show a grid of squares for another.
- `requires` shows the link only to accounts with that permission. It hides a
  link and protects nothing: give the routes the page calls their own
  `requires`.

`defineModule` takes the module's id, version and dependencies from
`module.json`, and its strings from `locales/`. The build passes them in, so
the page never repeats them. Besides `pages`, it takes `settingsPanels` and
`slots`, which add to pages of the app that leave room for a module.

## Fill a place in the app

Some pages of the app leave a named place, a slot, for modules: the admin page
of a request leaves `requests.detail` for the release search. A module fills
one in two places that must agree: `module.json` lists it under `ui`, and
`defineModule` gives the component. The server and the Store read `ui`, so
they know where a module shows without loading its page, and the install
screen lists those places for the operator to accept.

1. In `module.json`, list the slot under `ui`, with an id for what the module
   puts there, and raise the server floor to the first server that draws
   slots this way:

   ```json
   "engines": { "server": ">=0.1.40" },
   "ui": {
     "requests.detail": [{ "id": "search" }]
   }
   ```

2. In `ui/src/module.tsx`, give `slots` the component, under the same name:

   ```tsx
   export default defineModule({
     slots: {
       'requests.detail': lazy(() => import('./SearchPanel')),
     },
   });
   ```

   The component takes the props the page hands that slot, typed by the
   slot's name.

3. Run `kroma check`. It refuses a slot the app does not open, a panel slot
   listed twice, an id used twice, and a server floor below `0.1.40`.

`kroma check` and `kroma dev` write `ui/src/slots.d.ts` from `ui`, which keep
your editor and the check honest: `slots` must fill exactly the slots `ui`
lists. Keep the file out of git, as `ui/src/messages.d.ts` is.

The slots the app opens, and the props each hands its component, are
`SlotProps` in the SDK. Each module's part of a slot renders on its own: one
that throws shows a short failure with a retry, one still loading holds the
place the page chose, and the rest of the page draws either way.

`title.actions` and `episode.actions` take an action instead of a component,
a menu entry the app draws and runs with no page.
[Add an action to a title](actions.md) covers them.

## Open a place for other modules

A module's own page can leave a slot for other modules to fill, as the
downloads module could leave one under a download client's settings for that
client's own fields. The slot is named `<its id>/<name>`, and the module
describes it in its contract, `points/<its id>.json`, beside its points:

```json
"slots": {
  "client.settings": {
    "kind": "panel",
    "version": 1,
    "revision": 1,
    "props": "ClientSettingsProps",
    "doc": "A download client's own settings, under the common ones."
  }
},
"types": {
  "ClientSettingsProps": { "fields": { "clientId": "string", "readOnly": "bool" } }
}
```

`props` names a struct of the same file, the props the page hands each
module's component. [Open a slot](points.md#open-a-slot) has the rules.

1. In the module that opens the slot, draw it with `<ModuleSlot>` and the
   props:

   ```tsx
   <ModuleSlot
     name="tv.kroma.torrents/client.settings"
     clientId={client.id}
     readOnly={!canManage}
   />
   ```

   `kroma check` and `kroma dev` add the slot's props to `ui/src/slots.d.ts`,
   so a wrong name or a missing prop fails the typecheck.

2. In a module that fills it, pin the contract, which also prints the `ui`
   entry:

   ```bash
   bun run kroma point add tv.kroma.torrents
   ```

3. List the slot under `ui`, as a slot of the app:

   ```json
   "ui": {
     "tv.kroma.torrents/client.settings": [{ "id": "advanced" }]
   }
   ```

4. Give `defineModule` the component. Its props are the ones the contract
   names:

   ```tsx
   slots: {
     'tv.kroma.torrents/client.settings': lazy(() => import('./AdvancedSettings')),
   },
   ```

`kroma check` refuses a slot of another module when the module has no copy of
that module's contract, or when its copy does not open the slot. A module may
fill a slot its own contract opens. Each module's part renders as it does in a
slot of the app: in its own scope and error boundary, in dependency order.
An admin can change that order, or hide a module from a slot, under Admin →
Modules → Places, and the change reaches every account on every device.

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

The same build writes `fe/native.js`, the whole frontend as one script, for a
host that runs a module's pages natively and cannot load the web entry, such
as the mobile app. It is built from the same source with the same imports, so
a page needs nothing of its own for it.

## In the mobile app

The mobile app runs a module's pages and settings panels itself, with no web
view. Once an account signs in, the app lists the modules, fetches the
`native.js` of each enabled one, and evaluates it with the app's own copy of
every package above, then registers what it exports. Its screens do not wait
for this. It fetches a script again only when the module's bundle changes. A
module whose script fails to load is left out, and its page in the console says
why.

The page renders with the app's kit, so what it draws with `@kromatv/ui/kit`
and `react-native` looks the same in the app and on the web. Four things work
differently there:

- `react-dom` is not there. A page that imports it fails to load in the app.
- `@tanstack/react-router` offers `useNavigate` and `Link` and nothing else.
  Add it to your `devDependencies` for its types: the host brings the code.
  They take the same targets as on the web. An address the app has a screen
  for opens that screen, a page a module registered opens in the app, and
  anything else opens the server's web page in the in-app browser.
- A page's links show in the console menu under their admin group, or under
  **Module pages** for a `library` page.
- A page outside the admin sections, such as a `library` page, opens outside
  the console and reaches the module's routes at `/api/module/<id>`, as on the
  web. The app lists it in the sidebar on a tablet and on the **Account** tab
  on a phone, for every account whose rights meet its `requires`.

## Next steps

- [Translate a module](strings.md)
- [Test a module](testing.md#test-the-page)
