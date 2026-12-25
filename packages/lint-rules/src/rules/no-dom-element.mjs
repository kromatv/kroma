import { defineRule } from '../define-rule.mjs';

const DOM_ELEMENT = /^[a-z]/;

export default defineRule(
  'no-dom-element',
  {
    description: 'A module page and a screen the phone shares draw with the kit, never with HTML.',
    why: 'The mobile app runs the same source under React Native, which has no HTML: one <div>, <a> or <input> throws "View config getter callback for component `div` must be a function" and takes the whole page down with it. The web client draws it, so nothing shows the fault until somebody opens that step on a phone.',
    scope:
      'JSX elements with a lowercase name (<div>, <a>, <label>, <code>) in the files configured in .oxlintrc.json: modules/*/ui/src, packages/admin/src, packages/app/src and packages/module-sdk/src.',
    repair:
      'Use the kit: Box or Row for a <div>, ScrollArea for one that scrolls, Text for words (font="mono" for a <code>), CodeBlock for a <pre>, Field.Input for an <input>, Checkbox or a Focusable with CheckboxFace for a tick, and a control whose onPress calls Linking.openURL from react-native for an <a> that leaves the app.',
    exceptions:
      'Tests and fixtures are not checked. The kit and the television app are not in scope: they keep the few parts only a browser draws behind their own guards. A component rendered from a variable, such as <Tag />, is not inspected.',
    verification:
      'Run bun run check, then open the page in the mobile app and go through each of its steps.',
    invalid: ['<div style={LIST}>{rows}</div>;', '<a href={url}>{label}</a>;'],
    valid: ['<Box maxH={320}>{rows}</Box>;', '<Stepper.List>{steps}</Stepper.List>;'],
  },
  {
    meta: {
      messages: {
        dom: 'React Native has no <{{name}}>: this page crashes on a phone. Draw it with the kit. Run bun run --cwd packages/lint-rules rules no-dom-element for repair steps.',
      },
    },
    create(context) {
      return {
        JSXOpeningElement(node) {
          const { name } = node;
          if (name.type === 'JSXIdentifier' && DOM_ELEMENT.test(name.name)) {
            context.report({ node, messageId: 'dom', data: { name: name.name } });
          }
        },
      };
    },
  },
);
