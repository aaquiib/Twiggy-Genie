import { GenieFace } from "@/components/art/genie";
import { Icon } from "@/components/icon";
import { useSpeaking } from "@/lib/speech";
import type { CallLanguage } from "@/lib/types";
import { GREETINGS, type Call } from "@/lib/use-call";

const LANGUAGES: { value: CallLanguage; label: string; code: string }[] = [
  { value: "english", label: "English", code: "en" },
  { value: "hindi", label: "हिन्दी", code: "hi" },
  { value: "hinglish", label: "Hinglish", code: "hi-Latn" },
];

interface Props {
  call: Call;
  /** Seconds since the call was answered. */
  seconds: number;
  /** Genie is working on a reply. */
  thinking: boolean;
  /** Nothing was said yet, so show what Genie says first. */
  fresh: boolean;
}

/** The call, docked below the chat so that the conversation and the cart stay in view. */
export function CallPanel({ call, seconds, thinking, fresh }: Props) {
  return (
    <section
      aria-label="Call with Genie"
      onKeyDown={(event) => event.key === "Escape" && call.phase === "choosing" && call.end()}
      className="border-t-4 border-turmeric bg-ink px-4 py-4 text-white"
    >
      <div className="mx-auto max-w-2xl">
        {call.phase === "choosing" ? (
          <ChooseLanguage call={call} />
        ) : (
          <LiveCall call={call} seconds={seconds} thinking={thinking} fresh={fresh} />
        )}
      </div>
    </section>
  );
}

function ChooseLanguage({ call }: { call: Call }) {
  return (
    <div className="text-center">
      <h2 className="text-xl">Call Genie</h2>
      <p className="mt-0.5">Which language will you speak?</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {LANGUAGES.map(({ value, label, code }, index) => (
          <button
            key={value}
            type="button"
            lang={code}
            autoFocus={index === 0}
            onClick={() => void call.start(value)}
            className="min-h-14 rounded-xl bg-cream px-2 text-lg font-bold text-ink hover:bg-turmeric focus-visible:outline-white"
          >
            {label}
          </button>
        ))}
      </div>
      <p className="mt-3 text-sm">
        A speech service turns your voice into text. Twiggy keeps no recording.
      </p>
      <button
        type="button"
        onClick={call.end}
        className="mt-1 min-h-11 px-4 font-semibold underline underline-offset-4 focus-visible:outline-white"
      >
        Cancel
      </button>
    </div>
  );
}

function LiveCall({ call, seconds, thinking, fresh }: Props) {
  const speaking = useSpeaking();
  const connecting = call.phase === "connecting";
  const status = connecting
    ? "Connecting…"
    : call.phase === "hearing"
      ? "Hearing you…"
      : call.phase === "understanding"
        ? "Got it…"
        : speaking
          ? "Genie is talking. You can interrupt"
          : thinking
            ? "Genie is thinking…"
            : call.muted
              ? "You are muted"
              : "Listening. Speak any time";

  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
      <div className={`call-face ${speaking && call.phase === "listening" ? "call-face-talking" : ""}`}>
        <GenieFace mood={call.phase === "hearing" ? "happy" : "normal"} />
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="flex items-baseline gap-2 text-xl">
          Genie
          {!connecting && (
            <span role="timer" className="text-base font-semibold tabular-nums">
              {callLength(seconds)}
            </span>
          )}
        </h2>
        <p className="min-h-6 leading-snug">{status}</p>
        {fresh && !connecting && (
          <p className="mt-0.5 text-sm text-turmeric-soft">{GREETINGS[call.language]}</p>
        )}
      </div>
      <div className="flex gap-3">
        <button
          type="button"
          aria-label="Mute"
          aria-pressed={call.muted}
          disabled={connecting}
          onClick={call.toggleMute}
          className="grid size-13 place-items-center rounded-full border-2 border-white hover:bg-white/15 focus-visible:outline-white aria-pressed:bg-white aria-pressed:text-ink"
        >
          <Icon name={call.muted ? "mic-off" : "mic"} className="size-6" />
        </button>
        <button
          type="button"
          aria-label="End call"
          onClick={call.end}
          className="grid size-13 place-items-center rounded-full bg-chilli hover:brightness-110 focus-visible:outline-white"
        >
          <Icon name="phone" className="size-6 rotate-[135deg]" />
        </button>
      </div>
      <div role="group" aria-label="Call language" className="flex w-full gap-2">
        {LANGUAGES.map(({ value, label, code }) => (
          <button
            key={value}
            type="button"
            lang={code}
            aria-pressed={value === call.language}
            onClick={() => call.setLanguage(value)}
            className="min-h-9 rounded-full border-2 border-white/70 px-3 text-sm font-semibold hover:bg-white/15 focus-visible:outline-white aria-pressed:border-turmeric aria-pressed:bg-turmeric aria-pressed:text-ink"
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

export const callLength = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
