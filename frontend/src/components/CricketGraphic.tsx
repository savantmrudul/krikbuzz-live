export type CricketGraphicKind = "ball" | "wickets" | "bat" | "radar";

export function CricketGraphic({ kind }: { kind: CricketGraphicKind }) {
  const id = "cricket-" + kind;
  return (
    <svg className="cricket-graphic" viewBox="0 0 120 82" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id={id + "-ball"} cx=".3" cy=".25">
          <stop stopColor="#ffbe83"/><stop offset=".48" stopColor="#e95140"/><stop offset="1" stopColor="#8c2639"/>
        </radialGradient>
        <linearGradient id={id + "-wood"} x2="1" y2="1">
          <stop stopColor="#ffe4a7"/><stop offset=".55" stopColor="#df9c54"/><stop offset="1" stopColor="#9b633a"/>
        </linearGradient>
      </defs>
      <ellipse cx="61" cy="72" rx="42" ry="5" fill="#061622" opacity=".55"/>
      {kind === "ball" && <g>
        <path d="M9 51Q25 30 46 30M15 62Q29 45 39 44" stroke="#ffab70" strokeWidth="3" strokeLinecap="round" opacity=".7"/>
        <g transform="translate(67 39) rotate(-32)">
          <circle r="28" fill={`url(#${id}-ball)`} stroke="#ffb37f" strokeWidth="1.5"/>
          <path d="M-25 -9Q0 1 25 12M-23 -15Q1 -5 27 7" stroke="#ffe1a8" strokeWidth="2"/>
          <path d="M-20 -12l-2 6m7-4-2 6m7-4-2 6m7-4-2 6m7-4-2 6m7-4-2 6m7-4-2 6m7-4-2 6" stroke="#ffe1a8" strokeWidth="1.4"/>
        </g>
      </g>}
      {kind === "wickets" && <g>
        <path d="M35 69L80 69L91 63L48 62Z" fill="#39746b"/>
        {[0, 1, 2].map(n => <g key={n}>
          <path d={`M${46+n*13} 65v-45`} stroke="#8d5936" strokeWidth="7" strokeLinecap="round"/>
          <path d={`M${44+n*13} 64v-45`} stroke={`url(#${id}-wood)`} strokeWidth="5" strokeLinecap="round"/>
        </g>)}
        <path d="M42 17l16-2m1 0 17-2" stroke="#f2c785" strokeWidth="5" strokeLinecap="round"/>
        <path d="M25 34l10 5m-14 6 12 2" stroke="#70e9be" strokeWidth="2" strokeLinecap="round"/>
      </g>}
      {kind === "bat" && <g transform="rotate(34 60 41)">
        <path d="M55 8h10v25H55Z" fill="#5fc8b4" stroke="#b2f5d8" strokeWidth="1.5"/>
        <path d="M55 14h10m-10 5h10m-10 5h10" stroke="#256d68" strokeWidth="2"/>
        <path d="M55 30L46 38L44 69L49 75H71L76 69L73 38L65 30Z" fill={`url(#${id}-wood)`} stroke="#ffe0a0" strokeWidth="1.5"/>
        <path d="M60 37v33M51 43l-2 22m18-22 3 22" stroke="#a96d3e" strokeWidth="1.5"/>
        <path d="M48 48h25v8H47Z" fill="#237b82"/>
      </g>}
      {kind === "radar" && <g>
        <rect x="24" y="14" width="73" height="49" rx="8" fill="#143d4a" stroke="#62cdbb" strokeWidth="2"/>
        <path d="M33 50h54M33 39h54M33 28h54M43 20v36m14-36v36m14-36v36m14-36v36" stroke="#2b5960"/>
        <path d="M34 48l13-10 10 5 12-15 8 7 11-13" stroke="#81f3be" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
        <circle cx="88" cy="22" r="4" fill="#ffb575"/>
        <path d="M51 64v5m20-5v5m-26 1h32" stroke="#62cdbb" strokeWidth="3" strokeLinecap="round"/>
      </g>}
    </svg>
  );
}
