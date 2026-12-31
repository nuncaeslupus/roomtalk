// Draws the logo, the icons of the extension and the picture of the README: node scripts/draw-brand.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const INK = '#16241f', GREEN = '#1d4438', SIDE = '#16352b', PAPER = '#fbf6ea', YELLOW = '#ffc94a', BUTTER = '#fff1c4', MINT = '#dcebe2', DIM = '#b9d2c6';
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

const wide = svg('0 -2 156 100', pair(156, [48, 47, 1], [108, 47, 1], face([35, 46, 1], true), face([104, 46, 1], false), 8));
const square = pair(128, [41, 41, 0.9], [87, 83, 0.9], face([37, 38, 0.84], true), face([85, 82, 0.86], false), 8);
const tile = svg('0 0 128 128', `<rect width="128" height="128" rx="29" fill="${GREEN}"/><g transform="translate(12 13) scale(.81)">${square}</g>`);
// Small ones are drawn apart: larger eyes at 32, and at 16 only eyes, on whole pixels.
const small = svg('0 0 128 128', pair(128, [41, 41, 0.93], [86, 84, 0.96], face([37, 39, 0.84, 9], true), face([84, 83, 0.9, 9], false), 10));
const eyes = (...places) => `<path fill="${INK}" d="${places.map(([x, y]) => `M${x} ${y}h2v3h-2z`).join('')}"/>`;
const tiny = svg('0 0 16 16', pair(16, [5, 5, 0.114], [11, 10.9, 0.114], eyes([2, 3], [6, 3]), eyes([8, 9], [12, 9]), 13));

const uri = (type, data) => `data:${type};base64,${Buffer.from(data).toString('base64')}`;
const picture = (drawing) => uri('image/svg+xml', drawing);
const font = (name, file) =>
  `@font-face{font-family:${name};font-weight:200 900;src:url(${uri('font/woff2', readFileSync(`node_modules/@fontsource-variable/${file}/files/${file}-latin-wght-normal.woff2`))})}`;

const bot = (color, talks = false) => `<img class="bot" src="${picture(svg('0 0 92 94', bubble([46, 46, 1], 1, `fill="${color}"`) + face([46, 45, 1.1], talks)))}">`;
const lines = (...widths) => widths.map((width) => `<i style="width:${width}%"></i>`).join('');
const answer = (color, ...widths) => `<div class="answer">${bot(color)}${lines(...widths)}</div>`;
const said = (color, side, ...widths) => `<div class="said ${side}">${bot(color, true)}<div>${lines(...widths)}</div></div>`;
const topic = (state, name) => `<div class="topic ${state}"><b>${state === 'done' ? '✓' : ''}</b>${name}<span>${[ORANGE, TEAL, BLUE].map((color) => bot(color)).join('')}</span></div>`;

const hero = `<style>
${font('Bricolage', 'bricolage-grotesque')}${font('Figtree', 'figtree')}
*{box-sizing:border-box}
body{margin:0;width:1280px;height:640px;padding:42px 56px 0;background:radial-gradient(circle at 85% 0,#2c5e4b,${GREEN} 60%);color:${PAPER};font:500 19px/1.35 Figtree}
header{display:flex;align-items:center;gap:26px}
header img{width:164px}
h1{margin:0;font:700 84px/1 Bricolage;letter-spacing:-2px}
.ask{margin-left:auto;padding:16px 22px;border-radius:18px 18px 4px 18px;background:${PAPER};color:${INK};font-weight:600;font-size:21px}
p{margin:22px 0 32px;font-size:26px;color:${DIM}} p b{color:${PAPER};font-weight:650}
main{display:grid;grid-template-columns:repeat(3,1fr);gap:22px}
section{height:344px;padding:20px 22px;border-radius:22px;background:${SIDE}}
h2{margin:0;font:700 28px/1.1 Bricolage} h2+div{margin:3px 0 16px;color:${DIM}}
i{display:block;height:8px;margin-top:9px;border-radius:4px;background:#cfc7b1}
.bot{display:block;width:34px}
.row{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.answer{padding:12px;border-radius:14px;background:${PAPER};height:136px}
.best{display:flex;align-items:center;gap:12px;margin-top:10px;padding:15px 14px;border-radius:14px;background:${BUTTER};border-top:9px solid ${YELLOW};color:${INK};font-weight:650;font-size:18px}
.said{display:flex;gap:10px;align-items:end;margin-bottom:10px} .said div{width:215px;padding:5px 14px 14px;border-radius:14px;background:${PAPER}}
.said.right{flex-direction:row-reverse}
.said.right .bot{transform:scaleX(-1)}
.topic{display:flex;align-items:center;gap:10px;height:47px;margin-bottom:9px;padding:0 12px;border-radius:13px;background:${PAPER};color:${INK};font-weight:650;font-size:17px}
.topic b{width:22px;height:22px;border-radius:50%;background:${GREEN};color:#fff;font-size:14px;line-height:22px;text-align:center}
.topic.now{outline:3px solid ${ORANGE}} .topic.now b{background:#f3c3ab} .topic.next{opacity:.6} .topic.next b{background:none;border:2px solid ${INK}}
.topic span{display:flex;margin-left:auto;gap:3px} .topic .bot{width:23px}
.report{padding:11px 14px;border-radius:13px;background:${MINT};color:${INK};font-weight:650;font-size:17px}
</style>
<header><img src="${picture(wide)}"><h1>Roomtalk</h1><div class="ask">What is the best way to learn Italian?</div></header>
<p><b>Ask once. Your AI chatbots work on it together.</b> In your browser, with your own accounts.</p>
<main>
<section><h2>Compare</h2><div>Answers side by side</div><div class="row">${answer(ORANGE, 100, 80, 95, 50)}${answer(TEAL, 90, 100, 60)}${answer(BLUE, 100, 95, 85, 70)}</div><div class="best">${bot(BLUE)}One can judge the best</div></section>
<section><h2>Discuss</h2><div>They reply in turns</div>${said(ORANGE, 'left', 100, 90, 60)}${said(BLUE, 'right', 90, 100, 75)}${said(ORANGE, 'left', 100, 85, 45)}</section>
<section><h2>Research</h2><div>Topic by topic, in depth</div>${topic('done', 'Topic 1')}${topic('now', 'Topic 2')}${topic('next', 'Topic 3')}<div class="report">A report with its sources</div></section>
</main>`;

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
await icon(tiny, 16, 'src/icons/16.png');
await icon(small, 32, 'src/icons/32.png');
await icon(tile, 48, 'src/icons/48.png');
await icon(tile, 128, 'src/icons/128.png');
await icon(tile, 512, 'docs/logo.png');
await draw(hero, 1280, 640, 2, 'docs/hero.png');
await browser.close();
