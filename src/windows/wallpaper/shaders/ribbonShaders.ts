export const BACKDROP_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.9999, 1.0);
  }
`;

export const BACKDROP_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;
  varying vec2 vUv;

  uniform vec3 uBgTL;
  uniform vec3 uBgTR;
  uniform vec3 uBgBL;
  uniform vec3 uBgBR;
  uniform vec2 uMouse;
  uniform float uPartAmount;

  void main() {
    // Subtle cursor-driven studio light drift
    vec2 uv = clamp(vUv + uMouse * 0.035, 0.0, 1.0);

    // Smooth bilinear 4-corner gradient matching the exact reference studio lighting
    vec3 topCol = mix(uBgTL, uBgTR, smoothstep(0.08, 0.96, uv.x));
    vec3 botCol = mix(uBgBL, uBgBR, smoothstep(0.05, 0.95, uv.x));
    vec3 col = mix(botCol, topCol, smoothstep(0.0, 1.0, uv.y));

    // Extra radiant studio bloom in the top-right corner (signature Neon Plum glow)
    float trGlow = 1.0 - smoothstep(0.0, 0.85, distance(uv, vec2(0.95, 0.92)));
    col = mix(col, uBgTR * 1.12, trGlow * 0.35);

    // Gently brighten center canvas when widgets are active so glass cards read cleanly
    float centerSoft = 1.0 - smoothstep(0.0, 0.72, distance(vUv, vec2(0.5, 0.5)));
    col += (uBgTR * 0.04 + vec3(0.015)) * centerSoft * uPartAmount;

    // Micro-dither to eliminate 8-bit banding on dark gradients
    float grain = fract(sin(dot(vUv * 640.0, vec2(12.9898, 78.233))) * 43758.5453) * 0.006;
    gl_FragColor = vec4(col + grain - 0.003, 1.0);
  }
`;
