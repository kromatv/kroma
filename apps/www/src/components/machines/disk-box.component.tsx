import { Device } from '#site/components/devices/device.component';
import { Led } from '#site/components/things/led.component';

/** Where the lamps of its four disks are, in metres. */
const LAMP = { x: 0.347, high: 0.4494, step: 0.0355, z: 0.3893 } as const;

const DISKS = [0, 1, 2, 3] as const;

/** A machine that holds four disks, at work. */
export function DiskBox() {
  return (
    <>
      <Device of="disks" />
      {DISKS.map((disk) => (
        <Led
          key={disk}
          color="#4dff8c"
          at={[LAMP.x, LAMP.high - LAMP.step * disk, LAMP.z]}
          pace={2.1 + 1.3 * disk}
        />
      ))}
    </>
  );
}
