import type { CSSProperties, ReactNode } from 'react';
import type { SiteModule } from '#site/lib/modules';

export interface ModuleOrbitProps {
  modules: readonly SiteModule[];
  /** Who they turn around. */
  children: ReactNode;
}

/** The icons of the modules, that turn around a Kromie. */
export function ModuleOrbit({ modules, children }: Readonly<ModuleOrbitProps>) {
  const icons = modules.flatMap(({ id, icon }) => (icon ? [{ id, icon }] : []));
  return (
    <div className="module-orbit">
      <ul aria-hidden className="module-orbit-ring">
        {icons.map(({ id, icon }, at) => {
          const place: CSSProperties & Record<'--at', string> = {
            '--at': `${(at / icons.length) * 360}deg`,
          };
          return (
            <li key={id} style={place}>
              <img src={icon} alt="" width={72} height={72} />
            </li>
          );
        })}
      </ul>
      {children}
    </div>
  );
}
