/* Bloomie sync
   Everything she logs is encrypted on her phone (AES-GCM) before it leaves it. The server stores ciphertext only.
   A small plain snapshot with just what she chose to share goes to the `shared` table for her partner.
   Keys come from one random recovery code: HKDF -> encryption key, day-hash key, server secret, space id. */
const Sync = (() => {
  const cfg = window.BLOOMIE_CONFIG || {};
  const available = () => !!(cfg.supabaseUrl && cfg.anonKey);
  const LIB = 'vendor/supabase.js'; /* supabase-js 2.45.4, self-hosted so the app also loads offline */
  const te = new TextEncoder(), td = new TextDecoder();
  let hooks = null, sb = null, keys = null, opened = false, timer = null, busy = false;

  /* ---------- base32 recovery code ---------- */
  const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  function b32enc(u8) {
    let bits = 0, v = 0, o = '';
    for (const b of u8) {
      v = (v << 8) | b; bits += 8;
      while (bits >= 5) { o += B32[(v >>> (bits - 5)) & 31]; bits -= 5; }
      v &= (1 << bits) - 1;
    }
    if (bits > 0) o += B32[(v << (5 - bits)) & 31];
    return o;
  }
  function b32dec(s) {
    let bits = 0, v = 0; const out = [];
    for (const ch of s) {
      const i = B32.indexOf(ch); if (i < 0) continue;
      v = (v << 5) | i; bits += 5;
      if (bits >= 8) { out.push((v >>> (bits - 8)) & 255); bits -= 8; }
      v &= (1 << bits) - 1;
    }
    return new Uint8Array(out);
  }
  const pretty = c => c.match(/.{1,4}/g).join('-');
  const clean = s => String(s || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  const newRecovery = () => b32enc(crypto.getRandomValues(new Uint8Array(32)));
  const validRecovery = s => clean(s).length === 52;

  /* ---------- crypto ---------- */
  const hex = u8 => Array.from(u8, b => b.toString(16).padStart(2, '0')).join('');
  const b64 = u8 => btoa(String.fromCharCode(...u8));
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function derive(master) {
    const base = await crypto.subtle.importKey('raw', master, 'HKDF', false, ['deriveBits', 'deriveKey']);
    const salt = te.encode('bloomie-v1');
    const p = info => ({ name: 'HKDF', hash: 'SHA-256', salt, info: te.encode(info) });
    const aes = await crypto.subtle.deriveKey(p('enc'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    const mac = await crypto.subtle.deriveKey(p('day'), base, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign']);
    const secret = hex(new Uint8Array(await crypto.subtle.deriveBits(p('auth'), base, 256)));
    const sid = hex(new Uint8Array(await crypto.subtle.deriveBits(p('space'), base, 128)));
    const space = `${sid.slice(0, 8)}-${sid.slice(8, 12)}-${sid.slice(12, 16)}-${sid.slice(16, 20)}-${sid.slice(20)}`;
    return { aes, mac, secret, space };
  }
  async function dayKey(day) {
    if (day === 'meta') return 'meta';
    const sig = new Uint8Array(await crypto.subtle.sign('HMAC', keys.mac, te.encode(day)));
    return hex(sig).slice(0, 32);
  }
  async function seal(obj, k) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(k) }, keys.aes, te.encode(JSON.stringify(obj))));
    return { ct: b64(ct), iv: b64(iv) };
  }
  async function open(row) {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(row.iv), additionalData: te.encode(row.k) }, keys.aes, unb64(row.ct));
    return JSON.parse(td.decode(pt));
  }

  /* ---------- supabase client ---------- */
  function loadLib() {
    if (window.supabase) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = LIB; s.onload = res; s.onerror = () => rej(new Error('offline'));
      document.head.appendChild(s);
    });
  }
  async function client() {
    if (sb) return sb;
    await loadLib();
    sb = window.supabase.createClient(cfg.supabaseUrl, cfg.anonKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'bloomie-auth' } });
    return sb;
  }
  async function session() {
    const c = await client();
    let { data: { session: s } } = await c.auth.getSession();
    if (!s) { const r = await c.auth.signInAnonymously(); if (r.error) throw r.error; s = r.data.session; }
    return s;
  }
  const P = () => hooks.P();

  /* ---------- owner: keys and space ---------- */
  async function ready() {
    const p = P();
    if (!p.sync || !p.sync.master) throw new Error('no key');
    if (!keys) keys = await derive(b32dec(p.sync.master));
    const c = await client(); await session();
    if (!opened) { const { error } = await c.rpc('open_space', { p_id: keys.space, p_secret: keys.secret }); if (error) throw error; opened = true; }
    return c;
  }
  async function enable() {
    const p = P();
    if (!p.sync || !p.sync.master) p.sync = Object.assign({ dirty: { days: {}, meta: false, shared: false } }, p.sync, { master: newRecovery() });
    keys = null; opened = false;
    await ready();
    p.sync.on = true;
    markAll();
    hooks.persist();
    await flush();
  }
  async function restore(code, applyAll) {
    const master = clean(code);
    if (master.length !== 52) throw new Error('bad code');
    keys = await derive(b32dec(master)); opened = false;
    const c = await client(); await session();
    const { error } = await c.rpc('join_space', { p_id: keys.space, p_secret: keys.secret });
    if (error) throw error;
    opened = true;
    const p = P();
    p.sync = { on: true, master, dirty: { days: {}, meta: false, shared: true } };
    await pull(true);
    hooks.recompute();
    hooks.persist();
  }
  const recoveryCode = () => { const p = P(); return p.sync && p.sync.master ? pretty(p.sync.master) : ''; };
  const isOn = () => !!(P().sync && P().sync.on && available() && !P().demo);

  /* ---------- dirty tracking ---------- */
  function dirty() { const p = P(); if (!p.sync) p.sync = { on: false, master: '', dirty: {} }; if (!p.sync.dirty) p.sync.dirty = {}; if (!p.sync.dirty.days) p.sync.dirty.days = {}; return p.sync.dirty; }
  function markDay(id) { dirty().days[id] = 1; schedule(); }
  function markMeta() { dirty().meta = true; dirty().shared = true; schedule(); }
  function markShared() { dirty().shared = true; schedule(); }
  function markAll() {
    const p = P(), d = dirty();
    Object.keys(p.logs).forEach(id => d.days[id] = 1);
    Object.keys(p.tomb || {}).forEach(id => d.days[id] = 1);
    d.meta = true; d.shared = true;
  }
  function schedule(ms = 1200) { if (!isOn()) return; clearTimeout(timer); timer = setTimeout(() => { flush().catch(() => {}); }, ms); }

  /* ---------- push and pull ---------- */
  /* settings travel in one encrypted block. Keys this version does not know are kept and sent back, so an older app never wipes newer settings. */
  const metaOf = p => { const o = Object.assign({}, p.metaExtra || {}); (hooks.metaKeys || []).forEach(k => { o[k] = p[k]; }); o.sv = 3; return o; };
  function applyMeta(p, m) {
    const known = hooks.metaKeys || [], extra = {};
    Object.keys(m).forEach(k => { if (k === 'sv') return; if (known.indexOf(k) >= 0) p[k] = m[k]; else extra[k] = m[k]; });
    p.metaExtra = extra;
  }
  async function pull(replaceAll) {
    const c = await ready(), p = P();
    let rows = [], from = 0;
    for (;;) {
      const { data, error } = await c.from('entries').select('k,ct,iv,deleted,ts').eq('space_id', keys.space).range(from, from + 999);
      if (error) throw error;
      rows = rows.concat(data); if (data.length < 1000) break; from += 1000;
    }
    if (replaceAll) { p.logs = {}; p.tomb = {}; p.ends = {}; }
    const known = {};
    for (const id of Object.keys(p.logs).concat(Object.keys(p.tomb || {}))) known[await dayKey(id)] = id;
    let changed = false;
    for (const row of rows) {
      row.ts = Number(row.ts);
      if (row.k === 'meta') {
        if (row.deleted || row.ts <= (p.metaTs || 0)) continue;
        const m = await open(row);
        applyMeta(p, m); p.metaTs = row.ts; changed = true;
        continue;
      }
      if (row.deleted) {
        const id = known[row.k];
        if (id && row.ts > ((p.logs[id] && p.logs[id].ts) || (p.tomb[id]) || 0)) { delete p.logs[id]; p.tomb[id] = row.ts; delete dirty().days[id]; changed = true; }
        continue;
      }
      const day = await open(row);
      if (!day || typeof day.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day.day)) continue; /* a row type this version does not know */
      const localTs = (p.logs[day.day] && p.logs[day.day].ts) || (p.tomb && p.tomb[day.day]) || 0;
      if (row.ts > localTs) {
        const lg = Object.assign({}, day); delete lg.day; delete lg.sv; lg.ts = row.ts;
        p.logs[day.day] = lg; if (p.tomb) delete p.tomb[day.day]; delete dirty().days[day.day]; changed = true;
      }
    }
    if (changed) { hooks.recompute(); hooks.persist(); hooks.rerender(); }
    return changed;
  }
  async function flush() {
    if (busy || !isOn()) return; busy = true;
    try {
      await pull(false);
      const c = await ready(), p = P(), d = dirty();
      const rows = [];
      for (const id of Object.keys(d.days)) {
        const k = await dayKey(id), lg = p.logs[id];
        if (lg) { const s = await seal(Object.assign({ day: id, sv: 3 }, lg, { ts: undefined }), k); rows.push({ space_id: keys.space, k, ct: s.ct, iv: s.iv, deleted: false, ts: lg.ts || Date.now() }); }
        else rows.push({ space_id: keys.space, k, ct: '', iv: '', deleted: true, ts: (p.tomb && p.tomb[id]) || Date.now() });
      }
      if (d.meta) { const s = await seal(metaOf(p), 'meta'); rows.push({ space_id: keys.space, k: 'meta', ct: s.ct, iv: s.iv, deleted: false, ts: p.metaTs || Date.now() }); }
      if (rows.length) { const { error } = await c.from('entries').upsert(rows, { onConflict: 'space_id,k' }); if (error) throw error; }
      d.days = {}; d.meta = false;
      if (d.shared) {
        const snap = hooks.snapshot();
        if (snap) { const { error } = await c.from('shared').upsert({ space_id: keys.space, payload: snap, updated_at: new Date().toISOString() }, { onConflict: 'space_id' }); if (error) throw error; }
        else { const { error } = await c.from('shared').delete().eq('space_id', keys.space); if (error) throw error; }
        d.shared = false;
      }
      p.sync.last = Date.now(); hooks.persist(); hooks.status(true);
    } catch (e) { hooks.status(false, e); throw e; }
    finally { busy = false; }
  }
  async function syncNow() { await flush(); }

  /* ---------- invites and partners ---------- */
  async function createInvite() {
    const c = await ready();
    const { data, error } = await c.rpc('create_invite', { p_space: keys.space });
    if (error) throw error;
    return data;
  }
  async function partnerCount() {
    const c = await ready();
    const { count, error } = await c.from('space_partners').select('user_id', { count: 'exact', head: true }).eq('space_id', keys.space);
    if (error) throw error;
    return count || 0;
  }
  async function revokePartners() {
    const c = await ready();
    const { error } = await c.from('space_partners').delete().eq('space_id', keys.space);
    if (error) throw error;
    dirty().shared = true;
  }
  async function wipeRemote() {
    const c = await ready();
    await c.from('entries').delete().eq('space_id', keys.space);
    await c.from('shared').delete().eq('space_id', keys.space);
    await c.from('space_partners').delete().eq('space_id', keys.space);
    keys = null; opened = false;
  }

  /* ---------- partner side ---------- */
  async function redeem(code) {
    const c = await client(); await session();
    const { data, error } = await c.rpc('redeem_invite', { p_code: code });
    if (error) throw error;
    return data;
  }
  async function fetchShared(space) {
    const c = await client(); await session();
    const { data, error } = await c.from('shared').select('payload,updated_at').eq('space_id', space).maybeSingle();
    if (error) throw error;
    return data;
  }
  async function leave(space) {
    const c = await client(); const s = await session();
    await c.from('space_partners').delete().eq('space_id', space).eq('user_id', s.user.id);
  }

  function markEverything() { markAll(); schedule(); }
  function bind(h) { hooks = h; }
  const _test = { seal: (o, k) => seal(o, k), open: r => open(r), dayKey: d => dayKey(d), space: () => keys && keys.space };
  return { _test, available, bind, isOn, enable, restore, recoveryCode, validRecovery, markDay, markMeta, markShared, schedule, syncNow, markEverything, pull: () => pull(false), createInvite, partnerCount, revokePartners, wipeRemote, redeem, fetchShared, leave, _b32enc: b32enc, _b32dec: b32dec, _clean: clean };
})();
