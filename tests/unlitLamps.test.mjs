// C-184: lamps that give no light at a point are left out of its shading (src/sim/render/unlitLamps.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

test('C-184: the shading of a point or spot light is asked for only where it gives light; the sun is left as it is', async () => {
  const before = THREE.ShaderChunk.lights_fragment_begin;
  const { skipUnlit } = await import('../src/sim/render/unlitLamps.ts');
  const after = THREE.ShaderChunk.lights_fragment_begin;
  const guard = 'if ( directLight.visible ) RE_Direct( directLight,';
  assert.equal(after.split(guard).length - 1, 2, 'one guard for point lights, one for spot lights');
  assert.equal(after.replaceAll('if ( directLight.visible ) ', ''), before, 'nothing else changed');
  const sun = after.slice(after.indexOf('getDirectionalLightInfo('));
  assert.ok(!sun.includes(guard), 'the sun is always worked out');
  // The guard relies on three.js saying so itself, for both kinds of light.
  const pars = THREE.ShaderChunk.lights_pars_begin;
  assert.equal(pars.split('light.visible = ( light.color != vec3( 0.0 ) );').length - 1, 2);
  assert.equal(skipUnlit('another version of three.js'), 'another version of three.js');
});
