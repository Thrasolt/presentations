// Erzeugt fdp/index.html (Bund) und fdp/<land>/index.html aus den Dateien in daten/.
// Läuft automatisch bei `npm run dev` und `npm run build` (siehe vite.config.js).
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';
import { chanceA, chanceB, jeInstitut, niveau, startwert, tageBis } from './modell.js';

const SRC = dirname(fileURLToPath(import.meta.url));
const ZIEL = resolve(SRC, '..');
export const LAENDER = ['bw', 'by', 'be', 'bb', 'hb', 'hh', 'he', 'mv', 'ni', 'nrw', 'rp', 'sl', 'sn', 'st', 'sh', 'th'];

const lade = n => JSON.parse(readFileSync(resolve(SRC, 'daten', n + '.json'), 'utf8'));
const de = (v, n) => v.toFixed(n).replace('.', ',');
const pct = (v, n = 1) => de(v, n) + '&nbsp;%';
const chance = p => (p < 0.001 ? '&lt;&nbsp;0,1&nbsp;%' : pct(p * 100));
const ganz = v => (Number.isInteger(v) ? String(v) : de(v, 1)) + '&nbsp;%';
const datum = d => d.split('-').reverse().join('.');
const farbe = p => (p >= 0.2 ? 'good' : p >= 0.1 ? 'warn' : 'bad');
const pp = v => `<span style="color:var(--${v >= 0 ? 'good' : 'bad'})">${v >= 0 ? '+' : ''}${de(v, 1)}&nbsp;Pp.</span>`;
const link = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`;

// Rückblick auf 22 Landtagswahlen seit 2005 mit Umfragewert 2–4,5 % (Mittel 90–180 Tage vorher)
const BRIER_A = '0,16', BRIER_B = '0,21';

const W_ALT = 0.2, SIG_START = 0.5;

function berechne(wahl, g) {
  const nd = g.nichtAusgewiesen;
  const start = startwert(wahl, g.stand, nd);
  const basis = jeInstitut(wahl);
  return {
    ...wahl,
    start,
    niveau: niveau(wahl, g.stand, nd),
    basis,
    geschaetzt: basis.length > 0 && basis.every(p => p.fdp == null),
    hatNd: basis.some(p => p.fdp == null),
    tage: tageBis(g.stand, wahl.termin),
    // Alles ab 2028: mehr als ein Jahr hin
    fern: tageBis(g.stand, wahl.termin) > 365,
    p: w => chanceB(start, SIG_START, w, wahl.fruehereWahlen, g.vergleichswahlen),
  };
}

function nav(aktiv, wahlen) {
  const pre = aktiv === 'bund' ? '' : '../';
  const a = (k, href, t, name) => `<a href="${pre}${href}index.html" title="${name}"${k === aktiv ? ' aria-current="page"' : ''}>${t}</a>`;
  return `<nav class="land-nav" aria-label="Bund und Länder">
      ${[a('bund', '', 'Bund', 'Bundestagswahl'), ...wahlen.map(w => a(w.kuerzel, w.kuerzel + '/', w.kuerzel.toUpperCase(), w.name))].join('\n      ')}
    </nav>`;
}

function umfrageTabelle(w, g) {
  const zeilen = w.kuerzel === 'bund' ? w.basis
    : w.umfragen.filter((p, i) => i < 3 || tageBis(p.datum, g.stand) <= 365).slice(0, 12);
  const wahltag = w.letzteWahl;
  let gesetzt = false;
  const wahlzeile = `<tr><td>${datum(wahltag.datum)}</td><td><strong>Wahlergebnis</strong></td><td class="num"><strong>${pct(wahltag.ergebnis)}</strong></td></tr>`;
  const html = zeilen.map(p => {
    const vor = !gesetzt && p.datum < wahltag.datum ? (gesetzt = true, wahlzeile) : '';
    return `${vor}<tr><td>${datum(p.datum)}</td><td>${p.institut}</td><td class="num">${p.fdp == null ? '<span class="nd">nicht ausgewiesen</span>' : ganz(p.fdp)}</td></tr>`;
  });
  return `<table>
      <thead><tr><th>Datum</th><th>Institut</th><th class="num">FDP</th></tr></thead>
      <tbody>${html.join('\n        ')}</tbody>
    </table>`;
}

function historie(w, g) {
  const alle = [...w.fruehereWahlen, ...g.vergleichswahlen];
  const max = Math.max(...alle.map(h => Math.abs(h.ergebnis - h.umfrage)));
  const zeile = h => `<tr><td>${h.name}</td><td class="num">${pct(h.umfrage)}</td><td class="num">${pct(h.ergebnis)}</td><td class="num">${pp(h.ergebnis - h.umfrage)}</td></tr>`;
  const balken = h => {
    const v = h.ergebnis - h.umfrage, c = v >= 0 ? 'pos' : 'neg';
    return `<div class="histbar"><div class="name">${h.name}</div><div class="track"><div class="mid"></div><div class="bar ${c}" style="width:${(Math.abs(v) / max * 48).toFixed(1)}%"></div></div><div class="val ${c}">${v >= 0 ? '+' : ''}${de(v, 1)}&#8239;Pp.</div></div>`;
  };
  return `<table>
      <thead><tr><th>Wahl</th><th class="num">Umfrage</th><th class="num">Ergebnis</th><th class="num">Differenz</th></tr></thead>
      <tbody>${alle.map(zeile).join('\n        ')}</tbody>
    </table>
    <p class="footnote">
      Umfragewert = Mittel aller Umfragen 90 bis 180&nbsp;Tage vor der Wahl, &bdquo;nicht ausgewiesen&ldquo; zählt ${pct(g.nichtAusgewiesen)}.
      Wahlen, vor denen kein Institut die FDP auswies, sind ausgelassen. Grundlage: ${alle.map(h => `${h.name} (${h.basis})`).join('; ')}.
    </p>
    <div class="histbar-list">
      ${alle.map(balken).join('\n      ')}
    </div>`;
}

