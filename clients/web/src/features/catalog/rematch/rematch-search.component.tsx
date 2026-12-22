import { useT } from '@kromatv/ui';
import { classes, Field, IconButton, styles, useStyles } from '@kromatv/ui/kit';
import type { CandidateSearch } from '#web/features/catalog/rematch/use-candidates.hook';

const sDefinition = styles({
  form: { display: 'flex', flexShrink: 0, gap: 8 },
  box: { width: 220, maxWidth: '42vw' },
});

export interface RematchSearchProps {
  search: CandidateSearch;
  onClose: () => void;
}

/** The box that searches TMDB for another title, beside the button that closes
 * the dialog. */
export function RematchSearch({ search, onClose }: Readonly<RematchSearchProps>) {
  const t = useT();
  const s = useStyles(sDefinition);
  return (
    <form
      className={classes(s.form)}
      onSubmit={(event) => {
        event.preventDefault();
        search.send();
      }}
    >
      <div className={classes(s.box)}>
        <SearchBox search={search} />
      </div>
      <IconButton
        control="sm"
        icon="search"
        label={t('rematch.search')}
        onPress={search.send}
        disabled={search.isPending}
      />
      <IconButton control="sm" icon="x" label={t('common.close')} onPress={onClose} />
    </form>
  );
}

function SearchBox({ search }: Readonly<{ search: CandidateSearch }>) {
  const label = useT()('rematch.searchPlaceholder');
  return (
    <Field.Root label={label} hideLabel>
      <Field.Input
        type="search"
        icon="search"
        value={search.query}
        onValueChange={search.setQuery}
        onSubmit={search.send}
        placeholder={label}
      />
    </Field.Root>
  );
}
