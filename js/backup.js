/* Bloomie backup: optional password protection (PBKDF2 + AES-GCM, all in the browser). Pure, runs in Node for tests. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Backup = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const te = new TextEncoder(), td = new TextDecoder(), ITER = 250000;
  const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function key(pass, salt, iter) {
    const base = await crypto.subtle.importKey('raw', te.encode(pass), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  function isEncrypted(text) {
    try { const o = JSON.parse(text); return !!(o && o.bloomie === 'enc1' && o.ct); } catch (e) { return false; }
  }
  async function encrypt(plain, pass) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(pass, salt, ITER), te.encode(plain)));
    return JSON.stringify({ bloomie: 'enc1', iter: ITER, salt: b64(salt), iv: b64(iv), ct: b64(ct) });
  }
  /* throws when the password is wrong */
  async function decrypt(text, pass) {
    const o = JSON.parse(text);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(o.iv) }, await key(pass, unb64(o.salt), o.iter || ITER), unb64(o.ct));
    return td.decode(pt);
  }
  return { isEncrypted, encrypt, decrypt };
});
