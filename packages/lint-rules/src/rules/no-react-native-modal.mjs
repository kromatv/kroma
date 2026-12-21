import { defineRule } from '../define-rule.mjs';

function nameOf(node) {
  return node.name ?? node.value;
}

function readsHost(object, type, hosts) {
  return object.type === type && hosts.has(object.name);
}

function importsOf(node, hosts, report) {
  if (node.source.value !== 'react-native' || node.importKind === 'type') {
    return;
  }
  for (const specifier of node.specifiers) {
    if (specifier.type !== 'ImportSpecifier') {
      hosts.add(specifier.local.name);
    } else if (nameOf(specifier.imported) === 'Modal' && specifier.importKind !== 'type') {
      report(specifier);
    }
  }
}

function reExportsOf(node, report) {
  if (node.source?.value !== 'react-native') {
    return;
  }
  for (const specifier of node.specifiers) {
    if (nameOf(specifier.local) === 'Modal') {
      report(specifier);
    }
  }
}

export default defineRule(
  'no-react-native-modal',
  {
    description: "Open a modal through the kit's Modal, never React Native's own.",
    why: "React Native's Modal turns only to portrait on an iPhone unless told otherwise. In a release build, iOS closes the app when one opens over a screen turned on its side, such as the player in fullscreen. The kit's Modal turns to every side the screen under it turns to.",
    scope:
      "Named Modal imports and re-exports from react-native, aliases included, and Modal member access on a default or namespace import of react-native. The kit's own Modal, in packages/ui/src/lib/overlay/modal.component.tsx, is the one file allowed to import it.",
    repair:
      "Import Modal from @kromatv/ui/kit in a client, or from #ui/lib/overlay/modal.component inside the kit. It takes React Native's props except supportedOrientations, which it sets itself: drop that prop.",
    exceptions:
      'Type-only imports from react-native are allowed. CommonJS requires and indirect aliases are not inspected. No automatic fix.',
    verification:
      'Run bun run check, then open the modal over a landscape screen on an iPhone release build. Source: TestFlight crash UIApplicationInvalidInterfaceOrientation.',
    invalid: [
      "import { Modal } from 'react-native';",
      "import * as RN from 'react-native'; <RN.Modal visible />;",
    ],
    valid: ["import { Modal } from '@kromatv/ui/kit';"],
  },
  {
    meta: {
      messages: {
        modal:
          "React Native's Modal allows only portrait on an iPhone, and iOS closes the app when one opens over a screen on its side. Import Modal from @kromatv/ui/kit. Run bun run --cwd packages/lint-rules rules no-react-native-modal for repair steps.",
      },
    },
    create(context) {
      const hosts = new Set();
      const report = (node) => context.report({ node, messageId: 'modal' });
      return {
        ImportDeclaration: (node) => importsOf(node, hosts, report),
        ExportNamedDeclaration: (node) => reExportsOf(node, report),
        MemberExpression: (node) => {
          const property = node.computed ? node.property.value : node.property.name;
          if (property === 'Modal' && readsHost(node.object, 'Identifier', hosts)) {
            report(node);
          }
        },
        JSXMemberExpression: (node) => {
          if (node.property.name === 'Modal' && readsHost(node.object, 'JSXIdentifier', hosts)) {
            report(node);
          }
        },
      };
    },
  },
);
