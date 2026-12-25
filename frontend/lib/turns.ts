// Finds where a person starts and stops talking, from 30 ms pieces of microphone sound.

const PIECE_MS = 30;
const MIN_LOUDNESS = 180; // of 32,767
const ABOVE_ROOM = 3; // speech is at least this many times louder than the room
const KEEP_BEFORE = 10; // pieces kept from before the first loud one, so no syllable is lost
const KEEP_AFTER = 6;
const SURE_PIECES = 4; // 120 ms of sound while Genie is silent
const MAYBE_PIECES = 8; // 240 ms of sound while Genie talks
const ECHO_GAP = 6; // 180 ms of silence after a sound that was only heard while Genie talked
const PAUSE_PIECES = 24; // 720 ms of silence ends a turn
const LONGEST_PIECES = 800; // 24 s

/** "fading" is the moment after Genie stops, while the last sound is still in the room. */
export type GenieSound = "talking" | "fading" | "silent";

export type TurnEvent =
  /** A sound while Genie talks: a person, or Genie's own voice coming back through the microphone. */
  | { type: "maybe" }
  /** It is a person. */
  | { type: "talking" }
  /** They finished, and this is what the microphone heard. */
  | { type: "done"; sound: Int16Array<ArrayBuffer> };

export class TurnFinder {
  /** How loud the newest piece was, from 0 to 1. */
  level = 0;
  /** A person is talking now. */
  sure = false;
  private room = 0;
  private echo = 0;
  private falseAlarms = 0;
  private before: Int16Array[] = [];
  private turn: Int16Array[] = [];
  private alone = 0; // loud pieces while Genie was silent, so not an echo
  private over = 0; // loud pieces while Genie was heard too
  private quiet = 0;
  private suspected = false;
  private last: GenieSound = "silent";

  hear(piece: Int16Array, genie: GenieSound): TurnEvent | null {
    const loudness = loudnessOf(piece);
    this.level = Math.min(1, loudness / 4000);
    const silent = genie === "silent";
    const needed = Math.max(
      silent ? MIN_LOUDNESS : MIN_LOUDNESS * 3,
      this.room * ABOVE_ROOM,
      silent ? 0 : this.echo * 1.3,
    );
    const loud = loudness > needed;
    if (!loud && (silent || loudness < this.room)) {
      this.room = this.room ? this.room * 0.95 + loudness * 0.05 : loudness;
    }

    // The end of Genie's own sentence must not become the start of the person's answer.
    if (silent && this.last !== "silent") this.before = [];
    this.last = genie;
    if (this.quiet >= ECHO_GAP && this.alone === 0 && !this.suspected) {
      const gap = silent ? [] : this.turn.slice(-this.quiet);
      this.clear();
      this.before = gap.slice(-KEEP_BEFORE);
    }

    if (this.turn.length === 0) {
      if (!loud) {
        this.before = [...this.before, piece].slice(-KEEP_BEFORE);
        return null;
      }
      this.turn = this.before;
      this.before = [];
    }
    this.turn.push(piece);
    if (loud) {
      this.quiet = 0;
      if (silent) this.alone++;
      else this.over++;
    } else this.quiet++;

    if (this.quiet >= PAUSE_PIECES || this.turn.length >= LONGEST_PIECES) return this.finish();
    if (!this.sure && this.alone >= SURE_PIECES) {
      this.sure = true;
      return { type: "talking" };
    }
    if (!this.sure && !this.suspected && this.over >= MAYBE_PIECES) {
      this.suspected = true;
      return { type: "maybe" };
    }
    return null;
  }

  /** Someone began to talk while Genie was silent, but not yet for long enough to be sure. */
  get undecided(): boolean {
    return !this.sure && this.alone > 0 && this.quiet < 5;
  }

  /**
   * Genie went silent and the sound stopped too, so it was an echo. The first time may be a short
   * word from a person. After the second, only something louder than the echo counts.
   */
  itWasGenie(): void {
    this.falseAlarms++;
    if (this.falseAlarms > 1) {
      const sorted = this.turn.map(loudnessOf).sort((a, b) => a - b);
      this.echo = Math.max(this.echo, sorted[Math.floor(sorted.length * 0.9)] ?? 0);
    }
    this.clear();
  }

  private finish(): TurnEvent | null {
    const { sure } = this;
    const pieces = this.turn.slice(0, this.turn.length - Math.max(0, this.quiet - KEEP_AFTER));
    this.clear();
    return sure ? { type: "done", sound: join(pieces) } : null;
  }

  private clear(): void {
    this.before = [];
    this.turn = [];
    this.alone = this.over = this.quiet = 0;
    this.sure = this.suspected = false;
  }
}

export const piecesIn = (milliseconds: number) => Math.ceil(milliseconds / PIECE_MS);

function loudnessOf(piece: Int16Array): number {
  let sum = 0;
  for (const sample of piece) sum += sample * sample;
  return Math.sqrt(sum / piece.length);
}

function join(pieces: Int16Array[]): Int16Array<ArrayBuffer> {
  const sound = new Int16Array(pieces.reduce((length, piece) => length + piece.length, 0));
  let at = 0;
  for (const piece of pieces) {
    sound.set(piece, at);
    at += piece.length;
  }
  return sound;
}
