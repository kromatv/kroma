import { useFrame } from '@react-three/fiber';
import { type RefObject, useEffect, useMemo, useRef } from 'react';
import { type Group, MathUtils, type MeshBasicMaterial, PlaneGeometry, type Texture } from 'three';
import { APPS, goingAt, HIGH } from '#site/lib/merge/merge';
import { ABOVE_THE_FLOOR } from '#site/lib/scene/layers';
import { tileOf } from '#site/lib/scene/tile';

const WIDE = 0.5;
const TILE = tileOf(WIDE);
const NAME = new PlaneGeometry(WIDE * 1.12, (WIDE * 1.12) / 4);

/** The faces are above the names in the one picture of all seven. */
const FACES = { from: 0.2, tall: 0.8 };
const NAMES = { from: 0, tall: 0.2 };

function cut(sheet: Texture, app: number, { from, tall }: typeof FACES): Texture {
  const part = sheet.clone();
  part.repeat.set(1 / APPS, tall);
  part.offset.set(app / APPS, from);
  return part;
}

export interface AppTileProps {
  app: number;
  at: readonly [number, number];
  /** How many times larger it is than its model. */
  larger: number;
  /** Every face and every name, side by side. */
  sheet: Texture;
  /** Seconds since the scene began. */
  clock: RefObject<number>;
}

type PartProps = Pick<AppTileProps, 'app' | 'sheet' | 'clock'>;

function usePart({ sheet, app }: Pick<AppTileProps, 'app' | 'sheet'>, rows: typeof FACES): Texture {
  const part = useMemo(() => cut(sheet, app, rows), [sheet, app, rows]);
  useEffect(() => () => part.dispose(), [part]);
  return part;
}

function Face(props: Readonly<Omit<PartProps, 'clock'>>) {
  const face = usePart(props, FACES);
  return (
    <mesh geometry={TILE} dispose={null}>
      <meshPhysicalMaterial
        map={face}
        color="#d3d4de"
        emissive="#ffffff"
        emissiveMap={face}
        emissiveIntensity={0.75}
        roughness={0.42}
        clearcoat={1}
        clearcoatRoughness={0.16}
      />
    </mesh>
  );
}

function Name({ clock, ...props }: Readonly<PartProps>) {
  const label = useRef<MeshBasicMaterial>(null);
  const name = usePart(props, NAMES);
  useFrame(() => {
    if (label.current) {
      label.current.opacity = 0.86 * Math.max(0, 1 - 6 * goingAt(props.app, clock.current).way);
    }
  });
  return (
    <mesh geometry={NAME} position={[0, -0.36, 0.02]} layers={ABOVE_THE_FLOOR} dispose={null}>
      <meshBasicMaterial ref={label} map={name} transparent depthWrite={false} />
    </mesh>
  );
}

/** One of the seven programs. It slides to the middle, and becomes a part of KROMA there. */
export function AppTile({ at: [x, y], larger, ...part }: Readonly<AppTileProps>) {
  const { app, sheet, clock } = part;
  const tile = useRef<Group>(null);
  useFrame(() => {
    const { way, size } = goingAt(app, clock.current);
    tile.current?.position.set(
      x * (1 - way),
      MathUtils.lerp(y + 0.016 * Math.sin(0.9 * clock.current + 1.3 * app), HIGH, way),
      0.25 * Math.sin(Math.PI * way),
    );
    tile.current?.scale.setScalar(larger * size);
    if (tile.current) {
      tile.current.visible = way < 0.995;
    }
  });
  return (
    <group ref={tile}>
      <Face app={app} sheet={sheet} />
      <Name {...part} />
    </group>
  );
}
