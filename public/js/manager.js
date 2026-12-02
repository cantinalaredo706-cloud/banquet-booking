/* Manager view: approve or decline held bookings, see upcoming parties and every email the site sent. */
import * as R from './rules.js?v=202612021856';
const { SPACES, esc, money, fmtShort, fmtT } = R;

document.getElementById('brand-line').textContent = `Manager view · ${R.BRAND} · ${R.LOCATION}`;
let D = null, open = null, busy = false, err = null, addOpen = false, editId = null;
/* Calendar view state */
let view = (() => { try { return localStorage.getItem('mgrView') === 'cal' ? 'cal' : 'list' } catch { return 'list' } })();
let calMonth = R.todayLocal().slice(0, 7), cal = null, calErr = null, calSel = null;
const savedManager = () => { try { return localStorage.getItem('managerName') || '' } catch { return '' } };
const freshAdd = () => ({ manager: savedManager(), space: 'dr', date: '', block: 'dinner', time: '', ext: false, name: '', phone: '', email: '', guests: '', type: 'Birthday', food: '', org: '', notes: '', emailGuest: false });
let F = freshAdd();

async function api(path, body) {
  const r = await fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' });
  let j = {}; try { j = await r.json() } catch { }
  if (!r.ok) { const e = new Error(j.error || `Something went wrong (${r.status}).`); e.status = r.status; e.info = j; throw e }
  return j;
}
async function load() {
  try { D = await api('/manager/api/data'); err = null }
  catch (e) { err = e }
  if (!err && view === 'cal') await fetchCal();
  render();
}
async function fetchCal() {
  try { cal = await api('/manager/api/calendar?month=' + calMonth); calErr = null }
  catch (e) { calErr = e; if (e.status === 401) err = e }
}
async function loadCal() { cal = null; render(); await fetchCal(); render() }
/* Find a booking wherever it was loaded (lists or calendar). */
const findB = id => [...(D?.held || []), ...(D?.upcoming || []), ...(D?.declined || []), ...(cal?.bookings || [])].find(x => x.id === +id);
let toastT;
function toast(msg) { const t = document.getElementById('toast'); t.innerHTML = `<span>${esc(msg)}</span>`; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 6000) }

