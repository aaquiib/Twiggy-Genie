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

interface Dictation {
  language: VoiceLanguage;
  /** Everything heard so far, again and again while the user speaks. */
  onHeard: (text: string) => void;
  /** The user paused or pressed the button, and this is what they said. */
  onDone: (text: string) => void;
}

/** Speech to text, one message at a time. The browser notices when the user stops speaking. */
export function useDictation({ language, onHeard, onDone }: Dictation) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recognition = useRef<Recognition | null>(null);

  // Recognition outlives renders, so its events must reach the newest callbacks.
  const callbacks = useRef({ onHeard, onDone });
  useEffect(() => {
    callbacks.current = { onHeard, onDone };
  });
  useEffect(() => () => recognition.current?.abort(), []);

  /** Quiet: the user did not press anything, so do not complain if they say nothing. */
  function start({ quiet = false } = {}) {
    const Recognizer = recognitionClass();
    if (!Recognizer || recognition.current) return;
    const session = new Recognizer();
    let heard = "";
    let failed = false;
    session.lang = language;
    session.interimResults = true;
    session.onresult = ({ results }) => {
      if (recognition.current !== session) return;
      heard = Array.from(results, (result) => result[0].transcript).join("");
      callbacks.current.onHeard(heard);
    };
    session.onerror = (event) => {
      failed = true;
      if (quiet || event.error === "aborted") return;
      setError(LISTEN_ERRORS[event.error] ?? "Voice input stopped working. Try again.");
    };
    session.onend = () => {
      if (recognition.current !== session) return; // cancelled
      recognition.current = null;
      setListening(false);
      if (heard.trim() && !failed) callbacks.current.onDone(heard);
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
