# Roomtalk

**Ask once, and let your AI chatbots compare, discuss or research it together, without copying and pasting between tabs.**

<p align="center">
  <img src="https://raw.githubusercontent.com/nuncaeslupus/roomtalk/main/docs/hero.png" width="100%" alt="Roomtalk: you ask what is the best way to learn Italian and tick Claude, ChatGPT and Gemini; they compare, discuss or research it; and you see answers A, B and C with the one that Gemini judges the best. No server, your own accounts, and its own limits for casual use">
</p>

[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/ahmhfleehdofmhcfgpbglkonoikmmojn?label=chrome%20web%20store)](https://chromewebstore.google.com/detail/roomtalk/ahmhfleehdofmhcfgpbglkonoikmmojn)
[![CI](https://github.com/nuncaeslupus/roomtalk/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/nuncaeslupus/roomtalk/actions/workflows/check.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/nuncaeslupus/roomtalk/badge)](https://scorecard.dev/viewer/?uri=github.com/nuncaeslupus/roomtalk)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Stats](https://img.shields.io/badge/stats-daily-2c7a5a.svg)](https://nuncaeslupus.github.io/roomtalk/stats/)
[![Ask DeepWiki](https://img.shields.io/badge/Ask-DeepWiki-blue)](https://deepwiki.com/nuncaeslupus/roomtalk)
[![Built with claude-arsenal](https://img.shields.io/badge/built%20with-claude--arsenal-d97756)](https://github.com/nuncaeslupus/claude-arsenal)

One chatbot gives you one opinion. To get a second one, you copy the question to another
tab, copy the answer back, ask what it thinks, and do it again. Roomtalk is a browser
extension that does that part for you. It works in the web chats where you are already
logged in: ChatGPT, Gemini, Claude, DeepSeek, Mistral and Grok. There is no server, no
extra program and no API key.

<p align="center"><img src="docs/video.gif" width="820" alt="Video of Roomtalk: today you copy and paste every answer from one chatbot to another; with Roomtalk you ask once, and the chatbots compare their answers, discuss them in turns or research topic by topic into a report with its sources"></p>
<p align="center"><sub><a href="https://youtu.be/4Qc4LF2LWi0">Full-quality video (YouTube)</a></sub></p>

> [!IMPORTANT]
> **Roomtalk only saves you from copying and pasting again and again.** It is not made to
> automate big jobs or to spend a lot of tokens, and it has [its own limits](#limits-and-your-accounts)
> so that your plans are not abused.
>
> The terms of some of these sites do not allow automatic use, even when it is light.
> **A site can limit or close your account**, and for Gemini that may be your whole Google
> account. Use accounts that you could do without.

**Status:** new. It is in the Chrome Web Store, and under review in the stores of Firefox and Edge.

## Quick start

1. Install it from the [Chrome Web Store](https://chromewebstore.google.com/detail/roomtalk/ahmhfleehdofmhcfgpbglkonoikmmojn). You need Chrome 120 or later.
2. Log in to at least two of the chatbots in the same browser.
3. Press the Roomtalk icon, write a question, choose the chatbots and press **Start**.

Chrome updates it by itself. Removing it deletes the rooms that are only in this browser, so
connect Google Drive in Settings, or download them, if you want to keep them.

### From the source

For Edge 120 or later and Firefox 140 or later until their stores accept it, or to change the code.
You need Node.js 22 or later, and pnpm.

- **Chrome and Edge**: run `pnpm install && pnpm build`, open `chrome://extensions` or
  `edge://extensions`, turn on **Developer mode**, press **Load unpacked** and choose the `dist` folder.
  To update, build it again in the same folder and press the reload arrow of Roomtalk, not **Remove**.
- **Firefox**: run `pnpm install && pnpm build --firefox`, open `about:debugging#/runtime/this-firefox`,
  press **Load Temporary Add-on** and choose `dist-firefox/manifest.json`. Firefox removes it when it closes.

## Example

You ask *What is the best way to learn Italian in three months?* in a **Compare** room, with
Gemini as the judge. ChatGPT, Gemini and Claude answer at the same time, and then Gemini reads
the three answers as A, B and C and says which is the best and why:

<p align="center"><img src="https://raw.githubusercontent.com/nuncaeslupus/roomtalk/main/docs/compare.png" width="820" alt="A Compare room: Gemini judges answers A, B and C and says that B is the best and why, with the answers of Gemini and ChatGPT below it"></p>

A **Research** room takes longer. Here the first topic is finished, and in the second one Claude
waits for the other two:

<p align="center"><img src="https://raw.githubusercontent.com/nuncaeslupus/roomtalk/main/docs/research.png" width="820" alt="A Research room: the preparation and the first topic are done, and in the second one Claude has finished while ChatGPT and Gemini still look for sources"></p>

<p align="center"><sub>The real page of Roomtalk, with sample texts.</sub></p>

## Features

Each question opens a *room*, and you choose what the chatbots do in it:

| Room | What happens | How it ends |
|---|---|---|
| **Compare** | Everyone gets the same question at the same time | The answers side by side and, if you want, one chatbot says which is the best and why |
| **Discuss** | They answer in turns, each one reading what the one before said | When they have nothing to add or the rounds run out. One of them can write the conclusion |
| **Research** | One chatbot leads: it divides the question into topics, everyone researches each topic without seeing the others, and the lead compares the answers and checks the sources | A report that grows with each topic. You can correct it or add topics on the way |

- **Google Drive**: keep your rooms in a folder of your Drive, if you want.
- **Share**: a link to a Google document that anyone with the link can read.
- **Download**: a room as a file, to read it or to go on with it in other tools.
- **Languages**: Catalan, Chinese (simplified and traditional), Dutch, English, French, German, Hindi, Indonesian, Italian, Japanese, Korean, Polish, Portuguese (Brazil and Portugal), Spanish, Turkish, Ukrainian and Vietnamese.

## How it works

1. Roomtalk opens each chatbot in a tab of your browser, next to its own page.
2. It writes the message in the chat, sends it, waits for the complete answer and reads it.
3. It passes the answer on to the next chatbot, and saves the room after each step.
4. The tabs close by themselves at the end. The chats stay in your history of each site.

If Chrome closes halfway, the room goes on where it was. If a site asks you to log in, shows
a usage limit or changes its page, Roomtalk stops and tells you what it needs.

## Limits and your accounts

| Limit | Can you turn it off? |
|---|---|
| Each chatbot answers one room at a time | No |
| It stops at a usage limit, a human check or a warning of the site, and never tries to get around them | No |
| It does not pretend to be a person | No |
| At least 15 seconds between two messages to the same chatbot | Yes, in Settings, at your own risk |
| At most 80 messages to each chatbot in 24 hours, counting all rooms | Yes, in Settings, at your own risk |

These limits keep the use casual. They do not make it allowed: each site decides what its
terms permit, and can limit or close an account even if you keep all of them on.

## Why this, not X

| Alternative | Where Roomtalk differs | Where the alternative is the better pick |
|---|---|---|
| Copying and pasting by hand | It changes tabs, copies, pastes and waits for you, and keeps everything in one place | One quick second opinion, or an account that you cannot risk |
| Asking only one chatbot | You see where several disagree, and they can correct each other | Simple questions, or when your plans have few messages left |
| Tools that use the APIs of the models | No API keys and no extra bill: it uses the chats and plans you already have | Automation, big jobs and scripts. APIs are made for that, and Roomtalk is not |

## Privacy and permissions

Roomtalk has no server and no analytics, and its author receives nothing. Your questions and
answers go only to the chatbots you choose, and to your own Google Drive if you connect it.
Pictures inside an answer load from the site that has them.
The [privacy policy](https://nuncaeslupus.github.io/roomtalk/privacy.html) has the detail.

- **The six chatbot sites**: to write the messages and read the answers.
- `storage`: to keep the rooms and the settings in your browser.
- `alarms`: to go on by itself after a pause.
- `identity`: to connect to Google Drive, only if you ask for it. It can see only the files it makes and the folder you choose, never the rest of your Drive.

## Limitations

- It has been used every day only in Chrome. In Edge and Firefox it is tested with pretend chatbots, not yet with the real ones.
- In Firefox, Google Drive can ask you to connect again after an hour.
- It reads the pages of the chatbots, so a change in one of them can stop it until Roomtalk is updated.
- It works while your computer and the browser are on.
- The answers can be wrong, also when all the chatbots agree.

## Documentation

- [Specification](status/specification.md), with the decisions and the reasons for them
- [Ideas](status/ideas.md)
- [Security](SECURITY.md)
- [Privacy policy](https://nuncaeslupus.github.io/roomtalk/privacy.html) and [stats](https://nuncaeslupus.github.io/roomtalk/stats/)

## Development

Node.js 22 or later, and pnpm.

```bash
pnpm install
pnpm check              # types, style rules, tests and build
pnpm test:browser       # the extension in Chrome (and Firefox with geckodriver), against pretend chatbots
pnpm package:stores     # the files for each store in packages/, and the source for Firefox's reviewers
node scripts/draw-brand.mjs     # redraws the logo, the icons and docs/hero.png
node scripts/take-pictures.ts   # retakes the other pictures, from the built extension
```

## Related projects

- [ai-chat-exporter](https://github.com/nuncaeslupus/ai-chat-exporter) — saves or prints your AI conversations.
- [research-buddy](https://github.com/nuncaeslupus/research-buddy) — the research method behind the Research rooms.
- [nacho-viewer](https://github.com/nuncaeslupus/nacho-viewer) — free desktop Markdown viewer, to read the rooms you download.
- [claude-arsenal](https://github.com/nuncaeslupus/claude-arsenal) — spec-driven Claude Code workflow and gated task queue.

## License

MIT. See [LICENSE](LICENSE). Not affiliated with or endorsed by OpenAI, Google, Anthropic,
DeepSeek, Mistral AI or xAI.

More tools by the same author: [github.com/nuncaeslupus](https://github.com/nuncaeslupus).
