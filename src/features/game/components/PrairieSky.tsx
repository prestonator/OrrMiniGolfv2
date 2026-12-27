import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import * as THREE from "three";

// One world-space bearing for the disc, reflections and shadows.
export const sun = new THREE.Vector3(-26, 5, -78);
const vertexShader = `
  varying vec3 ray;
  void main() {
    ray = position;
    vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
    gl_Position = p.xyww;
  }
`;
const fragmentShader = `
  varying vec3 ray;
  uniform vec3 bearing;
  uniform sampler2D cirrus;
  uniform float drift;
  void main() {
    vec3 d = normalize(ray);
    float h = max(0., d.y + .081);
    float r = length(d - bearing);
    float warmth = exp(-3.8*r);
    vec3 haze = vec3(1., .717, .547);
    vec3 rose = mix(vec3(.93,.39,.36),vec3(1.,.56,.19),warmth);
    vec3 sky = mix(haze,rose,smoothstep(0.,.119,h));
    sky = mix(sky,vec3(.255,.193,.404),smoothstep(.10,.275,h));
    sky = mix(sky,vec3(.075,.093,.244),smoothstep(.219,.48,h));

    // Two thin wind-sheared layers. The noise octaves are baked at startup.
    vec2 p = vec2(dot(d.xz,vec2(.8,-.6)),dot(d.xz,vec2(.6,.8)));
    vec2 uv = p / (h + .12) * vec2(.22,.46);
    uv.x += drift;
    vec2 n = texture2D(cirrus,uv).rg;
    float wisp = texture2D(cirrus,uv*1.63+vec2(.4+drift*.4,n.r*.09)).r;
    float cover = smoothstep(.39,.73,n.r*.59+wisp*.41);
    float veil = smoothstep(.44,.76,n.g);
    vec3 lit = mix(vec3(1.,.57,.33),vec3(1.,.859,.54),warmth);
    vec3 cloud = mix(lit,vec3(.38,.24,.40),smoothstep(.39,.82,n.r)*.84);
    sky = mix(sky,cloud,(cover*.81+veil*.21)*smoothstep(.025,.11,h));
    sky += vec3(.42,.245,.065)*warmth + vec3(.44,.40,.32)*exp(-19.*r);
    sky = mix(sky,vec3(1.,.99,.84),1.-smoothstep(.015,.018,r));
    sky = mix(haze,sky,smoothstep(0.,.087,h));
    float grain = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    gl_FragColor = vec4(sky + (grain-.5)/255.,1.);
  }
`;

// Periodic value noise with a continuous seam and no per-frame noise loops.
function cloudMap() {
  const size = 256;
  const data = new Uint8Array(size * size * 2);
  let seed = 1889;
  const field = Float32Array.from({ length: size * size }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  });
  const fade = (v: number) => v * v * (3 - 2 * v);
  function noise(x: number, y: number, period: number) {
    const i = Math.floor(x), j = Math.floor(y);
    const at = (a: number, b: number) => field[(a & (period-1)) + size*(b & (period-1))];
    const u = fade(x-i), v = fade(y-j);
    return (1-v)*((1-u)*at(i,j)+u*at(i+1,j)) + v*((1-u)*at(i,j+1)+u*at(i+1,j+1));
  }
  for (let i = 0; i < size * size; i++) {
    const x = (i % size) / size, y = Math.floor(i / size) / size;
    const bend = .16 * noise(x*4,y*4,4) + .04*noise(x*16,y*16,16);
    for (let j = 0; j < 2; j++) {
      let value = 0, weight = .44;
      for (let k = 8; k <= 128; k *= 2) {
        value += weight * noise((x+j*.43)*k,(y+bend+j*.33)*k,k);
        weight *= .58;
      }
      data[i*2+j] = Math.min(255,value*255);
    }
  }
  const map = new THREE.DataTexture(data,size,size,THREE.RGFormat);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function PrairieSky() {
  const material = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(() => ({
    cirrus: { value: cloudMap() },
    bearing: { value: sun.clone().normalize() },
    drift: { value: 0 },
  }), []);
  useEffect(() => () => uniforms.cirrus.value.dispose(), [uniforms]);
  useFrame((_, dt) => {
    if (material.current) material.current.uniforms.drift.value += dt * .0011;
  });
  return (
    <>
      <mesh frustumCulled={false} renderOrder={1000}>
        <boxGeometry />
        <shaderMaterial ref={material} uniforms={uniforms} side={THREE.BackSide}
          vertexShader={vertexShader} fragmentShader={fragmentShader}
          depthWrite={false} toneMapped={false} />
      </mesh>
      <Environment frames={1} resolution={64} environmentIntensity={0.38}>
        <color attach="background" args={["#b4abc9"]} />
        <Lightformer position={sun.clone().multiplyScalar(.06)} scale={[9, 2, 1]}
          color="#ffac63" intensity={4} target={[0,0,0]} />
      </Environment>
    </>
  );
}
