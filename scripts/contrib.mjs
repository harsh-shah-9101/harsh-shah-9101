// Draws assets/contrib.svg: the last year of GitHub contributions as an
// animated dot matrix (black card, green levels), in the same look as the
// rest of this profile. Run by .github/workflows/contrib.yml every day.
//
//   GITHUB_TOKEN=... GH_USER=harsh-shah-9101 node scripts/contrib.mjs
//
// Animation (pure CSS, so it plays inside a README image):
// - weeks light up left to right, like a scanner booting
// - the totals flip in like a departure board
// - a green glint sweeps across the grid every few seconds
// - today's dot pulses
import { writeFileSync, mkdirSync } from 'node:fs';

const USER = process.env.GH_USER || 'harsh-shah-9101';
const TOKEN = process.env.GITHUB_TOKEN;
if (!TOKEN) throw new Error('GITHUB_TOKEN is required');

const query = `query($login:String!){user(login:$login){contributionsCollection{contributionCalendar{
  totalContributions weeks{contributionDays{date contributionCount contributionLevel weekday}}}}}}`;
const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json', 'User-Agent': 'contrib-svg' },
  body: JSON.stringify({ query, variables: { login: USER } }),
});
const json = await res.json();
if (!json.data?.user) throw new Error('GraphQL failed: ' + JSON.stringify(json).slice(0, 300));
const cal = json.data.user.contributionsCollection.contributionCalendar;
const weeks = cal.weeks.map((w) => w.contributionDays);
const days = weeks.flat();

// ---- stats
const LEVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
let longest = 0, run = 0;
for (const d of days) { run = d.contributionCount > 0 ? run + 1 : 0; longest = Math.max(longest, run); }
let current = 0;
for (let i = days.length - 1; i >= 0; i--) {
  if (days[i].contributionCount > 0) current++;
  else if (i === days.length - 1) continue; // today may still be empty
  else break;
}
const best = days.reduce((a, d) => (d.contributionCount > a.contributionCount ? d : a), days[0]);

// ---- drawing helpers
const GREEN = '#06C167';
const MUTED = '#8E8E8E';
const SANS = "Inter, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const MONO = "'Space Mono', ui-monospace, 'SF Mono', Menlo, Consolas, monospace";
const FONT = {
  0: [0x0E, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0E], 1: [0x04, 0x0C, 0x04, 0x04, 0x04, 0x04, 0x0E],
  2: [0x0E, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1F], 3: [0x1F, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0E],
  4: [0x02, 0x06, 0x0A, 0x12, 0x1F, 0x02, 0x02], 5: [0x1F, 0x10, 0x1E, 0x01, 0x01, 0x11, 0x0E],
  6: [0x06, 0x08, 0x10, 0x1E, 0x11, 0x11, 0x0E], 7: [0x1F, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  8: [0x0E, 0x11, 0x11, 0x0E, 0x11, 0x11, 0x0E], 9: [0x0E, 0x11, 0x11, 0x0F, 0x01, 0x02, 0x0C],
  ',': [0, 0, 0, 0, 0, 0x04, 0x08],
};
const f = (n) => +n.toFixed(2);

function dotText(text, x, y, pitch, color, flipStart) {
  const r = pitch * 0.38;
  const cols = [];
  let col = 0;
  for (const ch of String(text)) {
    const rows = FONT[ch] || [0, 0, 0, 0, 0, 0, 0];
    for (let c = 0; c < 5; c++) {
      let g = '';
      for (let rr = 0; rr < 7; rr++) {
        const on = (rows[rr] >> (4 - c)) & 1;
        const cx = x + (col * 6 + c) * pitch + pitch / 2;
        const cy = y + rr * pitch + pitch / 2;
        g += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(on ? r : r * 0.7)}" fill="${on ? color : 'rgba(255,255,255,.06)'}"/>`;
      }
      cols.push(g);
    }
    col++;
  }
  const n = cols.length;
  return cols.map((g, i) => `<g class="fc" style="animation-delay:${f(flipStart + (i / n) * 0.6)}s">${g}</g>`).join('');
}
const textW = (t, p) => (String(t).length * 6 - 1) * p;

// ---- layout
const W = 1200, GAP = 20.5, R = 7.6;
const gx0 = 64, gy0 = 174;
const H = gy0 + 7 * GAP + 92;
const FILL = ['#1A1A1A', '#0B4D2C', '#078A4B', '#06C167', '#7CF5B8'];
const SCALE = [0.55, 0.8, 0.9, 1, 1.08];

const css = [
  '.wk{animation:wk .5s cubic-bezier(.2,.8,.2,1) backwards;transform-box:fill-box;transform-origin:center}',
  '@keyframes wk{from{opacity:0;transform:scale(0)}}',
  '.fc{animation:fc .3s cubic-bezier(.2,.8,.2,1) backwards;transform-box:fill-box;transform-origin:center}',
  '@keyframes fc{from{transform:scaleY(0)}}',
  '.up{animation:up .7s cubic-bezier(.2,.8,.2,1) backwards}',
  '@keyframes up{from{opacity:0;transform:translateY(12px)}}',
  `.gl{animation:gl 6s cubic-bezier(.45,0,.55,1) 2.4s infinite backwards}`,
  `@keyframes gl{0%{transform:translateX(0);opacity:0}6%{opacity:1}60%{transform:translateX(${W}px);opacity:1}61%,100%{opacity:0;transform:translateX(${W}px)}}`,
  '.td{animation:td 1.4s ease-in-out infinite;transform-box:fill-box;transform-origin:center}',
  '@keyframes td{50%{transform:scale(1.9);opacity:.15}}',
  '@media (prefers-reduced-motion: reduce){*{animation:none!important}.gl{opacity:0}}',
];

