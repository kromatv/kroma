import { site } from '@kromatv/site-meta';
import { Button } from '#site/components/button.component';
import { LitName } from '#site/components/cinema/lit-name.component';
import { Lockup } from '#site/components/lockup.component';
import { m } from '#site/paraglide/messages';

const FILMS = [
  'Spring, 2019',
  'Sprite Fright, 2021',
  'Cosmos Laundromat, 2015',
  'WING IT!, 2023',
  'Charge, 2022',
  'Sintel, 2010',
  'Tears of Steel, 2012',
  'Big Buck Bunny, 2008',
  'Elephants Dream, 2006',
  'Coffee Run, 2020',
];

const CHARACTERS = ['Spring', 'Ellie, Sprite Fright', 'Vincent', 'Rain', 'Snow'];

const CREDITS = [
  { id: 'films', role: m.home_credits_films, names: FILMS },
  { id: 'characters', role: m.home_credits_characters, names: CHARACTERS },
  {
    id: 'studio',
    role: m.home_credits_studio,
    names: ['Blender Foundation', 'studio.blender.org'],
  },
  {
    id: 'licence',
    role: m.home_credits_licence,
    names: ['Creative Commons Attribution, 2.5 to 4.0'],
  },
  {
    id: 'type',
    role: m.home_credits_type,
    names: ['Bakken & Bæck, Henrik Kongsvoll', 'Alfredo Marco Pradil'],
  },
] as const;

function Credits() {
  return (
    <dl className="mt-24 space-y-7 text-[0.95rem] leading-relaxed sm:mt-32" dir="ltr">
      {CREDITS.map(({ id, role, names }) => (
        <div key={id} className="grid grid-cols-2 gap-6">
          <dt className="text-end text-muted">{role()}</dt>
          <dd className="font-semibold">
            {names.map((name) => (
              <span key={name} className="block">
                {name}
              </span>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** One last way in, and the credits roll. */
export function Ending() {
  return (
    <LitName
      name={<Lockup className="h-[clamp(3.5rem,13vw,10.5rem)]" />}
      ringAt="45.7%"
      title={m.home_ending_title()}
      action={
        <div className="mt-9 flex flex-wrap items-center justify-center gap-6">
          <Button to="/download" size="lg">
            {m.home_hero_install()}
          </Button>
          <a href={site.repo} className="font-semibold underline-offset-4 hover:underline">
            {m.home_hero_code()}
          </a>
        </div>
      }
    >
      <Credits />
    </LitName>
  );
}
