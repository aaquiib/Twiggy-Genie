// Genie's voice. The server streams it, and the browser's own voice is the backup.

import { useSyncExternalStore } from "react";
import { api } from "./api";
import { pcmReader } from "./pcm";
import type { VoiceLanguage } from "./use-voice";

const SAMPLE_RATE = 24_000;
let context: AudioContext | null = null;
let current: AbortController | null = null;
const listeners = new Set<() => void>();

/** Browsers allow sound only after a click or key press, so call this from one. */
export function allowSound(): void {
  context ??= new AudioContext({ sampleRate: SAMPLE_RATE });
  void context.resume();
}

/** Read text aloud. Resolves to true once all of it was heard, false if it was stopped. */
export async function speak(text: string, language: VoiceLanguage): Promise<boolean> {
  stopSpeaking();
  const run = new AbortController();
  setCurrent(run);
  let started = false;
  try {
    const sound = await api.speak(text, run.signal);
    await play(sound, run.signal, () => (started = true));
  } catch {
    // If the voice broke off halfway, starting over in another voice would only confuse.
    if (!started && !run.signal.aborted) await speakWithBrowser(text, language, run.signal);
  }
  if (current === run) setCurrent(null);
  return !run.signal.aborted;
}

export function stopSpeaking(): void {
  current?.abort();
  setCurrent(null);
}

/** True while Genie is speaking, or about to. */
export function useSpeaking(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current !== null,
    () => false,
  );
}

function setCurrent(run: AbortController | null): void {
  current = run;
  listeners.forEach((listener) => listener());
}

/** Play each piece as it arrives, right after the one before it. */
async function play(
  sound: ReadableStream<Uint8Array>,
  signal: AbortSignal,
  onStart: () => void,
): Promise<void> {
  allowSound();
  const output = context!;
  await Promise.race([output.resume(), wait(300)]);
  if (output.state !== "running") throw new Error("The browser blocked the sound");

  const volume = output.createGain();
  volume.connect(output.destination);
  signal.addEventListener("abort", () => volume.disconnect());

  const read = pcmReader();
  const reader = sound.getReader();
  let playAt = 0;
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    const samples = read(part.value);
    if (samples.length === 0) continue;
    const buffer = output.createBuffer(1, samples.length, SAMPLE_RATE);
    buffer.copyToChannel(samples, 0);
    const source = output.createBufferSource();
    source.buffer = buffer;
    source.connect(volume);
    playAt = Math.max(playAt, output.currentTime + 0.05);
    source.start(playAt);
    playAt += buffer.duration;
    onStart();
  }
  await wait((playAt - output.currentTime) * 1000, signal);
}

function speakWithBrowser(text: string, language: VoiceLanguage, signal: AbortSignal) {
  if (!("speechSynthesis" in window)) return;
  return new Promise<void>((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text.replace(/[*#]|^\s*-/gm, ""));
    // An English voice cannot read Devanagari, whatever the user picked for the microphone.
    utterance.lang = /[\u0900-\u097F]/.test(text) ? "hi-IN" : language;
    const voice = speechSynthesis.getVoices().find((voice) => voice.lang === utterance.lang);
    if (voice) utterance.voice = voice;
    utterance.onend = utterance.onerror = () => resolve();
    signal.addEventListener("abort", () => {
      speechSynthesis.cancel();
      resolve();
    });
    speechSynthesis.cancel();
    speechSynthesis.speak(utterance);
  });
}

/** Wait, but no longer than until the signal stops it. */
function wait(milliseconds: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const timer = setTimeout(resolve, milliseconds);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}
