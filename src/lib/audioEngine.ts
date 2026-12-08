import type { MusicPresetId } from '../types/studio';

/**
 * Broadcast-grade voice mastering DSP:
 * a) Computes active RMS ignoring near-silences (< 0.005).
 * b) Applies automatic gain to lock every scene cleanly to target RMS 0.125 (-18 dBFS).
 * c) Applies a smooth Math.tanh soft limiter with ceiling at 0.89 (-1 dBFS) to prevent any clipping.
 */
export function normalizeVoiceBuffer(samples: Float32Array): Float32Array {
  const SILENCE_FLOOR = 0.005;
  const TARGET_RMS = 0.125; // -18 dBFS
  const CEILING = 0.89; // -1 dBFS

  let sumSquares = 0;
  let activeCount = 0;
  for (let i = 0; i < samples.length; i++) {
    const absVal = Math.abs(samples[i]);
    if (absVal >= SILENCE_FLOOR) {
      sumSquares += samples[i] * samples[i];
      activeCount++;
    }
  }

  if (activeCount === 0 || sumSquares === 0) {
    return samples;
  }

  const currentRms = Math.sqrt(sumSquares / activeCount);
  const gain = Math.min(10, Math.max(0.15, TARGET_RMS / currentRms));

  for (let i = 0; i < samples.length; i++) {
    const amplified = samples[i] * gain;
    samples[i] = CEILING * Math.tanh(amplified / CEILING);
  }

  return samples;
}

/**
 * Strict DAW scene duration rule:
 * Guarantees every scene lasts at least voiceBuffer.duration + 0.35s and never under 4.0s
 * so visual transitions never clip a narration phrase before it completes.
 */
export function computeSceneDuration(
  voiceBuffer?: AudioBuffer | null,
  fallbackSeconds = 4.0
): number {
  const minDur = voiceBuffer
    ? Math.max(voiceBuffer.duration + 0.35, 4.0)
    : Math.max(fallbackSeconds, 4.0);
  // Round UP to 2 decimals so duration is strictly >= Math.max(voiceBuffer.duration + 0.35, 4.0)
  return Math.ceil(minDur * 100) / 100;
}

/**
 * Decodes Gemini TTS Base64 payload into a broadcast-mastered, click-free DAW AudioBuffer:
 * 1. Handles raw headerless Int16 LE PCM (24000 Hz) or optional RIFF/WAV header.
 * 2. Normalizes active speech RMS to 0.125 (-18 dBFS) with soft tanh ceiling 0.89 (-1 dBFS).
 * 3. Applies 15ms micro fade-in at the first audible sound and 25ms micro fade-out at the end.
 * 4. Pads with 0.15s leading silence and 0.45s trailing silence for seamless sample-accurate playback.
 */
