import {
  matchingPackages,
  ofKind,
  type PackageKind,
  packageKinds,
  type ShippedPackage,
} from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { ListRow, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { LicenseDrawer } from '#web/features/about/license-drawer.component';
import { LicenseKindFilter } from '#web/features/about/license-kind-filter.component';
import { LicenseRow } from '#web/features/about/license-row.component';
import { SearchField } from '#web/shared/ui/search-field.component';
import { SettingCard } from '#web/shared/ui/page/setting-card.component';
import { useShippedPackages } from '#web/features/about/use-shipped-packages.hook';

const SHOWN_AT_FIRST = 50;

interface PackageListProps {
  matches: readonly ShippedPackage[];
  pending: boolean;
}

function usePackageDrawer() {
  const [chosen, setChosen] = useState<ShippedPackage | null>(null);
  const [shown, setShown] = useState(false);
  const open = (pkg: ShippedPackage) => {
    setChosen(pkg);
    setShown(true);
  };
  const drawer = chosen ? (
    <LicenseDrawer pkg={chosen} open={shown} onClose={() => setShown(false)} />
  ) : null;
  return { open, drawer };
}

function PackageList({ matches, pending }: Readonly<PackageListProps>) {
  const t = useT();
  const [all, setAll] = useState(false);
  const { open, drawer } = usePackageDrawer();

  if (pending || matches.length === 0) {
    return (
      <Text variant="meta" color="textMuted">
        {t(pending ? 'common.loading' : 'licenses.none')}
      </Text>
    );
  }

  const shown = all ? matches : matches.slice(0, SHOWN_AT_FIRST);
  return (
    <>
      <ListRow.Group size="sm">
        {shown.map((pkg) => (
          <LicenseRow key={pkg.key} pkg={pkg} onOpen={() => open(pkg)} />
        ))}
        {matches.length > shown.length ? (
          <ListRow.Root onPress={() => setAll(true)} chevron={false}>
            <ListRow.Label>{t('licenses.showAll', { count: matches.length })}</ListRow.Label>
          </ListRow.Root>
        ) : null}
      </ListRow.Group>
      {drawer}
    </>
  );
}

interface TallyProps {
  query: string;
  kind: PackageKind | null;
  shown: number;
  total: number;
}

function Tally({ query, kind, shown, total }: Readonly<TallyProps>) {
  const t = useT();
  return (
    <Text variant="meta" color="textMuted">
      {query.trim() === '' && kind === null
        ? t('licenses.count', { count: total })
        : t('licenses.matches', { shown, count: total })}
    </Text>
  );
}

function useFilters(packages: readonly ShippedPackage[]) {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<PackageKind | null>(null);
  const found = matchingPackages(packages, query);
  return { query, setQuery, kind, setKind, found, matches: ofKind(found, kind) };
}

/** Every third-party package the server and this app ship, searchable and
 * narrowed by kind, each opening onto its license texts. */
export function LicensesCard() {
  const t = useT();
  const { packages, pending, serverFailed } = useShippedPackages();
  const { query, setQuery, kind, setKind, found, matches } = useFilters(packages);
  const tally = { query, kind, shown: matches.length, total: packages.length };

  return (
    <SettingCard
      icon="license"
      title={t('licenses.title')}
      description={t('licenses.body')}
      aside={pending ? null : <Tally {...tally} />}
    >
      <SearchField label={t('licenses.search')} value={query} onValueChange={setQuery} />
      <LicenseKindFilter
        kinds={packageKinds(packages, found)}
        total={found.length}
        kind={kind}
        onKindChange={setKind}
      />
      {serverFailed ? (
        <Text variant="meta" color="danger">
          {t('licenses.failed')}
        </Text>
      ) : null}
      <PackageList matches={matches} pending={pending} />
    </SettingCard>
  );
}
