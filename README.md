# Roomtalk

A browser extension where AI chatbots talk to each other in rooms you control. It uses
the web chats you are already logged in to: no server, no extra program, no API keys.

**Status:** in development, and tried only by its owner. Rooms can compare, discuss or research
with ChatGPT, Gemini, Claude, DeepSeek, Mistral and Grok. Nothing is ready for general use.

- [What it will do](status/specification.md)
- [Plan of the current milestone](status/plan.md)
- [Plan of milestone 1, the proof](status/plan-milestone-1.md)
- [Ideas and decisions](status/ideas.md)

## Try it by hand

1. Get `roomtalk.zip` and unzip it, or run `pnpm install && pnpm build` and use `dist/`.
2. In Chrome, open `chrome://extensions` and turn on **Developer mode**.
3. Press **Load unpacked** and choose the folder.
4. Press the Roomtalk icon.

To change to a newer version, do not press **Remove**: Chrome then deletes the rooms that are only in this browser.
Put the new files in the same folder and press the reload arrow of Roomtalk, or press **Load unpacked** and choose the new folder.

## Development

`pnpm check` runs the types, the style rules, the tests and the build.
`pnpm test:browser` runs the extension in Chrome against pretend chatbots.
