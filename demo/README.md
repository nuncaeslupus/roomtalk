# The launch video

`board.yaml` is a [reelspec](https://github.com/nuncaeslupus/reelspec) board: two minutes, silent, in English. It shows
the real page with sample texts. The drawings of the browsers come from the npm packages `@browser-logos/*`.

The store of Edge refuses the names of other browsers: for it, take the groups `g0` to `g2` out of the scene `try`.

```bash
pnpm build && node demo/shots.ts                              # photographs the page into demo/assets/
uvx reelspec@0.14.0 render demo/board.yaml --format mp4 -o build/roomtalk
# The GIF of the README. reelspec makes none of more than a minute.
ffmpeg -y -i build/roomtalk.mp4 -vf "fps=15,scale=800:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle" docs/video.gif
```

The rooms are in `scripts/sample-rooms.ts`, shared with the pictures of the README. If the form changes, `shots.ts`
writes where its fields are in `demo/assets/boxes.json`, and the pointer in `board.yaml` has to follow them.