export function decodeGeminiPcmToAudioBuffer(
  audioContext: AudioContext,
  base64Audio: string,
  sampleRate = 24000
): AudioBuffer {
  const binaryString = atob(base64Audio);
  const byteLength = binaryString.length;
  const bytes = new Uint8Array(byteLength);
  for (let i = 0; i < byteLength; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }

  // Detect optional RIFF WAV header ("RIFF") just in case
  let dataOffset = 0;
  let detectedSampleRate = sampleRate;
  if (
    byteLength > 44 &&
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46 // F
  ) {
    const headerView = new DataView(bytes.buffer, bytes.byteOffset, byteLength);
    detectedSampleRate = headerView.getUint32(24, true) || sampleRate;
    let pos = 12;
    while (pos + 8 <= byteLength) {
      const id =
        String.fromCharCode(bytes[pos]) +
        String.fromCharCode(bytes[pos + 1]) +
        String.fromCharCode(bytes[pos + 2]) +
        String.fromCharCode(bytes[pos + 3]);
      const chunkSize = headerView.getUint32(pos + 4, true);
      if (id === 'data') {
        dataOffset = pos + 8;
        break;
      }
      pos += 8 + chunkSize;
    }
    if (dataOffset === 0) dataOffset = 44;
  }

  const pcmByteLength = Math.floor((byteLength - dataOffset) / 2) * 2;
  const rawSampleCount = Math.max(1, pcmByteLength / 2);
  const rawSamples = new Float32Array(rawSampleCount);

  // Little-endian Int16 -> Float32 conversion
  const view = new DataView(bytes.buffer, bytes.byteOffset + dataOffset, pcmByteLength);
  for (let i = 0; i < rawSampleCount; i++) {
    const int16 = view.getInt16(i * 2, true);
    rawSamples[i] = int16 / 32768.0;
  }

  // Master voice level to -18 dBFS RMS with -1 dBFS tanh soft ceiling
  normalizeVoiceBuffer(rawSamples);

  // Locate first and last audible sample (threshold 0.0005 preserves soft consonants/fricatives)
  const AUDIBLE_THRESHOLD = 0.0005;
  let firstSoundIdx = 0;
  while (firstSoundIdx < rawSampleCount && Math.abs(rawSamples[firstSoundIdx]) < AUDIBLE_THRESHOLD) {
    rawSamples[firstSoundIdx] = 0;
    firstSoundIdx++;
  }
  if (firstSoundIdx >= rawSampleCount) {
    firstSoundIdx = 0;
  }

  let lastSoundIdx = rawSampleCount - 1;
  while (lastSoundIdx > firstSoundIdx && Math.abs(rawSamples[lastSoundIdx]) < AUDIBLE_THRESHOLD) {
    rawSamples[lastSoundIdx] = 0;
    lastSoundIdx--;
  }

  // Apply 15ms micro fade-in at the first audible sound to eliminate start clicks
  const fadeInSamples = Math.min(
    lastSoundIdx - firstSoundIdx + 1,
    Math.max(1, Math.round(detectedSampleRate * 0.015))
  );
  for (let i = 0; i < fadeInSamples; i++) {
    rawSamples[firstSoundIdx + i] *= i / fadeInSamples;
  }

  // Apply 25ms micro fade-out at the end of speech to eliminate tail clicks or abrupt cuts
  const fadeOutSamples = Math.min(
    lastSoundIdx - firstSoundIdx + 1,
    Math.max(1, Math.round(detectedSampleRate * 0.025))
  );
  const fadeOutStart = lastSoundIdx - fadeOutSamples + 1;
  for (let i = 0; i < fadeOutSamples; i++) {
    rawSamples[fadeOutStart + i] *= 1 - (i + 1) / fadeOutSamples;
  }

  // Pad with 0.15s silence at the start and 0.45s silence at the end
  const leadSilenceSamples = Math.round(detectedSampleRate * 0.15);
  const tailSilenceSamples = Math.round(detectedSampleRate * 0.45);
  const totalSamples = leadSilenceSamples + rawSampleCount + tailSilenceSamples;

  const audioBuffer = audioContext.createBuffer(1, totalSamples, detectedSampleRate);
  const channelData = audioBuffer.getChannelData(0);
  // channelData is zero-initialized by Web Audio; copy mastered speech right after 0.15s lead silence
  channelData.set(rawSamples, leadSilenceSamples);

  return audioBuffer;
}

/**
 * Sample-accurate, uninterrupted DAW background music synthesizer.
 * Runs on its own parallel musicBus from second 0 to totalDuration with a 1.0s fade-in
 * at video start and a 1.5s fade-out at the end of the last scene.
 * Never restarts or interrupts on scene changes.
 */
export class AmbientMusicSynth {
  private ctx: AudioContext;
  private volumeGain: GainNode;
  private sessionEnvelopeGain: GainNode | null = null;
  private activeNodes: AudioNode[] = [];
  private oscillators: OscillatorNode[] = [];
  private currentPreset: MusicPresetId = 'none';
  private volume = 0.15;

  constructor(ctx: AudioContext, musicBusTarget: AudioNode) {
    this.ctx = ctx;
    this.volumeGain = ctx.createGain();
    this.volumeGain.gain.value = this.volume;
    this.volumeGain.connect(musicBusTarget);
  }

  public setVolume(vol: number) {
    this.volume = Math.min(1, Math.max(0, vol));
    try {
      const now = this.ctx.currentTime;
      this.volumeGain.gain.setTargetAtTime(this.volume, now, 0.08);
    } catch {
      // ignore if context closed
    }
  }

