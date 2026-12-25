"use client";

import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "./api";
import {
  allowSound,
  genieSound,
  pauseSpeaking,
  resumeSpeaking,
  startSpeaking,
  stopSpeaking,
} from "./speech";
import { piecesIn, TurnFinder } from "./turns";
import type { CallLanguage } from "./types";

const ECHO_CHECK = piecesIn(420); // how long Genie waits to find out if they were interrupted
const LEFT_ALONE = piecesIn(45_000); // then the call ends

export const GREETINGS: Record<CallLanguage, string> = {
  english: "Hi, this is Genie from Twiggy. What would you like to eat today?",
  hindi: "नमस्ते, मैं ट्विगी से जिनी बोल रही हूँ। आज क्या खाना पसंद करेंगे?",
  hinglish: "Hello ji, main Twiggy se Genie bol rahi hoon. Aaj kya khana pasand karenge?",
};

const PROBLEMS: Record<string, string> = {
  NotAllowedError: "Allow the microphone in your browser to call Genie.",
  NotFoundError: "No microphone was found.",
  HEARING_FAILED: "Genie did not catch that. Please say it again.",
  HEARING_LIMIT: "Genie has taken enough calls for today. You can still type.",
  HEARING_OFF: "Calls are not available right now. You can still type.",
  LEFT_ALONE: "The call ended because nobody spoke for a while.",
};

export type CallPhase =
  | "off"
  | "choosing" // the language
  | "connecting"
  | "listening"
  | "hearing"
  | "understanding";

interface Options {
  /** Genie is working on a reply, so silence does not mean the user left. */
  busy: boolean;
  onText: (text: string) => void;
  onStart: () => void;
  onEnd: () => void;
  /** How loud the user is, from 0 to 1, many times a second. */
  onLevel: (level: number) => void;
}

/**
 * A call with Genie. The microphone stays open, so the user can speak at any time, also while
 * Genie is talking. Genie then stops at once.
 */
export function useCall(options: Options) {
  const [phase, setPhase] = useState<CallPhase>("off");
  const [language, setLanguage] = useState<CallLanguage>("hinglish");
  const [muted, setMuted] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const hangUp = useRef<(() => void) | null>(null);
  const latest = useRef({ ...options, language, muted });
  useEffect(() => {
    latest.current = { ...options, language, muted };
  });
  useEffect(() => () => hangUp.current?.(), []);

  async function start(chosen: CallLanguage) {
    if (hangUp.current) return;
    allowSound();
    const ending = new AbortController();
    const { signal } = ending;
    let connected = false;
    const end = () => {
      if (signal.aborted) return;
      ending.abort();
      hangUp.current = null;
      stopSpeaking();
      resumeSpeaking();
      setPhase("off");
      if (connected) latest.current.onEnd();
    };
    hangUp.current = end;
    setProblem(null);
    setMuted(false);
    setLanguage(chosen);
    setPhase("connecting");
    try {
      await openMicrophone(signal, listener(signal, end));
    } catch (error) {
      if (signal.aborted) return;
      end();
      setProblem(PROBLEMS[(error as Error).name] ?? "The microphone did not start. Try again.");
      return;
    }
    if (signal.aborted) return;
    connected = true;
    latest.current.onStart();
    setPhase("listening");
    const greeting = startSpeaking();
    greeting.add(GREETINGS[chosen]);
    greeting.end();
  }

  /** What to do with each 30 ms of sound. */
  function listener(signal: AbortSignal, end: () => void) {
    let finder = new TurnFinder();
    let checking = 0; // pieces heard since Genie went silent to find out who is talking
    let suspicious = false;
    let alone = 0;
    let unread = 0;
    let work = Promise.resolve();

    /** Write down what was said and send it. Genie goes on if there were no words in it. */
    async function understand(sound: Int16Array<ArrayBuffer>) {
      try {
        const { text } = await api.hear(sound, latest.current.language, signal);
        if (text && !signal.aborted) {
          stopSpeaking();
          setProblem(null);
          latest.current.onText(text);
        }
      } catch (error) {
        if (signal.aborted) return;
        const code = error instanceof ApiError ? error.code : "HEARING_FAILED";
        if (code === "HEARING_OFF" || code === "HEARING_LIMIT") end();
        setProblem(PROBLEMS[code] ?? PROBLEMS.HEARING_FAILED);
      }
      unread--;
      if (signal.aborted || finder.sure || unread > 0) return;
      resumeSpeaking();
      setPhase("listening");
    }

    return (piece: Int16Array) => {
      if (latest.current.muted) {
        if (finder.sure || suspicious) {
          resumeSpeaking();
          setPhase("listening");
        }
        finder = new TurnFinder();
        suspicious = false;
        latest.current.onLevel(0);
        return;
      }
      const genie = genieSound();
      const event = finder.hear(piece, genie);
      latest.current.onLevel(genie === "talking" ? 0 : finder.level);

      if (event?.type === "maybe") {
        pauseSpeaking();
        suspicious = true;
        checking = 0;
      } else if (event?.type === "talking") {
        pauseSpeaking(); // also when a reply is about to start
        suspicious = false;
        setPhase("hearing");
      } else if (event?.type === "done") {
        unread++;
        setPhase("understanding");
        work = work.then(() => understand(event.sound));
      }

      if (suspicious && genie === "silent" && ++checking >= ECHO_CHECK && !finder.undecided) {
        suspicious = false;
        finder.itWasGenie();
        if (unread === 0) resumeSpeaking();
      }

      const nobody = genie === "silent" && !finder.sure && unread === 0 && !latest.current.busy;
      alone = nobody ? alone + 1 : 0;
      if (alone >= LEFT_ALONE) {
        end();
        setProblem(PROBLEMS.LEFT_ALONE);
      }
    };
  }

  return {
    phase,
    language,
    muted,
    problem,
    active: phase !== "off" && phase !== "choosing",
    choose: () => {
      setProblem(null);
      setPhase("choosing");
    },
    start,
    setLanguage,
    toggleMute: () => setMuted((on) => !on),
    end: () => (hangUp.current ? hangUp.current() : setPhase("off")),
  };
}

export type Call = ReturnType<typeof useCall>;

/** Send the microphone's sound to onPiece until the signal stops it. */
async function openMicrophone(signal: AbortSignal, onPiece: (piece: Int16Array) => void) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  // Its own context, so that it keeps listening while Genie's voice is paused.
  const context = new AudioContext();
  const release = () => {
    stream.getTracks().forEach((track) => track.stop());
    void context.close();
  };
  if (signal.aborted) return release();
  signal.addEventListener("abort", release);
  await context.audioWorklet.addModule("/mic.js");
  if (signal.aborted) return;
  const microphone = new AudioWorkletNode(context, "mic");
  microphone.port.onmessage = ({ data }) => !signal.aborted && onPiece(data);
  context.createMediaStreamSource(stream).connect(microphone);
}

/** Old browsers, and pages without https, have no microphone access. */
export const canCall = () =>
  typeof AudioWorkletNode !== "undefined" && navigator.mediaDevices?.getUserMedia !== undefined;
