const $ = s => document.querySelector(s), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const PLACES = ['Kütüphane', 'Çatı', 'Güney Çarşı', 'Güney Study', 'Ruby', 'KB', 'NH', 'ETA', 'Ev', 'Yurt', 'Lounge', 'EF'];
const COLORS = ['#FFC65C', '#FF8A73', '#FF9ECF', '#7FE0B8', '#7CC7FF', '#C0AAFF'];
const LEVELS = [[0, 'Tek Oda'], [10, 'Stüdyo Daire'], [30, 'Apartman'], [75, 'Köşk'], [150, 'Yalı'], [300, 'Kule'], [600, 'Gökdelen']];
const MIN = 6e4, DAY = 864e5, TZ = 108e5;
const ls = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { } } };
let token = ls.get('tok'), S = null, off = 0, tab = 'calis', gid = +ls.get('gid') || 0, month = null, ws, busy = false, lastT = '', calsel = null;
const now = () => Date.now() + off, dayOf = ms => new Date(ms + TZ).toISOString().slice(0, 10), today = () => dayOf(now());
const hm = s => { const m = Math.floor(s / 60), h = Math.floor(m / 60); return h ? `${h} sa${m % 60 ? ' ' + m % 60 + ' dk' : ''}` : m + ' dk'; };
const clk = ms => new Date(ms + TZ).toISOString().slice(11, 16);
const wins = secs => Math.floor(secs / 1500);
const dstr = (d, o = { day: 'numeric', month: 'long' }) => new Date(d + 'T12:00:00Z').toLocaleDateString('tr-TR', { ...o, timeZone: 'UTC' });
const addDay = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
const monday = d => addDay(d, -((new Date(d).getUTCDay() + 6) % 7));
const sub = id => S.me.subjects.find(s => s.id === id);
const scol = id => sub(id)?.color || '#8C8FC4';
const el = t => t.acc + (t.state === 'run' ? now() - t.start : 0);
const isF = t => t.state !== 'idle' && (t.mode !== 'pomo' || t.phase === 'focus');
const live = m => isF(m.t || m.timer) ? Math.max(0, el(m.t || m.timer) / 1000) : 0;

