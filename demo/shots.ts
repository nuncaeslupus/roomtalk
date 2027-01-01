// Photographs the real page for the video, with sample texts: pnpm build && node demo/shots.ts [language] [stills]
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { ROOM_TEXTS, roomLanguageOf } from '../src/core/languages/index.ts';
import type { Room } from '../src/core/room.ts';
import { compared, comparing, discussed, discussing, QUESTION, researched, say, speak } from '../scripts/sample-rooms.ts';

// The same tag as in the `locales` of the board: es, pt-BR...
const language = roomLanguageOf(process.argv[2] === 'stills' ? 'en' : process.argv[2] ?? 'en');
if (!language) throw new Error(`Roomtalk does not speak ${process.argv[2]}`);
speak(language);
const pageLanguage = language === 'pt' ? 'pt_PT' : language.replace('-', '_');
const out = `demo/assets/${language}`;
mkdirSync(out, { recursive: true });
copyFileSync('src/icons/logo.svg', 'demo/assets/logo.svg');
const extension = resolve('dist');
const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'roomtalk-')), {
  channel: 'chromium', locale: 'en-US', viewport: { width: 1280, height: 1500 }, deviceScaleFactor: 2, reducedMotion: 'reduce',
  args: ['--lang=en-US', '--proxy-server=http://127.0.0.1:9', `--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
});
const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
const page = await context.newPage();
const home = `chrome-extension://${new URL(worker.url()).host}/page.html`;
/** Only the cards, on nothing: the video has its own ground. */
const shoot = async (name: string, selector: string) => {
  await page.addStyleTag({ content: 'html, body, main { background: none !important; } #side { visibility: hidden; } .card { box-shadow: none !important; } :focus-visible { outline: none !important; } * { caret-color: transparent; }' });
  await page.locator(selector).screenshot({ path: `${out}/${name}.png`, omitBackground: true });
};

// The form, as someone fills it. Where each thing is goes to a file, for the pointer of the video.
// The box about the terms is only for the first time.
await page.goto(home);
await page.evaluate((pageLanguage) => chrome.storage.local.set({ termsAccepted: true, pageLanguage }), pageLanguage);
await page.reload();
await page.waitForTimeout(800);
const form = '#new-room > .card';
const boxes: Record<string, number[]> = {};
const find = async (name: string, selector: string) => {
  const [card, target] = [await page.locator(form).boundingBox(), await page.locator(selector).first().boundingBox()];
  boxes[name] = [target!.x - card!.x, target!.y - card!.y, target!.width, target!.height].map(Math.round);
};
for (const id of ['chatgpt', 'gemini', 'claude', 'deepseek', 'mistral', 'grok']) await page.locator(`#chatbots [value=${id}]`).setChecked(id === 'chatgpt' || id === 'gemini');
await page.selectOption('[name=evaluator]', 'gemini');
await shoot('form-empty', form);
await page.fill('[name=question]', say(QUESTION));
const typed = await page.locator('[name=question]').evaluate((field, text) => {
  const pen = document.createElement('canvas').getContext('2d')!;
  pen.font = getComputedStyle(field).font;
  return pen.measureText(text).width;
}, say(QUESTION));
await shoot('form-asked', form);
await page.check('#chatbots [value=claude]');
await shoot('form-claude', form);
for (const [name, selector] of [['card', form], ['question', '[name=question]'], ['compare', '.tools .compare'], ['claude', '#chatbots [value=claude]'], ['start', '#new-room .end button']] as const) await find(name, selector);

const show = async (name: string, room: Room, selector = '#steps') => {
  // Written once the page is open, so that Roomtalk does not go on with a room that is not real.
  await page.goto(home);
  await page.evaluate(async ([one, pageLanguage]) => { await chrome.storage.local.clear(); await chrome.storage.local.set({ [`room:${one.id}`]: one, pageLanguage }); }, [room, pageLanguage] as const);
  await page.goto(`${home}#room-${room.id}`);
  await page.waitForTimeout(1000);
  await shoot(name, selector);
};
// One room and its past. The letters of the answers are drawn by lot, and the board needs always the same.
let done = compared();
while (done.steps.at(-1)!.authors!.join() !== 'chatgpt,gemini,claude') done = compared();
for (const answers of [0, 1, 2, 3]) await show(`compare-${answers}`, comparing(done, answers));
await show('compare-done', done);
const talk = discussed();
for (const messages of [1, 2, 3]) await show(`discuss-${messages}`, discussing(talk, messages));
await show('discuss-done', talk);
// Wider, for the whole map. Its balls take 2.4 seconds to cross a line: that is the film, which then starts again.
await page.setViewportSize({ width: 1560, height: 1500 });
await page.emulateMedia({ reducedMotion: 'no-preference' });
const LOOP = 2.4, RATE = 30;
// The films take most of the time: `node demo/shots.ts es stills` leaves the last ones as they are.
for (const finished of process.argv.includes('stills') ? [] : [0, 1, 3]) {
  await show(`map-${finished}`, researched(finished), '#map-box');
  const map = (await page.locator('#map-box').boundingBox())!;
  const rows = await page.locator('#map > li').evaluateAll((items) => items.map((item) => { const { top, bottom } = item.getBoundingClientRect(); return [top, bottom]; }));
  const top = Math.floor(rows[1]![0]!) - 4, height = 2 * Math.ceil((rows[2]![1]! + 4 - top) / 2);
  const frames = mkdtempSync(join(tmpdir(), 'map-'));
  for (let frame = 0; frame < LOOP * RATE; frame += 1) {
    await page.evaluate(([now, loop]) => {
      for (const svg of document.querySelectorAll<SVGSVGElement>('#map svg')) { svg.pauseAnimations(); svg.setCurrentTime(10 * loop! + now!); }
      // The marks that beat, at a pace that fits in the film.
      for (const one of document.getAnimations()) { one.pause(); one.currentTime = (now! / (loop! / 2)) * Number(one.effect!.getComputedTiming().duration); }
    }, [frame / RATE, LOOP]);
    await page.screenshot({ path: join(frames, `${String(frame).padStart(3, '0')}.png`), clip: { x: map.x, y: top, width: map.width, height } });
  }
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(RATE), '-i', join(frames, '%03d.png'), '-c:v', 'libx264', '-crf', '12', '-pix_fmt', 'yuv420p', `${out}/map-${finished}.mp4`]);
}

