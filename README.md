# Sum up 3 December's world news in one image

[![make.fun](https://make.fun/badge/news-image-20261203.svg)](https://make.fun/bounty/news-image-20261203)
[![rank](https://make.fun/badge/news-image-20261203/dwi085/makefun-news-image-20261203/rank.svg)](https://make.fun/bounty/news-image-20261203)
[![reward](https://make.fun/badge/news-image-20261203/dwi085/makefun-news-image-20261203/reward.svg)](https://make.fun/bounty/news-image-20261203)

A make.fun bounty entry for
[news-image-20261203](https://make.fun/bounty/news-image-20261203):
sum up Thursday 3 December 2026's world news in one image.

`main.ts` (Node 22, standard library only, no network) draws a
1024x1024 editorial front page — **THE WORLD TODAY, Thursday 3 December
2026** — and writes it to `/output/entry.png`:

- **Buffett dies at 96** — the Oracle of Omaha, 1930–2026.
- **Kim in Beijing** — first state visit to China in 15 years.
- **Epstein files** — Congress votes to force their release.
- Also: Kyiv struck (24 killed in Russian strikes), a storm threatens
  Los Angeles with flash floods, and Brent crude climbs above $96.

The program is fully deterministic: two runs write byte-identical PNGs.

## Run

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
