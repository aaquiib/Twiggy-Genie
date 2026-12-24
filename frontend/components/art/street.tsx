import { Sprig } from "@/components/logo";

const DAY = {
  sky: "#ffbe1f",
  horizon: "#ffe6a3",
  farTop: "#f6b233",
  farBase: "#ffd67a",
  wall: "#e8930f",
  shade: "#cf7a08",
  roof: "#b96a05",
  ground: "#d98608",
  window: "#fff0c7",
};

const NIGHT: typeof DAY = {
  sky: "#1f2657",
  horizon: "#7a4f86",
  farTop: "#34376f",
  farBase: "#5a4688",
  wall: "#6b4169",
  shade: "#523056",
  roof: "#3d2346",
  ground: "#472d52",
  window: "#ffd45a",
};

/** The food street: old buildings and a neem tree. */
export function Street({ night = false, className = "" }: { night?: boolean; className?: string }) {
  const colour = night ? NIGHT : DAY;
  return (
    <svg viewBox="0 130 860 670" preserveAspectRatio="xMidYMax slice" aria-hidden="true" className={`block ${className}`}>
      <defs>
        <linearGradient id="street-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={colour.sky} />
          <stop offset="1" stopColor={colour.horizon} />
        </linearGradient>
        <linearGradient id="street-far" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={colour.farTop} />
          <stop offset="1" stopColor={colour.farBase} />
        </linearGradient>
      </defs>
      <rect width="860" height="800" fill="url(#street-sky)" />
      <circle cx="650" cy="430" r="190" fill="#fff0c7" opacity=".75" />
      <path d="M0 470 H60 V420 H120 V455 H170 V390 H186 V372 H214 V390 H230 V470 H300 V430 H372 V480 H430 V410 C430 376 490 376 490 410 V470 H560 V440 H640 V400 H700 V460 H760 V425 H820 V470 H860 V800 H0 Z" fill="url(#street-far)" />
      <path d="M0 520 H150 V800 H0 Z M610 500 H860 V800 H610 Z" fill={colour.wall} />
      <path d="M110 520 H150 V800 H110 Z M800 500 H860 V800 H800 Z" fill={colour.shade} />
      <path d="M-10 506 H164 V524 H-10 Z M598 486 H870 V504 H598 Z" fill={colour.roof} />
      <path d="M20 560 h34 v52 h-34 Z M74 560 h34 v52 h-34 Z M640 540 h38 v56 h-38 Z M704 540 h38 v56 h-38 Z M768 540 h26 v56 h-26 Z" fill={colour.window} />
      <path d="M382 800 V610" stroke="#8a4c02" strokeWidth="16" />
      <path d="M300 600 C290 540 330 520 352 524 C362 484 424 484 432 524 C470 520 490 566 464 602 C450 640 330 642 300 600 Z" fill="#1b7347" />
      <path d="M432 524 C470 520 490 566 464 602 C456 624 410 634 368 630 C430 612 446 570 432 524 Z" fill="#12573a" />
      <rect y="730" width="860" height="70" fill={colour.ground} />
    </svg>
  );
}

