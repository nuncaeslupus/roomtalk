# The launch video

`board.yaml` is a [reelspec](https://github.com/nuncaeslupus/reelspec) board: two minutes, silent, in English and Spanish. It shows
the real page with sample texts. The drawings of the browsers come from the npm packages `@browser-logos/*`.

The store of Edge refuses the names of other browsers: for it, take the groups `g0` to `g2` out of the scene `try`.

```bash
pnpm build && node demo/shots.ts en                           # photographs the page into demo/assets/en/
uvx reelspec@0.14.0 render demo/board.yaml --locale en --vars demo/assets/en/places.json --format mp4 -o build/roomtalk-en
# The GIF of the README. reelspec makes none of more than a minute.
ffmpeg -y -i build/roomtalk-en.mp4 -vf "fps=15,scale=800:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle" docs/video.gif
```

For another language, write `es` in place of `en`. To add one:

1. Translate `i18n/es.yaml` (the titles of the video) and `scripts/sample-texts/es.json` (the sample rooms) to files with
   the name of the new language, as in `src/core/languages/`.
2. Add it to `locales` in `board.yaml`.
3. Run `shots.ts`, and then `reelspec check` with the same `--locale` and `--vars`: it says which texts do not fit. Write
   those shorter.

The rooms are in `scripts/sample-rooms.ts`, shared with the pictures of the README. `shots.ts` measures the pictures and
the fields of the form, and writes in `places.json` how tall they are and where the pointer of the video goes.
