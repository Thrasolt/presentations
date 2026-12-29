import './stil.css';
import {
  ALPHA_BUND, ALPHA_KOMP, ALPHA_STIM, mittel, streuung, sigmaA, sigmaTag, normCdf,
  simuliereB, simuliereC, tageBis,
} from './modell.js';
import { drawNormal, drawHistogram, drawStimSeries, drawPaths } from './diagramme.js';

// Vom Generator eingebettet: Startwert, Niveau, Vergleichswahlen, Stimmungsreihe ...
const D = JSON.parse(document.getElementById('wahldaten').textContent);
const $ = id => document.getElementById(id);
const de = (v, n) => v.toFixed(n).replace('.', ',');
const mitVz = (v, n) => (v >= 0 ? '+' : '') + de(v, n);

const heute = new Date().toLocaleDateString('sv-SE');
const TAGE = Math.max(1, tageBis(heute, D.termin));
$('tage').textContent = TAGE.toLocaleString('de-DE');

const stimWerte = D.stimmung.map(r => r[1]);
const STIM_BASE = mittel(stimWerte);
const STIM_STD = streuung(stimWerte);

// ---- Regler ----
const STELLEN = { mu: 2, sigA: 1, sigB: 2, w: 0, sigDay: 2, drift: 4, bund: 1, komp: 0, impuls: 2, stim: 1 };
const regler = Object.fromEntries(Object.keys(STELLEN).map(k => [k, $('m-' + k)]));
const wert = k => parseFloat(regler[k].value);

regler.sigA.value = sigmaA(D.start);
regler.sigDay.value = sigmaTag(D.start);
const maxDrift = 3.5 / TAGE;
regler.drift.min = -maxDrift; regler.drift.max = maxDrift; regler.drift.step = maxDrift / 50;
regler.drift.value = 0;

const state = { model: 'B', data: 'basic' };
let nSim = 100000;

const MODELL = {
  A: { titel: 'Modell A · Normalverteilung', slots: ['mu', 'sigA'] },
  B: { titel: 'Modell B · Historisches Monte-Carlo', slots: ['mu', 'sigB', 'wOld', 'nSim'] },
  C: { titel: 'Modell C · Random Walk', slots: ['mu', 'sigDay', 'drift', 'nSim'] },
};

function aktiveSlots() {
  const s = new Set(MODELL[state.model].slots);
  if (state.data !== 'basic') {
    s.delete('drift');
    s.add('impuls');
    if (D.hatBundestrend) s.add('bund');
    if (D.kompetenz != null) s.add('komp');
    if (state.data === 'stim') s.add('stim');
  }
  return s;
}

function shift() {
  if (state.data === 'basic') return 0;
  let s = wert('impuls');
  if (D.hatBundestrend) s += ALPHA_BUND * (wert('bund') - parseFloat(regler.bund.defaultValue));
  if (D.kompetenz != null) s += ALPHA_KOMP * (wert('komp') - D.kompetenz);
  if (state.data === 'stim') s += ALPHA_STIM * (wert('stim') - STIM_BASE);
  return s;
}

function datenkarte(sh) {
  const li = [`<li><strong>${de(wert('mu'), 2)} %</strong> Startwert <span class="dc-src">(${D.startQuelle})</span></li>`];
  if (state.model === 'B') {
    li.push(`<li><strong>${D.eigene.length + D.juengste.length} historische Wahlen</strong> für relative Stimmenveränderungen <span class="dc-src">(${[...D.eigene, ...D.juengste].map(h => h.name).join(', ')})</span></li>`);
  }
  if (state.model === 'C') {
    li.push(`<li><strong>${de(D.niveau, 2)} %</strong> langfristiges Niveau <span class="dc-src">(Mittel der Umfragen seit der letzten Wahl, höchstens 24 Monate)</span></li>`);
  }
  if (state.data !== 'basic') {
    if (D.hatBundestrend) li.push(`<li><strong>${de(wert('bund'), 1)} %</strong> FDP-Bundestrend <span class="dc-src">(jüngste Umfrage von 8 Instituten, zeitgewichtet; Elastizität α_B=0,3)</span></li>`);
    if (D.kompetenz != null) li.push(`<li><strong>${de(wert('komp'), 0)}</strong> FDP-Kompetenz-Index <span class="dc-src">(Infratest dimap, Elastizität α_K=0,05)</span></li>`);
    if (Math.abs(wert('impuls')) > 0.001) li.push(`<li><strong>${mitVz(wert('impuls'), 2)} Pp.</strong> Wahlkampf-Impuls <span class="dc-src">(freie Annahme)</span></li>`);
    if (state.data === 'stim') {
      const [datum, letzter] = D.stimmung.at(-1);
      li.push(`<li><strong>${de(wert('stim'), 1)} %</strong> Politbarometer-Stimmung FDP <span class="dc-src">(FGW, ${stimWerte.length} Erhebungen, μ=${de(STIM_BASE, 2)} %, σ=${de(STIM_STD, 2)} Pp.; letzter Wert ${datum.split('-').reverse().join('.')}: ${letzter} %; Elastizität α_S=0,2)</span></li>`);
    }
    li.push(`<li>&nbsp;→ Erwarteter Shift: <strong>${mitVz(sh, 2)} Pp.</strong></li>`);
  }
  $('dc-items').innerHTML = li.join('');
}

