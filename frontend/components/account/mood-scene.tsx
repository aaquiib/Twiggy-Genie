"use client";

import Link from "next/link";
import { EmptyPlate, Handi, MoodDish, Spices } from "@/components/art/food";
import { Genie } from "@/components/art/genie";
import { Girl } from "@/components/art/girl";
import { Bunting, Confetti, Rain, Street } from "@/components/art/street";
import { Icon } from "@/components/icon";
import { Logo } from "@/components/logo";
import { MOODS, TALKS } from "@/lib/moods";
import { useMoodTalk } from "@/lib/use-mood-talk";

/** The form field the visitor is in, if any. Genie looks away from passwords. */
export type Focus = "none" | "field" | "password";

/** A girl tells Genie her mood, and Genie finds food for it. */
export function MoodScene({ focus }: { focus: Focus }) {
  const { mood, line, typing, playing, canPause, toggle, pick } = useMoodTalk(focus !== "none");
  const { lines, dish, note } = TALKS[mood];
  const shy = focus === "password";
  const girlsTurn = line % 2 === 0;
  const served = line > 1 || (line === 1 && !typing);

  return (
    <section
      aria-label="A girl tells Genie her mood, and Genie finds food for it"
      className="flex flex-col lg:sticky lg:top-0 lg:h-dvh"
    >
      {/* Sizes below are in cqw and cqh, so the picture fits any shape of screen. */}
      <div
        data-paused={!playing || undefined}
        className="relative h-88 overflow-hidden bg-turmeric [container-type:size] data-paused:**:[animation-play-state:paused] sm:h-120 lg:h-auto lg:min-h-0 lg:flex-1"
      >
        <Street className="absolute inset-0 size-full" />
        <Bunting className="absolute top-14 left-1/2 w-full min-w-[640px] -translate-x-1/2 sm:top-16" />
        {mood === "rain" && (
          <>
            <div className="absolute inset-0 bg-[#8fbccb]/80" />
            <Rain className="absolute inset-x-0 -top-20 h-[calc(100%+10rem)] w-full" />
          </>
        )}
        {mood === "happy" && <Confetti className="absolute inset-x-0 top-0 h-1/2 w-full" />}

        <div className="absolute top-3 left-3 sm:left-5">
          <Logo tagline="Khana, aapke mood ka" />
        </div>
        <div className="absolute top-3 right-3 flex gap-2">
          <Link
            href="/guide"
            className="btn border-2 border-ink bg-white px-3 hover:bg-turmeric-soft"
          >
            <Icon name="book" />
            <span className="max-[359px]:sr-only sm:hidden">Guide</span>
            <span className="max-sm:hidden">How to use Twiggy Genie</span>
          </Link>
          {canPause && (
            <button
              type="button"
              onClick={toggle}
              aria-label={playing ? "Pause the animation" : "Play the animation"}
              className="grid size-11 place-items-center rounded-full bg-ink text-white hover:bg-[#24503f]"
            >
              <Icon name={playing ? "pause" : "play"} />
            </button>
          )}
        </div>

        <div className="pointer-events-none absolute inset-0 [--genie:min(29cqw,34cqh)] [--girl:min(37cqw,43cqh)] [--pot:6cqh]">
          <div className="absolute -bottom-1 left-[5%] w-(--girl) animate-breathe">
            <Girl
              talking={girlsTurn && !typing && !shy}
              tired={mood === "tired" && line < 2}
              className="w-full"
            />
          </div>

          <div className="absolute right-[7%] bottom-(--pot) w-(--genie)">
            <Genie
              ladle
              mood={shy ? "shy" : girlsTurn || typing ? "normal" : line === 1 ? "happy" : "cheer"}
              look={focus === "field" ? 5 : -5}
              className="w-full"
            />
          </div>
          <Handi className="absolute right-[calc(7%+var(--genie)*0.15)] -bottom-1 w-[calc(var(--genie)*0.7)]" />

          <div className="absolute bottom-0 left-[calc(5%+var(--girl))] w-[min(27cqw,34cqh)]">
            {served ? (
              <>
                <Spices />
                <MoodDish mood={mood} />
              </>
            ) : (
              <EmptyPlate />
            )}
          </div>

          <Bubble
            speaking={girlsTurn && !shy}
            typing={girlsTurn && typing}
            className="bottom-[calc(var(--girl)*1.354+0.6rem)] left-[4%] origin-bottom-left rounded-bl-sm bg-white"
          >
            {lines[line < 2 ? 0 : 2]}
          </Bubble>
          {(line > 0 || shy) && (
            <Bubble
              speaking={!girlsTurn || shy}
              typing={!girlsTurn && typing && !shy}
              className="right-[4%] bottom-[calc(var(--pot)+var(--genie)*1.367+0.6rem)] origin-bottom-right rounded-br-sm bg-turmeric-soft"
            >
              {shy ? "Password? Main nahi dekh raha!" : lines[line < 3 ? 1 : 3]}
            </Bubble>
          )}
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-7 gap-y-2 border-t-[14px] border-wood bg-stall px-4 py-3 text-white sm:px-6">
        <div role="group" aria-labelledby="mood-title">
          <p id="mood-title" className="mb-1.5 leading-tight font-semibold">
            Aaj ka mood?
          </p>
          <div className="flex flex-wrap gap-1.5 sm:gap-2">
            {MOODS.map(({ id, girlLabel }) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === mood}
                onClick={() => pick(id)}
                className="min-h-11 rounded-full border-2 border-white px-2.5 text-[0.94rem] font-bold whitespace-nowrap hover:bg-white/15 focus-visible:outline-white aria-pressed:border-turmeric aria-pressed:bg-turmeric aria-pressed:text-ink sm:px-4 sm:text-base"
              >
                {girlLabel}
              </button>
            ))}
          </div>
        </div>
        <p className="min-w-0 flex-[1_1_15rem] leading-tight sm:max-w-80">
          <strong className="block font-display text-xl sm:text-2xl">
            {served ? dish : "Aaj kya milega?"}
          </strong>
          {served ? note : "Genie is listening to your mood."}
        </p>
      </div>
    </section>
  );
}

interface BubbleProps {
  speaking: boolean;
  typing: boolean;
  className: string;
  children: string;
}

/** A speech bubble, a little smaller while the other one is speaking. */
function Bubble({ speaking, typing, className, children }: BubbleProps) {
  return (
    <div
      className={`absolute w-fit max-w-[44%] rounded-[20px] border-[3px] border-ink px-3 py-2 text-[0.94rem] leading-snug font-semibold transition-transform duration-300 sm:px-4 sm:py-3 sm:text-xl ${
        speaking ? "" : "scale-88"
      } ${className}`}
    >
      {typing ? (
        <span className="flex gap-1.5 py-2">
          <span className="size-2.5 animate-dot rounded-full bg-ink" />
          <span className="size-2.5 animate-dot rounded-full bg-ink [animation-delay:160ms]" />
          <span className="size-2.5 animate-dot rounded-full bg-ink [animation-delay:320ms]" />
        </span>
      ) : (
        children
      )}
    </div>
  );
}
