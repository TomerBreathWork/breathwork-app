# Magic Balloon timing and visual checkpoint

The standalone prototype uses the approved Stage 2 V2 layers and the
gentle transitions approved on 2026-12-02.

## Render the approved silent preview

Use Python 3 with Pillow, FFmpeg with libx264, and the DejaVu fonts from
`/usr/share/fonts/truetype/dejavu`.

```sh
python prototypes/magic-balloon/render_visual.py /tmp/magic-balloon-timing.mp4
```

## Breathing rhythm and settings

The default cycle is a 3-second inhale, a 0.5-second gentle transition, a
5-second exhale, and a 0.5-second gentle transition. Both transitions are
fixed. The scene stays still and silent during them. The phase label,
breathing instruction, and phase countdown are hidden.

Parents can adjust inhale and exhale duration independently. The prototype
represents the settings with `--inhale` (2–6 seconds), `--exhale` (3–12
seconds), and `--minutes` (default 1, range 1–120). All three accept whole
numbers. The transitions count toward elapsed session time. As in Breath
Flow, the session ends at the first complete cycle at or after the
selected duration. The default cycle lasts 9 seconds, so the one-minute
setting completes at 1:03. The renderer shows the opening sequence.

## Layers and reconstruction

The layer source is `uploaded-boy/original_reference.png` from the recovery
kit. The original illustration and supplied archives were preserved unchanged.
All four derived layers share the same 1254 × 1254 canvas.

- **Watercolor sky.** Hidden areas were reconstructed from neighboring sky
  colors and paper grain from the original.
- **Fixed boy and opening.** The manual mask retains the original visible
  paint, including the face, hands, clothing, and balloon opening. It
  simplifies some fine hair wisps.
- **Coral balloon.** Adjacent balloon texture repairs the area hidden behind
  the hand. The approved tonal recolor retains the highlights and cool
  reflections.
- **Pastel balloon.** The same repaired body in the original color direction,
  retained for comparison.

Inside the circle, draw the sky, translucent water, one balloon body, and
the fixed boy in that order. Scale only the body about the registered mouth
position. The artwork is independent of the phase label and countdown.

## Approved motion

Water height matches the shared `BreathingCircle` phase mapping. It rises
linearly from empty to full during inhale and falls linearly during exhale.
The balloon starts at 27% scale and reaches 49%, 73%, and 100% after successive
exhales. Between inflations it keeps its size. Each transition preserves
the finished phase's water level and balloon size. The release begins at
the start of the fourth inhale and eases back to 27%. The boy and opening
stay fixed. The next exhale begins a new three-inflation sequence.

## Provisional sound and release timing

Option A is the selected release policy. Use the Balloon Empty sound alone
on the release inhale. A nose cue is planned for ordinary inhales and an
inflation cue for exhales. The current recordings are provisional pending
possible longer versions. Keep audio phase-aligned, with gentle fades
where needed and silence during the transitions.

The current visual release duration is 1.6 seconds, set by `RELEASE_SECONDS`
in the renderer. It can be retuned for the final release recording and
is capped at the selected inhale duration. Audio integration and narration
are pending. The review MP4s, recordings, and original source archives are
stored separately.
