import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bulb } from '../light/bulb.js';

test('commands change the light and return what changed', () => {
  const bulb = new Bulb();
  assert.deepEqual(bulb.apply('turn-on'), { power: { value: 'ON' } });
  assert.deepEqual(bulb.apply('set-brightness', { brightness: 40 }), { brightness: { value: 40 } });
  assert.deepEqual(bulb.apply('adjust-brightness', { brightnessDelta: -60 }), { brightness: { value: 0 } });
  assert.deepEqual(bulb.apply('turn-off'), { power: { value: 'OFF' } });
  assert.deepEqual(bulb.state(), { power: { value: 'OFF' }, brightness: { value: 0 } });
});

test('a command the light does not know fails', () => {
  assert.throws(() => new Bulb().apply('set-color'), /cannot do set-color/);
});
