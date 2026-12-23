import { useT } from '__SDK__';
import { PageHeader, Surface, Text } from '@kromatv/ui/kit';
import { useHello } from './api.gen';

export default function __PAGE__() {
  const t = useT();
  const hello = useHello();

  return (
    <>
      <PageHeader.Root>
        <PageHeader.Title>{t('page.title')}</PageHeader.Title>
      </PageHeader.Root>
      <Surface elevated border="border" px={22} py={20} mt={24}>
        <Text>{t('page.hello', { answer: hello.answer })}</Text>
      </Surface>
    </>
  );
}
