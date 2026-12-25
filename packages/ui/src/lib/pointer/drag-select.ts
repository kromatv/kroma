export function suppressSelection(): () => void {
  return NOOP;
}

const NOOP = () => {};
