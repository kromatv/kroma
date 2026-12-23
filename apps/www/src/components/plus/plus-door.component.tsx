import { Choice } from '#site/components/choice.component';
import { Container } from '#site/components/container.component';
import { PlusDoorScene } from '#site/components/plus/plus-door-scene.component';
import { Lead, Title } from '#site/components/title.component';
import { type Door, useDoor } from '#site/lib/use-door.hook';
import { m } from '#site/paraglide/messages';

interface CaptionProps {
  isShown: boolean;
  children: string;
}

function Caption({ isShown, children }: Readonly<CaptionProps>) {
  return <p className={`[grid-area:1/1] ${isShown ? '' : 'invisible'}`}>{children}</p>;
}

function Captions({ door }: Readonly<{ door: Door }>) {
  return (
    <div aria-live="polite" className="mt-6 grid text-pretty text-lg leading-relaxed">
      <Caption isShown={door === 'shut'}>{m.plus_door_closed()}</Caption>
      <Caption isShown={door === 'open'}>{m.plus_door_open()}</Caption>
    </div>
  );
}

/** Why a server cannot be reached from outside, and what the relay changes. */
export function PlusDoor({ id }: Readonly<{ id: string }>) {
  const { target, door, choose } = useDoor<HTMLDivElement>();
  const options = [
    { value: 'shut', label: m.plus_door_without() },
    { value: 'open', label: m.plus_door_with() },
  ] as const;
  return (
    <section id={id} className="scroll-mt-16 py-16 sm:py-24">
      <Container className="grid items-center gap-10 lg:grid-cols-[1fr_1.1fr] lg:gap-20">
        <div>
          <Title>{m.plus_door_heading()}</Title>
          <Lead className="mt-6">{m.plus_door_lead()}</Lead>
          <div className="mt-9">
            <Choice name={m.plus_door_switch()} options={options} value={door} onChoose={choose} />
          </div>
          <Captions door={door} />
          <p className="mt-6 border-t border-white/15 pt-6 text-pretty leading-relaxed text-muted">
            {m.plus_door_where()}
          </p>
        </div>
        <div ref={target}>
          <PlusDoorScene door={door} />
        </div>
      </Container>
    </section>
  );
}
