import { IconLock } from '@tabler/icons-react';
import server from '#site/assets/plus/server.webp?url';
import spring from '#site/assets/plus/spring.webp?url';
import { Place } from '#site/components/plus/plus-place.component';
import { PlusMark } from '#site/components/plus/plus-mark.component';
import { CARRIED, type DoorWire, STOPPED } from '#site/lib/door-wires';
import { liveKromie } from '#site/lib/pictures';
import { plusScreens } from '#site/lib/plus-screens';
import type { Door } from '#site/lib/use-door.hook';
import { m } from '#site/paraglide/messages';

const PLACE = 'max-sm:px-2.5 max-sm:py-1 max-sm:text-[0.6875rem]';

function Wires({ wires, className }: Readonly<{ wires: readonly DoorWire[]; className: string }>) {
  return (
    <g className={className}>
      {wires.map(({ id, color, path }) => (
        <g key={id} stroke={color}>
          <path d={path} className="door-wire" />
          <path d={path} pathLength={100} className="door-flash" />
        </g>
      ))}
    </g>
  );
}

function Screens() {
  return (
    <>
      <div className="door-screen left-[4%] top-[5%] aspect-video w-[52%] rounded-[4%/7%] p-[0.8%]">
        <img src={spring} alt="" className="size-full rounded-[3%/5%] object-cover" />
      </div>
      <Place className={`left-[30%] top-[36.5%] -translate-x-1/2 ${PLACE}`}>
        {m.plus_door_friend()}
      </Place>
      <div className="door-screen left-[76.5%] top-[3%] aspect-[9/19] w-[15.5%] rounded-[15%/7%] p-[0.8%]">
        <img
          src={plusScreens().phone}
          alt=""
          className="size-full rounded-[12%/6%] object-cover object-top"
        />
      </div>
      <Place className={`right-[2%] top-[36.5%] ${PLACE}`}>{m.plus_door_phone()}</Place>
    </>
  );
}

function Visitor() {
  return (
    <>
      <img
        src={liveKromie('lost')}
        alt=""
        className="door-shut absolute bottom-[26%] right-[1%] w-[24%]"
      />
      <img
        src={liveKromie('thank')}
        alt=""
        className="door-open absolute bottom-[26.6%] right-[1%] w-[24%]"
      />
    </>
  );
}

function Home() {
  return (
    <>
      <div className="door-wall" />
      <Place
        className={`left-[5%] top-[69.8%] flex -translate-y-1/2 items-center gap-1.5 ${PLACE}`}
      >
        <IconLock size={15} stroke={2.4} aria-hidden />
        {m.plus_door_router()}
      </Place>
      <img src={server} alt="" className="absolute left-[39%] top-[76%] w-[22%]" />
      <Place className={`left-[64%] top-[84%] ${PLACE}`}>{m.plus_door_server()}</Place>
    </>
  );
}

function Relay() {
  return (
    <div className="door-open absolute inset-0">
      <span className="door-lamp" />
      <PlusMark className="absolute left-1/2 top-[52.4%] w-[14%] -translate-x-1/2 -translate-y-1/2" />
      <Place className={`right-[53.5%] top-[57.5%] ${PLACE}`}>{m.plus_door_relay()}</Place>
    </div>
  );
}

/** A server at home, its router, and who calls from outside: turned away while the door is shut,
 *  led in by the relay once it is open. */
export function PlusDoorScene({ door }: Readonly<{ door: Door }>) {
  return (
    <div dir="ltr" data-door={door} aria-hidden className="door plus-tile">
      <svg viewBox="0 0 1000 1000" className="absolute inset-0 size-full">
        <Wires wires={STOPPED} className="door-shut" />
        <Wires wires={CARRIED} className="door-open" />
      </svg>
      <Screens />
      <Visitor />
      <Home />
      <Relay />
    </div>
  );
}
