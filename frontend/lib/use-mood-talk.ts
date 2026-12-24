"use client";

import { useEffect, useState } from "react";
import { MOODS, type MoodId } from "./moods";
import { useCalm } from "./use-calm";

const TYPING_MS = 800;
const LINE_MS = 2200;
const LAST_LINE_MS = 3000;
const LAST_LINE = 3;

interface Moment {
  mood: number;
  /** Which of the four lines is being spoken. */
  line: number;
  /** The speaker is still "typing" it. */
  typing: boolean;
}

/** Plays the girl's chat with Genie one line at a time, one mood after another. */
export function useMoodTalk(busy: boolean) {
  const calm = useCalm();
  const [now, setNow] = useState<Moment>({ mood: 0, line: 0, typing: false });
  const [playing, setPlaying] = useState(true);
  const running = playing && !busy && !calm;

  useEffect(() => {
    if (!running) return;
    const wait = now.typing ? TYPING_MS : now.line === LAST_LINE ? LAST_LINE_MS : LINE_MS;
    const timer = setTimeout(() => setNow(next), wait);
    return () => clearTimeout(timer);
  }, [now, running]);

  function pick(id: MoodId) {
    setNow({ mood: MOODS.findIndex((mood) => mood.id === id), line: 0, typing: true });
    setPlaying(true);
  }

  return {
    // Without motion, show one question with its answer.
    ...(calm ? { ...now, line: 1, typing: false } : now),
    mood: MOODS[now.mood].id,
    playing,
    canPause: !calm,
    toggle: () => setPlaying((on) => !on),
    pick,
  };
}

function next({ mood, line, typing }: Moment): Moment {
  if (typing) return { mood, line, typing: false };
  if (line < LAST_LINE) return { mood, line: line + 1, typing: true };
  return { mood: (mood + 1) % MOODS.length, line: 0, typing: true };
}
