import { DurableObject } from 'cloudflare:workers';
import HTML from '../dist/index.gen.html';
import SW from './sw.js.txt';
import ICON from '../dist/icon.b64.txt';

const MIN = 60000, HOUR = 3600000, DAY = 86400000, TZ = 3 * HOUR;
const dayOf = ms => new Date(ms + TZ).toISOString().slice(0, 10);
const weekStart = ms => { const d = new Date(ms + TZ), w = (d.getUTCDay() + 6) % 7; return dayOf(ms - w * DAY); };
const te = new TextEncoder();
const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const AB = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const rnd = n => { let s = ''; while (s.length < n) for (const b of crypto.getRandomValues(new Uint8Array(n * 2))) if (b < 248 && s.length < n) s += AB[b % 31]; return s; };
const sha = async s => b64u(await crypto.subtle.digest('SHA-256', te.encode(s)));
const norm = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const txt = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const int = (v, a, b, d) => { v = Math.round(+v); return v >= a && v <= b ? v : d; };
const COLORS = ['#FFC65C', '#FF8A73', '#FF9ECF', '#7FE0B8', '#7CC7FF', '#C0AAFF'];
const col = c => COLORS.includes(c) ? c : COLORS[0];
const DEF = { focus: 25, short: 5, long: 15, every: 4, autoBreak: true, autoFocus: false, goal: 120, showPlace: true, showSubject: true, calls: true, reports: true, compare: true, quiet: false, chat: true, places: [] };
const PETS = 'panda kaplan aslan fil tilki ayi koala tembel penguen fok suaygiri maymun zurafa zebra alpaka geyik kirpi tavsan yabantavsani sincap fare kedi turuncukedi kopek corgi hamster ginepig civciv mavibaykus kelebek ari salyangoz kurbaga kaplumbaga ordek domuz inek koyun at tavuk baykus rakun kizilpanda ornitorenk mors kutupayisi beyazayi balik ahtapot balina kopekbaligi mordenizanasi denizanasi yildiz yunus ay bulut gokkusagi kek kalp'.split(' '), REP = { week: 'Haftalık', month: 'Aylık', term: 'Dönem', year: 'Yıllık' };
const plus = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10), hms = s => { const m = Math.floor(s / 60), h = Math.floor(m / 60); return h ? `${h} sa${m % 60 ? ' ' + m % 60 + ' dk' : ''}` : m + ' dk'; };
const termOf = d => { const y = +d.slice(0, 4), m = d.slice(5); return m >= '09-15' ? [`${y}-09-15`, `${y + 1}-01-31`] : m <= '01-31' ? [`${y - 1}-09-15`, `${y}-01-31`] : m <= '06-30' ? [`${y}-02-01`, `${y}-06-30`] : [`${y}-07-01`, `${y}-09-14`]; };
const range = (kind, off) => {
  const d = dayOf(Date.now());
  if (kind === 'week') { const a = plus(weekStart(Date.now()), off * 7); return [a, plus(a, 6)]; }
  if (kind === 'month') { const y = +d.slice(0, 4), m = +d.slice(5, 7) - 1 + off, f = x => new Date(Date.UTC(y, x, 1)).toISOString().slice(0, 10); return [f(m), plus(f(m + 1), -1)]; }
  if (kind === 'year') { const y = +d.slice(0, 4) + off; return [`${y}-01-01`, `${y}-12-31`]; }
  let t = termOf(d); for (let i = off; i < 0; i++) t = termOf(plus(t[0], -1)); return t;
};
const nextRep = ms => { for (let d = dayOf(ms); ; d = plus(d, 1)) { const t = Date.parse(d + 'T10:00:00+03:00'); if (t > ms && (new Date(d).getUTCDay() === 1 || /-01$|09-15$/.test(d))) return t; } };
class Err extends Error { }
const fail = m => { throw new Err(m); };

const hkdf = async (salt, ikm, info, len) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), len * 8));
async function encryptPush(p256dh, auth, payload) {
  const ua = unb64(p256dh), curve = { name: 'ECDH', namedCurve: 'P-256' };
  const eph = await crypto.subtle.generateKey(curve, true, ['deriveBits']);
  const as = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', ua, curve, false, []) }, eph.privateKey, 256));
  const ikm = await hkdf(unb64(auth), secret, cat(te.encode('WebPush: info\0'), ua, as), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16);
  const iv = await hkdf(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']), cat(te.encode(payload), new Uint8Array([2]))));
  return cat(salt, new Uint8Array([0, 0, 16, 0, 65]), as, ct);
}
const remOf = date => { const r = Date.parse(date + 'T19:00:00+03:00') - DAY; return r > Date.now() ? r : null; };
const feedUrl = (raw, test) => {
  let u; try { u = new URL(String(raw).trim().replace(/^webcal:/i, 'https:')); } catch { fail('Bu bir bağlantı gibi görünmüyor.'); }
  if (!test && (u.protocol !== 'https:' || u.port || !/\.edu\.tr$/.test(u.hostname))) fail('Yalnızca .edu.tr ile biten okul Moodle bağlantıları ekleniyor.');
  if (!/\/calendar\/export_execute\.php$/.test(u.pathname)) fail('Bu, Moodle takvim bağlantısı değil. "Takvim URL\'sini al" ile çıkan adresi yapıştır.');
  return u.href;
};
function parseIcs(ics) {
  const un = s => s.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1'), out = [];
  for (const blk of ics.replace(/\r?\n[ \t]/g, '').split('BEGIN:VEVENT').slice(1, 501)) {
    const g = k => blk.split('END:VEVENT')[0].match(new RegExp(`^${k}((?:;[^:\\r\\n]*)?):(.*)$`, 'm')), d = g('DTSTART')?.[2].trim().match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)(Z?))?$/), uid = txt(g('UID')?.[2], 120);
    if (!d || !uid) continue;
    let date = `${d[1]}-${d[2]}-${d[3]}`, time = null;
    if (d[4]) { const iso = new Date(Date.parse(`${date}T${d[4]}:${d[5]}:00${d[7] ? 'Z' : '+03:00'}`) + TZ).toISOString(); date = iso.slice(0, 10); time = iso.slice(11, 16); }
    const title = txt(un(g('SUMMARY')?.[2] || 'Moodle etkinliği').replace(/ is due$/i, ''), 80);
    out.push({ uid, date, time, title, course: txt(un(g('CATEGORIES')?.[2] || ''), 40) || null, kind: /quiz|sınav|vize|midterm|final|exam|\b(opens|closes)$/i.test(title) ? 'sinav' : 'odev' });
  }
  return out;
}
const PUSH_HOST = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)$/;

