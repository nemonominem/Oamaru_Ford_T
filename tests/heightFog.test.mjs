// C-116: the harbour mist reaches every material, also those made after the start (generated models, recoloured copies).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { installHeightFog } from '../src/sim/heightFog.ts';

const compiled = (material) => {
  const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <fog_fragment>' };
  material.onBeforeCompile(shader, null);
  return shader;
};
const count = (text, word) => text.split(word).length - 1;
const misty = (material) => {
  const s = compiled(material);
  assert.equal(count(s.vertexShader, 'varying vec3 vHeightFogWorld'), 1, 'one varying in the vertex shader');
  assert.equal(count(s.fragmentShader, 'varying vec3 vHeightFogWorld'), 1, 'one varying in the fragment shader');
  assert.equal(count(s.fragmentShader, 'hfDensity ='), 1, 'mist added once');
};

test('C-116: a material made after the start stands in the same mist and shares the street\'s shader', () => {
  const street = new THREE.MeshStandardMaterial();
  const own = new THREE.MeshStandardMaterial();
  own.onBeforeCompile = (shader) => { shader.fragmentShader += '\n// snow'; };
  own.customProgramCacheKey = () => 'snow';
  const lambert = new THREE.MeshLambertMaterial();
  const scene = new THREE.Group();
  for (const m of [street, own, lambert]) scene.add(new THREE.Mesh(new THREE.BufferGeometry(), m));
  installHeightFog(scene);
  const late = new THREE.MeshStandardMaterial({ color: 0x553311 });
  for (const m of [street, own, lambert, late, late.clone(), new THREE.MeshBasicMaterial(), new THREE.MeshPhysicalMaterial()]) misty(m);
  assert.match(compiled(own).fragmentShader, /\/\/ snow/);
  assert.equal(own.customProgramCacheKey(), 'snow|height-fog');
  assert.equal(late.customProgramCacheKey(), street.customProgramCacheKey());
});
