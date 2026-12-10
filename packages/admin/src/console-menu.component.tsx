import { hasPermission } from '@kromatv/client/accounts';
import { useAdminHost } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, ListRow, Section } from '@kromatv/ui/kit';
import { ADMIN_HOME, type AdminNavItem, adminNavSections } from '#admin/admin-nav';
import { AdminLink } from '#admin/admin-platform';

function PageRow({ item }: Readonly<{ item: AdminNavItem }>) {
  const t = useT();
  return (
    <AdminLink to={item.to}>
      <ListRow.Root icon={item.icon}>
        <ListRow.Label>{t(item.labelKey)}</ListRow.Label>
      </ListRow.Root>
    </AdminLink>
  );
}

/** Every console page the viewer may open, the dashboard first and then each
 *  group under its heading: the console's index on a shell with no sidebar. */
export function ConsoleMenu() {
  const t = useT();
  const { user } = useAdminHost();
  const { sections } = adminNavSections([], (cap) => !cap || (!!user && hasPermission(user, cap)));
  return (
    <Box gap={28}>
      <ListRow.Group>
        <PageRow item={ADMIN_HOME} />
      </ListRow.Group>
      {sections.map((section) => (
        <Section.Root key={section.labelKey}>
          <Section.Header>
            <Section.Title>{t(section.labelKey)}</Section.Title>
          </Section.Header>
          <ListRow.Group>
            {section.items.map((item) => (
              <PageRow key={item.to} item={item} />
            ))}
          </ListRow.Group>
        </Section.Root>
      ))}
    </Box>
  );
}
