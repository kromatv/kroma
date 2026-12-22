import { site } from '@kromatv/site-meta';
import phone from '#site/assets/screens/phone-home.webp?url';
import television from '#site/assets/screens/tv-home.webp?url';
import { Container } from '#site/components/container.component';
import { textLink } from '#site/components/text-link';
import { Lead, Title } from '#site/components/title.component';
import { m } from '#site/paraglide/messages';

function Screens() {
  return (
    <div className="screens-scene relative">
      <img
        src={television}
        alt={m.home_screens_tv_alt()}
        width={1920}
        height={1080}
        loading="lazy"
        className="w-full rounded-xl ring-1 ring-white/10 sm:rounded-2xl"
      />
      <img
        src={phone}
        alt={m.home_screens_phone_alt()}
        width={780}
        height={1688}
        loading="lazy"
        className="screens-phone absolute -bottom-[14%] end-[5%] w-[21%] rounded-[12%/5.6%] ring-[3px] ring-[#26262b] sm:w-[18.5%] sm:ring-[6px]"
      />
    </div>
  );
}

/** The same library on a television and on a phone. */
export function EveryScreen() {
  return (
    <section id="plateformes" className="scroll-mt-20 overflow-x-clip pb-24 pt-10 sm:pb-36">
      <Container>
        <Screens />
        <div className="mt-24 grid gap-6 sm:mt-32 lg:grid-cols-2 lg:gap-20">
          <Title>{m.home_screens_title()}</Title>
          <div>
            <Lead>{m.home_screens_lead()}</Lead>
            <p className="mt-5 text-lg leading-relaxed">{m.home_screens_list()}</p>
            <a href={site.tvUrl} className={`mt-5 inline-block ${textLink}`}>
              {m.home_screens_demo()}
            </a>
          </div>
        </div>
      </Container>
    </section>
  );
}
