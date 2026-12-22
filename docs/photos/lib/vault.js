/* The password check, offline: the vault is a small secret encrypted with the
   guests' password (PBKDF2-SHA256 + AES-256-GCM). Only the right password can
   decrypt it. tools/set_photo_album.py writes it into docs/photos/index.html;
   pages other than that one read it from there, so there is one copy to keep. */

import { norm } from './api.js';

function bytes(b64) {
  const bin = atob(b64), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/* The vault JSON out of a page's HTML, or null. */
export function vaultFromHtml(html) {
  const m = String(html || '').match(/<script type="application\/json" id="vault">([\s\S]*?)<\/script>/);
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch (e) { return null; }
}

/* Resolves for the right password, rejects for a wrong one; rejects with
   Error('unsupported') where the browser can't check. */
export function openVault(vault, pw) {
  const subtle = window.crypto && window.crypto.subtle;
  if (!subtle || !vault || !vault.ct) return Promise.reject(new Error('unsupported'));
  return subtle.importKey('raw', new TextEncoder().encode(norm(pw)), 'PBKDF2', false, ['deriveKey'])
    .then((k) => subtle.deriveKey(
      { name: 'PBKDF2', salt: bytes(vault.salt), iterations: vault.iter, hash: 'SHA-256' },
      k, { name: 'AES-GCM', length: 256 }, false, ['decrypt']))
    .then((key) => subtle.decrypt({ name: 'AES-GCM', iv: bytes(vault.iv) }, key, bytes(vault.ct)));
}
