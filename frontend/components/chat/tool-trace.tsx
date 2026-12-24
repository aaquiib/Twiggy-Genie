"use client";

import { useState } from "react";
import { Icon, type IconName } from "@/components/icon";
import type { ToolCall } from "@/lib/chat-state";
import { plural } from "@/lib/format";

/** What each tool does, in words for the user: while running, and afterwards. */
const LABELS: Record<string, [running: string, finished: string]> = {
  search_restaurants: ["Searching restaurants", "Searched restaurants"],
  get_menu: ["Reading the menu", "Read the menu"],
  add_to_cart: ["Adding to your cart", "Added to your cart"],
  update_cart_item: ["Changing your cart", "Changed your cart"],
  view_cart: ["Checking your cart", "Checked your cart"],
  preview_order: ["Checking the order", "Checked the order"],
  place_order: ["Placing your order", "Placed your order"],
  track_order: ["Finding your order", "Found your order"],
  cancel_order: ["Cancelling your order", "Cancelled your order"],
};

const LOOK: Record<ToolCall["status"], { icon: IconName; color: string; word: string }> = {
  running: { icon: "chevron", color: "text-ink-soft", word: "Running" },
  ok: { icon: "check", color: "text-leaf", word: "Done" },
  refused: { icon: "blocked", color: "text-chilli", word: "Refused" },
  stopped: { icon: "stop", color: "text-ink-soft", word: "Stopped" },
};

function labelOf({ name, status }: ToolCall): string {
  const [running, finished] = LABELS[name] ?? [name.replaceAll("_", " "), name.replaceAll("_", " ")];
  return status === "ok" ? finished : running;
}

/** The steps behind one reply. It opens by itself only when a step was refused. */
export function ToolTrace({ tools }: { tools: ToolCall[] }) {
  const [choice, setChoice] = useState<boolean | null>(null);
  const refused = tools.filter((tool) => tool.status === "refused").length;
  const running = tools.find((tool) => tool.status === "running");
  const open = choice ?? refused > 0;

  return (
    <div className="-mt-2 text-[0.95rem]">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setChoice(!open)}
        className="flex min-h-9 items-center gap-1.5 text-ink-soft hover:text-ink"
      >
        <Icon name="chevron" className={`size-4 transition-transform ${open ? "" : "-rotate-90"}`} />
        {running ? `${labelOf(running)}…` : plural(tools.length, "step")}
        {refused > 0 && <span className="font-semibold text-chilli">{refused} refused</span>}
      </button>
      {open && (
        <ol className="mb-1 space-y-1">
          {tools.map((tool) => (
            <ToolStep key={tool.id} tool={tool} />
          ))}
        </ol>
      )}
    </div>
  );
}

function ToolStep({ tool }: { tool: ToolCall }) {
  const { icon, color, word } = LOOK[tool.status];
  const refused = tool.status === "refused";
  return (
    <li className={refused ? "rounded-lg bg-chilli-soft" : ""}>
      <details className="group">
        <summary className="flex list-none items-start gap-2 rounded-lg px-2 py-1.5 hover:bg-ink/5">
          {tool.status === "running" ? (
            <span className="m-1 size-3 shrink-0 animate-pulse rounded-full bg-turmeric-deep" />
          ) : (
            <Icon name={icon} className={`mt-0.5 size-5 ${color}`} />
          )}
          <span className="min-w-0 flex-1 leading-snug">
            <span className="font-semibold">{labelOf(tool)}</span>
            <span className={refused ? "font-semibold text-chilli" : "sr-only"}> {word}</span>
            {tool.summary && (
              <span className={`block ${refused ? "text-chilli" : "text-ink-soft"}`}>
                {tool.summary}
              </span>
            )}
          </span>
          <Icon name="chevron" className="mt-1 size-4 text-ink-soft group-open:rotate-180" />
        </summary>
        <pre className="mx-2 mb-2 ml-9 overflow-x-auto rounded-md bg-ink px-3 py-2 text-sm text-white">
          {tool.name} {JSON.stringify(tool.args, null, 2)}
        </pre>
      </details>
    </li>
  );
}
