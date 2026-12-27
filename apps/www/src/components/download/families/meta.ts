import {
  IconBrandDocker,
  IconDeviceDesktop,
  IconDeviceMobile,
  IconDeviceTv,
} from '@tabler/icons-react';
import type { IconComponent } from '#site/components/download/icon';
import { m } from '#site/paraglide/messages';

export interface FamilyMeta {
  /** The anchor the device nav and the platform guess both jump to. */
  id: 'tv' | 'desktop' | 'mobile' | 'nas';
  icon: IconComponent;
  title: string;
}

const FAMILIES = {
  tv: { icon: IconDeviceTv, title: m.download_family_tv_title },
  desktop: { icon: IconDeviceDesktop, title: m.download_family_desktop_title },
  mobile: { icon: IconDeviceMobile, title: m.download_family_mobile_title },
  nas: { icon: IconBrandDocker, title: m.download_family_nas_title },
};

/** One of the four device families, named in the reader's language. */
export function family(id: FamilyMeta['id']): FamilyMeta {
  const { icon, title } = FAMILIES[id];
  return { id, icon, title: title() };
}
