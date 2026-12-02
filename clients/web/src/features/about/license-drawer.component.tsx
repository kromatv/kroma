import { noticeHeading, packageLinks, type ShippedPackage } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Button, CodeBlock, CopyButton, Drawer, Row, Text } from '@kromatv/ui/kit';
import { PACKAGE_KIND, PACKAGE_LINK, SURFACE } from '#web/features/about/package-kind';
import { OutsideLink } from '#web/shared/ui/outside-link.component';

const FULL_SCREEN_BELOW = 640;

function PackageHead({ pkg }: Readonly<{ pkg: ShippedPackage }>) {
  const t = useT();
  const where = pkg.surfaces.map((surface) => t(SURFACE[surface])).join(', ');
  const facts = [pkg.version, pkg.license ?? t('licenses.unknown')].filter(Boolean).join(' · ');
  return (
    <Row between gap={12} align="flex-start">
      <Box minW={0} flex gap={4}>
        <Text variant="overline" color="textDim">
          {`${t(PACKAGE_KIND[pkg.kind].label)} · ${where}`}
        </Text>
        <Text variant="h2" accessibilityRole="header" selectable>
          {pkg.name}
        </Text>
        <Text variant="meta" color="textDim" font="mono">
          {facts}
        </Text>
      </Box>
      <Drawer.Close />
    </Row>
  );
}

function PackageLinks({ pkg }: Readonly<{ pkg: ShippedPackage }>) {
  const t = useT();
  const links = packageLinks(pkg);
  if (links.length === 0) {
    return null;
  }
  return (
    <Row wrap gap={8}>
      {links.map(({ kind, href }) => (
        <Button
          key={kind}
          variant="outline"
          size="sm"
          icon={PACKAGE_LINK[kind].icon}
          label={PACKAGE_LINK[kind].name ?? t('licenses.source')}
          asChild
        >
          <OutsideLink to={href} />
        </Button>
      ))}
    </Row>
  );
}

function NoticeText({ text }: Readonly<{ text: string }>) {
  const t = useT();
  return (
    <CodeBlock.Root>
      <CodeBlock.Header>
        <CodeBlock.Title icon="license">
          {noticeHeading(text) ?? t('licenses.text')}
        </CodeBlock.Title>
        <CodeBlock.Actions>
          <CopyButton value={text} variant="ghost" size="sm" />
        </CodeBlock.Actions>
      </CodeBlock.Header>
      <CodeBlock.Panel wrap>{text}</CodeBlock.Panel>
    </CodeBlock.Root>
  );
}

interface LicenseDrawerProps {
  pkg: ShippedPackage;
  open: boolean;
  onClose: () => void;
}

/** One package's details in a side sheet: what it is, where it is published
 * and where its source lives, and every text of its notice. */
export function LicenseDrawer({ pkg, open, onClose }: Readonly<LicenseDrawerProps>) {
  const t = useT();
  return (
    <Drawer.Root
      open={open}
      onClose={onClose}
      title={pkg.name}
      width="lg"
      fullBelow={FULL_SCREEN_BELOW}
    >
      <Drawer.Header>
        <PackageHead pkg={pkg} />
      </Drawer.Header>
      <Drawer.Panel>
        <Box gap={16} pb={16}>
          <PackageLinks pkg={pkg} />
          {pkg.texts.length === 0 ? (
            <Text variant="meta" color="textMuted">
              {t('licenses.noText')}
            </Text>
          ) : null}
          {pkg.texts.map((text) => (
            <NoticeText key={text} text={text} />
          ))}
        </Box>
      </Drawer.Panel>
    </Drawer.Root>
  );
}
