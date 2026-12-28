import { Again } from '#demo/components/again.component';
import { Doors } from '#demo/components/doors.component';
import { Notice } from '#demo/components/notice.component';
import { Stage } from '#demo/components/stage.component';
import { useLanguage } from '#demo/lib/use-language.hook';
import { useVisit } from '#demo/lib/use-visit.hook';

/** The page around the demo: three doors, then the app behind the one chosen. */
export function App() {
  const { t } = useLanguage();
  const { step, isWatchOnly, begin, beginAgain } = useVisit();
  switch (step) {
    case 'doors':
      return <Doors t={t} />;
    case 'starting':
      return <Notice title={t('starting')} />;
    case 'open':
      return <Stage isWatchOnly={isWatchOnly} t={t} onAgain={beginAgain} />;
    case 'over':
      return (
        <Again
          title={t('over_title')}
          lead={t('over_lead')}
          action={t('over_action')}
          onAgain={begin}
        />
      );
    default:
      return (
        <Again
          title={t('failed_title')}
          lead={t('failed_lead')}
          action={t('failed_action')}
          onAgain={begin}
        />
      );
  }
}
