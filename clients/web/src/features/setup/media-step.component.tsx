import { useState } from 'react';
import { LibraryArriving } from '#web/features/setup/media/library-arriving.component';
import { PickFolders } from '#web/features/setup/media/pick-folders.component';
import { useOwnLibraries } from '#web/features/setup/media/use-libraries.hook';
import type { ScanFeed } from '#web/features/setup/scan-feed';

interface MediaStepProps {
  feed: ScanFeed;
  onBack: () => void;
  onContinue: () => void;
}

/** Where the media is. Each folder becomes a library and its scan starts at
 * once. From then on the step shows the library arriving, and the owner goes
 * on while it does. */
export function MediaStep({ feed, onBack, onContinue }: Readonly<MediaStepProps>) {
  const libraries = useOwnLibraries();
  const [adding, setAdding] = useState(false);
  const stopAdding = () => setAdding(false);
  if (!libraries) {
    return null;
  }
  if (libraries.length === 0) {
    return <PickFolders onBack={onBack} onSkip={onContinue} onAdded={stopAdding} />;
  }
  if (adding) {
    return <PickFolders onBack={stopAdding} onAdded={stopAdding} />;
  }
  return (
    <LibraryArriving
      libraries={libraries}
      feed={feed}
      onAddMore={() => setAdding(true)}
      onBack={onBack}
      onContinue={onContinue}
    />
  );
}
