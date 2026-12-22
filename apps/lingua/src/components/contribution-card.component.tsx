import { Box, Column, Row } from '@kromatv/ui/kit/atoms/box';
import { Button } from '@kromatv/ui/kit/atoms/button';
import { Text } from '@kromatv/ui/kit/atoms/text';
import { ListRow } from '@kromatv/ui/kit/molecules/list-row';
import { OutsideLink } from '#site/components/outside-link.component';
import { RouteLink } from '#site/components/route-link.component';
import { UnsentBadge } from '#site/components/unsent-badge.component';
import { waitingIn } from '#site/lib/contribution-facts';
import { projectParams } from '#site/lib/project-id';
import { useDiscard } from '#site/lib/use-discard.hook';
import type { Contribution } from '#site/lib/views';

interface ContributionProps {
  contribution: Contribution;
}

const paramsOf = ({ project, language }: Contribution) => ({
  ...projectParams(project),
  locale: language.tag,
});

function Files({ contribution }: Readonly<ContributionProps>) {
  if (contribution.files.length === 0) {
    return null;
  }
  const params = paramsOf(contribution);
  return (
    <ListRow.Group size="sm">
      {contribution.files.map(({ file, drafts }) => (
        <ListRow.Root key={file} icon="file-text" label={file} asChild>
          <RouteLink to="/$owner/$repo/$locale/$" params={{ ...params, _splat: file }}>
            <ListRow.Label>{file}</ListRow.Label>
            <ListRow.Trailing>
              <UnsentBadge drafts={drafts} />
            </ListRow.Trailing>
          </RouteLink>
        </ListRow.Root>
      ))}
    </ListRow.Group>
  );
}

function DiscardButton({ contribution }: Readonly<ContributionProps>) {
  const { language } = contribution;
  const discarding = useDiscard({
    ...contribution,
    locale: language.tag,
    language: language.name,
  });
  return (
    <Button
      variant="ghost"
      size="sm"
      icon="trash"
      label="Discard"
      loading={discarding.busy}
      onPress={() => void discarding.discard()}
    />
  );
}

function Actions({ contribution }: Readonly<ContributionProps>) {
  const { proposal, drafts } = contribution;
  return (
    <Row gap={8} wrap>
      {drafts > 0 ? <DiscardButton contribution={contribution} /> : null}
      {proposal ? (
        <Button
          variant="ghost"
          size="sm"
          icon="git-pull-request"
          label={`Pull request #${proposal.number}`}
          asChild
        >
          <OutsideLink to={proposal.url} />
        </Button>
      ) : null}
      <Button
        size="sm"
        variant="glass"
        iconRight="chevron-right"
        label={drafts > 0 ? 'Review and send' : 'Open'}
        asChild
      >
        <RouteLink to="/$owner/$repo/$locale" params={paramsOf(contribution)} />
      </Button>
    </Row>
  );
}

/** The viewer's work in one language of one project: what waits in it, the files it is in, and what they can do with it. */
export function ContributionCard({ contribution }: Readonly<ContributionProps>) {
  return (
    <Box bg="surface1" border="border" radius="xl" p={16} gap={12}>
      <Row gap={12} wrap between align="center">
        <Column gap={2} shrink={1} minW={0}>
          <Text variant="title">{`${contribution.language.name} · ${contribution.project}`}</Text>
          <Text variant="meta" color="textDim">
            {waitingIn(contribution)}
          </Text>
        </Column>
        <Actions contribution={contribution} />
      </Row>
      <Files contribution={contribution} />
    </Box>
  );
}
