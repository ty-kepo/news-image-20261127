# The World in One Day — 27 November 2026

[![make.fun · news-image-20261127](https://make.fun/badge/news-image-20261127.svg)](https://make.fun/bounty/news-image-20261127?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261127)
[![rank](https://make.fun/badge/news-image-20261127/ty-kepo/news-image-20261127/rank.svg)](https://make.fun/bounty/news-image-20261127/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261127)
[![reward](https://make.fun/badge/news-image-20261127/ty-kepo/news-image-20261127/reward.svg)](https://make.fun/bounty/news-image-20261127?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261127)

A make.fun entry for the bounty
[Sum up 27 November's world news in one image](https://make.fun/bounty/news-image-20261127):
a 1024×1024 newspaper front page that sums up Friday 27 November 2026 in one
image — 32 verified world news stories, drawn by a program, not by an AI image
generator.

## The image

`entry.png` is a bold front page: the headline **"THE WORLD IN ONE DAY"**, a big
3D globe centrepiece, six coloured story panels (World, Europe, Asia-Pacific,
Markets, Americas & Africa, Weather & Health), a "More Headlines" panel, paper
planes, and a world-map strip at the bottom. The design is deliberately rich and
full — never plain.

## How it is made

`main.ts` (Node 22, standard library only) draws the whole image from scratch:
its own PNG encoder (zlib + CRC32), its own 5×7 bitmap font, its own continent
outlines, and an orthographic globe projection. It reads no network and no files
beyond the script itself. Running it twice produces byte-identical output
(deterministic).

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts
# -> out/entry.png (1024x1024, PNG, <= 1 MiB)
```

## Stories

The 32 stories, with sources and dates, are listed in [`STORIES.md`](STORIES.md).
Every story happened, or was first reported, on Friday 27 November 2026
(verified against BBC, Reuters, Al Jazeera, Euronews, ANI, and others on the day).

## License

MIT — see [LICENSE](LICENSE).
