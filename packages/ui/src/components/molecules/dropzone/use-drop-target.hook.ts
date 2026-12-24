import { type DragEvent, useState } from 'react';

interface DropTarget {
  inert: boolean;
  onFiles: (files: FileList) => void;
}

/** Takes files dropped on an element, and says while some are held over it. The
 *  browser would open a file dropped on an `inert` one, so that drop is taken
 *  and goes nowhere. */
export function useDropTarget({ inert, onFiles }: DropTarget) {
  const [over, setOver] = useState(false);
  return {
    over,
    onDragOver: (event: DragEvent) => {
      event.preventDefault();
      if (!inert) {
        setOver(true);
      }
    },
    onDragLeave: () => setOver(false),
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      setOver(false);
      if (!inert) {
        onFiles(event.dataTransfer?.files);
      }
    },
  };
}
