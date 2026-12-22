import { TABULAR, useT } from '@kromatv/module-sdk';
import { Box, Button, Callout, Row, Surface, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { type DubScore, dubScores, withDubScores } from './preferred-languages';
import { scoreOf } from './profile-draft';
import type { CustomFormat, QualityProfile } from './rules-schemas';

interface PreferredLanguagesBoxProps {
  profile: QualityProfile;
  formats: readonly CustomFormat[];
  onChange: (next: QualityProfile) => void;
}

export function PreferredLanguagesBox(props: Readonly<PreferredLanguagesBoxProps>) {
  const { profile, formats, onChange } = props;
  const t = useT();
  const [proposal, setProposal] = useState<DubScore[] | null>(null);
  if (formats.length === 0) {
    return null;
  }
  return (
    <Surface radius="lg" pad="sm" tone="raised">
      <Box gap={10}>
        <Row wrap between gap={12} align="center">
          <Box flex minW={220}>
            <Text variant="label">{t('acq.preferredLanguages')}</Text>
            <Text variant="meta" color="textDim">
              {t('acq.preferredLanguagesHint')}
            </Text>
          </Box>
          <Button
            size="sm"
            variant="glass"
            icon="wand"
            label={t(proposal ? 'acq.preferredRecompute' : 'acq.preferredPropose')}
            onPress={() => setProposal(dubScores(profile, formats))}
          />
        </Row>
        {proposal ? <Proposal profile={profile} proposal={proposal} onChange={onChange} /> : null}
      </Box>
    </Surface>
  );
}

interface ProposalProps {
  profile: QualityProfile;
  proposal: readonly DubScore[];
  onChange: (next: QualityProfile) => void;
}

function Proposal({ profile, proposal, onChange }: Readonly<ProposalProps>) {
  const t = useT();
  if (proposal.length === 0) {
    return (
      <Callout.Root tone="neutral">
        <Callout.Title>{t('acq.preferredNoFormats')}</Callout.Title>
        <Callout.Detail>{t('acq.preferredNoFormatsHint')}</Callout.Detail>
      </Callout.Root>
    );
  }
  return (
    <Box gap={8}>
      <ProposedScores profile={profile} proposal={proposal} />
      <Row>
        <Button
          size="sm"
          icon="check"
          label={t('acq.preferredApply')}
          onPress={() => onChange(withDubScores(profile, proposal))}
        />
      </Row>
    </Box>
  );
}

function ProposedScores({ profile, proposal }: Readonly<Omit<ProposalProps, 'onChange'>>) {
  const t = useT();
  return (
    <Box gap={4}>
      {proposal.map(({ dub, format, score }) => (
        <Row key={dub} between gap={12}>
          <Text variant="meta" color="textDim" lines={1} shrink={1} minW={0}>
            {format.name}
          </Text>
          <Text variant="meta" color="text" style={TABULAR}>
            {t('acq.preferredFromTo', { from: scoreOf(profile, format.id), to: score })}
          </Text>
        </Row>
      ))}
    </Box>
  );
}
