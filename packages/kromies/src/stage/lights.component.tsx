import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { PMREMGenerator, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

function roomSeenBy(gl: WebGLRenderer): WebGLRenderTarget {
  const generator = new PMREMGenerator(gl);
  const room = generator.fromScene(new RoomEnvironment(), 0.03);
  generator.dispose();
  return room;
}

/** Something for gold, glass and eyes to reflect. */
function Room() {
  const gl = useThree((state) => state.gl);
  const room = useMemo(() => roomSeenBy(gl), [gl]);
  useEffect(() => () => room.dispose(), [room]);
  return <primitive object={room.texture} attach="environment" />;
}

/** Warm from the front, cool from the side, and a line of light on both edges of the plush. */
export function Lights() {
  return (
    <>
      <Room />
      <hemisphereLight args={['#fff1e4', '#4a4660', 1.55]} />
      <directionalLight color="#fff2e2" intensity={2.75} position={[-1.7, 2.4, 3.2]} />
      <directionalLight color="#dbe8ff" intensity={0.8} position={[2.4, 0.9, 2.8]} />
      <directionalLight color="#ffd2b0" intensity={1.6} position={[1.4, 1.6, -2.4]} />
      <directionalLight color="#bcd0ff" intensity={1.6} position={[-1.6, 1.6, -2.4]} />
    </>
  );
}
