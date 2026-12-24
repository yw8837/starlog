# The card index of 내 카드로 보기

`apps/web/public/own-cards/cards.bin` is what the camera compares a picture with (`apps/web/lib/ownCards/engine.ts`): 78 drawings of the 1909 Rider-Waite-Smith deck as 150 marks each plus a small line drawing. The Starlog deck is left out until it is printed: nobody can hold it to a camera.

Everything below is made from the 78 card scans of `assets/cards/rws1909/`, which git leaves out: `python scripts/fetch-cards.py` fetches them from the addresses in its `manifest.json`. Work in an empty folder outside the repo (the frames take about 1 GB):

```
python <repo>/scripts/own-cards/gen.py 100 train rws:hard starlog:hard rws:recolor rws:border rws:stroke rws:tilt starlog:tilt rws:blur starlog:blur
python <repo>/scripts/own-cards/prep.py                     # refs.bin, refs.json
node <repo>/scripts/own-cards/learn-pattern.mjs <sets>       # pattern.bin: only to change the point pairs
node <repo>/scripts/own-cards/build-index.mjs                # cards.bin
```

The point pairs in use are the 1,024 bytes after the header and the card list in the present `cards.bin`; with them as `pattern.bin` the build gives the same file byte for byte (checked 2026-12-24).

Checks, on frames the index was not made from (seed 2):

```
python <repo>/scripts/own-cards/gen.py 2 test rws:basic rws:tilt rws:hard neg:synth neg:photocard
INDEX=<repo>/apps/web/public/own-cards/cards.bin node <repo>/scripts/own-cards/bench.mjs test rws-basic rws-tilt rws-hard neg-synth neg-photocard
```

A wrong name is worse than none. Before moving the thresholds in `decide`, look at the WRONG column first: it was 0 in every set.

`make-test-frames.py` writes the small frames of `engine.test.ts` (from a `dev` folder made with seed 1), and `make-fake-camera.py` a clip for Chrome's `--use-file-for-fake-video-capture`.
