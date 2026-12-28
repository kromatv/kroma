import {
  IconAdjustmentsHorizontal,
  IconDeviceTv,
  IconWorld,
  type TablerIcon,
} from '@tabler/icons-react';
import type { Client } from '#demo/lib/place';

const ICONS: Readonly<Record<Client, TablerIcon>> = {
  tv: IconDeviceTv,
  web: IconWorld,
  admin: IconAdjustmentsHorizontal,
};

export interface ClientIconProps {
  client: Client;
  className?: string;
}

export function ClientIcon({ client, className }: Readonly<ClientIconProps>) {
  const Icon = ICONS[client];
  return <Icon aria-hidden stroke={1.75} className={className} />;
}