const ndLang = nd => `
    <p>
      Fehlt die FDP in einer Umfrage, steckt sie in den &bdquo;Sonstigen&ldquo;. Das ist kein fehlender Wert,
      sondern eine Aussage: Institute wie Infratest dimap oder die Forschungsgruppe Wahlen weisen Parteien
      in der Regel erst ab etwa 3&nbsp;% einzeln aus, weil der Fehler darunter so groß wird wie der Wert selbst
      (${link('https://www.wahlumfrage.de/infratest-dimap-wahlumfrage-fuer-deutschland-03-16/', 'Begründung')},
      ${link('https://www.finanznachrichten.de/nachrichten-2025-10/66781601-politbarometer-bsw-und-fdp-fallen-unter-drei-prozent-003.htm', 'Beispiel Politbarometer 2025')}).
    </p>
    <p>Was daraus wurde, zeigen die Umfragetabellen von wahlrecht.de für alle 16 Länder:</p>
    <ul>
      <li><strong>Kurz vor der Wahl ist es ein sehr schlechtes Zeichen.</strong> Siebenmal fehlte die FDP in den
        letzten 45&nbsp;Tagen in mindestens der Hälfte der Umfragen. Sie holte dann 0,8 bis 2,5&nbsp;%, im Schnitt
        1,6&nbsp;%, und zog kein einziges Mal ein (TH 2014 und 2024, SN und BB 2024, RP, BE und MV 2026).</li>
      <li><strong>Lange vor der Wahl ist es umkehrbar.</strong> In Berlin fehlte sie vor 2016 in den meisten Umfragen und
        holte 6,7&nbsp;%, in Bremen kam sie 2015 nach einer Umfrage ohne FDP-Wert auf 6,6&nbsp;%.</li>
    </ul>
    <p>
      Deshalb rechnet das Modell &bdquo;nicht ausgewiesen&ldquo; als <strong>${pct(nd)}</strong> mit, statt die Umfrage
      wegzulassen. Weglassen würde den Schnitt schönen, weil nur die besseren Werte übrig blieben.
    </p>`;

const ndKurz = (w, nd) => `
    <p>
      ${w.geschaetzt
    ? `In ${w.name} weist derzeit <strong>kein Institut</strong> die FDP einzeln aus. Der Startwert ist deshalb geschätzt.`
    : `In ${w.name} weist ein Teil der Institute die FDP nicht einzeln aus.`}
      Das ist selbst eine Aussage: Parteien werden meist erst ab etwa 3&nbsp;% ausgewiesen, darunter landen sie bei den
      &bdquo;Sonstigen&ldquo;. Fehlte die FDP kurz vor einer Landtagswahl in mindestens der Hälfte der Umfragen, holte sie
      0,8 bis 2,5&nbsp;%, im Schnitt 1,6&nbsp;%, und zog nie ein. Lange vor der Wahl war es dagegen noch umkehrbar.
    </p>
    <p>
      Das Modell rechnet &bdquo;nicht ausgewiesen&ldquo; als <strong>${pct(nd)}</strong>.
      <a href="../index.html#nicht-ausgewiesen">Herleitung auf der Bundesseite</a>.
    </p>`;

