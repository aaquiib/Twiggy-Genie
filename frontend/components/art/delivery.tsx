/**
 * The road from the order booth to the girl's door, 1280 units wide. The skyline and the road
 * run past both ends so that wide screens stay filled.
 */
export function DeliveryRoad({ shop, className = "" }: { shop: string; className?: string }) {
  const sign = signLines(shop);
  // Long names still fit on the board.
  const signSize = Math.min(sign.length > 1 ? 14 : 20, 290 / Math.max(...sign.map((line) => line.length)));
  return (
    <svg viewBox="0 0 1280 420" aria-hidden="true" className={`block overflow-visible ${className}`}>
      <circle cx="930" cy="168" r="62" fill="#fff0c7" />
      <path d="M-640 312 V230 H-520 V200 H-440 V244 H-330 V214 H-210 V250 H-90 V206 H10 V236 H90 V196 H110 V178 H140 V196 H158 V240 H300 V204 H370 V178 C370 150 420 150 420 178 V226 H600 V190 H680 V236 H860 V206 H930 V240 H1010 V196 H1100 V228 H1290 V200 H1400 V240 H1520 V210 H1640 V246 H1780 V216 H1920 V312 Z" fill="#f6b183" />
      <path d="M-640 378 H1920" stroke="#ffe08a" strokeWidth="5" strokeDasharray="44 32" />
      <rect x="172" y="186" width="92" height="134" fill="#f8b91c" />
      <rect x="240" y="186" width="24" height="134" fill="#dc9a00" />
      <rect x="163" y="174" width="110" height="16" rx="4" fill="#c8361f" />
      <text x="207" y="209" textAnchor="middle" className="font-display font-extrabold" fontSize="18" fill="#16342a">PCO</text>
      <rect x="182" y="218" width="50" height="90" rx="9" fill="#16342a" />
      <rect x="187" y="226" width="40" height="70" rx="4" fill="#fffaf0" />
      <path d="M197 262 l8 9 l14 -19" stroke="#1b7347" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <rect x="430" y="164" width="160" height="156" fill="#d6246a" />
      <rect x="562" y="164" width="28" height="156" fill="#a01549" />
      <rect x="422" y="154" width="176" height="13" rx="3" fill="#fffaf0" />
      <rect x="424" y="180" width="172" height="34" rx="5" fill="#16342a" />
      {sign.map((line, index) => (
        <text
          key={index}
          x="510"
          y={sign.length > 1 ? 194 + index * 14 : 203}
          textAnchor="middle"
          className="font-display font-bold"
          fontSize={signSize}
          fill="#ffffff"
        >
          {line}
        </text>
      ))}
      <path d="M430 214 h20 v16 a10 9 0 0 1 -20 0 Z M470 214 h20 v16 a10 9 0 0 1 -20 0 Z M510 214 h20 v16 a10 9 0 0 1 -20 0 Z M550 214 h20 v16 a10 9 0 0 1 -20 0 Z" fill="#f8b91c" />
      <path d="M450 214 h20 v16 a10 9 0 0 1 -20 0 Z M490 214 h20 v16 a10 9 0 0 1 -20 0 Z M530 214 h20 v16 a10 9 0 0 1 -20 0 Z M570 214 h20 v16 a10 9 0 0 1 -20 0 Z" fill="#fffaf0" />
      <rect x="446" y="250" width="42" height="70" fill="#5a1230" />
      <circle cx="480" cy="287" r="3" fill="#f8b91c" />
      <rect x="502" y="252" width="56" height="42" fill="#fff0c7" />
      <path d="M512 284 h36 M518 284 a12 12 0 0 1 24 0 Z" stroke="#8a4c02" strokeWidth="4" fill="#e79a35" />
      <rect x="690" y="180" width="150" height="140" fill="#fffaf0" />
      <rect x="814" y="180" width="26" height="140" fill="#eadfc6" />
      <rect x="794" y="124" width="22" height="42" fill="#8f1f14" />
      <path d="M678 186 L700 150 H830 L852 186 Z" fill="#c8361f" />
      <path d="M812 150 H830 L852 186 H826 Z" fill="#8f1f14" />
      <path d="M700 162 H820 M692 174 H824" stroke="#e2614c" strokeWidth="3" />
      <rect x="704" y="206" width="98" height="64" fill="#5a2a12" />
      <path d="M744 262 C738 250 748 246 746 236 C756 242 752 250 758 248 C762 252 766 256 762 262 Z" fill="#f8b91c" />
      <path d="M724 232 H784 C782 248 770 252 754 252 C738 252 726 248 724 232 Z" fill="#b9c8c2" />
      <path d="M716 232 H792" stroke="#eef5f2" strokeWidth="6" strokeLinecap="round" />
      <path d="M778 228 L796 210" stroke="#eef5f2" strokeWidth="5" strokeLinecap="round" />
      <rect x="696" y="268" width="114" height="10" fill="#8a4c02" />
      <path d="M708 290 h34 v30 h-34 Z M760 290 h34 v30 h-34 Z" fill="#eadfc6" />
      <g className="animate-steam">
        <path d="M800 116 C790 104 810 96 800 82 M812 114 C804 102 822 96 814 84" stroke="#ffffff" strokeWidth="7" strokeLinecap="round" fill="none" />
      </g>
      <path d="M890 320 V250 M968 320 V262" stroke="#8a4c02" strokeWidth="12" />
      <path d="M850 240 C844 212 866 198 880 202 C886 178 918 180 920 204 C940 204 946 230 932 244 C918 262 864 262 850 240 Z" fill="#1b7347" />
      <path d="M920 204 C940 204 946 230 932 244 C924 256 904 258 886 256 C914 246 922 226 920 204 Z" fill="#12573a" />
      <path d="M936 254 C930 232 948 220 960 224 C966 206 990 208 992 228 C1008 228 1012 248 1002 258 C990 272 948 272 936 254 Z" fill="#2a9a5f" />
      <path d="M992 228 C1008 228 1012 248 1002 258 C994 267 978 269 964 268 C986 260 994 246 992 228 Z" fill="#1b7347" />
      <path d="M1014 322 V292 C1016 266 1030 256 1050 256 H1074 C1084 264 1090 282 1098 300 V322 Z" fill="#f8b91c" />
      <path d="M1040 266 H1070 C1077 274 1081 286 1083 298 H1040 Z" fill="#16342a" />
      <path d="M1062 268 V298" stroke="#dc9a00" strokeWidth="4" />
      <path d="M1014 302 H1099 V324 H1014 Z" fill="#1b7347" />
      <circle cx="1095" cy="309" r="4" fill="#fff0c7" />
      <circle cx="1031" cy="326" r="10" fill="#16342a" />
      <circle cx="1084" cy="326" r="10" fill="#16342a" />
      <circle cx="1031" cy="326" r="4" fill="#b9c8c2" />
      <circle cx="1084" cy="326" r="4" fill="#b9c8c2" />
      <rect x="1116" y="168" width="156" height="152" fill="#6fb8c9" />
      <rect x="1246" y="168" width="26" height="152" fill="#4c96a8" />
      <rect x="1108" y="158" width="172" height="13" rx="3" fill="#fffaf0" />
      <rect x="1152" y="188" width="86" height="132" fill="#8a4c02" />
      <rect x="1158" y="194" width="74" height="126" fill="#fff0c7" />
      <path d="M1150 192 Q1172 208 1195 194 Q1218 208 1240 192" stroke="#1b7347" strokeWidth="3" fill="none" />
      <circle cx="1152" cy="193" r="6" fill="#ee7a1c" />
      <circle cx="1164" cy="199" r="6" fill="#f8b91c" />
      <circle cx="1178" cy="200" r="6" fill="#ee7a1c" />
      <circle cx="1195" cy="195" r="6" fill="#f8b91c" />
      <circle cx="1212" cy="200" r="6" fill="#ee7a1c" />
      <circle cx="1226" cy="199" r="6" fill="#f8b91c" />
      <circle cx="1238" cy="193" r="6" fill="#ee7a1c" />
    </svg>
  );
}

