import { declared } from '#ui/testing';

export const isRule = (node: Element): boolean =>
  declared(node, 'position') === 'absolute' && declared(node, 'height') === '1px';
