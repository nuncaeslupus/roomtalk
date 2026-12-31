// Copies what Research takes from research-buddy (MIT, same owner): its framework, and the look of its report.
// Usage: node scripts/copy-research-buddy.mjs <folder of a research-buddy checkout>
import { readFileSync, writeFileSync } from 'node:fs';

const from = `${process.argv[2]}/src/research_buddy`;
const read = (file) => readFileSync(`${from}/${file}`, 'utf8');
const starter = read('starter.md');
const version = /^research_buddy_version: "(.+)"$/m.exec(starter)[1];
writeFileSync('src/core/research/research-buddy.json', `${JSON.stringify({ version, starter, style: read('css/style.css'), script: read('js/script.js') }, null, 2)}\n`);
