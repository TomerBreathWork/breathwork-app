import { phaseAt, phaseMilliseconds, validRhythm, type Rhythm } from "./engine.ts";
import { phaseRoles, type SoundSet } from "./audio-types.ts";
import { calibratedSampleGain, samplePeakEnvelope, SAMPLE_OUTPUT_PEAK } from "./sample-level.ts";

interface CueLimit { phaseEnd: number; gain: number }
interface Voice {
  source: AudioBufferSourceNode;
  gain: GainNode;
  buffer: AudioBuffer;
  key: string | null;
  start: number;
  offset: number;
  end: number;
  limit?: CueLimit;
}
interface PausedVoice { buffer: AudioBuffer; key: string; offset: number; limit?: CueLimit }
interface Timeline {
  set: SoundSet;
  rhythm: Rhythm;
  end: number;
  wallOrigin: number;
  audioOrigin: number;
  cursor: number;
}

/** Recorded phase cues: one independent source per event, with the sample's own
 * attack and decay. Phase boundaries never automate or stop another voice.
 * The retained synthesis engine in audio.ts is deliberately not used here. */
export class SampleAudio {
  private context?: AudioContext;
  private master?: GainNode;
  private mix?: GainNode;
  private muteGate?: GainNode;
  private buffers = new Map<string, AudioBuffer>();
  private envelopes = new Map<string, Float64Array>();
  private calibration?: { key: string; gain: number };
  private loading = new Map<string, Promise<void>>();
  private voices = new Set<Voice>();
  private paused: PausedVoice[] = [];
  private seen = new Set<string>();
  private timeline?: Timeline;
  private timer?: ReturnType<typeof setInterval>;
  private volume = 1;
  private muted = false;
  private releaseUntil = 0;
  private loadState: "recorded" | "partial" | "unavailable" = "unavailable";
  get recordingStatus() { return this.loadState; }