export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.hits = new Map();
    ctx.storage.sql.exec(`
CREATE TABLE IF NOT EXISTS cfg(k TEXT PRIMARY KEY,v TEXT);
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,name TEXT,hash TEXT UNIQUE,color TEXT,settings TEXT,timer TEXT,status TEXT,due INTEGER,created INTEGER);
CREATE INDEX IF NOT EXISTS u_due ON users(due);
CREATE TABLE IF NOT EXISTS groups(id INTEGER PRIMARY KEY,name TEXT,code TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS members(gid INTEGER,uid INTEGER,PRIMARY KEY(gid,uid));
CREATE INDEX IF NOT EXISTS m_u ON members(uid);
CREATE TABLE IF NOT EXISTS subjects(id INTEGER PRIMARY KEY,uid INTEGER,name TEXT,color TEXT,arch INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(id INTEGER PRIMARY KEY,uid INTEGER,t0 INTEGER,secs INTEGER,sid INTEGER,place TEXT,mode TEXT,day TEXT);
CREATE INDEX IF NOT EXISTS s_ud ON sessions(uid,day);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,uid INTEGER,title TEXT,kind TEXT,date TEXT,time TEXT,sid INTEGER,done INTEGER DEFAULT 0,rem INTEGER,ext TEXT,course TEXT,hide INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS feeds(uid INTEGER PRIMARY KEY,url TEXT,next INTEGER,ok INTEGER,err TEXT);
CREATE TABLE IF NOT EXISTS breaks(id INTEGER PRIMARY KEY,uid INTEGER,kind TEXT,at INTEGER,place TEXT,fired INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS joins(bid INTEGER,uid INTEGER,PRIMARY KEY(bid,uid));
CREATE TABLE IF NOT EXISTS calls(id INTEGER PRIMARY KEY,uid INTEGER,gid INTEGER,target INTEGER,text TEXT,place TEXT,at INTEGER);
CREATE TABLE IF NOT EXISTS replies(cid INTEGER,uid INTEGER,ans TEXT,PRIMARY KEY(cid,uid));
CREATE TABLE IF NOT EXISTS pushes(endpoint TEXT PRIMARY KEY,uid INTEGER,p TEXT,a TEXT);
CREATE TABLE IF NOT EXISTS msgs(id INTEGER PRIMARY KEY AUTOINCREMENT,gid INTEGER,uid INTEGER,text TEXT,at INTEGER);
CREATE INDEX IF NOT EXISTS ms_g ON msgs(gid,id);
CREATE TABLE IF NOT EXISTS flags(uid INTEGER,k TEXT,PRIMARY KEY(uid,k));`);
    if (!this.cfg('rep')) this.cfg('rep', String(nextRep(Date.now())));
    try { ctx.storage.sql.exec('ALTER TABLE subjects ADD COLUMN code TEXT'); } catch { }
    try { ctx.storage.sql.exec("ALTER TABLE joins ADD COLUMN ans TEXT DEFAULT 'gel'"); } catch { }
    try { ctx.storage.sql.exec('ALTER TABLE members ADD COLUMN seen INTEGER DEFAULT 0'); } catch { }
    this.look = new Map();
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('p', 'q'));
  }
  pack(v) { return this.cfg('av', v); }
  q(s, ...a) { return this.ctx.storage.sql.exec(s, ...a).toArray(); }
  one(s, ...a) { return this.q(s, ...a)[0]; }
  cfg(k, v) { if (v !== undefined) this.q('INSERT OR REPLACE INTO cfg VALUES(?,?)', k, v); return this.one('SELECT v FROM cfg WHERE k=?', k)?.v; }
  user(id) { const u = this.one('SELECT * FROM users WHERE id=?', id); if (!u) return; u.settings = { ...DEF, ...JSON.parse(u.settings) }; u.timer = JSON.parse(u.timer); u.status = u.status ? JSON.parse(u.status) : null; return u; }
  async byToken(t) { t = norm(t); if (t.length !== 12) return; const r = this.one('SELECT id FROM users WHERE hash=?', await sha(t)); return r && this.user(r.id); }
  peers(uid) { return this.q('SELECT DISTINCT b.uid FROM members a JOIN members b ON a.gid=b.gid WHERE a.uid=? AND b.uid<>?', uid, uid).map(r => r.uid); }
  limit(k, n, ms) { const t = Date.now(); if (this.hits.size > 5000) this.hits.clear(); const a = (this.hits.get(k) || []).filter(x => t - x < ms); if (a.length >= n) fail('Çok hızlı gidiyorsun, birazdan tekrar dene.'); a.push(t); this.hits.set(k, a); }
  poke(uids) { const s = new Set(uids); for (const ws of this.ctx.getWebSockets()) { if (s.has(ws.deserializeAttachment()?.uid)) try { ws.send('r'); } catch { } } }

  // push
  async vapid() {
    let j = this.cfg('vapid');
    if (!j) { const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']); const n = JSON.stringify({ jwk: await crypto.subtle.exportKey('jwk', k.privateKey), pub: b64u(await crypto.subtle.exportKey('raw', k.publicKey)) }); j = this.cfg('vapid') || this.cfg('vapid', n); }
    return JSON.parse(j);
  }
  push(uids, msg) { this.ctx.waitUntil(this.pushNow([...new Set(uids)], msg).catch(e => console.log('push', e.message))); }
  /* arkadaş bildirimleri: odaktaki ve sessiz isteyen kişiye molaya kadar gitmez */
  soft(uids, msg) {
    this.push(uids.filter(id => {
      const u = this.user(id), t = u?.timer; if (!u?.settings.quiet || t.state !== 'run' || (t.mode === 'pomo' && t.phase !== 'focus')) return true;
      t.held = (t.held || 0) + 1; this.q('UPDATE users SET timer=? WHERE id=?', JSON.stringify(t), id); return false;
    }), msg);
  }
  async pushNow(uids, msg) {
    const subs = uids.flatMap(u => this.q('SELECT * FROM pushes WHERE uid=?', u));
    if (!subs.length) return;
    const v = await this.vapid(), key = await crypto.subtle.importKey('jwk', v.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    await Promise.all(subs.map(async s => {
      try {
        const h = b64u(te.encode('{"typ":"JWT","alg":"ES256"}')) + '.' + b64u(te.encode(JSON.stringify({ aud: new URL(s.endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: this.cfg('origin') })));
        const jwt = h + '.' + b64u(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, te.encode(h)));
        const r = await fetch(s.endpoint, { method: 'POST', headers: { Authorization: `vapid t=${jwt}, k=${v.pub}`, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '1800', Urgency: 'high' }, body: await encryptPush(s.p, s.a, JSON.stringify(msg)) });
        if (r.status === 404 || r.status === 410) this.q('DELETE FROM pushes WHERE endpoint=?', s.endpoint);
        else if (!r.ok) console.log('push status', r.status);
      } catch (e) { console.log('push', e.message); }
    }));
  }

  // timer
  len(u, t = u.timer) { const s = u.settings; return MIN * (t.mode === 'cd' ? t.cd || 30 : t.phase === 'short' ? s.short : t.phase === 'long' ? s.long : s.focus); }
  save(u) {
    const t = u.timer; let due = null;
    if (t.state === 'run') due = t.mode === 'sw' ? t.start + 3 * HOUR : t.start + t.dur - t.acc;
    this.q('UPDATE users SET timer=?,status=?,due=? WHERE id=?', JSON.stringify(t), u.status ? JSON.stringify(u.status) : null, due, u.id);
  }
  log(u, ms) {
    const t = u.timer, secs = Math.round(ms / 1000);
    if (secs < 60) return false;
    this.q('INSERT INTO sessions(uid,t0,secs,sid,place,mode,day) VALUES(?,?,?,?,?,?,?)', u.id, t.t0, secs, t.sid || null, t.place || null, t.mode, dayOf(t.t0));
    return true;
  }
  idle(t, phase) { t.state = 'idle'; t.acc = 0; t.start = 0; t.t0 = 0; t.dur = 0; if (phase) t.phase = phase; }
  run(u, at) { const t = u.timer; t.held = 0; t.state = 'run'; t.start = at; t.acc = 0; t.t0 = at; t.dur = t.mode === 'sw' ? 0 : this.len(u); if (t.phase === 'focus') u.status = null; }
  advance(u) {
    const t = u.timer, held = t.held; t.held = 0; let msg;
    const end = t.mode === 'sw' ? t.start + 3 * HOUR : t.start + t.dur - t.acc;
    if (t.mode === 'sw') { t.acc += 3 * HOUR; t.state = 'pause'; msg = ['Hâlâ masada mısın?', '3 saattir aralıksız sayıyorum, kronometreyi duraklattım.']; }
    else if (t.mode === 'cd') { this.log(u, t.dur); this.idle(t); msg = ['Süre doldu!', 'Geri sayım bitti, eline sağlık.']; }
    else if (t.phase === 'focus') {
      this.log(u, t.dur); t.round = (t.round || 0) + 1;
      const next = t.round % u.settings.every === 0 ? 'long' : 'short'; this.idle(t, next);
      if (u.settings.autoBreak) this.run(u, end);
      msg = ['Mola zamanı', `${next === 'long' ? 'Uzun mola: ' + u.settings.long : u.settings.short} dakika dinlen.`];
    } else {
      this.idle(t, 'focus'); t.auto = (t.auto || 0) + 1;
      if (u.settings.autoFocus && t.auto < 6) { this.run(u, end); msg = ['Mola bitti', 'Yeni odak başladı.']; } else msg = ['Mola bitti', 'Hazırsan ışığı yeniden yak.'];
    }
    this.save(u);
    if (Date.now() - end < 10 * MIN) this.push([u.id], { title: msg[0], body: msg[1] + (held ? ` Sen çalışırken ${held} bildirim geldi.` : ''), tag: 'timer' });
  }
  agg(uid, [a, b]) { return this.one('SELECT coalesce(sum(secs),0) secs,count(DISTINCT day) days,coalesce(max(secs),0) max FROM sessions WHERE uid=? AND day BETWEEN ? AND ?', uid, a, b); }
  report(u, kind, off) {
    kind = REP[kind] ? kind : 'week'; off = int(off, -60, 0, 0);
    const R = range(kind, off), P = range(kind, off - 1), td = dayOf(Date.now()), S = 'FROM sessions WHERE uid=? AND day BETWEEN ? AND ?';
    if (!off) { const e = plus(P[0], Math.round((Date.parse(td) - Date.parse(R[0])) / DAY)); if (e < P[1]) P[1] = e; }
    return {
      kind, off, a: R[0], b: R[1], ...this.agg(u.id, R), prev: this.agg(u.id, P).secs,
      subjects: this.q(`SELECT sid,sum(secs) secs ${S} GROUP BY sid ORDER BY secs DESC LIMIT 6`, u.id, ...R),
      places: this.q(`SELECT place,sum(secs) secs ${S} AND place IS NOT NULL GROUP BY place ORDER BY secs DESC LIMIT 3`, u.id, ...R),
      hours: this.q(`SELECT ((t0+${TZ})/${HOUR})%24 h,sum(secs) secs ${S} GROUP BY h`, u.id, ...R),
      list: this.q(`SELECT day,sum(secs) secs ${S} GROUP BY day ORDER BY day`, u.id, ...R),
      groups: !u.settings.compare ? [] : this.q('SELECT g.id,g.name FROM groups g JOIN members m ON m.gid=g.id WHERE m.uid=? ORDER BY g.id', u.id).map(g => ({ ...g, members: this.q('SELECT uid FROM members WHERE gid=?', g.id).map(r => this.user(r.uid)).filter(x => x.settings.compare).map(x => ({ id: x.id, name: x.name, color: x.color, av: x.settings.av, ...this.agg(x.id, R), prev: this.agg(x.id, P).secs })).sort((x, y) => y.secs - x.secs) })).filter(g => g.members.length > 1),
    };
  }
  sendReports(at) {
    const d = dayOf(at), m = d.slice(5), K = m === '01-01' ? ['year'] : ['02-01', '07-01', '09-15'].includes(m) ? ['term'] : m.endsWith('-01') ? ['month'] : [];
    if (new Date(d).getUTCDay() === 1) K.push('week');
    for (const { uid } of this.q('SELECT DISTINCT uid FROM pushes')) {
      const u = this.user(uid); if (!u?.settings.reports) continue;
      for (const k of K) {
        const r = this.report(u, k, -1); if (r.secs < 60) continue;
        const g = r.groups.sort((a, b) => b.members.length - a.members.length)[0], n = g ? g.members.findIndex(x => x.id === uid) + 1 : 0;
        this.push([uid], { title: `${REP[k]} raporun hazır`, body: `${hms(r.secs)} çalıştın, ${Math.floor(r.secs / 1500)} pencere yaktın.${n ? ` ${g.name}: ${n}. sıradasın.` : ''}`, tag: 'rep-' + k, tab: 'ist.' + k });
      }
    }
  }
  tick() {
    const now = Date.now(), rn = +this.cfg('rep');
    if (now >= rn) { this.cfg('rep', String(nextRep(now))); if (now - rn < 12 * HOUR) this.sendReports(rn); }
    for (let i = 0; i < 200; i++) { const r = this.one('SELECT id FROM users WHERE due<=? ORDER BY due LIMIT 1', now + 150); if (!r) break; this.advance(this.user(r.id)); this.poke([r.id, ...this.peers(r.id)]); }
    for (const b of this.q('SELECT * FROM breaks WHERE fired=0 AND at<=?', now)) {
      this.q('UPDATE breaks SET fired=1 WHERE id=?', b.id);
      if (now - b.at < 20 * MIN) this.push([b.uid, ...this.q("SELECT uid FROM joins WHERE bid=? AND ans='gel'", b.id).map(r => r.uid)], { title: b.kind === 'yemek' ? 'Yemek molası!' : 'Kahve molası!', body: `${this.user(b.uid).name} ile${b.place ? ', ' + b.place : ''}`, tag: 'break' + b.id });
    }
    for (const e of this.q('SELECT * FROM events WHERE rem<=?', now)) {
      this.q('UPDATE events SET rem=NULL WHERE id=?', e.id);
      if (!e.done && !e.hide) this.push([e.uid], { title: 'Yarın: ' + e.title, body: { sinav: 'Sınav', odev: 'Ödev teslimi', diger: 'Hatırlatma' }[e.kind] + (e.time ? ', saat ' + e.time : ''), tag: 'ev' + e.id });
    }
  }
  link(uid) {
    const lo = x => (x || '').toLocaleLowerCase('tr').replace(/[\s.]/g, ''), subs = this.q('SELECT id,name,code FROM subjects WHERE uid=? AND arch=0', uid);
    for (const { course } of this.q('SELECT DISTINCT course FROM events WHERE uid=? AND ext IS NOT NULL AND sid IS NULL AND course IS NOT NULL', uid)) {
      const c = lo(course), m = subs.find(x => x.code === course) || subs.find(x => !x.code && (c.includes(lo(x.name)) || lo(x.name).includes(c)));
      if (m) this.q('UPDATE events SET sid=? WHERE uid=? AND ext IS NOT NULL AND sid IS NULL AND course=?', m.id, uid, course);
    }
  }
  async pull(uid) {
    const f = this.one('SELECT * FROM feeds WHERE uid=?', uid); if (!f) return;
    let err = null, list;
    try {
      let url = f.url, r;
      for (let i = 0; ; i++) {
        r = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15000), headers: { 'User-Agent': 'IsikAcik-takvim/1.0' } });
        if (r.status < 300 || r.status > 399) break;
        if (i > 2) fail('Moodle bağlantıyı başka yere yönlendiriyor.');
        try { url = feedUrl(new URL(r.headers.get('Location'), url).href, this.env.TEST === '1'); } catch { fail('Moodle bağlantıyı kabul etmedi. Yeni bir takvim bağlantısı al.'); }
      }
      if (!r.ok) fail(`Moodle cevap vermedi (hata ${r.status}).`);
      if (+r.headers.get('Content-Length') > 3e6) fail('Takvim çok büyük.');
      const body = await r.text(); if (body.length > 3e6) fail('Takvim çok büyük.');
      if (!body.includes('BEGIN:VCALENDAR')) fail('Moodle bağlantıyı kabul etmedi. Yeni bir takvim bağlantısı al.');
      list = parseIcs(body);
    } catch (e) { err = e instanceof Err ? e.message : 'Moodle\'a şu an ulaşılamıyor.'; }
    const now = Date.now(), cur = this.one('SELECT url FROM feeds WHERE uid=?', uid); if (cur?.url !== f.url) return;
    this.q('UPDATE feeds SET next=?,err=?,ok=? WHERE uid=?', now + (err ? 1 : 3) * HOUR, err, err ? f.ok : now, uid);
    if (err) return err;
    const seen = new Set(), from = dayOf(now - 7 * DAY); let fresh = 0;
    for (const e of list) {
      if (e.date < from) continue; seen.add(e.uid);
      const old = this.one('SELECT * FROM events WHERE uid=? AND ext=?', uid, e.uid);
      if (!old) { this.q('INSERT INTO events(uid,title,kind,date,time,rem,ext,course) VALUES(?,?,?,?,?,?,?,?)', uid, e.title, e.kind, e.date, e.time, remOf(e.date), e.uid, e.course); if (e.date >= dayOf(now)) fresh++; }
      else if (old.title !== e.title || old.date !== e.date || old.time !== e.time || old.course !== e.course) {
        this.q('UPDATE events SET title=?,date=?,time=?,course=?,rem=? WHERE id=?', e.title, e.date, e.time, e.course, old.date === e.date ? old.rem : remOf(e.date), old.id);
        if ((old.date !== e.date || old.time !== e.time) && !old.hide && !old.done) this.push([uid], { title: 'Tarih değişti: ' + e.title, body: `Yeni tarih: ${e.date.split('-').reverse().join('.')}${e.time ? ' ' + e.time : ''}`, tag: 'mv' + old.id, tab: 'takvim' });
      }
    }
    for (const e of this.q('SELECT id,ext FROM events WHERE uid=? AND ext IS NOT NULL AND date>=?', uid, dayOf(now))) if (!seen.has(e.ext)) this.q('DELETE FROM events WHERE id=?', e.id);
    this.link(uid);
    if (fresh && f.ok) this.push([uid], { title: "Moodle'da yeni ödev var", body: fresh === 1 ? 'Takvimine 1 yeni tarih eklendi.' : `Takvimine ${fresh} yeni tarih eklendi.`, tag: 'moodle', tab: 'takvim' });
  }
  async schedule() {
    const n = [+this.cfg('rep'), this.one('SELECT min(due) x FROM users').x, this.one('SELECT min(at) x FROM breaks WHERE fired=0').x, this.one('SELECT min(rem) x FROM events').x, this.one('SELECT min(next) x FROM feeds').x].filter(x => x);
    if (n.length) await this.ctx.storage.setAlarm(Math.max(Math.min(...n), Date.now() + 100)); else await this.ctx.storage.deleteAlarm();
  }
  async alarm() {
    this.tick(); const due = this.q('SELECT uid FROM feeds WHERE next<=? ORDER BY next LIMIT 10', Date.now()).map(r => r.uid);
    for (const u of due) this.q('UPDATE feeds SET next=? WHERE uid=?', Date.now() + HOUR, u);
    await this.schedule();
    if (due.length) { await Promise.all(due.map(u => this.pull(u).catch(e => console.log('feed', e.message)))); this.poke(due); await this.schedule(); }
  }

  // state
  sums(uid, now) { return { today: this.one('SELECT coalesce(sum(secs),0) x FROM sessions WHERE uid=? AND day=?', uid, dayOf(now)).x, week: this.one('SELECT coalesce(sum(secs),0) x FROM sessions WHERE uid=? AND day>=?', uid, weekStart(now)).x, total: this.one('SELECT coalesce(sum(secs),0) x FROM sessions WHERE uid=?', uid).x }; }
  brks(uid, me, now) { return this.q('SELECT * FROM breaks WHERE uid=? AND at>? ORDER BY at', uid, now - 30 * MIN).map(b => { const j = this.q('SELECT u.id,u.name,j.ans FROM joins j JOIN users u ON u.id=j.uid WHERE bid=?', b.id); return { id: b.id, kind: b.kind, at: b.at, place: b.place, joins: j.filter(x => x.ans === 'gel').map(x => x.name), no: j.filter(x => x.ans !== 'gel').map(x => x.name), mine: j.find(x => x.id === me)?.ans }; }); }
  view(id, me, now) {
    const u = this.user(id), t = u.timer, s = u.settings, on = t.state !== 'idle';
    return {
      id, name: u.name, color: u.color, av: s.av, ...this.sums(id, now), status: u.status, breaks: s.showPlace ? this.brks(id, me, now) : [],
      t: { mode: t.mode, phase: t.phase, state: t.state, start: t.start, acc: t.acc, dur: t.dur },
      place: s.showPlace && (on || u.status) ? t.place || null : null,
      subject: s.showSubject && on && t.sid ? this.one('SELECT name FROM subjects WHERE id=?', t.sid)?.name : null,
    };
  }
  async state(u) {
    const now = Date.now(), id = u.id, H = `((t0+${TZ})/${HOUR})%24`;
    const f = k => this.one(`SELECT count(*) x FROM sessions WHERE uid=? AND ${k}`, id).x > 0;
    return {
      now, vapid: (await this.vapid()).pub,
      me: {
        id, name: u.name, color: u.color, settings: u.settings, timer: { ...u.timer, dur: u.timer.dur || (u.timer.mode === 'sw' ? 0 : this.len(u)) }, status: u.status, ...this.sums(id, now),
        subjects: this.q('SELECT id,name,color,arch FROM subjects WHERE uid=?', id),
        events: this.q('SELECT id,title,kind,date,time,sid,done,course,ext IS NOT NULL moodle FROM events WHERE uid=? AND hide=0 AND date>=? ORDER BY date,time', id, dayOf(now - 60 * DAY)),
        feed: this.one('SELECT ok,err FROM feeds WHERE uid=?', id) || null,
        breaks: this.brks(id, id, now),
        days: this.q('SELECT day,sid,sum(secs) secs FROM sessions WHERE uid=? AND day>=? GROUP BY day,sid', id, dayOf(now - 126 * DAY)),
        alldays: this.q('SELECT DISTINCT day FROM sessions WHERE uid=? ORDER BY day', id).map(r => r.day),
        places: this.q('SELECT place,sum(secs) secs FROM sessions WHERE uid=? AND place IS NOT NULL GROUP BY place ORDER BY secs DESC LIMIT 20', id),
        recent: this.q('SELECT x.sid,x.place,x.mode,max(x.t0) t0,x.secs FROM sessions x JOIN subjects s ON s.id=x.sid WHERE x.uid=? AND s.arch=0 GROUP BY x.sid,x.place,x.mode ORDER BY t0 DESC LIMIT 3', id),
        best: this.one('SELECT max(x) m FROM (SELECT sum(secs) x FROM sessions WHERE uid=? GROUP BY day)', id).m || 0,
        flags: [f(`${H}<4`) && 'night', f(`${H} BETWEEN 5 AND 7`) && 'early', ...this.q('SELECT k FROM flags WHERE uid=?', id).map(r => r.k)].filter(Boolean),
        prof: { since: u.created, ...this.one('SELECT count(*) n,coalesce(max(secs),0) max FROM sessions WHERE uid=?', id), subs: this.q('SELECT sid,sum(secs) secs FROM sessions WHERE uid=? GROUP BY sid ORDER BY secs DESC LIMIT 12', id), hours: this.q(`SELECT ${H} h,sum(secs) secs FROM sessions WHERE uid=? GROUP BY h`, id) },
        push: this.one('SELECT count(*) x FROM pushes WHERE uid=?', id).x,
      },
      groups: this.q('SELECT g.* FROM groups g JOIN members m ON m.gid=g.id WHERE m.uid=? ORDER BY g.id', id).map(g => ({
        ...g, own: this.owner(g.id) === id, unread: this.one('SELECT count(*) x FROM msgs WHERE gid=? AND uid<>? AND id>(SELECT seen FROM members WHERE gid=? AND uid=?)', g.id, id, g.id, id).x, members: this.q('SELECT uid FROM members WHERE gid=?', g.id).map(r => this.view(r.uid, id, now)),
        calls: this.q('SELECT c.*,u.name FROM calls c JOIN users u ON u.id=c.uid WHERE gid=? AND at>? AND (target IS NULL OR target=? OR c.uid=?) ORDER BY at DESC LIMIT 5', g.id, now - 6 * HOUR, id, id).map(c => ({ id: c.id, uid: c.uid, name: c.name, target: c.target, text: c.text, place: c.place, at: c.at, replies: this.q('SELECT u.id,u.name,r.ans FROM replies r JOIN users u ON u.id=r.uid WHERE cid=?', c.id) })),
      })),
    };
  }

  // ops
  mustGroup(uid, gid) { return this.one('SELECT g.* FROM groups g JOIN members m ON m.gid=g.id WHERE m.uid=? AND g.id=?', uid, +gid || 0) || fail('Bu grupta değilsin.'); }
  /* sohbet: grup başına son 300 mesaj saklanır */
  chat(u, b) {
    const g = this.mustGroup(u.id, b.gid), id = u.id, now = Date.now(); this.limit('m' + id, 150, MIN);
    const ids = () => this.q('SELECT uid FROM members WHERE gid=?', g.id).map(r => r.uid);
    if (b.op === 'msg') {
      this.limit('n' + id, 20, MIN); const text = txt(b.text, 500) || fail('Bir şey yaz.');
      this.q('INSERT INTO msgs(gid,uid,text,at) VALUES(?,?,?,?)', g.id, id, text, now); this.q('DELETE FROM msgs WHERE gid=? AND id<=(SELECT id FROM msgs WHERE gid=? ORDER BY id DESC LIMIT 1 OFFSET 300)', g.id, g.id);
      const all = ids(); this.poke(all);
      this.soft(all.filter(x => { const l = this.look.get(x); return x !== id && this.user(x).settings.chat && !(l && l[0] === g.id && now - l[1] < 75000); }), { title: g.name, body: `${u.name}: ${text.slice(0, 160)}`, tag: 'msg' + g.id, tab: 'grup.' + g.id });
    }
    if (b.op === 'msg.del') { this.q('DELETE FROM msgs WHERE id=? AND uid=? AND gid=?', +b.id || 0, id, g.id); this.poke(ids()); }
    if (b.op === 'chat') this.look.set(id, [g.id, now]);
    const list = this.q('SELECT m.id,m.uid,m.text,m.at,u.name,u.color,u.settings s FROM msgs m JOIN users u ON u.id=m.uid WHERE m.gid=? ORDER BY m.id DESC LIMIT 100', g.id).reverse().map(({ s, ...m }) => ({ ...m, av: JSON.parse(s).av }));
    this.q('UPDATE members SET seen=(SELECT coalesce(max(id),0) FROM msgs WHERE gid=?) WHERE gid=? AND uid=?', g.id, g.id, id);
    return { chat: { gid: g.id, list } };
  }
  /* kurucu: gruptaki en eski üye */
  owner(gid) { return this.one('SELECT uid FROM members WHERE gid=? ORDER BY rowid LIMIT 1', gid)?.uid; }
  mySid(uid, sid) { return sid && this.one('SELECT id FROM subjects WHERE id=? AND uid=?', +sid || 0, uid) ? +sid : null; }
  join(uid, code) {
    const g = this.one('SELECT * FROM groups WHERE code=?', norm(code)) || fail('Bu kodla bir grup bulamadım.');
    if (this.one('SELECT count(*) x FROM members WHERE gid=?', g.id).x >= 30) fail('Grup dolu (en fazla 30 kişi).');
    if (this.one('SELECT count(*) x FROM members WHERE uid=?', uid).x >= 8) fail('En fazla 8 grupta olabilirsin.');
    this.q('INSERT OR IGNORE INTO members(gid,uid,seen) VALUES(?,?,(SELECT coalesce(max(id),0) FROM msgs WHERE gid=?))', g.id, uid, g.id);
  }
  async api(b, token, ip, origin) {
    if (this.cfg('origin') !== origin) this.cfg('origin', origin);
    this.tick();
    if (b.op === 'register') {
      this.limit('r' + ip, 30, HOUR);
      const name = txt(b.name, 20) || fail('Bir takma ad yaz.');
      if (b.code && !this.one('SELECT 1 FROM groups WHERE code=?', norm(b.code))) fail('Bu kodla bir grup bulamadım.');
      const tok = rnd(12), hash = await sha(tok);
      const { id } = this.one('INSERT INTO users(name,hash,color,settings,timer,created) VALUES(?,?,?,?,?,?) RETURNING id', name, hash, col(b.color), '{}', JSON.stringify({ mode: 'pomo', phase: 'focus', state: 'idle', start: 0, acc: 0, dur: 0, t0: 0, round: 0, sid: null, place: null }), Date.now());
      if (b.code) { this.join(id, b.code); this.poke(this.peers(id)); }
      return { token: tok, state: await this.state(this.user(id)) };
    }
    const u = await this.byToken(token);
    if (!u) { this.limit('l' + ip, 20, 10 * MIN); return { auth: false, error: 'Bu kişisel kod tanınmadı.' }; }
    if (b.op === 'report') { this.limit('o' + u.id, 60, MIN); return { report: this.report(u, b.kind, b.off) }; }
    if (['chat', 'msg', 'msg.del'].includes(b.op)) return this.chat(u, b);
    if (b.op !== 'state') { this.limit('o' + u.id, 60, MIN); await this.op(u, b); await this.schedule(); this.poke([u.id, ...this.peers(u.id)]); if (b.op === 'delete') return { ok: true }; }
    else await this.schedule();
    return { state: await this.state(this.user(u.id)) };
  }
  async op(u, b) {
    const t = u.timer, now = Date.now(), id = u.id, isFocus = t.mode !== 'pomo' || t.phase === 'focus';
    const el = () => t.acc + (t.state === 'run' ? now - t.start : 0);
    switch (b.op) {
      case 'start': if (t.state !== 'idle') return; t.auto = 0; this.run(u, now); return this.save(u);
      case 'again': if (t.state !== 'idle') fail('Önce çalışan sayacı bitir.'); t.mode = ['pomo', 'sw', 'cd'].includes(b.mode) ? b.mode : 'pomo'; t.phase = 'focus'; t.sid = this.mySid(id, b.sid); t.place = txt(b.place, 30) || null; t.auto = 0; this.run(u, now); return this.save(u);
      case 'avatar': { const v = b.v || {}; if (!PETS.includes(v.t)) fail('Bir hayvan seç.'); u.settings.av = { t: v.t }; for (const k of 'ghkn') u.settings.av[k] = int(v[k], 0, 11, 0); return void this.q('UPDATE users SET settings=? WHERE id=?', JSON.stringify(u.settings), id); }
      case 'pause': if (t.state === 'run') { t.acc = el(); t.state = 'pause'; this.save(u); } return;
      case 'resume': if (t.state === 'pause') { t.start = now; t.state = 'run'; t.auto = 0; if (isFocus) u.status = null; this.save(u); } return;
      case 'finish': if (t.state !== 'idle') { if (isFocus) this.log(u, el()); this.idle(t, 'focus'); this.save(u); } return;
      case 'cancel': this.idle(t, 'focus'); return this.save(u);
      case 'phase': if (t.state === 'idle' || !isFocus) { this.idle(t, ['short', 'long'].includes(b.v) ? b.v : 'focus'); t.auto = 0; this.save(u); } return;
      case 'mode': if (t.state !== 'idle') fail('Önce çalışan sayacı bitir.'); t.mode = ['pomo', 'sw', 'cd'].includes(b.v) ? b.v : 'pomo'; t.phase = 'focus'; return this.save(u);
      case 'cd': if (t.state === 'idle') { t.cd = int(b.v, 1, 600, 30); this.save(u); } return;
      case 'subject': t.sid = this.mySid(id, b.v); return this.save(u);
      case 'place': {
        t.place = txt(b.v, 30) || null;
        if (t.place && b.custom) { u.settings.places = [t.place, ...u.settings.places.filter(p => p !== t.place)].slice(0, 12); this.q('UPDATE users SET settings=? WHERE id=?', JSON.stringify(u.settings), id); }
        return this.save(u);
      }
      case 'unplace': u.settings.places = u.settings.places.filter(p => p !== b.v); return void this.q('UPDATE users SET settings=? WHERE id=?', JSON.stringify(u.settings), id);
      case 'status':
        if (['yemek', 'kahve'].includes(b.v)) { if (t.state === 'run' && isFocus) { t.acc = el(); t.state = 'pause'; } u.status = { k: b.v, at: now }; } else u.status = null;
        return this.save(u);
      case 'settings': {
        const s = u.settings, v = b.v || {};
        s.focus = int(v.focus, 1, 180, s.focus); s.short = int(v.short, 1, 60, s.short); s.long = int(v.long, 1, 120, s.long); s.every = int(v.every, 2, 10, s.every); s.goal = int(v.goal, 10, 960, s.goal);
        for (const k of ['autoBreak', 'autoFocus', 'showPlace', 'showSubject', 'calls', 'reports', 'compare', 'quiet', 'chat']) if (typeof v[k] === 'boolean') s[k] = v[k];
        const name = txt(v.name, 20) || u.name;
        return void this.q('UPDATE users SET settings=?,name=?,color=? WHERE id=?', JSON.stringify(s), name, v.color ? col(v.color) : u.color, id);
      }
      case 'sub.save': {
        const n = txt(b.name, 30) || fail('Dersin adını yaz.');
        if (b.id) this.q('UPDATE subjects SET name=?,color=? WHERE id=? AND uid=?', n, col(b.color), +b.id, id);
        else { if (this.one('SELECT count(*) x FROM subjects WHERE uid=? AND arch=0', id).x >= 20) fail('En fazla 20 ders ekleyebilirsin.'); t.sid = this.one('INSERT INTO subjects(uid,name,color) VALUES(?,?,?) RETURNING id', id, n, col(b.color)).id; this.save(u); }
        return this.link(id);
      }
      case 'sub.moodle': {
        const n0 = this.one('SELECT count(*) x FROM subjects WHERE uid=?', id).x; let i = 0;
        for (const c of Array.isArray(b.list) ? b.list.slice(0, 20) : []) {
          if (!this.one('SELECT 1 FROM events WHERE uid=? AND ext IS NOT NULL AND course=?', id, String(c)) || this.one('SELECT 1 FROM subjects WHERE uid=? AND arch=0 AND code=?', id, String(c))) continue;
          if (this.one('SELECT count(*) x FROM subjects WHERE uid=? AND arch=0', id).x >= 20) fail('En fazla 20 ders ekleyebilirsin.');
          this.q('INSERT INTO subjects(uid,name,color,code) VALUES(?,?,?,?)', id, txt(c, 30), COLORS[(n0 + i++) % 6], String(c));
        }
        return this.link(id);
      }
      case 'sub.del': this.q('UPDATE subjects SET arch=1 WHERE id=? AND uid=?', +b.id, id); if (t.sid === +b.id) { t.sid = null; this.save(u); } return;
      case 'ev.save': {
        const title = txt(b.title, 80) || fail('Bir başlık yaz.');
        if (!/^\d{4}-\d\d-\d\d$/.test(b.date) || isNaN(Date.parse(b.date))) fail('Tarih seç.');
        const kind = ['sinav', 'odev', 'diger'].includes(b.kind) ? b.kind : 'diger', time = /^\d\d:\d\d$/.test(b.time) ? b.time : null, sid = this.mySid(id, b.sid);
        const rem = remOf(b.date), m = b.id && this.one('SELECT ext FROM events WHERE id=? AND uid=?', +b.id, id)?.ext;
        if (m) this.q('UPDATE events SET kind=?,sid=? WHERE id=? AND uid=?', kind, sid, +b.id, id);
        else if (b.id) this.q('UPDATE events SET title=?,kind=?,date=?,time=?,sid=?,rem=? WHERE id=? AND uid=?', title, kind, b.date, time, sid, rem, +b.id, id);
        else { if (this.one('SELECT count(*) x FROM events WHERE uid=?', id).x >= 500) fail('Takvim doldu, eskileri sil.'); this.q('INSERT INTO events(uid,title,kind,date,time,sid,rem) VALUES(?,?,?,?,?,?,?)', id, title, kind, b.date, time, sid, rem); }
        return;
      }
      case 'ev.done': return void this.q('UPDATE events SET done=1-done WHERE id=? AND uid=?', +b.id, id);
      case 'ev.del': this.q('UPDATE events SET hide=1 WHERE id=? AND uid=? AND ext IS NOT NULL', +b.id, id); return void this.q('DELETE FROM events WHERE id=? AND uid=? AND ext IS NULL', +b.id, id);
      case 'feed.set': {
        this.limit('f' + id, 10, 10 * MIN); const url = feedUrl(b.url, this.env.TEST === '1'), old = this.one('SELECT * FROM feeds WHERE uid=?', id);
        this.q('INSERT OR REPLACE INTO feeds VALUES(?,?,?,NULL,NULL)', id, url, now + HOUR); const e = await this.pull(id);
        if (e) { if (old) this.q('INSERT OR REPLACE INTO feeds VALUES(?,?,?,?,?)', id, old.url, old.next, old.ok, old.err); else this.q('DELETE FROM feeds WHERE uid=?', id); fail(e); }
        return;
      }
      case 'feed.sync': { this.limit('f' + id, 10, 10 * MIN); const e = await this.pull(id); if (e) fail(e); return; }
      case 'feed.off': this.q('DELETE FROM feeds WHERE uid=?', id); return void this.q('DELETE FROM events WHERE uid=? AND ext IS NOT NULL', id);
      case 'br.add': {
        if (!/^\d\d:\d\d$/.test(b.time)) fail('Saat seç.');
        let at = Date.parse(dayOf(now) + 'T' + b.time + ':00+03:00'); if (isNaN(at)) fail('Saat seç.'); if (at < now - MIN) at += DAY;
        this.q('DELETE FROM breaks WHERE at<?', now - 2 * DAY); this.q('DELETE FROM joins WHERE bid NOT IN (SELECT id FROM breaks)');
        if (this.one('SELECT count(*) x FROM breaks WHERE uid=? AND at>?', id, now).x >= 6) fail('En fazla 6 mola planlayabilirsin.');
        this.limit('b' + id, 10, HOUR); const kind = b.kind === 'yemek' ? 'yemek' : 'kahve', place = txt(b.place, 30) || null;
        this.q('INSERT INTO breaks(uid,kind,at,place) VALUES(?,?,?,?)', id, kind, at, place);
        return u.settings.showPlace ? this.soft(this.peers(id).filter(x => this.user(x).settings.calls), { title: `${u.name} ${kind} molası planladı`, body: `Saat ${b.time}${place ? ', ' + place : ''}. Geliyor musun?`, tag: 'plan' + id, tab: 'grup' }) : undefined;
      }
      case 'br.del': return void this.q('DELETE FROM breaks WHERE id=? AND uid=?', +b.id, id);
      case 'br.join': {
        const r = this.one('SELECT * FROM breaks WHERE id=?', +b.id); if (!r || !this.peers(id).includes(r.uid)) fail('Bu mola artık yok.');
        const ans = b.v === 'yok' ? 'yok' : 'gel', old = this.one('SELECT ans FROM joins WHERE bid=? AND uid=?', r.id, id)?.ans;
        this.q('DELETE FROM joins WHERE bid=? AND uid=?', r.id, id); if (old === ans) return;
        this.limit('k' + id, 15, 10 * MIN); this.q('INSERT INTO joins(bid,uid,ans) VALUES(?,?,?)', r.id, id, ans);
        if (ans === 'gel') this.q("INSERT OR IGNORE INTO flags VALUES(?,'mola')", id);
        return this.soft([r.uid], ans === 'gel' ? { title: `${u.name} molana geliyor`, body: r.kind === 'yemek' ? 'Yemekte görüşürsünüz.' : 'Kahvede görüşürsünüz.', tag: 'join' + r.id + '-' + id } : { title: `${u.name} başka zaman dedi`, body: r.kind === 'yemek' ? 'Bu yemeğe gelemiyor.' : 'Bu kahveye gelemiyor.', tag: 'join' + r.id + '-' + id });
      }
      case 'g.new': {
        this.limit('g' + id, 5, HOUR); const n = txt(b.name, 30) || fail('Gruba bir ad ver.');
        if (this.one('SELECT count(*) x FROM members WHERE uid=?', id).x >= 8) fail('En fazla 8 grupta olabilirsin.');
        const g = this.one('INSERT INTO groups(name,code) VALUES(?,?) RETURNING id', n, rnd(6));
        return void this.q('INSERT INTO members(gid,uid) VALUES(?,?)', g.id, id);
      }
      case 'g.join': this.limit('j' + id, 10, 10 * MIN); return this.join(id, b.code);
      case 'g.name': case 'g.del': {
        const g = this.mustGroup(id, b.gid); if (this.owner(g.id) !== id) fail('Bunu yalnızca grubu kuran yapabilir.');
        if (b.op === 'g.name') return void this.q('UPDATE groups SET name=? WHERE id=?', txt(b.name, 30) || fail('Gruba bir ad ver.'), g.id);
        const m = this.q('SELECT uid FROM members WHERE gid=? AND uid<>?', g.id, id).map(r => r.uid);
        this.q('DELETE FROM replies WHERE cid IN (SELECT id FROM calls WHERE gid=?)', g.id); this.q('DELETE FROM calls WHERE gid=?', g.id); this.q('DELETE FROM msgs WHERE gid=?', g.id); this.q('DELETE FROM members WHERE gid=?', g.id); this.q('DELETE FROM groups WHERE id=?', g.id);
        this.poke(m); return this.soft(m, { title: `${g.name} grubu silindi`, body: `${u.name} grubu kapattı. Çalışma kayıtların duruyor.`, tag: 'gdel' + g.id, tab: 'grup' });
      }
      case 'g.leave': { const g = this.mustGroup(id, b.gid), p = this.peers(id); this.q('DELETE FROM members WHERE gid=? AND uid=?', g.id, id); if (!this.one('SELECT 1 FROM members WHERE gid=?', g.id)) { this.q('DELETE FROM groups WHERE id=?', g.id); this.q('DELETE FROM msgs WHERE gid=?', g.id); } return this.poke(p); }
      case 'call': {
        const g = this.mustGroup(id, b.gid); let to = this.q('SELECT uid FROM members WHERE gid=? AND uid<>?', g.id, id).map(r => r.uid), target = null;
        if (b.to) { target = +b.to; if (!to.includes(target)) fail('Bu kişi grupta değil.'); to = [target]; }
        if (!to.length) fail('Grupta henüz başka kimse yok.');
        const last = this.one('SELECT max(at) x FROM calls WHERE uid=? AND gid=? AND target IS ?', id, g.id, target).x;
        if (last && now - last < 5 * MIN) fail('Az önce çağırdın, 5 dakika sonra tekrar çağırabilirsin.');
        this.q('DELETE FROM calls WHERE at<?', now - 2 * DAY); this.q('DELETE FROM replies WHERE cid NOT IN (SELECT id FROM calls)');
        const text = txt(b.text, 120), place = txt(b.place, 30) || null;
        this.q('INSERT INTO calls(uid,gid,target,text,place,at) VALUES(?,?,?,?,?,?)', id, g.id, target, text, place, now);
        return this.soft(to.filter(x => this.user(x).settings.calls), { title: `${u.name} seni çalışmaya çağırıyor`, body: [text, place && 'Yer: ' + place].filter(Boolean).join(' · ') || 'Işığını yak, birlikte çalışın.', tag: 'call' + id, tab: 'grup' });
      }
      case 'reply': {
        const c = this.one('SELECT * FROM calls WHERE id=?', +b.id); if (!c || c.uid === id || (c.target && c.target !== id)) fail('Bu çağrı artık yok.'); this.mustGroup(id, c.gid);
        const ans = b.v === 'gel' ? 'gel' : 'sonra'; if (this.one('SELECT ans FROM replies WHERE cid=? AND uid=?', c.id, id)?.ans === ans) return;
        this.q('INSERT OR REPLACE INTO replies VALUES(?,?,?)', c.id, id, ans); if (ans === 'gel') this.q("INSERT OR IGNORE INTO flags VALUES(?,'davet')", c.uid);
        return this.soft([c.uid], { title: ans === 'gel' ? `${u.name} geliyor` : `${u.name} sonra gelecek`, body: ans === 'gel' ? 'Çağrına evet dedi.' : 'Şu an müsait değilmiş.', tag: 'rep' + c.id, tab: 'grup' });
      }
      case 'push.on': {
        const s = b.sub || {}; let h; try { h = new URL(s.endpoint); } catch { fail('Bildirim açılamadı.'); }
        if (this.env.TEST !== '1' && (h.protocol !== 'https:' || !PUSH_HOST.test(h.hostname))) fail('Bu tarayıcının bildirim servisi desteklenmiyor.');
        if (typeof s.p256dh !== 'string' || typeof s.auth !== 'string' || unb64(s.p256dh).length !== 65 || unb64(s.auth).length !== 16) fail('Bildirim açılamadı.');
        this.q('INSERT OR REPLACE INTO pushes VALUES(?,?,?,?)', s.endpoint, id, s.p256dh, s.auth);
        if (b.hello) this.push([id], { title: 'Bildirimler açık', body: 'Mola, sınav ve arkadaş çağrıları buraya düşecek.', tag: 'hello' });
        return;
      }
      case 'push.off': return void this.q('DELETE FROM pushes WHERE endpoint=? AND uid=?', String(b.endpoint), id);
      case 'delete': {
        const p = this.peers(id);
        this.q('DELETE FROM replies WHERE uid=? OR cid IN (SELECT id FROM calls WHERE uid=?)', id, id); this.q('DELETE FROM joins WHERE uid=? OR bid IN (SELECT id FROM breaks WHERE uid=?)', id, id);
        for (const x of ['members', 'subjects', 'sessions', 'events', 'breaks', 'calls', 'pushes', 'flags', 'feeds', 'msgs']) this.q(`DELETE FROM ${x} WHERE uid=?`, id);
        this.q('DELETE FROM users WHERE id=?', id); this.q('DELETE FROM groups WHERE id NOT IN (SELECT gid FROM members)'); this.q('DELETE FROM msgs WHERE gid NOT IN (SELECT id FROM groups)'); return this.poke(p);
      }
      default: fail('Bilinmeyen işlem.');
    }
  }
  async fetch(req) {
    if (req.headers.get('Upgrade') === 'websocket') { const p = new WebSocketPair(); this.ctx.acceptWebSocket(p[1]); return new Response(null, { status: 101, webSocket: p[0] }); }
    try {
      const raw = await req.text(); if (raw.length > 8000) fail('İstek çok büyük.');
      let b; try { b = JSON.parse(raw); } catch { fail('Bozuk istek.'); }
      return Response.json(await this.api(b || {}, (req.headers.get('Authorization') || '').slice(7), req.headers.get('CF-Connecting-IP') || '', new URL(req.url).origin));
    } catch (e) { if (!(e instanceof Err)) console.log(e.stack); return Response.json({ error: e instanceof Err ? e.message : 'Bir şey ters gitti, tekrar dene.' }, { status: e instanceof Err ? 400 : 500 }); }
  }
  async webSocketMessage(ws, m) { if (ws.deserializeAttachment()?.uid || typeof m !== 'string' || m.length > 40) return; const u = await this.byToken(m); if (u) ws.serializeAttachment({ uid: u.id }); else ws.close(4001); }
  webSocketClose(ws) { try { ws.close(); } catch { } }
}

