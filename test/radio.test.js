import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stateMessage } from '../device/index.js';
import { Radio } from '../radio/tuner.js';

test('commands change the radio and return what changed', () => {
  const radio = new Radio();
  assert.deepEqual(radio.apply('set-volume', { volume: 70 }), { 'speaker/volume': { value: 70 } });
  assert.deepEqual(radio.apply('adjust-volume', { volumeDelta: 50 }), { 'speaker/volume': { value: 100 } });
  assert.deepEqual(radio.apply('set-mute', { mute: true }), { 'speaker/muted': { value: true } });
  assert.deepEqual(radio.apply('play'), { 'media-player/playback-state': { value: 'PLAYING' } });
  assert.deepEqual(radio.apply('stop'), { 'media-player/playback-state': { value: 'STOPPED' } });
  assert.throws(() => radio.apply('set-brightness'), /cannot do set-brightness/);
});

test('a report names the capability and the attribute', () => {
  const named = (state) => stateMessage('radio', state).payload.items[0].attributes.map((it) => [it.namespace.split('/').at(-1), it.name]);
  assert.deepEqual(named({ power: { value: 'ON' }, 'speaker/volume': { value: 40 } }), [['power', 'power'], ['speaker', 'volume']]);
});
