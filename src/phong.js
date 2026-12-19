// Phong lighting written by hand, used by the gold rings and gates.
// Light on a point = ambient + diffuse + specular.
// Press L in the game to see each part alone.
import * as THREE from 'three';
import { mood, sunDirection } from './mood.js';

const PARTS = [[1, 1, 1], [1, 0, 0], [0, 1, 0], [0, 0, 1]]; // all, ambient, diffuse, specular
export const PART_NAMES = ['FULL PHONG', 'AMBIENT ONLY', 'DIFFUSE ONLY', 'SPECULAR ONLY'];
const show = { value: new THREE.Vector3(1, 1, 1) };
let part = 0;
export function nextPart() {
  part = (part + 1) % PARTS.length;
  show.value.set(...PARTS[part]);
  return PART_NAMES[part];
}

export function phongMaterial(color, ambient) {
  return new THREE.ShaderMaterial({
    uniforms: {
      show,
      color: { value: new THREE.Color(color) },
      ambient: { value: ambient },
      shininess: { value: 26 }, // Higher = smaller, sharper highlight.
      lamp: { value: new THREE.Vector3(-0.48, 0.86, 0.19) }, // Direction to the light above the road.
      sun: { value: sunDirection }, // Direction to the moon or the sun.
      sunColor: { value: mood.disc },
      haze: { value: mood.fog },
    },
    vertexShader: `
    varying vec3 world, normalWorld;
    void main(){
      mat4 place = modelMatrix;
      #ifdef USE_INSTANCING
      place = modelMatrix * instanceMatrix;                // many rings drawn in one call
      #endif
      vec4 w = place * vec4(position, 1.);                 // model space -> world space
      world = w.xyz;
      normalWorld = mat3(place) * normal;                  // rotate the normal the same way
      gl_Position = projectionMatrix * viewMatrix * w;     // world -> camera -> screen
    }`,
    fragmentShader: `
    uniform vec3 show, color, lamp, sun, sunColor, haze;
    uniform float ambient, shininess;
    varying vec3 world, normalWorld;
    vec3 N, V;
    // Diffuse and specular light from one direction L.
    vec3 light(vec3 L, vec3 lightColor){
      float diffuse = max(dot(N, L), 0.);                  // brightest where the surface faces the light
      vec3 R = reflect(-L, N);                             // the light ray after it bounces
      float specular = pow(max(dot(R, V), 0.), shininess); // bright where the bounce meets the eye
      return lightColor * (show.y * diffuse * color + show.z * specular * vec3(1.7, 1.5, 1.2));
    }
    void main(){
      N = normalize(normalWorld);
      V = normalize(cameraPosition - world);               // direction to the camera
      vec3 c = show.x * ambient * color;
      c += light(normalize(lamp), vec3(.85)) + light(sun, sunColor * .9);
      float fog = smoothstep(40., 150., length(cameraPosition - world));
      gl_FragColor = vec4(mix(c, haze, fog * .8), 1.);
      #include <colorspace_fragment>
    }`,
  });
}
