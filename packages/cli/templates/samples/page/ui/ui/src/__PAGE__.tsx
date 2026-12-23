import { ModuleFailed, ModuleLoading, useAdminHost, useFetch, useT } from '__SDK__';
import { ListRow, PageHeader } from '@kromatv/ui/kit';

export default function __PAGE__() {
  const t = useT();
  const { client } = useAdminHost();
  const libraries = useFetch(['libraries'], () => client.library.list());

  if (libraries.failed) {
    return <ModuleFailed />;
  }
  if (!libraries.data) {
    return <ModuleLoading />;
  }
  return (
    <>
      <PageHeader.Root mb={24}>
        <PageHeader.Title>{t('page.title')}</PageHeader.Title>
        <PageHeader.Subtitle>{t('page.lead')}</PageHeader.Subtitle>
      </PageHeader.Root>
      <ListRow.Group>
        {libraries.data.libraries.map((library) => (
          <ListRow.Root key={library.id}>
            <ListRow.Label>{library.name}</ListRow.Label>
            <ListRow.Hint>{t('page.titles', { count: library.itemCount })}</ListRow.Hint>
          </ListRow.Root>
        ))}
      </ListRow.Group>
    </>
  );
}
