import { Box, Dropzone, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { drawingOf } from '../../design/drawing';
import { withGlyph } from '../../design/with-glyph';
import { useIcon } from '../state/studio-context';

function useDropped() {
  const { change } = useIcon();
  const [trouble, setTrouble] = useState<string | null>(null);
  const take = async (file: File) => {
    const drawing = drawingOf(await file.text(), file.name);
    change((now) => withGlyph(now, drawing));
    setTrouble(null);
  };
  return {
    trouble,
    refuse: () => setTrouble('Only an SVG file can go in an icon'),
    drop: ([file]: readonly File[]) => {
      if (file) {
        take(file).catch((error: Error) => setTrouble(error.message));
      }
    },
  };
}

/** The module author's own SVG in place of an icon. */
export function DrawingPanel() {
  const { trouble, refuse, drop } = useDropped();
  return (
    <Box gap={12}>
      <Dropzone.Root label="Your own SVG" accept=".svg" onDrop={drop} onReject={refuse}>
        <Dropzone.Icon name="file-upload" />
        <Dropzone.Title>Drop an SVG here</Dropzone.Title>
        <Dropzone.Description>
          or click to browse. A single file, 64 KB at most
        </Dropzone.Description>
      </Dropzone.Root>
      {trouble ? (
        <Text variant="meta" color="danger">
          {trouble}
        </Text>
      ) : null}
      <Text variant="meta" color="textDim">
        Parts drawn in currentColor take the icon's colour. The others keep their own.
      </Text>
    </Box>
  );
}
