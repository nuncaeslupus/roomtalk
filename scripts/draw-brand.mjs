// Draws the logo, the icons of the extension and the picture of the README: node scripts/draw-brand.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const INK = '#16241f', SIDE = '#16352b', PAPER = '#fbf6ea', YELLOW = '#ffc94a', BUTTER = '#fff1c4', EDGE = '#7fa594', DIM = '#b9d2c6';
const ORANGE = '#e8855c', BLUE = '#7b93ff', TEAL = '#35b58a';

/** A speech bubble of radius 44; `side` -1 puts its tail on the right. */
const bubble = ([x, y, size], side, look) =>
  `<path transform="translate(${x} ${y}) scale(${size * side} ${size})" d="M0-44a44 44 0 1 1 0 88c-8 0-16-2-23-6.5L-40 45q-3 1-2-2l5-19A44 44 0 0 1 0-44Z" ${look}/>`;
const face = ([x, y, size, eye = 7], talks) => {
  const eyes = [-12, 12].map((at) => `<ellipse cx="${at}" cy="-6" rx="${eye}" ry="${eye * 1.15}"/>`).join('');
  const mouth = talks
    ? '<path d="M-11 9.5q11 3 22 0q2.5-.5 2 2a13 13 0 0 1-26 0q-.5-2.5 2-2Z"/>'
    : `<path d="M-12 11q12 11 24 0" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/>`;
  return `<g transform="translate(${x} ${y}) scale(${size})" fill="${INK}">${eyes}${mouth}</g>`;
};
/** One talks and the other, in front, listens. The gap between them is a hole, so any background shows. */
const pair = (size, back, front, backFace, frontFace, gap) =>
  `<mask id="gap" maskUnits="userSpaceOnUse" x="0" y="0" width="${size}" height="${size}"><path fill="#fff" d="M0 0h${size}v${size}H0z"/>${bubble(front, -1, `stroke="#000" stroke-width="${gap}"`)}</mask>`
  + `<g mask="url(#gap)">${bubble(back, 1, `fill="${ORANGE}"`)}${backFace}</g>${bubble(front, -1, `fill="${BLUE}"`)}${frontFace}`;
const svg = (box, inside) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${inside}</svg>\n`;

const drawing = pair(156, [48, 47, 1], [108, 47, 1], face([35, 46, 1], true), face([104, 46, 1], false), 8);
const wide = svg('0 -2 156 100', drawing);
// The icons are the same drawing in a square. Small ones have larger eyes, and at 16 only eyes, on whole pixels.
const square = svg('0 -30 156 156', drawing);
const small = svg('0 -30 156 156', pair(156, [48, 47, 1], [108, 47, 1], face([33, 46, 1, 9], true), face([104, 46, 1, 9], false), 10));
const eyes = (...places) => `<path fill="${INK}" d="${places.map(([x, y, width]) => `M${x} ${y}h${width}v3h-${width}z`).join('')}"/>`;
const tiny = svg('0 0 16 16', pair(16, [4.8, 8, 0.109], [11.2, 8, 0.109], eyes([1, 6, 1], [4, 6, 1]), eyes([9, 6, 1], [12, 6, 1]), 12));

const uri = (type, data) => `data:${type};base64,${Buffer.from(data).toString('base64')}`;
const picture = (drawing) => uri('image/svg+xml', drawing);
const font = (name, file) =>
  `@font-face{font-family:${name};font-weight:200 900;src:url(${uri('font/woff2', readFileSync(`node_modules/@fontsource-variable/${file}/files/${file}-latin-wght-normal.woff2`))})}`;

const bot = (color, talks = false) => `<img class="bot" src="${picture(svg('0 0 92 94', bubble([46, 46, 1], 1, `fill="${color}"`) + face([46, 45, 1.1], talks)))}">`;
const lines = (...widths) => widths.map((width) => `<i style="width:${width}%"></i>`).join('');
const answer = (letter, color, ...widths) => `<div class="answer"><div>${bot(color)}<b style="background:${color}">${letter}</b></div>${lines(...widths)}</div>`;
const chosen = (name, color) => `<div class="chosen"><b>✓</b>${bot(color)}${name}</div>`;
const mode = (name, about, now = '') => `<div class="mode ${now}"><b></b><strong>${name}</strong><span>${about}</span></div>`;
const chip = (name, about) => `<div class="chip"><b>${name}</b>${about}</div>`;
const arrow = '<svg class="arrow" viewBox="0 0 52 14"><path d="M0 7h46" stroke-dasharray="6 4"/><path d="M41 1l8 6-8 6"/></svg>';

/** The sheet of a technical drawing, as in the other projects of the same author: border, marks and grid. */
const mark = (x, y) => `<g stroke="${ORANGE}" fill="none"><circle cx="${x}" cy="${y}" r="7"/><path d="M${x - 11} ${y}h22M${x} ${y - 11}v22"/></g>`;
const sheet = () => {
  const columns = [...'87654321'].map((name, at) => {
    const x = 30 + 152.5 * at;
    const line = at ? `<path d="M${x} 18v12M${x} 610v12"/>` : '';
    return `${line}<text x="${x + 76}" y="27">${name}</text><text x="${x + 76}" y="620">${name}</text>`;
  });
  const rows = [...'ABCD'].map((name, at) => {
    const y = 30 + 145 * at;
    const line = at ? `<path d="M18 ${y}h12M1250 ${y}h12"/>` : '';
    return `${line}<text x="23" y="${y + 76}">${name}</text><text x="1257" y="${y + 76}">${name}</text>`;
  });
  return `<svg class="sheet" viewBox="0 0 1280 640"><defs><pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0v20" fill="none" stroke="#fff" stroke-opacity=".035"/></pattern></defs>
