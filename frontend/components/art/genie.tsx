export type GenieMood = "normal" | "happy" | "no" | "shy" | "cheer";

interface Props {
  mood?: GenieMood;
  /** Eyes move left (below zero) or right, in drawing units. About 5 is enough. */
  look?: number;
  ladle?: boolean;
  className?: string;
}

/** Genie the robot. Decorative: the words next to it carry the meaning. */
export function Genie({ mood = "normal", look = 0, ladle = false, className = "" }: Props) {
  const smilingEyes = mood === "happy" || mood === "cheer";
  return (
    <svg
      viewBox="0 -8 240 328"
      aria-hidden="true"
      className={`block h-auto animate-float overflow-visible ${className}`}
    >
      <path d="M80 204 C82 244 104 250 124 262 C142 273 138 290 112 300 C102 304 98 311 104 317 C142 316 176 292 164 262 C157 246 159 232 162 204 Z" fill="#f8b91c" />
      <path d="M136 220 C138 244 150 254 154 268 C158 290 134 308 104 317 C142 316 176 292 164 262 C157 246 159 232 162 204 Z" fill="#dc9a00" />
      <path d="M92 226 C98 242 112 248 126 256" stroke="#ffe08a" strokeWidth="6" strokeLinecap="round" fill="none" />
      {(mood === "normal" || mood === "happy") && (
        <g>
          <path d="M84 172 C62 176 52 188 46 202" stroke="#fffaf0" strokeWidth="15" strokeLinecap="round" fill="none" />
          <circle cx="44" cy="206" r="13" fill="#f8b91c" />
          <path d="M156 172 C180 178 192 168 200 154" stroke="#eadfc6" strokeWidth="15" strokeLinecap="round" fill="none" />
          {ladle && (
            <g>
              <path d="M199 168 L215 92" stroke="#8ea39b" strokeWidth="7" strokeLinecap="round" />
              <path d="M196 74 H240 C240 98 228 106 218 106 C206 106 196 98 196 74 Z" fill="#dfe8e4" />
              <path d="M226 74 H240 C240 98 228 106 218 106 C226 98 228 88 226 74 Z" fill="#a9bbb4" />
              <ellipse cx="218" cy="74" rx="22" ry="7" fill="#e79a35" />
              <path d="M208 73 l6 -2 M221 76 l6 -2" stroke="#1b7347" strokeWidth="4" strokeLinecap="round" />
              <path d="M210 60 q-6 -8 0 -16 M226 60 q-6 -8 0 -16" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" fill="none" />
            </g>
          )}
          <circle cx="203" cy="149" r="13" fill="#f8b91c" />
          <path d="M208 139 a13 13 0 0 1 2 20" stroke="#dc9a00" strokeWidth="5" fill="none" strokeLinecap="round" />
        </g>
      )}
      {mood === "no" && (
        <g>
          <path d="M84 172 C66 178 62 190 76 202" stroke="#fffaf0" strokeWidth="15" strokeLinecap="round" fill="none" />
          <circle cx="80" cy="204" r="12" fill="#f8b91c" />
          <path d="M156 172 C184 172 200 164 210 148" stroke="#eadfc6" strokeWidth="15" strokeLinecap="round" fill="none" />
          <path d="M202 126 v-16 M212 124 v-20 M222 127 v-15 M198 138 l-9 -7" stroke="#f8b91c" strokeWidth="9" strokeLinecap="round" />
          <circle cx="212" cy="136" r="16" fill="#f8b91c" />
        </g>
      )}
      {mood === "cheer" && (
        <g>
          <path d="M84 172 C54 164 38 146 30 122" stroke="#fffaf0" strokeWidth="15" strokeLinecap="round" fill="none" />
          <circle cx="28" cy="114" r="14" fill="#f8b91c" />
          <path d="M156 172 C186 164 202 146 210 122" stroke="#eadfc6" strokeWidth="15" strokeLinecap="round" fill="none" />
          <circle cx="212" cy="114" r="14" fill="#f8b91c" />
        </g>
      )}
      <path d="M78 168 C78 148 96 140 120 140 C144 140 162 148 162 168 L164 200 C164 218 146 226 120 226 C94 226 76 218 76 200 Z" fill="#fffaf0" />
      <path d="M142 142 C156 147 162 156 162 168 L164 200 C164 218 146 226 124 226 C148 214 154 178 142 142 Z" fill="#eadfc6" />
      <circle cx="116" cy="194" r="15" fill="#f8b91c" />
      <g transform="translate(105.2 183) scale(.9)" fill="#1b7347">
        <path d="M11.1 23h1.8V8h-1.8z" />
        <path d="M12 9.5C9 7 9.4 3 12 1c2.6 2 3 6 0 8.5z" />
        <path d="M11.5 15.5C7.5 16 4 13.6 3.5 9.5c4.2-.4 7.6 2 8 6z" />
        <path d="M12.5 15.5c4 .5 7.5-1.9 8-6-4.2-.4-7.6 2-8 6z" />
      </g>
      <path d="M136 156 L160 152 L171 192 L149 197 Z" fill="#8f1f14" />
      <path d="M142 172 l23 -5 M145 184 l23 -5" stroke="#ffd9d2" strokeWidth="3" />
      <path d="M149 197 l1 8 M156 195 l1 8 M163 194 l1 8 M170 192 l1 8" stroke="#8f1f14" strokeWidth="3" strokeLinecap="round" />
      <path d="M82 142 C100 154 140 154 158 142 L163 157 C144 171 96 171 77 157 Z" fill="#c8361f" />
      <path d="M96 150 l-5 14 M110 153 l-2 15 M126 153 l2 15 M141 150 l5 14" stroke="#ffd9d2" strokeWidth="3" />
      <g className="origin-[120px_38px] animate-sway">
        <g transform="translate(99 -5) scale(1.75)">
          <path d="M11.1 26h1.8V8h-1.8z" fill="#12573a" />
          <path d="M12 9.5C9 7 9.4 3 12 1c2.6 2 3 6 0 8.5z" fill="#2a9a5f" />
          <path d="M11.5 15.5C7.5 16 4 13.6 3.5 9.5c4.2-.4 7.6 2 8 6z" fill="#2a9a5f" />
          <path d="M12.5 15.5c4 .5 7.5-1.9 8-6-4.2-.4-7.6 2-8 6z" fill="#1b7347" />
          <path d="M11.5 21.5c-3.3.4-6.2-1.6-6.6-5 3.5-.3 6.3 1.7 6.6 5z" fill="#2a9a5f" />
          <path d="M12.5 21.5c3.3.4 6.2-1.6 6.6-5-3.5-.3-6.3 1.7-6.6 5z" fill="#1b7347" />
        </g>
      </g>
      <rect x="36" y="70" width="18" height="36" rx="9" fill="#f8b91c" />
      <rect x="186" y="70" width="18" height="36" rx="9" fill="#dc9a00" />
      <rect x="48" y="34" width="144" height="106" rx="46" fill="#fffaf0" />
      <path d="M146 140 C172 140 192 120 192 94 L192 80 C192 54 172 34 146 34 C168 44 180 64 180 86 C180 114 162 134 128 140 Z" fill="#eadfc6" />
      <path d="M60 74 C62 58 73 47 88 44" stroke="#ffffff" strokeWidth="6" strokeLinecap="round" fill="none" />
      <rect x="64" y="54" width="112" height="70" rx="31" fill="#16342a" />
      <path d="M82 63 C90 59 100 59 110 59" stroke="#4d7a69" strokeWidth="4" strokeLinecap="round" fill="none" />
      {!smilingEyes && (
        <g transform={`translate(${look} 0)`}>
          <g className="origin-[120px_86px] animate-blink">
            <ellipse cx="99" cy="86" rx="9" ry="12" fill="#ffd45a" />
            <ellipse cx="141" cy="86" rx="9" ry="12" fill="#ffd45a" />
            <circle cx="102" cy="81" r="3" fill="#ffffff" />
            <circle cx="144" cy="81" r="3" fill="#ffffff" />
          </g>
        </g>
      )}
      {smilingEyes && (
        <path d="M88 91 Q99 74 110 91 M130 91 Q141 74 152 91" stroke="#ffd45a" strokeWidth="6" strokeLinecap="round" fill="none" />
      )}
      {mood === "no" && (
        <path d="M86 66 L108 73 M154 66 L132 73" stroke="#ffd45a" strokeWidth="5" strokeLinecap="round" fill="none" />
      )}
      {(mood === "normal" || mood === "happy" || mood === "shy") && (
        <path d="M109 104 Q120 114 131 104" stroke="#ffd45a" strokeWidth="5" strokeLinecap="round" fill="none" />
      )}
      {mood === "cheer" && (
        <path d="M106 101 H134 Q132 117 120 117 Q108 117 106 101 Z" fill="#ffd45a" />
      )}
      {mood === "no" && (
        <path d="M110 111 Q120 102 130 111" stroke="#ffd45a" strokeWidth="5" strokeLinecap="round" fill="none" />
      )}
      <ellipse cx="80" cy="103" rx="7" ry="4" fill="#ee7f5a" />
      <ellipse cx="160" cy="103" rx="7" ry="4" fill="#ee7f5a" />
      {mood === "shy" && (
        <g>
          <path d="M84 170 C44 164 46 116 80 94" stroke="#fffaf0" strokeWidth="15" strokeLinecap="round" fill="none" />
          <path d="M156 170 C196 164 194 116 160 94" stroke="#eadfc6" strokeWidth="15" strokeLinecap="round" fill="none" />
          <ellipse cx="95" cy="86" rx="21" ry="17" fill="#f8b91c" />
          <ellipse cx="145" cy="86" rx="21" ry="17" fill="#f8b91c" />
          <path d="M100 77 l12 2 M101 86 l13 0 M100 95 l12 -2 M140 77 l-12 2 M139 86 l-13 0 M140 95 l-12 -2" stroke="#dc9a00" strokeWidth="3" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}

/** Just Genie's head, for beside a chat reply. */
export function GenieFace({ mood }: { mood?: GenieMood }) {
  return (
    <span className="block size-10 shrink-0 overflow-hidden rounded-full bg-turmeric">
      {/* The whole drawing, enlarged so that only the head shows. */}
      <Genie mood={mood} className="-mt-px -ml-2 w-14 max-w-none animate-none" />
    </span>
  );
}
