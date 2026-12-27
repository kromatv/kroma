import { useEffect } from 'react';
import { Destination } from '#open/components/destination.component';
import { Frame } from '#open/components/frame.component';
import { isKnown, remember } from '#open/lib/known-servers';
import { useLanguage } from '#open/lib/use-language.hook';
import { usePage } from '#open/lib/use-page.hook';

const kindOf = (page: URL | null) => {
  if (!page) {
    return 'broken';
  }
  return page.pathname === '/join' ? 'invite' : 'link';
};

export interface AppProps {
  leave: (page: string) => void;
}

/** Where a link to a KROMA server lands when no app took it. It says which server
 *  the link leads to and waits for the reader, once per server. */
export function App({ leave }: Readonly<AppProps>) {
  const { t } = useLanguage();
  const page = usePage();
  const known = page && isKnown(page) ? page.href : null;
  const kind = kindOf(page);
  useEffect(() => {
    if (known) {
      leave(known);
    }
  }, [known, leave]);
  if (known) {
    return null;
  }
  const goOn = (to: URL) => {
    remember(to);
    leave(to.href);
  };
  return (
    <Frame title={t(`${kind}_title`)} lead={t(`${kind}_lead`)}>
      {page && <Destination page={page} t={t} onGoOn={() => goOn(page)} />}
    </Frame>
  );
}
