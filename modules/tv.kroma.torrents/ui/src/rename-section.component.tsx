import { useT } from '@kromatv/module-sdk';
import { Box, Button, Callout, Section, Text } from '@kromatv/ui/kit';
import { RenamePlan } from './rename-plan.component';
import { useLibraryRename } from './use-library-rename.hook';

function RenameIntro({ notice }: Readonly<{ notice: string | null }>) {
  const t = useT();
  return (
    <>
      <Text variant="meta" color="textDim" mb={12}>
        {t('naming.renameHelp')}
      </Text>
      {notice ? (
        <Box mb={12}>
          <Callout.Root size="sm">
            <Callout.Title>{notice}</Callout.Title>
          </Callout.Root>
        </Box>
      ) : null}
    </>
  );
}

export function RenameSection() {
  const t = useT();
  const { plan, notice, busy, preview, apply } = useLibraryRename();
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('naming.renameTitle')}</Section.Title>
        <Section.Actions>
          <Button
            variant="glass"
            size="sm"
            icon="wand"
            label={t('naming.preview2')}
            onPress={preview}
            loading={busy}
          />
        </Section.Actions>
      </Section.Header>
      <RenameIntro notice={notice} />
      {plan ? <RenamePlan plan={plan} busy={busy} onApply={() => void apply()} /> : null}
    </Section.Root>
  );
}
