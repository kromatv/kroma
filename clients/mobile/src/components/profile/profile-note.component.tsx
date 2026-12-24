import { Box, styles, Text } from '@kromatv/ui/kit';
import { type } from '#mobile/lib/theme';

export type Note = { text: string; ok: boolean } | null;

export function ProfileNote({ note }: Readonly<{ note: Note }>) {
  if (!note) {
    return null;
  }
  return (
    <Box role={note.ok ? 'status' : 'alert'}>
      <Text style={[s.message, note.ok ? s.messageOk : s.messageBad]}>{note.text}</Text>
    </Box>
  );
}

const s = styles({
  message: { ...type.caption, textAlign: 'center' },
  messageOk: { color: 'accentText' },
  messageBad: { color: 'danger' },
});
