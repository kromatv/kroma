import { IconLock } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import phoneEn from '#site/assets/plus/phone-en.webp?url';
import phoneFr from '#site/assets/plus/phone-fr.webp?url';
import televisionEn from '#site/assets/plus/television-en.webp?url';
import televisionFr from '#site/assets/plus/television-fr.webp?url';
import { getLocale } from '#site/lib/i18n';
import { m } from '#site/paraglide/messages';

const SCREENS = {
  en: { television: televisionEn, phone: phoneEn },
  fr: { television: televisionFr, phone: phoneFr },
};

function Place({ children, className }: Readonly<{ children: ReactNode; className: string }>) {
  return (
    <p
      className={`absolute flex items-center gap-2 whitespace-nowrap rounded-full border border-white/12 bg-black/70 px-3.5 py-2 text-xs font-semibold text-text shadow-pop backdrop-blur-md sm:text-sm ${className}`}
    >
      <span aria-hidden className="size-2 rounded-full bg-[#5fbf8f] shadow-[0_0_10px_#5fbf8f]" />
      {children}
    </p>
  );
}

function Television({ src }: Readonly<{ src: string }>) {
  return (
    <div className="relative w-[128%] sm:w-full lg:w-[84%]">
      <img
        src={src}
        alt=""
        aria-hidden
        className="absolute inset-0 size-full scale-110 opacity-55 blur-3xl saturate-150"
      />
      <div className="relative rounded-[1.1rem] bg-[#17171a] p-1.5 shadow-[0_40px_90px_rgb(0_0_0/0.7),inset_0_0_0_1px_rgb(255_255_255/0.16)] sm:rounded-3xl sm:p-2.5">
        <img
          src={src}
          alt={m.plus_scene_television()}
          width={1600}
          height={900}
          fetchPriority="high"
          className="w-full rounded-xl sm:rounded-2xl"
        />
      </div>
      <Place className="-top-4 start-5 sm:start-8">{m.plus_scene_home()}</Place>
    </div>
  );
}

function Phone({ src }: Readonly<{ src: string }>) {
  return (
    <div className="absolute -bottom-10 end-0 w-[41%] max-w-[17rem] sm:-bottom-8 sm:w-[25%] lg:-bottom-14">
      <div className="rounded-[1.6rem] bg-gradient-to-br from-[#5b5b62] via-[#1c1c20] to-[#46464d] p-[3px] shadow-[0_50px_100px_rgb(0_0_0/0.85)] sm:rounded-[2.6rem] sm:p-[5px]">
        <div className="rounded-[1.5rem] bg-black p-1 sm:rounded-[2.4rem] sm:p-2">
          <img
            src={src}
            alt={m.plus_scene_phone()}
            width={640}
            height={1422}
            className="w-full rounded-[1.2rem] sm:rounded-[1.9rem]"
          />
        </div>
      </div>
      <Place className="-top-5 end-2 sm:end-6">{m.plus_scene_away()}</Place>
    </div>
  );
}

function Beam() {
  return (
    <div aria-hidden className="absolute inset-x-0 -top-28 hidden h-48 lg:block rtl:-scale-x-100">
      <svg viewBox="0 0 1000 190" className="size-full" fill="none" preserveAspectRatio="none">
        <defs>
          <linearGradient id="plus-beam" x1="0" x2="1">
            <stop offset="0" stopColor="#F2685C" />
            <stop offset="0.3" stopColor="#F4B642" />
            <stop offset="0.55" stopColor="#5FBF8F" />
            <stop offset="0.8" stopColor="#4F9DE0" />
            <stop offset="1" stopColor="#A855F7" />
          </linearGradient>
        </defs>
        <path d="M330 118C470 12 760 0 880 188" stroke="white" strokeOpacity="0.14" />
        <path
          d="M330 118C470 12 760 0 880 188"
          pathLength={1}
          stroke="url(#plus-beam)"
          strokeWidth="3"
          strokeLinecap="round"
          className="plus-beam"
        />
      </svg>
      <span className="absolute start-[62%] top-[14%] flex size-11 items-center justify-center rounded-full border border-white/15 bg-black/80 text-accent-text shadow-pop">
        <IconLock size={20} stroke={2} />
      </span>
    </div>
  );
}

/** One library on two screens: the television at home, and a phone far from it. */
export function PlusScene() {
  const { television, phone } = SCREENS[getLocale() === 'fr' ? 'fr' : 'en'];
  return (
    <div className="relative mx-auto w-full max-w-[68rem] pb-24 sm:pb-32">
      <div className="relative">
        <Beam />
        <Television src={television} />
        <Phone src={phone} />
      </div>
    </div>
  );
}
