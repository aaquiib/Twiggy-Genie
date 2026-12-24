/** A sprig of curry leaves. */
export function Sprig({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M11.1 23h1.8V8h-1.8z" />
      <path d="M12 9.5C9 7 9.4 3 12 1c2.6 2 3 6 0 8.5z" />
      <path d="M11.5 15.5C7.5 16 4 13.6 3.5 9.5c4.2-.4 7.6 2 8 6z" />
      <path d="M12.5 15.5c4 .5 7.5-1.9 8-6-4.2-.4-7.6 2-8 6z" />
      <path d="M11.5 21.5c-3.3.4-6.2-1.6-6.6-5 3.5-.3 6.3 1.7 6.6 5z" />
      <path d="M12.5 21.5c3.3.4 6.2-1.6 6.6-5-3.5-.3-6.3 1.7-6.6 5z" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-1.5 font-display text-xl font-extrabold whitespace-nowrap [font-stretch:88%]">
      <Sprig className="size-6" />
      Twiggy Genie
    </span>
  );
}
