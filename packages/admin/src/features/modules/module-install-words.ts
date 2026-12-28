import type { StorePlan, StorePlanModule } from '@kromatv/client/modules';
import { intlLocale, type Translate } from '@kromatv/i18n';
import type {
  InstallStage,
  InstallTarget,
} from '#admin/features/modules/use-module-install-flow.hook';

/** What an install dialog is about: the module as its plan names it, and what
 *  installing it does to the one that is there. */
export interface Requested {
  name: string;
  version: string | undefined;
  /** A version was picked, rather than the newest this server runs. */
  chosen: boolean;
  goesBack: boolean;
  updating: boolean;
}

function requestedOf(plan: StorePlan | null): StorePlanModule | undefined {
  return plan?.modules.find((m) => m.id === plan.requested);
}

/** What `target` is called and does, from its plan once there is one. */
export function requestOf(plan: StorePlan | null, { id, version }: InstallTarget): Requested {
  const requested = requestedOf(plan);
  return {
    name: requested?.name ?? id,
    version,
    chosen: version !== undefined,
    goesBack: requested?.goesBack ?? false,
    updating: Boolean(requested?.installedVersion),
  };
}

function planTitle({ name, version = '', ...what }: Requested, t: Translate): string {
  if (what.goesBack) {
    return t('admin.moduleStore.versionBackTitle', { name, version });
  }
  if (what.chosen) {
    return t('admin.moduleStore.versionInstallTitle', { name, version });
  }
  return t(what.updating ? 'admin.modulesUpdateTitle' : 'admin.modulesInstallTitle', { name });
}

const ENDED = {
  data: 'admin.moduleStore.dataTitle',
  done: 'admin.modulesPhaseDone',
  error: 'admin.modulesInstallFailed',
} as const;

/** The title of an install dialog at `stage`. */
export function dialogTitle(stage: InstallStage, requested: Requested, t: Translate): string {
  return stage === 'plan' || stage === 'running' ? planTitle(requested, t) : t(ENDED[stage]);
}

/** The words of the button that starts the install. */
export function runLabel({ goesBack, chosen, updating }: Requested, t: Translate): string {
  if (goesBack) {
    return t('admin.moduleStore.versionBack');
  }
  return t(updating && !chosen ? 'admin.modulesUpdate' : 'admin.modulesInstall');
}

const UTC_DAY = { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' } as const;

/** What becomes of a module's data when the version picked cannot read it. */
export function dataText(
  { name }: Requested,
  { copiedAt, locale }: { copiedAt: number | null; locale: string },
  t: Translate,
): string {
  if (copiedAt === null) {
    return t('admin.moduleStore.dataNoCopy', { name });
  }
  const date = new Date(copiedAt * 1000).toLocaleDateString(intlLocale(locale), UTC_DAY);
  return t('admin.moduleStore.dataCopy', { name, date });
}
