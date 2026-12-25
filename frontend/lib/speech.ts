// Genie's voice. The server streams it, and the browser's own voice is the backup.

import { useSyncExternalStore } from "react";
import { api } from "./api";
import { pcmReader } from "./pcm";
import { SentenceReader } from "./sentences";
import type { GenieSound } from "./turns";

const SAMPLE_RATE = 24_000;
const FADE_MS = 180; // how long a sound stays in the room after the speaker stops

let context: AudioContext | null = null;
let current: Speech | null = null;
let paused = false;
let lastHeard = -Infinity;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

/** Browsers allow sound only after a click or key press, so call this from one. */
export function allowSound(): void {
  context ??= new AudioContext({ sampleRate: SAMPLE_RATE });
  if (!paused) void context.resume();
}

/** Start reading a reply aloud. Add its text as it is written. */
export function startSpeaking(): Speech {
  current?.stop();
  current = new Speech();
  return current;
}

export function stopSpeaking(): void {
  current?.stop();
}

/** Hold Genie's voice where it is, even in the middle of a word. */
export function pauseSpeaking(): void {
  genieSound(); // remember when Genie was last heard
  paused = true;
  void context?.suspend();
  window.speechSynthesis?.pause();
}

/** Go on from the same syllable. */
export function resumeSpeaking(): void {
  paused = false;
  void context?.resume();
  window.speechSynthesis?.resume();
}

/** Whether Genie's voice is in the room right now. */
export function genieSound(): GenieSound {
  if (!paused && current?.audible) {
    lastHeard = performance.now();
    return "talking";
  }
  const delay = Math.min(300, (context?.outputLatency ?? 0) * 1000);
  return performance.now() - lastHeard < FADE_MS + delay ? "fading" : "silent";
}

/** True while Genie is speaking, or about to. */
export function useSpeaking(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current?.begun ?? false,
    () => false,
  );
}

/** One reply being read aloud. */
export class Speech {
  begun = false;
  private readonly reader = new SentenceReader();
  private readonly pieces: string[] = [];
  private readonly control = new AbortController();
  private readonly playing = new Set<AudioBufferSourceNode>();
  private playAt = 0;
  private complete = false;
  private useBrowser = false;
  private wake = () => {};

  constructor() {
    void this.run();
  }

  add(text: string): void {
    this.queue(this.reader.add(text));
  }

  end(): void {
    this.complete = true;
    this.queue(this.reader.end());
  }

  stop(): void {
    this.control.abort();
    for (const source of this.playing) source.stop();
    this.playing.clear();
    this.wake();
    if (current === this) current = null;
    changed();
  }

  get audible(): boolean {
    return this.playing.size > 0 || (this.useBrowser && speechSynthesis.speaking);
  }

  private queue(pieces: string[]): void {
    this.pieces.push(...pieces);
    if (pieces.length > 0 && !this.begun) {
      this.begun = true;
      changed();
    }
    this.wake();
  }

  /** Wait until something changes: new text, a sound that ended, or a stop. */
  private change(): Promise<void> {
    return new Promise((resolve) => (this.wake = resolve));
  }

  private async run(): Promise<void> {
    const { signal } = this.control;
    while (!signal.aborted) {
      const piece = this.pieces.shift();
      if (piece !== undefined) await this.say(piece);
      else if (this.complete) break;
      else await this.change();
    }
    await this.silence();
    if (current === this) current = null;
    changed();
  }

  /** Get one piece spoken. Returns when its sound has arrived, so the next is ready in time. */
  private async say(piece: string): Promise<void> {
    const { signal } = this.control;
    let started = false;
    if (!this.useBrowser) {
      try {
        const read = pcmReader();
        const reader = (await api.speak(piece, signal)).getReader();
        for (let part = await reader.read(); !part.done; part = await reader.read()) {
          if (signal.aborted) return;
          await this.play(read(part.value));
          started = true;
        }
        return;
      } catch {
        // If the voice broke off halfway, starting over in another voice would only confuse.
        if (started || signal.aborted) return;
        this.useBrowser = true;
      }
    }
    await this.silence();
    if (!signal.aborted) await this.sayWithBrowser(piece);
  }

  /** Play each part right after the one before it. */
  private async play(samples: Float32Array<ArrayBuffer>): Promise<void> {
    if (samples.length === 0) return;
    allowSound();
    const output = context!;
    if (!paused && output.state !== "running") {
      await Promise.race([output.resume(), new Promise((resolve) => setTimeout(resolve, 300))]);
      if (!paused && context?.state !== "running") throw new Error("The browser blocked the sound");
    }
    if (this.control.signal.aborted) return;
    const buffer = output.createBuffer(1, samples.length, SAMPLE_RATE);
    buffer.copyToChannel(samples, 0);
    const source = output.createBufferSource();
    source.buffer = buffer;
    source.connect(output.destination);
    source.onended = () => {
      this.playing.delete(source);
      this.wake();
    };
    this.playAt = Math.max(this.playAt, output.currentTime + 0.05);
    source.start(this.playAt);
    this.playAt += buffer.duration;
    this.playing.add(source);
  }

  /** Wait until everything sent to the speaker was heard. */
  private async silence(): Promise<void> {
    while (this.playing.size > 0) await this.change();
  }

  private sayWithBrowser(text: string): Promise<void> {
    return new Promise((resolve) => {
      if (!("speechSynthesis" in window)) return resolve();
      const utterance = new SpeechSynthesisUtterance(text.replace(/[*#]|^\s*-/gm, ""));
      // An English voice cannot read Hindi letters.
      utterance.lang = /[\u0900-\u097F]/.test(text) ? "hi-IN" : "en-IN";
      const voice = speechSynthesis.getVoices().find((voice) => voice.lang === utterance.lang);
      if (voice) utterance.voice = voice;
      utterance.onend = utterance.onerror = () => resolve();
      this.control.signal.addEventListener("abort", () => {
        speechSynthesis.cancel();
        resolve();
      });
      speechSynthesis.cancel();
      speechSynthesis.speak(utterance);
    });
  }
}