<rect width="1280" height="640" fill="url(#grid)"/><g fill="none" stroke="${EDGE}"><rect x="18" y="18" width="1244" height="604" stroke-opacity=".45"/><rect x="30" y="30" width="1220" height="580" stroke-width="1.6"/></g>
<g stroke="${EDGE}" fill="${EDGE}"><g stroke-width="1">${columns.join('').replaceAll('<text', '<text stroke="none"')}${rows.join('').replaceAll('<text', '<text stroke="none"')}</g></g>${mark(48, 48)}${mark(48, 592)}</svg>`;
};

const hero = `<style>
${font('Inter', 'inter')}
*{box-sizing:border-box}
body{margin:0;width:1280px;height:640px;position:relative;background:${SIDE};color:${PAPER};font:450 15px/1.3 Inter}
.sheet{position:absolute;inset:0} .sheet text{font:9px 'DejaVu Sans Mono';text-anchor:middle}
.at{position:absolute}
h1{margin:0;font:750 70px/1 Inter;letter-spacing:-3px} h1 span{color:${ORANGE}}
.ask{font-size:26px;letter-spacing:-.2px} .how{font-size:15.5px;color:${DIM}}
.label{font:700 11px 'DejaVu Sans Mono';letter-spacing:2.2px;color:${YELLOW}}
.block{display:grid;grid-template-columns:1fr 1fr;width:376px;border:1px solid ${EDGE};font:13px 'DejaVu Sans Mono'}
.block div{padding:6px 10px 7px} .block div:first-child{grid-column:1/3;border-bottom:1px solid ${EDGE};font-weight:700;font-size:15px} .block div:last-child{border-left:1px solid ${EDGE}}
.block small{display:block;margin-bottom:3px;font:400 9px 'DejaVu Sans Mono';letter-spacing:1.4px;color:${DIM}}
.panel{height:252px;padding:18px;border:1.4px solid #3d6a59;border-radius:10px;background:#1b3f33}
.question{padding:12px 15px;border-radius:14px 14px 3px 14px;background:${PAPER};color:${INK};font-weight:600;font-size:16px}
.bot{display:block;width:27px}
.chosen{display:flex;align-items:center;gap:10px;margin-top:17px;font-weight:600;font-size:16px}
.chosen b{width:18px;height:18px;border-radius:4px;background:${YELLOW};color:${INK};font-size:13px;line-height:18px;text-align:center}
.mode{display:flex;align-items:center;gap:12px;height:72px;margin-bottom:18px;padding:0 20px 0 16px;border:1.4px solid ${EDGE};border-radius:36px;background:#1b3f33}
.mode b{width:22px;height:22px;border:2px solid ${EDGE};border-radius:50%};border-radius:50%;color:${ORANGE};font-size:15px;line-height:27px;text-align:center}
.mode strong{font-size:18px} .mode span{margin-left:auto;color:${DIM};font-size:14px}
.now{border-color:${ORANGE};background:#4a3d30} .now b{border-color:${ORANGE};background:radial-gradient(${ORANGE} 45%,transparent 50%)}
.answers{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.answer{height:124px;padding:10px 11px;border-radius:9px;background:${PAPER}} .answer div{display:flex;justify-content:space-between;align-items:center}
.answer b{width:19px;height:19px;border-radius:50%;color:${INK};font-size:12px;line-height:19px;text-align:center}
i{display:block;height:6px;margin-top:9px;border-radius:3px;background:#cfc7b1}
.best{display:flex;align-items:center;gap:12px;height:78px;margin-top:12px;padding:0 15px;border-left:6px solid ${YELLOW};border-radius:9px;background:${BUTTER};color:${INK};font-size:14px} .best strong{display:block;font-size:17px}
.arrow{position:absolute;width:52px;fill:none;stroke:${ORANGE};stroke-width:1.6}
.chip{position:absolute;top:546px;width:372px;height:40px;padding:0 14px;border:1.2px solid #3d6a59;border-left:4px solid ${ORANGE};border-radius:4px;background:#1b3f33;font-size:14px;line-height:37px} .chip b{margin-right:12px;font:700 14px 'DejaVu Sans Mono';color:${ORANGE}}
</style>${sheet()}
<img class="at" style="left:64px;top:56px;height:84px" src="${picture(wide)}"><h1 class="at" style="left:214px;top:62px">Room<span>talk</span></h1>
<div class="at ask" style="left:66px;top:156px">Ask once. Your AI chatbots work on it together.</div>
<div class="at how" style="left:66px;top:195px">A browser extension that does the copying and pasting between ChatGPT, Claude, Gemini and others.</div>
<div class="at block" style="left:842px;top:62px"><div><small>PROJECT</small>roomtalk</div><div><small>RUNS IN</small>your browser</div><div><small>LICENSE</small>MIT</div></div>
<div class="at label" style="left:66px;top:248px">YOU ASK</div><div class="at label" style="left:452px;top:248px">THEY WORK</div><div class="at label" style="left:852px;top:248px">YOU DECIDE</div>
<div class="at panel" style="left:64px;top:272px;width:316px"><div class="question">What is the best way to learn Italian?</div>${chosen('Claude', ORANGE)}${chosen('ChatGPT', TEAL)}${chosen('Gemini', BLUE)}</div>
<div class="at" style="left:450px;top:272px;width:330px">${mode('Compare', 'answers side by side', 'now')}${mode('Discuss', 'they reply in turns')}${mode('Research', 'topic by topic')}</div>
<div class="at panel" style="left:850px;top:272px;width:368px"><div class="answers">${answer('A', ORANGE, 100, 80, 95, 50)}${answer('B', TEAL, 90, 100, 75, 60)}${answer('C', BLUE, 100, 95, 60)}</div><div class="best">${bot(BLUE)}<div><strong>Answer B is the best</strong>Judged by Gemini, with its reasons</div></div></div>
<div class="at" style="left:389px;top:390px">${arrow}</div><div class="at" style="left:789px;top:390px">${arrow}</div>
<div class="at" style="left:64px;top:0">${chip('no server', 'no API keys, no extra program')}</div><div class="at" style="left:455px;top:0">${chip('your accounts', 'the chats you already use')}</div><div class="at" style="left:846px;top:0">${chip('careful', 'its own limits, for casual use')}</div>`;

const browser = await chromium.launch();
const draw = async (html, width, height, scale, file) => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: file, omitBackground: true });
  await page.close();
};
const icon = (drawing, size, file) => draw(`<body style="margin:0"><img src="${picture(drawing)}" width="${size}" height="${size}" style="display:block">`, size, size, 1, file);

writeFileSync('src/icons/logo.svg', wide);
// The profile page of the owner shows this one, in a square of 40 pixels.
writeFileSync('docs/logo.svg', square);
await icon(tiny, 16, 'src/icons/16.png');
await icon(small, 32, 'src/icons/32.png');
await icon(square, 48, 'src/icons/48.png');
await icon(square, 128, 'src/icons/128.png');
await icon(square, 512, 'docs/logo.png');
await draw(hero, 1280, 640, 2, 'docs/hero.png');
await browser.close();