let tt; function toast(m) { $('#toast').textContent = m; $('#toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => $('#toast').hidden = true, 3500); }
async function api(op, data = {}, quiet) {
  let r; try { r = await (await fetch('/api', { method: 'POST', headers: { Authorization: 'Bearer ' + (token || '') }, body: JSON.stringify({ op, ...data }) })).json(); }
  catch { if (!quiet) toast('Bağlantı yok. İnternetini kontrol et.'); return null; }
  if (r.auth === false && op === 'state' && S) { logout(); return null; }
  if (r.error) { if (!quiet) toast(r.error); return null; }
  if (r.token) { token = r.token; ls.set('tok', token); }
  if (r.state) setState(r.state);
  return r;
}
function setState(s) {
  const kt = x => { if (x.place === 'Kuzey Kütüphane') x.place = 'Kütüphane'; }, pm = {}; kt(s.me.timer); s.me.recent.forEach(kt); s.me.recent = s.me.recent.filter((x, i, a) => a.findIndex(y => y.sid === x.sid && y.place === x.place && y.mode === x.mode) === i); s.groups.forEach(g => g.members.forEach(kt)); s.me.places.forEach(p => { kt(p); pm[p.place] = (pm[p.place] || 0) + p.secs; }); s.me.places = Object.entries(pm).map(([place, secs]) => ({ place, secs })).sort((a, b) => b.secs - a.secs);
  const first = !S, prev = S?.me.timer, act = g => new Set(g.flatMap(x => x.members.filter(m => isF(m.t) && m.t.state === 'run').map(m => m.id))), was = S && act(S.groups), gel = g => g.flatMap(x => x.calls.filter(c => c.uid === s.me.id).flatMap(c => c.replies.filter(r => r.ans === 'gel').map(r => [c.id + '-' + r.id, r.name]))), eski = S && new Set(gel(S.groups).map(x => x[0])), yeniG = eski ? gel(s.groups).filter(x => !eski.has(x[0])) : []; const okun = !eski || (isF(s.me.timer) && s.me.timer.state === 'run') ? 0 : s.groups.find(g => g.unread > (S.groups.find(x => x.id === g.id)?.unread ?? g.unread) && !(tab === 'grup' && gv === 'sohbet' && gid === g.id)); if (okun) toast(`${okun.name}: yeni mesaj var`); if (yeniG.length) toast([...new Set(yeniG.map(x => x[1]))].join(', ') + ' geliyor!'); S = s; if (was) act(s.groups).forEach(i => { if (!was.has(i) && i !== s.me.id) { selam[i] = Date.now() + 7000; setTimeout(city, 7100); } }); off = s.now - Date.now();
  const t = s.me.timer, k = t.mode + t.phase + t.state;
  if (!first && prev && prev.state === 'run' && lastT !== k && t.phase + t.state !== prev.phase + 'pause' && ending) chime();
  ending = false; lastT = k;
  if (!s.groups.some(g => g.id === gid)) gid = s.groups[0]?.id || 0;
  if (first) { $('#hi').hidden = true; $('#app').hidden = false; calm(); connect(); syncPush(); }
  render();
}
let ending = false, wsT;
function connect() {
  clearTimeout(wsT); if (!token || document.hidden || (ws && ws.readyState < 2)) return;
  ws = new WebSocket(location.origin.replace('http', 'ws') + '/ws'); const w = ws; let deb;
  w.onopen = () => w.send(token); w.onmessage = e => { if (e.data === 'r') { clearTimeout(deb); deb = setTimeout(refresh, 250); } };
  w.onclose = () => { if (ws === w) wsT = setTimeout(connect, 5000); };
}
const refresh = () => { if (!busy && token) return api('state', {}, true); };
document.addEventListener('visibilitychange', () => { if (!document.hidden && S) { refresh(); connect(); } });
setInterval(() => { if (!document.hidden && S) { refresh(); if (ws?.readyState === 1) ws.send('p'); } }, 60000);
function logout() { ls.set('tok', null); ls.set('lvl', null); token = null; S = null; ws?.close(); location.hash = ''; location.reload(); }

/* avatar: çizim motoru ve çıkartmalar /av.js içinde */
const AV = window.AVK || { scene: (o, s, bg) => `<rect width="120" height="120" fill="${s === 'uyku' ? '#2B3268' : bg}"/><circle cx="60" cy="60" r="26" fill="#FBF5E9" opacity="${s === 'uyku' ? .25 : .9}"/>`, rnd: () => ({}) };
const avOf = m => m.av || m.settings?.av || AV.rnd(m.id);
const stOf = m => { const t = m.t || m.timer; return m.status ? m.status.k : isF(t) ? 'ders' : t.state === 'idle' ? 'uyku' : ''; };
const avSvg = (m, s, z, cls = '') => `<svg class="avs ${cls}" viewBox="0 0 120 120" width="${z}" height="${z}" aria-hidden="true">${AV.scene(avOf(m), s, m.color)}</svg>`;
let bA = null, bT = 't', bS = '';
const unl = n => !n || (n === 'Gökdelen' ? wins(S.me.total) >= 600 : badges(S.me.total + live(S.me)).some(b => b[0] === n && b[2]));
function builder() {
  const C = [['t', 'Avatar'], ['g', 'Gözlük'], ['h', 'Baş'], ['k', 'Boyun'], ['n', 'Pencere']], o = (v, l, need) => { const ok = unl(need); return `<button type="button" data-a="avSet" data-v="${v}" aria-pressed="${bA[bT] === v}" ${ok ? '' : 'disabled'}><svg viewBox="0 0 120 120" aria-hidden="true">${AV.scene({ ...bA, [bT]: v }, '', S.me.color)}</svg>${l}${need ? `<em>${ok ? 'Açıldı' : need}</em>` : ''}</button>`; };
  const L = bT === 't' ? Object.keys(AV.ST).map(k => o(k, AV.ST[k].n)) : AV[{ g: 'G', h: 'H', k: 'Q', n: 'N' }[bT]].map((x, i) => o(i, x[0], x[bT === 'n' ? 3 : 2])), d = $('#dlg'), sc = d.querySelector('.avo')?.dataset.t === bT ? d.querySelector('.avo').scrollTop : 0;
  d.innerHTML = `<form method="dialog"><div class="avb"><svg viewBox="0 0 120 120" role="img" aria-label="Avatarın">${AV.scene(bA, bS, S.me.color)}</svg><div><h2>Avatarını yap</h2><div class="row"><button type="button" class="btn sm" data-a="avMix">Karıştır</button><button type="button" class="btn sm" data-a="avSleep" aria-pressed="${bS === 'uyku'}">Uyut</button></div></div></div><div class="row">${C.map(c => `<button type="button" class="chip ${bT === c[0] ? 'on' : ''}" data-a="avTab" data-v="${c[0]}">${c[1]}</button>`).join('')}</div>${bT === 'k' && !AV.ST[bA.t].b ? `<p class="dim sm">${AV.ST[bA.t].n} boynuna bir şey takamıyor. Başka avatar seçersen görünür.</p>` : ''}<div class="avo" data-t="${bT}">${L.join('')}</div><div class="row sb"><button type="button" class="btn" data-a="close">Vazgeç</button><button class="btn pri">Kaydet</button></div></form>`;
  d.querySelector('form').onsubmit = async e => { e.preventDefault(); if (await api('avatar', { v: bA })) { d.close(); toast('Yeni sakin taşındı.'); } };
  if (!d.open) d.showModal(); d.querySelector('.avo').scrollTop = sc;
}

/* canlandırma */
const put = (e, h) => { if (e._h !== h) { e._h = h; e.innerHTML = h; } };
let oda = null, lastW = null, yeni = 0, buyu = 0, selam = {};
const calm = () => $('#app').classList.toggle('sakin', !!ls.get('sakin'));
/* göz kırpma, sayfa çevirme ve kahve yudumu: hazır çizimin üstüne eklenir */
function canli(s) {
  const o = avOf(S.me), a = AV.ST?.[o.t]; let h = AV.scene(o, s, S.me.color); if (!a || s === 'uyku') return h;
  const im = `<image href="${a.i}" width="${a.w}" height="${a.h}"/>`; if (a.s) h = h.split(im).join(im + `<image class="goz" href="${a.s[4]}" x="${a.s[0]}" y="${a.s[1]}" width="${a.s[2]}" height="${a.s[3]}" preserveAspectRatio="none"/>`);
  return s !== 'ders' ? h : h + `<g transform="translate(60 104) scale(.92)"><g class="sayfa"><path d="M0-5Q12-12 27-11V12Q12 10 0 16Z" fill="#FFFDF6" stroke="#43283A" stroke-width="1.6" stroke-linejoin="round"/><path d="M6-3.5q8-3 16-3M6 2.5q8-3 16-3M6 8.5q7-3 12-3" fill="none" stroke="#B7B3D4" stroke-width="1.9" stroke-linecap="round"/></g></g><g class="kupa"><path d="M106 126q9 0 8 7t-9 5" fill="none" stroke="#43283A" stroke-width="6"/><path d="M106 126q9 0 8 7t-9 5" fill="none" stroke="#FF8FB0" stroke-width="3"/><path d="M84 122H107V137Q107 144 100 144H91Q84 144 84 137Z" fill="#FF8FB0" stroke="#43283A" stroke-width="2.4"/><path d="M91 117q-3-4 0-8M99 117q-3-4 0-8" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></g>`;
}
function odaCiz() {
  const t = S.me.timer, id = t.state === 'idle', brk = !id && !isF(t), k = S.me.status ? S.me.status.k : id ? 'uyku' : brk ? 'kahve' : t.state === 'run' ? 'ders' : '', e = $('#oda');
  put(e, `<div class="cam"><svg viewBox="0 0 120 120">${canli(k)}</svg></div><i></i>`); e.style.setProperty('--c', S.me.color); e.classList.toggle('acik', k !== 'uyku');
  if (oda === 'uyku' && k !== 'uyku') { e.classList.add('yak'); setTimeout(() => e.classList.remove('yak'), 2800); } oda = k;
  $('#app').classList.toggle('mola', brk || !!S.me.status);
}
/* yeni pencere ve yeni seviye */
function anlar() {
  const m = S.me, W = wins(m.week + live(m)), l = LEVELS.findLastIndex(x => wins(m.total + live(m)) >= x[0]), k = ls.get('lvl');
  if (lastW !== null && W > lastW) { yeni = Date.now() + 4500; city(); setTimeout(city, 4600); } lastW = W;
  if (k !== null && l > +k) { buyu = Date.now() + 2500; city(); toast(`${LEVELS[l][1]} oldun! Binan büyüdü.`); $('#fis').innerHTML = [[24, 22, 0], [72, 14, .5], [50, 30, 1]].map(([x, y, d], i) => `<svg viewBox="-50 -50 100 100" style="left:${x}%;top:${y}%">${Array.from({ length: 12 }, (_, j) => `<g transform="rotate(${j * 30})"><circle r="3" fill="${COLORS[(i * 2 + j % 2) % 6]}" style="animation-delay:${d}s"/></g>`).join('')}</svg>`).join(''); setTimeout(() => { $('#fis').innerHTML = ''; city(); }, 4000); }
  if (k !== String(l)) ls.set('lvl', l);
}
const yag = () => put($('#yagmur'), mix.yagmur?.on ? Array.from({ length: 44 }, (_, i) => `<i style="left:${(i * 37.3) % 104}%;animation-delay:-${(i * .618 % 1 * 1.4).toFixed(2)}s;animation-duration:${1 + i % 4 * .16}s"></i>`).join('') : '');

/* sohbet */
let gv = 'kisi', chL = '';
const unr = () => S.groups.reduce((a, g) => a + g.unread, 0), linkle = t => esc(t).replace(/https?:\/\/[^\s<]+/g, u => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u}</a>`);
function chatCiz(list) {
  const e = $('#chl'); if (!e) return; let d = '', pu = 0, pt = 0; const dip = e.scrollHeight - e.scrollTop - e.clientHeight < 60 || !chL;
  const h = list.map(m => { const me = m.uid === S.me.id, g = dayOf(m.at), yd = g !== d, ilk = yd || pu !== m.uid || m.at - pt > 5 * MIN; d = g; pu = m.uid; pt = m.at; return `${yd ? `<div class="gun">${g === today() ? 'Bugün' : g === addDay(today(), -1) ? 'Dün' : dstr(g)}</div>` : ''}<div class="msj ${me ? 'ben' : ''} ${ilk ? 'ilk' : ''}">${me ? '' : ilk ? avSvg(m, '', 34) : '<i></i>'}<div>${ilk && !me ? `<b style="color:${m.color}">${esc(m.name)}</b>` : ''}<p>${linkle(m.text)}</p><span>${clk(m.at)}${me ? ` · <button data-a="msgDel" data-v="${m.id}">Sil</button>` : ''}</span></div></div>`; }).join('') || '<p class="dim bos">Henüz mesaj yok. İlk selamı sen ver.</p>';
  if (h !== chL) { e.innerHTML = chL = h; if (dip) e.scrollTop = e.scrollHeight; }
}
function chatAl(r) { const g = r?.chat && S.groups.find(x => x.id === r.chat.gid); if (!g) return r; g.unread = 0; rozet(); if (g.id === gid) chatCiz(r.chat.list); return r; }
const chatYukle = () => { if (!document.hidden) api('chat', { gid }, true).then(chatAl); };
const rozet = () => { const n = unr(), b = $('nav [data-v=grup]'), f = x => x > 99 ? '99+' : x || ''; b.dataset.n = f(n); S.groups.forEach(g => { const c = $(g.id === gid ? '.gs [data-v=sohbet]' : `#panel [data-a=gid][data-v="${g.id}"]`); if (c) c.dataset.n = f(g.unread); }); b.setAttribute('aria-label', n ? `Arkadaşlar, ${n} okunmamış mesaj` : 'Arkadaşlar'); };

/* rapor */
const RK = { week: ['Hafta', 'Haftalık', 'geçen hafta'], month: ['Ay', 'Aylık', 'geçen ay'], term: ['Dönem', 'Dönem', 'önceki dönem'], year: ['Yıl', 'Yıllık', 'geçen yıl'] };
const rname = r => r.kind === 'week' ? `${dstr(r.a, { day: 'numeric', month: 'short' })} – ${dstr(r.b, { day: 'numeric', month: 'short' })}` : r.kind === 'month' ? dstr(r.a, { month: 'long', year: 'numeric' }) : r.kind === 'year' ? r.a.slice(0, 4) : { '09': 'Güz ', '02': 'Bahar ', '07': 'Yaz ' }[r.a.slice(5, 7)] + (r.a.slice(5, 7) === '09' ? r.a.slice(0, 4) + '-' + r.b.slice(2, 4) : r.a.slice(0, 4));
let rep = null;
async function openRep(kind, off) { const r = await api('report', { kind, off }); if (!r?.report) return; rep = r.report; if (off === -1) { ls.set('rep-' + kind, rep.a); render(); } repDlg(); }
function repLine(r) {
  const n = r.off ? 'bir öncekine' : { week: 'geçen haftanın', month: 'geçen ayın', term: 'önceki dönemin', year: 'geçen yılın' }[r.kind] + ' aynı gününe', d = r.secs - r.prev;
  if (r.secs < 60) return r.off ? 'Bu aralıkta kayıt yok.' : 'Henüz ışık yanmadı. İlk pencere seni bekliyor.';
  if (r.prev < 60) return 'Güzel başlangıç! Kıyaslama bir sonraki raporda başlayacak.';
  if (Math.abs(d) < r.prev * .1) return `Tempon ${n} göre neredeyse aynı. İstikrar tam da bu.`;
  return d > 0 ? `${n[0].toLocaleUpperCase('tr') + n.slice(1)} göre ${hm(d)} fazla. Işığın gittikçe parlıyor!` : `${n[0].toLocaleUpperCase('tr') + n.slice(1)} göre ${hm(-d)} az. Bir pencereyle başla, gerisi gelir.`;
}
function repBars(r) {
  let B = []; const add = (l, f) => B.push([l, r.list.filter(x => f(x.day)).reduce((a, x) => a + x.secs, 0)]);
  if (r.kind === 'week') ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'].forEach((l, i) => add(l, d => d === addDay(r.a, i)));
  else if (r.kind === 'month') for (let d = monday(r.a); d <= r.b; d = addDay(d, 7)) { const e = addDay(d, 6); add((d < r.a ? 1 : +d.slice(8)) + '-' + (e > r.b ? +r.b.slice(8) : +e.slice(8)), x => x >= d && x <= e); }
  else for (let d = r.a.slice(0, 7); d <= r.b.slice(0, 7); d = addDay(d + '-28', 5).slice(0, 7)) add(dstr(d + '-15', { month: 'short' }), x => x.startsWith(d));
  const mx = Math.max(...B.map(b => b[1]), 1);
  return `<div class="bars" style="grid-template-columns:repeat(${B.length},1fr);gap:${B.length > 8 ? 4 : 8}px;height:130px">${B.map(b => `<div>${b[1] && B.length < 8 ? hm(b[1]).replace(' sa', 's').replace(' dk', 'd') : ''}<div class="st" style="height:${b[1] / mx * 66}%"><i style="--c:var(${b[1] === mx ? '--amber' : '--mint'});height:100%"></i></div>${b[0]}</div>`).join('')}</div>`;
}
function repDlg() {
  const r = rep, d = $('#dlg'), H = [['Gece (00-06)', 0, 6], ['Sabah (06-12)', 6, 12], ['Öğleden sonra (12-18)', 12, 18], ['Akşam (18-24)', 18, 24]].map(h => [h[0], r.hours.filter(x => x.h >= h[1] && x.h < h[2]).reduce((a, x) => a + x.secs, 0)]).sort((a, b) => b[1] - a[1])[0], bd = [...r.list].sort((a, b) => b.secs - a.secs)[0];
  const G = r.groups.filter(g => g.members.some(m => m.secs)).map(g => {
    const M = g.members, i = M.findIndex(m => m.id === S.me.id), avg = M.reduce((a, m) => a + m.secs, 0) / M.length, top = M[0].secs || 1, me = M[i], up = M[i - 1], best = (f, l) => { const x = [...M].sort((a, b) => f(b) - f(a))[0]; return f(x) > 0 ? `<span class="aw"><b>${l}</b>${esc(x.name)}</span>` : ''; };
    const say = !me.secs ? 'Grup çalışmaya başlamış, sıra sende.' : !i ? 'Zirvedesin! Arkandakileri çalışmaya çağır, yalnız kalma.' : `${esc(up.name)} ile aranızda ${hm(up.secs - me.secs)} var. ${me.secs >= avg ? 'Grup ortalamasının üstündesin.' : `Ortalamaya ${hm(avg - me.secs)} kaldı.`}`;
    return `<section class="rg"><h3>${esc(g.name)}: ${i + 1}. sıradasın</h3><p class="dim sm">${say}</p>${M.map((m, j) => `<div class="cmp ${m.id === S.me.id ? 'me' : ''}">${avSvg(m, j ? '' : 'ders', 40)}<div><div class="row sb"><span>${j + 1}. ${esc(m.name)}</span><b>${hm(m.secs)}</b></div><div class="meter"><i style="--c:${m.color};width:${m.secs / top * 100}%"></i></div></div></div>`).join('')}<div class="row">${best(m => m.days, 'En istikrarlı')}${best(m => m.max, 'En uzun oturum')}${best(m => m.prev >= 60 ? m.secs - m.prev : 0, 'En çok gelişen')}</div></section>`;
  }).join('');
  const sc = d.dataset.r === r.kind ? d.scrollTop : 0; d.dataset.r = r.kind;
  d.innerHTML = `<form method="dialog" class="rep"><div class="seg">${Object.keys(RK).map(k => `<button type="button" class="${k === r.kind ? 'on' : ''}" data-a="rep" data-v="${k}:0">${RK[k][0]}</button>`).join('')}</div><div class="row sb"><button type="button" class="btn sm" data-a="rep" data-v="${r.kind}:${r.off - 1}" aria-label="Önceki">‹</button><h2 tabindex="-1">${rname(r)}</h2><button type="button" class="btn sm" data-a="rep" data-v="${r.kind}:${r.off + 1}" aria-label="Sonraki" ${r.off ? '' : 'disabled'}>›</button></div>
<div class="rh">${avSvg(S.me, r.secs ? 'ders' : 'uyku', 84)}<div><b>${hm(r.secs)}</b><span>${wins(r.secs)} pencere, ${r.days} gün</span></div></div><p>${repLine(r)}</p>${r.secs ? repBars(r) + `<div class="rf"><div><span class="dim sm">En parlak gün</span><b>${dstr(bd.day, { day: 'numeric', month: 'short', weekday: 'short' })}</b>${hm(bd.secs)}</div><div><span class="dim sm">En uzun oturum</span><b>${hm(r.max)}</b>tek seferde</div><div><span class="dim sm">En verimli zaman</span><b>${H[0].split(' (')[0]}</b>${H[0].match(/\((.*)\)/)[1]}</div><div><span class="dim sm">Gözde yer</span><b>${esc(r.places[0]?.place || '-')}</b>${r.places[0] ? hm(r.places[0].secs) : 'yer seçilmedi'}</div></div><section class="rg"><h3>Dersler</h3>${r.subjects.map(x => `<div><div class="row sb"><span><i class="dot" style="--c:${scol(x.sid)}"></i> ${esc(sub(x.sid)?.name || 'Derssiz')}</span><span class="dim">${hm(x.secs)}</span></div><div class="meter"><i style="--c:${scol(x.sid)};width:${x.secs / r.subjects[0].secs * 100}%"></i></div></div>`).join('')}</section>` : ''}${G || (S.me.settings.compare && !S.groups.length ? '<p class="dim sm">Bir gruba katılınca burada arkadaşlarınla kıyaslama çıkar.</p>' : '')}<div class="row sb"><button type="button" class="btn" data-a="repShare">Paylaş</button><button class="btn pri">Kapat</button></div></form>`;
  d.querySelector('form').onsubmit = null; if (!d.open) d.showModal(); d.scrollTop = sc;
}
function repBanner() {
  const td = today(), mon = monday(td), o = []; if (td <= addDay(mon, 2)) o.push(['week', addDay(mon, -7), addDay(mon, -1)]); if (+td.slice(8) <= 5) { const e = addDay(td.slice(0, 7) + '-01', -1); o.push(['month', e.slice(0, 7) + '-01', e]); }
  return o.filter(x => ls.get('rep-' + x[0]) !== x[1] && S.me.days.some(d => d.day >= x[1] && d.day <= x[2])).map(x => `<div class="call"><div class="row sb"><b>${RK[x[0]][1]} raporun hazır</b><button class="btn sm pri" data-a="rep" data-v="${x[0]}:-1">Raporu aç</button></div></div>`).join('');
}
const recentHtml = () => S.me.timer.state !== 'idle' || !S.me.recent.length ? '' : `<section class="card"><h2>Kaldığın yerden</h2>${S.me.recent.map((x, i) => { const n = Math.round((Date.parse(today()) - Date.parse(dayOf(x.t0))) / DAY); return `<div class="row sb"><span class="rc"><span><i class="dot" style="--c:${scol(x.sid)}"></i> <b>${esc(sub(x.sid)?.name)}</b></span><span class="dim sm">${[x.place, { pomo: 'Pomodoro', sw: 'Kronometre', cd: 'Geri sayım' }[x.mode], n ? n === 1 ? 'dün' : n + ' gün önce' : 'bugün'].filter(Boolean).map(esc).join(' · ')}</span></span><button class="btn sm ${i ? '' : 'pri'}" data-a="again" data-v="${i}">Devam et</button></div>`; }).join('')}</section>`;

/* scene */
function moonPos(p) { const a = Math.PI * (1 - p); return [215 + 195 * Math.cos(a), 205 - 185 * Math.sin(a)]; }
function drawClock() {
  if (!S) return; const t = S.me.timer; let ms, p;
  if (t.mode === 'sw') { ms = el(t); p = ms / 36e5 % 1; } else { const e = el(t); ms = Math.max(0, t.dur - e); p = Math.min(1, e / t.dur); }
  if (t.state === 'run' && t.mode !== 'sw' && ms <= 0 && !ending) { ending = true; setTimeout(() => refresh()?.then(() => { ending = false; }), 400); }
  const s = t.mode === 'sw' ? Math.floor(ms / 1000) : Math.ceil(ms / 1000), h = Math.floor(s / 3600), z = n => String(n).padStart(2, '0');
  const str = (h ? h + ':' + z(Math.floor(s / 60) % 60) : z(Math.floor(s / 60))) + ':' + z(s % 60), d = $('#d');
  if (d.textContent !== str) { d.textContent = str; d.className = h ? 'h' : ''; document.title = t.state === 'idle' ? 'Işık Açık' : str + (isF(t) ? ' odak' : ' mola'); }
  const [x, y] = moonPos(p); $('#moon').setAttribute('transform', `translate(${x} ${y})`);
  $('#trail').style.strokeDashoffset = 100 * (1 - p); if (lastW !== null && wins(S.me.week + live(S.me)) > lastW) anlar();
}
function building(m, x, base, me) {
  const n = wins(m.week + live(m)), on = isF(m.t || m.timer), cols = n > 40 ? 5 : 4, slots = Math.max(12, Math.ceil((n + (on ? 1 : 0)) / cols) * cols), rows = Math.min(9, Math.ceil(slots / cols)), w = cols * 17 + 13, h = rows * 18 + 66;
  let cl = [];
  if (me) { const mon = monday(today()), by = {}; S.me.days.filter(d => d.day >= mon).forEach(d => by[d.sid] = (by[d.sid] || 0) + d.secs); for (const k in by) for (let i = 0; i < Math.round(by[k] / 1500); i++) cl.push(scol(+k)); }
  const lv = LEVELS.findLastIndex(l => wins(m.total) >= l[0]), y = base - h, c = m.color; let o = '';
  if (lv > 0) o += `<path d="M${x + 14} ${y}v-9m-7 -9a9 9 0 0 0 14 9zm7 5l6-7" fill="#8C8FC4" stroke="#8C8FC4" stroke-width="2" stroke-linejoin="round"/>`;
  if (lv > 1) o += `<path d="M${x + w - 26} ${y}v-13h13v13z" fill="#4B4E8C"/>`;
  if (lv > 2) o += `<path d="M${x + 6} ${y - 1}q${w / 4} 12 ${w / 2 - 6} 0t${w / 2 - 6} 0" fill="none" stroke="${c}" stroke-width="3" stroke-dasharray="1 8" stroke-linecap="round"/>`;
  if (lv > 3) o += `<path d="M${x + w / 2 - 12} ${y}l12-16 12 16z" fill="${c}"/>`;
  if (lv > 4) o += `<path d="M${x + w / 2} ${y - 14}v-22" stroke="${c}" stroke-width="3"/>`;
  if (lv > 5) o += `<circle class="blink" cx="${x + w / 2}" cy="${y - 38}" r="4" fill="#FF8A73"/>`;
  if (me && mix.somine?.on) o += `<g class="duman"><circle cx="${x + w - 12}" cy="${y - 16}" r="4"/><circle cx="${x + w - 12}" cy="${y - 16}" r="4"/><circle cx="${x + w - 12}" cy="${y - 16}" r="4"/></g><path d="M${x + w - 17} ${y}v-14h10v14z" fill="#6A4A5E"/>`;
  let pir = '', g = o + `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${me ? '#3D4080' : '#31346B'}"/>`;
  for (let i = 0; i < rows * cols; i++) {
    const lit = i < n, bl = on && i === Math.min(n, rows * cols - 1);
    const cx = x + 14.5 + i % cols * 17, cy = base - 63.5 - Math.floor(i / cols) * 18; if (me && i === n - 1 && yeni > Date.now()) pir = `<g class="pir" transform="translate(${cx} ${cy})">${[0, 45, 90, 135, 180, 225, 270, 315].map(r => `<path d="M0-11v-6" transform="rotate(${r})" stroke="${c}" stroke-width="2.5" stroke-linecap="round"/>`).join('')}</g>`;
    g += `<rect ${bl ? 'class="blink" ' : ''}x="${x + 9 + i % cols * 17}" y="${base - 70 - Math.floor(i / cols) * 18}" width="11" height="13" rx="2" fill="${bl ? c : lit ? (me && cl[i]) || c : '#22244F'}"/>`;
  }
  const ax = x + w / 2 - 22; g += `<rect x="${ax - 3}" y="${base - 50}" width="50" height="50" rx="4" fill="#4B4E8C"/>`;
  return [g, w, `<svg x="${ax}" y="${base - 47}" width="44" height="44" viewBox="0 0 120 120">${AV.scene(avOf(m), stOf(m), c)}</svg>${pir}${me ? `<g class="kedi" style="--w:${w - 24}px"><path d="M${x + 4} ${y}q-5-9 1-13" fill="none" stroke="#0D0E22" stroke-width="2.6" stroke-linecap="round"/><path d="M${x + 3} ${y}v-6q0-5 6-5h4l-1-7 4 3h3l4-3v8q0 4-4 5v5h-3v-4h-7v4z" fill="#0D0E22"/><circle cx="${x + 16}" cy="${y - 12}" r="1" fill="#FFC65C"/><circle cx="${x + 20}" cy="${y - 12}" r="1" fill="#FFC65C"/></g>` : ''}${selam[m.id] > Date.now() ? `<g class="selam"><rect x="${x + w / 2 - 38}" y="${Math.max(-62, y - 40)}" width="76" height="26" rx="10" fill="#FBF5E9"/><text x="${x + w / 2}" y="${Math.max(-62, y - 40) + 18}" text-anchor="middle" style="fill:#1A1B3C">👋 Geldim!</text></g>` : ''}`];
}
function city() {
  const g = S.groups.find(g => g.id === gid), me = S.me, all = [me, ...(g ? g.members.filter(m => m.id !== me.id).sort((a, b) => b.week - a.week) : [])].slice(0, innerWidth < 600 ? 5 : 8);
  const base = 200; let x = 0, body = '', lab = '', avs = '';
  all.forEach((m, i) => { const [b, w, v] = building(m, x, base, !i); body += i ? b : `<g class="ben">${b}</g>`; avs += i ? v : `<g class="ben">${v}</g>`; lab += `<text x="${x + w / 2}" y="${base + 19}" text-anchor="middle">${esc(i ? m.name.slice(0, 11) : 'Sen')}</text>`; x += w + 16; });
  const W = Math.max(x - 16, 380), sh = (W - x + 16) / 2;
  const C = $('#city'), sk = Math.min(C.clientWidth / (W + 20), (innerWidth < 960 ? 270 : C.clientHeight - 18) / 310);
  put(C, `<svg id="vapur" viewBox="0 0 120 44" style="bottom:${Math.round(45 * sk - 5)}px" aria-hidden="true"><path d="M4 26H116L106 42H16Z" fill="#E9E4F5"/><path d="M22 15H98V26H22Z" fill="#C9C5E4"/><path d="M62 3h12v12h-12z" fill="#FF8A73"/><path d="M28 18h6v5h-6zM40 18h6v5h-6zM52 18h6v5h-6zM64 18h6v5h-6zM76 18h6v5h-6zM88 18h5v5h-5z" fill="#FFC65C"/></svg><svg class="${buyu > Date.now() ? 'buyu' : ''}" viewBox="${-10} -65 ${W + 20} 310" preserveAspectRatio="xMidYMax meet" role="img" aria-label="Bu hafta yakılan pencereler: ${all.map((m, i) => (i ? esc(m.name) : 'sen') + ' ' + wins(m.week + live(m))).join(', ')}"><rect x="-3000" y="${base}" width="6000" height="100" fill="#0D0E22"/><g transform="translate(${sh})"><g id="bl">${body}${avs}</g><g transform="translate(0 ${base + base * .3 + 4}) scale(1 -.3)" opacity=".2">${body}</g>${lab}</g></svg>`);
}
function scene() {
  const t = S.me.timer, id = t.state === 'idle', m = [['pomo', 'Pomodoro'], ['sw', 'Kronometre'], ['cd', 'Geri sayım']], brk = t.mode === 'pomo' && t.phase !== 'focus';
  const st = streak(), s = S.me.settings, su = sub(t.sid);
  put($('#mya'), avSvg(S.me, stOf(S.me), 40)); odaCiz(); anlar(); yag();
  $('#streak').innerHTML = `Bugün <b>${hm(S.me.today + live(S.me))}</b>${st ? ` · <b>${st}</b> gün seri` : ''}`;
  $('#seg').innerHTML = m.map(([k, n]) => `<button data-a="mode" data-v="${k}" class="${t.mode === k ? 'on' : ''}" aria-pressed="${t.mode === k}">${n}</button>`).join('');
  $('#lbl').textContent = brk ? (t.phase === 'long' ? 'Uzun mola' : 'Kısa mola') : t.state === 'pause' ? (S.me.status ? { yemek: 'Yemek molası', kahve: 'Kahve molası' }[S.me.status.k] : 'Duraklatıldı') : [su?.name, t.place].filter(Boolean).join(' · ') || (t.mode === 'pomo' ? `${(t.round || 0) % s.every + 1}. tur / ${s.every}` : 'Hazır mısın?');
  $('#moon').style.color = brk ? 'var(--pink)' : 'var(--amber)';
  $('#ctl').innerHTML = id
    ? `<button class="big" data-a="start">${brk ? 'Molayı başlat' : 'Işığı yak'}</button>${brk ? '<button class="btn" data-a="phase" data-v="focus">Molayı atla</button>' : t.mode === 'pomo' ? `<button class="btn" data-a="dur">${s.focus} / ${s.short} dk, değiştir</button>` : t.mode === 'cd' ? '<button class="btn" data-a="cd">Süreyi ayarla</button>' : ''}`
    : `<button class="big" data-a="${t.state === 'run' ? 'pause' : 'resume'}">${t.state === 'run' ? 'Duraklat' : 'Devam et'}</button>${brk ? '<button class="btn" data-a="phase" data-v="focus">Molayı bitir</button>' : '<button class="btn" data-a="finish">Bitir</button><button class="btn" data-a="cancel">İptal</button>'}`;
  drawClock(); city();
}

/* panel */
function streak() { const s = new Set(S.me.alldays); if (live(S.me) >= 60) s.add(today()); let d = today(), n = 0; if (!s.has(d)) d = addDay(d, -1); while (s.has(d)) { n++; d = addDay(d, -1); } return n; }
function bestStreak() { let b = 0, c = 0, p; for (const d of S.me.alldays) { c = p && addDay(p, 1) === d ? c + 1 : 1; b = Math.max(b, c); p = d; } return b; }
const V = {
  calis() {
    const m = S.me, t = m.timer, pl = [...PLACES, ...m.settings.places.filter(p => !PLACES.includes(p))];
    return `${callsHtml()}${repBanner()}${recentHtml()}${setupHtml()}<section class="card"><h2>Ne çalışıyorsun?</h2><div class="row">${m.subjects.filter(s => !s.arch).map(s => `<button class="chip ${t.sid === s.id ? 'on' : ''}" aria-pressed="${t.sid === s.id}" data-a="subject" data-v="${s.id}"><i class="dot" style="--c:${s.color}"></i>${esc(s.name)}</button>`).join('')}<button class="chip add" data-a="subNew">Ders ekle</button>${mcs().length ? '<button class="chip add" data-a="subMoodle">Moodle\'dan ekle</button>' : ''}</div></section>
<section class="card"><h2>Neredesin?</h2><div class="row">${pl.map(p => `<button class="chip ${t.place === p ? 'on' : ''}" aria-pressed="${t.place === p}" data-a="place" data-v="${esc(p)}">${esc(p)}</button>`).join('')}<button class="chip add" data-a="placeNew">Başka yer yaz</button></div></section>
<section class="card"><h2>Molalar</h2><div class="row"><button class="btn" aria-pressed="${m.status?.k === 'kahve'}" data-a="status" data-v="kahve">Şu an kahvedeyim</button><button class="btn" aria-pressed="${m.status?.k === 'yemek'}" data-a="status" data-v="yemek">Şu an yemekteyim</button></div>
${m.breaks.map(b => `<div class="row sb"><div><b>${clk(b.at)} ${b.kind === 'yemek' ? 'yemek' : 'kahve'}</b>${b.place ? ', ' + esc(b.place) : ''}<div class="dim sm">${[b.joins.length && esc(b.joins.join(', ')) + ' geliyor', b.no.length && esc(b.no.join(', ')) + ' başka zaman'].filter(Boolean).join(' · ') || 'Arkadaşların görüyor'}</div></div><button class="btn sm" data-a="brDel" data-v="${b.id}">Sil</button></div>`).join('')}<div><button class="btn" data-a="brNew">Mola saati planla</button></div></section>
<section class="card"><h2>Odak sesleri</h2>${Object.entries(SND).map(([k, n]) => `<div class="snd"><button class="btn" data-a="snd" data-v="${k}" aria-pressed="${!!mix[k]?.on}">${n}</button><input type="range" min="0" max="100" value="${vol(k)}" data-vol="${k}" aria-label="${n} ses düzeyi"></div>`).join('')}</section>`;
  },
  grup() {
    if (!S.groups.length) return `<section class="card"><h2>Işıklar birlikte yansın</h2><p class="dim">Grup kur, kodu arkadaşlarına gönder. Kim nerede, ne kadar çalışmış görün; birbirinizi çalışmaya çağırın.</p><div class="row"><button class="btn pri" data-a="gNew">Grup kur</button><button class="btn" data-a="gJoin">Koda katıl</button></div></section>`;
    const g = S.groups.find(g => g.id === gid), day = ls.get('rank') !== 'week', val = m => (day ? m.today : m.week) + live(m), ms = [...g.members].sort((a, b) => val(b) - val(a));
    return `${S.groups.length > 1 ? `<div class="row">${S.groups.map(x => `<button class="chip ${x.id === gid ? 'on' : ''}" data-a="gid" data-v="${x.id}">${esc(x.name)}</button>`).join('')}</div>` : ''}
<div class="seg gs"><button data-a="gv" data-v="kisi" class="${gv === 'kisi' ? 'on' : ''}" aria-pressed="${gv === 'kisi'}">Kişiler</button><button data-a="gv" data-v="sohbet" class="${gv === 'sohbet' ? 'on' : ''}" aria-pressed="${gv === 'sohbet'}">Sohbet</button></div>${gv === 'sohbet' ? `<section class="card" id="soh" data-g="${gid}"><h2>${esc(g.name)}</h2><div id="chl" role="log" aria-label="Mesajlar" tabindex="0"></div><form id="chf"><input name="text" maxlength="500" autocomplete="off" enterkeyhint="send" placeholder="Mesaj yaz" aria-label="Mesaj yaz"><button class="btn pri">Gönder</button></form></section>` : `${callsHtml(true)}<section class="card"><div class="row sb"><h2>${esc(g.name)}</h2><div class="seg"><button data-a="rank" data-v="day" class="${day ? 'on' : ''}">Bugün</button><button data-a="rank" data-v="week" class="${day ? '' : 'on'}">Hafta</button></div></div>
<button class="btn pri" data-a="call">Herkesi çalışmaya çağır</button><div>${ms.map(m => friend(m, val(m))).join('')}</div></section>
<section class="card"><h3>Arkadaşını davet et</h3><div class="row sb"><span class="code">${g.code}</span><button class="btn" data-a="invite">Davet bağlantısını gönder</button></div></section>
<div class="row"><button class="btn sm" data-a="gNew">Yeni grup</button><button class="btn sm" data-a="gJoin">Koda katıl</button>${g.own ? '<button class="btn sm" data-a="gName">Grubun adını değiştir</button>' : ''}<button class="btn sm red" data-a="gLeave">Gruptan ayrıl</button>${g.own ? '<button class="btn sm red" data-a="gDel">Grubu sil</button>' : ''}</div>`}`;
  },
  takvim() {
    month ||= today().slice(0, 7); const first = month + '-01', st = monday(first), ev = S.me.events, td = today(); let c = '';
    for (let i = 0; i < 42; i++) { const d = addDay(st, i); if (i === 35 && d.slice(0, 7) !== month) break; c += `<button data-a="evNew" data-v="${d}" class="${d === td ? 'now' : ''} ${d.slice(0, 7) !== month ? 'oth' : ''}" aria-label="${dstr(d)}, ekle">${+d.slice(8)}<em>${ev.filter(e => e.date === d).slice(0, 4).map(e => `<i style="--c:${ec(e)}"></i>`).join('')}</em></button>`; }
    const up = ev.filter(e => e.date >= td), old = ev.filter(e => e.date < td && !e.done);
    return `<section class="card"><div class="row sb"><button class="btn sm" data-a="mon" data-v="-1" aria-label="Önceki ay">‹</button><h2>${dstr(first, { month: 'long', year: 'numeric' })}</h2><button class="btn sm" data-a="mon" data-v="1" aria-label="Sonraki ay">›</button></div><div class="cal">${['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'].map(d => `<span>${d}</span>`).join('')}${c}</div></section>
<section class="card"><div class="row sb"><h2>Yaklaşanlar</h2><button class="btn pri" data-a="evNew">Sınav / ödev ekle</button></div><div>${up.map(evHtml).join('') || '<p class="dim">Takvim boş. İlk sınavını ekle, geri sayım başlasın.</p>'}</div>${old.length ? `<h3>Tarihi geçenler</h3><div>${old.map(evHtml).join('')}</div>` : ''}</section>
<section class="card"><h2>Moodle</h2>${S.me.feed ? `<p class="dim">${S.me.feed.err ? esc(S.me.feed.err) + ' Birazdan yeniden deneyeceğim.' : `Bağlı. Son güncelleme ${dstr(dayOf(S.me.feed.ok))} ${clk(S.me.feed.ok)}, 3 saatte bir yenileniyor.`}</p><div class="row">${mcs().length ? '<button class="btn pri" data-a="subMoodle">Dersleri ekle</button>' : ''}<button class="btn" data-a="feedSync">Şimdi yenile</button><button class="btn" data-a="feed">Bağlantıyı değiştir</button><button class="btn red" data-a="feedOff">Kaldır</button></div>` : '<p class="dim">Ödev ve quiz tarihlerin Moodle\'dan kendiliğinden gelsin.</p><div><button class="btn pri" data-a="feed">Moodle\'ı bağla</button></div>'}</section>`;
  },
  ist() {
    const m = S.me, td = today(), mon = monday(td), lv = live(m), days = [...m.days], tot = m.total + lv; if (lv) days.push({ day: td, sid: m.timer.sid, secs: lv });
    const wk = [...Array(7)].map((_, i) => { const d = addDay(mon, i), r = days.filter(x => x.day === d); return { d, r, s: r.reduce((a, x) => a + x.secs, 0) }; }), mx = Math.max(3600, ...wk.map(w => w.s));
    const by = {}; days.filter(d => d.day >= mon).forEach(d => by[d.sid || 0] = (by[d.sid || 0] || 0) + d.secs); const subs = Object.entries(by).sort((a, b) => b[1] - a[1]), W = wins(tot), li = LEVELS.findLastIndex(l => W >= l[0]), nx = LEVELS[li + 1];
    const byD = {}; days.forEach(d => byD[d.day] = (byD[d.day] || 0) + d.secs); let hmx = ''; const h0 = addDay(mon, -77); for (let i = 0; i < 84; i++) { const d = addDay(h0, i), s = byD[d] || 0; hmx += d > td ? '<i style="opacity:0"></i>' : `<i title="${dstr(d)}: ${hm(s)}" style="${s ? `background:color-mix(in srgb,var(--amber) ${s < 1800 ? 35 : s < 5400 ? 60 : s < 10800 ? 80 : 100}%,var(--card2))` : ''}"></i>`; }
    const B = badges(tot);
    const pr = m.prof, hs = pr.hours.reduce((a, x) => { a[x.h >> 2] = (a[x.h >> 2] || 0) + x.secs; return a; }, {}), ht = Object.keys(hs).sort((a, b) => hs[b] - hs[a])[0], z = n => String(n * 4 % 24).padStart(2, '0') + ':00', nd = m.alldays.length + (lv && !m.today ? 1 : 0), bx = (l, v, d) => `<div><span class="dim sm">${l}</span><b>${v}</b>${d}</div>`;
    return `<section class="card"><div class="rh">${avSvg(m, '', 108)}<div><b>${esc(m.name)}</b><span>${LEVELS[li][1]}, seviye ${li + 1}</span><span class="sm">${dstr(dayOf(pr.since), { day: 'numeric', month: 'long', year: 'numeric' })} tarihinden beri</span></div></div>${nx ? `<div><div class="row sb sm"><span>${W} pencere</span><span class="dim">${nx[1]} için ${nx[0] - W} kaldı</span></div><div class="meter"><i style="width:${(W - LEVELS[li][0]) / (nx[0] - LEVELS[li][0]) * 100}%"></i></div></div>` : `<p>${W} pencere yaktın. Daha yükseği yok!</p>`}<div class="row"><button class="btn sm pri" data-a="avatar">Avatarını değiştir</button><button class="btn sm" data-a="profile">Takma adını değiştir</button></div></section>
<section class="card"><h2>Raporların</h2><div class="row">${Object.keys(RK).map(k => `<button class="btn" data-a="rep" data-v="${k}:0">${RK[k][1]}</button>`).join('')}</div><p class="dim sm">Hafta, ay, dönem ve yıl bitince bildirim gelir.</p></section>
<section class="card"><div class="stat"><div><b>${hm(m.today + lv)}</b><span class="dim sm">bugün</span></div><div><b>${streak()} gün</b><span class="dim sm">seri, en iyi ${Math.max(bestStreak(), streak())}</span></div><div><b>${hm(m.week + lv)}</b><span class="dim sm">bu hafta</span></div></div><div><div class="row sb sm"><span>Günlük hedef</span><span class="dim">${hm(m.settings.goal * 60)}</span></div><div class="meter"><i style="width:${Math.min(100, (m.today + lv) / m.settings.goal / .6)}%"></i></div></div></section>
<section class="card"><h2>Bu hafta</h2><div class="bars">${wk.map((w, i) => `<div>${w.s ? hm(w.s).replace(' sa', 's').replace(' dk', 'd') : ''}<div class="st" style="height:${w.s / mx * 68}%">${w.r.map(x => `<i style="--c:${scol(x.sid)};flex:${x.secs}"></i>`).join('')}</div><span style="${w.d === td ? 'color:var(--amber);font-weight:700' : ''}">${['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'][i]}</span></div>`).join('')}</div>${subs.map(([k, s]) => `<div><div class="row sb"><span><i class="dot" style="--c:${scol(+k)}"></i> ${esc(sub(+k)?.name || 'Derssiz')}</span><span class="dim">${hm(s)}</span></div></div>`).join('') || '<p class="dim">Bu hafta henüz ışık yanmadı.</p>'}</section>
${tot >= 60 ? `<section class="card"><h2>Tüm zamanlar</h2><div class="rf">${bx('Toplam', hm(tot), W + ' pencere')}${bx('Çalıştığın gün', nd + ' gün', 'günde ortalama ' + hm(tot / Math.max(1, nd)))}${bx('Oturum', pr.n, 'en uzunu ' + hm(pr.max))}${bx('En parlak gün', hm(Math.max(m.best, m.today + lv)), 'tek günde rekorun')}${bx('En uzun seri', Math.max(bestStreak(), streak()) + ' gün', 'üst üste')}${bx('En verimli saatler', ht ? z(ht) + '-' + z(+ht + 1) : '-', ht ? hm(hs[ht]) : 'henüz belli değil')}</div></section>` : ''}
${pr.subs.length ? `<section class="card"><h2>Ders ders toplam</h2>${pr.subs.map(x => `<div><div class="row sb"><span><i class="dot" style="--c:${scol(x.sid)}"></i> ${esc(sub(x.sid)?.name || 'Derssiz')}</span><span class="dim">${hm(x.secs)}</span></div><div class="meter"><i style="--c:${scol(x.sid)};width:${x.secs / pr.subs[0].secs * 100}%"></i></div></div>`).join('')}</section>` : ''}
<section class="card"><h2>Rozetler <span class="dim sm">${B.filter(b => b[2]).length}/${B.length}</span></h2><div class="bdg">${B.map((b, i) => `<div class="${b[2] ? 'got' : 'off'}" style="--c:${COLORS[i % 6]}"><i></i><b>${b[0]}</b>${b[1]}</div>`).join('')}</div></section>
<section class="card"><h2>Son 12 hafta</h2><div class="hm">${hmx}</div></section>
${m.places.length ? `<section class="card"><h2>En çok nerede?</h2>${m.places.slice(0, 6).map(p => `<div><div class="row sb"><span>${esc(p.place)}</span><span class="dim">${hm(p.secs)}</span></div><div class="meter"><i style="--c:var(--mint);width:${p.secs / m.places[0].secs * 100}%"></i></div></div>`).join('')}</section>` : ''}`;
  },
  ayar() {
    const m = S.me, s = m.settings, sw = (k, n, d) => `<label class="sw"><span>${n}${d ? `<br><span class="dim sm">${d}</span>` : ''}</span><input type="checkbox" data-set="${k}" ${s[k] ? 'checked' : ''}></label>`;
    return `<section class="card"><h2>Süreler</h2><p class="dim">Odak ${s.focus} dk, kısa mola ${s.short} dk, uzun mola ${s.long} dk (${s.every} turda bir). Günlük hedef ${hm(s.goal * 60)}.</p><div><button class="btn" data-a="dur">Süreleri düzenle</button></div>${sw('autoBreak', 'Mola kendiliğinden başlasın')}${sw('autoFocus', 'Odak kendiliğinden başlasın')}</section>
<section class="card"><h2>Bildirimler</h2>${pushHtml()}${sw('calls', 'Çağrıları ve mola davetlerini bildir')}${sw('chat', 'Grup mesajlarını bildir')}${sw('reports', 'Raporum hazır olunca bildir')}</section>
<section class="card"><h2>Odak modu</h2>${sw('quiet', 'Çalışırken arkadaş bildirimleri beklesin', 'Çağrı, mola ve sohbet susar, molada kaç tane geldiğini söylerim')}${IOS ? `<label class="sw"><span>Telefonu da sessize al<br><span class="dim sm">Başlatınca iPhone'un Rahatsız Etme modu açılır. Önce bir kez kurman gerek.</span></span><input type="checkbox" id="dnd" ${ls.get('dnd') ? 'checked' : ''}></label>` : ''}<p class="dim sm">Web uygulamaları telefonun bildirimlerini kendisi kapatamıyor, bu yüzden küçük bir kurulum var.</p><div class="row">${DEV === 'android' ? '' : '<button class="btn" data-a="guide" data-v="odakios:0">iPhone\'da kur</button>'}${DEV === 'ios' ? '' : '<button class="btn" data-a="guide" data-v="odakand:0">Android\'de aç</button>'}</div></section>
<section class="card"><h2>Görünüm</h2><label class="sw"><span>Sakin mod<br><span class="dim sm">Avatarın ve şehrin hareketlerini durdurur, pil de az gider</span></span><input type="checkbox" id="sakin" ${ls.get('sakin') ? 'checked' : ''}></label></section>
<section class="card"><h2>Arkadaşların neleri görsün?</h2><p class="dim sm">Süren ve durumun her zaman görünür.</p>${sw('showSubject', 'Hangi derse çalıştığım')}${sw('showPlace', 'Yerim ve mola saatlerim')}${sw('compare', 'Raporlarda kıyaslanayım', 'Kapatırsan sen de kıyaslamayı görmezsin')}</section>
<section class="card"><h2>Derslerim</h2>${m.subjects.filter(x => !x.arch).map(x => `<div class="row sb"><span><i class="dot" style="--c:${x.color}"></i> ${esc(x.name)}</span><button class="btn sm" data-a="subEdit" data-v="${x.id}">Düzenle</button></div>`).join('')}<div><button class="btn" data-a="subNew">Ders ekle</button></div>${s.places.length ? `<h3>Eklediğim yerler</h3><div class="row">${s.places.map(p => `<button class="chip" data-a="unplace" data-v="${esc(p)}">${esc(p)} · sil</button>`).join('')}</div>` : ''}</section>
<section class="card"><h2>Nasıl yapılır?</h2><p class="dim">Resimli, adım adım.</p><div class="row"><button class="btn" data-a="guide" data-v="ios:0">iPhone'a ekle</button><button class="btn" data-a="guide" data-v="android:0">Android'e ekle</button><button class="btn" data-a="guide" data-v="pc:0">Bilgisayara ekle</button><button class="btn" data-a="guide" data-v="moodle:0">Moodle'ı bağla</button></div></section>
<section class="card"><h2>Hesap ve cihazlar</h2><p class="dim sm">Başka cihazda "Kişisel kodum var" deyip bu kodu gir. Kod hesabının anahtarı: kimseyle paylaşma, bir yere not et.</p><div class="row"><button class="btn" data-a="showCode">Kişisel kodumu göster</button><button class="btn" data-a="logout">Çıkış yap</button><button class="btn red" data-a="delete">Hesabı sil</button></div></section>`;
  }
};
const mcs = () => [...new Set(S.me.events.filter(e => e.moodle && e.course && !e.sid).map(e => e.course))];
const ec = e => e.sid ? scol(e.sid) : { sinav: '#FF8A73', odev: '#7CC7FF', diger: '#7FE0B8' }[e.kind];
function evHtml(e) {
  const n = Math.round((Date.parse(e.date) - Date.parse(today())) / DAY), k = { sinav: 'Sınav', odev: 'Ödev', diger: 'Diğer' }[e.kind];
  return `<div class="ev ${e.done ? 'done' : ''}" style="--c:${ec(e)}"><div class="n">${n === 0 ? '<b style="font-size:1.15rem">Bugün</b>' : n === 1 ? '<b style="font-size:1.15rem">Yarın</b>' : `<b>${Math.abs(n)}</b><span class="dim sm">${n < 0 ? 'gün önce' : 'gün'}</span>`}</div><button class="lnk" data-a="evEdit" data-v="${e.id}"><b>${esc(e.title)}</b><div class="dim sm">${k}${e.sid ? ', ' + esc(sub(e.sid)?.name) : e.course ? ', ' + esc(e.course) : ''}${e.moodle ? ' · Moodle' : ''} · ${dstr(e.date, { day: 'numeric', month: 'short', weekday: 'short' })}${e.time ? ' ' + e.time : ''}</div></button><button class="btn sm" data-a="evDone" data-v="${e.id}">${e.done ? 'Geri al' : 'Bitti'}</button></div>`;
}
function doing(m) {
  const t = m.t, at = m.place ? ` · ${esc(m.place)}` : '';
  if (m.status) return (m.status.k === 'yemek' ? 'Yemekte' : 'Kahvede') + at;
  if (t.state === 'idle') return 'Işığı kapalı';
  if (!isF(t)) return 'Pomodoro molasında' + at;
  return (t.state === 'pause' ? 'Duraklattı' : 'Çalışıyor') + (m.subject ? ': ' + esc(m.subject) : '') + at;
}
function friend(m, v) {
  const me = m.id === S.me.id, lv = isF(m.t) && m.t.state === 'run', w = wins(m.week + live(m));
  return `<div class="fr" style="--c:${m.color}">${avSvg(m, stOf(m), 52, lv ? 'live' : '')}<div><b>${esc(m.name)}${me ? ' (sen)' : ''}</b><div class="dim sm">${doing(m)}</div></div><div class="t"><span data-live="${m.id}">${hm(v)}</span><div class="dim sm">${w} pencere</div></div>${me ? '' : `<div class="more">${m.breaks.map(b => `<div class="brk"><b>${clk(b.at)} ${b.kind}${b.place ? ', ' + esc(b.place) : ''}</b><div class="row"><button class="btn sm" aria-pressed="${b.mine === 'gel'}" data-a="brJoin" data-v="${b.id}" data-i="gel">Ben de</button><button class="btn sm" aria-pressed="${b.mine === 'yok'}" data-a="brJoin" data-v="${b.id}" data-i="yok">Başka zaman</button></div></div>`).join('')}${lv ? '' : `<button class="btn sm" data-a="call" data-v="${m.id}">Çağır</button>`}</div>`}</div>`;
}
const cvp = {};
/* çağrı 1 saat görünür; cevap verilen 5 dakika sonra gider; aynı kişiden yalnızca sonuncusu kalır */
function callsHtml(all) {
  const cs = S.groups.flatMap(g => g.calls.filter((c, i, a) => a.findIndex(x => x.uid === c.uid && x.target === c.target) === i).map(c => ({ ...c, g }))).filter(c => { if (now() - c.at > 36e5 || (all && c.g.id !== gid)) return false; const r = c.replies.some(r => r.id === S.me.id); return all ? !r || Date.now() - (cvp[c.id] || 0) < 5 * MIN : c.uid !== S.me.id && !r; });
  return cs.map(c => { const mine = c.uid === S.me.id, my = c.replies.find(r => r.id === S.me.id)?.ans, go = c.replies.filter(r => r.ans === 'gel').map(r => esc(r.name)), to = c.target && mine ? esc(c.g.members.find(m => m.id === c.target)?.name) : ''; return `<div class="call"><div class="ch">${mine ? '' : avSvg(c.g.members.find(m => m.id === c.uid) || { id: c.uid, color: '#C0AAFF' }, '', 44)}<div><b>${mine ? `${to || 'Herkesi'} çağırdın` : esc(c.name) + ' çalışmaya çağırıyor'}</b> <span class="dim sm">${clk(c.at)}</span>${c.text ? `<div>${esc(c.text)}</div>` : ''}<div class="dim sm">${[c.place && 'Yer: ' + esc(c.place), go.length && go.join(', ') + ' geliyor'].filter(Boolean).join(' · ')}</div></div></div>${mine ? '' : `${my ? `<div>${my === 'gel' ? 'Geliyorum' : 'Sonra'} dedin, ${esc(c.name)} görecek.</div>` : ''}<div class="row">${my === 'gel' ? S.me.timer.state === 'idle' ? '<button class="btn sm pri" data-a="start">Işığı yak</button>' : '' : `<button class="btn sm ${my ? '' : 'pri'}" data-a="reply" data-v="gel" data-i="${c.id}">Geliyorum</button>`}${my === 'sonra' ? '' : `<button class="btn sm" data-a="reply" data-v="sonra" data-i="${c.id}">${my ? 'Vazgeçtim, sonra' : 'Sonra'}</button>`}</div>`}</div>`; }).join('');
}
function badges(tot) {
  const m = S.me, f = k => m.flags.includes(k), P = new Set(m.places.map(p => p.place)), b = Math.max(bestStreak(), streak());
  return [['İlk Işık', 'İlk pencereni yak', wins(tot) >= 1], ['Gece Kuşu', 'Gece yarısından sonra çalış', f('night')], ['Sabahın Körü', 'Sabah 5 ile 8 arası başla', f('early')], ['Kampüs Turu', '5 farklı yerde çalış', P.size >= 5], ['Çatı Katı', "Çatı'da çalış", P.has('Çatı')], ['Kuzey-Güney Hattı', 'Hem kuzeyde hem güneyde çalış', P.has('Kütüphane') && (P.has('Güney Çarşı') || P.has('Güney Study'))], ['Maraton', 'Bir günde 4 saat çalış', m.best >= 14400], ['Sönmeyen Işık', '7 gün üst üste çalış', b >= 7], ['Deniz Feneri', '30 gün üst üste çalış', b >= 30], ['Yüz Pencere', '100 pencere yak', wins(tot) >= 100], ['Mola Arkadaşı', 'Birinin molasına katıl', f('mola')], ['Davetkâr', 'Çağrına biri gelsin', f('davet')]];
}
const IMZA = '<p class="imza"><i></i>ZFY tarafından geliştirildi</p>';
function render() {
  if (!S) return; $('#app').dataset.tab = tab; scene();
  document.querySelectorAll('nav button').forEach(b => { const o = b.dataset.v === tab; b.classList.toggle('on', o); o ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
  const p = $('#panel'), a = document.activeElement; if (tab === 'grup' && gv === 'sohbet' && p.dataset.t === tab && +$('#soh')?.dataset.g === gid && gid) { rozet(); return chatYukle(); } chL = ''; if (p.contains(a) && a.type === 'range' && p.dataset.t === tab) return;
  const key = p.contains(a) && a.dataset.a ? `[data-a="${a.dataset.a}"][data-v="${CSS.escape(a.dataset.v || '')}"]` : null, sc = p.scrollTop, same = p.dataset.t === tab;
  p.innerHTML = V[tab]() + IMZA; p.dataset.t = tab; if (same) { p.scrollTop = sc; if (key) p.querySelector(key)?.focus({ preventScroll: true }); } else { p.scrollTop = 0; scrollTo(0, 0); }
  rozet(); if (tab === 'grup' && gv === 'sohbet' && gid) chatYukle();
}
setInterval(drawClock, 250);
setInterval(() => { if (S && !document.hidden) { scene(); if (tab === 'grup') { const g = S.groups.find(g => g.id === gid), d = ls.get('rank') !== 'week'; g?.members.forEach(m => { const e = $(`[data-live="${m.id}"]`); if (e) e.textContent = hm((d ? m.today : m.week) + live(m)); }); } } }, 20000);

/* guides */
const IOS = /iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1), DEV = IOS ? 'ios' : /Android/.test(navigator.userAgent) ? 'android' : 'pc';
const alone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches; let inst = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); inst = e; }); addEventListener('appinstalled', () => { inst = null; if (S) render(); });
const SHR = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3m-4 4 4-4 4 4M7 11H5v10h14V11h-2"/></svg>';
const bar = (...x) => `<div class="pbar">${x.map(rowp).join('')}</div>`, menu = (...x) => `<div class="pmenu">${x.map(rowp).join('')}</div>`, rowp = t => `<span class="${t[0] === '*' ? 'hit' : ''} ${t.includes('.dev') ? 'ad' : ''}">${t.replace('*', '')}</span>`;
const ADR = location.host.split('.')[0] + '….dev', CODE = '<button type="button" class="btn sm" data-a="copyCode">Kişisel kodumu kopyala</button>';
const G = {
  ios: ['iPhone\'a ekle', [
    ['Safari\'de aç', 'Instagram ya da WhatsApp içinde açıldıysa önce Safari\'ye geç. Kişisel kodunu da şimdi kopyala, 5. adımda lazım olacak.', bar('‹', '*' + ADR, '•••'), CODE],
    ['Paylaş\'a dokun', 'Sağ alttaki üç noktaya, sonra Paylaş\'a dokun. Alt çubukta Paylaş simgesini görüyorsan doğrudan ona dokun.', menu('*' + SHR + ' Paylaş', 'Yer İmlerine Ekle') + bar('‹', ADR, '*•••')],
    ['Ana Ekrana Ekle\'yi seç', 'Açılan listeyi aşağı kaydır, ortalarda bir yerde.', menu('Kopyala', 'Okuma Listesine Ekle', '*Ana Ekrana Ekle')],
    ['Ekle\'ye bas', '"Web Uygulaması Olarak Aç" seçeneği çıkarsa açık kalsın, sonra sağ üstten Ekle de.', bar('İptal', 'Ana Ekrana Ekle', '*Ekle') + menu('Işık Açık', 'Web Uygulaması Olarak Aç ✓')],
    ['Ana ekrandan aç, kodunla gir', 'Safari\'yi kapat, yeni simgeye dokun. Uygulama seni tanımaz: "Kişisel kodum var" de ve kodunu yapıştır.', '<div class="papp"><img src="/icon.png" alt="" width="64" height="64">Işık Açık</div>', CODE],
    ['Bildirimleri aç', 'Yeni açtığın uygulamada Ayarlar\'a gir, Bildirimleri aç\'a bas ve izin ver.', menu('Ayarlar', '*Bildirimleri aç')]]],
  android: ['Android\'e ekle', [
    ['Chrome\'da aç', 'Instagram ya da WhatsApp içinde açıldıysa önce Chrome\'a geç. Sonra sağ üstteki üç noktaya dokun.', bar(ADR, '*⋮')],
    ['Ana ekrana ekle\'yi seç', 'Telefonuna göre "Uygulamayı yükle" de yazabilir.', menu('Yeni sekme', 'Geçmiş', '*Ana ekrana ekle')],
    ['Yükle\'ye bas', 'Birkaç saniye sonra simge ana ekrana ya da uygulamaların arasına gelir.', menu('Işık Açık', '*Yükle')],
    ['Bildirimleri aç', 'Uygulamayı yeni simgesinden aç. Ayarlar\'da Bildirimleri aç\'a bas ve izin ver.', menu('Ayarlar', '*Bildirimleri aç')]]],
  pc: ['Bilgisayara ekle', [
    ['Chrome ya da Edge\'de aç', 'Adres çubuğunun sağındaki yükleme simgesine tıkla. Göremezsen tarayıcının menüsünde "yükle" yazan seçeneği ara.', bar(ADR, '*⤓', '⋮')],
    ['Yükle\'ye tıkla', 'Işık Açık kendi penceresinde açılır, hesabın açık kalır.', menu('Uygulama yüklensin mi?', '*Yükle')],
    ['Bildirimleri aç', 'Ayarlar\'da Bildirimleri aç\'a bas ve izin ver.', menu('Ayarlar', '*Bildirimleri aç')]]],
  odakios: ['iPhone\'da odak modu', [
    ['Kestirme oluştur', 'Kestirmeler (Shortcuts) uygulamasını aç, + düğmesine bas ve kestirmenin adını tam olarak "Işık Açık" yap.', menu('Kestirmeler', '*+ Işık Açık')],
    ['Süreyi hesaplat', '"Tarihi Ayarla" (Adjust Date) işlemini ekle. Güncel Tarih\'e "Kestirme Girişi" (Shortcut Input) kadar dakika eklesin.', menu('Tarihi Ayarla / Adjust Date', '*Güncel Tarih + Kestirme Girişi dakika')],
    ['Rahatsız Etme\'yi açtır', '"Odak Ayarla" (Set Focus) işlemini ekle. Rahatsız Etme\'yi aç, bitişi "saat" seçip bir önceki adımın sonucunu koy.', menu('Odak Ayarla / Set Focus', '*Rahatsız Etme: Aç', 'Şu saate kadar: Ayarlanan Tarih')],
    ['Işık Açık\'a izin ver', 'Süre dolunca haber verebilmem için: iPhone Ayarları, Odak, Rahatsız Etme, Uygulamalar kısmına Işık Açık\'ı ekle.', menu('Odak', 'Rahatsız Etme', '*İzin ver: Işık Açık')],
    ['Buradan aç', 'Ayarlar\'daki "Telefonu da sessize al" seçeneğini aç. Işığı yakınca telefon bir kez izin sorabilir. Sonra üst köşeden uygulamaya dön.', menu('Odak modu', '*Telefonu da sessize al ✓')]]],
  odakand: ['Android\'de odak modu', [
    ['Rahatsız Etmeyin\'i aç', 'Android bunu web uygulamalarına bırakmıyor, elle açman gerekiyor. Ekranın üstünden aşağı kaydır ve Rahatsız Etmeyin\'e bas.', menu('Wi-Fi', '*Rahatsız Etmeyin', 'El feneri')],
    ['Süre ver', 'Üstüne basılı tut, süre ya da program seç. Böylece kendiliğinden kapanır.', menu('Süre', '*1 saat', 'Kapatana kadar')],
    ['Işık Açık\'a izin ver', 'Süre dolunca haber verebilmem için uygulama istisnalarına Işık Açık\'ı ekle. Listede yoksa Chrome\'u ekle.', menu('Uygulama istisnaları', '*Işık Açık')]]],
  moodle: ['Moodle\'ı bağla', [
    ['Moodle\'da Takvim\'i aç', 'Okulun Moodle\'ına gir ve Takvim (Calendar) sayfasını aç. Bilgisayarda yapması daha kolay.', menu('Kontrol paneli', '*Takvim / Calendar', 'Derslerim')],
    ['Dışa aktar\'a bas', 'Sayfanın en altında. Yalnızca "Import or export calendars" görüyorsan önce ona bas.', menu('*Takvimi dışa aktar / Export calendar')],
    ['Neyin geleceğini seç', 'Tüm etkinlikleri ve listedeki en geniş zaman aralığını seç.', menu('*Tüm etkinlikler / All events', 'Bu hafta / This week', '*Son ve sonraki 60 gün / Recent and next 60 days')],
    ['Adresi al ve kopyala', 'Dışa aktar\'a değil, "Takvim URL\'sini al"a bas. Çıkan uzun adresin tamamını kopyala.', bar('Dışa aktar / Export', '*URL\'yi al / Get calendar URL')],
    ['Buraya yapıştır', 'Adres sana özel, kimseyle paylaşma. Bağlanınca derslerini de tek seferde ekleyebilirsin.', bar('*https://moodle…'), '<button type="button" class="btn pri" data-a="feed">Yapıştırmaya geç</button>']]]
};
function guide(v) {
  const [k, n] = v.split(':'), i = +n, [h, st] = G[k], [t, x, pic, extra = ''] = st[i], d = $('#dlg'), last = i === st.length - 1, quick = !i && inst && k === DEV && k !== 'ios' ? '<button type="button" class="btn pri" data-a="install">Tek dokunuşla yükle</button>' : '';
  d.innerHTML = `<form method="dialog"><div class="row sb"><span class="dim">${h}</span><span class="dim">${i + 1} / ${st.length}</span></div><div class="pic" aria-hidden="true">${pic}</div><div class="gt"><h2 tabindex="-1">${t}</h2><p>${x}</p></div>${extra || quick ? `<div>${extra}${quick}</div>` : ''}<div class="row sb">${i ? `<button type="button" class="btn" data-a="guide" data-v="${k}:${i - 1}">Geri</button>` : '<button class="btn">Kapat</button>'}${last ? '<button class="btn pri">Tamam</button>' : `<button type="button" class="btn pri" data-a="guide" data-v="${k}:${i + 1}">İleri</button>`}</div></form>`;
  d.querySelector('form').onsubmit = null; if (!d.open) d.showModal(); d.querySelector('h2').focus();
}
function setupHtml() {
  if (ls.get('setup') === 'off') return '';
  const L = [[!!S.me.settings.av, 'Avatarını yap', 'data-a="avatar"'], [alone(), DEV === 'pc' ? 'Bilgisayarına ekle' : 'Ana ekranına ekle', `data-a="guide" data-v="${DEV}:0"`], [pushS, 'Bildirimleri aç', canPush ? 'data-a="pushOn"' : `data-a="guide" data-v="${DEV}:0"`], [!!S.me.feed, "Moodle'ı bağla", 'data-a="guide" data-v="moodle:0"']];
  if (L.every(x => x[0])) return '';
  return `<section class="card"><div class="row sb"><h2>Kurulumu tamamla</h2><button class="btn sm" data-a="setupOff">Gizle</button></div>${L.map(([ok, n, a]) => `<div class="row sb"><span class="${ok ? 'dim' : ''}"><i class="dot" style="--c:${ok ? 'var(--mint)' : 'var(--line)'}"></i> ${n}</span>${ok ? '<span class="dim sm">Tamam</span>' : `<button class="btn sm" ${a}>Göster</button>`}</div>`).join('')}</section>`;
}

/* forms */
function form(title, body, ok, cb, extra = '') {
  const d = $('#dlg'); d.innerHTML = `<form method="dialog"><h2>${title}</h2>${body}<div class="row sb"><div>${extra}</div><div class="row"><button type="button" class="btn" data-a="close">Vazgeç</button><button class="btn pri">${ok}</button></div></div></form>`;
  d.querySelector('form').onsubmit = async e => { e.preventDefault(); if (busy) return; busy = true; const v = Object.fromEntries(new FormData(e.target)); let r; try { r = await cb(v); } finally { busy = false; } if (r !== null) d.close(); };
  if (!d.open) d.showModal();
}
const fI = (n, l, a = '') => `<label class="f">${l}<input name="${n}" ${a}></label>`;
const fC = c => `<fieldset style="border:0;padding:0"><legend class="dim sm" style="margin-bottom:6px">Pencere rengi</legend><div class="cols">${COLORS.map((x, i) => `<label><input type="radio" name="color" value="${x}" ${x === c ? 'checked' : ''} aria-label="Renk ${i + 1}"><span style="--c:${x}"></span></label>`).join('')}</div></fieldset>`;
const fP = v => `<div class="f cb"><label for="yer">Yer (isteğe bağlı)</label><div class="cbw"><input id="yer" name="place" maxlength="30" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="yerl" value="${esc(v || '')}" placeholder="Seç ya da yaz"><button type="button" data-a="cbAc" aria-label="Yerleri göster" tabindex="-1"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></button></div><div class="cbl" id="yerl" role="listbox" hidden></div></div>`;
function cbList(all) {
  const i = $('#yer'), l = $('#yerl'), lo = x => x.toLocaleLowerCase('tr'), P = [...new Set([...PLACES, ...S.me.settings.places])].filter(p => all || lo(p).includes(lo(i.value.trim()))), op = P.length > 0 && !(P.length === 1 && P[0] === i.value);
  l.innerHTML = P.map(p => `<button type="button" role="option" tabindex="-1" aria-selected="${p === i.value}" data-a="cbSec" data-v="${esc(p)}">${esc(p)}</button>`).join(''); l.hidden = !op; i.setAttribute('aria-expanded', op); if (op) l.scrollIntoView({ block: 'nearest' });
}
const cbKapa = () => { $('#yerl').hidden = true; $('#yer').setAttribute('aria-expanded', 'false'); };
function subForm(s) { form(s ? 'Dersi düzenle' : 'Ders ekle', fI('name', 'Dersin adı', `required maxlength="30" value="${esc(s?.name || '')}" placeholder="Örn. Olasılık"`) + fC(s?.color || COLORS[S.me.subjects.length % 6]), 'Kaydet', v => api('sub.save', { ...v, id: s?.id }), s ? `<button type="button" class="btn red" data-a="subDel" data-v="${s.id}">Sil</button>` : ''); }
function evForm(e) { const ro = e.moodle ? 'readonly' : ''; form(e.id ? 'Düzenle' : 'Takvime ekle', (e.moodle ? '<p class="dim sm">Başlık ve tarih Moodle\'dan geliyor. Türünü ve dersini değiştirebilirsin.</p>' : '') + fI('title', 'Başlık', `${ro} required maxlength="80" value="${esc(e.title || '')}" placeholder="Örn. 1. vize"`) + `<div class="g2"><label class="f">Tür<select name="kind">${[['sinav', 'Sınav'], ['odev', 'Ödev'], ['diger', 'Diğer']].map(k => `<option value="${k[0]}" ${e.kind === k[0] ? 'selected' : ''}>${k[1]}</option>`).join('')}</select></label><label class="f">Ders<select name="sid"><option value="">Seçme</option>${S.me.subjects.filter(s => !s.arch || s.id === e.sid).map(s => `<option value="${s.id}" ${e.sid === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>${fI('date', 'Tarih', `${ro} type="date" required value="${e.date || today()}"`)}${fI('time', 'Saat (isteğe bağlı)', `${ro} type="time" value="${e.time || ''}"`)}</div>`, 'Kaydet', v => api('ev.save', { ...v, id: e.id }), e.id ? `<button type="button" class="btn red" data-a="evDel" data-v="${e.id}">Sil</button>` : ''); }
const A = {
  cbAc() { if ($('#yerl').hidden) cbList(true); else cbKapa(); }, cbSec(v) { $('#yer').value = v; cbKapa(); },
  start() { api('start').then(dnd); }, again(v) { const { sid, place, mode } = S.me.recent[v]; api('again', { sid, place, mode }).then(r => { if (r) { scrollTo({ top: 0, behavior: 'smooth' }); dnd(r); } }); },
  avatar() { if (!AV.ST) return toast('Avatarlar birazdan burada.'); bA = { ...avOf(S.me) }; bT = 't'; bS = ''; builder(); }, avTab(v) { bT = v; builder(); }, avSet(v) { bA = { ...bA, [bT]: bT === 't' ? v : +v }; bS = ''; builder(); }, avMix() { bA = AV.rnd(); builder(); }, avSleep() { bS = bS ? '' : 'uyku'; builder(); },
  rep(v) { const [k, o] = v.split(':'); openRep(k, +o); },
  async repShare() { const r = rep, t = `${RK[r.kind][1]} raporum (${rname(r)}): ${hm(r.secs)} çalıştım, ${wins(r.secs)} pencere yaktım.`; try { if (navigator.share) await navigator.share({ text: t, url: location.origin }); else { await navigator.clipboard.writeText(t + ' ' + location.origin); toast('Kopyalandı.'); } } catch { } }, pause() { api('pause'); }, resume() { api('resume').then(dnd); }, phase(v) { api('phase', { v }); }, mode(v) { api('mode', { v }); },
  finish() { const s = el(S.me.timer) / 1000; api('finish').then(r => r && toast(s >= 60 ? hm(s) + ' kaydedildi.' : '1 dakikadan kısa süreler kaydedilmiyor.')); },
  cancel() { form('Bu süre silinsin mi?', '<p class="dim">İptal edersen bu çalışma kaydedilmez. Kaydetmek için "Bitir"i kullan.</p>', 'Kaydetmeden iptal et', () => api('cancel')); },
  subject(v) { api('subject', { v: S.me.timer.sid === +v ? null : +v }); }, place(v) { api('place', { v: S.me.timer.place === v ? '' : v }); }, unplace(v) { api('unplace', { v }); },
  subNew() { subForm(); }, subEdit(v) { subForm(sub(+v)); }, async subDel(v) { if (await api('sub.del', { id: v })) $('#dlg').close(); },
  placeNew() { form('Neredesin?', fI('v', 'Yer', 'required maxlength="30" placeholder="Örn. Bebek sahil"'), 'Ekle', v => api('place', { ...v, custom: true })); },
  status(v) { api('status', { v: S.me.status?.k === v ? null : v }); },
  brNew() { const d = clk(now() + 60 * MIN); form('Mola saati planla', `<div class="g2"><label class="f">Tür<select name="kind"><option value="kahve">Kahve</option><option value="yemek">Yemek</option></select></label>${fI('time', 'Saat', `type="time" required value="${d}"`)}</div>${fP(S.me.timer.place)}<p class="dim sm">Gruptaki arkadaşlarına bildirim gider. Saati gelince sana ve gelenlere hatırlatırım.</p>`, 'Planla', v => api('br.add', v)); },
  brDel(v) { api('br.del', { id: v }); }, brJoin(v, e) { const n = e.dataset.i, o = e.getAttribute('aria-pressed') === 'true'; api('br.join', { id: v, v: n }).then(r => r && toast(o ? 'Cevabını geri aldım.' : n === 'gel' ? 'Geleceğini haber verdim.' : 'Gelemeyeceğini haber verdim.')); },
  gNew() { form('Grup kur', fI('name', 'Grubun adı', 'required maxlength="30" placeholder="Örn. Vize tayfası"'), 'Kur', async v => { const r = await api('g.new', v); if (r) { gid = Math.max(...r.state.groups.map(g => g.id)); render(); } return r; }); },
  gJoin() { form('Gruba katıl', fI('code', 'Grup kodu', 'required maxlength="8" autocapitalize="characters" autocomplete="off"'), 'Katıl', v => api('g.join', v)); },
  gName() { const g = S.groups.find(g => g.id === gid); form('Grubun adını değiştir', fI('name', 'Grubun adı', `required maxlength="30" value="${esc(g.name)}"`), 'Kaydet', v => api('g.name', { ...v, gid })); },
  gDel() { const g = S.groups.find(g => g.id === gid), n = g.members.length - 1; form(`${esc(g.name)} silinsin mi?`, `<p class="dim">${n ? `Gruptaki ${n} kişi de çıkar, kod` : 'Grup kodu'} bir daha çalışmaz. Kimsenin çalışma kaydı silinmez. Geri alınamaz.</p>`, 'Grubu sil', async () => { const r = await api('g.del', { gid }); if (r) toast('Grup silindi.'); return r; }); },
  gLeave() { form('Gruptan ayrıl?', '<p class="dim">Kendi kayıtların silinmez. Kodla tekrar katılabilirsin.</p>', 'Ayrıl', () => api('g.leave', { gid })); },
  gid(v) { gid = +v; ls.set('gid', gid); render(); }, gv(v) { gv = v; $('#panel').dataset.t = ''; render(); }, msgDel(v) { form('Mesaj silinsin mi?', '<p class="dim">Gruptaki herkesten silinir.</p>', 'Sil', () => api('msg.del', { gid, id: v }).then(chatAl)); }, rank(v) { ls.set('rank', v); render(); },
  async invite() { const g = S.groups.find(g => g.id === gid), url = location.origin + '/#g=' + g.code, text = `Birlikte ders çalışalım! Grup kodu: ${g.code}`; try { if (navigator.share) await navigator.share({ text, url }); else { await navigator.clipboard.writeText(text + ' ' + url); toast('Davet kopyalandı.'); } } catch (e) { if (e.name !== 'AbortError') toast('Kopyalanamadı. Kodu elle gönder: ' + g.code); } },
  call(v) { const g = S.groups.find(g => g.id === gid), m = g.members.find(m => m.id === +v); form(m ? `${esc(m.name)} çalışmaya gelsin` : 'Herkesi çalışmaya çağır', fI('text', 'Mesaj (isteğe bağlı)', 'maxlength="120" placeholder="Örn. 2 saat çalışıp kahveye çıkalım"') + fP(S.me.timer.place), 'Çağır', async x => { const r = await api('call', { ...x, gid, to: m?.id }); if (r) toast('Çağrın gitti.'); return r; }); },
  reply(v, e) { cvp[e.dataset.i] = Date.now(); setTimeout(render, 5 * MIN + 500); api('reply', { id: e.dataset.i, v }).then(r => r && toast(v === 'gel' ? 'Geleceğini haber verdim.' : 'Sonra geleceğini haber verdim.')); },
  mon(v) { const [y, m] = month.split('-').map(Number), d = new Date(Date.UTC(y, m - 1 + +v, 1)); month = d.toISOString().slice(0, 7); render(); },
  evNew(v) { evForm({ date: v, kind: 'sinav', sid: S.me.timer.sid }); }, evEdit(v) { evForm(S.me.events.find(e => e.id === +v)); }, evDone(v) { api('ev.done', { id: v }); }, async evDel(v) { if (await api('ev.del', { id: v })) $('#dlg').close(); },
  feed() { form("Moodle'ı bağla", '<p class="dim">Moodle\'dan aldığın takvim adresini yapıştır.</p><div><button type="button" class="btn sm" data-a="guide" data-v="moodle:0">Adresi nasıl alırım?</button></div>' + fI('url', 'Takvim adresi', 'required type="url" autocomplete="off" placeholder="https://moodle..."') + '<p class="dim sm">Bu adres sana özel: bilen takvimini görebilir. Sunucuda saklanır, arkadaşlarına gösterilmez. Moodle şifren istenmez.</p>', 'Bağla', async v => { const r = await api('feed.set', v); if (r) toast(r.state.me.events.filter(e => e.moodle).length + ' tarih geldi.'); if (r) setTimeout(A.subMoodle, 300); return r; }); },
  subMoodle() { const l = mcs(); if (l.length) form("Moodle'daki derslerin", l.map((c, i) => `<label class="sw"><span>${esc(c)}</span><input type="checkbox" name="c${i}" value="${esc(c)}" checked></label>`).join('') + '<p class="dim sm">Adlarını ve renklerini sonra Ayarlar\'dan değiştirebilirsin, ödevler bağlı kalır.</p>', 'Ekle', async v => { const r = await api('sub.moodle', { list: Object.values(v) }); if (r) toast('Dersler eklendi.'); return r; }); },
  guide, setupOff() { ls.set('setup', 'off'); render(); toast("Rehberler Ayarlar'da duruyor."); }, async install() { const e = inst; inst = null; $('#dlg').close(); if (e) await e.prompt(); }, copyCode() { navigator.clipboard.writeText(token).then(() => toast('Kodun kopyalandı.'), () => toast("Kopyalanamadı. Ayarlar'da kodunu görebilirsin.")); },
  feedSync() { api('feed.sync').then(r => r && toast('Güncel.')); }, feedOff() { form("Moodle'ı kaldır?", '<p class="dim">Moodle\'dan gelen tarihler takviminden silinir. Kendi eklediklerin kalır.</p>', 'Kaldır', () => api('feed.off')); },
  dur() { const s = S.me.settings, n = (k, l, a, b) => fI(k, l, `type="number" inputmode="numeric" required min="${a}" max="${b}" value="${s[k]}"`); form('Süreler', `<div class="row">${[[25, 5, 15], [50, 10, 30], [90, 20, 30]].map(p => `<button type="button" class="chip" data-a="preset" data-v="${p}">${p[0]} / ${p[1]}</button>`).join('')}</div><div class="g2">${n('focus', 'Odak (dk)', 1, 180)}${n('short', 'Kısa mola (dk)', 1, 60)}${n('long', 'Uzun mola (dk)', 1, 120)}${n('every', 'Kaç turda bir uzun?', 2, 10)}${n('goal', 'Günlük hedef (dk)', 10, 960)}</div>`, 'Kaydet', v => api('settings', { v })); },
  preset(v) { const [a, b, c] = v.split(','), f = $('#dlg form'); f.focus.value = a; f.elements.focus.value = a; f.elements.short.value = b; f.elements.long.value = c; },
  cd() { form('Geri sayım', fI('v', 'Dakika', `type="number" inputmode="numeric" required min="1" max="600" value="${S.me.timer.cd || 30}"`), 'Ayarla', v => api('cd', v)); },
  profile() { form('Takma adın ve rengin', fI('name', 'Takma ad', `required maxlength="20" value="${esc(S.me.name)}"`) + fC(S.me.color), 'Kaydet', v => api('settings', { v })); },
  showCode() { form('Kişisel kodun', `<p class="code" style="user-select:all">${token.match(/.{4}/g).join('-')}</p><p class="dim sm">Bu kodu bilen hesabına girebilir.</p>`, 'Kopyala', () => navigator.clipboard.writeText(token).then(() => toast('Kopyalandı.'), () => { toast('Kopyalanamadı, elle yaz.'); return null; })); },
  logout() { form('Çıkış yap', '<p class="dim">Tekrar girmek için kişisel koduna ihtiyacın var. Not ettin mi?</p>', 'Çıkış yap', async () => { const s = await curSub(); if (s) { await api('push.off', { endpoint: s.endpoint }, true); await s.unsubscribe(); } logout(); }); },
  delete() { form('Hesabı sil?', '<p class="dim">Tüm çalışma kayıtların, takvimin ve rozetlerin kalıcı olarak silinir. Geri alınamaz.</p>', 'Kalıcı olarak sil', async () => { const r = await api('delete'); if (r) logout(); return r; }); },
  snd(v) { toggle(v); render(); }, tab(v) { tab = v; render(); }, close() { $('#dlg').close(); }, pushOn, async pushOff() { const s = await curSub(); if (s) { await s.unsubscribe(); pushS = false; await api('push.off', { endpoint: s.endpoint }); } }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) A[b.dataset.a]?.(b.dataset.v, b); });
document.addEventListener('submit', async e => { if (e.target.id !== 'chf') return; e.preventDefault(); const i = e.target.text, v = i.value.trim(); if (!v) return; i.value = ''; i.focus(); chL = ''; if (!chatAl(await api('msg', { gid, text: v })) && !i.value) i.value = v; });
document.addEventListener('focusin', e => { if (e.target.id === 'yer') { cbList(true); e.target.select(); } });
document.addEventListener('focusout', e => { if (e.target.id === 'yer' && !e.relatedTarget?.closest('.cb')) cbKapa(); });
document.addEventListener('mousedown', e => { if (e.target.closest('.cbl,.cbw button')) e.preventDefault(); });
document.addEventListener('keydown', e => {
  if (e.target.id !== 'yer') return; const l = $('#yerl'), B = [...l.children], i = B.findIndex(b => b.classList.contains('on'));
  if (e.key === 'Escape' && !l.hidden) { e.preventDefault(); e.stopPropagation(); cbKapa(); }
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (l.hidden) return cbList(true); const n = (i + (e.key === 'ArrowDown' ? 1 : i < 0 ? 0 : -1) + B.length) % B.length; B[i]?.classList.remove('on'); B[n].classList.add('on'); B[n].scrollIntoView({ block: 'nearest' }); }
  else if (e.key === 'Enter' && !l.hidden && i >= 0) { e.preventDefault(); A.cbSec(B[i].dataset.v); }
});
document.addEventListener('change', e => { if (e.target.id === 'sakin') { ls.set('sakin', e.target.checked ? '1' : null); calm(); } if (e.target.id === 'dnd') ls.set('dnd', e.target.checked ? '1' : null); const k = e.target.dataset.set; if (k) api('settings', { v: { [k]: e.target.checked } }); });
document.addEventListener('input', e => { if (e.target.id === 'yer') cbList(); const k = e.target.dataset.vol; if (k) { ls.set('vol-' + k, e.target.value); if (mix[k]) mix[k].g.gain.value = (e.target.value / 100) ** 2; } });

