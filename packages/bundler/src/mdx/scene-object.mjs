import { attributeOf, literal, property } from './estree.mjs';
import { isTake, takeOf } from './scene-take.mjs';

/** One `<Scene>` as the object the workbench reads, its take moved off its
 *  children and onto the element as the attribute the component understands. */
export function sceneObject(node, file) {
  const fail = (reason) => file.fail(`<Scene>: ${reason}`, node);
  const attributes = attributesOf(node, fail);
  const args = attributes.get('args');
  const take = takeIn(node, String(file.value), fail);
  if (take?.name === 'example' && args) {
    fail('a fixed take composes its own values, so `args` would move nothing');
  }
  const properties = [property('name', literal(attributes.get('name').value))];
  if (args) {
    properties.push(property('args', bracedValue(args, fail)));
  }
  if (take) {
    properties.push(property(take.name, take.expression), property('code', literal(take.code)));
    node.attributes.push(attributeOf(take.name, take.expression, take.code));
    node.children = node.children.filter((child) => !isTake(child));
  }
  return { type: 'ObjectExpression', properties };
}

function attributesOf(node, fail) {
  if (node.attributes.some(({ type }) => type !== 'mdxJsxAttribute')) {
    fail('a spread attribute has no scene to describe');
  }
  const attributes = new Map(node.attributes.map((attribute) => [attribute.name, attribute]));
  if (typeof attributes.get('name')?.value !== 'string') {
    fail('every scene names itself: name="..."');
  }
  const written = ['render', 'example'].find((name) => attributes.has(name));
  if (written) {
    fail(`the take is written as a child, not a \`${written}\` prop`);
  }
  return attributes;
}

function takeIn(node, doc, fail) {
  const [take, ...others] = node.children.filter(isTake);
  if (others.length > 0) {
    fail('one take per scene; compose two elements under one');
  }
  return take && takeOf(take, doc, fail);
}

function bracedValue({ value }, fail) {
  if (typeof value === 'string' || !value?.data?.estree) {
    fail('`args` takes an object in braces');
  }
  return value.data.estree.body[0].expression;
}
