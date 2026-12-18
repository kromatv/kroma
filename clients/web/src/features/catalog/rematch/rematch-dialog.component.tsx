import {
  Box,
  Button,
  Callout,
  classes,
  Field,
  IconButton,
  resolveStyles,
  Spinner,
  styles,
  Text,
  useStyleScope,
  useThemeVersion,
} from '@kromatv/ui/kit';
// "Fix the TMDB match" modal: the ranked TMDB candidates for one catalog
// element, as a scannable poster grid with the matcher's confidence for each.
// Applying a choice re-runs the metadata stage in the background, so the modal
// closes on an ack rather than waiting for the new art (the fiche live-refreshes
// on the update event). Gated on `library.manage` by the caller AND the server.

import { apiErrorText } from '@kromatv/client';
import { ItemId, ShowId } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { createCallable } from 'react-call';
import {
  FOOTER_RULE,
  HEADER_RULE,
  MODAL_BODY,
  MODAL_LAYER,
  modalPanel,
} from '#web/features/catalog/rematch/modal-shell';
import { RematchResults } from '#web/features/catalog/rematch/rematch-results.component';
import { useAuth } from '#web/shared/lib/providers/auth';
import { MODAL_SCRIM } from '#web/shared/ui';

type Kind = 'movie' | 'show';

const sDefinition = styles({
  form: { display: 'flex', flexShrink: 0, gap: 8 },
  box: { width: 220, maxWidth: '42vw' },
});

type RematchProps = { kind: Kind; id: string; title: string };
type RematchOutcome = 'applied' | 'dismissed' | 'edit';

// Open with `await RematchDialog.call({ kind, id, title })`. Resolves `'applied'`
// once a correction is queued, `'dismissed'` on dismiss, and `'edit'` when TMDB found
// nothing and the person chose to write the title's info by hand. Mounted by
// `CatalogModalHosts`.
export const RematchDialog = createCallable<RematchProps, RematchOutcome>(
  ({ call, kind, id, title }) => {
    const scope = useStyleScope();
    useThemeVersion();
    const PANEL = modalPanel(1024, scope);
    const t = useT();
    const { client } = useAuth();
    const subjectId = kind === 'show' ? ShowId.parse(id) : ItemId.parse(id);
    // `submitted` drives the request; `undefined` means "search the parsed title",
    // which is what the modal opens with. Typing alone does not refetch.
    const [submitted, setSubmitted] = useState<string | undefined>(undefined);
    // `null` = untouched, so the box can show whatever the server searched for.
    const [typed, setTyped] = useState<string | null>(null);
    const [applying, setApplying] = useState<number | 'reset' | null>(null);
    const [applyError, setApplyError] = useState<string | null>(null);

    const {
      data,
      isPending,
      error: loadError,
    } = useQuery({
      queryKey: ['rematch', kind, id, submitted ?? ''] as const,
      queryFn: () => client.media.rematch.candidates(kind, subjectId, submitted),
      // TMDB search is a live third-party call; a stale candidate list is useless.
      staleTime: 0,
    });

    const query = typed ?? data?.query ?? '';

    const apply = (tmdbId: number | null) => {
      setApplying(tmdbId ?? 'reset');
      setApplyError(null);
      client.media.rematch
        .set(kind, subjectId, tmdbId)
        .then(() => call.end('applied'))
        .catch((e) => setApplyError(apiErrorText(e, t('rematch.applyFailed'))))
        .finally(() => setApplying(null));
    };

    const error =
      applyError ?? (loadError ? apiErrorText(loadError, t('rematch.loadFailed')) : null);

    return (
      <>
        <button
          type="button"
          aria-label={t('common.close')}
          tabIndex={-1}
          onClick={() => call.end('dismissed')}
          className={classes(MODAL_SCRIM)}
        />
        <div className={classes(MODAL_LAYER)}>
          <section className={classes(...PANEL)}>
            <Box row align="flex-start" between gap={16} px={28} py={20} style={HEADER_RULE}>
              <Box shrink={1} minW={0}>
                <Text variant="overline" color="white/40">
                  {t('rematch.title')}
                </Text>
                <h2>
                  <Text variant="h2" mt={4} lines={1}>
                    {title}
                  </Text>
                </h2>
                {data?.year != null ? (
                  <Text variant="meta" color="white/45" mt={2}>
                    {t('rematch.parsedAs', { title: `${data.query} (${data.year})` })}
                  </Text>
                ) : null}
              </Box>
              <form
                className={classes(resolveStyles(sDefinition, scope).form)}
                onSubmit={(e) => {
                  e.preventDefault();
                  setSubmitted(query.trim() || undefined);
                }}
              >
                <div className={classes(resolveStyles(sDefinition, scope).box)}>
                  <Field.Root label={t('rematch.searchPlaceholder')} hideLabel>
                    <Field.Input
                      type="search"
                      icon="search"
                      value={query}
                      onValueChange={setTyped}
                      onSubmit={() => setSubmitted(query.trim() || undefined)}
                      placeholder={t('rematch.searchPlaceholder')}
                    />
                  </Field.Root>
                </div>
                {/* Mirrors the form's implicit Enter-key submit. */}
                <IconButton
                  control="sm"
                  icon="search"
                  label={t('rematch.search')}
                  onPress={() => setSubmitted(query.trim() || undefined)}
                  disabled={isPending}
                />
                <IconButton
                  control="sm"
                  icon="x"
                  label={t('common.close')}
                  onPress={() => call.end('dismissed')}
                />
              </form>
            </Box>

            <div className={classes(MODAL_BODY)}>
              {error ? (
                <Callout.Root tone="danger">
                  <Callout.Title>{error}</Callout.Title>
                </Callout.Root>
              ) : null}
              {isPending ? (
                <Box align="center" py={64}>
                  <Spinner size={26} color="white/40" />
                </Box>
              ) : null}
              {!isPending && data?.results.length === 0 ? (
                <Box align="center" gap={12} py={56}>
                  <Text variant="meta" color="white/40" textAlign="center">
                    {t('rematch.noResults')}
                  </Text>
                  <Text variant="meta" color="white/40" textAlign="center">
                    {t('rematch.noResultsHint')}
                  </Text>
                  <Button
                    variant="glass"
                    size="sm"
                    icon="pencil"
                    label={t('titleInfo.action')}
                    onPress={() => call.end('edit')}
                  />
                </Box>
              ) : null}
              {!isPending && data && data.results.length > 0 ? (
                <RematchResults results={data.results} applying={applying} onPick={apply} />
              ) : null}
            </div>

            {data?.pinned ? (
              <Box px={28} py={16} style={FOOTER_RULE}>
                <Button
                  block
                  variant="glass"
                  size="sm"
                  label={t('rematch.reset')}
                  onPress={() => apply(null)}
                  loading={applying === 'reset'}
                  disabled={applying !== null && applying !== 'reset'}
                />
              </Box>
            ) : null}
          </section>
        </div>
      </>
    );
  },
);
