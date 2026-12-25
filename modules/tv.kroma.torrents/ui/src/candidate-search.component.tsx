import { useT } from '@kromatv/module-sdk';
import { Button, Field, Row } from '@kromatv/ui/kit';

interface CandidateSearchProps {
  words: string;
  onWordsChange: (next: string) => void;
  searching: boolean;
  onSearch: () => void;
  hideLabel?: boolean;
}

/** The words a title is searched by, and the button that searches them. */
export function CandidateSearch(props: Readonly<CandidateSearchProps>) {
  const { words, onWordsChange, searching, onSearch, hideLabel } = props;
  const t = useT();
  return (
    <Row gap={8} align={hideLabel ? 'center' : 'flex-end'}>
      <Field.Root
        label={t('downloads.linkSearchLabel')}
        size="sm"
        hideLabel={hideLabel}
        flex
        value={words}
        onValueChange={onWordsChange}
      >
        <Field.Input
          icon="search"
          placeholder={t('downloads.linkSearchPlaceholder')}
          onSubmit={onSearch}
        />
      </Field.Root>
      <Button
        variant="glass"
        icon="search"
        size="sm"
        label={t('downloads.linkSearch')}
        onPress={onSearch}
        disabled={searching}
      />
    </Row>
  );
}
