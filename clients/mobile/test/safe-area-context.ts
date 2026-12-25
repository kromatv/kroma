import type { ReactNode } from 'react';

const NONE = { top: 0, right: 0, bottom: 0, left: 0 };

export const useSafeAreaInsets = () => NONE;
export const SafeAreaProvider = ({ children }: Readonly<{ children: ReactNode }>) => children;
