/* Kitchen guide: every party in a month with what the kitchen needs (time, headcount, menu, allergies). Opened from the manager calendar. */
import * as R from './rules.js?v=202612021856';
const { SPACES, esc, fmtT } = R;

const qs = new URLSearchParams(location.search);
let month = /^\d{4}-(0[1-9]|1[0-2])$/.test(qs.get('month') || '') ? qs.get('month') : R.todayLocal().slice(0, 7);
let data = null;
const sheet = document.getElementById('sheet'), btn = document.getElementById('printBtn');
const incHeld = document.getElementById('incHeld'), fromToday = document.getElementById('fromToday');
btn.addEventListener('click', () => window.print());
const wordBtn = document.getElementById('wordBtn');
wordBtn.addEventListener('click', () => { if (shown) downloadWord(shown) });
let shown = null; // the parties currently on screen, grouped by date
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
const foodShort = b => { const f = R.foodInfo(b.food); if (!f) return 'Not chosen yet'; return f.name.replace('Order from our menu at the event', 'Ordering off the menu') + (b.brunchAdd ? ' + coffee/tea/OJ' : '') };

function foodDetail(b) {
  const f = R.foodInfo(b.food), g = +b.guests || 0, out = [];
  if (!f) out.push('<p class="kg-warn">No food choice on the booking yet. Check with the manager.</p>');
  else if (f.id === 'menu') out.push('<p>Guests order off the regular menu at the event. No set menu to prep.</p>');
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
    <div class="kg-head"><div><div class="kg-when">${esc(R.fmtShort(b.date))} · ${esc(t.start)} · ${esc(SPACES[b.space].name)}</div><h3 class="kg-name">${esc(b.name)}</h3>
      <div class="muted small">${esc(t.detail)} · ${esc(b.type || 'Party')} · final count due ${esc(countDue(b))}</div></div>
      <div class="kg-guests"><span>${b.guests}</span>guests${held ? '<em>ON HOLD · not confirmed</em>' : ''}</div></div>
    <div class="kg-body">
      <div class="kg-food"><h4>${esc(foodShort(b))}</h4>${foodDetail(b)}</div>
      <div class="kg-side">
        <div class="kg-notes ${b.notes ? 'has' : ''}"><h4>Allergies &amp; special instructions</h4><p>${b.notes ? esc(b.notes) : '<span class="muted">None noted on the booking.</span>'}</p></div>
        <p class="small"><b>Final count:</b> ________</p><p class="small"><b>Prep notes:</b></p><div class="kg-lines"></div>
      </div>
    </div></section>`;
}

/* One page per date: every party that day, in time order. */
function dayPage(ds, parties) {
  const guests = parties.reduce((n, b) => n + (+b.guests || 0), 0);
  return `<div class="kg-day">
    <header class="kg-dayhead"><div><div class="brand">${esc(R.BRAND)} · ${esc(R.LOCATION)} · Kitchen guide</div><h1>${esc(R.fmtLong(ds))}</h1></div>
      <div class="meta"><div><b>${parties.length}</b> part${parties.length === 1 ? 'y' : 'ies'} · <b>${guests}</b> guests</div>
      <div class="muted small">${parties.map(b => `${esc(timing(b).start)} ${esc(b.name)} (${b.guests})`).join(' · ')}</div></div></header>
    ${parties.map(partyBlock).join('')}</div>`;
}

function render() {
  document.getElementById('monthLbl').textContent = monthName();
  if (!data) return;
  const today = R.todayLocal();
  const list = data.bookings.filter(b => (incHeld.checked || b.status !== 'held') && (!fromToday.checked || b.date >= today))
    .sort((a, z) => a.date.localeCompare(z.date) || (a.time ?? 660) - (z.time ?? 660));
  const days = []; list.forEach(b => { const last = days[days.length - 1]; if (last && last[0] === b.date) last[1].push(b); else days.push([b.date, [b]]) });
  document.title = `Kitchen guide · ${monthName()}`;
  if (!list.length) { sheet.innerHTML = '<p>No parties booked for this month' + (fromToday.checked ? ' from today on' : '') + (incHeld.checked ? '' : ' (not counting parties on hold)') + '.</p>'; btn.disabled = false; return }
  const guests = list.reduce((n, b) => n + (+b.guests || 0), 0);
  sheet.innerHTML = `<div class="kg-cover">
      <header class="head"><div class="headl"><img class="plogo" src="/img/logo.jpg?v=202612021856" alt="Cantina Laredo"><div><div class="brand">${esc(R.BRAND)} · ${esc(R.LOCATION)}</div><h1>Kitchen guide · ${esc(monthName())}</h1></div></div>
        <div class="meta"><div><b>${list.length}</b> parties on <b>${days.length}</b> date${days.length === 1 ? '' : 's'} · <b>${guests}</b> guests</div><div class="muted">Printed ${esc(R.fmtStamp(Date.now()))}</div></div></header>
      <table class="kg-glance"><thead><tr><th>Date</th><th>Time</th><th>Party</th><th>Space</th><th class="num">Guests</th><th>Food</th></tr></thead><tbody>${days.map(([ds, ps]) => ps.map((b, k) => `<tr class="${b.status === 'held' ? 'held' : ''} ${k === 0 ? 'first' : ''}"><td>${k === 0 ? esc(R.fmtShort(ds)) : ''}</td><td>${esc(timing(b).start)}</td><td>${esc(b.name)}${b.status === 'held' ? ' <em>(on hold)</em>' : ''}${b.notes ? ' <span class="flag" title="Has special instructions">!</span>' : ''}</td><td>${esc(SPACES[b.space].name)}</td><td class="num">${b.guests}</td><td>${esc(foodShort(b))}</td></tr>`).join('')).join('')}</tbody></table>
      <p class="muted small">Each date has its own page after this one. ! = allergies or special instructions.</p></div>
    ${days.map(([ds, ps]) => dayPage(ds, ps)).join('')}`;
  shown = days; btn.disabled = false; wordBtn.disabled = false;
}

/* ---------- Download for Word: the same guide as an editable Word file ---------- */
function wordParty(b) {
  const t = timing(b), f = R.foodInfo(b.food), g = +b.guests || 0, held = b.status === 'held';
  let food = '';
  if (!f) food = '<p><b>Food:</b> not chosen yet. Check with the manager.</p>';
  else if (f.id === 'menu') food = '<p><b>Ordering off the menu.</b> Guests order off the regular menu at the event. No set menu to prep.</p>';
  else if (f.menu) {
    const m = f.menu;
    food = `<p><b>${esc(f.name)}</b></p><p><b>${esc(m.appsLabel || 'Appetizers')} (for the table):</b> ${m.apps.map(esc).join(' · ')}</p>
      <p><b>Entrée choices</b> (each guest picks one):</p>
      <table class="ent"><tr><th style="width:0.7in">Count</th><th>Entrée</th></tr>${m.entrees.map(x => `<tr><td>&nbsp;</td><td><b>${esc(x.name)}</b> – ${esc(x.desc)}</td></tr>`).join('')}<tr><td>&nbsp;</td><td><b>Total (should equal ${g})</b></td></tr></table>
      ${m.desserts ? `<p><b>Postres:</b> ${esc(m.desserts)}</p>` : ''}`;
  } else if (f.buffet) food = `<p><b>${esc(f.name)}</b> for ${g}. ${esc(f.desc || '')}</p>${b.brunchAdd ? '<p>Add coffee, tea and orange juice.</p>' : ''}`;
  if (+b.platS || +b.platL) food += `<p><b>Appetizer platters:</b> ${+b.platS ? `${+b.platS} small (feeds 12–15)` : ''}${+b.platS && +b.platL ? ', ' : ''}${+b.platL ? `${+b.platL} large (feeds 18–21)` : ''}, chef's choice</p>`;
  return `<h3>${esc(t.start)} · ${esc(b.name)} · ${g} guests${held ? ' (ON HOLD – not confirmed)' : ''}</h3>
    <p class="sub">${esc(R.fmtShort(b.date))} · ${esc(SPACES[b.space].name)} · ${esc(t.detail)} · ${esc(b.type || 'Party')} · final count due ${esc(countDue(b))}</p>
    ${food}
    <table class="notes"><tr><td><b>Allergies &amp; special instructions:</b> ${b.notes ? esc(b.notes).replace(/\n/g, '<br>') : 'None noted on the booking.'}</td></tr></table>
    <p><b>Final count:</b> ________ &nbsp;&nbsp; <b>Prep notes:</b></p><p>&nbsp;</p>`;
}
function downloadWord(days) {
  const all = days.flatMap(d => d[1]), guests = all.reduce((n, b) => n + (+b.guests || 0), 0), brk = '<br clear="all" style="page-break-before:always">';
  const cover = `<h1>Kitchen guide · ${esc(monthName())}</h1><p class="sub">${esc(R.BRAND)} · ${esc(R.LOCATION)} · ${all.length} parties on ${days.length} date${days.length === 1 ? '' : 's'} · ${guests} guests · printed ${esc(R.fmtStamp(Date.now()))}</p>
    <table class="glance"><tr><th>Date</th><th>Time</th><th>Party</th><th>Space</th><th>Guests</th><th>Food</th></tr>${all.map(b => `<tr><td>${esc(R.fmtShort(b.date))}</td><td>${esc(timing(b).start)}</td><td>${esc(b.name)}${b.status === 'held' ? ' (on hold)' : ''}${b.notes ? ' <b>!</b>' : ''}</td><td>${esc(SPACES[b.space].name)}</td><td>${b.guests}</td><td>${esc(foodShort(b))}</td></tr>`).join('')}</table>
    <p class="sub">Each date has its own page. ! = allergies or special instructions.</p>`;
  const pages = days.map(([ds, ps]) => `${brk}<h1>${esc(R.fmtLong(ds))}</h1><p class="sub">${ps.length} part${ps.length === 1 ? 'y' : 'ies'} · ${ps.reduce((n, b) => n + (+b.guests || 0), 0)} guests · ${ps.map(b => `${esc(timing(b).start)} ${esc(b.name)} (${b.guests})`).join(' · ')}</p>${ps.map(wordParty).join('<hr>')}`).join('');
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>Kitchen guide ${esc(monthName())}</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->
<style>@page Section1{size:8.5in 11in;margin:0.6in 0.6in 0.6in 0.6in}div.Section1{page:Section1}
body{font-family:Calibri,Arial,sans-serif;font-size:11pt}h1{font-family:Georgia,serif;font-size:20pt;color:#B63E36;margin:0 0 2pt}
h3{font-size:13pt;margin:10pt 0 2pt;color:#1C1918}p{margin:3pt 0}.sub{color:#655D59;font-size:9.5pt}
table{border-collapse:collapse;width:100%}th,td{border:1px solid #BBB;padding:3pt 5pt;vertical-align:top;font-size:10pt;text-align:left}
th{background:#F3E4E1}table.notes td{border:2px solid #B63E36;background:#FBEDEB}hr{border:0;border-top:1px solid #CCC;margin:8pt 0}</style></head>
<body><div class="Section1">${cover}${pages}</div></body></html>`;
  const blob = new Blob(['﻿', html], { type: 'application/msword' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `Kitchen guide ${month}.doc`;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove() }, 1000);
}

async function load() {
  data = null; shown = null; btn.disabled = true; wordBtn.disabled = true; render(); sheet.innerHTML = '<p class="loading">Loading parties…</p>';
  try {
    const r = await fetch('/manager/api/calendar?month=' + month, { cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'Please sign in to the manager view first, then open the kitchen guide again.' : (j.error || `Something went wrong (${r.status}).`));
    data = j; render();
  } catch (x) { sheet.innerHTML = `<p class="error">${esc(x.message)}</p>` }
}
load();
