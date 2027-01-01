/**
 * A pretend kitchen radio. Replace the inside of `apply` with your own hardware.
 * `speaker/volume` is the attribute `volume` of the capability `speaker`.
 */
export class Radio {
  on = false;
  volume = 30;
  muted = false;
  playback = 'STOPPED';

  constructor(onChange = () => {}) {
    this.onChange = onChange;
  }

  /** Does one Port OS command and returns what it changed. */
  apply(command, body = {}) {
    switch (command) {
      case 'turn-on':
        return this.change({ on: true }).power();
      case 'turn-off':
        return this.change({ on: false }).power();
      case 'set-volume':
        return this.change({ volume: percent(body.volume) }).level();
      case 'adjust-volume':
        return this.change({ volume: percent(this.volume + body.volumeDelta) }).level();
      case 'set-mute':
        return this.change({ muted: body.mute }).mute();
      case 'play':
        return this.change({ playback: 'PLAYING' }).player();
      case 'pause':
        return this.change({ playback: 'PAUSED' }).player();
      case 'stop':
        return this.change({ playback: 'STOPPED' }).player();
      default:
        throw new Error(`This radio cannot do ${command}`);
    }
  }

  change(next) {
    Object.assign(this, next);
    this.onChange(this);
    return this;
  }

  power() {
    return { power: { value: this.on ? 'ON' : 'OFF' } };
  }

  level() {
    return { 'speaker/volume': { value: this.volume } };
  }

  mute() {
    return { 'speaker/muted': { value: this.muted } };
  }

  player() {
    return { 'media-player/playback-state': { value: this.playback } };
  }

  state() {
    return { ...this.power(), ...this.level(), ...this.mute(), ...this.player() };
  }

  toString() {
    return `${this.on ? 'ON ' : 'OFF'} ${this.playback.toLowerCase()} volume ${this.volume}${this.muted ? ' (muted)' : ''}`;
  }
}

const percent = (value) => Math.min(100, Math.max(0, value));