  public start(
    preset: MusicPresetId,
    volume: number,
    ctxStartTime: number,
    seekOffset: number,
    totalDuration: number
  ) {
    this.stop();
    this.currentPreset = preset;
    this.volume = Math.min(1, Math.max(0, volume));
    if (preset === 'none') return;

    const remaining = Math.max(0.2, totalDuration - seekOffset);
    const ctxEndTime = ctxStartTime + remaining;

    // Set user volume smoothly without touching DAW envelope
    const now = this.ctx.currentTime;
    this.volumeGain.gain.cancelScheduledValues(now);
    this.volumeGain.gain.setValueAtTime(this.volume, now);

    // Fresh per-session envelopeGain so prior stop() fade-outs never collide with a new start()
    const sessionEnvelope = this.ctx.createGain();
    sessionEnvelope.gain.setValueAtTime(0.0001, now);
    sessionEnvelope.connect(this.volumeGain);
    this.sessionEnvelopeGain = sessionEnvelope;

    // Schedule exact DAW envelope: 1.0s fade-in at video start (t=0..1.0s), 1.5s fade-out at video end
    const env = sessionEnvelope.gain;
    let fadeInEnd = ctxStartTime + 0.08;
    if (seekOffset < 1.0) {
      const initialLevel = seekOffset <= 0.01 ? 0.0001 : Math.max(0.0001, seekOffset / 1.0);
      const remainingFadeIn = Math.max(0.05, 1.0 - seekOffset);
      fadeInEnd = Math.min(ctxEndTime, ctxStartTime + remainingFadeIn);
      env.setValueAtTime(initialLevel, ctxStartTime);
      env.linearRampToValueAtTime(1.0, fadeInEnd);
    } else {
      fadeInEnd = Math.min(ctxEndTime, ctxStartTime + 0.08);
      env.setValueAtTime(0.0001, ctxStartTime);
      env.linearRampToValueAtTime(1.0, fadeInEnd);
    }

    const fadeOutDuration = Math.min(1.5, Math.max(0.15, remaining * 0.4));
    const fadeOutStart = Math.max(fadeInEnd, ctxEndTime - fadeOutDuration);
    env.setValueAtTime(1.0, fadeOutStart);
    env.linearRampToValueAtTime(0.0001, ctxEndTime);

    if (preset === 'zen-432') {
      this.scheduleZen432(sessionEnvelope, ctxStartTime, ctxEndTime, seekOffset);
    } else if (preset === 'acoustic-bright') {
      this.scheduleAcousticBright(sessionEnvelope, ctxStartTime, ctxEndTime, seekOffset);
    }
  }

