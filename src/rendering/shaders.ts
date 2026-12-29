/* The shaders for the image effects. All colors before `finish` are linear. */

export const quadVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const viewPosition = /* glsl */ `
  uniform sampler2D tDepth;
  uniform mat4 inverseProjection;

  vec3 viewPositionAt(vec2 uv) {
    float depth = texture2D(tDepth, uv).x;
    vec4 point = inverseProjection * vec4(vec3(uv, depth) * 2.0 - 1.0, 1.0);
    return point.xyz / point.w;
  }
`;

/**
 * Ambient occlusion: how much of the space above a surface is filled by other
 * surfaces. It only knows what is in the image.
 */
export const occlusionFragment = /* glsl */ `
  varying vec2 vUv;
  uniform vec2 pixel;
  uniform mat4 projection;
  uniform float radius;
  ${viewPosition}

  const int SAMPLES = 20;

  void main() {
    if (texture2D(tDepth, vUv).x >= 1.0) {
      gl_FragColor = vec4(1.0);
      return;
    }
    vec3 center = viewPositionAt(vUv);

    // The nearer neighbor on each side gives clean normals at edges.
    vec3 left = center - viewPositionAt(vUv - vec2(pixel.x, 0.0));
    vec3 right = viewPositionAt(vUv + vec2(pixel.x, 0.0)) - center;
    vec3 below = center - viewPositionAt(vUv - vec2(0.0, pixel.y));
    vec3 above = viewPositionAt(vUv + vec2(0.0, pixel.y)) - center;
    vec3 across = abs(left.z) < abs(right.z) ? left : right;
    vec3 along = abs(below.z) < abs(above.z) ? below : above;
    vec3 normal = normalize(cross(across, along));

    float noise = fract(52.9829189 *
      fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    vec3 side = normalize(abs(normal.y) < 0.9
      ? cross(normal, vec3(0.0, 1.0, 0.0))
      : cross(normal, vec3(1.0, 0.0, 0.0)));
    vec3 other = cross(normal, side);

    float hidden = 0.0;
    float bias = 0.002 + abs(center.z) * 0.0015;
    for (int i = 0; i < SAMPLES; i++) {
      float part = (float(i) + 0.5) / float(SAMPLES);
      float turn = (float(i) + noise) * 2.39996323;
      float up = 1.0 - part * 0.92;
      float out_ = sqrt(1.0 - up * up);
      float reach = radius * mix(0.12, 1.0, fract(part * 7.0 + noise));
      vec3 direction = side * cos(turn) * out_ + other * sin(turn) * out_ +
        normal * up;
      vec3 point = center + direction * reach;

      vec4 screen = projection * vec4(point, 1.0);
      vec2 uv = screen.xy / screen.w * 0.5 + 0.5;
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) continue;
      float surface = viewPositionAt(uv).z;
      float inRange = smoothstep(0.0, 1.0,
        radius / max(1e-4, abs(center.z - surface)));
      hidden += step(point.z + bias, surface) * inRange;
    }
    gl_FragColor = vec4(vec3(1.0 - hidden / float(SAMPLES)), 1.0);
  }
`;

/** Smooths the occlusion without crossing edges, and puts it on the image. */
export const occlusionBlendFragment = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tScene;
  uniform sampler2D tOcclusion;
  uniform vec2 pixel;
  uniform float strength;
  uniform float radius;
  ${viewPosition}

  void main() {
    float center = viewPositionAt(vUv).z;
    float sum = 0.0;
    float total = 0.0;
    for (int x = -2; x <= 2; x++) {
      for (int y = -2; y <= 2; y++) {
        vec2 uv = vUv + vec2(float(x), float(y)) * pixel;
        float near = exp(-abs(viewPositionAt(uv).z - center) / radius * 6.0);
        sum += texture2D(tOcclusion, uv).r * near;
        total += near;
      }
    }
    float light = pow(clamp(sum / max(total, 1e-4), 0.0, 1.0), strength * 1.6);
    vec4 color = texture2D(tScene, vUv);
    gl_FragColor = vec4(color.rgb * light, color.a);
  }
`;

/** Blurs everything that is nearer or farther than the sharp area. */
export const depthOfFieldFragment = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tScene;
  uniform vec2 pixel;
  uniform float focus;
  uniform float range;
  uniform float strength;
  uniform float maxBlur;
  ${viewPosition}

  const int SAMPLES = 72;

  float distanceAt(vec2 uv) {
    return min(-viewPositionAt(uv).z, 1000.0);
  }

  float blurAt(float distance) {
    float away = max(0.0, abs(distance - focus) - range * 0.5);
    // The thin lens formula. Near things blur faster than far ones.
    return min(away / max(distance, 0.01) * strength, maxBlur);
  }

  void main() {
    float center = distanceAt(vUv);
    float centerBlur = blurAt(center);
    vec4 color = texture2D(tScene, vUv);
    float noise = fract(52.9829189 *
      fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));

    for (int i = 1; i < SAMPLES; i++) {
      float reach = sqrt(float(i) / float(SAMPLES)) * maxBlur;
      float turn = (float(i) + noise) * 2.39996323;
      vec2 uv = vUv + vec2(cos(turn), sin(turn)) * reach * pixel;
      float distance = distanceAt(uv);
      float blur = blurAt(distance);
      // Things behind must not bleed over a sharp thing in front.
      if (distance > center) blur = min(blur, centerBlur * 2.0);
      float share = smoothstep(reach - 1.0, reach + 1.0, blur);
      color += mix(color / float(i), texture2D(tScene, uv), share);
    }
    gl_FragColor = color / float(SAMPLES);
  }
`;

