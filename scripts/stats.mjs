/**
 * The statistics page of the project: `node scripts/stats.mjs <folder>`.
 * It counts what GitHub and the stores publish. The extension itself sends nothing.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO = process.env.GITHUB_REPOSITORY ?? 'nuncaeslupus/roomtalk';

/** The ID of Roomtalk in each store. Empty until it is published there, and then its number is not asked for. */
export const STORES = { Chrome: 'ahmhfleehdofmhcfgpbglkonoikmmojn', Firefox: '', Edge: '' };

const READ_STORE = {
  // Chrome gives no number to programs, so it comes from the service that draws the badges: "1k" is 1000.
  Chrome: async (id) => fromShort((await json(`https://img.shields.io/chrome-web-store/users/${id}.json`)).value),
  Firefox: async (id) => (await json(`https://addons.mozilla.org/api/v5/addons/addon/${id}/`)).average_daily_users,
  Edge: async (id) => (await json(`https://microsoftedge.microsoft.com/addons/getproductdetailsbycrxid/${id}`)).activeInstallCount,
};

export function fromShort(text) {
  const [, number, unit] = /^([\d.]+)\s*([kM]?)$/.exec(String(text).trim()) ?? [];
  return number ? Math.round(Number(number) * { '': 1, k: 1e3, M: 1e6 }[unit]) : null;
}

async function json(url, token) {
  const answer = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {}, signal: AbortSignal.timeout(20_000) });
  if (!answer.ok) throw new Error(`${new URL(url).pathname}: ${answer.status}`);
  return answer.json();
}

/** One source that fails must not stop the others. */
async function attempt(name, work) {
  try {
    return await work();
  } catch (error) {
    console.error(`${name} skipped: ${error.message}`);
    return null;
  }
}

async function releases(token) {
  const all = [];
  for (let page = 1; ; page++) {
    const some = await json(`https://api.github.com/repos/${REPO}/releases?per_page=100&page=${page}`, token);
    all.push(...some);
    if (some.length < 100) return all;
  }
}

export const downloadsOf = (list) =>
  list.map(({ tag_name, assets }) => [
    tag_name, assets.filter(({ name }) => /\.(zip|xpi|crx)$/.test(name)).reduce((sum, { download_count }) => sum + download_count, 0),
  ]);

const TRAFFIC = ['Views', 'Visitors', 'Clones', 'Cloners'];

