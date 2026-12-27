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

/** Genie's face in a chef's hat. The same drawing is in app/icon.svg. */
function ChefFace({ className }: { className?: string }) {
  return (
    <svg viewBox="20 -54 208 208" aria-hidden="true" className={className}>
      <rect x="34" y="70" width="24" height="42" rx="12" fill="#c8361f" />
      <rect x="182" y="70" width="24" height="42" rx="12" fill="#c8361f" />
      <rect x="46" y="38" width="148" height="110" rx="50" fill="#fffaf0" />
      <rect x="62" y="56" width="116" height="75" rx="35" fill="#16342a" />
      <ellipse cx="97" cy="88" rx="10" ry="14" fill="#ffd45a" />
      <path d="M130 92Q143 76 156 92" stroke="#ffd45a" strokeWidth="8" strokeLinecap="round" fill="none" />
      <path d="M105 108Q121 122 137 106" stroke="#ffd45a" strokeWidth="7" strokeLinecap="round" fill="none" />
      <g transform="rotate(-7 120 40)">
        <path d="M80 30L74 4C52 4 46 -30 74 -34C82 -60 158 -60 166 -34C194 -30 188 4 166 4L160 30Z" fill="#fffaf0" />
        <path d="M104 14L101 -6M136 14L139 -6" stroke="#e3d3ae" strokeWidth="6" strokeLinecap="round" />
        <rect x="72" y="24" width="96" height="18" rx="9" fill="#c8361f" />
        <path transform="translate(160 30) rotate(22)" d="M0 0C-12 -9 -12 -26 0 -38C12 -26 12 -9 0 0Z" fill="#1b7347" />
        <path transform="translate(162 32) rotate(72)" d="M0 0C-12 -9 -12 -26 0 -38C12 -26 12 -9 0 0Z" fill="#12573a" />
      </g>
    </svg>
  );
}

export function Logo({ tagline }: { tagline?: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <ChefFace className="size-11 shrink-0 max-[359px]:size-6" />
      <span className="leading-tight">
        <span className="block font-display text-xl font-extrabold whitespace-nowrap [font-stretch:88%]">
          Twiggy Genie
        </span>
        {tagline && <span className="block font-bold sm:text-lg">{tagline}</span>}
      </span>
    </span>
  );
}