function uebersicht(wahlen) {
  const zeile = w => `<tr><td><a href="${w.kuerzel}/index.html">${w.name}</a></td><td>${w.terminFest ? datum(w.termin) : w.terminText}</td><td class="num">${de(w.start, 1)}&nbsp;%${w.geschaetzt ? '*' : ''}</td><td class="num"><strong style="color:var(--${farbe(w.p(W_ALT))})">${chance(w.p(W_ALT))}</strong></td><td class="num">${chance(chanceA(w.start))}</td></tr>`;
  const gruppe = t => `<tr class="group"><td colspan="5">${t}</td></tr>`;
  const s = [...wahlen].sort((a, b) => a.termin.localeCompare(b.termin) || a.name.localeCompare(b.name, 'de'));
  return `<table class="overview">
      <thead><tr><th>Land</th><th>Nächste Wahl</th><th class="num">Start&shy;wert</th><th class="num">Monte-Carlo</th><th class="num">Normal&shy;verteilung</th></tr></thead>
      <tbody>
        ${gruppe('Wahl 2027')}
        ${s.filter(w => !w.fern).map(zeile).join('\n        ')}
        ${gruppe('Wahl ab 2028 &ndash; Momentaufnahme, keine Prognose')}
        ${s.filter(w => w.fern).map(zeile).join('\n        ')}
      </tbody>
    </table>
    <p class="footnote">* Kein Institut weist die FDP einzeln aus, Startwert geschätzt (<a href="#nicht-ausgewiesen">warum</a>). Das historische Monte-Carlo (Basismodell) überträgt frühere Wahlverläufe, die Normalverteilung streut nur um den Startwert. Der Abstand zwischen beiden zeigt, wie unsicher die Zahlen sind.</p>`;
}

const regler = (slot, id, label, einheit, attrs, extra = '') => `
        <div class="control" data-slot="${slot}">
          <label for="m-${id}"><span>${label}</span> <span class="ctl-val"><span id="m-${id}-val"></span>${einheit}</span></label>
          <input type="range" id="m-${id}" ${attrs} />${extra}
        </div>`;

