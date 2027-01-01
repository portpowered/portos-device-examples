import readline from 'node:readline';
import { connectDevice } from '../device/index.js';
import { Bulb } from './bulb.js';

const bulb = new Bulb((it) => console.log(String(it)));

const device = await connectDevice({
  product: 'Example light',
  name: 'Desk light',
  model: 'Terminal bulb',
  file: process.env.PORTOS_DEVICE_FILE ?? '.portos/light.json',
  parts: [{ id: 'light', name: 'Desk light', type: 'LIGHT', can: ['power', 'brightness'] }],
  onCommand: (_part, command, body) => bulb.apply(command, body),
}).catch((error) => {
  console.error(error.message);
  process.exit(1);
});

// Port OS knows nothing about the light until it says how it is.
await device.report('light', bulb.state());
console.log(`${bulb}\nPress Enter to flip the light's own switch. Press Ctrl+C to quit.`);

readline.createInterface({ input: process.stdin }).on('line', async () => {
  try {
    await device.report('light', bulb.apply(bulb.on ? 'turn-off' : 'turn-on'));
  } catch (error) {
    console.log(`could not report the switch: ${error.message}`);
  }
});
