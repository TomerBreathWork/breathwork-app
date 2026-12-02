# Magic Balloon reconstruction and release notes

Magic Balloon is available in Kids in Hebrew, English, and Japanese. The
application uses the approved Stage 2 V2 artwork and the approved Stage 4
integration and layout refinements. The standalone Python renderer preserves
the earlier visual checkpoint.

## Render the earlier silent prototype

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
The application keeps the Magic Balloon profile separate from adult settings
and from the other Kids profiles. Parent guidance is collapsed by default.
The introduction and settings share a scroll area between Back and Start.
The Kids library shows the approved localized descriptions and thumbnail.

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
the start of the fourth inhale and eases back to 27% over the shorter of
three seconds and the selected inhale duration. The boy, hands, and balloon
opening stay fixed. The balloon stays at its released size until the next
exhale, which begins a new three-inflation sequence. The app's
`magicBalloonReleaseSeconds` in `src/magic-balloon.ts` sets the target.
The archived standalone renderer retains its earlier 1.6-second release.

## Narration, breathing sounds, and offline

The original Hebrew introduction recording by Mia plays on the first Hebrew
visit when voice guidance is enabled. Pause, Resume, Skip, and Replay use the
shared narration controller. Magic Balloon stores its own narration preference.
English and Japanese introductions are text-only. Preparation and breathing
cues start separately from narration. The production service worker precaches
the artwork, all three breathing cues, and narration for offline use.

The initial public release uses the original recordings as provided. A
nose cue plays on ordinary inhales and the balloon inflation cue plays on
exhales. Option A plays only the Balloon Empty recording on the release
inhale. Cues are phase-aligned, with gentle fades where needed and silence
during transitions.

## Future audio update

Longer nose inhalation, balloon inflation, and balloon deflation recordings
may be provided separately. The current Balloon Empty recording lasts about
1.64 seconds. The difference between its length and the visual release is
approved for this release. The audio policy and recording URLs are isolated
in `src/magic-balloon-audio.ts` so replacement and final synchronization can
be handled in a future update.

Review MP4s and source archives are stored separately. See the
[regression baseline](baseline.md) for known issues outside this release.