/** Keeps only the bright parts of the image. */
export const brightFragment = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tScene;
  uniform vec2 pixel;
  uniform float threshold;

  vec3 bright(vec2 uv) {
    // One very bright pixel must not make a flickering glow.
    vec3 color = min(texture2D(tScene, uv).rgb, vec3(40.0));
    float value = max(color.r, max(color.g, color.b));
    float soft = clamp(value - threshold * 0.8, 0.0, threshold * 0.4);
    soft = soft * soft / (1.6 * threshold * 0.5 + 1e-4);
    float kept = max(soft, value - threshold) / max(value, 1e-4);
    return color * kept / (1.0 + value * kept * 0.15);
  }

  void main() {
    vec3 color = bright(vUv + pixel * vec2(-0.5, -0.5)) +
      bright(vUv + pixel * vec2(0.5, -0.5)) +
      bright(vUv + pixel * vec2(-0.5, 0.5)) +
      bright(vUv + pixel * vec2(0.5, 0.5));
    gl_FragColor = vec4(color * 0.25, 1.0);
  }
`;

export const shrinkFragment = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tScene;
  uniform vec2 pixel;

  void main() {
    vec3 color = texture2D(tScene, vUv).rgb * 4.0;
    color += texture2D(tScene, vUv + pixel * vec2(-1.0, -1.0)).rgb;
    color += texture2D(tScene, vUv + pixel * vec2(1.0, -1.0)).rgb;
    color += texture2D(tScene, vUv + pixel * vec2(-1.0, 1.0)).rgb;
    color += texture2D(tScene, vUv + pixel * vec2(1.0, 1.0)).rgb;
    gl_FragColor = vec4(color / 8.0, 1.0);
  }
`;

/** Makes a small glow larger and adds the next sharper one. */
export const growFragment = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tScene;
  uniform sampler2D tSharp;
  uniform vec2 pixel;
  uniform float radius;

  void main() {
    vec3 color = vec3(0.0);
    for (int x = -1; x <= 1; x++) {
      for (int y = -1; y <= 1; y++) {
        float weight = (2.0 - abs(float(x))) * (2.0 - abs(float(y))) / 16.0;
        color += texture2D(tScene, vUv + vec2(float(x), float(y)) * pixel).rgb
          * weight;
      }
    }
    gl_FragColor = vec4(mix(texture2D(tSharp, vUv).rgb, color, radius), 1.0);
  }
`;

/**
 * Turns light into the colors of the screen, puts the image on its background,
 * and applies the color settings.
 */
export const finishFragment = /* glsl */ `
  #include <tonemapping_pars_fragment>

  varying vec2 vUv;
  uniform sampler2D tScene;
  uniform sampler2D tBloom;
  uniform float bloom;
  uniform vec4 background;
  uniform float brightness;
  uniform float contrast;
  uniform float saturation;
  uniform float warmth;
  uniform vec3 shadowTint;
  uniform vec3 highlightTint;
  uniform float grade;
  uniform float vignette;
  uniform float softness;
  uniform float aspect;

  vec3 toScreen(vec3 color) {
    #ifdef TONE_MAPPING
      color = TONE_MAPPING(color);
    #endif
    return sRGBTransferOETF(vec4(clamp(color, 0.0, 1.0), 1.0)).rgb;
  }

  void main() {
    vec4 image = texture2D(tScene, vUv);
    float cover = clamp(image.a, 0.0, 1.0);
    vec3 glow = texture2D(tBloom, vUv).rgb * bloom;

    vec3 front = toScreen(image.rgb / max(cover, 1e-4) + glow);
    vec3 halo = bloom > 0.0 ? toScreen(glow) : vec3(0.0);
    vec3 behind = background.rgb * background.a;
    behind += halo * (1.0 - behind);
    float haloCover = max(halo.r, max(halo.g, halo.b));
    float behindCover = background.a + (1.0 - background.a) * haloCover;

    float alpha = mix(behindCover, 1.0, cover);
    vec3 color = mix(behind, front, cover) / max(alpha, 1e-4);

    float light = dot(color, vec3(0.2126, 0.7152, 0.0722));
    vec3 tint = mix(shadowTint, highlightTint, smoothstep(0.15, 0.85, light));
    // The tint keeps the brightness, so only the color changes.
    tint /= max(dot(tint, vec3(0.2126, 0.7152, 0.0722)), 0.05);
    color = mix(color, color * tint, grade * 0.6);

    color *= vec3(1.0 + warmth * 0.18, 1.0 + warmth * 0.02, 1.0 - warmth * 0.2);
    color += brightness * 0.5;
    color = (color - 0.5) * (contrast >= 0.0
      ? 1.0 + contrast * 1.5
      : 1.0 + contrast) + 0.5;
    float gray = dot(color, vec3(0.2126, 0.7152, 0.0722));
    color = mix(vec3(gray), color, 1.0 + saturation);

    vec2 corner = (vUv - 0.5) * vec2(mix(1.0, aspect, 0.35), 1.0);
    float edge = length(corner) * 1.35;
    float dark = smoothstep(mix(0.75, 0.15, softness), 1.0, edge);
    color *= 1.0 - dark * vignette;

    // A little noise hides steps in smooth skies.
    float noise = fract(52.9829189 *
      fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
    color = clamp(color + noise / 255.0, 0.0, 1.0);
    gl_FragColor = vec4(color * alpha, alpha);
  }
`;
