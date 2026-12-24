import { ShaderChunk } from 'three';

/** Light goes through a hair, so what turns away from a lamp is not dark. */
export const THROUGH = ShaderChunk.lights_physical_pars_fragment.replace(
  'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
  'float dotNL = saturate((dot(geometryNormal, directLight.direction) + 0.4) / 1.4);',
);
