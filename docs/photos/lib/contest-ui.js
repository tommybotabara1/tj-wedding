/* This phone's anonymous id. */

export const DEVICE_KEY = 'tj-photos-device';

/* Kept from one visit to the next, so one phone gets one Light the Lanterns prize. */
export function deviceId(storage, rand) {
  try {
    const have = storage.getItem(DEVICE_KEY);
    if (have && /^[0-9a-f]{16}$/.test(have)) return have;
  } catch (e) { /* fall through and make one */ }
  const bytes = new Uint8Array(8);
  if (rand) rand(bytes); else crypto.getRandomValues(bytes);
  const id = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  try { storage.setItem(DEVICE_KEY, id); } catch (e) { /* private mode: new id each visit */ }
  return id;
}
