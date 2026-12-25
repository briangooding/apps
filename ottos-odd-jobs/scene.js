/* The street. Everything is drawn in SVG; colors come from styles.css so dark mode turns it to night. */
const sign = (x, y, w, h, name, cls = "") => `<rect class="c-sign ${cls}" x="${x}" y="${y}" width="${w}" height="${h}" rx="4"/><text class="signtext" x="${x + w / 2}" y="${y + h * 0.7}" font-size="${Math.min(h * 0.56, w / (name.length * 0.74))}" text-anchor="middle">${name}</text>`;
const crate = (x, y, s = 34) => `<rect class="c-wood" x="${x}" y="${y - s}" width="${s}" height="${s}"/><path class="l-wood" d="M${x} ${y - s * 0.66}h${s}M${x} ${y - s * 0.33}h${s}"/>`;
const windowBox = (x, y, w, h) => `<rect class="c-glass" x="${x}" y="${y}" width="${w}" height="${h}"/><path class="l-frame" d="M${x} ${y}h${w}v${h}h${-w}zM${x + w / 2} ${y}v${h}"/>`;

const PLACES = [
  n => `${sign(270, 176, 190, 34, n)}<path class="l-ink" d="M284 210v42M446 210v42"/><rect class="c-wood" x="250" y="250" width="230" height="12"/><path class="l-wood thick" d="M270 262l20 48M290 262l-20 48M440 262l20 48M460 262l-20 48"/><rect class="c-red" x="300" y="226" width="42" height="24" rx="3"/><path class="l-ink" d="M312 226v-7h18v7"/><rect class="c-paper" x="360" y="242" width="40" height="8"/><rect class="c-paper" x="364" y="234" width="34" height="8"/>`,
  n => `<path class="l-wood thick" d="M250 170v140M480 170v140"/><rect class="c-wood" x="244" y="250" width="242" height="60"/>${sign(262, 262, 206, 36, n)}<path class="c-red" d="M232 170l18-46h230l18 46z"/><path class="c-paper" d="M285 170l8-46h33l-4 46zM361 170l1-46h34l4 46zM441 170l-6-46h33l13 46z"/><rect class="c-paper" x="286" y="232" width="50" height="18"/>${crate(410, 250, 28)}<rect class="c-blue" x="356" y="222" width="32" height="28" rx="3"/>`,
  n => `<path class="c-wall" d="M225 140l135-56 135 56v170H225z"/><path class="l-ink" d="M218 143l142-59 142 59"/>${sign(262, 128, 196, 36, n)}<rect class="c-inside" x="258" y="180" width="204" height="130"/><path class="c-paper" d="M258 180h204v22H258z"/><path class="l-frame" d="M258 191h204"/><rect class="c-wood" x="288" y="262" width="110" height="10"/><path class="l-wood thick" d="M300 272v38M386 272v38"/><rect class="c-blue" x="304" y="238" width="36" height="24" rx="3"/><circle class="c-lamp" cx="360" cy="216" r="8"/>${crate(414, 310, 40)}`,
  n => `<rect class="c-wall" x="215" y="90" width="295" height="220"/><rect class="c-trim" x="207" y="78" width="311" height="16"/>${sign(230, 106, 265, 44, n)}<path class="c-red" d="M222 160h281l12 28H210z"/><path class="c-paper" d="M260 160h38l-3 28h-40zM336 160h38v28h-41zM412 160h38l5 28h-41z"/>${windowBox(236, 198, 150, 84)}<rect class="c-blue" x="256" y="250" width="38" height="32" rx="3"/><circle class="c-lamp" cx="350" cy="222" r="9"/><rect class="c-red" x="326" y="260" width="40" height="22" rx="3"/><rect class="c-door" x="412" y="198" width="70" height="112"/><rect class="c-glass" x="422" y="208" width="50" height="50"/><circle class="c-lamp" cx="472" cy="272" r="4"/>`,
  n => `<rect class="c-wall" x="205" y="34" width="315" height="276"/><rect class="c-trim" x="197" y="24" width="331" height="14"/>${[226, 326, 426].map(x => windowBox(x, 56, 70, 58)).join("")}<circle class="c-lamp" cx="243" cy="76" r="7"/><circle class="c-lamp" cx="443" cy="76" r="7"/>${sign(222, 126, 281, 46, n)}<path class="c-red" d="M212 180h301l12 24H200z"/><path class="c-paper" d="M255 180h40l-3 24h-42zM338 180h42v24h-44zM424 180h42l6 24h-44z"/>${windowBox(226, 212, 160, 74)}<rect class="c-blue" x="246" y="254" width="38" height="32" rx="3"/><circle class="c-lamp" cx="350" cy="234" r="9"/><rect class="c-door" x="414" y="212" width="76" height="98"/><rect class="c-glass" x="424" y="222" width="56" height="44"/>`,
];

