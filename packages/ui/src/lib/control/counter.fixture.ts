import { defineControl } from './define-control';

export const counter = defineControl('counter', {
  state: { value: 0 },
  options: { step: 1 },
  actions: {
    increment: ({ value, step }) => ({ value: value + step }),
    jump: (_now, to: number) => ({ value: to }),
  },
});