/** Splits a long shop name at the space nearest its middle. */
function signLines(shop: string): string[] {
  if (shop.length <= 20) return [shop];
  const middle = shop.length / 2;
  const spaces = [...shop.matchAll(/ /g)].map((match) => match.index);
  if (spaces.length === 0) return [shop];
  const cut = spaces.reduce((best, at) => (Math.abs(at - middle) < Math.abs(best - middle) ? at : best));
  return [shop.slice(0, cut), shop.slice(cut + 1)];
}

/** Genie's red scooter with its green delivery box. */
export function Scooter({ rolling, className = "" }: { rolling: boolean; className?: string }) {
  const wheel = rolling ? "animate-wheel" : "";
  return (
    <svg viewBox="0 0 150 110" aria-hidden="true" className={`block ${className}`}>
      <ellipse cx="76" cy="107" rx="72" ry="4" fill="#2c3833" />
      <g className={`origin-[30px_90px] ${wheel}`}>
        <circle cx="30" cy="90" r="17" fill="#16201c" />
        <circle cx="30" cy="90" r="9" fill="#dfe8e4" />
        <path d="M21 90 H39 M30 81 V99" stroke="#6f8179" strokeWidth="3" />
      </g>
      <g className={`origin-[122px_90px] ${wheel}`}>
        <circle cx="122" cy="90" r="17" fill="#16201c" />
        <circle cx="122" cy="90" r="9" fill="#dfe8e4" />
        <path d="M113 90 H131 M122 81 V99" stroke="#6f8179" strokeWidth="3" />
      </g>
      <path d="M8 78 C8 54 26 48 72 50 L80 74 H100 L108 26 C114 23 119 27 119 34 L118 64 C130 66 140 74 142 84 C134 76 112 74 104 88 H52 C48 72 18 68 12 86 C9 84 8 82 8 78 Z" fill="#c8361f" />
      <path d="M52 88 C50 76 40 70 30 70 C44 66 60 70 66 80 H102 L104 88 Z" fill="#8f1f14" />
      <path d="M16 62 C24 54 40 54 54 54" stroke="#f08a74" strokeWidth="4" strokeLinecap="round" fill="none" />
      <path d="M40 48 H78" stroke="#16342a" strokeWidth="9" strokeLinecap="round" />
      <path d="M112 26 L98 17" stroke="#16342a" strokeWidth="6" strokeLinecap="round" />
      <circle cx="119" cy="36" r="6" fill="#fff0c7" />
      <rect x="0" y="6" width="38" height="40" rx="5" fill="#1b7347" />
      <rect x="29" y="6" width="9" height="40" rx="4" fill="#12573a" />
      <rect x="0" y="6" width="38" height="9" rx="4" fill="#2a9a5f" />
      <g transform="translate(5 18) scale(.98)" fill="#ffe08a">
        <path d="M11.1 23h1.8V8h-1.8z" />
        <path d="M12 9.5C9 7 9.4 3 12 1c2.6 2 3 6 0 8.5z" />
        <path d="M11.5 15.500C7.5 16 4 13.6 3.5 9.500c4.2-.4 7.6 2 8 6z" />
        <path d="M12.5 15.500c4 .5 7.5-1.9 8-6-4.2-.4-7.6 2-8 6z" />
      </g>
    </svg>
  );
}
