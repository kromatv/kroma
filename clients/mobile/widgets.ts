import { widgetTemplates } from '@kromatv/app/widget-templates';
import { CORE_LOCALES } from '@kromatv/core/vite';
import { readCatalogs } from '@kromatv/i18n-tools';

export const widgets = widgetTemplates(readCatalogs({ dir: CORE_LOCALES, layout: 'folder' }));
