import { connectDevice, Reply } from '../device/index.js';
import { openSource } from './source.js';
import { Viewers } from './viewers.js';

// A STUN server tells each side its own public address, so that they can connect from different networks.
const iceServers = [{ urls: 'stun:stun.l.google.com:19302' }];
const viewers = new Viewers({ iceServers, onChange: (count) => console.log(`${count} watching`) });

// Anything after `npm run camera --` goes to ffmpeg as the camera to use.
const source = await openSource({
  input: process.argv.slice(2),
  onVideo: (packet) => viewers.send(packet),
  onEnd: (problem) => {
    console.error(problem);
    process.exit(1);
  },
});

// However this program ends, turn the camera off. ffmpeg would otherwise keep running on its own.
process.on('exit', source.stop);
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => process.exit());

async function onCommand(_part, command, body) {
  switch (command) {
    case 'get-snapshot': {
      const picture = source.picture();
      if (!picture) throw new Error('The camera is still starting');
      console.log('sent a picture');
      return new Reply('snapshot/get-snapshot-response', {
        image: { mimeType: 'image/jpeg', data: picture.jpeg.toString('base64') },
        timeOfSample: picture.takenAt.toISOString(),
      });
    }
    case 'initiate-session-with-offer':
      return new Reply('rtc-session/answer-generated-for-session', { answer: { format: 'SDP', value: { sdp: await viewers.open(body) } } });
    case 'disconnect-session':
      viewers.close(body.sessionId);
      return {}; // done, and no state to report
    default:
      throw new Error(`This camera cannot do ${command}`);
  }
}

await connectDevice({
  product: 'Example camera',
  name: 'Desk camera',
  model: 'Terminal camera',
  file: process.env.PORTOS_DEVICE_FILE ?? '.portos/camera.json',
  parts: [{
    id: 'camera',
    name: 'Desk camera',
    type: 'CAMERA',
    can: [
      'snapshot',
      { name: 'rtc-session', configuration: { iceServers, supportedStreams: [{ id: 'video', mediaKind: 'VIDEO', direction: 'SENDONLY', codecs: ['video/VP8'] }] } },
    ],
  }],
  onCommand,
  onReplaced: () => process.exit(1),
}).catch((error) => {
  console.error(error.message);
  process.exit(1);
});
console.log('The camera is on. Press Ctrl+C to quit.');