/* push */
let pushS = false; const canPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const curSub = async () => canPush ? (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() : null;
const sj = s => { const j = s.toJSON(); return { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }; };
async function syncPush() { try { const s = await curSub(); pushS = !!s; if (s) await api('push.on', { sub: sj(s) }, true); else render(); } catch { } }
function pushHtml() {
  if (!canPush) return IOS ? '<p class="dim">iPhone\'da bildirimler yalnızca ana ekrana eklenen uygulamada çalışır.</p><div><button class="btn pri" data-a="guide" data-v="ios:0">Nasıl eklerim?</button></div>' : '<p class="dim">Bu tarayıcı bildirimleri desteklemiyor. Chrome, Edge veya Firefox dene.</p>';
  if (Notification.permission === 'denied') return '<p class="dim">Bildirimler tarayıcıda engellenmiş. Adres çubuğundaki site ayarlarından izin ver.</p>';
  return pushS ? '<div class="row sb"><span>Bu cihazda açık</span><button class="btn sm" data-a="pushOff">Kapat</button></div>' : '<p class="dim">Süre dolunca, arkadaşın çağırınca ve sınavdan bir gün önce haber vereyim.</p><div><button class="btn pri" data-a="pushOn">Bildirimleri aç</button></div>';
}
async function pushOn() {
  try {
    if (await Notification.requestPermission() !== 'granted') return render();
    const r = await navigator.serviceWorker.ready, k = Uint8Array.from(atob(S.vapid.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    const s = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k }); pushS = true; if (!await api('push.on', { sub: sj(s), hello: true })) { pushS = false; render(); }
  } catch { toast('Bildirim açılamadı. Tarayıcı ayarlarını kontrol et.'); }
}
if ('serviceWorker' in navigator) { navigator.serviceWorker.register('/sw.js').catch(() => { }); navigator.serviceWorker.addEventListener('message', e => { goTab(e.data?.tab); refresh(); }); }

function goTab(v) { const [t, k] = String(v).split('.'); if (V[t]) { tab = t; if (t === 'grup' && S?.groups.some(g => g.id === +k)) { gid = +k; gv = 'sohbet'; $('#panel').dataset.t = ''; } if (S) render(); } if (S && RK[k]) openRep(k, -1); }

/* iPhone: Kestirmeler ile Rahatsız Etme */
function dnd(r) { const t = r?.state?.me.timer; if (!t || !IOS || !ls.get('dnd') || !isF(t) || t.state !== 'run') return; location.href = 'shortcuts://run-shortcut?name=' + encodeURIComponent('Işık Açık') + '&input=text&text=' + (t.mode === 'sw' ? 60 : Math.max(1, Math.ceil((t.dur - el(t)) / MIN))); }

/* sound */
const SND = { yagmur: 'Yağmur', dalga: 'Dalgalar', somine: 'Şömine', kafe: 'Kafe uğultusu', kahve: 'Kahverengi gürültü', beyaz: 'Beyaz gürültü' }, mix = {}; let ac;
const vol = k => ls.get('vol-' + k) ?? 50;
function gen(k) {
  const R = ac.sampleRate, N = R * (k === 'kafe' ? 14 : 10), F = R / 2, L = N + F, x = new Float32Array(L), w = () => Math.random() * 2 - 1; let b = 0, l1 = 0, l2 = 0;
  const brown = () => (b = (b + .02 * w()) / 1.02) * 3.5;
  if (k === 'beyaz') for (let i = 0; i < L; i++) x[i] = w() * .25;
  if (k === 'kahve') for (let i = 0; i < L; i++) x[i] = brown() * .8;
  if (k === 'dalga') for (let i = 0; i < L; i++) { const e = .5 - .5 * Math.cos(2 * Math.PI * i / R / 5); l1 += .12 * (w() - l1); x[i] = (brown() * .5 + l1 * .9 * e) * (.2 + .8 * e * e); }
  if (k === 'yagmur') { for (let i = 0; i < L; i++) { const n = w(); l1 += .35 * (n - l1); l2 += .04 * (l1 - l2); x[i] = (l1 - l2) * .28; } for (let j = 0; j < 260; j++) { const s = Math.random() * (L - 900) | 0, f = 900 + Math.random() * 2600, a = Math.random() * .12; for (let i = 0; i < 900; i++) x[s + i] += a * Math.exp(-i / 160) * Math.sin(2 * Math.PI * f * i / R); } }
  if (k === 'somine') { for (let i = 0; i < L; i++) x[i] = brown() * .3; for (let j = 0; j < 90; j++) { const s = Math.random() * (L - 700) | 0, a = Math.random() ** 3 * .8, d = 20 + Math.random() * 120; for (let i = 0; i < 700; i++) x[s + i] += a * Math.exp(-i / d) * w(); } }
  if (k === 'kafe') {
    for (let v = 0; v < 9; v++) { const f0 = 95 + Math.random() * 130; let ph = 0, a = 0, ta = 0, f = f0, F1 = 500, y1 = 0, y2 = 0, nx = 0; for (let i = 0; i < L; i++) { if (i >= nx) { nx = i + R * (.08 + Math.random() * .2); ta = Math.random() < .3 ? 0 : .3 + Math.random() * .7; f = f0 * (.85 + Math.random() * .35); F1 = 300 + Math.random() * 900; } a += (ta - a) * .0006; ph = (ph + f / R) % 1; const r = .985, c = 2 * r * Math.cos(2 * Math.PI * F1 / R), y = (ph - .5) * .02 + c * y1 - r * r * y2; y2 = y1; y1 = y; x[i] += y * a * .11; } }
    for (let i = 0; i < L; i++) { l1 += .16 * (x[i] - l1); x[i] = l1 + brown() * .12; }
    for (let j = 0; j < 7; j++) { const s = Math.random() * (L - R / 3) | 0, f = 2200 + Math.random() * 1800; for (let i = 0; i < R / 3; i++) x[s + i] += .025 * Math.exp(-i / (R * .04)) * (Math.sin(2 * Math.PI * f * i / R) + .5 * Math.sin(2 * Math.PI * f * 2.7 * i / R)); }
  }
  const o = ac.createBuffer(1, N, R), d = o.getChannelData(0); for (let i = 0; i < N; i++) d[i] = i < F ? x[i] * Math.sqrt(i / F) + x[N + i] * Math.sqrt(1 - i / F) : x[i]; return o;
}
function audio() { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume(); return ac; }
function toggle(k) { audio(); let m = mix[k]; if (m?.on) { m.s.stop(); m.on = false; return; } m ||= mix[k] = { b: gen(k), g: ac.createGain() }; m.g.connect(ac.destination); m.g.gain.value = (vol(k) / 100) ** 2; m.s = ac.createBufferSource(); m.s.buffer = m.b; m.s.loop = true; m.s.connect(m.g); m.s.start(); m.on = true; }
function chime() { if (!ac) return; audio();[660, 880, 1320].forEach((f, i) => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * .22; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.25, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + 1.1); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 1.2); }); }
addEventListener('pointerdown', () => { try { audio(); } catch { } }, { once: true });

