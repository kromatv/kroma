const PREAMBLE = `"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
function __kromaShared(key) {
  var shared = globalThis["__KROMA_SHARED__"];
  var mod = shared && shared[key];
  if (!mod) throw new Error("kroma module: the host provides no " + JSON.stringify(key) + "; this bundle only runs inside a KROMA client");
  return mod;
}
`;

function notesPages(id: string): string {
  return `
var jsx = __kromaShared("react/jsx-runtime");
var kit = __kromaShared("@kromatv/ui/kit");
var rn = __kromaShared("react-native");
var router = __kromaShared("@tanstack/react-router");
function NotesPage(props) {
  var navigate = router.useNavigate();
  return jsx.jsxs(kit.Box, { children: [
    jsx.jsx(kit.Text, { children: props.host.i18n.t("heading") }),
    jsx.jsx(rn.Pressable, {
      role: "button",
      onPress: function () { navigate({ to: "/admin/modules/$id", params: { id: ${JSON.stringify(id)} } }); },
      children: jsx.jsx(kit.Text, { children: "Module settings" })
    }),
    jsx.jsx(router.Link, { to: "/admin/$", params: { _splat: "notes/archive" }, children: jsx.jsx(kit.Text, { children: "Archive" }) }),
    jsx.jsx(router.Link, { to: "/admin/downloads", search: { tab: "wanted" }, children: jsx.jsx(kit.Text, { children: "Downloads" }) })
  ] });
}
var ArchivePage = __kromaShared("react").memo(function () {
  return jsx.jsx(kit.Text, { children: "The archived notes" });
});
function NotesPanel(props) {
  return jsx.jsx(kit.Text, { children: "Notes panel for " + props.host.auth.userId });
}
`;
}

export function notesNative(id = 'tv.acme.notes'): string {
  return `${PREAMBLE}${notesPages(id)}
var sdk = __kromaShared("@kromatv/module-sdk");
exports.default = sdk.defineModule({ id: ${JSON.stringify(id)}, version: "0.1.0" }, {
  pages: [
    { path: "notes", component: NotesPage, nav: { label: "Notes", section: "acquisition" } },
    { path: "notes/archive", component: ArchivePage }
  ],
  settingsPanels: [{ id: "general", label: "Notes", component: NotesPanel }],
  locales: { "./locales/en.json": { heading: "Every note" } }
});
`;
}

export function lampsNative(id = 'tv.acme.lamps'): string {
  return `${PREAMBLE}
var jsx = __kromaShared("react/jsx-runtime");
var kit = __kromaShared("@kromatv/ui/kit");
var sdk = __kromaShared("@kromatv/module-sdk");
function LampsPage() {
  return jsx.jsx(kit.Text, { children: "Lamps through the " + sdk.useAdminHost().moduleMount + " mount" });
}
exports.default = sdk.defineModule({ id: ${JSON.stringify(id)}, version: "0.1.0" }, {
  pages: [
    { path: "lamps", component: LampsPage, nav: { label: "nav.lamps", icon: "lights", section: "library" } }
  ],
  locales: { "./locales/en.json": { "nav.lamps": "Lamps" } }
});
`;
}

export const THROWING_NATIVE = `${PREAMBLE}
var dom = __kromaShared("react-dom");
exports.default = dom;
`;

export const EMPTY_NATIVE = `${PREAMBLE}
exports.default = { id: "tv.acme.empty" };
`;

export function dependentNative(id: string, needs: string): string {
  return `${PREAMBLE}
var sdk = __kromaShared("@kromatv/module-sdk");
exports.default = sdk.defineModule({ id: ${JSON.stringify(id)}, version: "0.1.0", dependencies: { ${JSON.stringify(needs)}: "^1" } }, {});
`;
}

export function failingSetupNative(id: string): string {
  return `${PREAMBLE}
var sdk = __kromaShared("@kromatv/module-sdk");
exports.default = sdk.defineModule({ id: ${JSON.stringify(id)}, version: "0.1.0" }, {
  setup: function () { throw new Error("the setup broke"); }
});
`;
}
