import { useT } from '@kromatv/ui';
import { Icon, InputGroup, styles, useStyles } from '@kromatv/ui/kit';

const sDefinition = styles({ field: { width: '100%', maxWidth: 672 } });

interface QueryFieldProps {
  query: string;
  onQueryChange: (query: string) => void;
}

export function QueryField({ query, onQueryChange }: Readonly<QueryFieldProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <InputGroup.Root size="md" label={t('discover.title')} style={s.field}>
      <InputGroup.Addon>
        <Icon name="search" size={20} color="textDim" />
      </InputGroup.Addon>
      <InputGroup.Input
        type="search"
        value={query}
        onValueChange={onQueryChange}
        placeholder={t('discover.placeholder')}
      />
      {query ? (
        <InputGroup.Addon align="inline-end">
          <InputGroup.IconButton
            icon="x"
            label={t('common.clear')}
            onPress={() => onQueryChange('')}
          />
        </InputGroup.Addon>
      ) : null}
    </InputGroup.Root>
  );
}
