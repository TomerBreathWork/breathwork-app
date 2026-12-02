import test from "node:test";
import assert from "node:assert/strict";
import { cycleMilliseconds, finishAt, phaseAt } from "./engine.ts";
import {
  magicBalloonIsRelease, magicBalloonRhythm, magicBalloonSize, magicBalloonTransition,
} from "./magic-balloon.ts";
import {
  loadMagicBalloonSettings, magicBalloonSessionSettings, normalizeMagicBalloonSettings,
  saveMagicBalloonSettings, magicBalloonSettingsKey,
} from "./magic-balloon-settings.ts";
import { magicBalloonSoundSet } from "./magic-balloon-audio.ts";
import { readDraft } from "./navigation.ts";

const sizeAt = (time, rhythm, reduced = false) => {
  const phase = phaseAt(time, rhythm);
  return magicBalloonSize({ ...phase, duration: rhythm[phase.index] }, reduced);
};

test("all 50 independent timing combinations preserve fixed silent transition windows and complete cycles", () => {
  for (let inhale = 2; inhale <= 6; inhale++) {
    for (let exhale = 3; exhale <= 12; exhale++) {
      const rhythm = magicBalloonRhythm([inhale, 15, exhale, 30]);
      assert.deepEqual(rhythm, [inhale, .5, exhale, .5]);
      const inhaleEnd = inhale * 1000;
      const exhaleEnd = inhaleEnd + 500 + exhale * 1000;
      const cycle = cycleMilliseconds(rhythm);
      assert.equal(cycle, exhaleEnd + 500);
      for (const [elapsed, index] of [
        [0, 0], [inhaleEnd - 1, 0], [inhaleEnd, 1], [inhaleEnd + 499, 1],
        [inhaleEnd + 500, 2], [exhaleEnd - 1, 2], [exhaleEnd, 3], [cycle - 1, 3], [cycle, 0],
      ]) {
        const phase = phaseAt(elapsed, rhythm);
        assert.equal(phase.index, index);
        assert.equal(magicBalloonTransition(phase.index), index === 1 || index === 3);
      }
      const finish = finishAt(1, rhythm);
      assert.equal(finish % cycle, 0);
      assert(finish >= 60000 && finish < 60000 + cycle);
      const fourth = cycle * 3;
      const releaseMs = Math.min(3, inhale) * 1000;
      assert.equal(sizeAt(fourth, rhythm), 1);
      assert.equal(sizeAt(fourth + releaseMs / 2, rhythm), .635);
      assert(sizeAt(fourth + releaseMs - 10, rhythm) > .27);
      assert.equal(sizeAt(fourth + releaseMs, rhythm), .27);
      assert.equal(sizeAt(fourth + inhaleEnd, rhythm), .27);
      assert.equal(sizeAt(fourth + inhaleEnd + 499, rhythm), .27);
    }
  }
  assert.equal(finishAt(1, magicBalloonRhythm()), 63000);
});

test("three inflation endpoints remain level until the next active cue", () => {
  const rhythm = magicBalloonRhythm();
  for (const [breath, initial, final] of [[0, .27, .49], [1, .49, .73], [2, .73, 1]]) {
    const t = breath * 9000;
    assert.equal(sizeAt(t + 3000, rhythm), initial);
    assert.equal(sizeAt(t + 3499, rhythm), initial);
    assert.equal(sizeAt(t + 3500, rhythm), initial);
    assert(sizeAt(t + 6000, rhythm) > initial && sizeAt(t + 6000, rhythm) < final);
    assert.equal(sizeAt(t + 8500, rhythm), final);
    assert.equal(sizeAt(t + 8999, rhythm), final);
    assert.equal(sizeAt(t + 8000, rhythm, true), initial);
    assert.equal(sizeAt(t + 8500, rhythm, true), final);
  }
  assert.equal(sizeAt(27000, rhythm, true), .27);
  assert.equal(sizeAt(36000, rhythm), .49);
  assert(magicBalloonIsRelease("3-0") && magicBalloonIsRelease("6-0"));
});

test("Option A selects exactly one cue for each active phase and none during transitions", () => {
  const set = magicBalloonSoundSet({ id: "bowls" });
  const urls = [];
  const rhythm = magicBalloonRhythm();
  for (let elapsed = 0; elapsed < 36000; elapsed += 500) {
    const phase = phaseAt(elapsed, rhythm);
    const cue = set.phaseCues.at(phase);
    if (magicBalloonTransition(phase.index)) assert.equal(cue, undefined);
    if (phase.progress === 0 && cue) urls.push(decodeURIComponent(cue.url.split("/").at(-1)));
  }
  assert.deepEqual(urls, [
    "nose inhale master(1).mp3", "baloon long master(1).mp3",
    "nose inhale master(1).mp3", "baloon long master(1).mp3",
    "nose inhale master(1).mp3", "baloon long master(1).mp3",
    "baloon empty master(1).mp3", "baloon long master(1).mp3",
  ]);
});

test("Magic Balloon settings persist separately and history sanitizes edited durations", () => {
  const previous = globalThis.localStorage;
  const store = new Map([["still-settings", "adult"], ["breath-flow-bee-settings", "bee"], ["breath-flow-kids-settings", "flower"]]);
  globalThis.localStorage = { getItem: key => store.get(key), setItem: (key, value) => store.set(key, value) };
  try {
    assert.deepEqual(loadMagicBalloonSettings(), { rhythm: [3,.5,5,.5], minutes: 1 });
    const edited = { rhythm: [6,8,3,9], minutes: 7 };
    saveMagicBalloonSettings(edited);
    assert.equal(JSON.parse(store.get(magicBalloonSettingsKey)).version, 1);
    const adult = { sound: "silent", rhythm: [5,0,5,0], minutes: 3, volume: .6 };
    const profile = magicBalloonSessionSettings(adult, loadMagicBalloonSettings());
    assert.deepEqual(readDraft(profile), { preset: "custom", practiceId: "magic-balloon", rhythm: [6,.5,3,.5], minutes: 7 });
    assert.equal(profile.sound, "silent");
    assert.deepEqual(adult.rhythm, [5,0,5,0]);
    assert.deepEqual(Array.from(store.values()).slice(0, 3), ["adult","bee","flower"]);
    assert.deepEqual(normalizeMagicBalloonSettings({ rhythm: [12,9,-4,7], minutes: 123 }),
      { rhythm: [6,.5,3,.5], minutes: 120 });
  } finally {
    globalThis.localStorage = previous;
  }
});