const out = [];
out.push(`<defs><clipPath id="card"><rect width="${W}" height="${H}" rx="28"/></clipPath>`
  + `<linearGradient id="glint" x1="0" x2="1"><stop offset="0" stop-color="${GREEN}" stop-opacity="0"/>`
  + `<stop offset=".7" stop-color="${GREEN}" stop-opacity=".22"/><stop offset="1" stop-color="#7CF5B8" stop-opacity=".55"/>`
  + `</linearGradient></defs>`);
out.push(`<g clip-path="url(#card)"><rect width="${W}" height="${H}" fill="#000"/>`);

// Header: big total on the left, three stats on the right.
out.push(`<g class="up"><text x="66" y="52" fill="${MUTED}" font-family="${MONO}" font-size="13" font-weight="700" letter-spacing="2.5">CONTRIBUTIONS · LAST 12 MONTHS</text></g>`);
const total = cal.totalContributions.toLocaleString('en-US');
out.push(dotText(total, 64, 68, 6.2, '#fff', 0.3));
const stats = [
  [String(current), 'CURRENT STREAK'],
  [String(longest), 'LONGEST STREAK'],
  [String(best.contributionCount), 'BEST DAY'],
];
stats.forEach(([v, lab], i) => {
  const cx = 720 + i * 160;
  const p = 4.2;
  out.push(dotText(v, cx - textW(v, p) / 2, 70, p, i === 0 ? GREEN : '#fff', 0.6 + i * 0.2));
  out.push(`<g class="up" style="animation-delay:${f(0.8 + i * 0.2)}s"><text x="${cx}" y="122" fill="${MUTED}" font-family="${MONO}" font-size="11" font-weight="700" letter-spacing="1.6" text-anchor="middle">${lab}</text></g>`);
});

// Month labels.
let lastMonth = -1;
weeks.forEach((w, i) => {
  const m = new Date(w[0].date + 'T00:00:00Z').getUTCMonth();
  if (m !== lastMonth && i < weeks.length - 2) {
    if (lastMonth !== -1 || w[0].date.slice(8) <= '07') {
      const name = new Date(Date.UTC(2000, m, 1)).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }).toUpperCase();
      out.push(`<text x="${f(gx0 + i * GAP)}" y="${gy0 - 14}" fill="#5A5A5A" font-family="${MONO}" font-size="11" font-weight="700" letter-spacing="1">${name}</text>`);
    }
    lastMonth = m;
  }
});

// The grid: one group per week so weeks boot in left to right.
const today = days[days.length - 1].date;
weeks.forEach((w, i) => {
  let g = '';
  for (const d of w) {
    const lv = LEVEL[d.contributionLevel] ?? 0;
    const cx = gx0 + i * GAP + GAP / 2, cy = gy0 + d.weekday * GAP + GAP / 2;
    g += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R * SCALE[lv])}" fill="${FILL[lv]}"><title>${d.contributionCount} on ${d.date}</title></circle>`;
    if (d.date === today) {
      g += `<circle class="td" cx="${f(cx)}" cy="${f(cy)}" r="${f(R)}" fill="none" stroke="#7CF5B8" stroke-width="2"/>`;
    }
  }
  out.push(`<g class="wk" style="animation-delay:${f(0.2 + i * 0.03)}s">${g}</g>`);
});

// Glint that sweeps across the grid.
out.push(`<rect class="gl" x="-160" y="${gy0 - 6}" width="160" height="${7 * GAP + 12}" fill="url(#glint)"/>`);

// Legend.
const ly = gy0 + 7 * GAP + 44;
out.push(`<text x="66" y="${ly + 5}" fill="#5A5A5A" font-family="${MONO}" font-size="11" font-weight="700" letter-spacing="1">BEST DAY ${best.date}</text>`);
out.push(`<text x="${W - 236}" y="${ly + 5}" fill="#5A5A5A" font-family="${MONO}" font-size="11" font-weight="700" letter-spacing="1" text-anchor="end">LESS</text>`);
FILL.forEach((c, i) => out.push(`<circle cx="${W - 214 + i * 24}" cy="${ly}" r="${f(R * SCALE[i])}" fill="${c}"/>`));
out.push(`<text x="${W - 88}" y="${ly + 5}" fill="#5A5A5A" font-family="${MONO}" font-size="11" font-weight="700" letter-spacing="1">MORE</text>`);
out.push('</g>');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`
  + `<style>${css.join('')}</style>${out.join('')}</svg>\n`;
mkdirSync('assets', { recursive: true });
writeFileSync('assets/contrib.svg', svg);
console.log(`total ${cal.totalContributions}, streak ${current}/${longest}, best ${best.contributionCount} on ${best.date}, ${Math.round(svg.length / 1024)} KB`);
