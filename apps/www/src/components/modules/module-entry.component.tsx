import type { SiteModule } from '#site/lib/modules';
import { m } from '#site/paraglide/messages';

export interface ModuleEntryProps {
  mod: SiteModule;
  needs: string[];
}

export function ModuleEntry({ mod, needs }: Readonly<ModuleEntryProps>) {
  return (
    <li className="flex gap-5 border-t border-border py-7">
      {mod.icon && (
        <img
          src={mod.icon}
          alt=""
          width={52}
          height={52}
          className="mt-0.5 size-13 shrink-0 rounded-xl"
        />
      )}
      <div className="min-w-0">
        <h2 className="text-2xl font-bold leading-tight tracking-[-0.025em]">{mod.name}</h2>
        {mod.description && (
          <p className="mt-2 leading-relaxed text-muted">{mod.description}</p>
        )}
        {needs.length > 0 && (
          <p className="mt-2 text-sm text-muted">
            {m.modules_catalog_needs({ names: needs.join(', ') })}
          </p>
        )}
      </div>
    </li>
  );
}
