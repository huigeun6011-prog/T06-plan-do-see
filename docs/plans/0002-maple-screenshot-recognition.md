# 0002 — MapleStory screenshot recognition

- **Status:** Draft for later implementation. FHD experiments completed; real QHD samples pending.
- **Date:** 2026-12-01
- **Author:** Orchestrator
- **Branch / worktree:** To be assigned when implementation is confirmed.

## Goal

Read Korean MapleStory screenshots and return ordered sequence names with their configured buffs, or an ordered list of boss names with difficulties, to the consuming module. Read the supplied images locally in the browser and return partial results with the locations of items that need confirmation.

## Module input and output

This is the contract for the first browser module. The first version accepts the known FHD layout. Detecting moved panels and supporting QHD can extend the accepted layouts without changing this contract.

```ts
type ScreenKind = "scheduler" | "sequence";
type Difficulty = "이지" | "노멀" | "하드" | "카오스" | "익스트림";
type Input = { kind: ScreenKind; image: File };

type Boss = {
  row: number;
  name: string | null;
  difficulty: Difficulty | null;
};

type Buff = {
  slot: number;
  name: string | null;
  gray: boolean | null;
  candidates?: string[];
};

type Sequence = { row: number; name: string | null; buffs: Buff[] };

type Issue = {
  row: number;
  slot?: number;
  field: "bossName" | "difficulty" | "sequenceName" | "buff";
  reason: "unreadable" | "ambiguous" | "clipped" | "obstructed";
};

type Result =
  | {
      kind: "scheduler";
      status: "ok" | "partial";
      bosses: Boss[];
      coverage: "visible-only";
      issues: Issue[];
    }
  | {
      kind: "sequence";
      status: "ok" | "partial";
      sequences: Sequence[];
      issues: Issue[];
    }
  | {
      kind: ScreenKind;
      status: "error";
      reason: "invalid-image" | "unsupported-layout" | "panel-not-found";
    };

declare function recognizeScreenshot(input: Input): Promise<Result>;
```

- The caller supplies the screen kind explicitly and passes one PNG file selected in the browser. The result is JSON-serializable. Screenshot pixels stay in the browser.
- Rows are numbered from 1 in screen order. For a sequence, use the displayed row number when it is readable. Slots start at 1 and are counted left to right across the upper strip, then across the lower strip. Confirmed empty slots are omitted. Keep the original slot number when there is a gap.
- Use `null` for an unreadable or ambiguous value and include an issue with its row and, for a buff, its slot. Include `candidates` only for an unresolved buff with useful matches, in best-match order. Use `gray: true` for a gray icon, `false` for a color icon, and `null` when the appearance is unclear, such as an obstructed slot.
- `ok` means the visible entries were read and `issues` is empty. `partial` means there is at least one issue. Keep the readable rows and fields in the same response. A scheduler result describes visible rows only and cannot establish that the entire in-game list was captured.
- Return `error` if the PNG cannot be decoded, the panel cannot be found, or the first version cannot handle the layout. The caller can display the results as a boss/difficulty table or a per-sequence buff list, with a review marker at the reported row or slot.

Example scheduler output for a capture with two visible rows:

```json
{
  "kind": "scheduler",
  "status": "ok",
  "bosses": [
    { "row": 1, "name": "파풀라투스", "difficulty": "카오스" },
    { "row": 2, "name": "스우", "difficulty": "하드" }
  ],
  "coverage": "visible-only",
  "issues": []
}
```

Example sequence output, showing an excerpt from the second capture:

```json
{
  "kind": "sequence",
  "status": "partial",
  "sequences": [
    {
      "row": 2,
      "name": "보스",
      "buffs": [
        { "slot": 6, "name": "VIP 버프 능력치", "gray": false },
        {
          "slot": 8,
          "name": null,
          "gray": true,
          "candidates": ["익스트림 블루", "익스트림 레드"]
        }
      ]
    }
  ],
  "issues": [{ "row": 2, "slot": 8, "field": "buff", "reason": "ambiguous" }]
}
```

## What the experiments verified

All three source images were original 1920 × 1080 captures. The scratch code and attachments are in Windows temporary folders and may expire. They are optional starting points rather than repository fixtures.

