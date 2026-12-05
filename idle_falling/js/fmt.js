/* fmt.js — how a number is written. Idle numbers outgrow words quickly,
 * so: whole numbers to a thousand, then three significant figures with a
 * suffix, then (past the suffixes anyone would recognise) scientific. */

const SUF = ["", "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];

export function fmt(n) {
  if (!isFinite(n)) return "∞";
  if (n < 0) return "-" + fmt(-n);
  if (n < 1000) return String(Math.floor(n));
  const e = Math.floor(Math.log10(n) / 3);
  if (e < SUF.length) {
    const v = n / Math.pow(1000, e);
    return (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + SUF[e];
  }
  const x = Math.floor(Math.log10(n));
  return (n / Math.pow(10, x)).toFixed(2) + "e" + x;
}

export const metres = (m) => (m < 10000 ? Math.floor(m).toLocaleString("en-US") : fmt(m)) + " m";

export function clock(s) {
  s = Math.max(0, Math.floor(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? h + "h " + m + "m" : m ? m + "m " + (s % 60) + "s" : s + "s";
}
