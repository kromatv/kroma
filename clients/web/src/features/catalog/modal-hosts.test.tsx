// @vitest-environment jsdom

import { ItemId } from '@kromatv/client/media';
import { act, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ArtworkDialog } from '#web/features/catalog/artwork/artwork-dialog.component';
import { serveCatalog, showInCatalog } from '#web/features/catalog/catalog-stage.fixture';
import { ReportDialog } from '#web/features/catalog/detail/report-dialog.component';
import { CatalogModalHosts } from '#web/features/catalog/modal-hosts.component';
import { RematchDialog } from '#web/features/catalog/rematch/rematch-dialog.component';
import { TitleInfoDialog } from '#web/features/catalog/title-info/title-info-dialog.component';
import { settled } from '#web/shared/lib/providers/page-stage.fixture';
import { MediaInfoModal } from '#web/shared/ui/media/media-info-modal.component';

const HEAT = { id: 'heat', title: 'Heat' };

describe('CatalogModalHosts', () => {
  it.each([
    ['the artwork', () => ArtworkDialog.call({ ...HEAT, kind: 'item' })],
    ['the file', () => MediaInfoModal.call({ ...HEAT, id: ItemId.parse(HEAT.id) })],
    ['the match', () => RematchDialog.call({ ...HEAT, kind: 'movie' })],
    [
      'a report',
      () => ReportDialog.call({ subjectKind: 'movie', subjectId: 'heat', subjectTitle: 'Heat' }),
    ],
    ['the info', () => TitleInfoDialog.call({ ...HEAT, kind: 'item' })],
  ])('lets any page open the dialog on %s of a title', async (_, call) => {
    serveCatalog();
    await showInCatalog(<CatalogModalHosts />);
    const before = screen.queryAllByText('Heat');

    await act(() => {
      void call();
      return settled();
    });

    expect(before).toEqual([]);
    expect(screen.getAllByText('Heat')).not.toEqual([]);
  });
});
