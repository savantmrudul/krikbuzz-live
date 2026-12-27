const fs = require("fs");
const dir = require("path").join(__dirname, "../public");
let seed = 47;
function random() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
let crowd = "";
const colors = ["#edbc72","#78aed4","#ec7954","#7e9cbe","#d8e3ed","#429cb5"];
for (let row = 0; row < 9; row++) {
  for (let x = 0; x < 920; x += 7) {
    const y = 139 + row * 9 + 68 * Math.sin((x / 920) * Math.PI);
    const color = colors[Math.floor(random() * colors.length)];
    crowd += '<circle cx="' + (x + random()*3).toFixed(1) + '" cy="' + (y + random()*3).toFixed(1) + '" r="' + (1.1+random()*1.4).toFixed(1) + '" fill="' + color + '" opacity="' + (.35+random()*.55).toFixed(2) + '"/>';
  }
}
let lamps = "";
for (const [x,y] of [[80,51],[793,40]]) {
  lamps += '<g transform="translate('+x+' '+y+')"><path d="M38 25L52 161M42 25L59 161" stroke="#627d94" stroke-width="4"/><path d="M-18 18L-104 242L177 212L89 18Z" fill="url(#beam)" opacity=".35"/><rect x="-23" y="-9" width="121" height="42" rx="8" fill="#c0eaff" opacity=".6" filter="url(#glow)"/><rect x="-20" y="-6" width="115" height="35" rx="5" fill="#26445c" stroke="#8faaba" stroke-width="2"/>';
  for(let r=0;r<2;r++) for(let c=0;c<7;c++) lamps += '<rect x="'+(-15+c*15)+'" y="'+(-2+r*14)+'" width="11" height="10" rx="2" fill="#e4fbff"/>';
  lamps += '</g>';
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 920 520" fill="none">
<style>
@media (prefers-reduced-motion: no-preference) {
 .ball-trail { animation: shimmer 3s ease-in-out infinite; }
 @keyframes shimmer { 50% { opacity: .35; } }
}
</style>
<defs>
 <linearGradient id="sky" x2=".7" y2="1"><stop stop-color="#101b37"/><stop offset=".55" stop-color="#174262"/><stop offset="1" stop-color="#386a80"/></linearGradient>
 <linearGradient id="stand" x2="0" y2="1"><stop stop-color="#34536c"/><stop offset="1" stop-color="#101e38"/></linearGradient>
 <linearGradient id="field" x1="0" y1="215" x2="0" y2="520" gradientUnits="userSpaceOnUse"><stop stop-color="#4b957a"/><stop offset=".35" stop-color="#206b59"/><stop offset="1" stop-color="#103e43"/></linearGradient>
 <linearGradient id="beam" x2="0" y2="1"><stop stop-color="#c3f1ff" stop-opacity=".8"/><stop offset="1" stop-color="#92dfff" stop-opacity="0"/></linearGradient>
 <linearGradient id="kit" x2="1" y2=".8"><stop stop-color="#f7fcff"/><stop offset=".48" stop-color="#a8dce7"/><stop offset="1" stop-color="#548da9"/></linearGradient>
 <linearGradient id="pants" x2="1" y2="1"><stop stop-color="#3e95b3"/><stop offset=".6" stop-color="#1b526f"/><stop offset="1" stop-color="#123347"/></linearGradient>
 <linearGradient id="wood" x2="1" y2="1"><stop stop-color="#ffe5a3"/><stop offset=".5" stop-color="#d5954d"/><stop offset="1" stop-color="#84512d"/></linearGradient>
 <radialGradient id="ball" cx=".32" cy=".25"><stop stop-color="#ffb278"/><stop offset=".52" stop-color="#e45136"/><stop offset="1" stop-color="#8c242c"/></radialGradient>
 <linearGradient id="trail"><stop stop-color="#ff9d5f" stop-opacity="0"/><stop offset="1" stop-color="#ffb270"/></linearGradient>
 <filter id="glow" x="-50%" y="-100%" width="200%" height="300%"><feGaussianBlur stdDeviation="8"/></filter>
 <clipPath id="ground"><path d="M0 259 Q460 210 920 259 V520 H0Z"/></clipPath>
 <pattern id="grain" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="1" cy="2" r=".55" fill="#fff" opacity=".12"/><circle cx="5" cy="5" r=".6" fill="#061724" opacity=".2"/></pattern>
</defs>
<path fill="url(#sky)" d="M0 0H920V520H0Z"/>
<g opacity=".22" stroke="#80bad0"><path d="M0 65Q240 18 450 52T920 41M0 87Q240 40 450 74T920 63" stroke-width="2"/></g>
<path d="M0 132 Q460 204 920 132 L920 270 Q460 230 0 270Z" fill="url(#stand)"/>
${crowd}
<g stroke="#80a2bb" stroke-width="2" opacity=".55">
 <path d="M0 146Q460 221 920 146M0 173Q460 235 920 173M0 202Q460 250 920 202M0 231Q460 259 920 231"/>
 <path d="M45 132L57 247M170 150L177 252M309 166L313 254M610 166L606 254M750 150L744 252M875 132L862 247"/>
</g>
<path d="M0 129 Q460 201 920 129" stroke="#78a3b9" stroke-width="5"/>
${lamps}
<path d="M0 259 Q460 210 920 259 V520 H0Z" fill="url(#field)"/>
<g clip-path="url(#ground)" opacity=".18" fill="#a3c78c">
 <path d="M0 285L920 254V265L0 308Z M0 336L920 274V288L0 370Z M0 417L920 307V328L0 462Z M0 510L920 352V380L250 520H0Z M530 520L920 413V451L700 520Z"/>
</g>
<path d="M0 278 Q460 226 920 278" stroke="#99d4ad" stroke-width="3" opacity=".8"/>
<path d="M0 286 Q460 233 920 286" stroke="#193c3d" stroke-width="5" opacity=".7"/>
<ellipse cx="550" cy="409" rx="270" ry="62" fill="#0a3437" opacity=".25"/>
<path d="M430 272L481 265L704 520H506Z" fill="#a58e62" stroke="#d5bd89" stroke-width="2"/>
<path d="M439 280L488 276M498 367L567 359M504 376L576 368M516 489L679 462" stroke="#f1d9a9" stroke-width="3" opacity=".8"/>
<g stroke="#e1c081" stroke-width="5" stroke-linecap="round"><path d="M454 279v-25m9 24v-25m9 24v-25m-19 1 20-2"/></g>
<path d="M574 451 Q643 427 747 467 Q653 485 550 471Z" fill="#071f2c" opacity=".4"/>
<!-- Batting player -->
<g stroke="#102638" stroke-width="4" stroke-linejoin="round">
 <!-- rear leg and boot -->
 <path d="M664 300 Q697 310 709 346 L731 414 L704 429 L669 367 L634 342Z" fill="url(#pants)"/>
 <path d="M702 388 L722 382 L740 430 L719 444 L701 413Z" fill="#add3de"/>
 <path d="M718 434 L739 421 L754 438 Q779 441 783 451 Q765 462 724 458 L710 451Z" fill="#e6f1ee"/>
 <!-- front leg -->
 <path d="M634 291 Q666 300 670 320 L637 358 L612 396 L579 390 L595 337 L606 306Z" fill="url(#pants)"/>
 <path d="M594 350 L623 360 L607 420 L576 416 L578 383Z" fill="#c2e0e5"/>
 <path d="M578 407 L610 417 L610 435 Q600 447 558 450 L544 445 Q550 434 573 427Z" fill="#edf6f1"/>
 <!-- torso -->
 <path d="M609 187 Q632 176 658 194 Q683 219 677 248 L666 300 Q642 319 604 298 L590 254 L576 222Z" fill="url(#kit)"/>
 <path d="M608 190 Q628 196 645 213 L671 247 L666 276 Q639 235 593 213Z" fill="#207f9d" stroke="none"/>
 <path d="M606 284 Q635 299 668 282 L665 299 Q634 315 603 298Z" fill="#13536b" stroke="none"/>
 <!-- neck and helmet -->
 <path d="M603 167 L627 161 L638 190 Q624 201 608 193Z" fill="#ad7054"/>
 <path d="M582 133 Q594 110 622 116 Q651 123 651 149 L641 172 L614 185 L592 166Z" fill="#c18b67"/>
 <path d="M578 145 Q575 112 603 101 Q636 94 652 122 L657 143 L635 151 L611 140Z" fill="url(#pants)"/>
 <path d="M578 140 L614 138 L632 147 L573 153Z" fill="#287b9a"/>
 <path d="M580 151 L604 150 L617 169 L597 181 L581 169Z" fill="none" stroke="#93b0bc" stroke-width="3"/>
 <path d="M580 159 L608 159 M584 169 L614 169 M592 151 L596 176" fill="none" stroke="#93b0bc" stroke-width="2"/>
 <!-- bat behind hands -->
 <path d="M535 232 L512 203 L461 150 L435 166 L483 222 L504 230 L520 247Z" fill="url(#wood)"/>
 <path d="M520 238 L553 267" stroke="#c0d8d7" stroke-width="11" stroke-linecap="round"/>
 <path d="M443 169 L486 216 M451 163 L494 211" stroke="#ffe2a2" stroke-width="2" opacity=".7"/>
 <!-- arms -->
 <path d="M590 207 Q608 211 615 227 L581 249 L548 254 L538 238 L571 224Z" fill="url(#kit)"/>
 <path d="M643 202 Q661 211 660 228 L631 253 Q621 263 609 263 L558 255 L551 239 L611 240 L628 214Z" fill="url(#kit)"/>
 <path d="M537 236 Q546 229 555 238 L566 249 L557 261 L541 254 L531 245Z" fill="#e8f1e9"/>
 <path d="M552 244 Q563 237 572 248 L578 257 L567 266 L554 263 L546 254Z" fill="#b8d7d9"/>
</g>
<g stroke="#508a9e" stroke-width="2.5" opacity=".9">
 <path d="M585 368L612 378M582 379L608 390M580 391L605 402M710 400L727 394M714 411L731 405M719 422L736 416"/>
 <path d="M588 365L581 405M598 369L591 410M609 374L600 414"/>
</g>
<path d="M533 240 L548 249 M556 249L568 256" stroke="#6493a2" stroke-width="2"/>
<!-- Seam ball and flight -->
<path class="ball-trail" d="M224 242 Q317 184 413 194 Q320 202 237 252Z" fill="url(#trail)" opacity=".8"/>
<g class="flying-ball" transform="translate(230 247) rotate(-28)">
 <circle r="18" fill="#fa9258" opacity=".35" filter="url(#glow)"/>
 <circle r="16" fill="url(#ball)" stroke="#ffb178" stroke-width="1.5"/>
 <path d="M-14 -7 Q0 1 14 7 M-12 -10 Q0 -2 15 4" stroke="#ffe0a8" stroke-width="1.5"/>
 <path d="M-10 -8l-1 4m5-2-1 4m5-2-1 4m5-2-1 4m5-2-1 4m5-2-1 4" stroke="#ffe0a8" stroke-width="1"/>
</g>
<path fill="url(#grain)" d="M0 0H920V520H0Z" opacity=".38" pointer-events="none"/>
</svg>`;
fs.writeFileSync(dir + "/cricket-broadcast.svg", svg);
