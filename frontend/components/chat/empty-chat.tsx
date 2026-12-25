"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useState } from "react";
import { Handi, MoodDish, Spices } from "@/components/art/food";
import { Genie } from "@/components/art/genie";
import { Bunting, Confetti, Rain, Street } from "@/components/art/street";
import { useShop } from "@/components/shop-provider";
import { allergenLabel, DIETS, indianHour, rupees } from "@/lib/format";
import { MOODS, type MoodId } from "@/lib/moods";
import { suggestionsFor } from "@/lib/suggestions";
import type { Profile } from "@/lib/types";
import { useCalm } from "@/lib/use-calm";

/** How long the street shows the chosen mood before the chat takes over. */
const MOOD_MS = 700;

/** The home screen: Genie at his food stall, a mood to pick, and a few things to ask for. */
export function EmptyChat() {
  const { chat, profile } = useShop();
  const { greeting, messages } = suggestionsFor();
  const { mood, setHovered, choose, chosen } = useMood(chat.send);

  return (
    <>
      <div className="relative min-h-72 flex-1">
        {/* cqw and cqh below are shares of this box, so the picture fits any screen. */}
        <div className="absolute inset-0 overflow-hidden bg-turmeric [container-type:size]">
          <Street night={isNight(indianHour())} className="absolute inset-0 size-full" />
          {mood === "rain" && (
            <>
              <div className="absolute inset-0 bg-[#8fbccb]/80" />
              <Rain className="absolute inset-x-0 -top-20 h-[calc(100%+10rem)] w-full" />
            </>
          )}
          {mood === "happy" && <Confetti className="absolute inset-x-0 top-0 h-3/4 w-full" />}
          <Bunting className="absolute -top-2 left-1/2 w-full min-w-[640px] -translate-x-1/2" />

          <div className="absolute inset-0 [--genie:min(35cqw,52cqh)]">
            <div className="absolute right-[6%] bottom-[7cqh] w-(--genie) sm:right-[14%]">
              <Genie
                ladle
                mood={chosen ? "cheer" : mood ? "happy" : "normal"}
                look={-5}
                className="w-full"
              />
            </div>
            <Handi className="absolute right-[calc(6%+var(--genie)*0.15)] -bottom-1 w-[calc(var(--genie)*0.7)] sm:right-[calc(14%+var(--genie)*0.15)]" />
            <Spices className="absolute bottom-[8cqh] left-[9%] w-[min(38cqw,58cqh)]! animate-none max-sm:hidden" />

            <div className="absolute top-[16cqh] left-4 w-[56%] rounded-[20px] rounded-br-sm border-[3px] border-ink bg-white px-4 py-3 sm:left-[6%] sm:w-fit sm:max-w-[54%] sm:px-5 sm:py-4">
              <h2 className="text-2xl font-extrabold [font-stretch:90%] sm:text-4xl">
                {chosen ? "Samajh gaya!" : greeting}
              </h2>
              <p className="mt-1.5 min-h-6 text-sm leading-snug text-ink-soft sm:text-base">
                {profile && (
                  <>
                    {summary(profile)}{" "}
                    <Link href="/profile" className="font-semibold text-ink underline underline-offset-4">
                      Change
                    </Link>
                  </>
                )}
              </p>
            </div>
          </div>
        </div>
      </div>

      <section
        aria-labelledby="mood-title"
        className="shrink-0 border-t-[12px] border-wood bg-stall px-4 pt-2.5 pb-4 text-white sm:px-6"
      >
        <h2 id="mood-title" className="text-xl">
          Aaj ka mood?
        </h2>
        <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {MOODS.map(({ id, label, hint }) => (
            <li key={id}>
              <button
                type="button"
                onClick={() => choose(id)}
                disabled={chosen}
                onMouseEnter={() => setHovered(id)}
                onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(id)}
                onBlur={() => setHovered(null)}
                className={`flex h-full w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-ink focus-visible:outline-white sm:flex-col sm:gap-1 sm:text-center ${
                  mood === id ? "bg-turmeric" : "bg-cream"
                }`}
              >
                <span className="w-16 shrink-0 sm:w-24">
                  <MoodDish mood={id} />
                </span>
                <span className="min-w-0 leading-tight">
                  <span className="block font-display text-lg font-bold">{label}</span>
                  <span className="text-sm max-sm:hidden">{hint}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Or ask for" className="shrink-0 px-4 py-4 sm:px-6">
        <ul className="grid gap-2 sm:grid-cols-2">
          {messages.map((message) => (
            <li key={message}>
              <button
                type="button"
                onClick={() => void chat.send(message)}
                className="h-full min-h-11 w-full rounded-lg border border-turmeric-deep/50 bg-white px-4 py-2 text-left leading-snug font-semibold hover:bg-turmeric-soft"
              >
                {message}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

/** Pointing at a mood previews it. Choosing one sends its request to Genie. */
function useMood(send: (message: string) => Promise<void>) {
  const calm = useCalm();
  const [hovered, setHovered] = useState<MoodId | null>(null);
  const [picked, setPicked] = useState<MoodId | null>(null);
  const ask = useEffectEvent((request: string) => void send(request));

  useEffect(() => {
    if (!picked) return;
    const { request } = MOODS.find(({ id }) => id === picked)!;
    const timer = setTimeout(() => ask(request), calm ? 0 : MOOD_MS);
    return () => clearTimeout(timer);
  }, [picked, calm]);

  return { mood: picked ?? hovered, setHovered, choose: setPicked, chosen: picked !== null };
}

const isNight = (hour: number) => hour >= 19 || hour < 5;

function summary({ diet, allergens, default_budget, city }: Profile): string {
  const facts = [DIETS.find(({ value }) => value === diet)?.label];
  if (allergens.length > 0) {
    const names = allergens.map((name) => allergenLabel(name).toLowerCase());
    facts.push(`without ${new Intl.ListFormat("en", { type: "disjunction" }).format(names)}`);
  }
  if (default_budget) facts.push(`up to ${rupees(default_budget)}`);
  return `${facts.join(", ")}, delivered in ${city}.`;
}
