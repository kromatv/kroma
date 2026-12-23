import { useEffect } from 'react';
import { Container } from '#site/components/container.component';
import { Rich } from '#site/components/rich.component';
import { TypedCommand } from '#site/components/terminal/typed-command.component';
import { Lead, Title } from '#site/components/title.component';
import { picture } from '#site/lib/pictures';
import { useSeen } from '#site/lib/use-seen.hook';
import { wantsMotion } from '#site/lib/wants-motion';
import { m } from '#site/paraglide/messages';

const COMMAND = String.raw`docker run -d --name kroma \
  --restart unless-stopped \
  -p 4040:4040 \
  -v kroma-data:/data \
  -v /srv/media:/media \
  ghcr.io/kromatv/kroma:latest`;

function usePlayedOnceSeen() {
  const { target, isSeen } = useSeen<HTMLVideoElement>();
  useEffect(() => {
    if (isSeen && wantsMotion()) {
      target.current?.play().catch(() => undefined);
    }
  }, [isSeen, target]);
  return target;
}

function SevenIntoOne() {
  const film = usePlayedOnceSeen();
  return (
    <div className="merge relative mx-auto mt-4 max-w-[80rem]">
      <video
        ref={film}
        muted
        playsInline
        preload="none"
        poster={picture('seven')}
        aria-label={m.home_one_container_scene()}
        className="w-full motion-reduce:hidden"
      >
        <source src="/reel/one-container.mp4" type="video/mp4" />
      </video>
      <img
        src={picture('one')}
        alt={m.home_one_container_scene()}
        width={1440}
        height={720}
        loading="lazy"
        className="w-full motion-safe:hidden"
      />
    </div>
  );
}

function Command() {
  return (
    <div className="mx-auto max-w-[46rem]">
      <TypedCommand
        title={m.download_docker_terminal()}
        code={COMMAND}
        outcome={<Rich>{m.home_one_container_running({ address: '`localhost:4040`' })}</Rich>}
      />
    </div>
  );
}

/** Seven programs slide together into one, and the one command that starts it. */
export function OneContainer() {
  return (
    <section className="overflow-x-clip py-20 sm:py-28">
      <Container>
        <div className="mx-auto max-w-[48rem] text-center">
          <Title>{m.home_one_container_title()}</Title>
          <Lead className="mt-6 sm:text-balance sm:text-xl">{m.home_one_container_lead()}</Lead>
        </div>
      </Container>
      <SevenIntoOne />
      <Container>
        <Command />
        <p className="relative mt-8 text-center text-muted">{m.home_one_container_note()}</p>
      </Container>
    </section>
  );
}
