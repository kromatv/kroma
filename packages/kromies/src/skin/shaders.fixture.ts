import type { Material } from 'three';

/** What a material makes of a shader that holds these pieces of three.js. */
export function shaderOf(material: Material, { vertex = '', fragment = '' }) {
  const shader = { vertexShader: vertex, fragmentShader: fragment, uniforms: {} };
  Reflect.apply(Reflect.get(material, 'onBeforeCompile'), material, [shader]);
  return shader;
}
