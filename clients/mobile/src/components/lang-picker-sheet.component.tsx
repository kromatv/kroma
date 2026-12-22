import type { BottomSheetFlatListMethods } from '@gorhom/bottom-sheet';
import { styles, useStyles } from '@kromatv/ui/kit';
import { type Ref, useRef, useState } from 'react';
import { type SheetHandle, SheetHeader, SheetModal, SheetTitle } from '#mobile/components/ui';
import { useI18n, useT } from '#mobile/lib/i18n';
import { spacing } from '#mobile/lib/theme';
import { isChosen, langChoices, searchLangs } from './lang-choices';
import { LangList } from './lang-list.component';
import { SheetSearch } from './sheet-search.component';

export type LangPickerRef = SheetHandle;

interface LangPickerSheetProps {
  title: string;
  value?: string | null;
  offerOff?: boolean;
  onPick: (code: string | null) => void;
  ref?: Ref<SheetHandle>;
}

function useLangSearch({ value, offerOff }: Pick<LangPickerSheetProps, 'value' | 'offerOff'>) {
  const t = useT();
  const { locale } = useI18n();
  const [query, setQuery] = useState('');
  const list = useRef<BottomSheetFlatListMethods>(null);
  const shown = searchLangs(langChoices({ t, locale, offerOff }), query);
  return {
    query,
    list,
    shown,
    clear: () => setQuery(''),
    search: (typed: string) => {
      setQuery(typed);
      list.current?.scrollToOffset({ offset: 0, animated: false });
    },
    showChosen: () => {
      const index = shown.findIndex((choice) => isChosen(choice, value));
      if (index > 0) {
        list.current?.scrollToIndex({ index, animated: false, viewPosition: 0.5 });
      }
    },
  };
}

/** The playback language of a profile, searched for among some two hundred. */
export function LangPickerSheet({ ref, ...props }: Readonly<LangPickerSheetProps>) {
  const { title, value, onPick } = props;
  const s = useStyles(sDefinition);
  const t = useT();
  const { query, list, shown, clear, search, showChosen } = useLangSearch(props);
  return (
    <SheetModal
      ref={ref}
      title={title}
      share="85%"
      width="md"
      keyboard="extend"
      onPresent={showChosen}
      onDismiss={clear}
    >
      <SheetHeader style={s.header}>
        <SheetTitle>{title}</SheetTitle>
        <SheetSearch value={query} placeholder={t('account.langSearch')} onSearch={search} />
      </SheetHeader>
      <LangList ref={list} choices={shown} stored={value} onPick={onPick} />
    </SheetModal>
  );
}

const sDefinition = styles({
  header: { px: spacing.md, pt: spacing.sm, pb: spacing.sm },
});
