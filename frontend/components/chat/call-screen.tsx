import { useEffect, useRef, type RefObject } from "react";
import { Handi } from "@/components/art/food";
import { Genie } from "@/components/art/genie";
import { Street } from "@/components/art/street";
import { Icon } from "@/components/icon";
import { lastTurnOnCall, type ChatState } from "@/lib/chat-state";
import { rupees } from "@/lib/format";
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
  chat: ChatState;
  /** Seconds since the call was answered. */
  seconds: number;
  /** Genie is working on a reply. */
  thinking: boolean;
  /** The order is placed, so the call is about to end. */
  ending: boolean;
  /** Gets the focus back when the call is over. */
  opener: RefObject<HTMLButtonElement | null>;
}

/** A phone call with Genie. It covers the chat, which has the whole conversation afterwards. */
export function CallScreen({ call, chat, seconds, thinking, ending, opener }: Props) {
  const speaking = useSpeaking();
  const choosing = call.phase === "choosing";
  useEffect(() => () => opener.current?.focus(), [opener]);

  const { said, reply } = lastTurnOnCall(chat);
  const caption = choosing
    ? "Which language will you speak?"
    : said
      ? reply?.error || reply?.text.replaceAll("**", "").trim()
      : call.phase !== "connecting" && GREETINGS[call.language];
  const talking = speaking && call.phase === "listening";

  return (
    <section
      aria-label="Call with Genie"
      onKeyDown={(event) => event.key === "Escape" && choosing && call.end()}
      className="absolute inset-0 z-10 flex flex-col overflow-y-auto bg-ink text-white"
    >
      <Street night className="absolute inset-0 size-full" />

      <div className="relative shrink-0 px-4 pt-5 text-center short:pt-2">
        <h2 className="text-3xl short:sr-only">Genie</h2>
        <p className="mt-0.5 min-h-6 font-semibold">
          {choosing ? "Twiggy's food helper" : statusOf({ call, speaking, thinking, ending })}
        </p>
        {!choosing && (
          <p role="timer" className="tabular-nums">
            {callLength(seconds)}
          </p>
        )}
        {call.problem && (
          <p role="alert" className="mx-auto mt-1 w-fit rounded-lg bg-chilli-soft px-3 py-1 text-chilli">
            {call.problem}
          </p>
        )}
      </div>

      <div className="relative mx-auto mt-3 w-full max-w-xl shrink-0 px-4 text-center">
        {said && <p className="mb-2 line-clamp-2 text-lg">“{said.text}”</p>}
        {(caption || thinking) && (
          <p className="mx-auto max-h-[24dvh] w-fit overflow-y-auto rounded-[20px] rounded-br-sm border-[3px] border-ink bg-white px-4 py-2.5 text-lg leading-snug font-semibold text-ink">
            {caption || <span aria-label="Genie is thinking">…</span>}
          </p>
        )}
      </div>

      {/* cqw and cqh are shares of this box, so Genie fits any screen. */}
      <div className="relative min-h-0 flex-1 [container-type:size]">
        <div
          className={`absolute bottom-[8cqh] left-1/2 w-(--genie) -translate-x-1/2 [--genie:min(56cqw,62cqh)] ${talking ? "call-talking" : ""}`}
        >
          <Genie mood={ending ? "cheer" : call.phase === "hearing" ? "happy" : "normal"} />
          <Handi className="absolute -bottom-[12%] left-[15%] w-[70%]" />
        </div>
      </div>

      {/* Stays in view on a sideways phone, so the call can always be ended. */}
      <div className="sticky bottom-0 shrink-0 border-t-4 border-turmeric bg-ink px-4 pt-3 pb-5 short:pb-2">
        <div className="mx-auto max-w-md">
          {choosing ? (
            <ChooseLanguage call={call} />
          ) : (
            <>
              <Ticket chat={chat} />
              <Controls call={call} />
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function statusOf({
  call,
  speaking,
  thinking,
  ending,
}: Pick<Props, "call" | "thinking" | "ending"> & { speaking: boolean }): string {
  if (call.phase === "connecting") return "Calling…";
  if (call.phase === "hearing") return "Hearing you…";
  if (call.phase === "understanding") return "Got it…";
  if (speaking) return "Genie is talking. You can interrupt";
  if (thinking) return "Genie is thinking…";
  if (ending) return "Ending the call. Speak to stay on";
  return call.muted ? "You are muted" : "Listening. Speak any time";
}

function ChooseLanguage({ call }: { call: Call }) {
  return (
    <div className="text-center">
      <div className="grid grid-cols-3 gap-2">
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

/** What Genie is about to order, or has just ordered, to check while listening. */
function Ticket({ chat }: { chat: ChatState }) {
  const { reply } = lastTurnOnCall(chat);
  const order = reply?.orderIds.map((id) => chat.orders[id]).at(-1);
  const cart = order ?? reply?.preview?.cart;
  if (!cart) return null;
  const warnings = order ? [] : (reply?.preview?.warnings ?? []);
  return (
    <div className="mb-3 rounded-xl bg-cream px-4 py-2 text-ink">
      {warnings.map((warning) => (
        <p
          key={warning}
          className="mb-2 flex items-start gap-2 rounded-md border-2 border-chilli bg-chilli-soft px-2 py-1.5 leading-snug font-bold text-chilli"
        >
          <Icon name="warning" className="size-5 shrink-0" />
          {warning}
        </p>
      ))}
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1 leading-snug">
          <p className="truncate font-bold">
            {cart.items.map(({ quantity, name }) => `${quantity} × ${name}`).join(", ")}
          </p>
          <p className="truncate text-sm">
            {order ? (order.status === "CANCELLED" ? "Cancelled, " : "Ordered from ") : "From "}
            {cart.restaurant_name}
          </p>
        </div>
        <p className="text-xl font-bold tabular-nums">{rupees(cart.total)}</p>
      </div>
    </div>
  );
}

function Controls({ call }: { call: Call }) {
  const connecting = call.phase === "connecting";
  const mute = useRef<HTMLButtonElement>(null);
  useEffect(() => mute.current?.focus(), [connecting]);
  return (
    <>
      <div role="group" aria-label="Call language" className="mb-4 flex justify-center gap-2 short:hidden">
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
      <div className="flex justify-center gap-14 text-sm font-semibold">
        <div className="text-center">
          <button
            ref={mute}
            type="button"
            aria-label="Mute"
            aria-pressed={call.muted}
            disabled={connecting}
            onClick={call.toggleMute}
            className="voice-ring grid size-16 short:size-12 place-items-center rounded-full bg-white/20 hover:bg-white/30 focus-visible:outline-white aria-pressed:bg-white aria-pressed:text-ink"
          >
            <Icon name={call.muted ? "mic-off" : "mic"} className="size-7" />
          </button>
          <p aria-hidden="true" className="mt-1.5 short:hidden">
            {call.muted ? "Unmute" : "Mute"}
          </p>
        </div>
        <div className="text-center">
          <button
            type="button"
            aria-label="End call"
            onClick={call.end}
            className="grid size-16 short:size-12 place-items-center rounded-full bg-chilli hover:brightness-110 focus-visible:outline-white"
          >
            <Icon name="phone" className="size-7 rotate-[135deg]" />
          </button>
          <p aria-hidden="true" className="mt-1.5 short:hidden">
            End
          </p>
        </div>
      </div>
    </>
  );
}

export const callLength = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
