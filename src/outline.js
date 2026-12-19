// Add a glowing edge to a material (a "Fresnel" effect): pixels whose surface
// turns away from the camera get extra light. Bosses stay visible in the dark.
export function outline(material, color, power = 2.6, strength = 1.1) {
  const glow = { value: strength };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.glow = glow;
    shader.fragmentShader = 'uniform float glow;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float edge = pow(1. - abs(dot(normal, normalize(vViewPosition))), ${power.toFixed(2)});
       outgoingLight += ${color} * edge * glow;
       #include <opaque_fragment>`,
    );
  };
  return glow;
}
