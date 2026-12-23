import { PopcornKromie } from '#site/components/kromies/popcorn-kromie.component';
import { Place } from '#site/components/plus/plus-place.component';
import { plusScreens } from '#site/lib/plus-screens';
import { m } from '#site/paraglide/messages';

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
      <PopcornKromie className="absolute bottom-full start-[25%] w-28 translate-y-[24.2%] sm:start-[52%] sm:w-44 lg:w-56" />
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

/** One library on two screens: the television at home, and a phone far from it. */
export function PlusScene() {
  const { television, phone } = plusScreens();
  return (
    <div className="relative mx-auto w-full max-w-[68rem] pb-24 sm:pb-32">
      <div className="relative">
        <Television src={television} />
        <Phone src={phone} />
      </div>
    </div>
  );
}
