import * as THREE from "three";

/**
 * Keeps you in view: anything between the camera and the player — a canopy you walk under,
 * a trunk, a bush — dissolves with a fine dither, as does anything right up against the
 * camera. The follow camera updates these two points every frame.
 */
export const SEE = {
  cam: { value: new THREE.Vector3() },
  player: { value: new THREE.Vector3() },
};

const VERT_HEAD = `varying vec3 vSeeWorld;\n`;
const VERT_BODY = `
  vec4 seeWorld = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    seeWorld = instanceMatrix * seeWorld;
  #endif
  vSeeWorld = (modelMatrix * seeWorld).xyz;
`;
const FRAG_HEAD = `
  uniform vec3 seeCam;
  uniform vec3 seePlayer;
  varying vec3 vSeeWorld;
`;
const FRAG_BODY = `
  {
    vec3 ab = seePlayer - seeCam;
    float len = max(length(ab), 0.001);
    vec3 dir = ab / len;
    float t = dot(vSeeWorld - seeCam, dir);
    float d = length(vSeeWorld - (seeCam + dir * clamp(t, 0.0, len)));
    // In the way: inside a soft tube from the camera to just short of the player.
    float between = (t > 0.0 && t < len - 0.5) ? 1.0 - smoothstep(1.1, 2.6, d) : 0.0;
    float close = 1.0 - smoothstep(1.0, 2.2, length(vSeeWorld - seeCam));
    float fade = max(between, close);
    float noise = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453);
    if (fade > noise) discard;
  }
`;

/** Adds the see-through dither to a material (call once, when it's made). */
export function seeThrough<M extends THREE.Material>(mat: M): M {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.seeCam = SEE.cam;
    shader.uniforms.seePlayer = SEE.player;
    shader.vertexShader =
      VERT_HEAD +
      shader.vertexShader.replace(
        "#include <project_vertex>",
        `#include <project_vertex>\n${VERT_BODY}`,
      );
    shader.fragmentShader =
      FRAG_HEAD +
      shader.fragmentShader.replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>\n${FRAG_BODY}`,
      );
  };
  // All see-through materials of one kind share a program.
  mat.customProgramCacheKey = () => `see-${mat.type}`;
  return mat;
}
