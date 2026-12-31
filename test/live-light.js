// Runs the example light and controls it the way an app would, against a real Port OS account.
// Usage: PORTOS_ACCESS_TOKEN=<owner's token> npm run test:live
// Approve the short code it prints, unless this light is already paired.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PortOS, brightness, power } from '@portpowered/portos';

const accessToken = process.env.PORTOS_ACCESS_TOKEN;
if (!accessToken) throw new Error('Set PORTOS_ACCESS_TOKEN to a token of the account that owns the light.');
const portos = new PortOS({ accessToken, ...(process.env.PORTOS_API && { baseUrl: process.env.PORTOS_API }) });

const light = spawn(process.execPath, [fileURLToPath(new URL('../light/light.js', import.meta.url))], { stdio: ['pipe', 'pipe', 'inherit'] });
let output = '';
light.stdout.on('data', (text) => {
  output += text;
  process.stdout.write(text);
});

try {
  await until('the light is connected', 300, () => output.includes('Press Enter') && output.includes('connected'));
  const lamp = await until('Port OS lists the light', 30, async () => (await portos.endpoints.query({ type: 'LIGHT', name: 'Desk light' }))[0]);

  const steps = [
    ['turn on', power.turnOn(), { power: 'ON' }],
    ['set brightness to 40', brightness.setBrightness({ brightness: 40 }), { brightness: 40 }],
    ['adjust brightness by 15', brightness.adjustBrightness({ brightnessDelta: 15 }), { brightness: 55 }],
    ['turn off', power.turnOff(), { power: 'OFF' }],
  ];
  for (const [name, command, expected] of steps) {
    const started = performance.now();
    const request = await portos.control(lamp, command, { responseType: 'SYNC' });
    const took = Math.round(performance.now() - started);
    assert.equal(request.status, 'SUCCEEDED', `${name}: ${JSON.stringify(request)}`);
    await until(`Port OS shows the result of "${name}"`, 10, () => matches(lamp, expected));
    console.log(`ok   ${name} (${took} ms)`);
  }

  light.stdin.write('\n');
  await until('Port OS shows the press of the switch', 10, () => matches(lamp, { power: 'ON' }));
  console.log("ok   the light's own switch");
} finally {
  light.kill();
}

async function matches(lamp, expected) {
  if ('power' in expected) return (await portos.readAttribute(lamp.id, power.ATTRIBUTES.power))?.value === expected.power;
  return (await portos.readAttribute(lamp.id, brightness.ATTRIBUTES.brightness))?.value === expected.brightness;
}

async function until(what, seconds, check) {
  const deadline = Date.now() + seconds * 1000;
  for (;;) {
    const result = await check();
    if (result) return result;
    if (light.exitCode !== null) throw new Error(`The light stopped before ${what}.`);
    if (Date.now() > deadline) throw new Error(`Timed out: ${what}.`);
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}
