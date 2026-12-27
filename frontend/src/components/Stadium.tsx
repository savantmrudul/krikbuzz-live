export function Stadium() {
  return (
    <div className="stadium-art" aria-hidden="true">
      <svg viewBox="0 0 520 340" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="fieldGlow"><stop stopColor="#69e6a3" stopOpacity=".35"/><stop offset="1" stopColor="#0b3b39" stopOpacity="0"/></radialGradient>
          <linearGradient id="grass" x1="260" y1="120" x2="260" y2="325" gradientUnits="userSpaceOnUse"><stop stopColor="#176c57"/><stop offset="1" stopColor="#092f32"/></linearGradient>
          <linearGradient id="stands" x1="260" y1="65" x2="260" y2="205" gradientUnits="userSpaceOnUse"><stop stopColor="#27445d"/><stop offset="1" stopColor="#102739"/></linearGradient>
          <filter id="lightBlur"><feGaussianBlur stdDeviation="5"/></filter>
          <clipPath id="ovalField"><ellipse cx="260" cy="225" rx="219" ry="87"/></clipPath>
        </defs>
        <ellipse cx="260" cy="204" rx="255" ry="133" fill="url(#fieldGlow)"/>
        <g className="stadium-lights">
          <path d="M69 62L143 190L44 168Z M451 62L377 190L476 168Z" fill="#a2ffdd" opacity=".09"/>
          <g fill="#a8ffe3" filter="url(#lightBlur)" opacity=".8"><rect x="39" y="52" width="65" height="13" rx="6"/><rect x="416" y="52" width="65" height="13" rx="6"/></g>
          <g stroke="#507185" strokeWidth="3"><path d="M71 65L79 157M449 65L441 157"/></g>
          <g fill="#d5fff1"><rect x="40" y="53" width="62" height="9" rx="3"/><rect x="418" y="53" width="62" height="9" rx="3"/></g>
          <g stroke="#356457" strokeWidth="2"><path d="M51 53v9m11-9v9m11-9v9m11-9v9m11-9v9M429 53v9m11-9v9m11-9v9m11-9v9m11-9v9"/></g>
        </g>
        <ellipse cx="260" cy="182" rx="245" ry="100" fill="url(#stands)" stroke="#3c596c" strokeWidth="2"/>
        <g stroke="#688296" opacity=".42">
          <ellipse cx="260" cy="182" rx="235" ry="91"/><ellipse cx="260" cy="182" rx="224" ry="81"/><ellipse cx="260" cy="182" rx="213" ry="71"/>
        </g>
        <ellipse cx="260" cy="225" rx="223" ry="91" fill="#071f28" stroke="#397961" strokeWidth="3"/>
        <ellipse cx="260" cy="225" rx="219" ry="87" fill="url(#grass)"/>
        <g clipPath="url(#ovalField)" opacity=".2" fill="#70c18a">
          <path d="M30 154L490 186V199L30 168Z M30 185L490 217V232L30 200Z M30 218L490 250V266L30 234Z M30 252L490 284V301L30 269Z"/>
        </g>
        <ellipse cx="260" cy="225" rx="192" ry="73" stroke="#83e5b2" strokeOpacity=".55" strokeWidth="1.5" strokeDasharray="5 5"/>
        <ellipse cx="260" cy="225" rx="81" ry="34" stroke="#83e5b2" strokeOpacity=".4"/>
        <path d="M246 191L267 188L281 255L257 260Z" fill="#c1a571" stroke="#e3c99c" strokeWidth="1.5"/>
        <g stroke="#f1dbac" strokeWidth="1.5"><path d="M247 198l21-3m-13 56 23-5"/><path d="M253 194v-8m4 7v-8m4 8v-8M264 252v-9m4 8v-9m4 8v-9"/></g>
        <g className="stadium-orbit" stroke="#70f0bd" strokeWidth="2" strokeLinecap="round"><path d="M65 256c19 27 69 48 125 55" strokeDasharray="18 160"/><circle cx="65" cy="256" r="3" fill="#70f0bd"/></g>
        <g className="stadium-spark" fill="#8cf5c4"><circle cx="126" cy="37" r="2"/><circle cx="374" cy="27" r="2"/><circle cx="492" cy="109" r="1.5"/></g>
      </svg>
    </div>
  );
}
