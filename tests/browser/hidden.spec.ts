/** Playwright makes every tab think that it is seen, so this test starts Chrome by itself and only talks to Roomtalk's page. */
import { chromium, expect, test } from '@playwright/test';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { Room } from '../../src/core/room.ts';
import { chatPage, GOOD, REQUEST } from './extension.ts';

/** Writes its answer frame by frame, and says that it has finished before all of it is drawn, as Grok does. */
const PAGE = chatPage(GOOD)
  .replace("p.textContent += parts.splice(0, step).join('');", "drawn.push(...parts.splice(0, step));")
  .replace('const timer = setInterval', 'const drawn = [], draw = () => { p.textContent += drawn.splice(0, 1).join(\'\'); if (drawn.length || parts.length) requestAnimationFrame(draw); }; draw();\n  const timer = setInterval');

test('test_hidden_tab_draws_its_answer_without_being_seen', async () => {
  test.skip(process.platform !== 'linux', 'needs xvfb');
  const folder = mkdtempSync(join(tmpdir(), 'roomtalk-hidden-'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=pretend', '-keyout', join(folder, 'key'), '-out', join(folder, 'cert')], { stdio: 'ignore' });
  const chats = new Map<string, unknown[]>();
  const server = createServer({ key: readFileSync(join(folder, 'key')), cert: readFileSync(join(folder, 'cert')) }, (request, response) => {
    const at = request.headers.host! + request.url!;
    if (request.url !== '/log') return void response.setHeader('content-type', 'text/html').end(PAGE.replace('/*log*/[]', () => JSON.stringify(chats.get(at) ?? [])));
    let body = '';
    request.on('data', (part) => (body += part)).on('end', () => {
      const { path, messages } = JSON.parse(body) as { path: string; messages: unknown[] };
      chats.set(request.headers.host! + path, [...(chats.get(request.headers.host! + path) ?? []), ...messages]);
      response.end();
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const extension = resolve('dist-pretend');
  const chrome = spawn('xvfb-run', ['-a', chromium.executablePath(), '--no-sandbox', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${folder}`,
    `--host-resolver-rules=MAP * 127.0.0.1:${(server.address() as AddressInfo).port}, EXCLUDE 127.0.0.1`, '--no-proxy-server', '--ignore-certificate-errors',
    `--disable-extensions-except=${extension}`, `--load-extension=${extension}`, 'about:blank'], { detached: true, stdio: 'ignore' });
  try {
    let port = '';
    await expect.poll(() => { try { port = readFileSync(join(folder, 'DevToolsActivePort'), 'utf8').split('\n')[0]!; } catch { /* not yet */ } return port; }, { timeout: 20_000 }).not.toBe('');
    const targets = async (): Promise<{ type: string; url: string; webSocketDebuggerUrl: string }[]> => (await fetch(`http://127.0.0.1:${port}/json`)).json() as never;
    // Chrome makes the ID of the extension from its key.
    const { key } = JSON.parse(readFileSync('src/manifest.json', 'utf8')) as { key: string };
    const extensionId = [...createHash('sha256').update(Buffer.from(key, 'base64')).digest('hex').slice(0, 32)].map((digit) => String.fromCharCode(97 + parseInt(digit, 16))).join('');
    await expect.poll(async () => (await targets()).some(({ url }) => url === `chrome-extension://${extensionId}/background.js`), { timeout: 20_000 }).toBe(true);
    await fetch(`http://127.0.0.1:${port}/json/new?chrome-extension://${extensionId}/page.html`, { method: 'PUT' });
    let address = '';
    await expect.poll(async () => (address = (await targets()).find(({ url }) => url.endsWith('/page.html'))?.webSocketDebuggerUrl ?? '')).not.toBe('');
    const socket = new WebSocket(address);
    await new Promise((done) => socket.addEventListener('open', done));
    let id = 0;
    const evaluate = (expression: string): Promise<unknown> => new Promise((done) => {
      const mine = ++id;
      socket.addEventListener('message', function listen({ data }) {
        const reply = JSON.parse(String(data)) as { id: number; result: { result: { value: unknown } } };
        if (reply.id !== mine) return;
        socket.removeEventListener('message', listen);
        done(reply.result.result.value);
      });
      socket.send(JSON.stringify({ id: mine, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
    });
    await expect.poll(() => evaluate('typeof chrome.runtime?.sendMessage')).toBe('function');
    await evaluate(`chrome.runtime.sendMessage(${JSON.stringify({ order: 'start', request: { ...REQUEST, rounds: 1 } })})`);
    let room: Room | undefined;
    await expect.poll(async () => {
      room = Object.values((await evaluate('chrome.storage.local.get(null)')) as Record<string, Room>).find((item) => item?.steps);
      return room?.status;
    }, { timeout: 60_000 }).toBe('done');
    expect(room!.steps.map(({ answer, refreshed, codeAskedAgain }) => [answer, refreshed ?? 0, codeAskedAgain])).toEqual([
      ['Apple number 1 is best.', 0, false], ['Apple number 2 is best.', 0, false],
    ]);
    socket.close();
  } finally {
    process.kill(-chrome.pid!);
    server.close();
  }
});