/** GitHub keeps the visits for 14 days only, so each run adds them to the ones already saved. */
export function mergeTraffic(old, views, clones) {
  const days = new Map(old.map((row) => [row.date, row]));
  for (const [list, count, people] of [[views, 'Views', 'Visitors'], [clones, 'Clones', 'Cloners']]) {
    for (const { timestamp, count: n, uniques } of list) {
      const date = timestamp.slice(0, 10);
      const row = days.get(date) ?? { date, Views: 0, Visitors: 0, Clones: 0, Cloners: 0 };
      days.set(date, { ...row, [count]: n, [people]: uniques });
    }
  }
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Only for our own files: dates and numbers, so no value has a comma. */
export function readCsv(path) {
  if (!existsSync(path)) return [];
  const [head, ...lines] = readFileSync(path, 'utf8').trim().split('\n').map((line) => line.split(','));
  return lines.map((line) => Object.fromEntries(head.map((name, i) => [name, line[i] ?? ''])));
}

export function writeCsv(path, fields, rows) {
  writeFileSync(path, [fields, ...rows.map((row) => fields.map((name) => row[name] ?? ''))].map((line) => `${line.join(',')}\n`).join(''));
}

const COLORS = ['#2c7a5a', '#e9805c', '#7c8cf8', '#c99a1e'];
const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const number = (n) => (n === null || n === undefined || n === '' ? 'n/a' : Number(n).toLocaleString('en'));
const note = (text) => `<p class="note">${text}</p>`;
const card = (title, body, wide = false) => `<section class="card${wide ? ' wide' : ''}"><h2>${esc(title)}</h2>${body}</section>`;

function bars(items) {
  if (!items.length) return note('None yet.');
  const top = Math.max(...items.map(([, n]) => n), 1);
  return items
    .map(([label, n]) => `<div class="row"><span>${esc(label)}</span><div class="bar"><i style="width:${((100 * n) / top).toFixed(1)}%"></i></div><b>${number(n)}</b></div>`)
    .join('');
}

function lines(rows, names) {
  if (rows.length < 2) return note('The line appears when there are two days of data.');
  const day = (row) => Date.parse(row.date) / 86_400_000;
  const [first, last] = [day(rows[0]), day(rows.at(-1))];
  const top = Math.max(1, ...rows.flatMap((row) => names.map((name) => Number(row[name] || 0))));
  const x = (row) => ((day(row) - first) * 900) / (last - first);
  // A day without a number is a gap, not a zero.
  const line = (name, k) =>
    `<polyline fill="none" stroke="${COLORS[k]}" stroke-width="3" vector-effect="non-scaling-stroke" points="${rows
      .filter((row) => row[name] !== '' && row[name] !== undefined && row[name] !== null)
      .map((row) => `${x(row).toFixed(1)},${(216 - (Number(row[name]) * 212) / top).toFixed(1)}`)
      .join(' ')}"/>`;
  const legend = names.map((name, k) => `<span><i style="background:${COLORS[k]}"></i>${esc(name)}</span>`).join('');
  const table = [...rows].reverse().map((row) => `<tr><td>${row.date}</td>${names.map((name) => `<td>${number(row[name])}</td>`).join('')}</tr>`).join('');
  return `<div class="legend">${legend}</div><div class="axis"><span>${number(top)}</span></div>
<svg viewBox="0 0 900 220" preserveAspectRatio="none" role="img" aria-label="${esc(names.join(', '))} per day">${names.map(line).join('')}</svg>
<div class="axis"><span>${rows[0].date}</span><span>${rows.at(-1).date}</span></div>
<details><summary>Numbers</summary><table><tr><th>Day</th>${names.map((name) => `<th>${esc(name)}</th>`).join('')}</tr>${table}</table></details>`;
}

export function render({ today, downloads, users, history, traffic }) {
  const stores = Object.keys(users);
  const kpis = [
    ...stores.map((store) => [users[store], `${store} users`]),
    [downloads?.reduce((sum, [, n]) => sum + n, 0), 'GitHub downloads'],
    [traffic?.rows.slice(-14).reduce((sum, row) => sum + Number(row.Views), 0), 'Repository views, 14 days'],
  ];
  const cards = [
    stores.length ? card('Users per store', lines(history, stores), true) : card('Stores', note('Roomtalk is not in any store yet.'), true),
    card('Downloads per release', downloads ? bars(downloads) : note('Not available today.'), true),
    ...(traffic
      ? [
          card('Visits to the repository', lines(traffic.rows, TRAFFIC), true),
          card('Where visitors come from, 14 days', bars(traffic.referrers)),
          card('Most visited pages, 14 days', bars(traffic.paths)),
        ]
      : [card('Visits to the repository', note('Not available today.'), true)]),
  ];
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Roomtalk stats</title>
<link rel="icon" href="../logo.svg">
<link rel="stylesheet" href="../style.css">
</head>
<body>
<main class="stats">
<p><a href="../">Roomtalk</a></p>
<h1>Roomtalk stats</h1>
<p class="note">Updated ${today}. The numbers come from GitHub and the stores: the extension sends none. Clones include automatic ones.</p>
<div class="kpis">${kpis.map(([n, label]) => `<div class="card"><b>${number(n)}</b><span>${esc(label)}</span></div>`).join('')}</div>
<div class="grid">${cards.join('\n')}</div>
</main>
</body>
</html>
`;
}

async function readTraffic(folder, token) {
  const read = (path) => json(`https://api.github.com/repos/${REPO}/traffic/${path}`, token);
  const [views, clones, referrers, paths] = await Promise.all(['views', 'clones', 'popular/referrers', 'popular/paths'].map(read));
  const file = join(folder, 'traffic.csv');
  const rows = mergeTraffic(readCsv(file), views.views, clones.clones);
  writeCsv(file, ['date', ...TRAFFIC], rows);
  return {
    rows,
    referrers: referrers.map(({ referrer, uniques }) => [referrer, uniques]),
    paths: paths.map(({ path, uniques }) => [path.replace(`/${REPO}`, '') || '/', uniques]),
  };
}

async function main(folder) {
  mkdirSync(folder, { recursive: true });
  const today = new Date().toISOString().slice(0, 10);
  const { GH_TOKEN, TRAFFIC_TOKEN } = process.env;
  const downloads = await attempt('releases', async () => downloadsOf(await releases(GH_TOKEN)));
  const users = {};
  for (const [store, id] of Object.entries(STORES)) if (id) users[store] = await attempt(store, () => READ_STORE[store](id));
  const traffic = TRAFFIC_TOKEN ? await attempt('traffic', () => readTraffic(folder, TRAFFIC_TOKEN)) : null;

  const file = join(folder, 'history.csv');
  const history = readCsv(file).filter(({ date }) => date !== today);
  history.push({ date: today, ...users, Downloads: downloads?.reduce((sum, [, n]) => sum + n, 0) });
  writeCsv(file, ['date', ...Object.keys(STORES), 'Downloads'], history);
  writeFileSync(join(folder, 'index.html'), render({ today, downloads, users, history, traffic }));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main(process.argv[2] ?? 'stats');
