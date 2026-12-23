import { type Dispatch, type ReactNode, useId, useReducer } from 'react';
import { AppWindow } from '#site/components/developers/app/app-window.component';
import { FilmPage } from '#site/components/developers/app/film-page.component';
import { HomeRow } from '#site/components/developers/app/home-row.component';
import { KeptPage } from '#site/components/developers/app/kept-page.component';
import { NoticeCard } from '#site/components/developers/app/notice-card.component';
import { SettingsForm } from '#site/components/developers/app/settings-form.component';
import { SourceWindow } from '#site/components/developers/source-window.component';
import { TabList } from '#site/components/developers/tab-list.component';
import { Section } from '#site/components/section.component';
import { exampleWords } from '#site/lib/developers/example';
import { filmOf } from '#site/lib/developers/films';
import {
  type Move,
  type Playground,
  play,
  START,
  type View,
} from '#site/lib/developers/playground';
import { sourcesOf } from '#site/lib/developers/scenes';
import { useFlash } from '#site/lib/use-flash.hook';
import { m } from '#site/paraglide/messages';

const SAID_MS = 2600;

const VIEWS: readonly { id: View; label: () => string; hint: () => string }[] = [
  {
    id: 'menu',
    label: m.dev_view_menu,
    hint: () => m.dev_hint_menu({ action: exampleWords('actions.keep') }),
  },
  { id: 'page', label: m.dev_view_page, hint: m.dev_hint_page },
  { id: 'row', label: m.dev_view_row, hint: m.dev_hint_row },
  { id: 'settings', label: m.dev_view_settings, hint: m.dev_hint_settings },
  { id: 'notice', label: m.dev_view_notice, hint: m.dev_hint_notice },
];

interface Playing {
  state: Playground;
  move: Dispatch<Move>;
}

const SCREENS: Record<View, (playing: Playing) => ReactNode> = {
  menu: ({ state, move }) => (
    <FilmPage
      film={state.film}
      onLook={(film) => move({ type: 'look', film })}
      onKeep={() => move({ type: 'keep' })}
    />
  ),
  page: ({ state, move }) => (
    <KeptPage
      kept={state.kept}
      onPick={() => move({ type: 'pick' })}
      onRemove={(film) => move({ type: 'remove', film })}
    />
  ),
  row: ({ state }) => <HomeRow minutes={state.minutes} />,
  settings: ({ state, move }) => (
    <SettingsForm minutes={state.minutes} onAllow={(minutes) => move({ type: 'allow', minutes })} />
  ),
  notice: ({ state, move }) => (
    <NoticeCard
      picked={state.picked}
      canPick={state.kept.length > 0}
      onPick={() => move({ type: 'pick' })}
    />
  ),
};

function LastCall({ state }: Readonly<{ state: Playground }>) {
  const hint = VIEWS.find(({ id }) => id === state.view)?.hint();
  if (!state.last) {
    return <p className="dev-status text-white/60">{hint}</p>;
  }
  const { method, path } = state.last;
  return (
    <p key={state.asked} className="dev-status dev-status-answered" dir="ltr">
      <span className="code-flag">{method}</span> {path}
      <span className="ms-auto code-value">200</span>
    </p>
  );
}

function usePlayground() {
  const [state, dispatch] = useReducer(play, START);
  const [said, say] = useFlash<string>(SAID_MS);
  const move = (next: Move) => {
    dispatch(next);
    const title = filmOf(state.film).title;
    say(next.type === 'keep' ? exampleWords('actions.kept', { title }) : undefined);
  };
  return { state, move, said };
}

function Stage({ state, move, said }: Readonly<Playing & { said?: string }>) {
  return (
    <>
      <AppWindow
        isRinging={state.picked !== undefined && state.view !== 'notice'}
        onBell={() => move({ type: 'open', view: 'notice' })}
        said={said}
      >
        {SCREENS[state.view]({ state, move })}
      </AppWindow>
      <SourceWindow
        key={state.view}
        sources={sourcesOf(state.view, state.last)}
        ran={state.asked}
        status={<LastCall state={state} />}
      />
    </>
  );
}

/** The example module, at work in the page, beside the code that answers. */
export function PlaygroundSection() {
  const { state, move, said } = usePlayground();
  const stage = useId();
  return (
    <Section id="try" title={m.dev_try_title()} lead={m.dev_try_lead()}>
      <TabList
        label={m.dev_try_views()}
        choices={VIEWS.map(({ id, label }) => ({ id, label: label() }))}
        value={state.view}
        onChange={(view) => move({ type: 'open', view })}
        controls={stage}
      />
      <div id={stage} className="dev-stage">
        <Stage state={state} move={move} said={said} />
      </div>
      <p className="mt-5 text-sm text-dim">{m.dev_films_credit()}</p>
    </Section>
  );
}
