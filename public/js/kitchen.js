/* Kitchen guide: every party in a month with what the kitchen needs (time, headcount, menu, allergies). Opened from the manager calendar. */
import * as R from './rules.js?v=202612021837';
const { SPACES, esc, fmtT } = R;

const qs = new URLSearchParams(location.search);
let month = /^\d{4}-(0[1-9]|1[0-2])$/.test(qs.get('month') || '') ? qs.get('month') : R.todayLocal().slice(0, 7);
let data = null;
const sheet = document.getElementById('sheet'), btn = document.getElementById('printBtn');
const incHeld = document.getElementById('incHeld'), fromToday = document.getElementById('fromToday');
btn.addEventListener('click', () => window.print());
incHeld.addEventListener('change', render); fromToday.addEventListener('change', render);
const shift = d => { const [y, m] = month.split('-').map(Number), k = y * 12 + (m - 1) + d; month = `${Math.floor(k / 12)}-${R.pad(k % 12 + 1)}`; history.replaceState(null, '', '?month=' + month); load() };
document.getElementById('prevM').addEventListener('click', () => shift(-1));
document.getElementById('nextM').addEventListener('click', () => shift(1));
const monthName = () => { const [y, m] = month.split('-').map(Number); return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }) };

/* Start and end of the party, the way the kitchen thinks about it. */
function timing(b) {
  if (b.space === 'pdr') return b.block === 'lunch'
    ? { start: fmtT(b.time ?? 660), detail: `Lunch · room until ${b.ext ? '4:00 pm' : '3:00 pm'}` }
    : { start: fmtT(b.time), detail: `Dinner · room until close (${fmtT(R.closeMin(b.date))})` };
  return { start: fmtT(b.time), detail: 'Arrival time · parties usually stay 1½–3 hours' };
}
const countDue = b => { const d = SPACES[b.space].countDays || 2; return R.fmtShort(R.addDays(b.date, -d)) };
const foodShort = b => { const f = R.foodInfo(b.food); if (!f) return 'Not chosen yet'; return f.name.replace('Order from our menu at the event', 'Ordering from the menu') + (b.brunchAdd ? ' + coffee/tea/OJ' : '') };

function foodDetail(b) {
  const f = R.foodInfo(b.food), g = +b.guests || 0, out = [];
  if (!f) out.push('<p class="kg-warn">No food choice on the booking yet. Check with the manager.</p>');
  else if (f.id === 'menu') out.push('<p>Guests order from the regular menu at the event. No set menu to prep.</p>');
  else if (f.menu) {
    const m = f.menu;
    out.push(`<p><b>${esc(m.appsLabel || 'Appetizers')} (for the table):</b> ${m.apps.map(esc).join(' · ')}</p>`);
    out.push(`<p><b>Entrée choices</b> (each guest picks one):</p><table class="kg-ent"><tbody>${m.entrees.map(x => `<tr><td class="cnt"></td><td><b>${esc(x.name)}</b> <span class="muted">${esc(x.desc)}</span></td></tr>`).join('')}<tr class="tot"><td class="cnt"></td><td>Total (should equal ${g})</td></tr></tbody></table>`);
    if (m.desserts) out.push(`<p><b>Postres:</b> ${esc(m.desserts)}</p>`);
  } else if (f.buffet) {
    out.push(`<p><b>${esc(f.name)}</b> for ${g}. ${esc(f.desc || '')}</p>`);
    if (b.brunchAdd) out.push('<p>Add coffee, tea and orange juice.</p>');
  }
  if (+b.platS || +b.platL) out.push(`<p><b>Appetizer platters:</b> ${+b.platS ? `${+b.platS} small (feeds 12–15)` : ''}${+b.platS && +b.platL ? ', ' : ''}${+b.platL ? `${+b.platL} large (feeds 18–21)` : ''}, chef's choice</p>`);
  return out.join('');
}

