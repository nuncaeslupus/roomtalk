/** Playwright cannot load an extension in Firefox, so these tests drive the real Firefox with its own geckodriver. */
import { spawn, spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { manifestFor } from '../../scripts/manifest.mjs';
import { readFileSync } from 'node:fs';

const which = (name: string): string | undefined => spawnSync('which', [name], { encoding: 'utf8' }).stdout.trim() || undefined;
const FIREFOX = process.env.FIREFOX_BIN ?? which('firefox');
const DRIVER = process.env.GECKODRIVER ?? (process.env.GECKOWEBDRIVER && join(process.env.GECKOWEBDRIVER, 'geckodriver')) ?? which('geckodriver');
export const hasFirefox = Boolean(FIREFOX && DRIVER);

const HOME_ID = '11111111-2222-4333-8444-555555555555';
export const HOME = `moz-extension://${HOME_ID}/page.html`;
const manifest = manifestFor(JSON.parse(readFileSync('src/manifest.json', 'utf8')) as Record<string, unknown>, 'firefox') as {
  browser_specific_settings: { gecko: { id: string } };
};
export const ADDON_ID = manifest.browser_specific_settings.gecko.id;

export interface Firefox {
  call: <T>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: object) => Promise<T>;
  /** Runs the body of an async function in the page that is in front. */
  run: <T>(body: string, ...values: unknown[]) => Promise<T>;
  click: (selector: string) => Promise<void>;
  close: () => Promise<void>;
}

/** Opens Roomtalk's page in Firefox. Every address goes to the server at `port`. */
export async function openFirefox(port: number, prefs: Record<string, unknown> = {}): Promise<Firefox> {
  const driver = spawn(DRIVER!, ['--port', '0', '--allow-system-access', '--binary', FIREFOX!], { stdio: ['ignore', 'pipe', 'ignore'], detached: true });
  const base = await new Promise<string>((done, fail) => {
    driver.stdout.on('data', (text) => {
      const at = /Listening on ([\d.:]+)/.exec(String(text))?.[1];
      if (at) done(`http://${at}`);
    });
    driver.on('exit', () => fail(new Error('geckodriver did not start')));
  });
  const ask = async <T>(method: string, path: string, body?: object): Promise<T> => {
    const answer = await fetch(base + path, { method, ...(method === 'POST' && { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) }) });
    const { value } = (await answer.json()) as { value: T & { error?: string; message?: string } };
    if (!answer.ok) throw new Error(`${value.error}: ${value.message}`);
    return value;
  };
  const stop = (): void => void process.kill(-driver.pid!);
  try {
    const { sessionId } = await ask<{ sessionId: string }>('POST', '/session', {
      capabilities: { alwaysMatch: { acceptInsecureCerts: true, 'moz:firefoxOptions': {
        args: ['-headless'],
        prefs: {
          'network.proxy.type': 0, 'network.dns.forceResolve': '127.0.0.1', 'network.socket.forcePort': `443=${port}`,
          'network.stricttransportsecurity.preloadlist': false, 'security.cert_pinning.enforcement_level': 0,
          'extensions.webextensions.uuids': JSON.stringify({ [ADDON_ID]: HOME_ID }), ...prefs,
        },
      } } },
    });
    const call: Firefox['call'] = (method, path, body) => ask(method, `/session/${sessionId}${path}`, body);
    const run: Firefox['run'] = (body, ...values) =>
      call('POST', '/execute/sync', { script: `const { chrome } = window.wrappedJSObject ?? window; return (async (...values) => { ${body} })(...arguments);`, args: values });
    await call('POST', '/moz/addon/install', { path: resolve('dist-firefox-pretend'), temporary: true });
    // Firefox does not let a test navigate to a page of an extension, so the browser itself opens it, as our button does.
    const before = await call<string[]>('GET', '/window/handles');
    await call('POST', '/moz/context', { context: 'chrome' });
    await call('POST', '/execute/sync', { script: 'gBrowser.selectedTab = gBrowser.addTrustedTab(arguments[0]);', args: [HOME] });
    await call('POST', '/moz/context', { context: 'content' });
    const handle = (await call<string[]>('GET', '/window/handles')).find((item) => !before.includes(item));
    await call('POST', '/window', { handle });
    for (const end = Date.now() + 10_000; !(await run<boolean>('return Boolean(chrome?.runtime) && document.readyState === "complete"'));) {
      if (Date.now() > end) throw new Error('the page of Roomtalk did not open');
    }
    return {
      call, run,
      click: async (selector) => {
        const element = Object.values(await call<Record<string, string>>('POST', '/element', { using: 'css selector', value: selector }))[0];
        await call('POST', `/element/${element}/click`);
      },
      close: async () => {
        await call('DELETE', '').catch(() => {});
        stop();
      },
    };
  } catch (error) {
    stop();
    throw error;
  }
}
