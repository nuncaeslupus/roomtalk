/** A server that takes the place of every site, for the tests that need a browser that Playwright does not drive. */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServer } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** `other` answers first, and returns true when it did. */
export async function serveSites(
  page: string, other: (request: IncomingMessage, response: ServerResponse) => boolean = () => false,
): Promise<{ port: number; close: () => void }> {
  const folder = mkdtempSync(join(tmpdir(), 'roomtalk-sites-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=pretend', '-keyout', join(folder, 'key'), '-out', join(folder, 'cert')], { stdio: 'ignore' });
  const chats = new Map<string, unknown[]>();
  const server = createServer({ key: readFileSync(join(folder, 'key')), cert: readFileSync(join(folder, 'cert')) }, (request, response) => {
    if (other(request, response)) return;
    const at = request.headers.host! + request.url!;
    if (request.url !== '/log') return void response.setHeader('content-type', 'text/html').end(page.replace('/*log*/[]', () => JSON.stringify(chats.get(at) ?? [])));
    let body = '';
    request.on('data', (part) => (body += part)).on('end', () => {
      const { path, messages } = JSON.parse(body) as { path: string; messages: unknown[] };
      chats.set(request.headers.host! + path, [...(chats.get(request.headers.host! + path) ?? []), ...messages]);
      response.end();
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  return { port: (server.address() as AddressInfo).port, close: () => void server.close() };
}
