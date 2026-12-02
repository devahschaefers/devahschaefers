# Forest bench

This bench measures the forest in **headed** Chromium and Firefox on a real
GPU, through Playwright. It is for comparing two builds of the same page.
Its numbers do not predict fps on any particular laptop.

```sh
bun run bench -- <url> [<url> ...] [--browsers chromium,firefox] [--size 1512x864@2]
                 [--settle 8000] [--secs 15] [--keep-display]
```

`run.mjs` handles the GPU display and runs each URL in each browser, one at
a time:

- It starts the display if it is down. Afterwards it stops it again, unless
  the display was already up or you pass `--keep-display`.
- It runs `bench.mjs` for each URL in each browser, one after another, so
  the CPU and GPU numbers aren't shared between runs.
- It appends each result to `run/results.jsonl`.
- It prints a table at the end.

To measure one page in one browser yourself:

```sh
./start-gpu-display.sh
node bench.mjs <url> <firefox|chromium> <w> <h> <dpr> [--settle ms] [--secs s] [--label X]
      [--dpr-mode native|emulate] [--pref k=v]... [--arg --flag]... [--no-ready]
./stop-gpu-display.sh
```

## What it measures

`bench.mjs` prepares each measurement like this:

1. It opens a fresh context with empty localStorage.
2. It stubs `Document.prototype.hasFocus` to true, since the window has no
   window manager to give it focus.
3. It waits for `[data-forest].is-ready`, then waits `--settle` ms.

It then measures for `--secs` and prints one JSON line:

| Field | Meaning |
|---|---|
| `raf` | the page's rAF fps, median/p95/max interval, and `gaps50` (intervals over 50 ms) |
| `forest.before/after` | `forest.inspect()` fields: governor tier and floor, fps, drawn frames, frame and worst ms, bitmap MB |
| `forest.drawnFps` | frames the forest actually drew per second |
| `cpu.cores` | CPU time of the whole browser process tree over the window, plus the busiest processes and threads |
| `gpu` | `nvidia-smi` utilisation and memory, sampled every 500 ms (GPU-wide) |
| `errs` | console and page errors |

In `--dpr-mode native` (the default), the window really is w·dpr × h·dpr
device pixels, like a Retina screen:

- Chromium gets `--force-device-scale-factor`.
- Firefox gets `layout.css.devPixelsPerPx`.

`emulate` uses only Playwright's `deviceScaleFactor`.

## The display

`start-gpu-display.sh` starts a rootless Xorg on `:91` with the NVIDIA
driver and no monitor (`UseDisplayDevice None`). It has a 3840x2160 virtual
screen and no input devices:

- `-seat` with any seat but `seat0` keeps Xorg off the VTs, so it needs no
  root or `/dev/tty0`.
- The NVIDIA stack needs `/dev/nvidia*`, usually world-rw, but not
  `/dev/dri`.

The GPU's bus id comes from `nvidia-smi`. Set `RIG_GPU_BUSID=PCI:b:d:f` to
choose another. Set `RIG_DISPLAY=:NN` to use another display.
`stop-gpu-display.sh` stops only the Xorg whose pid it saved in `run/`.

Both browsers run with their default graphics settings:

- **Chromium:** ANGLE on OpenGL. It runs with `--ozone-platform=x11`, and
  `lib.mjs` scrubs Wayland from the environment.
- **Firefox:** WebRender through X11 EGL, with
  `webgl.sanitize-unmasked-renderer=false` so WebGL names the real GPU.

## Caveats

- **Firefox on Linux rasterises a worker's OffscreenCanvas 2D on the CPU.**
  Only `<canvas>` on the page is accelerated. The forest draws in a worker,
  so its Firefox numbers here measure CPU raster. Firefox on macOS may
  differ.
- **Firefox on Linux has no GPU process.** WebGL runs out of the page's
  process, on the parent process's `CanvasRenderer` thread. Drawing in place
  on a canvas the page handed over is fast. `transferToImageBitmap()` of a
  WebGL canvas is a read back to the CPU (about 9 ms per 1024 px square),
  which is why the GPU canopy draws in place (`docs/forest.md`).
- **This is not a Mac GPU path:**
  - Chromium uses ANGLE-on-GL, not Metal.
  - Firefox has no native compositor or partial present.
  - A desktop GPU has far more fill rate than a laptop iGPU.

  Compare variants within one browser, and trust CPU-side differences more
  than GPU-side ones.
- **There is no monitor, so vsync is software:** about 59 Hz in Firefox and
  60 Hz in Chromium.
- **`nvidia-smi` figures cover the whole GPU,** including other processes.