function partyBlock(b) {
  const t = timing(b), held = b.status === 'held';
  return `<section class="kg-party ${held ? 'held' : ''}">
    <div class="kg-head"><div><div class="kg-when">${esc(R.fmtShort(b.date))} · ${esc(t.start)}</div><h2>${esc(b.name)}</h2>
      <div class="muted small">${esc(SPACES[b.space].name)} · ${esc(t.detail)} · ${esc(b.type || 'Party')}</div></div>
      <div class="kg-guests"><span>${b.guests}</span>guests${held ? '<em>ON HOLD · not confirmed</em>' : ''}</div></div>
    <div class="kg-body">
      <div class="kg-food"><h3>${esc(foodShort(b))}</h3>${foodDetail(b)}</div>
      <div class="kg-side">
        <div class="kg-notes ${b.notes ? 'has' : ''}"><h3>Allergies &amp; special instructions</h3><p>${b.notes ? esc(b.notes) : '<span class="muted">None noted on the booking.</span>'}</p></div>
        <p class="small"><b>Final guest count due:</b> ${esc(countDue(b))}</p>
        <p class="small"><b>Final count:</b> ________ &nbsp; <b>Prep notes:</b></p><div class="kg-lines"></div>
      </div>
    </div></section>`;
}

function render() {
  document.getElementById('monthLbl').textContent = monthName();
  if (!data) return;
  const today = R.todayLocal();
  const list = data.bookings.filter(b => (incHeld.checked || b.status !== 'held') && (!fromToday.checked || b.date >= today))
    .sort((a, z) => a.date.localeCompare(z.date) || (a.time ?? 660) - (z.time ?? 660));
  const guests = list.reduce((n, b) => n + (+b.guests || 0), 0), heldN = list.filter(b => b.status === 'held').length;
  const byDay = {}; list.forEach(b => byDay[b.date] = (byDay[b.date] || 0) + (+b.guests || 0));
  const busiest = Object.entries(byDay).sort((a, z) => z[1] - a[1])[0];
  document.title = `Kitchen guide · ${monthName()}`;
  sheet.innerHTML = `<header class="head"><div class="headl"><img class="plogo" src="/img/logo.jpg?v=202612021837" alt="Cantina Laredo"><div><div class="brand">${esc(R.BRAND)} · ${esc(R.LOCATION)}</div><h1>Kitchen guide · ${esc(monthName())}</h1></div></div>
      <div class="meta"><div><b>${list.length}</b> part${list.length === 1 ? 'y' : 'ies'} · <b>${guests}</b> guests${heldN ? ` · ${heldN} on hold` : ''}</div>${busiest ? `<div class="muted">Busiest day: ${esc(R.fmtShort(busiest[0]))} (${busiest[1]} guests)</div>` : ''}<div class="muted">Printed ${esc(R.fmtStamp(Date.now()))}</div></div></header>
    ${list.length ? `<section><h2>At a glance</h2><table class="kg-glance"><thead><tr><th>Date</th><th>Time</th><th>Space</th><th>Party</th><th class="num">Guests</th><th>Food</th></tr></thead><tbody>${list.map(b => `<tr class="${b.status === 'held' ? 'held' : ''}"><td>${esc(R.fmtShort(b.date))}</td><td>${esc(timing(b).start)}</td><td>${esc(SPACES[b.space].name)}</td><td>${esc(b.name)}${b.status === 'held' ? ' <em>(on hold)</em>' : ''}${b.notes ? ' <span class="flag" title="Has special instructions">!</span>' : ''}</td><td class="num">${b.guests}</td><td>${esc(foodShort(b))}</td></tr>`).join('')}</tbody></table>
      <p class="muted small">! = has allergies or special instructions. Headcounts are expected guests; final counts come in 1–2 days before each party.</p></section>
      ${list.map(partyBlock).join('')}` : '<p>No parties booked for this month' + (fromToday.checked ? ' from today on' : '') + (incHeld.checked ? '' : ' (not counting parties on hold)') + '.</p>'}`;
  btn.disabled = false;
}

async function load() {
  data = null; btn.disabled = true; render(); sheet.innerHTML = '<p class="loading">Loading parties…</p>';
  try {
    const r = await fetch('/manager/api/calendar?month=' + month, { cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'Please sign in to the manager view first, then open the kitchen guide again.' : (j.error || `Something went wrong (${r.status}).`));
    data = j; render();
  } catch (x) { sheet.innerHTML = `<p class="error">${esc(x.message)}</p>` }
}
load();
