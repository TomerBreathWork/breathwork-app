# Magic Balloon regression baseline

The reconstruction started from production main commit
`48496f8a0d6def677f4fb2f3b11231ea39feebe8`. Its development Chromium run
reported 333 passes, 96 failures, and 28 production-only skips across 457
tests. The production-only run reported 23 passes and five failures.
All 19 PWA and offline checks passed in that run.

## Known issues outside the release scope

- Many older browser checks expect Start Practice or configuration controls
  on the initial Home screen. The current app opens a practice chooser first.
  Other failures in the original full run included changed selectors,
  assertions, and timeouts. Use the case-by-case baseline log for comparison.
- Five production analytics cases in `tests/analytics.spec.ts` fail before
  their analytics assertions because Start Practice is unavailable on the
  initial chooser. These concern Strict Mode selections, the practice
  lifecycle, CSS and iOS standalone launch, and a blocked Google tag.
- Two Japanese accessibility cases in `tests/accessibility-fixes.spec.ts`
  reproduce at 320 × 568. The shared settings screen overflows horizontally,
  and keyboard focus can be obscured with the consent notice open at 200%
  text size. The shared Japanese library also has a hidden Back label.
  The Magic Balloon introduction has its own corrected Back label.
- The existing recorded-bowl lifecycle test is sensitive to when Pause is
  clicked relative to a queued cue. Its Resume offset assertion also failed
  on a rerun of the original production commit. The test can observe playback
  being queued before it begins, so a cue requeued on Resume can have a zero
  offset.
- The development server reports a Vite warning about importing
  `public/media/manifest.json` from JavaScript. The production build succeeds.

The Stage 4 review passed 160 unit tests, the Magic Balloon browser checks,
and all 19 existing PWA checks. During the refinements, an existing offline
bowl test timed out in fixture teardown under concurrent execution, then
passed on an isolated rerun.