| Input | Result |
|---|---|
| Scheduler (`40bb6…png`) | The boss portraits and supplied difficulty badge PNGs matched all 12 visible boss/difficulty pairs. Resized mock badges matched all five references. The real capture covered Easy, Normal, Hard and Chaos; Extreme was seen only in the mock check. |
| Sequence, first capture (`94d18…png`) | Slot contrast separated all nine gray icons from empty slots at their known positions. The three gray VIP slots and one gray MVP slot had strong matches. Five gray slots on sequence 1 remained ambiguous. |
| Sequence, second capture (`02965…png`) | All 15 gray slots were detected. Eleven had strong item candidates and four in sequence 1 remained unresolved. The cursor produced one occupied-slot false positive in sequence 3. Tesseract.js in Edge read `보스`, `노블` and `Cash` correctly; it misread `사냥` and `진심도핑`. |

The scheduler experiment started at fixed coordinates and used a 53.45 px row pitch. The sequence experiment also used fixed coordinates. Neither experiment located the game panels or their cells from the screenshot. Scratch entry points under `%TEMP%/t06-maple-recognition-probe/` were `scheduler.py`, `verify_scheduler.py`, `ocr-second.cjs`, and `compare-second.py`. The source captures were under `%TEMP%/paseo-attachments-SIB6Hv/`.

## Assets

- [Boss portraits and index](../../public/maple/boss-icons/index.csv) and [boss catalog](../../data/boss-catalog.csv). Use the catalog to validate a recognized name/difficulty pair and preserve the catalog spelling.
- [Difficulty badge PNGs](../../public/maple/difficulty-badges/). At handoff these five supplied files are local and untracked: `easy.png.PNG`, `normal.PNG`, `hard.PNG`, `chaos.PNG`, and `extreme.PNG`. Match the complete badge against these references.
- [Buff icon PNGs](../../public/maple/doping-icons/). Derive grayscale comparison images from the color assets. Panel and slot-frame PNGs are optional reference material if detection from the screenshots proves unreliable.

## Proposed implementation

1. Locate each panel and its content area from visible cues at more than one scale. Start with the `MAPLE SCHEDULER` title and `보스 콘텐츠` header for the scheduler, and the `SEQUENCE` title and visible slot grid for the sequence panel. If there is no reliable panel match, return a status explaining that the panel could not be located.
2. Detect the actual visible rows and cells. For the scheduler, use the boss-row borders or portrait and badge locations to recover each row independently. For sequences, detect the slot borders and group cells by their vertical alignment and sequence row label. Measure each region from the image. Derive any dimensions used for comparison from the detected regions so the detector can tolerate irregular gaps, missing rows and changes in UI zoom or window position.
3. Normalize each crop to the size of its references. Match a scheduler portrait and full difficulty badge within the same row. For a sequence, read the name with browser OCR and compare each occupied cell against the color or grayscale buff references. Keep the visual gray state; it does not establish whether a buff is available or why it is gray.
4. Return ordered results with enough location information to flag an unreadable name, uncertain buff, missing badge, clipped row or cursor obstruction. Return visible scheduler rows and indicate when the list may continue beyond the capture. Keep screen processing in the browser and pass structured results to the consuming module.

## Open items

- Sequence names remain user-defined. Try a capture of the in-game name editor if it renders larger text, and allow the user to confirm names whose OCR is uncertain.
- The second capture's gray slots in sequences 2 and 3 labeled `익스트림 블루` were tentative. Blue narrowly beat Red on grayscale PNG comparison. The first capture's blue bottle strengthened the candidate, but the slots were never verified through a tooltip. Surface this as a choice when the variants remain close.
- For the first sequence capture, request details from the asset owner only for icons still needed after matching. Start with sequence 1 slots 8, 10–13 (gray), 7 and 9 (color), and the common icons in slots 1–5 on sequences 1–4. Ask for the in-game name and the original item or skill PNG, with the ID if available.

## Verification before handoff

- [ ] Re-run the original FHD scheduler fixture and match all 12 visible pairs. Confirm that a missed or clipped row does not shift the remaining results.
- [ ] Re-run both FHD sequence fixtures. Check reading order, gray-versus-empty detection, the second capture's cursor false positive, and the unresolved Extreme potion variant.
- [ ] Resize and translate the FHD samples to exercise scale and offset changes, including a 2560 × 1440 image. Label these as simulated checks.
- [ ] Obtain one original 2560 × 1440 PNG of each screen, uncropped and unscaled. Prefer a different window position where practical. Verify real QHD row and slot detection against those captures. If a real Extreme scheduler row becomes available, verify it too.
- [ ] Confirm that the consuming module can use the structured results and review uncertain items, with screenshot pixels kept in the browser.

Update `docs/ARCHITECTURE.md` when a module is added and `docs/STATUS.md` when this work resumes.