  private scheduleZen432(
    target: AudioNode,
    ctxStartTime: number,
    ctxEndTime: number,
    seekOffset: number
  ) {
    // Tuned to A = 432 Hz: warm Dmaj7 / F#m pad harmonics
    const freqs = [144.16, 216.0, 288.33, 363.27];
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 680;
    filter.Q.value = 0.7;

    // Slow breathing LFO on lowpass cutoff
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.09;
    lfoGain.gain.value = 240;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(ctxStartTime);
    lfo.stop(ctxEndTime + 0.1);
    this.oscillators.push(lfo);
    this.activeNodes.push(lfoGain, filter);

    filter.connect(target);

    freqs.forEach((freq, idx) => {
      const oscA = this.ctx.createOscillator();
      const oscB = this.ctx.createOscillator();
      const voiceGain = this.ctx.createGain();

      oscA.type = idx === 0 ? 'sine' : 'triangle';
      oscB.type = 'sine';
      oscA.frequency.value = freq;
      oscB.frequency.value = freq * (idx % 2 === 0 ? 1.003 : 0.997);

      voiceGain.gain.value = idx === 0 ? 0.28 : 0.16;

      oscA.connect(voiceGain);
      oscB.connect(voiceGain);
      voiceGain.connect(filter);

      oscA.start(ctxStartTime);
      oscB.start(ctxStartTime);
      oscA.stop(ctxEndTime + 0.1);
      oscB.stop(ctxEndTime + 0.1);
      this.oscillators.push(oscA, oscB);
      this.activeNodes.push(voiceGain);
    });

    // Sample-accurate pre-scheduled singing-bowl harmonic bells every 4.8s across timeline
    const bellNotes = [576.65, 648.0, 726.53, 864.0]; // D5, E5, F#5, A5 at 432Hz
    const bellStepSec = 4.8;
    const firstStep = Math.ceil(seekOffset / bellStepSec);
    const maxEndSec = Math.min(ctxEndTime, ctxStartTime + 300);

    for (let step = firstStep; ; step++) {
      const timelinePos = step * bellStepSec;
      const t = ctxStartTime + (timelinePos - seekOffset);
      if (t >= maxEndSec - 0.5) break;

      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = bellNotes[step % bellNotes.length];

      const noteEnd = Math.min(t + 4.4, ctxEndTime + 0.05);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.09, Math.min(t + 0.35, noteEnd));
      g.gain.exponentialRampToValueAtTime(0.0001, Math.max(t + 0.4, Math.min(t + 4.2, noteEnd)));

      osc.connect(g);
      g.connect(target);
      osc.start(t);
      osc.stop(noteEnd);
      this.oscillators.push(osc);
      this.activeNodes.push(g);
    }
  }

  private scheduleAcousticBright(
    target: AudioNode,
    ctxStartTime: number,
    ctxEndTime: number,
    seekOffset: number
  ) {
    // Luminous acoustic-style warm pad + sample-accurate soft plucked progression (C - G - Am - F)
    const chords = [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [196.0, 293.66, 392.0, 440.0], // G6
      [220.0, 261.63, 329.63, 392.0], // Am7
      [174.61, 261.63, 329.63, 392.0], // Fmaj9
    ];

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1450;
    filter.Q.value = 0.5;
    filter.connect(target);
    this.activeNodes.push(filter);

    const stepSec = 0.62;
    const firstTick = Math.ceil(seekOffset / stepSec);
    const maxEndSec = Math.min(ctxEndTime, ctxStartTime + 300);

    for (let tick = firstTick; ; tick++) {
      const timelinePos = tick * stepSec;
      const t = ctxStartTime + (timelinePos - seekOffset);
      if (t >= maxEndSec - 0.1) break;

      const chordIdx = Math.floor(tick / 4) % chords.length;
      const noteIdx = tick % 4;
      const freq = chords[chordIdx][noteIdx];

      const osc = this.ctx.createOscillator();
      const overtone = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      const overtoneGain = this.ctx.createGain();

      osc.type = 'triangle';
      overtone.type = 'sine';
      osc.frequency.value = freq;
      overtone.frequency.value = freq * 2;
      overtoneGain.gain.value = 0.12;

      const noteEnd = Math.min(t + 2.0, ctxEndTime + 0.05);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.2, Math.min(t + 0.035, noteEnd));
      env.gain.exponentialRampToValueAtTime(0.0001, Math.max(t + 0.08, Math.min(t + 1.85, noteEnd)));

      osc.connect(env);
      overtone.connect(overtoneGain);
      overtoneGain.connect(env);
      env.connect(filter);

      osc.start(t);
      overtone.start(t);
      osc.stop(noteEnd);
      overtone.stop(noteEnd);

      this.oscillators.push(osc, overtone);
      this.activeNodes.push(env, overtoneGain);
    }
  }

  public stop() {
    const oldEnvelope = this.sessionEnvelopeGain;
    const oldOscs = this.oscillators;
    const oldNodes = this.activeNodes;
    this.sessionEnvelopeGain = null;
    this.oscillators = [];
    this.activeNodes = [];

    const now = this.ctx.currentTime;
    if (oldEnvelope) {
      try {
        oldEnvelope.gain.cancelScheduledValues(now);
        oldEnvelope.gain.setValueAtTime(Math.max(0.0001, oldEnvelope.gain.value), now);
        oldEnvelope.gain.linearRampToValueAtTime(0.0001, now + 0.035);
      } catch {
        // ignore closed context
      }
    }
    for (const osc of oldOscs) {
      try {
        osc.stop(now + 0.045);
      } catch {
        // ignore already stopped
      }
    }
    if (oldEnvelope || oldOscs.length > 0 || oldNodes.length > 0) {
      window.setTimeout(() => {
        for (const osc of oldOscs) {
          try {
            osc.disconnect();
          } catch {
            // ignore
          }
        }
        for (const node of oldNodes) {
          try {
            node.disconnect();
          } catch {
            // ignore
          }
        }
        if (oldEnvelope) {
          try {
            oldEnvelope.disconnect();
          } catch {
            // ignore
          }
        }
      }, 80);
    }
  }

  public destroy() {
    this.stop();
    try {
      this.volumeGain.disconnect();
    } catch {
      // ignore
    }
  }
}
