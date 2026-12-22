import { useT } from '@kromatv/module-sdk';
import { Box, Field, Row, Text } from '@kromatv/ui/kit';
import { termsOf, termsText } from './profile-draft';
import type { QualityProfile } from './rules-schemas';
import { useTypedText } from './use-typed-text.hook';

export function ProfileTerms({
  profile,
  onChange,
}: Readonly<{ profile: QualityProfile; onChange: (next: QualityProfile) => void }>) {
  const t = useT();
  return (
    <Box gap={8}>
      <Text variant="meta" color="textDim">
        {t('acq.termsHint')}
      </Text>
      <Row wrap gap={16} align="flex-start">
        <Terms
          label={t('acq.mustContain')}
          example="MULTi"
          terms={profile.mustContain}
          onChange={(mustContain) => onChange({ ...profile, mustContain })}
        />
        <Terms
          label={t('acq.mustNotContain')}
          example="CAM"
          terms={profile.mustNotContain}
          onChange={(mustNotContain) => onChange({ ...profile, mustNotContain })}
        />
      </Row>
    </Box>
  );
}

interface TermsProps {
  label: string;
  example: string;
  terms: readonly string[];
  onChange: (next: string[]) => void;
}

function Terms({ label, example, terms, onChange }: Readonly<TermsProps>) {
  const t = useT();
  const typed = useTypedText(termsText(terms), (text) => onChange(termsOf(text)));
  return (
    <Box flex minW={220}>
      <Field.Root label={label} size="sm" {...typed}>
        <Field.Textarea rows={3} placeholder={t('acq.termExample', { term: example })} />
      </Field.Root>
    </Box>
  );
}
