const FIRST = 12; // the first piece may be short, so that Genie starts to speak early
const LATER = 80; // longer pieces sound smoother and need fewer requests
const MOST = 600; // about 40 seconds of speech for one reply

/**
 * Cuts a reply into pieces to read aloud while it is still being written.
 * Only whole sentences and lines are given out. A long reply stops at the end of a piece.
 */
export class SentenceReader {
  private waiting = "";
  private given = 0;

  /** Add newly written text and get the pieces that are now complete. */
  add(text: string): string[] {
    this.waiting += text;
    const pieces: string[] = [];
    // A sentence ends at a mark with space after it, but the dot in "1. Dosa" is not an end.
    for (const end of this.waiting.matchAll(/(?<!(?:^|\n)\s*\d+)[.!?।]+["')*]*\s+|\n+/g)) {
      const from = pieces.reduce((length, piece) => length + piece.length, 0);
      const piece = this.waiting.slice(from, end.index + end[0].length);
      if (piece.trim().length >= (this.given || pieces.length ? LATER : FIRST)) pieces.push(piece);
    }
    this.waiting = this.waiting.slice(pieces.join("").length);
    return this.give(pieces);
  }

  /** The reply is complete: get whatever is left. */
  end(): string[] {
    const rest = this.waiting;
    this.waiting = "";
    return this.give([rest]);
  }

  private give(pieces: string[]): string[] {
    return pieces.filter((piece) => {
      if (!/[\p{L}\p{N}]/u.test(piece) || this.given >= MOST) return false;
      this.given += piece.length;
      return true;
    });
  }
}