  private ensureContext() {
    this.context ??= new AudioContext();
    if (!this.master) {
      this.master = this.context.createGain();
      this.master.gain.value = this.volume;
      this.muteGate = this.context.createGain();
      this.muteGate.gain.value = this.muted ? 0 : 1;
      this.mix = this.context.createGain();
      this.mix.gain.value = 1;
      this.master.connect(this.mix);
      this.mix.connect(this.muteGate);
      this.muteGate.connect(this.context.destination);
    }
    return this.context;
  }
  async unlock() {
    try { await this.ensureContext().resume(); }
    catch { /* Unsupported/blocked audio must not interrupt the breathing clock. */ }
  }
  async warmup(set: SoundSet, rhythm?: Rhythm) { await this.prepare(set, rhythm); }
  async prepare(set: SoundSet, rhythm?: Rhythm) {
    let context: AudioContext;
    try { context = this.ensureContext(); }
    catch { this.loadState = "unavailable"; return; }
    const sources = set.phaseCues?.sources ?? phaseRoles.map(role => set.recordings[role]);
    await Promise.all([...new Set(sources.filter((url): url is string => Boolean(url)))].map(url => {
      if (this.buffers.has(url)) return;
      let pending = this.loading.get(url);
      if (!pending) {
        pending = (async () => {
          try {
            const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
            if (!response.ok) throw new Error("Recording unavailable");
            const buffer = await context.decodeAudioData(await response.arrayBuffer());
            this.buffers.set(url, buffer);
            if (!set.phaseCues) this.envelopes.set(url, samplePeakEnvelope(buffer));
            this.calibration = undefined;
          } catch { /* Keep available samples; never substitute synthesized notes. */ }
        })().finally(() => this.loading.delete(url));
        this.loading.set(url, pending);
      }
      return pending;
    }));
    const loaded = sources.filter(url => url && this.buffers.has(url)).length;
    this.loadState = loaded === sources.length ? "recorded" : loaded ? "partial" : "unavailable";
    // Analysis is silent and normally completed on Settings/before preparation
    // ends. Do not apply gain here: preparing cannot change active voice levels.
    if (!set.phaseCues && rhythm && validRhythm(rhythm)) this.levelFor(set, rhythm);
  }
  private levelFor(set: SoundSet, rhythm: Rhythm) {
    const urls = phaseRoles.map(role => set.recordings[role] ?? "");
    const key = JSON.stringify([urls, rhythm.map(phaseMilliseconds)]);
    if (this.calibration?.key !== key)
      this.calibration = { key, gain: calibratedSampleGain(urls.map(url => this.envelopes.get(url) ?? []), rhythm) };
    return this.calibration.gain;
  }
  setVolume(value: number) {
    this.volume = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 1;
    if (this.context && this.master)
      this.master.gain.setTargetAtTime(this.volume, this.context.currentTime, 0.05);
  }
  setMuted(muted: boolean) {
    if (this.muted === muted) return;
    this.muted = muted;
    const c = this.context;
    if (c && this.muteGate) {
      const gain = this.muteGate.gain;
      const held = gain.value;
      gain.cancelScheduledValues(c.currentTime);
      gain.setValueAtTime(held, c.currentTime);
      gain.linearRampToValueAtTime(muted ? 0 : 1, c.currentTime + 0.01);
    }
    if (muted) {
      // Discard already-triggered tails. Unmute never resumes/replays them.
      this.paused = [];
      for (const voice of this.voices) {
        if (voice.key && c && voice.start > c.currentTime) this.seen.delete(voice.key);
        this.release(voice);
      }
      if (this.timeline) this.timeline.cursor = this.elapsed();
    }
    this.pump();
  }
  private elapsed() {
    return this.timeline ? Math.max(0, performance.now() - this.timeline.wallOrigin) : 0;
  }
  private play(buffer: AudioBuffer, key: string | null, requestedAt: number, offset = 0, resuming = false, limit?: CueLimit) {
    const c = this.context;
    if (!c || !this.master || c.state !== "running" || this.muted || offset >= buffer.duration) return;
    // One rendering quantum of lead avoids accidentally scheduling in the past.
    const at = Math.max(requestedAt, c.currentTime + ("baseLatency" in c ? 128 / c.sampleRate : 0), this.releaseUntil);
    const remaining = buffer.duration - offset;
    const duration = limit && this.timeline
      ? Math.min(remaining, this.timeline.audioOrigin + limit.phaseEnd / 1000 - at)
      : remaining;
    if (duration <= 0) return;
    const gain = c.createGain();
    const source = c.createBufferSource();
    source.buffer = buffer;
    source.loop = false;
    source.connect(gain); gain.connect(this.master);
    gain.gain.value = resuming ? 0 : 1;
    if (limit) {
      // Keep the approved attacks and levels. Fade either to the natural end
      // or before the end of the active phase, including after a resume.
      const attack = Math.min(resuming ? 0.004 : 0.012, duration / 2);
      const tail = Math.min(duration < remaining ? 0.15 : 0.03, duration / 2);
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(limit.gain, at + attack);
      gain.gain.setValueAtTime(limit.gain, at + duration - tail);
      gain.gain.linearRampToValueAtTime(0, at + duration);
    } else if (resuming) {
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(1, at + Math.min(0.004, buffer.duration - offset));
    }
    const voice: Voice = { source, gain, buffer, key, start: at, offset, end: at + duration, limit };
    this.voices.add(voice);
    source.onended = () => {
      source.disconnect(); gain.disconnect(); this.voices.delete(voice);
    };
    if (limit) source.start(at, offset, duration);
    else source.start(at, offset); // Preserve complete tails for the existing bowls.
  }
  private release(voice: Voice) {
    const c = this.context;
    if (!c) return;
    const now = c.currentTime;
    const end = voice.start > now ? now : Math.max(now, Math.min(voice.end, now + 0.02));
    const held = voice.gain.gain.value;
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setValueAtTime(held, now);
    voice.gain.gain.linearRampToValueAtTime(0, end);
    this.releaseUntil = Math.max(this.releaseUntil, end);
    try { voice.source.stop(end); } catch { /* Already ended. */ }
    this.voices.delete(voice);
  }
  private cancelTimer() {
    if (this.timer !== undefined) clearInterval(this.timer);
    this.timer = undefined;
  }
  private pump = () => {
    const timeline = this.timeline, c = this.context;
    if (!timeline || !c) return;
    const now = this.elapsed();
    if (now >= timeline.end) { this.finish(); return; }
    // Never replay a backlog after a main-thread stall. Muted events are marked
    // only at their boundary, so unmuting before a future phase can still cue it.
    timeline.cursor = Math.max(timeline.cursor, now);
    const suppressed = this.muted || c.state !== "running";
    const horizon = suppressed ? now : now + 250;
    let queued = 0;
    while (timeline.cursor < timeline.end && timeline.cursor <= horizon && queued++ < 64) {
      const phase = phaseAt(timeline.cursor, timeline.rhythm);
      const boundary = Math.round(timeline.cursor + phase.remaining * 1000);
      const start = boundary - phaseMilliseconds(timeline.rhythm[phase.index]);
      if (suppressed && start > now) break;
      if (!this.seen.has(phase.key)) {
        this.seen.add(phase.key);
        const policy = timeline.set.phaseCues;
        const cue = policy?.at(phase);
        const url = policy ? cue?.url : timeline.set.recordings[phaseRoles[phase.index]];
        const buffer = url ? this.buffers.get(url) : undefined;
        if (buffer && start >= now - 250)
          this.play(buffer, phase.key, timeline.audioOrigin + start / 1000, 0, false,
            cue && { phaseEnd: Math.min(boundary, timeline.end), gain: cue.gain });
      }
      timeline.cursor = boundary;
    }
  };
  run(set: SoundSet, rhythm: Rhythm, elapsedMs: number, endMs: number) {
    // Harmless repeated calls (including React renders) do not reset the ledger.
    if (this.timeline || !this.context || this.context.state !== "running" || !validRhythm(rhythm) || elapsedMs >= endMs) return;
    for (const voice of this.voices) if (voice.key === null) this.release(voice);
    // Set once for this complete rhythm, before any source starts. Neither phase
    // transitions nor the live voice count ever alter this fixed mix level.
    this.mix!.gain.value = set.phaseCues ? 1 : this.levelFor(set, rhythm);
    this.timeline = {
      set, rhythm: [...rhythm], end: endMs, cursor: elapsedMs,
      wallOrigin: performance.now() - elapsedMs,
      audioOrigin: this.context.currentTime - elapsedMs / 1000,
    };
    if (!this.muted) for (const voice of this.paused)
      this.play(voice.buffer, voice.key, this.context.currentTime, voice.offset, true, voice.limit);
    this.paused = [];
    this.timer = setInterval(this.pump, 25);
    this.pump();
  }
  pause() {
    if (!this.timeline) return;
    this.cancelTimer(); this.timeline = undefined;
    const c = this.context;
    if (!c) return;
    // Idempotent: a React status effect must not erase the saved paused voices.
    if (this.voices.size === 0) return;
    this.paused = [];
    for (const voice of this.voices) {
      if (voice.key) {
        if (voice.start > c.currentTime) this.seen.delete(voice.key);
        else if (!this.muted && voice.end > c.currentTime)
          this.paused.push({ buffer: voice.buffer, key: voice.key, offset: voice.offset + c.currentTime - voice.start, limit: voice.limit });
      }
      this.release(voice);
    }
  }
  finish() {
    this.cancelTimer(); this.timeline = undefined; this.paused = [];
    // Normal completion leaves already-started samples to finish their decay.
    for (const voice of this.voices)
      if (this.context && voice.start > this.context.currentTime) this.release(voice);
  }
  stop() {
    this.cancelTimer(); this.timeline = undefined; this.paused = []; this.seen.clear();
    for (const voice of this.voices) this.release(voice);
  }
  preview(set: SoundSet) {
    for (const voice of this.voices) if (voice.key === null) this.release(voice);
    const url = set.recordings.inhale, buffer = url ? this.buffers.get(url) : undefined;
    if (buffer) {
      let peak = 0;
      for (const value of this.envelopes.get(url!) ?? []) peak = Math.max(peak, value);
      this.mix!.gain.value = peak > 0 ? SAMPLE_OUTPUT_PEAK / peak : 1;
      this.play(buffer, null, this.context?.currentTime ?? 0);
    }
  }
}
