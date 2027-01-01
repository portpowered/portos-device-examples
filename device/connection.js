const PING_EVERY = 30_000;
const LONGEST_WAIT = 30_000;

/**
 * Keeps one WebSocket open to Port OS and hands each command to `onCommand`.
 * It reconnects with a fresh token whenever the connection ends. Call the returned function to stop.
 * `onReplaced` runs when another copy of this device took over, because then this one stays disconnected.
 */
export function keepConnected({ gateway, authLinkId, auth, onCommand, onStatus = () => {}, onReplaced = () => {} }) {
  let socket;
  let timer;
  let failures = 0;
  let stopped = false;

  const again = (reason) => {
    if (stopped) return;
    const wait = Math.min(1000 * 2 ** failures++, LONGEST_WAIT);
    onStatus(`disconnected (${reason}), trying again in ${wait / 1000} s`);
    timer = setTimeout(open, wait);
  };

  async function open() {
    let token;
    try {
      token = await auth.getToken();
    } catch (error) {
      return again(error.message);
    }
    if (stopped) return;
    socket = new WebSocket(`${gateway}/devices/${encodeURIComponent(authLinkId)}`, { headers: { Authorization: `Bearer ${token}` } });
    let ping;
    socket.addEventListener('open', () => {
      onStatus('connected');
      ping = setInterval(() => socket.send('ping'), PING_EVERY);
    });
    socket.addEventListener('message', ({ data }) => {
      failures = 0; // Port OS accepted the connection
      if (data !== 'pong') onCommand(JSON.parse(data));
    });
    socket.addEventListener('close', ({ code, reason }) => {
      clearInterval(ping);
      // 4401 and 4403 mean the token was refused, so get a new one before trying again.
      if (code === 4401 || code === 4403) auth.invalidate(token);
      if (code === 4409) {
        stopped = true;
        onStatus('another copy of this device connected, so this one stopped');
        onReplaced();
        return;
      }
      again(reason || `code ${code}`);
    });
  }

  open();
  return () => {
    stopped = true;
    clearTimeout(timer);
    socket?.close();
  };
}
