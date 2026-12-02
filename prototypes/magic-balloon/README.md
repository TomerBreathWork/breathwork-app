# Magic Balloon visual checkpoint

Stage 2 V2 was approved on 2026-12-02. This standalone renderer uses the
approved layers and has no application entry point.

## Render the approved silent preview

Use Python 3 with Pillow, FFmpeg with libx264, and the DejaVu fonts from
`/usr/share/fonts/truetype/dejavu`.

```sh
python prototypes/magic-balloon/render_visual.py /tmp/magic-balloon-v2.mp4
```

The default preview uses a three-second inhale and six-second exhale. The
renderer also accepts `--inhale` and `--exhale` in whole seconds. The countdown
uses the app convention of rounding the one-minute setting up to a whole breath.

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
exhales. In between it holds its size. The release begins at the start of
the fourth inhale and eases to 27% over 1.6 seconds. The boy and opening stay
fixed. The next exhale begins a new three-inflation sequence.

The review MP4s and original source archives are stored separately.
