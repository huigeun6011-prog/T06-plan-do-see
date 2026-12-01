# MapleStory screenshot recognition prototype

These local scripts replay the experiments described in the [recognition plan](../../docs/plans/0002-maple-screenshot-recognition.md). The Python scripts compare images. The Node script runs Tesseract.js OCR in a local Edge browser and serves the selected image and OCR assets on loopback during the run.

## Setup

From the repository root, use a Python environment with NumPy, Pillow and SciPy. Install the separate Node dependencies for the OCR script. Edge is the default browser. Set `MAPLE_OCR_CHANNEL=chrome` in your shell to use an installed Chrome browser.

```sh
python -m pip install -r scripts/maple-recognition/requirements.txt
npm ci --prefix scripts/maple-recognition
```

## Replay the original samples

Supply the paths to the PNGs you want to replay. The original local attachments had filename prefixes `40bb6` for the scheduler, `94d18` for the first sequence capture and `02965` for the second sequence capture. The captures are kept separately.

```sh
python scripts/maple-recognition/scheduler.py "path/to/scheduler.png"
python scripts/maple-recognition/verify_scheduler.py "path/to/scheduler.png"
node scripts/maple-recognition/sequence-ocr.cjs "path/to/second-sequence.png"
python scripts/maple-recognition/refine-second.py "path/to/first-sequence.png" --capture first
python scripts/maple-recognition/refine-second.py "path/to/second-sequence.png"
python scripts/maple-recognition/compare-second.py "path/to/first-sequence.png" "path/to/second-sequence.png"
```

- `scheduler.py` prints boss names, difficulty matches and badge distances for the 12 known rows. `verify_scheduler.py` asserts the original 12 pairs and checks all five badges on a mock background.
- `sequence-ocr.cjs` prints the raw row-name reading attempts as JSON. `refine-second.py` ranks the reference PNGs at the annotated occupied positions. `compare-second.py` scans the slot grid and compares shapes against labeled crops from both reference images.
- These commands assume the saved 1920 × 1080 screen layout. The scheduler reads a fixed number of rows; the sequence icon tests depend on reference positions. A 1920 × 1080 image with a different layout can produce false matches. The separate outputs are experimental. The planned app-facing result type is in the recognition plan.
