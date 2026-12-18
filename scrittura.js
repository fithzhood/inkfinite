'use strict';
// Lavagna a voce: la scrittura dell'insegnante, raccolta con scrittura.html.
// Ogni segno ha tre versioni, che si alternano. Misure in altezze di maiuscola: y = 0 in cima, y = 1 sulla riga.

window.Scrittura = (function () {
  const ALTEZZA = 0.72, SPESSORE = 0.085;                          // maiuscola e tratto, rispetto al corpo del testo
  const BASE = 0.93, RIGA = 1.25;                                  // nel testo: riga di base e interlinea
  const dati = new Map(), fatti = new Map();

  // ─── Dai punti presi sul tablet a curve pulite ─────────────────────────────
  function sfoltisci(p, e) {                                       // Douglas-Peucker
    if (p.length < 3) return p;
    const a = p[0], b = p[p.length - 1], l = Math.hypot(b.x - a.x, b.y - a.y);
    let k = 0, m = 0;
    for (let i = 1; i < p.length - 1; i++) {
      const d = l < 1e-6 ? Math.hypot(p[i].x - a.x, p[i].y - a.y) : Math.abs((b.x - a.x) * (a.y - p[i].y) - (a.x - p[i].x) * (b.y - a.y)) / l;
      if (d > m) { m = d; k = i; }
    }
    return m < e ? [a, b] : [...sfoltisci(p.slice(0, k + 1), e).slice(0, -1), ...sfoltisci(p.slice(k), e)];
  }
  function pulisci(t) {
    const p = t.map(([x, y]) => ({ x, y }));
    const q = p.map((b, i) => !i || i === p.length - 1 ? b : { x: (p[i - 1].x + 2 * b.x + p[i + 1].x) / 4, y: (p[i - 1].y + 2 * b.y + p[i + 1].y) / 4 });
    return sfoltisci(q, 0.006);
  }
  function carica(d) {
    dati.clear(); fatti.clear();
    for (const [c, v] of Object.entries(d.glifi || {})) {
      const buone = v.filter(t => t.length).map(t => t.map(pulisci));
      if (buone.length) dati.set(c, buone);
    }
    api.pronta = api.attiva = dati.size > 40;
  }

  // ─── Segni ─────────────────────────────────────────────────────────────────
  const P = s => s.split(' ').map(q => { const [x, y] = q.split(',').map(Number); return { x, y }; });
  const L = (...t) => () => t.map(P);                              // segno fatto di righe
  const muta = (s, f) => s.map(t => t.map(f));
  const lati = s => { const p = s.flat(), q = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }; for (const a of p) { q.x0 = Math.min(q.x0, a.x); q.x1 = Math.max(q.x1, a.x); q.y0 = Math.min(q.y0, a.y); q.y1 = Math.max(q.y1, a.y); } return q; };
  const UGUALI = {
    '-': '−', '–': '−', '—': '−', '‐': '−', '’': "'", '‘': "'", '`': "'", '′': "'", '“': '"', '”': '"', '„': '"', '«': '"', '»': '"', '⋅': '·', '∙': '·', '•': '·',
    'ϵ': 'ε', 'ϕ': 'φ', 'ϑ': 'θ', 'ϱ': 'ρ', 'ς': 'σ', 'µ': 'μ', '∆': 'Δ', '△': 'Δ', 'Ω': 'Ω', '∑': 'Σ', 'Λ': '∧', 'ν': 'v', 'κ': 'k', 'χ': 'x', 'ℓ': 'l', '∘': '°', '⩽': '≤', '⩾': '≥',
    '⟶': '→', '⟹': '⇒', '⟵': '←', '⟷': '↔', '⟺': '⇔', '∣': '|', '‖': '∥', '⋯': '…', '∗': '*', '∖': '\\', 'α': 'α', 'Α': 'A', 'Β': 'B', '˜': '~', '∼': '~', 'ˆ': '^', 'ˉ': '¯',
  };
  const meta = (c, v) => { const q = lati(dati.get(c)[v % dati.get(c).length]); return (q.x0 + q.x1) / 2; };
  const D = (c, v) => { const s = dati.get(c); return s ? s[v % s.length] : []; };
  const specchio = (c, v) => muta(D(c, v), p => ({ x: -p.x, y: p.y }));
  const sposta = (s, dx, dy = 0) => muta(s, p => ({ x: p.x + dx, y: p.y + dy }));
  const conAsta = (c, x) => v => { const s = D(c, v), q = lati(s); return [...s, [{ x: q.x0 + x, y: q.y0 + 0.08 }, { x: q.x0 + x + 0.01, y: q.y1 - 0.06 }]]; };
  // Quel che la pagina non chiede si compone con i segni che ci sono
  const COMPOSTI = {
    '|': L('0,-.1 .01,.5 0,1.12'), '∥': L('0,-.1 0,1.12', '.2,-.1 .2,1.12'), '\\': v => specchio('/', v), '¯': L('0,.5 .6,.48'), '^': L('0,.3 .25,0 .5,.3'), '˙': v => D('.', v), '¨': v => [...D('.', v), ...sposta(D('.', v + 1), 0.3)],
    '~': L('0,.56 .1,.45 .22,.43 .36,.52 .5,.55 .62,.42'), '≈': L('0,.46 .1,.35 .22,.33 .36,.42 .5,.45 .62,.32', '0,.72 .1,.61 .22,.59 .36,.68 .5,.71 .62,.58'), '≡': L('0,.3 .55,.29', '.01,.5 .54,.5', '0,.7 .55,.69'),
    '≃': L('0,.4 .1,.3 .22,.28 .36,.36 .5,.38 .62,.27', '0,.66 .6,.65'), '…': v => [0, 1, 2].flatMap(i => sposta(D('.', v + i), i * 0.34 - meta('.', v + i))), '⋮': L('0,.1 .03,.1', '0,.5 .03,.5', '0,.9 .03,.9'),
    '∏': L('0,.04 .96,0', '.2,.04 .18,1', '.76,.02 .78,1'), 'Π': L('0,.04 .8,0', '.12,.04 .1,1', '.66,.02 .68,1'), 'Γ': L('.02,1 0,.02 .55,0'), '⟨': L('.28,-.1 0,.5 .28,1.12'), '⟩': L('0,-.1 .28,.5 0,1.12'),
    '←': v => specchio('→', v), '↔': v => { const s = D('→', v), q = lati(s), d = q.x0 + q.x1; return [...s, ...muta(s.slice(1), p => ({ x: d - p.x, y: p.y }))]; }, '⇔': v => { const s = D('⇒', v), q = lati(s), d = q.x0 + q.x1; return [...s, ...muta(s, p => ({ x: d - p.x - 0.12, y: p.y }))]; },
    '↑': L('.2,1 .2,0', '0,.26 .2,0 .4,.26'), '↓': L('.2,0 .2,1', '0,.74 .2,1 .4,.74'), '↦': L('0,.5 .8,.49', '.6,.3 .82,.49 .6,.68', '0,.3 0,.7'),
    '∓': v => { const s = D('±', v), q = lati(s); return muta(s, p => ({ x: p.x, y: q.y0 + q.y1 - p.y })); }, '÷': L('0,.5 .6,.49', '.3,.22 .32,.23', '.3,.77 .32,.78'), '*': L('.2,0 .2,.44', '0,.1 .4,.34', '.4,.1 0,.34'),
    '∉': v => { const s = D('∈', v), q = lati(s); return [...s, [{ x: q.x1 - 0.02, y: q.y0 - 0.1 }, { x: q.x0 + 0.08, y: q.y1 + 0.1 }]]; }, '⊥': L('.35,.1 .35,1', '0,1 .7,.99'), '∠': L('.6,.15 0,1 .7,.99'),
    '⊂': L('.6,.22 .2,.25 0,.55 .2,.86 .62,.88'), '⊃': L('0,.22 .4,.25 .6,.55 .4,.86 0,.88'), '⊆': L('.6,.1 .2,.13 0,.4 .2,.7 .62,.72', '0,.98 .62,.97'), '⊇': L('0,.1 .4,.13 .6,.4 .4,.7 0,.72', '0,.98 .62,.97'),
    'ℕ': conAsta('N', 0.12), 'ℤ': v => { const s = D('Z', v), q = lati(s); return [...s, [{ x: q.x1 - 0.2, y: q.y0 + 0.06 }, { x: q.x0 - 0.04, y: q.y1 - 0.06 }]]; }, 'ℚ': conAsta('O', 0.14), 'ℂ': conAsta('C', 0.14),
    'Φ': v => { const s = D('O', v), q = lati(s); return [...muta(s, p => ({ x: p.x, y: 0.2 + p.y * 0.6 })), [{ x: (q.x0 + q.x1) / 2, y: 0 }, { x: (q.x0 + q.x1) / 2, y: 1 }]]; }, 'Θ': v => { const s = D('O', v), q = lati(s); return [...s, [{ x: q.x0 + 0.15, y: 0.5 }, { x: q.x1 - 0.15, y: 0.5 }]]; },
    'ı': v => D('i', v).slice(0, 1), 'η': v => { const s = D('n', v), q = lati(s); return [...s, [{ x: q.x1, y: 0.98 }, { x: q.x1 - 0.02, y: 1.34 }]]; },
    '€': v => { const s = D('C', v), q = lati(s); return [...s, [{ x: q.x0 - 0.12, y: 0.42 }, { x: q.x0 + 0.4, y: 0.41 }], [{ x: q.x0 - 0.12, y: 0.6 }, { x: q.x0 + 0.36, y: 0.59 }]]; },
  };
  const ACCENTI = { '̀': '0,0 .16,.16', '́': '.16,0 0,.16', '̂': '0,.16 .12,0 .24,.16', '̈': '0,.08 .02,.09|.22,.08 .24,.09' };

  // c, versione → { s: tratti con la sinistra in x = 0, w, y0, y1 }; null se non lo sa scrivere
  function segno(c, v = 0) {
    c = dati.has(c) ? c : UGUALI[c] || c;
    const k = c + (v % 3);
    if (fatti.has(k)) return fatti.get(k);
    let s = dati.has(c) ? D(c, v) : COMPOSTI[c] ? COMPOSTI[c](v) : null;
    if (!s) {                                                      // lettera accentata che manca: lettera più accento
      const [b, a, altro] = c.normalize('NFD');
      if (a && !altro && ACCENTI[a] && dati.has(b)) { const q = lati(D(b, v)), t = ACCENTI[a].split('|').map(P); s = [...D(b, v), ...sposta(t, (q.x0 + q.x1) / 2 - 0.08, q.y0 - 0.26)]; }
    }
    let g = null;
    if (s && s.length) { const q = lati(s); g = { s: sposta(s, -q.x0), w: q.x1 - q.x0, y0: q.y0, y1: q.y1 }; }
    fatti.set(k, g);
    return g;
  }

  // ─── Curve ─────────────────────────────────────────────────────────────────
  function aggiungi(via, t, f) {                                   // morbida: passa per i punti di mezzo
    const p = t.map(f);
    via.moveTo(p[0].x, p[0].y);
    for (let i = 1; i < p.length - 1; i++) { const u = i === p.length - 2, q = p[i + 1]; via.quadraticCurveTo(p[i].x, p[i].y, u ? q.x : (p[i].x + q.x) / 2, u ? q.y : (p[i].y + q.y) / 2); }
    if (p.length < 3) via.lineTo(p[p.length - 1].x + (p.length < 2 ? 0.01 : 0), p[p.length - 1].y);
  }
  // Tratti che condividono colore e spessore finiscono nello stesso tracciato
  function raccolta() {
    const m = new Map();
    return {
      metti(t, f, c, w) { const k = `${c || ''}|${w}`; if (!m.has(k)) m.set(k, { path: new Path2D(), c, w }); aggiungi(m.get(k).path, t, f); },
      fine: () => [...m.values()],
    };
  }

  // ─── Testo ─────────────────────────────────────────────────────────────────
  const semina = s => { let h = 7; for (const c of s) h = (h * 31 + c.codePointAt(0)) >>> 0; return h; };
  const STACCO = 0.17, SPAZIO = 0.52;
  const misura = document.createElement('canvas').getContext('2d');
  const STAMPA = `${100}px system-ui,-apple-system,sans-serif`;
  // Una riga: dove cade ogni segno, in altezze di maiuscola
  function riga(s) {
    const pezzi = [], visti = {}, h = semina(s.trim());
    let x = 0, primo = true;
    for (const c of s.normalize('NFC')) {
      if (/\s/.test(c)) { x += primo ? SPAZIO : SPAZIO - STACCO; primo = true; continue; }
      const n = visti[c] = (visti[c] ?? h % 3) + 1, g = segno(c, n);
      if (g) { pezzi.push({ g, x }); x += g.w + STACCO; }
      else { misura.font = STAMPA; const w = misura.measureText(c).width / 100 / ALTEZZA; pezzi.push({ c, x }); x += w + STACCO / 2; }
      primo = false;
    }
    return { pezzi, w: primo ? x : x - STACCO };
  }
  const larghezza = (s, corpo) => riga(s).w * ALTEZZA * corpo;
  // Testo come «formula» già impaginata, in un corpo da 100
  function testo(s, grosso = 1) {
    const k = 100 * ALTEZZA, righe = s.split('\n').map(riga), r = raccolta(), f = { w: Math.max(1, ...righe.map(q => q.w * k)), h: righe.length * RIGA * 100, glifi: [], righe: [], segni: [], eq: null, base: BASE * 100 };
    righe.forEach((q, i) => {
      const y = (BASE + i * RIGA) * 100;
      for (const { g, c, x } of q.pezzi) {
        if (g) for (const t of g.s) r.metti(t, p => ({ x: (x + p.x) * k, y: y + (p.y - 1) * k }), undefined, SPESSORE * 100 * grosso);
        else f.glifi.push({ t: c, font: STAMPA, x: x * k, y });
      }
    });
    f.mano = r.fine();
    return f;
  }

  // ─── Formule ───────────────────────────────────────────────────────────────
  // KaTeX continua a decidere dove va ogni cosa, ma con le larghezze dei segni scritti a mano.
  const ASSE = 0.25;                                               // altezza dell'asse delle frazioni, in em
  const SULL_ASSE = new Set('+−=≠<>≤≥±∓×÷·→←↔⇒⇔↦≈~≡≃∞…');
  const GRANDI = { '∈': 1.25, '∉': 1.25, '+': 1.3, '−': 1.3, '±': 1.2, '=': 1.3, '≠': 1.15, '<': 1.25, '>': 1.25, '≤': 1.2, '≥': 1.2 };
  const DA_STIRARE = new Set('()[]{}|∥⟨⟩Σ∏∫^~¯˙¨°');
  const PEZZI = { '⎧': '{', '⎨': '{', '⎩': '{', '⎫': '}', '⎬': '}', '⎭': '}', '⎛': '(', '⎜': '(', '⎝': '(', '⎞': ')', '⎟': ')', '⎠': ')', '⎡': '[', '⎢': '[', '⎣': '[', '⎤': ']', '⎥': ']', '⎦': ']', '∣': '|', '∥': '∥' };
  const DOPPIE = { R: 'ℝ', N: 'ℕ', Z: 'ℤ', Q: 'ℚ', C: 'ℂ' };
  const NON = '';

  // Prima della misura: ogni lettera in una scatola larga quanto il segno a mano
  function prepara(radice, seme) {
    const w = document.createTreeWalker(radice, NodeFilter.SHOW_TEXT), nodi = [], visti = {}, h = semina(seme);
    for (let n; (n = w.nextNode());) if (n.data.replace(/​/g, '')) nodi.push(n);
    for (const d of radice.querySelectorAll('.delimsizing.mult')) { const s = d.querySelector('svg'), l = s && s.viewBox.baseVal.width; if (l === 333) d._segno = '|'; else if (l === 556) d._segno = '∥'; }   // barre senza testo
    let non = false;
    for (const n of nodi) {
      const p = n.parentElement;
      if (p.closest('.delimsizing.mult')) { const d = p.closest('.delimsizing.mult'); d._segno = d._segno || PEZZI[n.data.replace(/​/g, '')[0]]; n._via = !!d._segno; continue; }
      if (n.data.includes(NON)) { non = true; n._via = true; continue; }
      const ams = /AMS/.test(getComputedStyle(p).fontFamily), accento = !!p.closest('.accent-body');
      const pezzi = document.createDocumentFragment();
      for (let c of n.data.replace(/​/g, '')) {
        const el = document.createElement('span');
        el.textContent = c;
        if (/\s/.test(c)) { el.style.cssText = 'display:inline-block;width:.34em'; pezzi.append(el); continue; }
        if (ams && DOPPIE[c]) c = DOPPIE[c];
        if (non) { c = { '=': '≠', '∈': '∉', '∃': '∄' }[c] || c; non = false; }
        if (!dati.has(c)) c = UGUALI[c] || c;
        const v = visti[c] = (visti[c] ?? h % 3) + 1, g = segno(c, v);
        if (g) {
          el._g = g; el._c = c;
          el._stira = DA_STIRARE.has(c) && (c !== 'Σ' || el.textContent === '∑') && (accento || !'~¯˙¨^'.includes(c));
          if (!el._stira) { el._k = GRANDI[c] || 1; el._b = SULL_ASSE.has(c) && parseFloat(getComputedStyle(p).fontSize) > 90 ? 0.04 : 0.085; el.style.cssText = `display:inline-block;width:${((g.w * el._k + 2 * el._b) * ALTEZZA).toFixed(4)}em`; }
        }
        pezzi.append(el);
      }
      p.replaceChild(pezzi, n);
    }
  }
  const stira = (g, r) => { const dritto = g.w < 0.06, kx = dritto ? 1 : (r.x1 - r.x0) / g.w, ky = (r.y1 - r.y0) / (g.y1 - g.y0 || 1), x0 = dritto ? (r.x0 + r.x1) / 2 : r.x0; return p => ({ x: x0 + p.x * kx, y: r.y0 + (p.y - g.y0) * ky }); };
  // Un segno già misurato: x della scatola, y della riga di base, corpo in px, m = misura del carattere di KaTeX
  function scrivi(r, el, x, y, corpo, m, c, w) {
    const g = el._g, k = corpo * ALTEZZA;
    let f;
    if (el._stira) f = stira(g, { x0: x - m.actualBoundingBoxLeft, x1: x + m.actualBoundingBoxRight, y0: y - m.actualBoundingBoxAscent, y1: y + m.actualBoundingBoxDescent });
    else {
      const q = k * el._k, dy = SULL_ASSE.has(el._c) ? y - ASSE * corpo - (g.y0 + g.y1) / 2 * q : y - q;
      f = p => ({ x: x + el._b * k + p.x * q, y: dy + p.y * q });
    }
    for (const t of g.s) r.metti(t, f, c, w);
  }
  function linea(r, a, b, c, w, n) {                               // una riga tirata a mano: appena storta
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1, s = [0.6, -0.8, 0.9, -0.5][n % 4] * Math.min(1.6, l * 0.02), u = { x: -(b.y - a.y) / l, y: (b.x - a.x) / l };
    r.metti([{ x: a.x + u.x * s, y: a.y + u.y * s }, { x: (a.x + b.x) / 2 - u.x * s, y: (a.y + b.y) / 2 - u.y * s }, { x: b.x + u.x * s * 0.6, y: b.y + u.y * s * 0.6 }], p => p, c, w);
  }
  function radice(r, q, corpo, c, w, n) {                          // q: il riquadro del segno di radice di KaTeX
    const s = D('√', n)[0] || P('0,.6 .1,.5 .25,1 .5,0'), l = lati([s]), fine = s.findIndex(p => p.y < l.y0 + 0.05), g = fine > 1 ? s.slice(0, fine + 1) : s, e = lati([g]);
    const x0 = q.x0 + corpo * 0.06, x1 = q.x0 + corpo * 0.76, su = q.y0 + corpo * 0.07, giu = q.y1 - corpo * 0.04, p = g.map(a => ({ x: x0 + (a.x - e.x0) / (e.x1 - e.x0) * (x1 - x0), y: su + (a.y - e.y0) / (e.y1 - e.y0) * (giu - su) }));
    r.metti(p, a => a, c, w);
    linea(r, p[p.length - 1], { x: q.x1 + corpo * 0.04, y: su - corpo * 0.01 }, c, w, n);
  }
  function frecciaSopra(r, q, corpo, c, w) {
    const y = q.y0 + corpo * 0.09, h = corpo * 0.085;
    r.metti([{ x: q.x0, y: y + 1 }, { x: (q.x0 + q.x1) / 2, y: y - 0.6 }, { x: q.x1, y }], p => p, c, w);
    r.metti([{ x: q.x1 - h * 1.3, y: y - h }, { x: q.x1, y }], p => p, c, w); r.metti([{ x: q.x1, y }, { x: q.x1 - h * 1.3, y: y + h }], p => p, c, w);
  }

  function cappello(r, q, corpo, c, w) {
    const y = q.y0 + corpo * 0.22;
    r.metti([{ x: q.x0, y }, { x: (q.x0 + q.x1) / 2, y: y - corpo * 0.17 }], p => p, c, w); r.metti([{ x: (q.x0 + q.x1) / 2, y: y - corpo * 0.17 }, { x: q.x1, y: y + 1 }], p => p, c, w);
  }

  const api = { pronta: false, attiva: false, carica, segno, testo, larghezza, raccolta, prepara, scrivi, stira, linea, radice, frecciaSopra, cappello, SPESSORE, BASE, SULL_ASSE, lati };
  return api;
})();
