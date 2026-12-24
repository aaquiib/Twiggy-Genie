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
export const canSpeak = () => "speechSynthesis" in window;

const LISTEN_ERRORS: Record<string, string> = {
  "not-allowed": "Allow the microphone in your browser to speak your order.",
  "no-speech": "Nothing was heard. Try again.",
  "audio-capture": "No microphone was found.",
};

/** Speech to text. Calls onTranscript with everything heard so far, again and again. */
export function useDictation(language: VoiceLanguage, onTranscript: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recognition = useRef<Recognition | null>(null);

  useEffect(() => () => recognition.current?.abort(), []);

  function start() {
    const Recognizer = recognitionClass();
    if (!Recognizer || recognition.current) return;
    const session = new Recognizer();
    session.lang = language;
    session.interimResults = true;
    session.onresult = ({ results }) =>
      onTranscript(Array.from(results, (result) => result[0].transcript).join(""));
    session.onerror = (event) => {
      if (event.error === "aborted") return;
      setError(LISTEN_ERRORS[event.error] ?? "Voice input stopped working. Try again.");
    };
    session.onend = () => {
      recognition.current = null;
      setListening(false);
    };
    recognition.current = session;
    setError(null);
    setListening(true);
    session.start();
  }

  /** Stop listening but keep what was heard. */
  const stop = () => recognition.current?.stop();
  /** Stop listening and ignore anything still being recognised. */
  const cancel = () => {
    if (!recognition.current) return;
    recognition.current.onresult = () => {};
    recognition.current.abort();
  };

  return { listening, error, start, stop, cancel };
}

export function speak(text: string, language: VoiceLanguage): void {
  const utterance = new SpeechSynthesisUtterance(text.replace(/[*#]|^\s*-/gm, ""));
  // An English voice cannot read Devanagari, whatever the user picked for the microphone.
  utterance.lang = /[\u0900-\u097F]/.test(text) ? "hi-IN" : language;
  const voice = speechSynthesis.getVoices().find((voice) => voice.lang === utterance.lang);
  if (voice) utterance.voice = voice;
  speechSynthesis.cancel();
  speechSynthesis.speak(utterance);
}

export function stopSpeaking(): void {
  if (canSpeak()) speechSynthesis.cancel();
}
