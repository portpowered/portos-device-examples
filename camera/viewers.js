import { MediaStreamTrack, RTCPeerConnection, useVP8 } from 'werift';

const MOST_VIEWERS = 4;

/** Everyone who is watching. Each viewer has their own WebRTC connection, straight from this computer to theirs. */
export class Viewers {
  sessions = new Map();

  constructor({ iceServers, onChange = () => {} }) {
    this.iceServers = iceServers;
    this.onChange = onChange;
  }

  /** Takes a viewer's offer and returns our answer. Both are SDP: text that says what each side can do and how to reach it. */
  async open({ sessionId, offer, sessionDuration = 60 }) {
    if (this.sessions.has(sessionId)) throw new Error('This session is already open');
    if (this.sessions.size >= MOST_VIEWERS) throw new Error(`Only ${MOST_VIEWERS} people can watch at the same time`);

    const peer = new RTCPeerConnection({ iceServers: this.iceServers, codecs: { video: [useVP8()] } });
    const track = new MediaStreamTrack({ kind: 'video' });
    const timer = setTimeout(() => this.close(sessionId), sessionDuration * 1000);
    this.sessions.set(sessionId, { peer, track, timer });
    peer.connectionStateChange.subscribe((state) => {
      if (state === 'connected') this.onChange(this.sessions.size);
      if (state === 'failed' || state === 'closed') this.close(sessionId);
    });

    try {
      peer.addTransceiver(track, { direction: 'sendonly' });
      await peer.setRemoteDescription({ type: 'offer', sdp: offer.value });
      // This also finds every address we can be reached at, because the answer must hold all of them.
      await peer.setLocalDescription(await peer.createAnswer());
      return peer.localDescription.sdp;
    } catch (error) {
      this.close(sessionId);
      throw error;
    }
  }

  close(sessionId) {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    this.sessions.delete(sessionId);
    clearTimeout(session.timer);
    session.peer.close();
    this.onChange(this.sessions.size);
  }

  /** Sends one packet of video to everyone. */
  send(packet) {
    for (const { track } of this.sessions.values()) track.writeRtp(packet);
  }
}
