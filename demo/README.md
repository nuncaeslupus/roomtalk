# The launch video

`board.yaml` is a [reelspec](https://github.com/nuncaeslupus/reelspec) board: one minute, silent, in English. It shows
the real page with sample texts, and names no browser, so that the same video goes in every store.

```bash
pnpm build && node demo/shots.ts                              # photographs the page into demo/assets/
uvx reelspec@0.14.0 render demo/board.yaml --format mp4 -o build/roomtalk
```

The rooms are in `scripts/sample-rooms.ts`, shared with the pictures of the README. If the form changes, `shots.ts`
writes where its fields are in `demo/assets/boxes.json`, and the pointer in `board.yaml` has to follow them.