/* start */
const hash = new URLSearchParams(location.hash.slice(1)), gcode = hash.get('g'); const ht = hash.get('t') || ''; if (V[ht.split('.')[0]]) tab = ht.split('.')[0];
function hello(login) {
  $('#hi').hidden = false; $('#hi').innerHTML = `<form><div><h1>Işık Açık</h1><p class="dim">Çalıştıkça pencerelerin yanar, arkadaşların görür.</p></div>${login ? fI('tok', 'Kişisel kodun', 'required autocomplete="off" autocapitalize="characters" placeholder="XXXX-XXXX-XXXX"') : fI('name', 'Takma adın', 'required maxlength="20" autocomplete="nickname"') + fC(COLORS[Math.random() * 6 | 0]) + fI('code', 'Grup kodu (varsa)', `maxlength="8" autocomplete="off" autocapitalize="characters" value="${esc(gcode || '')}"`)}<button class="big">${login ? 'Giriş yap' : 'Başla'}</button><button type="button" class="btn" id="alt">${login ? 'Yeni hesap aç' : 'Kişisel kodum var'}</button>${IMZA}</form>`;
  $('#alt').onclick = () => hello(!login);
  $('#hi form').onsubmit = async e => { e.preventDefault(); if (busy) return; busy = true; const v = Object.fromEntries(new FormData(e.target)); if (login) { token = v.tok.toUpperCase().replace(/[^A-Z0-9]/g, ''); const r = await api('state'); if (r) ls.set('tok', token); else token = null; } else await api('register', v); busy = false; if (S) { history.replaceState(null, '', '/'); } };
}
let sky = ''; for (let i = 0; i < 70; i++) { const r = n => (Math.sin(i * n) * 43758.5 % 1 + 1) % 1; sky += `<circle cx="${(r(12.9) * 100).toFixed(1)}%" cy="${(r(78.2) * 60).toFixed(1)}%" r="${(r(3.7) * 1.1 + .5).toFixed(1)}" fill="#FBF5E9" opacity="${(r(5.3) * .5 + .2).toFixed(2)}"/>`; } $('#sky').innerHTML = sky;
if (token) api('state', {}, true).then(async r => { if (S) { if (gcode && !S.groups.some(g => g.code === gcode)) { await api('g.join', { code: gcode }); tab = 'grup'; render(); } history.replaceState(null, '', '/'); if (ht.includes('.')) goTab(ht); } else if (navigator.onLine === false || !r) { $('#hi').hidden = false; $('#hi').innerHTML = '<form><h1>Bağlanamadım</h1><p class="dim">İnternetini kontrol edip tekrar dene.</p><button class="big">Tekrar dene</button><button type="button" class="btn" id="alt">Başka hesapla gir</button></form>'; $('#hi form').onsubmit = e => { e.preventDefault(); location.reload(); }; $('#alt').onclick = () => { token = null; hello(true); }; } }); else hello(alone());
