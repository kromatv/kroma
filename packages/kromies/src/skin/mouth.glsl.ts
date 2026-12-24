/** The mouth: one line that opens. */
export const MOUTH = /* glsl */ `
const float MOUTH_Y = -0.0471;

uniform vec4 uMouth;
uniform vec3 uBend;
uniform float uTongue;

/** How high the line of the mouth is at a place from -1 to 1 along it: a smile, one corner up, a
 *  tremble, or the two bows of a cat. */
float bendAt(float along) {
  along = clamp(along, -1.0, 1.0);
  float half_ = (abs(along) - 0.5) / 0.5;
  float plain = uMouth.y * along * along + 0.012 * uBend.x * along;
  plain += 0.0034 * uBend.y * sin(2.5 * PI * along + 0.5 * PI);
  return mix(plain, 0.0085 * (half_ * half_ - 0.55), uBend.z);
}

/** A closed mouth with several bends, as a line of one width all along. */
float bent(vec2 at) {
  float nearest = 1.0;
  for (int step = -5; step <= 5; step++) {
    float x = clamp(at.x + 0.0009 * float(step), -uMouth.x, uMouth.x);
    vec2 on = vec2(x, MOUTH_Y + uMouth.w - 0.0029 + bendAt(x / uMouth.x));
    nearest = min(nearest, length(at - on));
  }
  return nearest - 0.0029;
}

vec3 tongueOf(vec3 under, vec2 at, float shape) {
  vec2 back = at - vec2(0.0, MOUTH_Y + uMouth.w - uMouth.z * 0.8 - 0.002);
  float tongue = inked(oval(back, vec2(uMouth.x * 0.62, uMouth.z * 0.34 + 0.0001))) * shape * smoothstep(0.012, 0.02, uMouth.z);
  vec2 out_ = back + vec2(0.0, 0.2 * uMouth.z);
  tongue = max(tongue, inked(oval(out_, vec2(uMouth.x * 0.5, uMouth.x * 0.525) * max(uTongue, 0.01))) * step(0.05, uTongue));
  return mix(under, vec3(1.0, 0.205, 0.238), tongue);
}

vec3 mouth(vec3 under, vec2 at) {
  float along = at.x / uMouth.x;
  float inside = max(0.0, 1.0 - along * along);
  float top = MOUTH_Y + uMouth.w + bendAt(along);
  float thick = 0.0058 * (1.0 - 0.45 * min(along * along, 1.0)) + uMouth.z * sqrt(inside);
  float beside = max(0.0, abs(at.x) - uMouth.x);
  float over = max(0.0, abs(at.y - top + 0.5 * thick) - 0.5 * thick + 0.0012);
  float shape = inked(length(vec2(beside, over)) - 0.0012);
  float bends = max(uBend.y, uBend.z) * smoothstep(0.006, 0.0, uMouth.z);
  if (bends > 0.01) {
    shape = mix(shape, inked(bent(at)), bends);
  }
  vec3 deep = vec3(0.16, 0.016, 0.030) * mix(0.35, 1.25, smoothstep(0.0, 0.9 * thick, top - at.y));
  vec3 color = mix(under, mix(INK, deep, smoothstep(0.0, 0.012, uMouth.z)), shape);
  return tongueOf(color, at, shape);
}
`;
