// Rechenkern der FDP-Prognose. Wird vom Generator (Node) und im Browser benutzt.

export const HUERDE = 5;
const TAG = 864e5;

// Referenz: Startwert, für den die Streuungen σ_A = 2,0 und σ_Tag = 0,27 kalibriert sind (NRW).
const REF_NIVEAU = 3.31;
const SIG_A = 2.0;
const SIG_TAG = 0.27;

// Rückkehr zum langfristigen Niveau: Halbwertszeit 260 Tage. So gewählt, dass die Streuung bei
// σ_Tag = 0,27 auf lange Sicht 3,7 Pp. erreicht. So weit lagen Umfrage und Ergebnis der FDP bei
// Landtagswahlen seit 2005 im quadratischen Mittel auseinander, wenn drei bis vier Jahre dazwischen
// lagen (2,2 Pp. bei 90–180 Tagen, 3,1 bei einem Jahr, 3,5 bei zwei Jahren).
export const HALBWERT_RUECKKEHR = 260;
const THETA = Math.LN2 / HALBWERT_RUECKKEHR;

export const ALPHA_BUND = 0.3;
export const ALPHA_KOMP = 0.05;
export const ALPHA_STIM = 0.20;

export const tageBis = (von, bis) => Math.max(0, Math.round((Date.parse(bis) - Date.parse(von)) / TAG));
export const mittel = a => a.reduce((x, y) => x + y, 0) / a.length;
export const streuung = a => { const m = mittel(a); return Math.sqrt(mittel(a.map(v => (v - m) ** 2))); };
const rund = (v, n) => Math.round(v * 10 ** n) / 10 ** n;

// Jüngste Umfrage je Institut seit der letzten Wahl, neueste zuerst.
export function jeInstitut(wahl) {
  const m = new Map();
  for (const p of [...wahl.umfragen].sort((a, b) => b.datum.localeCompare(a.datum))) {
    if (p.datum > wahl.letzteWahl.datum && !m.has(p.institut)) m.set(p.institut, p);
  }
  return [...m.values()];
}

// Startwert: jüngste Umfrage je Institut, Gewicht halbiert sich alle 60 Tage.
// "Nicht ausgewiesen" (fdp: null) geht mit dem Erfahrungswert nd ein.
export function startwert(wahl, stand, nd) {
  let s = 0, w = 0;
  for (const p of jeInstitut(wahl)) {
    const g = 0.5 ** (tageBis(p.datum, stand) / 60);
    s += g * (p.fdp ?? nd); w += g;
  }
  return rund(s / w, 2);
}

// Langfristiges Niveau: Mittel aller Umfragen der letzten 24 Monate.
export const niveau = (wahl, nd) => rund(mittel(wahl.umfragen.map(p => p.fdp ?? nd)), 2);

// Kleine Parteien schwanken in Prozentpunkten weniger: σ wächst mit der Wurzel des Startwerts.
const skala = mu => Math.sqrt(mu / REF_NIVEAU);
export const sigmaA = mu => rund(SIG_A * skala(mu), 1);
export const sigmaTag = mu => rund(SIG_TAG * skala(mu), 2);

function erf(x) {
  const s = Math.sign(x); x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x));
}
export const normCdf = (x, mu, sig) => 0.5 * (1 + erf((x - mu) / (sig * Math.SQRT2)));

function randn() {
  let u = 0;
  while (u === 0) u = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random());
}

// Vergleichswahlen mit Losgewicht: eigene frühere Wahlen teilen sich wAlt, der Rest geht an die jüngsten.
function lose(eigene, juengste, wAlt) {
  return [
    ...eigene.map(h => ({ rel: h.ergebnis / h.umfrage, w: wAlt / eigene.length })),
    ...juengste.map(h => ({ rel: h.ergebnis / h.umfrage, w: (1 - wAlt) / juengste.length })),
  ];
}

// Modell A
export const chanceA = mu => 1 - normCdf(HUERDE, mu, sigmaA(mu));

// Modell B, exakt gerechnet (Grenzwert der Simulation bei unendlich vielen Durchläufen).
export const chanceB = (mu, sig, wAlt, eigene, juengste) =>
  lose(eigene, juengste, wAlt).reduce((p, l) => p + l.w * (1 - normCdf(HUERDE / l.rel, mu, sig)), 0);

function auswerten(werte) {
  let hits = 0, sum = 0;
  for (const v of werte) { sum += v; if (v >= HUERDE) hits++; }
  const samples = werte.sort();
  const n = werte.length;
  return { prob: hits / n, exp: sum / n, median: samples[Math.floor(n / 2)], samples };
}

// Modell B als Simulation
export function simuliereB(mu, sig, wAlt, n, eigene, juengste) {
  const items = lose(eigene, juengste, wAlt);
  let acc = 0;
  const cum = items.map(it => (acc += it.w));
  const werte = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const start = Math.max(0.1, mu + sig * randn());
    const r = Math.random() * acc;
    let idx = 0;
    while (idx < cum.length - 1 && cum[idx] < r) idx++;
    werte[i] = start * items[idx].rel;
  }
  return auswerten(werte);
}

// Modell C: Random Walk mit Rückkehr zum langfristigen Niveau (Ornstein-Uhlenbeck).
// Lange Zeiträume laufen in Mehrtagesschritten mit exakter Übergangsverteilung.
// `drift` in Pp. pro Tag; die Rückkehr zum Niveau dämpft ihn über lange Zeiträume.
export function simuliereC(mu, niv, sigTag, drift, n, tage, nPfade) {
  const schritte = Math.max(1, Math.min(tage, 120));
  const dt = tage / schritte;
  const a = Math.exp(-THETA * dt);
  const sd = sigTag * Math.sqrt((1 - a * a) / (2 * THETA));
  const werte = new Float32Array(n);
  const pfade = [];
  for (let p = 0; p < n; p++) {
    let x = mu;
    const pfad = p < nPfade ? new Float32Array(schritte + 1) : null;
    if (pfad) pfad[0] = x;
    for (let s = 1; s <= schritte; s++) {
      x = Math.max(0, niv + (x - niv) * a + drift * dt + sd * randn());
      if (pfad) pfad[s] = x;
    }
    werte[p] = x;
    if (pfad) pfade.push(pfad);
  }
  const sigEnde = sigTag * Math.sqrt((1 - Math.exp(-2 * THETA * tage)) / (2 * THETA));
  return { ...auswerten(werte), pfade, sigEnde };
}
