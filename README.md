# Port OS device examples

Connect your own device to [Port OS](https://portoperatingsystem.com), so that apps and AI assistants can control it.
You do not write a plugin or run a server. Your device opens one WebSocket to Port OS and answers the commands it gets.

The [light tutorial](https://portoperatingsystem.com/docs/guides/how-to-build-a-smart-light/) walks through this code step by step.
The [device guide](https://portoperatingsystem.com/docs/guides/how-to-connect-your-own-device/) lists every message, limit and error.

| Example | What it shows |
| --- | --- |
| [`light/`](light/) | A light in your terminal: on, off, brightness, and its own switch |
| [`radio/`](radio/) | A radio: on, off, volume, mute, play and pause. Start here for anything that is not a light |

## Try the light

You need Node.js 22 or later and a Port OS account.

```sh
npm install
npm run light
```

1. The program prints a web address and a short code. Open the address, tick **Control your devices** and choose **Allow**.
2. The light appears in Port OS as **Desk light**. Turn it on or change its brightness from the website, an app or an assistant.
3. Press Enter in the terminal. That is the light's own switch, and Port OS shows the change.

The next time you run it, it signs in by itself. Run `npm run radio` to try the radio the same way.

## Make your own

Copy the `light` or `radio` folder. Give your copy its own `product` name and its own `file`, which holds its sign-in.
`connectDevice` does the rest:

```js
const device = await connectDevice({
  product: 'Example light', // what you make
  name: 'Desk light', // what this one is called
  file: '.portos/light.json', // where its sign-in is kept
  parts: [{ id: 'light', name: 'Desk light', type: 'LIGHT', can: ['power', 'brightness'] }],
  onCommand: (part, command, body) => bulb.apply(command, body),
});
await device.report('light', { power: { value: 'ON' } }); // something changed on the device itself
```

- `onCommand` does the work and returns what the command changed: `{ power: { value: 'ON' } }` for `turn-on`. Return only
  the capability the command belongs to, and use `report` if something else changed too.
- Name what changed as `capability/attribute`, such as `{ 'speaker/volume': { value: 40 } }`. When both have the same name, write
  it once: `power`.
- Port OS waits up to 10 seconds for the answer. If `onCommand` throws, the app that sent the command gets an error.

## How it works

Everything is in [`device/`](device/), about 250 lines you can read in one sitting.

| Step | Call | File |
| --- | --- | --- |
| Register the product, once | `POST /oauth/register` | `sign-in.js` |
| Show a short code and wait for the owner | `POST /auth/device-authorization`, `POST /auth/token` | `sign-in.js` |
| Pair the device with the owner's account | `POST /plugin-auth-code-exchanges` | `sign-in.js` |
| Say what the device has and can do | `POST /messages` | `index.js` |
| Get commands | WebSocket to `devices.portoperatingsystem.com` | `connection.js` |
| Answer commands and report changes | `POST /messages` | `index.js` |

The device keeps its key and refresh token in `.portos/`. Treat that folder like a password. Delete it to add the device again.

If you make many devices, register the product once and ship its client id in all of them.

## Test it

```sh
npm test                                               # the devices alone, no account needed
PORTOS_ACCESS_TOKEN=<your token> npm run test:live     # runs the light and controls it the way an app would
```

## License

Apache 2.0. See [LICENSE](LICENSE).
