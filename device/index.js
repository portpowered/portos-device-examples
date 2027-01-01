import { keepConnected } from './connection.js';
import { signIn } from './sign-in.js';

const INTERFACES = 'port1/systems/zero/capability-interfaces/';

/**
 * Connects a device to Port OS.
 *
 * - `parts`: what the device has, such as `[{ id: 'light', name: 'Desk light', type: 'LIGHT', can: ['power'] }]`.
 *   A capability with settings is an object: `{ name: 'media-player', configuration: { supportsPlayURI: true } }`.
 * - `onCommand(part, name, body)`: do the work, then return what the command changed, such as `{ power: { value: 'ON' } }`
 *   or `{ 'speaker/volume': { value: 40 } }`. Return only the interface the command belongs to. If something else changed too, call `report` for it.
 *   For a command that asks for data, return `new Reply('snapshot/get-snapshot-response', body)` instead.
 *
 * Returns `{ report, stop }`. Call `report(part, state)` when something changes on the device itself.
 */
export async function connectDevice({
  product, name, model, parts, onCommand, showCode = printCode, onStatus = console.log, onReplaced,
  file = '.portos/device.json',
  api = process.env.PORTOS_API ?? 'https://api.portoperatingsystem.com',
  gateway = process.env.PORTOS_GATEWAY ?? 'wss://devices.portoperatingsystem.com',
}) {
  const { portos, auth, deviceId, authLinkId } = await signIn({ product, name, model, file, api, showCode });
  const send = (message) => portos.api.messages.sendMessage(message);

  // Tell Port OS what this device has and what each part can do.
  await send({
    header: header('route-discovery', 'route-discovery-report'),
    target: { type: 'ROUTE', value: deviceId },
    payload: { routes: parts.map(route) },
  });

  const report = (part, state) => send(stateMessage(part, state));

  const answer = async ({ header: command, body, context }) => {
    const part = context.deviceId;
    let reply;
    try {
      const result = await onCommand(part, command.name, body);
      reply = result instanceof Reply ? result.message(part) : stateMessage(part, result);
    } catch (error) {
      reply = errorMessage(part, error);
    }
    // Port OS waits up to 10 seconds for this answer, or 35 for a video offer. The command's id says which command it answers.
    await send({ ...reply, context: { correlationToken: command.id } });
  };

  const stop = keepConnected({
    gateway, authLinkId, auth, onStatus, onReplaced,
    onCommand: (command) => answer(command).catch((error) => onStatus(`could not answer ${command.header.name}: ${error.message}`)),
  });
  return { report, stop };
}

/** The answer to a command that asks for data. `name` is `capability/message`, and `body` is what that message holds. */
export class Reply {
  constructor(name, body) {
    this.name = name;
    this.body = body;
  }

  message(part) {
    return { header: header(...this.name.split('/')), target: { type: 'ROUTE', value: part }, payload: this.body };
  }
}

function header(interfaceName, name) {
  return { namespace: INTERFACES + interfaceName, name, version: '1.0' };
}

function route({ id, name, type, can }) {
  return {
    associatedPluginRouteId: id,
    externalId: id,
    name: { type: 'PLAIN', value: name },
    pluginProfileId: 'device',
    ontologicalTypes: [type],
    // `connectivity` lets Port OS show whether the device is online.
    interfaces: [...can, 'connectivity'].map((it) => {
      const { name: capability, configuration } = typeof it === 'string' ? { name: it } : it;
      return { name: INTERFACES + capability, version: '1.0', configuration };
    }),
  };
}

/**
 * `state` maps an attribute to its value, such as `{ power: { value: 'ON' }, 'speaker/volume': { value: 40 } }`.
 * Write `capability/attribute`, or one word when both have the same name.
 */
export function stateMessage(part, state) {
  const sampledAt = new Date().toISOString();
  const attributes = Object.entries(state).map(([key, value]) => {
    const [capability, name = capability] = key.split('/');
    return { namespace: INTERFACES + capability, name, version: '1.0', sampledAt, value };
  });
  return {
    header: header('control-routes-provider', 'attribute-report'),
    target: { type: 'ROUTE', value: part },
    payload: { items: [{ associatedPluginRouteId: part, attributes }] },
  };
}

function errorMessage(part, error) {
  return {
    header: header('control-routes-provider', 'error-dispatch'),
    target: { type: 'ROUTE', value: part },
    payload: { error: { type: 'PROVIDER_SERVICE_UNAVAILABLE', family: 'PROVIDER_UNAVAILABLE', code: 'DEVICE_ERROR', message: error.message } },
  };
}

function printCode({ link, code }) {
  console.log(`\nTo add this device, open ${link}\nCheck that the page shows the code ${code}, and tick "Control your devices".\n`);
}
