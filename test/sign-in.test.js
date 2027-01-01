import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { signIn } from '../device/sign-in.js';

test('an approval without "Control your devices" stops with a clear message, and the next run asks for a new code', async (t) => {
  const asked = [];
  const server = createServer((request, response) => {
    asked.push(request.url);
    const api = `http://127.0.0.1:${server.address().port}`;
    const answers = {
      '/oauth/register': { client_id: 'client-1' },
      '/.well-known/oauth-authorization-server': {
        issuer: api, token_endpoint: `${api}/auth/token`, device_authorization_endpoint: `${api}/auth/device-authorization`,
      },
      '/auth/device-authorization': {
        device_code: 'secret', user_code: 'ABCD-EFGH', verification_uri: `${api}/verify`, expires_in: 60, interval: 0,
      },
      '/auth/token': { access_token: 'a', refresh_token: 'r', token_type: 'Bearer', expires_in: 60, scope: 'endpoint:read message:read' },
    };
    response.writeHead(request.url in answers ? 200 : 404, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify(answers[request.url] ?? {}));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const folder = await mkdtemp(path.join(tmpdir(), 'portos-device-'));
  t.after(async () => {
    server.closeAllConnections();
    server.close();
    await rm(folder, { recursive: true });
  });
  const file = path.join(folder, 'light.json');
  const api = `http://127.0.0.1:${server.address().port}`;

  let codes = 0;
  for (const run of [1, 2]) {
    await assert.rejects(signIn({ product: 'Test light', name: 'Light', file, api, showCode() { codes++; } }), /tick that box/);
    assert.equal(codes, run, 'every run shows a new code');
  }
  assert.equal(JSON.parse(await readFile(file, 'utf8')).refreshToken, undefined);
  assert.ok(!asked.includes('/plugin-auth-code-exchanges'), 'the device must not pair without the permission');
});
