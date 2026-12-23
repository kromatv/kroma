import { Color, ShaderMaterial } from 'three';

const VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAGMENT = /* glsl */ `
uniform vec3 uCool;
uniform vec3 uWarm;
varying vec2 vAt;
void main() {
  float far = length(vAt);
  float away = max(0.0, far - 0.27);
  float light = 0.24 * exp(-away * 36.0) + 0.018 * exp(-away * 9.0);
  light *= smoothstep(0.75, 0.45, far) * smoothstep(-0.32, 0.18, vAt.y);
  vec3 color = mix(uCool, uWarm, smoothstep(-0.25, 0.25, vAt.x)) * light;
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
  color = max(vec3(0.0), gl_FragColor.rgb + (grain - 0.5) / 200.0 * step(0.002, light));
  gl_FragColor = vec4(color, max(color.r, max(color.g, color.b)));
}`;

/** The glow of a lamp that something round stands in front of. */
export class HaloMaterial extends ShaderMaterial {
  constructor(color: Color) {
    super({
      uniforms: {
        uCool: { value: color.clone().lerp(new Color('#a86bff'), 0.4) },
        uWarm: { value: color.clone().lerp(new Color('#ff9a5c'), 0.4) },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
    });
  }
}
