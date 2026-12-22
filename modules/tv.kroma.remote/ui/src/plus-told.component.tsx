import { useT } from '@kromatv/module-sdk';
import { Callout, CopyButton } from '@kromatv/ui/kit';
import type { PlusActs } from './use-plus-acts.hook';

export function PlusTold({ told: { key, problem } }: Readonly<Pick<PlusActs, 'told'>>) {
  const t = useT();
  if (problem) {
    return (
      <Callout.Root tone="danger" icon="alert-triangle">
        <Callout.Title>{problem}</Callout.Title>
      </Callout.Root>
    );
  }
  return key ? (
    <Callout.Root tone="success" icon="key">
      <Callout.Title>{t('admin.plusYourKey', { key })}</Callout.Title>
      <Callout.Detail>{t('admin.plusYourKeyHint')}</Callout.Detail>
      <Callout.Actions>
        <CopyButton value={key} />
      </Callout.Actions>
    </Callout.Root>
  ) : null;
}