function timeOptions() {
  if (F.space === 'pdr' && F.block === 'lunch') return R.LUNCH_STARTS;
  const out = [], start = F.space === 'pdr' ? 15 * 60 : 11 * 60;
  const end = F.space === 'pdr' ? 20 * 60 : (R.isDate(F.date) ? R.closeMin(F.date) : 22 * 60) - 30;
  for (let m = start; m <= end; m += 30) out.push(m);
  return out;
}
function addForm() {
  if (!addOpen) return `<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><div><h3>Add a booking</h3><p class="small muted" style="margin-top:4px">For phone or walk-in parties. It's confirmed right away and blocks that time on the guest calendar.</p></div><button type="button" class="btn primary small" data-action="addopen">+ Add a booking</button></div>`;
  const sel = (k, opts) => `<select data-add="${k}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(F[k]) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  const inp = (k, type = 'text', x = '') => `<input type="${type}" data-add="${k}" value="${esc(F[k])}" ${x}>`;
  const times = timeOptions();
  const foods = [['', 'Not decided yet'], ['menu', 'Order from the menu'], ...(R.lunchMenusOK(F.time) ? R.LUNCH_SET.map(p => [`set-l-${p}`, `Lunch set menu · $${p}`]) : []), ...R.DINNER_SET.map(p => [`set-d-${p}`, `Dinner set menu · $${p}`]), ...R.BUFFETS.map(b => [b.id, b.name])];
  const editing = editId != null;
  return `<div class="card" id="add-card" style="display:flex;flex-direction:column;gap:14px${editing ? ';border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)' : ''}"><h3>${editing ? 'Edit booking' : 'Add a booking'}</h3>${editing ? '<p class="small muted" style="margin-top:-8px">Changes save right away. The booking keeps its status (on hold or confirmed).</p>' : ''}<div id="add-errors"></div>
    <div class="form">
      <label class="f full">${editing ? 'Manager making this change' : 'Manager entering this booking'} <span class="hint">Your name, so we know who to ask about it</span>${inp('manager', 'text', 'maxlength="60" autocomplete="name"')}</label>
      <label class="f">Space${sel('space', Object.values(SPACES).map(x => [x.id, x.name]))}</label>
      <label class="f">Date${inp('date', 'date', `min="${R.todayLocal()}"`)}</label>
      ${F.space === 'pdr' ? `<label class="f">Lunch or dinner${sel('block', [['lunch', 'Lunch · 11 am–3 pm'], ['dinner', 'Dinner · until close']])}</label>` : ''}
      <label class="f">${F.space === 'pdr' ? (F.block === 'lunch' ? 'Lunch starts' : 'Dinner starts') : 'Arrival time'}${sel('time', [['', 'Choose a time'], ...times.map(m => [m, fmtT(m)])])}</label>
      ${F.space === 'pdr' && F.block === 'lunch' ? `<label class="check full"><input type="checkbox" data-add="ext" ${F.ext ? 'checked' : ''}><span>Keep the room until 4:00 pm</span></label>` : ''}
      <label class="f">Reservation name${inp('name', 'text', 'maxlength="120"')}</label>
      <label class="f">Guests${inp('guests', 'number', `min="1" ${SPACES[F.space].maxG ? `max="${SPACES[F.space].maxG}"` : ''} inputmode="numeric"`)}</label>
      <label class="f">Phone${inp('phone', 'tel', 'maxlength="40"')}</label>
      <label class="f">Email${inp('email', 'email', 'maxlength="160"')}</label>
      <label class="f">Type of event${sel('type', R.EVENT_TYPES.map(t => [t, t]))}</label>
      <label class="f">Food${sel('food', foods)}</label>
      <label class="f full">Company or organization <span class="hint">Optional</span>${inp('org', 'text', 'maxlength="160"')}</label>
      <label class="f full">Notes <span class="hint">Optional</span><textarea data-add="notes" maxlength="2000">${esc(F.notes)}</textarea></label>
      <label class="check full"><input type="checkbox" data-add="emailGuest" ${F.emailGuest ? 'checked' : ''}><span>${editing ? 'Email the guest the updated details' : 'Email the guest a confirmation'}</span></label>
    </div>
    <div class="actions"><button type="button" class="btn ghost small" data-action="addcancel">Cancel</button><button type="button" class="btn primary small" data-action="addsave" ${busy ? 'disabled' : ''}>${editing ? 'Save changes' : 'Add booking'}</button></div></div>`;
}
/* The saved card: brand and last 4 only (the full number stays in Square). */
function cardCell(b, small) {
  const c = b.card;
  if (!c) return b.manual ? '<span class="muted">Not taken online</span>' : 'Not on file yet — call the guest';
  if (c.removed) return `<span class="muted">${esc(c.brand)} •••• ${esc(c.last4)} · removed from Square</span>`;
  return `${esc(c.brand)} •••• ${esc(c.last4)}${c.exp ? ` <span class="muted small">exp ${esc(c.exp)}</span>` : ''} <span class="pill sq">${c.squareEnv === 'sandbox' ? 'Square TEST' : 'In Square'}</span>${small ? '' : `<br><span class="small muted">Only for a cancellation or no-show fee. Charge it in Square (Virtual Terminal or the Square app → Card on file).</span>`} <button type="button" class="linkbtn small" data-action="rmcard" data-id="${b.id}" ${busy ? 'disabled' : ''}>Remove card</button>`;
}
const printBtn = b => `<a class="btn ghost small" href="/manager/print.html?id=${b.id}" target="_blank" rel="noopener" title="Open a printable copy you can print or save as a PDF">Print</a>`;
const when = b => b.space === 'pdr' ? (b.block === 'lunch' ? `Lunch${b.time != null ? ' ' + fmtT(b.time) : ''}${b.ext ? ' (room until 4)' : ''}` : 'Dinner ' + fmtT(b.time)) : fmtT(b.time);
function card(b) {
  const e = R.estimate(b);
  const held = b.status === 'held';
  return `<div class="req ${held ? '' : 'ok'}"><div class="row"><b>${esc(b.name)}</b><span class="pill ${b.cancelled ? 'declined' : b.status}">${held ? 'On hold' : b.status === 'confirmed' ? 'Confirmed' : b.cancelled ? 'Cancelled' : 'Declined'}</span></div>${held && b.why ? `<span class="why">${esc(b.why)}</span>` : ''}
    <dl class="kv"><dt>When</dt><dd>${esc(R.whenText(b))}</dd><dt>Guests</dt><dd>${b.guests} · ${esc(b.type)}</dd>${b.org ? `<dt>Company</dt><dd>${esc(b.org)}</dd>` : ''}<dt>Food</dt><dd>${e.f ? esc(e.f.name) : '—'}${b.brunchAdd ? ' + coffee/tea/OJ' : ''}</dd>${(+b.platS || +b.platL) ? `<dt>Platters</dt><dd>${+b.platS || 0} small, ${+b.platL || 0} large</dd>` : ''}<dt>Bar</dt><dd>${esc(R.barText(b))}</dd><dt>Checks</dt><dd>${esc(b.checks)}</dd>${b.tv ? '<dt>TV</dt><dd>Yes ($75)</dd>' : ''}${e.priced ? `<dt>Estimate</dt><dd class="mono">${money(e.total)}</dd>` : ''}<dt>Card</dt><dd>${cardCell(b)}</dd><dt>Contact</dt><dd><a href="mailto:${esc(b.email)}">${esc(b.email)}</a><br><a href="tel:${esc(b.phone.replace(/[^\d+]/g, ''))}">${esc(b.phone)}</a></dd><dt>Submitted</dt><dd>${esc(R.fmtStamp(b.createdAt))}</dd>${b.enteredBy ? `<dt>Entered by</dt><dd>${esc(b.enteredBy)}</dd>` : ''}${b.lastChangedBy ? `<dt>Last changed by</dt><dd>${esc(b.lastChangedBy)}</dd>` : ''}</dl>
    ${b.notes ? `<p class="small muted">“${esc(b.notes)}”</p>` : ''}
    <div class="actions" style="justify-content:flex-end">${printBtn(b)}<button type="button" class="btn ghost small" data-action="editbk" data-id="${b.id}" ${busy ? 'disabled' : ''}>Edit</button>${held ? `<button type="button" class="btn danger small" data-action="decline" data-id="${b.id}" ${busy ? 'disabled' : ''}>Decline</button><button type="button" class="btn primary small" data-action="approve" data-id="${b.id}" ${busy ? 'disabled' : ''}>Approve</button>` : b.status === 'confirmed' ? `<button type="button" class="btn danger small" data-action="cancelbk" data-id="${b.id}" ${busy ? 'disabled' : ''}>Cancel</button>` : ''}</div></div>`;
}
const viewTabs = () => `<div class="viewtabs" role="tablist" aria-label="Manager view">${[['list', 'Bookings'], ['cal', 'Calendar']].map(([k, l]) => `<button type="button" role="tab" aria-selected="${view === k}" data-action="view" data-v="${k}">${l}</button>`).join('')}</div>`;
const SP_SHORT = { pdr: 'PDR', dr: 'Dining', bar: 'Bar' };
const shortT = m => m == null ? '' : fmtT(m).replace(':00', '').replace(' am', 'a').replace(' pm', 'p');
function calendarView() {
  const [y, mo] = calMonth.split('-').map(Number), first = new Date(Date.UTC(y, mo - 1, 1)).getUTCDay(), days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const monthName = new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const list = cal?.month === calMonth ? cal.bookings : null, today = R.todayLocal();
  const byDay = {}; (list || []).forEach(b => (byDay[b.date] = byDay[b.date] || []).push(b));
  Object.values(byDay).forEach(a => a.sort((x, z) => (x.time ?? 660) - (z.time ?? 660)));
  const heldN = (list || []).filter(b => b.status === 'held').length, guestsN = (list || []).reduce((n, b) => n + (+b.guests || 0), 0);
  let cells = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => `<div class="mc-dow">${d}</div>`).join('');
  for (let i = 0; i < first; i++) cells += '<div class="mc-day blank" aria-hidden="true"></div>';
  for (let d = 1; d <= days; d++) {
    const ds = `${calMonth}-${R.pad(d)}`, evs = byDay[ds] || [], closed = R.closedName(ds), hol = R.holidayName(ds);
    cells += `<div class="mc-day ${evs.length ? '' : 'empty'} ${ds === today ? 'today' : ''} ${ds < today ? 'past' : ''}"><div class="mc-num"><span>${d}</span><span class="mc-wd">${R.fmtShort(ds).split(',')[0]}</span>${closed ? `<span class="mc-tag closed">${esc(closed.replace('Closed · ', 'Closed: '))}</span>` : hol ? `<span class="mc-tag">${esc(hol)}</span>` : ''}</div>
      ${evs.map(b => `<button type="button" class="mc-ev sp-${b.space} ${b.status} ${calSel === b.id ? 'sel' : ''}" data-action="calpick" data-id="${b.id}" title="${esc(R.whenText(b))} · ${esc(b.name)} · ${b.guests} guests${b.status === 'held' ? ' · on hold' : ''}"><span class="t">${shortT(b.time)}</span> ${SP_SHORT[b.space]} · ${esc(b.name)} <span class="g">(${b.guests})</span>${b.status === 'held' ? ' <span class="h">hold</span>' : ''}</button>`).join('')}</div>`;
  }
  const selB = calSel != null ? findB(calSel) : null;
  return `<div class="calwrap">
    <div class="card"><div class="mc-head"><div><h2>${monthName}</h2><p class="muted small">${list ? `${list.length} part${list.length === 1 ? 'y' : 'ies'} · ${guestsN} guests${heldN ? ` · <b>${heldN} on hold</b>` : ''}` : calErr ? esc(calErr.message) : 'Loading…'}</p></div>
      <div class="mc-nav"><a class="btn ghost small" href="/manager/kitchen.html?month=${calMonth}" target="_blank" rel="noopener" title="Printable guide for the kitchen: times, headcounts, menus and allergies">Kitchen guide</a><button type="button" class="btn ghost small" data-action="calnav" data-dir="-1" aria-label="Previous month">←</button><button type="button" class="btn ghost small" data-action="calnav" data-dir="0">Today</button><button type="button" class="btn ghost small" data-action="calnav" data-dir="1" aria-label="Next month">→</button></div></div>
      <div class="mc-legend"><span class="sp-pdr">Private Dining Room</span><span class="sp-dr">Dining Room</span><span class="sp-bar">Bar</span><span class="held-key">On hold (dashed)</span></div>
      <div class="mcal ${list ? '' : 'loading'}">${cells}</div>
      ${list && !list.length ? '<p class="empty" style="margin-top:10px">No parties booked this month.</p>' : ''}</div>
    ${selB ? `<div class="mc-detail" id="mc-detail"><div class="actions" style="margin-bottom:8px"><h3>${esc(R.fmtLong(selB.date))}</h3><button type="button" class="btn ghost small" data-action="calclose">Close</button></div>${card(selB)}</div>` : '<p class="muted small" style="margin-top:4px">Click a party to see its details, print it, or change it.</p>'}
  </div>`;
}
function render() {
  const app = document.getElementById('app');
  if (err) {
    app.innerHTML = `<div class="mgr"><div class="col"><div class="card"><h3>${err.status === 401 ? 'Please sign in again' : err.info?.setup ? 'Manager login not set up yet' : 'Could not load bookings'}</h3><p class="muted" style="margin-top:8px">${esc(err.message)}</p>${err.info?.why ? `<p class="small" style="margin-top:8px"><b>Reason:</b> ${esc(err.info.why)}</p>` : ''}
      <div class="actions" style="margin-top:12px"><span></span><button type="button" class="btn primary small" data-action="${err.status === 401 ? 'signin' : 'reload'}">${err.status === 401 ? 'Sign in' : 'Try again'}</button></div></div></div></div>`;
    return;
  }
  if (!D) return;
  document.getElementById('who').textContent = D.me ? `Signed in as ${D.me}` : '';
  if (view === 'cal') { app.innerHTML = viewTabs() + `${addOpen ? `<div class="cal-add">${addForm()}</div>` : ''}` + calendarView(); return }
  const s = D.settings;
  app.innerHTML = viewTabs() + `<div class="mgr"><div class="col">
    ${D.emailReady ? '' : '<div class="banner"><b>Email is not set up yet.</b> Bookings are saved, but no emails go out until the Resend step is finished. Each one is listed under “Emails” as not sent.</div>'}
    ${addForm()}
    <div class="panel-head"><span class="eyebrow">Manager view</span><h2>Needs your approval</h2><p class="muted">Held bookings keep the space until you decide. Approving or declining emails the guest.</p></div>
    ${D.held.length ? D.held.map(card).join('') : `<p class="empty">Nothing waiting. Private Dining Room and Bar bookings, lunch extensions, and the 3rd+ Dining Room party of a day show up here.</p>`}
    <div class="card"><h3 style="margin-bottom:8px">Upcoming parties</h3>${D.upcoming.length ? `<div class="tablewrap"><table class="up"><tbody>${D.upcoming.map(b => `<tr><td>${fmtShort(b.date)}</td><td>${SPACES[b.space].name}<br><span class="muted small">${when(b)}</span></td><td>${esc(b.name)}<br><span class="muted small">${b.card ? `${cardCell(b, true)} · ` : ''}${b.guests} guests · <a href="tel:${esc(b.phone.replace(/[^\d+]/g, ''))}">${esc(b.phone)}</a></span></td><td><span class="pill ${b.status}">${b.status === 'held' ? 'On hold' : 'Confirmed'}</span>${b.manual ? `<br><span class="muted small">Added by ${esc(b.enteredBy || 'hand')}</span>` : ''}${b.lastChangedBy ? `<br><span class="muted small">Changed by ${esc(b.lastChangedBy)}</span>` : ''}</td><td><div style="display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap">${printBtn(b)}<button type="button" class="btn ghost small" data-action="editbk" data-id="${b.id}" ${busy ? 'disabled' : ''}>Edit</button>${b.status === 'confirmed' ? `<button type="button" class="btn danger small" data-action="cancelbk" data-id="${b.id}" ${busy ? 'disabled' : ''}>Cancel</button>` : ''}</div></td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">No upcoming parties yet.</p>'}</div>
    ${D.declined.length ? `<div class="card"><h3 style="margin-bottom:8px">Recently declined or cancelled</h3><div class="tablewrap"><table class="up"><tbody>${D.declined.map(b => `<tr><td>${fmtShort(b.date)}</td><td>${SPACES[b.space].name}</td><td>${esc(b.name)}</td><td class="small muted">${b.cancelled ? 'Cancelled' : 'Declined'}${b.decidedBy ? ' by ' + esc(b.decidedBy) : ''}${b.card ? `<br>${cardCell(b, true)}` : ''}</td><td style="text-align:right">${printBtn(b)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}
  </div><div class="col">
    <div class="panel-head"><span class="eyebrow">Email notifications</span><h2>Emails</h2><p class="muted">Every email the site sent or tried to send, newest first. Click one to read it.</p></div>
    <div class="inbox">${D.emails.length ? D.emails.map(m => `<div class="mail"><button type="button" data-action="mail" data-id="${m.id}" aria-expanded="${open === m.id}"><span class="unread r"></span><span style="min-width:0"><span class="subj" style="display:block">${m.kind === 'guest' ? '<span class="tag g">To guest</span>' : '<span class="tag">To managers</span>'}${esc(m.subject)}</span><span class="to">${esc(m.to_addr)}<span class="res ${m.result === 'Sent' ? '' : 'no'}">${esc(m.result)}</span></span></span><span class="t">${esc(R.fmtStamp(m.at))}</span></button>${open === m.id ? `<div class="body">${esc(m.body)}</div>` : ''}</div>`).join('') : '<p class="empty" style="padding:12px 14px">No emails yet.</p>'}</div>
    <div class="card" style="display:flex;flex-direction:column;gap:12px"><h3>Alert settings</h3>
      <label class="f">Send manager alerts to <span class="hint">Separate several addresses with commas</span><input type="text" id="alertTo" value="${esc(s.alertTo)}" placeholder="name@example.com, other@example.com"></label>
      ${Object.entries(D.alertKinds).map(([k, l]) => `<label class="check"><input type="checkbox" data-pref="${k}" ${s.prefs[k] ? 'checked' : ''}><span>${esc(l)}</span></label>`).join('')}
      <div><button type="button" class="btn primary small" data-action="save" ${busy ? 'disabled' : ''}>Save settings</button></div></div>
  </div></div>`;
}

document.addEventListener('click', async e => {
  const t = e.target.closest('[data-action]'); if (!t || t.disabled) return; const a = t.dataset.action;
  if (a === 'reload') { err = null; document.getElementById('app').innerHTML = '<p class="loading">Loading bookings…</p>'; return load() }
  // Sign in again: quietly clear any old sign-in, then reopen the manager page so Cloudflare asks for a fresh one.
  if (a === 'signin') { e.preventDefault(); fetch('/cdn-cgi/access/logout', { credentials: 'include', cache: 'no-store' }).catch(() => { }).finally(() => { location.href = '/manager/?t=' + Date.now() }); return }
  // Sign out: clear the sign-in, then go to the guest site instead of Cloudflare's bare sign-out page.
  if (a === 'signout') { e.preventDefault(); fetch('/cdn-cgi/access/logout', { credentials: 'include', cache: 'no-store' }).catch(() => { }).finally(() => { location.href = '/' }); return }
  if (a === 'view') { view = t.dataset.v; try { localStorage.setItem('mgrView', view) } catch { } if (view === 'cal') return loadCal(); render(); return }
  if (a === 'calnav') { const d = +t.dataset.dir; if (d === 0) calMonth = R.todayLocal().slice(0, 7); else { const [y, m] = calMonth.split('-').map(Number), k = y * 12 + (m - 1) + d; calMonth = `${Math.floor(k / 12)}-${R.pad(k % 12 + 1)}` } calSel = null; return loadCal() }
  if (a === 'calpick') { calSel = +t.dataset.id; render(); document.getElementById('mc-detail')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); return }
  if (a === 'calclose') { calSel = null; render(); return }
  if (a === 'mail') { const id = +t.dataset.id; open = open === id ? null : id; render(); return }
  if (a === 'approve' || a === 'decline') {
    const b = findB(t.dataset.id); if (!b) return;
    if (!confirm(`${a === 'approve' ? 'Approve' : 'Decline'} ${b.name}, ${SPACES[b.space].name} on ${fmtShort(b.date)}?\n\nThe guest will be emailed.`)) return;
    busy = true; render();
    try { const r = await api('/manager/api/decide', { id: b.id, decision: a }); toast(`${a === 'approve' ? 'Approved' : 'Declined'}. Guest email: ${r.guestEmail}.${a === 'decline' && b.card && !b.card.removed ? (r.cardRemoveFailed ? ' The card could NOT be removed from Square — remove it there by hand.' : ' Card removed from Square.') : ''}`) }
    catch (x) { toast(x.message) }
    busy = false; return load();
  }
  if (a === 'addopen') { addOpen = true; editId = null; F = freshAdd(); render(); return }
  if (a === 'addcancel') { addOpen = false; editId = null; F = freshAdd(); render(); return }
  if (a === 'editbk') {
    const b = findB(t.dataset.id); if (!b) return;
    F = { space: b.space, date: b.date, block: b.block || 'dinner', time: b.time == null ? '' : String(b.time), ext: !!b.ext, name: b.name, phone: b.phone || '', email: b.email || '', guests: String(b.guests), type: b.type || 'Other', food: b.food || '', org: b.org || '', notes: b.notes || '', emailGuest: false, manager: savedManager() };
    editId = b.id; addOpen = true; render();
    document.getElementById('add-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return;
  }
  if (a === 'addsave') {
    busy = true; render();
    try {
      try { if (F.manager) localStorage.setItem('managerName', F.manager) } catch { }
      const r = await api(editId != null ? '/manager/api/edit' : '/manager/api/add', editId != null ? { ...F, id: editId } : F);
      toast(`${editId != null ? 'Changes saved' : 'Booking added'} for ${F.name}.${F.emailGuest ? ` Guest email: ${r.guestEmail}.` : ''}`);
      addOpen = false; editId = null; F = freshAdd();
    } catch (x) {
      busy = false; render();
      const el = document.getElementById('add-errors'); if (el) { el.innerHTML = `<div class="errors" role="alert">${esc(x.message)}</div>`; el.scrollIntoView({ behavior: 'smooth', block: 'center' }) }
      return;
    }
    busy = false; return load();
  }
  if (a === 'cancelbk') {
    const b = findB(t.dataset.id); if (!b) return;
    if (!confirm(`Cancel ${b.name}, ${SPACES[b.space].name} on ${fmtShort(b.date)}?\n\nThe time opens up again on the guest calendar. The guest is NOT emailed, so let them know yourself.${b.card && !b.card.removed ? '\n\nTheir card stays in Square in case you charge a cancellation fee. Use “Remove card” when you are done.' : ''}`)) return;
    busy = true; render();
    try { await api('/manager/api/cancel', { id: b.id }); toast(`Cancelled ${b.name}.`) } catch (x) { toast(x.message) }
    busy = false; return load();
  }
  if (a === 'rmcard') {
    const b = findB(t.dataset.id); if (!b) return;
    if (!confirm(`Remove ${b.name}'s ${b.card.brand} ending ${b.card.last4} from Square?\n\nIt can't be charged after this. Do this after the event, or after charging any cancellation fee.`)) return;
    busy = true; render();
    try { await api('/manager/api/card', { id: b.id }); toast(`Card removed from Square for ${b.name}.`) } catch (x) { toast(x.message) }
    busy = false; return load();
  }
  if (a === 'save') {
    const prefs = {}; document.querySelectorAll('[data-pref]').forEach(el => prefs[el.dataset.pref] = el.checked);
    busy = true; render();
    const alertTo = document.getElementById('alertTo')?.value;
    try { await api('/manager/api/settings', { alertTo: pending.alertTo ?? alertTo, prefs: pending.prefs ?? prefs }); toast('Settings saved.') }
    catch (x) { toast(x.message) }
    pending = {}; busy = false; return load();
  }
});
/* Remember edits to the settings box so a re-render doesn't lose them */
let pending = {};
function addField(el) {
  const k = el.dataset.add; if (!k) return false;
  F[k] = el.type === 'checkbox' ? el.checked : el.value;
  if (k === 'email' && !F.email) F.emailGuest = false;
  return k;
}
document.addEventListener('input', e => { if (addField(e.target)) return; if (e.target.id === 'alertTo') { pending.alertTo = e.target.value; D.settings.alertTo = e.target.value } });
document.addEventListener('change', e => {
  const ak = addField(e.target);
  if (ak) {
    if (['space', 'block', 'date'].includes(ak)) { if (ak !== 'date') F.time = ''; render() }
    if (ak === 'time') { if (F.food.startsWith('set-l-') && !R.lunchMenusOK(F.time)) F.food = ''; render() } // lunch menus only before 3:00 pm
    return
  }
  const k = e.target.dataset?.pref; if (k) { D.settings.prefs[k] = e.target.checked } });

load();
