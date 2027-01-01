import { randomUUID } from 'node:crypto';
import { DPoP, OAuthClient, OAuthError, PortOS, RefreshTokenAuth, dpopKeyFromCryptoKeyPair, generateDPoPKey } from '@portpowered/portos';
import { load, save } from './store.js';

// Every device of your own uses this one Port OS plugin. You do not write a plugin.
const DEVICE_PLUGIN = 'port1/systems/zero/plugins/ba3ab3a3-c7ea-4eaa-90a7-4ecd28fe856f';
const SCOPE = 'endpoint:read endpoint:write message:read message:send';

/**
 * Signs the device in to its owner's account and returns `{ portos, auth, deviceId, authLinkId }`.
 * The first run shows a short code for the owner to approve. Later runs use what was saved in `file`.
 */
export async function signIn({ product, name, model, file, api, showCode }) {
  const saved = await load(file);
  const remember = async (changes) => save(file, Object.assign(saved, changes));

  // 1. Register the product once. Every unit you make can ship with the same client id.
  if (!saved.clientId) await remember({ clientId: await registerProduct(api, product) });
  if (!saved.deviceId) await remember({ deviceId: randomUUID() });

  // 2. A device that has signed in before only needs a fresh token.
  if (saved.refreshToken && saved.authLinkId) {
    try {
      const oauth = await oauthClient(api, saved.clientId, await importKey(saved.key));
      const auth = keepSignedIn(oauth, { refreshToken: saved.refreshToken }, api, remember);
      await auth.refresh();
      return { portos: new PortOS({ auth, baseUrl: api }), auth, deviceId: saved.deviceId, authLinkId: saved.authLinkId };
    } catch (error) {
      // The owner removed the device, or it was off for too long. Ask them to approve it again.
      if (!(error instanceof OAuthError) || error.error !== 'invalid_grant') throw error;
    }
  }

  // 3. Show a short code and wait for the owner. Each sign-in gets its own key.
  const key = await generateDPoPKey({ extractable: true });
  const oauth = await oauthClient(api, saved.clientId, key);
  const code = await oauth.startDeviceAuthorization({ scope: SCOPE, resource: api });
  showCode({ url: code.verificationUri, code: code.userCode, link: code.verificationUriComplete });
  const tokens = await oauth.pollDeviceToken(code);
  // The owner can leave out a permission, and without this one the device cannot answer or report.
  if (!tokens.scope?.split(' ').includes('message:send')) {
    throw new Error('This device needs the permission "Control your devices". Start it again, and tick that box when you approve the new code.');
  }
  const auth = keepSignedIn(oauth, tokens, api, remember);
  const portos = new PortOS({ auth, baseUrl: api });

  // 4. Pair the device with the owner's account.
  const paired = await portos.api.plugins.upsertPluginAuthCodeExchange({
    principalId: '~self',
    pluginId: DEVICE_PLUGIN,
    pluginAuthenticationData: { deviceId: saved.deviceId, deviceName: name, model },
    ...(saved.authLinkId && { authLinkId: saved.authLinkId }),
  });
  // Save the sign-in only now, so that a pairing that fails leads to a new code next time.
  await remember({ key: await exportKey(key), refreshToken: tokens.refreshToken, authLinkId: paired.authLinkId });

  // 5. Tokens issued from now on name the pairing, which the device connection needs.
  await auth.refresh();
  return { portos, auth, deviceId: saved.deviceId, authLinkId: paired.authLinkId };
}

async function registerProduct(api, product) {
  const response = await fetch(`${api}/oauth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_name: product,
      token_endpoint_auth_method: 'none', // a device cannot keep a client secret
      grant_types: ['urn:ietf:params:oauth:grant-type:device_code', 'refresh_token'],
      response_types: [],
      scope: SCOPE,
    }),
  });
  if (!response.ok) throw new Error(`Port OS did not register the product: ${response.status} ${await response.text()}`);
  return (await response.json()).client_id;
}

async function oauthClient(api, clientId, key) {
  return OAuthClient.discover({ issuer: api, clientId, dpop: new DPoP({ key }) });
}

function keepSignedIn(oauth, tokens, api, remember) {
  return RefreshTokenAuth.fromTokens(tokens, {
    oauth,
    resource: api,
    // Port OS replaces the refresh token on every use, so save each new one.
    onTokens: ({ refreshToken }) => remember({ refreshToken }),
  });
}

async function exportKey({ keyPair }) {
  return crypto.subtle.exportKey('jwk', keyPair.privateKey);
}

async function importKey({ kty, crv, x, y, d }) {
  const ec = { name: 'ECDSA', namedCurve: 'P-256' };
  return dpopKeyFromCryptoKeyPair({
    privateKey: await crypto.subtle.importKey('jwk', { kty, crv, x, y, d }, ec, true, ['sign']),
    publicKey: await crypto.subtle.importKey('jwk', { kty, crv, x, y }, ec, true, ['verify']),
  });
}
