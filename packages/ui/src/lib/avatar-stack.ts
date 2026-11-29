import { createContext, useContext } from 'react';

/** What an <AvatarGroup.Root> declares to its members: the diameter they share. */
interface AvatarStack {
  size: number;
}

const AvatarStackContext = createContext<AvatarStack | null>(null);

/** The stack an avatar is drawn in, or `null` when it stands alone. */
function useAvatarStack(): AvatarStack | null {
  return useContext(AvatarStackContext);
}

export type { AvatarStack };
export { AvatarStackContext, useAvatarStack };