function ergebnis(prob, l2, v2, l3, v3) {
  $('m-prob').textContent = de(prob * 100, 1) + ' %';
  $('m-l2').textContent = l2; $('m-m2').textContent = v2;
  $('m-l3').textContent = l3; $('m-m3').textContent = v3;
}

function render() {
  const slots = aktiveSlots();
  document.querySelectorAll('.control[data-slot]').forEach(el => el.classList.toggle('hidden', !slots.has(el.dataset.slot)));
  for (const [k, n] of Object.entries(STELLEN)) $(`m-${k}-val`).textContent = de(wert(k), n);
  document.querySelectorAll('.btn[data-n]').forEach(b => b.classList.toggle('active', +b.dataset.n === nSim));

  const mu = wert('mu'), sh = shift();
  const main = $('canvas-main'), aux = $('canvas-main-aux'), capAux = $('main-caption-aux');
  const zeigtAux = state.model === 'C';
  aux.style.display = capAux.style.display = zeigtAux ? 'block' : 'none';

  const btn = document.querySelector(`[data-group=data] [data-v=${state.data}]`);
  $('widget-title').textContent = MODELL[state.model].titel + (state.data === 'basic' ? '' : ` (${btn.textContent})`);

  if (state.data === 'stim') drawStimSeries($('stim-chart'), D.stimmung, STIM_BASE, STIM_STD, wert('stim'));

  if (state.model === 'A') {
    const m = Math.max(0.1, mu + sh), sig = wert('sigA');
    ergebnis(1 - normCdf(5, m, sig), 'Erwartungswert', de(m, 2) + ' %',
      'Rel. Zuwachs nötig', m < 5 ? de((5 / m - 1) * 100, 0) + ' %' : 'keiner');
    drawNormal(main, m, sig);
    $('main-caption').textContent = 'Normalverteilung des prognostizierten Ergebnisses. Grüne Fläche = Einzug ≥ 5 %.';
  } else if (state.model === 'B') {
    // Der Shift steckt zum Teil schon in den Umfragen, daher nur zur Hälfte
    const r = simuliereB(mu + sh * 0.5, wert('sigB'), wert('w') / 100, nSim, D.eigene, D.juengste);
    ergebnis(r.prob, 'Median-Ergebnis', de(r.median, 2) + ' %', 'Erwartungswert', de(r.exp, 2) + ' %');
    drawHistogram(main, r.samples);
    $('main-caption').textContent = 'Histogramm der simulierten Wahlergebnisse. Gelbe Linie = 5 %-Hürde.';
  } else {
    const wirkung = state.data === 'basic' ? wert('drift') * TAGE : sh;
    const r = simuliereC(mu, D.niveau, wert('sigDay'), wirkung, nSim, TAGE, 50);
    ergebnis(r.prob, 'σ am Wahltag', de(r.sigEnde, 2) + ' Pp.', 'Erwartungswert', de(r.exp, 2) + ' %');
    drawPaths(main, r.pfade, mu, TAGE);
    $('main-caption').textContent = `50 Beispielpfade über die ${TAGE.toLocaleString('de-DE')} Tage. Grün: erreicht ≥ 5 %.`;
    drawHistogram(aux, r.samples);
  }
  datenkarte(sh);
}

let token = 0;
function planen() {
  const t = ++token;
  $('m-prob').style.opacity = '0.5';
  setTimeout(() => {
    if (t !== token) return;
    render();
    $('m-prob').style.opacity = '1';
  }, 10);
}

document.querySelectorAll('.btn[data-n]').forEach(b => b.addEventListener('click', () => { nSim = +b.dataset.n; planen(); }));
document.querySelectorAll('.seg-ctrl').forEach(sc => sc.querySelectorAll('.seg-btn').forEach(btn => btn.addEventListener('click', () => {
  sc.querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('active', b === btn));
  state[sc.dataset.group] = btn.dataset.v;
  planen();
})));
Object.values(regler).forEach(el => el.addEventListener('input', planen));
window.addEventListener('resize', planen);
render();
