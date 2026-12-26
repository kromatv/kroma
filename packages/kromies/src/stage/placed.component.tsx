import { useEffect } from 'react';

/** Tells that what it is written beside is in the scene. */
export function Placed({ onPlaced }: Readonly<{ onPlaced: () => void }>) {
  useEffect(onPlaced, [onPlaced]);
  return null;
}