const MANIFEST = JSON.stringify({ name: 'Işık Açık', short_name: 'Işık Açık', description: 'Arkadaşlarla pomodoro', lang: 'tr', start_url: '/', display: 'standalone', background_color: '#12132B', theme_color: '#12132B', icons: [{ src: '/icon.png', sizes: '192x192', type: 'image/png', purpose: 'any' }, { src: '/icon.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' }] });
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
const UP = `<!DOCTYPE html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Avatarları yükle</title><body style="background:#12132B;color:#FBF5E9;font:18px/1.5 system-ui;max-width:420px;margin:12vh auto;padding:0 20px"><h1>Avatarları yükle</h1><p id="m">isik-acik-avatarlar.txt dosyasını seç.</p><input type="file" id="f" aria-label="Avatar dosyası" style="font:inherit;color:inherit;max-width:100%"><script>f.onchange=async()=>{m.textContent='Yükleniyor...';try{const r=await fetch('/av.js',{method:'PUT',body:f.files[0]});m.innerHTML=r.ok?'Tamam, avatarlar yerleşti. <a href="/" style="color:#FFC65C">Uygulamayı aç</a>':'Bu dosya değil. Sana gönderdiğim isik-acik-avatarlar.txt dosyasını seç.'}catch{m.textContent='Bağlantı koptu, tekrar dene.'}}</script>`;
export default {
  async fetch(req, env) {
    const { pathname: p } = new URL(req.url), r = (b, t, h = {}) => new Response(b, { headers: { 'Content-Type': t, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', ...h } });
    if (p === '/ws' ? req.headers.get('Upgrade') === 'websocket' : p === '/api' && req.method === 'POST') return env.HUB.get(env.HUB.idFromName('main')).fetch(req);
    /* avatar paketi: yalnızca özeti tutan dosya kabul edilir */
    if (p === '/av.js') {
      const hub = env.HUB.get(env.HUB.idFromName('main'));
      if (req.method === 'PUT') {
        if (+req.headers.get('Content-Length') !== AVN) return new Response('Bu dosya değil.', { status: 400 });
        const t = await req.text(), h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(t)))].map(x => x.toString(16).padStart(2, '0')).join('');
        if (h !== AVH) return new Response('Bu dosya değil.', { status: 400 });
        await hub.pack(t); return new Response('ok');
      }
      const t = await hub.pack(); return t ? r(t, 'text/javascript;charset=utf-8', { 'Cache-Control': 'public,max-age=31536000,immutable' }) : new Response('', { status: 404, headers: { 'Cache-Control': 'no-store' } });
    }
    if (p === '/avatar-yukle') return r(UP, 'text/html;charset=utf-8', { 'Content-Security-Policy': CSP });
    if (p === '/') return r(HTML, 'text/html;charset=utf-8', { 'Content-Security-Policy': CSP });
    if (p === '/sw.js') return r(SW, 'text/javascript;charset=utf-8');
    if (p === '/manifest.json') return r(MANIFEST, 'application/manifest+json');
    if (p === '/icon.png') return r(unb64(ICON.trim()), 'image/png', { 'Cache-Control': 'max-age=86400' });
    return new Response('Bulunamadı', { status: 404 });
  }
};
