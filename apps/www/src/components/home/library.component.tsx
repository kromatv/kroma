import { IconMovie } from '@tabler/icons-react';
import { Container } from '#site/components/container.component';
import { Lead, Title } from '#site/components/title.component';
import { picture } from '#site/lib/pictures';
import { useSeen } from '#site/lib/use-seen.hook';
import { m } from '#site/paraglide/messages';

const FILES = [
  { poster: 'spring', title: 'Spring', file: 'Spring.2019.2160p.WEB.x265.mkv', size: '3.1 GB' },
  { poster: 'sintel', title: 'Sintel', file: 'Sintel.2010.4K.mkv', size: '5.4 GB' },
  {
    poster: 'sprite-fright',
    title: 'Sprite Fright',
    file: 'sprite_fright_2021_1080p.mp4',
    size: '1.2 GB',
  },
  {
    poster: 'cosmos-laundromat',
    title: 'Cosmos Laundromat',
    file: 'Cosmos.Laundromat.2015.1080p.mkv',
    size: '1.7 GB',
  },
  { poster: 'charge', title: 'Charge', file: 'CHARGE (2022) [2160p].mkv', size: '2.4 GB' },
  {
    poster: 'big-buck-bunny',
    title: 'Big Buck Bunny',
    file: 'big_buck_bunny_1080p_h264.mov',
    size: '691 MB',
  },
  { poster: 'wing-it', title: 'WING IT!', file: 'Wing.It.2023.1080p.WEB.mkv', size: '980 MB' },
  {
    poster: 'tears-of-steel',
    title: 'Tears of Steel',
    file: 'Tears.of.Steel.2012.BluRay.mkv',
    size: '4.2 GB',
  },
  {
    poster: 'elephants-dream',
    title: 'Elephants Dream',
    file: 'ED_HD_2006.avi',
    size: '854 MB',
  },
  { poster: 'coffee-run', title: 'Coffee Run', file: 'coffee-run-2020.mp4', size: '312 MB' },
];

type Film = (typeof FILES)[number];

function Card({ poster, title, file, size, at }: Readonly<Film & { at: number }>) {
  return (
    <li className="film-card" style={{ transitionDelay: `${at * 90}ms` }}>
      <div className="film-file" aria-hidden>
        <IconMovie size={26} stroke={1.5} className="text-muted" />
        <p dir="ltr" className="mt-auto break-all font-mono text-[0.72rem] leading-snug sm:text-sm">
          {file}
        </p>
        <p dir="ltr" className="mt-2 text-start font-mono text-[0.68rem] text-muted sm:text-xs">
          {size}
        </p>
      </div>
      <img
        src={picture(`poster-${poster}`)}
        alt={title}
        width={420}
        height={630}
        loading="lazy"
        className="film-poster"
      />
    </li>
  );
}

/** Files that turn over into films, one after the other, once they are in sight. */
export function Library() {
  const { target, isSeen } = useSeen<HTMLUListElement>();
  return (
    <section className="py-20 sm:py-28">
      <Container>
        <div className="mx-auto max-w-[46rem] text-center">
          <Title>{m.home_library_title()}</Title>
          <Lead className="mt-6 sm:text-balance sm:text-xl">{m.home_library_lead()}</Lead>
        </div>
        <ul
          ref={target}
          className={`film-cards mt-12 grid grid-cols-3 gap-3 sm:mt-16 sm:grid-cols-5 sm:gap-5 ${isSeen ? 'film-cards-known' : ''}`}
        >
          {FILES.map((film, at) => (
            <Card key={film.poster} {...film} at={at} />
          ))}
        </ul>
      </Container>
    </section>
  );
}
