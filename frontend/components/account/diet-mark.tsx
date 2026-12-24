import type { Diet } from "@/lib/types";

/** The square mark printed on food packs in India: green dot for veg, brown triangle for non-veg. */
export function DietMark({ diet }: { diet: Diet }) {
  const color = { veg: "#1b7347", jain: "#1b7347", eggetarian: "#b07800", nonveg: "#8a3b1c" }[diet];
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5 shrink-0" fill={color}>
      <rect x="1.5" y="1.5" width="17" height="17" rx="2" fill="white" stroke={color} strokeWidth="2" />
      {diet === "nonveg" ? <path d="M10 5.5l5 9H5z" /> : <circle cx="10" cy="10" r="4.5" />}
    </svg>
  );
}
