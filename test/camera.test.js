import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RTCPeerConnection, useVP8 } from 'werift';
import { pictures } from '../camera/source.js';
import { Viewers } from '../camera/viewers.js';
import { Reply } from '../device/index.js';

test('cuts a stream of JPEGs into pictures, wherever the chunks end', () => {
  const found = [];
  const split = pictures((jpeg) => found.push(jpeg.toString('hex')));
  for (const byte of Buffer.from('ffd801ffd9ffd80203ffd9ffd8', 'hex')) split(Buffer.from([byte]));
  assert.deepEqual(found, ['ffd801ffd9', 'ffd80203ffd9']);
});

test('a viewer gets video until the session is closed', async () => {
  const viewers = new Viewers({ iceServers: [] });
  const viewer = new RTCPeerConnection({ iceServers: [], codecs: { video: [useVP8()] } });
  const received = new Promise((resolve) => viewer.onTrack.subscribe((track) => track.onReceiveRtp.subscribe(resolve)));
  viewer.addTransceiver('video', { direction: 'recvonly' });
  await viewer.setLocalDescription(await viewer.createOffer());

  const request = { sessionId: 'one', offer: { format: 'SDP', value: viewer.localDescription.sdp } };
  await viewer.setRemoteDescription({ type: 'answer', sdp: await viewers.open(request) });
  await assert.rejects(viewers.open(request), /already open/);

  // One RTP packet: version 2, payload type 96, then four bytes of video.
  const packet = Buffer.from('806000010000000100000001deadbeef', 'hex');
  const sending = setInterval(() => viewers.send(packet), 20);
  assert.equal((await received).payload.toString('hex'), 'deadbeef');
  clearInterval(sending);

  viewers.close('one');
  assert.equal(viewers.sessions.size, 0);
  await viewer.close();
});

test('a reply names the capability and the message', () => {
  const { header, target, payload } = new Reply('snapshot/get-snapshot-response', { a: 1 }).message('camera');
  assert.equal(`${header.namespace.split('/').at(-1)}/${header.name}`, 'snapshot/get-snapshot-response');
  assert.deepEqual([target, payload], [{ type: 'ROUTE', value: 'camera' }, { a: 1 }]);
});
