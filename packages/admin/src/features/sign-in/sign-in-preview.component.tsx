import type { SignInMethods } from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import { Callout, Dialog, Text } from '@kromatv/ui/kit';
import type { ComponentType } from 'react';
import type { SignInForm } from '#admin/shared/sign-in/sign-in-form';
import { offeredBy, waitingProviders } from '#admin/features/sign-in/sign-in-offered';
import type { PresetCatalog } from '#admin/shared/sign-in/sign-in-presets';

/** What a shell's own sign-in screen is given to draw in the preview: the
 *  methods it would offer, in order. It draws their buttons and fields, and
 *  nothing in them can be pressed or typed into. */
export interface SignInPreviewProps {
  methods: SignInMethods;
}

interface PreviewDialogProps {
  form: SignInForm;
  catalog: PresetCatalog;
  Preview: ComponentType<SignInPreviewProps>;
  onClose: () => void;
}

/** The sign-in screen as people will see it once `form` is saved, drawn by
 * the shell's `Preview` with the screen's own buttons. A provider that is on
 * but not live is drawn too, and named underneath as not shown yet. */
export function SignInPreview({ form, catalog, Preview, onClose }: Readonly<PreviewDialogProps>) {
  const t = useT();
  const untitled = t('admin.signInUntitled');
  const offered = offeredBy(form, catalog, untitled);
  const waiting = waitingProviders(form).map((provider) => provider.label.trim() || untitled);
  return (
    <Dialog.Root
      open
      title={t('admin.signInPreviewTitle')}
      description={t('admin.signInPreviewHint')}
      width="sm"
      onClose={onClose}
    >
      {offered.methods.length > 0 ? (
        <Preview methods={offered} />
      ) : (
        <Text variant="meta" color="textDim">
          {t('admin.signInPreviewEmpty')}
        </Text>
      )}
      {waiting.length > 0 ? (
        <Callout.Root tone="accent" icon="plug-connected">
          <Callout.Detail>
            {t('admin.signInPreviewWaiting', { names: waiting.join(', ') })}
          </Callout.Detail>
        </Callout.Root>
      ) : null}
    </Dialog.Root>
  );
}
