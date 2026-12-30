import { useId } from 'react';
import { Container } from '#site/components/container.component';
import { ArchiveLink } from '#site/components/download/archive-link.component';
import { DevicePicker } from '#site/components/download/device-picker.component';
import { DEVICE_FACES } from '#site/components/download/devices';
import { FamilyTabs } from '#site/components/download/family-tabs.component';
import { DeviceScene } from '#site/components/download/stage/device-scene.component';
import { useArrival } from '#site/components/download/use-arrival.hook';
import { useDeviceChoice } from '#site/components/download/use-device-choice.hook';

/** Every device KROMA is for: one stands on the stage, with how to get KROMA for it beside it. */
export function DeviceRoom() {
  const { device, family, choose, chooseFamily } = useDeviceChoice();
  const room = useArrival<HTMLElement>();
  const words = useId();
  const { stage, Words } = DEVICE_FACES[device];
  return (
    <section ref={room} className="overflow-x-clip pb-20 sm:pb-28">
      <Container>
        <FamilyTabs selected={family} onSelect={chooseFamily} controls={words} />
        <div className="device-room">
          <div className="device-room-pick">
            <DevicePicker family={family} selected={device} onSelect={choose} controls={words} />
          </div>
          <DeviceScene stage={stage} />
          <div id={words} className="device-room-words">
            <div key={device} className="device-words">
              <Words />
            </div>
          </div>
        </div>
        <p className="mt-10 text-muted">
          <ArchiveLink />
        </p>
      </Container>
    </section>
  );
}
