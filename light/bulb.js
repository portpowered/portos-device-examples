/** A pretend bulb. Replace the inside of `apply` with your own hardware. */
export class Bulb {
  on = false;
  brightness = 100;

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
      case 'set-brightness':
        return this.change({ brightness: percent(body.brightness) }).level();
      case 'adjust-brightness':
        return this.change({ brightness: percent(this.brightness + body.brightnessDelta) }).level();
      default:
        throw new Error(`This light cannot do ${command}`);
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
    return { brightness: { value: this.brightness } };
  }

  state() {
    return { ...this.power(), ...this.level() };
  }

  toString() {
    const lit = this.on ? Math.round(this.brightness / 5) : 0;
    return `${this.on ? 'ON ' : 'OFF'} [${'#'.repeat(lit).padEnd(20, '.')}] ${this.brightness}%`;
  }
}

const percent = (value) => Math.min(100, Math.max(0, value));