/** Rain, drawn taller than its box so that it can loop. */
export function Rain({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 860 680" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className={`block animate-rain ${className}`}>
      <path d="M40 20 l-8 32 M150 90 l-8 32 M260 30 l-8 32 M370 110 l-8 32 M480 40 l-8 32 M590 100 l-8 32 M700 20 l-8 32 M810 80 l-8 32 M90 200 l-8 32 M200 260 l-8 32 M310 190 l-8 32 M420 270 l-8 32 M530 210 l-8 32 M640 280 l-8 32 M750 200 l-8 32 M50 380 l-8 32 M160 440 l-8 32 M270 370 l-8 32 M380 450 l-8 32 M490 380 l-8 32 M600 440 l-8 32 M710 370 l-8 32 M820 430 l-8 32 M100 560 l-8 32 M220 610 l-8 32 M340 550 l-8 32 M450 620 l-8 32 M570 560 l-8 32 M680 620 l-8 32 M790 560 l-8 32" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

/** Paper confetti. */
export function Confetti({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 860 340" preserveAspectRatio="xMidYMin slice" aria-hidden="true" className={`block animate-float ${className}`}>
      <path d="M70 130 l14 6 l-5 12 l-14 -6 Z M330 40 l14 -6 l5 12 l-14 6 Z M560 150 l14 6 l-5 12 l-14 -6 Z M790 60 l14 -6 l5 12 l-14 6 Z M430 230 l14 6 l-5 12 l-14 -6 Z" fill="#d6246a" />
      <path d="M210 60 l14 -6 l5 12 l-14 6 Z M450 90 l14 6 l-5 12 l-14 -6 Z M680 40 l14 6 l-5 12 l-14 -6 Z M30 250 l14 -6 l5 12 l-14 6 Z M830 210 l14 6 l-5 12 l-14 -6 Z" fill="#1b7347" />
      <path d="M140 190 q10 -12 20 0 t20 0 M380 150 q10 -12 20 0 t20 0 M620 230 q10 -12 20 0 t20 0 M730 130 q10 -12 20 0 t20 0" stroke="#c8361f" strokeWidth="6" strokeLinecap="round" fill="none" />
    </svg>
  );
}

/** A string of paper flags. */
export function Bunting({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 50 860 110" aria-hidden="true" className={`block h-auto ${className}`}>
      <path d="M-10 74 C150 150 300 150 440 96 S740 60 880 110" stroke="#8a4c02" strokeWidth="3" fill="none" />
      <path d="M60 104 l26 10 l-18 24 Z M250 134 l28 -2 l-12 27 Z M430 98 l27 -9 l-6 30 Z M610 76 l28 0 l-13 27 Z M790 88 l27 7 l-18 23 Z" fill="#d6246a" />
      <path d="M154 129 l28 5 l-17 24 Z M342 124 l27 -8 l-7 30 Z M520 82 l28 -5 l-10 28 Z M700 78 l28 3 l-16 25 Z" fill="#1b7347" />
    </svg>
  );
}

/** Bunting that stays small at any width, so that it never crosses the text below it. */
function Garland() {
  return (
    <svg width="100%" height="44" className="absolute top-0 left-0">
      <defs>
        <pattern id="garland" width="176" height="44" patternUnits="userSpaceOnUse">
          <path d="M0 2 Q88 30 176 2" stroke="#8a4c02" strokeWidth="2" fill="none" />
          <path d="M22 9 l20 5 l-13 17 Z M98 17 l20 -2 l-8 20 Z" fill="#d6246a" />
          <path d="M60 15 l20 2 l-11 19 Z M136 12 l19 -5 l-5 20 Z" fill="#1b7347" />
        </pattern>
      </defs>
      <rect width="100%" height="44" fill="url(#garland)" opacity=".8" />
    </svg>
  );
}

/** A quiet cream wall with bunting and a pale skyline, for behind forms and lists. */
export function Backdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden bg-cream">
      <Garland />
      <svg
        viewBox="0 0 860 260"
        preserveAspectRatio="xMidYMax slice"
        className="absolute inset-x-0 bottom-0 h-[42%] w-full"
      >
        <circle cx="640" cy="150" r="96" fill="#ffefc0" />
        <path d="M0 130 H60 V80 H120 V115 H170 V50 H186 V32 H214 V50 H230 V130 H300 V90 H372 V140 H430 V70 C430 36 490 36 490 70 V130 H560 V100 H640 V60 H700 V120 H760 V85 H820 V130 H860 V260 H0 Z" fill="#fdeab8" />
        <path d="M0 190 H90 V160 H190 V200 H270 V260 H0 Z M600 200 H690 V165 H790 V190 H860 V260 H600 Z" fill="#fbe0a0" />
        <path d="M350 260 V214 C312 210 312 168 346 166 C354 136 404 136 412 166 C446 168 446 210 408 214 V260 Z" fill="#dcebcf" />
      </svg>
      <Sprig className="absolute -bottom-14 -left-14 size-56 rotate-[24deg] text-leaf/12" />
      <Sprig className="absolute top-1/4 -right-16 size-56 -rotate-[28deg] text-leaf/12" />
    </div>
  );
}
