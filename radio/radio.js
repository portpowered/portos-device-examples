import readline from 'node:readline';
import { connectDevice } from '../device/index.js';
import { Radio } from './tuner.js';

const radio = new Radio((it) => console.log(String(it)));

const device = await connectDevice({
  product: 'Example radio',
  name: 'Kitchen radio',
  model: 'Terminal radio',
  file: process.env.PORTOS_DEVICE_FILE ?? '.portos/radio.json',
  parts: [{ id: 'radio', name: 'Kitchen radio', type: 'SPEAKER', can: ['power', 'speaker', 'media-player'] }],
  onCommand: (_part, command, body) => radio.apply(command, body),
}).catch((error) => {
  console.error(error.message);
  process.exit(1);
});

// Port OS knows nothing about the radio until it says how it is.
await device.report('radio', radio.state());
console.log(`${radio}\nPress Enter to turn the volume knob up by 5. Type p and Enter for the play button. Press Ctrl+C to quit.`);

readline.createInterface({ input: process.stdin }).on('line', async (line) => {
  try {
    const command = line.trim() === 'p' ? (radio.playback === 'PLAYING' ? 'pause' : 'play') : 'adjust-volume';
    await device.report('radio', radio.apply(command, { volumeDelta: 5 }));
  } catch (error) {
    console.log(`could not report the change: ${error.message}`);
  }
});
