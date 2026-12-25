"use client";

import { useEffect, useRef, useState } from "react";

export type VoiceLanguage = "en-IN" | "hi-IN";

// TypeScript has no types for speech recognition, so these cover the parts used here.
interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

const recognitionClass = () => {
  const { SpeechRecognition, webkitSpeechRecognition } = window as SpeechWindow;
  return SpeechRecognition ?? webkitSpeechRecognition;
};

export const canListen = () => recognitionClass() !== undefined;

const LISTEN_ERRORS: Record<string, string> = {
  "not-allowed": "Allow the microphone in your browser to speak your order.",
  "no-speech": "Nothing was heard. Try again.",
  "audio-capture": "No microphone was found.",
};

/**
 * Types what the user says. onHeard gets everything heard so far, again and again while they
 * speak. The browser notices when they stop.
 */
export function useDictation(language: VoiceLanguage, onHeard: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recognition = useRef<Recognition | null>(null);

  // Recognition outlives renders, so its events must reach the newest callback.
  const latest = useRef(onHeard);
  useEffect(() => {
    latest.current = onHeard;
  });
  useEffect(() => () => recognition.current?.abort(), []);

  function start() {
    const Recognizer = recognitionClass();
    if (!Recognizer || recognition.current) return;
    const session = new Recognizer();
    session.lang = language;
    session.interimResults = true;
    session.onresult = ({ results }) => {
      if (recognition.current !== session) return;
      latest.current(Array.from(results, (result) => result[0].transcript).join(""));
    };
    session.onerror = (event) => {
      if (event.error === "aborted") return;
      setError(LISTEN_ERRORS[event.error] ?? "Voice input stopped working. Try again.");
    };
    session.onend = () => {
      if (recognition.current !== session) return; // cancelled
      recognition.current = null;
      setListening(false);
    };
    recognition.current = session;
    setError(null);
    setListening(true);
    session.start();
  }

  /** The user is done speaking. */
  const stop = () => recognition.current?.stop();
  /** Stop listening and ignore anything still being recognised. */
  function cancel() {
    const session = recognition.current;
    recognition.current = null;
    setListening(false);
    session?.abort();
  }

  return { listening, error, start, stop, cancel };
}
