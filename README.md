# <img src="docs/logo.png" width="40" height="40" alt="" align="top"> Roomtalk

**Ask once, and let your AI chatbots compare, discuss or research it together, without copying and pasting between tabs.**

<p align="center">
  <img src="docs/hero.png" width="100%" alt="Roomtalk: one question goes to several AI chatbots, which can compare their answers with one of them as judge, discuss it by replying in turns, or research it topic by topic into a report with its sources">
</p>

[![CI](https://github.com/nuncaeslupus/roomtalk/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/nuncaeslupus/roomtalk/actions/workflows/check.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Stats](https://img.shields.io/badge/stats-daily-2c7a5a.svg)](https://nuncaeslupus.github.io/roomtalk/stats/)
[![Built with claude-arsenal](https://img.shields.io/badge/built%20with-claude--arsenal-d97756)](https://github.com/nuncaeslupus/claude-arsenal)

One chatbot gives you one opinion. To get a second one, you copy the question to another
tab, copy the answer back, ask what it thinks, and do it again. Roomtalk is a browser
extension that does that part for you. It works in the web chats where you are already
logged in: ChatGPT, Gemini, Claude, DeepSeek, Mistral and Grok. There is no server, no
extra program and no API key.

<p align="center"><a href="https://youtu.be/4Qc4LF2LWi0"><img src="docs/video.png" width="640" alt="Watch the video of Roomtalk, two minutes: the problem, how to ask, and the three ways to work"></a></p>

> [!IMPORTANT]
> **Roomtalk only saves you from copying and pasting again and again.** It is not made to
> automate big jobs or to spend a lot of tokens, and it has [its own limits](#limits-and-your-accounts)
> so that your plans are not abused.
>
> The terms of some of these sites do not allow automatic use, even when it is light.
> **A site can limit or close your account**, and for Gemini that may be your whole Google
> account. Use accounts that you could do without.

**Status:** in development, and tried only by its owner. It is not in any extension store yet.

## Quick start

You need Chrome or Edge 120 or later, or Firefox 140 or later, and to be logged in to at least two of the chatbots.

1. Build it: `pnpm install && pnpm build` (Node.js 22 or later).
2. In Chrome, open `chrome://extensions` and turn on **Developer mode**.
3. Press **Load unpacked** and choose the `dist` folder.
   In Edge the page is `edge://extensions`. For Firefox, see [below](#firefox).
4. Press the Roomtalk icon, write a question, choose the chatbots and press **Start**.

To update, do not press **Remove**: Chrome then deletes the rooms that are only in this browser.
Put the new files in the same folder and press the reload arrow of Roomtalk.

### Firefox

Build it with `pnpm build --firefox`, open `about:debugging#/runtime/this-firefox`, press
**Load Temporary Add-on** and choose `dist-firefox/manifest.json`. Firefox removes it when it closes.

## What it does

Each question opens a *room*, and you choose what the chatbots do in it:

| Room | What happens | How it ends |
|---|---|---|
| **Compare** | Everyone gets the same question at the same time | The answers side by side and, if you want, one chatbot says which is the best and why |
| **Discuss** | They answer in turns, each one reading what the one before said | When they have nothing to add or the rounds run out. One of them can write the conclusion |
| **Research** | One chatbot leads: it divides the question into topics, everyone researches each topic without seeing the others, and the lead compares the answers and checks the sources | A report that grows with each topic. You can correct it or add topics on the way |

<p align="center"><img src="docs/compare.png" width="820" alt="A Compare room: Gemini judges answers A, B and C and says that B is the best and why, with the answers of Gemini and ChatGPT below it"></p>

<p align="center"><img src="docs/research.png" width="820" alt="A Research room: the preparation and the first topic are done, and in the second one Claude has finished while ChatGPT and Gemini still look for sources"></p>

<p align="center"><sub>The real page of Roomtalk, with sample texts.</sub></p>

You can also:

- keep your rooms in a folder of your Google Drive;
- share a conversation with a link, which makes a Google document that anyone with the link can read;
- download a room to read it, or to go on with it in other tools;
- use it in 19 languages: Catalan, Chinese (simplified and traditional), Dutch, English, French, German, Hindi, Indonesian, Italian, Japanese, Korean, Polish, Portuguese (Brazil and Portugal), Spanish, Turkish, Ukrainian and Vietnamese.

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

`pnpm check` runs the types, the style rules, the tests and the build.
`pnpm test:browser` runs the extension in Chrome, and in Firefox if it is installed with
geckodriver, against pretend chatbots.
`pnpm package:stores` writes in `packages/` the files for the stores of Chrome, Edge and Firefox, and
the source for Firefox's reviewers.
`node scripts/draw-brand.mjs` draws the logo, the icons and the picture at the top of this page, and
`node scripts/take-pictures.ts` takes the other pictures from the built extension.

## Related projects

- [AI Chats Exporter and Printer](https://github.com/nuncaeslupus/ai-chat-exporter): saves or prints your AI conversations.
- [research-buddy](https://github.com/nuncaeslupus/research-buddy): the research method behind the Research rooms.
- [claude-arsenal](https://github.com/nuncaeslupus/claude-arsenal): spec-driven workflow and task queue for Claude Code.

## License

MIT. See [LICENSE](LICENSE). Not affiliated with or endorsed by OpenAI, Google, Anthropic,
DeepSeek, Mistral AI or xAI.
