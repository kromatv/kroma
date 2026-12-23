import { useEffect, useMemo } from 'react';
import { PlaneGeometry } from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { GLOSS } from '#site/lib/scene/gloss';

const WIDE = 9;
const DEEP = 4.4;

export function GlossyFloor() {
  const floor = useMemo(() => {
    const plane = new PlaneGeometry(WIDE, DEEP).rotateX(-Math.PI / 2);
    const mirror = new Reflector(new PlaneGeometry(WIDE, DEEP), {
      textureWidth: 1024,
      textureHeight: 512,
      multisample: 0,
      shader: GLOSS,
    });
    plane.dispose();
    mirror.rotation.x = -Math.PI / 2;
    const { material } = mirror;
    if (!Array.isArray(material)) {
      material.transparent = true;
      material.premultipliedAlpha = true;
      material.depthWrite = false;
    }
    return mirror;
  }, []);
  useEffect(() => () => floor.dispose(), [floor]);
  return <primitive object={floor} position-z={0.4} />;
}
