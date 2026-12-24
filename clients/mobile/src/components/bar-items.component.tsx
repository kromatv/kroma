import { Menu, type PageBarItem, PageHeader, Row } from '@kromatv/ui/kit';

const DISC = 44;

/** One control of a page, drawn by the kit in the bar over it. */
export function BarItem({ item }: Readonly<{ item: PageBarItem }>) {
  const { menu, ...action } = item;
  if (!menu) {
    return <PageHeader.Action variant="glass" {...action} />;
  }
  return (
    <Menu.Root label={item.label} align="end">
      <Menu.Trigger icon={item.icon} variant="glass" diameter={DISC} />
      {menu.map(({ label, onPress, ...line }) => (
        <Menu.Item key={label} onSelect={onPress} {...line}>
          {label}
        </Menu.Item>
      ))}
    </Menu.Root>
  );
}

/** The controls of a page side by side, for a bar that draws none itself. */
export function BarItems({ items }: Readonly<{ items: readonly PageBarItem[] }>) {
  return (
    <Row gap={8} align="center">
      {items.map((item) => (
        <BarItem key={item.label} item={item} />
      ))}
    </Row>
  );
}