// Narrower, for larger letters.
await page.setViewportSize({ width: 1040, height: 1500 });
await show('report-room', researched(), '#room-question');
await page.locator('#tabs > *').last().click();
const { report } = ROOM_TEXTS[language];
let kept = 0;
for (const [name, part] of [['report', say('How long it takes')], ['kept', report['Adopted Rules']], ['discarded', report['Discarded Alternatives']], ['sources', report.References]] as const) {
  await page.locator('#topics button', { hasText: part }).first().click();
  await page.waitForTimeout(300);
  await shoot(name, '#steps');
  // The video shows this one from its first rule on.
  if (name === 'kept') kept = await page.locator('#steps').evaluate((steps) => {
    const { bottom, width } = steps.getBoundingClientRect();
    return (bottom - steps.querySelector('.rt-rule')!.getBoundingClientRect().top + 10) / width;
  });
}

// What the board needs to know of these pictures, which changes with the language: how tall each one is, and where the pointer goes.
const places: Record<string, number> = {};
const tall = (file: string, width: number): number => {
  const [w, h] = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', `${out}/${file}`], { encoding: 'utf8' }).split(',').map(Number);
  return Math.round((width * h!) / w!);
};
for (const [width, names] of [[1100, ['compare-0', 'compare-1', 'compare-2', 'discuss-1', 'discuss-2', 'discuss-3']], [1160, ['map-0', 'map-1', 'map-3']], [860, ['report', 'discarded', 'sources']]] as const)
  for (const name of names) places[`height.${name.replace('-', '_')}`] = tall(`${name}.${width === 1160 ? 'mp4' : 'png'}`, width);
places['height.kept'] = Math.min(560, Math.round(860 * kept));
places['discuss.up'] = Math.min(116, 690 - places['height.discuss_3']!);
// The form is 880 wide at 360, 116, and goes up until its end is seen.
const scale = 880 / boxes.card![2]!;
places['form.height'] = tall('form-empty.png', 880);
places['form.up'] = 700 - places['form.height'];
places['form.typed'] = Math.round(typed * scale) + 30;
places['form.typed_end'] = 402 + places['form.typed'];
const at = (name: string, x: number, y: number, up = 116): [number, number] => [Math.round(360 + scale * boxes[name]![0]! + x), Math.round(up + scale * boxes[name]![1]! + y)];
[places['form.compare_x'], places['form.compare_y']] = at('compare', 192, 88);
[, places['form.claude_y']] = at('claude', 12, 12, places['form.up']);
[places['form.start_x'], places['form.start_y']] = at('start', 56, 28, places['form.up']);
writeFileSync(`${out}/places.json`, `${JSON.stringify(places, null, 2)}\n`);
await context.close();
