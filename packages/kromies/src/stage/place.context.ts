import { createContext } from 'react';

/** Where a Kromie stands from left to right, in metres, or null when it has no stage yet. */
export const PlaceContext = createContext<number | null>(null);
