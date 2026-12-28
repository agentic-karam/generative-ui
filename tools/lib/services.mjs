// The local stack from docker compose, in one place for the doctor and the session-start hook.
// Ports match docker-compose.yml and apps/api/src/config.ts; ZUESLY_API_PORT / ZUESLY_WEB_PORT override the app ports.
import { connect } from 'node:net';

const port = (name, fallback) => Number(process.env[name]) || fallback;

export const SERVICES = [
  { name: 'postgres', tcp: 5544 },
  { name: 'redis', tcp: 6390 },
  { name: 'api', tcp: port('ZUESLY_API_PORT', 4210), http: '/healthz' },
  { name: 'web', tcp: port('ZUESLY_WEB_PORT', 3210), http: '/' },
];

export function checkTcp(tcpPort, timeoutMs, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const socket = connect({ port: tcpPort, host, timeout: timeoutMs });
    const done = (reason) => {
      socket.destroy();
      resolve(reason);
    };

    socket.once('connect', () => done());
    socket.once('timeout', () => done('timed out'));
    socket.once('error', (error) => done(error.code ?? error.message));
  });
}

async function checkHttp(url, timeoutMs) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), redirect: 'manual' });

    return response.status < 500 ? undefined : `HTTP ${response.status}`;
  } catch (error) {
    return error.cause?.code ?? error.name;
  }
}

/**
 * `down` means nothing listens (the port is free); `blocked` means something else holds the port.
 * @returns {Promise<{name: string, port: number, state: 'up' | 'down' | 'blocked', reason?: string}[]>}
 */
export function checkServices(services = SERVICES, timeoutMs = 1500) {
  return Promise.all(
    services.map(async ({ name, tcp, http }) => {
      const refused = await checkTcp(tcp, timeoutMs);

      if (refused) return { name, port: tcp, state: 'down', reason: refused };
      if (!http) return { name, port: tcp, state: 'up' };

      const unhealthy = await checkHttp(`http://127.0.0.1:${tcp}${http}`, timeoutMs);

      return unhealthy ? { name, port: tcp, state: 'blocked', reason: unhealthy } : { name, port: tcp, state: 'up' };
    }),
  );
}
