/**
 * The invite code in whatever was pasted (2026-12-27). A friend's message is a whole sentence with the code in it, and the
 * box kept its first eight letters. Six letters and numbers, never I, L, O, 0 or 1 (src/referral.ts ALPHABET).
 */
const CODE = '[A-HJKMNP-Z2-9]{6}';

/** The code in `text`, or null when there is none. */
export function inviteCodeIn(text) {
  const s = String(text ?? '');
  // In a sentence the code is the word in capitals: "prices" is six letters too.
  const word = s.split(/[^\p{L}\p{N}]+/u).find((w) => new RegExp(`^${CODE}$`).test(w));
  if (word) return word;
  const typed = s.toUpperCase().replace(/[\s-]/g, '');
  return new RegExp(`^${CODE}$`).test(typed) ? typed : null;
}
