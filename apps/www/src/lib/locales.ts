import settings from '../../project.inlang/settings.json' with { type: 'json' };

// From the inlang settings, not the generated runtime, so the loaders are tested without a build.

export const LOCALES: readonly string[] = settings.locales;

export const BASE_LOCALE: string = settings.baseLocale;
