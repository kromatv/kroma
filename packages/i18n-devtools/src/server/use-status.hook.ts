import { useEffect } from 'react';
import { onCatalogSaved } from './host';
import { loadStatus } from './status';

/** Asks how `locale` stands, and again each time a catalog is saved. Null asks nothing. */
export function useStatus(locale: string | null): void {
  useEffect(() => {
    if (locale === null) {
      return undefined;
    }
    void loadStatus(locale);
    return onCatalogSaved(() => void loadStatus(locale));
  }, [locale]);
}
