"use client";

import Link from "next/link";
import { useShop } from "@/components/shop-provider";
import { allergenLabel, DIETS, rupees } from "@/lib/format";
import { suggestionsFor } from "@/lib/suggestions";
import type { Profile } from "@/lib/types";

/** The first screen: what Genie already knows, and a few things to ask for. */
export function EmptyChat() {
  const { chat, profile } = useShop();
  const { greeting, messages } = suggestionsFor();

  return (
    <div className="py-6 sm:py-12">
      <h1 className="max-w-lg text-4xl font-extrabold [font-stretch:88%] sm:text-5xl">{greeting}</h1>
      <p className="mt-3 min-h-12 text-ink-soft">
        {profile && (
          <>
            {summary(profile)}{" "}
            <Link href="/profile" className="font-semibold text-ink underline underline-offset-4">
              Change
            </Link>
          </>
        )}
      </p>
      <ul className="mt-6 grid gap-2 sm:grid-cols-2">
        {messages.map((message) => (
          <li key={message}>
            <button
              type="button"
              onClick={() => void chat.send(message)}
              className="h-full min-h-12 w-full rounded-lg bg-turmeric-soft px-4 py-2.5 text-left leading-snug font-semibold hover:bg-turmeric"
            >
              {message}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function summary({ diet, allergens, default_budget, city }: Profile): string {
  const facts = [DIETS.find(({ value }) => value === diet)?.label];
  if (allergens.length > 0) {
    const names = allergens.map((name) => allergenLabel(name).toLowerCase());
    facts.push(`without ${new Intl.ListFormat("en", { type: "disjunction" }).format(names)}`);
  }
  if (default_budget) facts.push(`up to ${rupees(default_budget)}`);
  return `${facts.join(", ")}, delivered in ${city}.`;
}
