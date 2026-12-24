interface Props {
  talking?: boolean;
  tired?: boolean;
  className?: string;
}

/** The hungry girl from the login page. Decorative. */
export function Girl({ talking = false, tired = false, className = "" }: Props) {
  return (
    <svg viewBox="0 -12 260 352" aria-hidden="true" className={`block h-auto ${className}`}>
      <circle cx="122" cy="26" r="28" fill="#2b1a17" />
      <path d="M106 14 C114 6 126 4 136 10" stroke="#5a3a32" strokeWidth="5" strokeLinecap="round" fill="none" />
      <path d="M80 104 C74 54 102 30 142 30 C182 30 206 58 202 104 C201 130 196 150 186 164 L96 164 C86 148 81 128 80 104 Z" fill="#2b1a17" />
      <circle cx="92" cy="38" r="7" fill="#ffffff" />
      <circle cx="103" cy="46" r="7" fill="#fff0c7" />
      <circle cx="116" cy="50" r="7" fill="#ffffff" />
      <circle cx="130" cy="50" r="7" fill="#fff0c7" />
      <circle cx="143" cy="46" r="7" fill="#ffffff" />
      <circle cx="152" cy="37" r="7" fill="#fff0c7" />
      <path d="M122 138 H162 L166 194 C156 208 130 208 118 194 Z" fill="#b87349" />
      <path d="M44 340 C44 262 58 216 104 198 L118 190 C130 208 156 208 166 190 L182 198 C224 214 238 262 240 340 Z" fill="#d6246a" />
      <path d="M194 204 C226 220 238 264 240 340 L184 340 C202 300 206 250 194 204 Z" fill="#a01549" />
      <path d="M113 194 C126 219 158 219 171 194" stroke="#f8b91c" strokeWidth="6" fill="none" />
      <path d="M142 216 V262" stroke="#f8b91c" strokeWidth="4" />
      <circle cx="142" cy="232" r="4" fill="#fff0c7" />
      <circle cx="142" cy="248" r="4" fill="#fff0c7" />
      <path d="M60 232 C74 210 92 200 110 194 L126 214 C108 252 102 300 100 340 L46 340 C46 294 48 256 60 232 Z" fill="#1b7347" />
      <path d="M126 214 C108 252 102 300 100 340 L86 340 C88 298 96 250 116 202 Z" fill="#f8b91c" />
      <path d="M70 246 C62 274 60 306 60 340" stroke="#12573a" strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M91 98 C91 64 112 46 142 46 C174 46 192 66 191 98 C190 134 168 160 144 160 C118 160 92 132 91 98 Z" fill="#dc9a6c" />
      <path d="M176 60 C187 70 192 84 191 98 C190 134 168 160 144 160 C168 144 182 108 176 60 Z" fill="#c98055" />
      <ellipse cx="91" cy="106" rx="8" ry="12" fill="#dc9a6c" />
      <circle cx="89" cy="121" r="4" fill="#f8b91c" />
      <path d="M79 138 C81 123 97 123 99 138 Z" fill="#f8b91c" />
      <circle cx="82" cy="142" r="3" fill="#dc9a00" />
      <circle cx="89" cy="143" r="3" fill="#dc9a00" />
      <circle cx="96" cy="142" r="3" fill="#dc9a00" />
      <path d="M87 106 C80 62 106 38 144 38 C182 38 202 64 196 106 C190 86 178 72 160 60 C142 78 118 84 104 84 C95 90 90 97 87 106 Z" fill="#2b1a17" />
      <path d="M110 56 C122 48 136 45 150 47" stroke="#5a3a32" strokeWidth="5" strokeLinecap="round" fill="none" />
      <circle cx="144" cy="84" r="3.5" fill="#c8361f" />
      <path d="M112 95 Q121 88 131 94 M157 94 Q166 88 175 95" stroke="#2b1a17" strokeWidth="4" strokeLinecap="round" fill="none" />
      <g className="origin-[143px_109px] animate-blink">
        <ellipse cx="123" cy="109" rx="6" ry="8" fill="#2b1a17" />
        <ellipse cx="166" cy="109" rx="6" ry="8" fill="#2b1a17" />
        <circle cx="125.5" cy="106" r="2.3" fill="#ffffff" />
        <circle cx="168.5" cy="106" r="2.3" fill="#ffffff" />
      </g>
      {tired && (
        <g>
          <path d="M113 98 H133 V109 H113 Z" fill="#dc9a6c" />
          <path d="M156 98 H176 V109 H156 Z" fill="#d49062" />
          <path d="M114 109 H132 M157 109 H175" stroke="#2b1a17" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      )}
      <path d="M145 110 Q151 121 142 123" stroke="#a8643c" strokeWidth="3" strokeLinecap="round" fill="none" />
      <ellipse cx="111" cy="126" rx="9" ry="5" fill="#ea7a62" opacity=".6" />
      <ellipse cx="176" cy="126" rx="8" ry="5" fill="#ea7a62" opacity=".6" />
      {!talking && (
        <path d="M130 135 Q144 147 158 134" stroke="#8c2a2a" strokeWidth="4" strokeLinecap="round" fill="none" />
      )}
      {talking && (
        <g>
          <path d="M129 133 H159 Q156 151 144 151 Q132 151 129 133 Z" fill="#8c2a2a" />
          <path d="M131 133 H157 L155 138 H133 Z" fill="#ffffff" />
          <ellipse cx="144" cy="147" rx="7" ry="3" fill="#ea7a62" />
        </g>
      )}
      <path d="M222 254 C234 284 226 312 204 326" stroke="#a01549" strokeWidth="38" strokeLinecap="round" fill="none" />
      <path d="M220 256 C230 282 222 306 204 318" stroke="#d6246a" strokeWidth="26" strokeLinecap="round" fill="none" />
      <g transform="rotate(-10 164 244)">
        <rect x="142" y="206" width="44" height="76" rx="9" fill="#16342a" />
        <rect x="142" y="206" width="8" height="76" rx="4" fill="#4d7a69" />
        <circle cx="173" cy="219" r="6" fill="#4d7a69" />
      </g>
      <path d="M202 316 L180 276" stroke="#dc9a6c" strokeWidth="22" strokeLinecap="round" fill="none" />
      <path d="M184 312 l22 -12 M179 303 l22 -12" stroke="#f8b91c" strokeWidth="5" strokeLinecap="round" />
      <circle cx="178" cy="268" r="15" fill="#dc9a6c" />
      <path d="M172 254 L152 250 M170 264 L150 262 M170 274 L152 274 M182 258 L188 236" stroke="#dc9a6c" strokeWidth="9" strokeLinecap="round" />
    </svg>
  );
}
