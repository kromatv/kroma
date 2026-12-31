import { useT } from '@kromatv/ui';
import { CONTROL, Field, IconButton } from '@kromatv/ui/kit';
import { useEnv } from '#tv/shared/providers/env';

interface SearchFieldProps {
  query: string;
  onQuery: (query: string) => void;
  /** Left out on a television that cannot hear, which then draws no microphone. */
  onListen?: () => void;
}

/** The search box, which types on a keyboard plugged into the television. */
export function SearchField({ query, onQuery, onListen }: Readonly<SearchFieldProps>) {
  const t = useT();
  const { physicalKeyboard } = useEnv();
  const microphone = onListen ? (
    <IconButton
      icon="microphone"
      diameter={CONTROL.tv.line}
      glyph={24}
      variant="ghost"
      label={t('search.voice')}
      onPress={onListen}
    />
  ) : null;
  return (
    <Field.Root label={t('nav.search')} hideLabel value={query} onValueChange={onQuery} mb={26}>
      <Field.Input
        icon="search"
        placeholder={t('search.placeholder')}
        physicalKeyboard={physicalKeyboard}
        trailing={microphone}
      />
    </Field.Root>
  );
}