export const otto = (mood = "ok") => `<g class="otto ${mood}">
  <path class="l-trouser" d="M136 262v42M160 262v42"/><path class="c-ink" d="M122 312q0-10 14-10h7v10zM153 312v-10h7q14 0 14 10z"/>
  <path class="c-shirt" d="M114 206q34-18 68 0l-6 64h-56z"/>
  <path class="l-shirt" d="${mood === "happy" ? "M118 212q-22-14-20-42M178 212q22-14 20-42" : "M118 212q-20 22-10 46M178 212q20 18 6 40"}"/>
  <path class="c-apron" d="M128 216h40l6 58h-52z"/><path class="l-apron" d="M130 217l6-14M166 217l-6-14M136 244h24"/>
  <circle class="c-skin" cx="148" cy="170" r="31"/><circle class="c-skin" cx="117" cy="172" r="6"/><circle class="c-skin" cx="179" cy="172" r="6"/>
  <path class="c-cap" d="M116 162q2-34 32-34t32 34z"/><path class="c-cap" d="M150 156h44q2 8-6 8h-38z"/>
  <circle class="c-ink" cx="138" cy="172" r="3"/><circle class="c-ink" cx="160" cy="172" r="3"/>
  <path class="c-ink" d="M148 182q-8-6-18 4 10 6 18 1 8 5 18-1-10-10-18-4z"/>
  <path class="l-mouth" d="${mood === "happy" ? "M139 190q9 9 18 0" : mood === "oops" ? "M141 194q7-5 14 0" : "M141 191q7 4 14 0"}"/></g>`;

const EXTRA = {
  plant: `<path class="l-leaf" d="M556 288q-4-40-24-52M556 288q2-46 26-60M556 288v-70"/><ellipse class="c-leaf" cx="531" cy="234" rx="13" ry="8" transform="rotate(38 531 234)"/><ellipse class="c-leaf" cx="583" cy="227" rx="13" ry="8" transform="rotate(-50 583 227)"/><ellipse class="c-leaf" cx="556" cy="212" rx="8" ry="15"/><path class="c-red" d="M538 282h36l-5 28h-26z"/>`,
  cat: `<path class="l-cat" d="M232 305q-16-2-12-20"/><path class="c-cat" d="M226 310q-2-30 18-32 18 4 16 32z"/><path class="c-cat" d="M236 272l-1-14 8 6h8l8-6-1 14q-2 12-11 12t-11-12z"/><circle class="c-lamp" cx="243" cy="271" r="2"/><circle class="c-lamp" cx="251" cy="271" r="2"/>`,
  lights: `<path class="l-ink thin" d="M0 26q160 50 320 6t320 0"/>${[[40, 36], [100, 47], [160, 50], [220, 47], [280, 40], [350, 25], [410, 19], [470, 17], [530, 20], [595, 27]].map(([x, y]) => `<circle class="c-bulb" cx="${x}" cy="${y + 6}" r="7"/>`).join("")}`,
  bike: `<g class="l-bike"><circle cx="38" cy="288" r="22"/><circle cx="98" cy="288" r="22"/><path d="M38 288l18-32h30l12 32M56 256l12 32H38M68 288l18-32-4-12h12M50 252h14"/></g><path class="c-wood" d="M88 232h26l-4 18H92z"/>`,
  robot: `<g><rect class="c-blue" x="584" y="248" width="40" height="40" rx="6"/><rect class="c-metal" x="588" y="216" width="32" height="26" rx="6"/><path class="l-ink" d="M604 216v-10M604 242v6"/><circle class="c-red" cx="604" cy="204" r="4"/><circle class="c-ink" cx="597" cy="229" r="3"/><circle class="c-ink" cx="611" cy="229" r="3"/><circle class="c-ink" cx="594" cy="299" r="11"/><circle class="c-ink" cx="614" cy="299" r="11"/><path class="l-ink" d="M584 262h-14M570 254v16"/></g>`,
};
const openAt = [[402, 218], [424, 180], [274, 210], [424, 224], [429, 234]];

export function scene(s, mood) {
  const name = `${s.name}’s Odd Jobs`, x = s.extras, [ox, oy] = openAt[s.premises];
  const back = id => (x.includes(id) ? EXTRA[id] : "");
  return `<svg class="scene" viewBox="0 0 640 340" role="img" aria-label="${s.name} outside the shop">
  <rect class="c-sky" width="640" height="340"/><circle class="c-sun" cx="566" cy="70" r="30"/>
  <path class="c-far" d="M0 310V196h70v-46h64v70h58v-36h48v126zM500 310V170h52v40h36v-60h52v160z"/>
  <rect class="c-ground" y="310" width="640" height="30"/><path class="l-curb" d="M0 311h640"/>
  ${PLACES[s.premises](name)}${back("lights")}${back("plant")}${back("robot")}
  ${x.includes("open") ? `<g class="opensign"><path class="l-ink" d="M${ox + 22} ${oy - 8}v8"/><rect class="c-open" x="${ox}" y="${oy}" width="46" height="22" rx="4"/><text class="opentext" x="${ox + 23}" y="${oy + 16}" font-size="13" text-anchor="middle">OPEN</text></g>` : ""}
  ${back("bike")}${otto(mood)}${back("cat")}</svg>`;
}
export const portrait = mood => `<svg class="portrait" viewBox="92 118 112 112" aria-hidden="true">${otto(mood)}</svg>`;
