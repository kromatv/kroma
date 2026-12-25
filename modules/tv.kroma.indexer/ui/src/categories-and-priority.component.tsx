import { useT } from '@kromatv/module-sdk';
import { Box, Field, styles } from '@kromatv/ui/kit';

const s = styles({ fields: { gap: 16, '@md': { row: true } } });

export function CategoriesAndPriority({
  cats,
  onCatsChange,
  priority,
  onPriorityChange,
}: Readonly<{
  cats: string;
  onCatsChange: (value: string) => void;
  priority: string;
  onPriorityChange: (value: string) => void;
}>) {
  const t = useT();
  return (
    <Box style={s.fields}>
      <Field.Root flex label={t('indexers.categories')} value={cats} onValueChange={onCatsChange}>
        <Field.Hint>{t('indexers.categoriesHint')}</Field.Hint>
      </Field.Root>
      <Field.Root
        flex
        label={t('indexers.priority')}
        value={priority}
        onValueChange={onPriorityChange}
      >
        <Field.Hint>{t('indexers.priorityHint')}</Field.Hint>
      </Field.Root>
    </Box>
  );
}
