import type { StoreModule } from '@kromatv/client/modules';
import { type ModuleWording, moduleWords } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/ui';
import { ShelfTile, Text } from '@kromatv/ui/kit';
import { OFFICIAL_SOURCE } from '#admin/features/modules/module-identity';
import { useNewestText, useRefusalText } from '#admin/features/modules/module-refusal';
import {
  StoreAction,
  type StoreItemProps,
} from '#admin/features/modules/module-store-action.component';
import { canUpdate } from '#admin/shared/module-api/module-api';

const FIRST_SENTENCE = /^.*?(?:。|[.!?](?=\s|$))/s;

function summaryOf({ tagline, description }: ModuleWording): string {
  return tagline ?? FIRST_SENTENCE.exec(description)?.[0] ?? description;
}

function useOrigin(m: StoreModule): string {
  const t = useT();
  const source = m.source === OFFICIAL_SOURCE ? null : m.source;
  const library = m.library ? t('admin.modulesLibraryChip') : null;
  return [library, source].filter(Boolean).join(' · ');
}

function Note({ text, color }: Readonly<{ text: string | null; color: NoteInk }>) {
  return text ? (
    <Text variant="meta" color={color}>
      {text}
    </Text>
  ) : null;
}

type NoteInk = 'textDim' | 'accentText' | 'danger';

function Notes({ m }: Readonly<{ m: StoreModule }>) {
  const t = useT();
  const update = canUpdate(m) ? t('admin.modulesUpdateChip', { version: m.version }) : null;
  return (
    <>
      <Note text={useOrigin(m)} color="textDim" />
      <Note text={update} color="accentText" />
      <Note text={useRefusalText(m)} color={m.updateBlocked ? 'textDim' : 'danger'} />
      <Note text={useNewestText(m)} color="textDim" />
    </>
  );
}

/** A module of the catalog: what it is for in one line and, where it matters,
 *  whose it is, the update waiting and what keeps this server from it. */
export function StoreTile(props: Readonly<StoreItemProps>) {
  const { m, onOpen } = props;
  const words = moduleWords(m, useLocale());
  return (
    <ShelfTile.Root onPress={onOpen}>
      <ShelfTile.Media src={m.icon} />
      <ShelfTile.Label>{words.name}</ShelfTile.Label>
      <ShelfTile.Hint>{summaryOf(words)}</ShelfTile.Hint>
      <Notes m={m} />
      <ShelfTile.Trailing>
        <StoreAction {...props} />
      </ShelfTile.Trailing>
    </ShelfTile.Root>
  );
}
