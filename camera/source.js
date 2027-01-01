import { spawn } from 'node:child_process';
import { createSocket } from 'node:dgram';
import { once } from 'node:events';

const TEST_PICTURE = ['-re', '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=15'];

/**
 * Runs ffmpeg on the camera, and gets two things from it: live video as RTP packets, and a still picture every second.
 * `input` is what you would give ffmpeg, such as `['-f', 'v4l2', '-i', '/dev/video0']`. Without it you get a moving test picture.
 */
export async function openSource({ input = [], onVideo, onEnd }) {
  const socket = createSocket('udp4');
  socket.bind(0, '127.0.0.1');
  await once(socket, 'listening');
  socket.on('message', onVideo);

  const ffmpeg = spawn('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-nostdin',
    ...(input.length ? input : TEST_PICTURE),
    // Live video. A full picture every second (-g 15) lets a new viewer start quickly.
    '-map', '0:v', '-vf', 'scale=640:-2,fps=15', '-pix_fmt', 'yuv420p', '-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '8',
    '-b:v', '1M', '-g', '15', '-f', 'rtp', `rtp://127.0.0.1:${socket.address().port}?pkt_size=1200`,
    // Still pictures, as JPEGs one after the other.
    '-map', '0:v', '-vf', 'fps=1', '-pix_fmt', 'yuvj420p', '-c:v', 'mjpeg', '-f', 'image2pipe', 'pipe:1',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });

  let problem = '';
  let picture;
  const split = pictures((jpeg) => {
    picture = { jpeg, takenAt: new Date() };
  });
  ffmpeg.stdout.on('data', split);
  // The first output line describes the RTP stream. Only errors matter here.
  ffmpeg.stderr.on('data', (text) => {
    problem = `${problem}${text}`.slice(-2000);
  });
  ffmpeg.on('error', (error) => {
    problem = error.code === 'ENOENT' ? 'ffmpeg is not installed. Get it from https://ffmpeg.org/download.html' : error.message;
  });
  ffmpeg.on('close', () => {
    socket.close();
    onEnd(problem.trim() || 'the camera stopped');
  });

  return { picture: () => picture, stop: () => ffmpeg.kill() };
}

const START = Buffer.from([0xff, 0xd8]);
const END = Buffer.from([0xff, 0xd9]);

/** Cuts a stream of JPEGs into pictures. A JPEG starts with FF D8 and ends with FF D9. */
export function pictures(onPicture) {
  let rest = Buffer.alloc(0);
  return (chunk) => {
    rest = Buffer.concat([rest, chunk]);
    for (;;) {
      const start = rest.indexOf(START);
      const end = rest.indexOf(END, start + 2);
      if (start < 0 || end < 0) return;
      onPicture(rest.subarray(start, end + 2));
      rest = rest.subarray(end + 2);
    }
  };
}
