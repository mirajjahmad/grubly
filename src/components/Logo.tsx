// The mark: a serif "g" (Instrument Serif glyph, outlined so it renders without the web font) on a red gradient tile.
const G_PATH = "M178 -215Q102 -215 58.0 -184.5Q14 -154 14 -111Q14 -93 19.0 -78.5Q24 -64 40.5 -45.0Q57 -26 91 4Q103 15 103.0 24.5Q103 34 91 39Q55 54 48.0 77.5Q41 101 65 121L137 183Q149 193 136 200Q95 220 71.0 262.0Q47 304 47 352Q47 398 67.0 435.0Q87 472 121.0 494.0Q155 516 197 516Q221 516 243 508Q257 503 260 517Q269 555 293.5 576.5Q318 598 342 598Q365 598 379.5 584.5Q394 571 394 551Q394 534 384.0 524.0Q374 514 359 514Q346 514 340.0 519.0Q334 524 329.0 529.0Q324 534 313 534Q289 534 283 508Q280 498 283.5 491.0Q287 484 294 477Q318 454 331.5 421.0Q345 388 345 348Q345 300 325.5 262.0Q306 224 272.5 202.0Q239 180 197 180Q179 180 166.0 172.5Q153 165 140 151L123 132Q110 116 115.5 101.5Q121 87 143 87H229Q301 87 343.0 51.5Q385 16 385 -46Q385 -95 357.0 -133.0Q329 -171 282.5 -193.0Q236 -215 178 -215ZM196 205Q232 205 253.0 244.0Q274 283 274 350Q274 415 252.5 454.5Q231 494 196 494Q161 494 139.5 454.5Q118 415 118 350Q118 283 139.0 244.0Q160 205 196 205ZM190 -193Q226 -193 256.0 -177.0Q286 -161 303.5 -132.5Q321 -104 321 -68Q321 -23 294.5 1.5Q268 26 220 26H197Q166 26 150.5 20.0Q135 14 121 -1Q90 -34 82.0 -54.0Q74 -74 74 -95Q74 -139 104.5 -166.0Q135 -193 190 -193Z";

export function Logo({ size = 40, withText }: { size?: number; withText?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
        <defs>
          <linearGradient id="grubly-red" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#E23B3F" />
            <stop offset="1" stopColor="#9E0F1B" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill="url(#grubly-red)" />
        <path transform="translate(32 33) scale(0.052 -0.052) translate(-204 -191.5)" fill="#fff" d={G_PATH} />
      </svg>
      {withText ? <span className="font-display text-[28px] leading-none tracking-tight">grubly</span> : null}
    </span>
  );
}
