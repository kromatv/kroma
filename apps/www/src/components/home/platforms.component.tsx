import { Container } from '#site/components/container.component';
import { m } from '#site/paraglide/messages';

const PLATFORMS = [
  'Samsung',
  'LG',
  'Android TV',
  'Apple TV',
  'Roku',
  'Chromecast',
  'iPhone',
  'iPad',
  'Android',
  'Mac',
  'Windows',
  'Linux',
  'Steam Deck',
];

/** Every device there is an app for. */
export function Platforms() {
  return (
    <Container className="pt-14 sm:pt-20">
      <h2 className="text-center text-base text-muted">{m.home_platforms_title()}</h2>
      <ul className="mx-auto mt-6 flex max-w-[62rem] flex-wrap justify-center gap-x-7 gap-y-3 font-display text-lg font-bold tracking-tight sm:gap-x-10 sm:gap-y-4 sm:text-2xl">
        {PLATFORMS.map((name) => (
          <li key={name}>{name}</li>
        ))}
        <li>{m.home_platforms_browser()}</li>
      </ul>
    </Container>
  );
}
