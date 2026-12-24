import { useT } from '@kromatv/ui';
import { Switch } from '@kromatv/ui/kit';
import type { SignInDraft } from '#admin/features/sign-in/sign-in-draft.hook';
import type { ProviderForm } from '#admin/shared/sign-in/sign-in-form';

interface ProviderSwitchProps {
  provider: ProviderForm;
  draft: SignInDraft;
}

/** Whether the sign-in screen offers a provider. */
export function ProviderSwitch({ provider: p, draft }: Readonly<ProviderSwitchProps>) {
  const t = useT();
  return (
    <Switch
      checked={p.enabled}
      onCheckedChange={(enabled) => draft.setEnabled(p.key, enabled)}
      label={t('admin.signInShow', { name: p.label || t('admin.signInUntitled') })}
    />
  );
}