function seite(w, g, wahlen, bund) {
  const istBund = w.kuerzel === 'bund';
  const root = istBund ? '../' : '../../';
  const nd = g.nichtAusgewiesen;
  const p = w.p(W_ALT), pMin = w.p(0.1), pMax = w.p(0.5);
  const imParlament = w.letzteWahl.ergebnis >= 5;
  const h1 = `Wie wahrscheinlich ist ${imParlament ? 'der Wiedereinzug' : 'die Rückkehr'} der FDP in ${w.parlament}?`;
  const jahr = w.termin.slice(0, 4);
  const titel = `FDP ${istBund ? 'Bundestagswahl' : w.kurz} ${jahr} – Monte-Carlo-Prognose`;
  const terminZeile = w.terminFest ? `Wahltag: ${w.terminText}` : `Nächste Wahl: voraussichtlich ${w.terminText}`;
  const institute = w.basis.map(b => b.institut).join(', ');
  const nInst = w.basis.length === 1 ? '1 Institut' : `${w.basis.length} Institute`;
  const kompetenz = w.kompetenz ?? null;
  const labelExt = istBund ? '+ Wahlkampf-Impuls' : '+ Bundestrend' + (kompetenz != null ? ' + Kompetenzwerte' : '');
  const gleich = w.fruehereWahlen.length / (w.fruehereWahlen.length + g.vergleichswahlen.length);
  const nAlle = w.fruehereWahlen.length + g.vergleichswahlen.length;
  let nr = 0;
  const h2 = (t, id = '') => `<h2${id && ` id="${id}"`}>${++nr}. ${t}</h2>`;

  const szenarien = [
    ['Sehr pessimistisch', 0.10], ['Basismodell', 0.20], ['Moderat', 0.30],
    ['Gleich gewichtet', gleich], ['Optimistisch', 0.50],
  ].map(([n, x]) => `<div class="scen"><div class="n">${n}</div><div class="v" style="color:var(--${farbe(w.p(x))})">${chance(w.p(x))}</div><div class="d">${n === 'Gleich gewichtet' ? `Alle ${nAlle} Wahlen gleich` : `${Math.round(x * 100)} % Gewicht frühere Wahlen`}</div></div>`);

  const politpro = w.politpro && `
    <div class="aggregators">
      <div class="agg-title">Vergleich mit anderen Aggregatoren (Stand ${datum(g.stand)})</div>
      <div class="agg-row">
        <div class="agg-cell"><span class="aV">${de(w.start, 2)}&#8239;%</span><span class="aL">Eigener Schnitt<br>(${nInst}, zeitgewichtet)</span></div>
        <div class="agg-cell"><span class="aV">${w.politpro.wert == null ? '&ndash;' : ganz(w.politpro.wert)}</span><span class="aL">PolitPro<br>Wahltrend${w.politpro.wert == null ? ' (FDP nicht ausgewiesen)' : ''}</span></div>
        ${w.aggregatorExtra ? `<div class="agg-cell"><span class="aV">${ganz(w.aggregatorExtra.wert)}</span><span class="aL">${w.aggregatorExtra.label}</span></div>` : ''}
      </div>
    </div>`;

  const daten = {
    termin: w.termin, start: w.start, niveau: w.niveau, kompetenz, hatBundestrend: !istBund,
    startQuelle: !w.basis.length ? 'letztes Wahlergebnis, noch keine neue Umfrage' : `${institute}, zeitgewichtet${w.hatNd ? '; „nicht ausgewiesen“ = ' + de(nd, 1) + ' %' : ''}`,
    eigene: w.fruehereWahlen, juengste: g.vergleichswahlen, stimmung: g.stimmung,
  };
  const fernHinweis = w.fern ? `
    <div class="callout">
      <strong>Momentaufnahme, keine Prognose.</strong> Bis zur Wahl dauert es noch mehr als ein Jahr. Die Zahl sagt,
      wie es stünde, wenn in etwa drei bis sechs Monaten gewählt würde: So groß war der Abstand zwischen Umfrage und Wahl bei den Vergleichswahlen.
      Nur der Random Walk rechnet mit der tatsächlichen Restzeit.
    </div>` : '';

  return `<!DOCTYPE html>
<!-- Automatisch erzeugt aus fdp/_src – nicht von Hand ändern -->
<html lang="de">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${titel}</title>
  <meta name="description" content="${h1} Interaktive Simulation auf Basis aktueller Umfragen." />
  <script type="module" src="${istBund ? '' : '../'}_src/seite.js"></script>
</head>
<body>
  <a class="back-link" href="${root}index.html">&larr; Übersicht</a>

  <article>
    ${nav(w.kuerzel, wahlen)}
    <header class="post-header">
      <span class="kicker">${istBund ? 'Bundestagswahl' : w.name} · Monte-Carlo</span>
      <h1>${h1}</h1>
      <p class="lede">
        Eine interaktive Monte-Carlo-Simulation auf Basis aktueller Umfragen
        und historischer Wahlkampfentwicklungen. Alle Annahmen lassen sich
        direkt auf der Seite verändern.
      </p>
      <div class="meta">Stand: ${datum(g.stand)} · ${terminZeile} · ${w.terminFest ? '' : 'rund '}<span id="tage">${w.tage}</span> Tage bis zur Wahl</div>
    </header>

    <div class="hero-metric">
      <div class="stat">
        <div class="label">Basismodell · Einzugswahrscheinlichkeit</div>
        <div class="value ${farbe(p)}">${chance(p)}</div>
        <div class="sub">${w.fern ? 'Momentaufnahme, keine Prognose' : 'Historisches Monte-Carlo'}<br>Normalverteilung: ${chance(chanceA(w.start))}</div>
      </div>
      <div class="stat">
        <div class="label">${w.geschaetzt ? 'Startwert (geschätzt)' : w.basis.length ? 'Aktueller Umfrageschnitt' : 'Letztes Wahlergebnis'}</div>
        <div class="value">${pct(w.start, 2)}</div>
        <div class="sub">${!w.basis.length ? 'Noch keine Umfrage seit der Wahl' : w.geschaetzt ? 'FDP wird nicht einzeln ausgewiesen' : `Zeitgewichtet · ${nInst} · Halbwertszeit 60&nbsp;Tage`}</div>
      </div>
    </div>
    ${fernHinweis}
    ${politpro || ''}
    <p>
      Um die Fünfprozenthürde zu nehmen, müsste die FDP ihren Stimmenanteil von
      ${w.geschaetzt ? 'geschätzt ' : ''}${pct(w.start)} um etwa <strong>${Math.round((5 / w.start - 1) * 100)}&nbsp;%</strong> steigern.
      Bei der letzten Wahl am ${datum(w.letzteWahl.datum)} holte sie ${pct(w.letzteWahl.ergebnis)}.
      ${w.notiz ?? ''}
    </p>

    ${istBund ? `${h2('Alle Länder im Überblick', 'laender')}
    <p>Einzugschance bei der nächsten Landtagswahl: dieselben Modelle, jeweils mit den Daten des Landes.</p>
    ${uebersicht(wahlen)}` : ''}

    ${h2('Aktuelle Umfragelage')}
    <p>${istBund ? 'Jüngste Umfrage je Institut' : 'Die jüngsten veröffentlichten Umfragen zur Landtagswahl'}
      (Quelle: ${link(w.umfragenQuelle, 'wahlrecht.de')}, abgerufen am ${datum(g.stand)}):</p>
    ${umfrageTabelle(w, g)}
    <p>
      Aus der jeweils jüngsten Umfrage jedes Instituts seit der letzten Wahl (Halbwertszeit 60&nbsp;Tage) ergibt sich ein
      Startwert von <strong>${pct(w.start, 2)}</strong>. Das langfristige Mittel seit der letzten Wahl (höchstens 24&nbsp;Monate) liegt bei ${pct(w.niveau, 2)}.
    </p>

    ${istBund || w.hatNd ? `${h2('Was heißt &bdquo;nicht ausgewiesen&ldquo;?', 'nicht-ausgewiesen')}${istBund ? ndLang(nd) : ndKurz(w, nd)}` : ''}

    ${h2('Historische Kalibrierung')}
    <p>
      Wie hat sich die FDP zwischen Umfrage und Wahltag entwickelt? Zuerst die ${w.fruehereWahlen.length} früheren Wahlen
      ${istBund ? 'im Bund' : 'im Land'}, dann die sechs Landtagswahlen seit 2025, die auf allen Seiten gleich einfließen.
    </p>
    ${historie(w, g)}
    <p style="margin-top: 1.5rem;">
      Bei ${['keiner', 'einer', 'zwei', 'drei', 'vier', 'fünf', 'allen'][g.vergleichswahlen.filter(h => h.ergebnis < h.umfrage).length]} der sechs Landtagswahlen seit 2025 blieb die FDP unter ihrem früheren Umfragestand, und bei keiner schaffte sie den Einzug.
      ${w.kuerzel === 'nrw' ? 'NRW 2012 zeigt zwar, dass starke Aufholjagden möglich sind &ndash; aber eben als Ausnahmefall.' : ''}
    </p>

    ${h2('Modellrechner')}
    <p>
      Wähle ein Modell und eine Datenbasis &ndash; der Rechner zeigt, welche Werte eingeflossen sind, und berechnet
      die Einzugswahrscheinlichkeit live.
    </p>
    <ul>
      <li><strong>Normalverteilung:</strong> Startwert plus Prognoseunsicherheit.</li>
      <li><strong>Historisches Monte-Carlo:</strong> Jeder Durchlauf lost eine Vergleichswahl aus und überträgt deren relative Veränderung.</li>
      <li><strong>Random Walk:</strong> Der Wert schwankt täglich bis zum Wahltag und wird dabei zum langfristigen Umfragemittel gezogen (Halbwertszeit 440&nbsp;Tage). Schwankung und Rückkehr sind an die Abweichungen zwischen Umfrage und Ergebnis bei Landtagswahlen seit 2005 angepasst.</li>
    </ul>

    <div class="pickers">
      <div class="picker-group">
        <div class="picker-label">Modell</div>
        <div class="seg-ctrl" data-group="model">
          <button class="seg-btn" data-v="A">Normalverteilung</button>
          <button class="seg-btn active" data-v="B">Historisches Monte-Carlo</button>
          <button class="seg-btn" data-v="C">Random Walk</button>
        </div>
      </div>
      <div class="picker-group">
        <div class="picker-label">Datenbasis</div>
        <div class="seg-ctrl" data-group="data">
          <button class="seg-btn active" data-v="basic">Umfragen + historische Wahlen</button>
          <button class="seg-btn" data-v="ext">${labelExt}</button>
          <button class="seg-btn" data-v="stim">+ politische Stimmung</button>
        </div>
      </div>
    </div>

    <div class="data-card">
      <div class="dc-title">Eingeflossene Daten</div>
      <ul class="dc-items" id="dc-items"></ul>
    </div>

    <div class="widget">
      <div class="widget-title" id="widget-title"></div>
      <div class="controls">
        ${[
    regler('mu', 'mu', 'Startwert heute', '&#8239;%', `min="0.5" max="8" step="0.01" value="${w.start}"`),
    regler('sigA', 'sigA', 'Prognoseunsicherheit σ', '&#8239;Pp.', 'min="0.5" max="4" step="0.1"'),
    regler('sigB', 'sigB', 'Unsicherheit Startwert σ₀', '&#8239;Pp.', `min="0.1" max="1.5" step="0.05" value="${SIG_START}"`),
    regler('wOld', 'w', `Gewicht früherer Wahlen ${istBund ? 'im Bund' : 'im Land'}`, '&#8239;%', `min="0" max="100" step="1" value="${W_ALT * 100}"`),
    regler('sigDay', 'sigDay', 'Tagesvolatilität σ<sub>Tag</sub>', '&#8239;Pp.', 'min="0.05" max="0.6" step="0.01"'),
    regler('drift', 'drift', 'Täglicher Drift', '&#8239;Pp.', 'min="-0.03" max="0.03" step="0.001" value="0"'),
    regler('bund', 'bund', 'FDP Bundestrend', '&#8239;%', `min="2" max="10" step="0.1" value="${bund.start.toFixed(1)}"`),
    regler('komp', 'komp', 'FDP Kompetenz-Index', '', `min="5" max="30" step="1" value="${kompetenz ?? 12}"`),
    regler('impuls', 'impuls', 'Wahlkampf-Impuls', '&#8239;Pp.', 'min="-2" max="3" step="0.1" value="0"'),
    regler('stim', 'stim', 'Politische Stimmung FDP (bundesweit)', '&#8239;%', 'min="1" max="8" step="0.1" value="3.3"', `
          <canvas id="stim-chart" width="300" height="80" style="width:100%;height:80px;margin-top:0.5rem;"></canvas>
          <div class="hist-caption" style="margin-top:0.3rem;">Politbarometer-Stimmung FDP seit 2024 (${g.stimmung.length} Erhebungen). Gelb: aktueller Slider-Wert.</div>`),
  ].join('')}
        <div class="control" data-slot="nSim">
          <label>Anzahl Simulationen</label>
          <div class="button-row">
            <button class="btn" data-n="10000">10k</button>
            <button class="btn active" data-n="100000">100k</button>
            <button class="btn" data-n="1000000">1&nbsp;Mio.</button>
          </div>
        </div>
      </div>

      <div class="live-result">
        <div class="cell"><div class="l">P(Einzug ≥ 5&#8239;%)</div><div class="v hero" id="m-prob">–</div></div>
        <div class="cell"><div class="l" id="m-l2">Median-Ergebnis</div><div class="v" id="m-m2">–</div></div>
        <div class="cell"><div class="l" id="m-l3">Erwartungswert</div><div class="v" id="m-m3">–</div></div>
      </div>

      <canvas id="canvas-main"></canvas>
      <div class="hist-caption" id="main-caption"></div>
      <canvas id="canvas-main-aux" class="paths" style="margin-top:0.8rem; display:none;"></canvas>
      <div class="hist-caption" id="main-caption-aux" style="display:none;">Histogramm der Endwerte am Wahltag.</div>
    </div>

    ${h2('Sensitivitätsanalyse')}
    <p>
      Entscheidend ist, wie stark man die früheren Wahlen ${istBund ? 'im Bund' : 'im Land'} gegenüber den
      enttäuschenden Landtagswahlen seit 2025 gewichtet.
    </p>
    <div class="scenarios">${szenarien.join('\n      ')}</div>

    ${h2('Wie belastbar ist das?')}
    <p>
      <strong>Rückblick:</strong> Bei 22 Landtagswahlen seit 2005 stand die FDP drei bis sechs Monate vorher zwischen 2 und 4,5&nbsp;%.
      Fünfmal schaffte sie den Einzug (23&nbsp;%). Mit den damals verfügbaren Daten hätte die Normalverteilung im Schnitt 17&nbsp;% angegeben,
      das historische Monte-Carlo 15&nbsp;%. Beide sind also eher zu vorsichtig, und die Normalverteilung traf die Einzelfälle besser
      (Brier-Wert ${BRIER_A} gegen ${BRIER_B}, kleiner ist besser).
    </p>
    <p>Viele Durchläufe reduzieren den Zufallsfehler, aber nicht die Unsicherheit der Annahmen:</p>
    <ul>
      <li>Nur ${nAlle} historische Vergleichswahlen; ihre Gewichtung ist eine Modellentscheidung.</li>
      <li>Kandidateneffekte, Bundespolitik im Wahlkampf und taktische Zweitstimmen sind nicht separat modelliert.</li>
      <li>Kleine Parteien schwanken in Prozentpunkten weniger als große. σ und Tagesvolatilität sind deshalb auf den Startwert skaliert.</li>
      ${w.geschaetzt ? '<li>Der Startwert ist kein Messwert, sondern aus vergleichbaren Fällen geschätzt.</li>' : ''}
      ${w.basis.length === 1 ? '<li>Seit der letzten Wahl hat nur ein einziges Institut im Land gefragt.</li>' : ''}
    </ul>

    <h2>Fazit</h2>
    <p>
      Das Basismodell sieht die Chance der FDP auf ${imParlament ? 'den Wiedereinzug' : 'die Rückkehr'} in ${w.parlament}
      ${w.fern ? 'nach heutigem Stand ' : ''}bei <strong>${chance(p)}</strong>${pMax < 0.001 ? ', auch in allen anderen Szenarien liegt sie unter 0,1&nbsp;%' : `, mit einem Korridor von
      ${chance(pMin)} (sehr pessimistisch) bis ${chance(pMax)} (optimistisch)`}.
      Die einfachere Normalverteilung kommt auf ${chance(chanceA(w.start))}. Der Abstand zeigt, wie stark das
      Ergebnis von wenigen Vergleichswahlen abhängt.
    </p>

    <h2>Quellen</h2>
    <ul class="source-list">
      <li>Umfragen und Wahlergebnisse: ${link(w.umfragenQuelle, 'wahlrecht.de')}</li>
      ${istBund ? '' : `<li>FDP-Bundestrend: ${link(bund.umfragenQuelle, 'wahlrecht.de · Sonntagsfrage Bundestagswahl')}</li>`}
      <li>Vergleichswahlen seit 2025: ${link('https://www.wahlrecht.de/umfragen/landtage/', 'wahlrecht.de · Landtagswahlen')}</li>
      <li>Politische Stimmung: ${link('https://www.wahlrecht.de/umfragen/politbarometer/stimmung.htm', 'wahlrecht.de · Politbarometer')} (Rohdaten der Forschungsgruppe Wahlen, nur gewichtet)</li>
      <li>Wahltermine: ${link('https://www.wahlrecht.de/termine.htm', 'wahlrecht.de')}</li>
      ${w.politpro ? `<li>Aggregator: ${link(w.politpro.url, 'PolitPro')}</li>` : ''}
      ${w.quellen.filter(q => !q.startsWith('Aggregatoren') || w.aggregatorExtra).map(q => `<li>${q}</li>`).join('\n      ')}
    </ul>

    <footer class="post-footer">
      Alle Berechnungen laufen im Browser. Verwandt: <a href="${root}blog/mft-und-die-zukunft-der-liberalen/index.html">MFT und die Zukunft der Liberalen</a>.
    </footer>
  </article>
  <script type="application/json" id="wahldaten">${JSON.stringify(daten).replace(/</g, '\\u003c')}</script>
</body>
</html>
`;
}

export function erzeugeSeiten() {
  const g = lade('gemeinsam');
  const bund = berechne(lade('bund'), g);
  const wahlen = LAENDER.map(k => berechne(lade(k), g));
  const dateien = {};
  for (const w of [bund, ...wahlen]) {
    const rel = w.kuerzel === 'bund' ? 'index.html' : `${w.kuerzel}/index.html`;
    const pfad = resolve(ZIEL, rel);
    mkdirSync(dirname(pfad), { recursive: true });
    writeFileSync(pfad, seite(w, g, wahlen, bund));
    dateien[`fdp/${rel.replace(/\.html$/, '')}`] = pfad;
  }
  return dateien;
}
