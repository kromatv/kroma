import { Surface } from '@kromatv/ui/kit';
import type { ComponentProps } from 'react';

export function Card(props: Readonly<ComponentProps<typeof Surface>>) {
  return <Surface elevated border="border" pad="none" px={22} py={20} {...props} />;
}
