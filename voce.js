'use strict';
// Lavagna a voce: riceve i comandi di Claude dal PC, calcola figure e posizioni
// e li aggiunge alla pagina come forme normali di Inkfinite.
// Compare solo se la pagina è servita da lavagna_voce.py.

window.Voce = (function () {
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));
  const gradi = a => a * Math.PI / 180;

  // ─── Colori e caratteri ────────────────────────────────────────────────────
  // I nomi detti a voce diventano i colori della tavolozza, diversa su fondo scuro e chiaro
  const TINTE = {
    bianco: ['#FFFFFF', '#111111'], rosso: ['#FF4444', '#CC0000'], blu: ['#55BBFF', '#0055AA'], verde: ['#7BB850', '#4E8A22'], giallo: ['#FFEE44', '#AA8800'],
    arancione: ['#FF9900', '#C96A00'], corallo: ['#FF7F66', '#D9482B'], mattone: ['#C4553B', '#93351D'], bordeaux: ['#B03050', '#7A1330'],
    oro: ['#F2C230', '#9A7400'], ocra: ['#D9A441', '#96690F'], pesca: ['#FFC49B', '#D98A52'], beige: ['#E6D3AE', '#A58F60'], crema: ['#FFF3CF', '#C9B26E'], marrone: ['#B5651D', '#7B3F1A'],
    lime: ['#C6E83A', '#7C9A00'], oliva: ['#A5A04A', '#6B6A1E'], menta: ['#9BE8B8', '#2F9E66'], smeraldo: ['#1FB871', '#0B7A48'], turchese: ['#2FD6C3', '#0B8F82'], petrolio: ['#2C8C99', '#0E5A66'],
    azzurro: ['#8FD6FF', '#2D86C9'], celeste: ['#BCE6FA', '#5AA3C7'], indaco: ['#6F7DFF', '#3A3FB8'],
    viola: ['#A97BFF', '#6A35C9'], lilla: ['#CDB4F5', '#8A66C2'], fucsia: ['#CF5A99', '#A8326F'], rosa: ['#FF9EC7', '#D6558F'],
    grigio: ['#999999', '#777777'], argento: ['#C9CED6', '#9AA0A8'],
    griglia: ['#3A3A3A', '#D4D4D4'], griglia2: ['#8A8A8A', '#767676'],
  };
  const ALTRI = { nero: 'bianco', magenta: 'fucsia', arancio: 'arancione', dorato: 'oro', sabbia: 'beige', ciano: 'turchese', acquamarina: 'turchese', terracotta: 'mattone', vinaccia: 'bordeaux', porpora: 'fucsia', lavanda: 'lilla', salmone: 'corallo' };
  let chiaro = false;                                              // sfondo della pagina su cui si sta disegnando
  const mescola = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.substr(i, 2), 16) * (1 - t) + parseInt(b.substr(i, 2), 16) * t).toString(16).padStart(2, '0')).join('').toUpperCase();
  const TONI = { chiar: ['#FFFFFF', 0.45], scur: ['#000000', 0.42] };
  // «rosse», «verde-scuro», «grigio chiaro» → nome della tinta e tono; detto: la parola senza tono, al singolare
  function leggiTinta(nome, dove = k => TINTE[ALTRI[k] || k]) {
    const tutto = String(nome || '').toLowerCase().trim().replace(/[\s_-]+/g, ''), m = tutto.match(/^(.{3,}?)(chiar|scur)[oaie]$/);
    for (const [n, tono] of [[tutto, ''], ...(m ? [[m[1], m[2]]] : [])]) {
      const r = n.replace(/h?[aeio]$/, ''), detto = [n, n + 'o', r + 'o', r + 'e', r + 'a'].find(k => /^[a-zà-ù]/.test(k) && dove(k));
      if (detto) return { detto, k: ALTRI[detto] || detto, tono };
    }
    return null;
  }
  const inTinta = (k, tono, c) => tono && TINTE[k] ? mescola(TINTE[k][c], ...TONI[tono]) : TINTE[k][c];
  function tinta(nome) {
    const q = leggiTinta(nome);
    return q ? inTinta(q.k, q.tono, chiaro ? 1 : 0) : /^#[0-9a-f]{6}$/i.test(nome) ? nome : null;
  }
  const colore = nome => tinta(nome) || TINTE.bianco[chiaro ? 1 : 0];
  // Dentro le zone colorate i colori sono quelli veri, uguali su ogni sfondo (vera: non cambiano con lui): bianco, nero, giallo sole.
  // Per linee e scritte, invece, si adattano per restare leggibili
  function pieno(nome) { const q = leggiTinta(nome); return !q ? colore(nome) : !q.tono && { nero: '#111111', bianco: '#FFFFFF' }[q.detto] || inTinta(q.k, q.tono, 0); }
  const NORMALE = 'system-ui,-apple-system,sans-serif';
  const CARATTERI = {
    normale: '', stampatello: '', stampato: '', stampa: '', gesso: '"Segoe Print","Comic Sans MS",cursive', corsivo: '"Segoe Script","Lucida Handwriting",cursive',
    fumetto: '"Comic Sans MS",cursive', libro: 'Georgia,"Times New Roman",serif', elegante: '"Palatino Linotype",Georgia,serif', macchina: 'Consolas,"Courier New",monospace', grosso: '"Arial Black",Impact,sans-serif',
  };
  const MIA = /^(la )?(mia|mio|mano|a mano|scrittura|calligrafia|mia scrittura|mia calligrafia)$/i;   // la scrittura dell'insegnante: va chiesta, di partenza si scrive in stampato
  const carattere = f => !f || MIA.test(f) ? undefined : CARATTERI[f.toLowerCase()] ?? `"${f.replace(/["\\]/g, '')}",${NORMALE}`;
  const scrittura = (c, s) => `${s.peso || ''} ${c}px ${s.font || NORMALE}`;

  // ─── Formule ───────────────────────────────────────────────────────────────
  // KaTeX impagina in un riquadro nascosto, a corpo 100 px; da lì si leggono
  // posizione e carattere di ogni segno, che poi il canvas ridisegna da sé.
  const CORPO = 100;
  const RELAZIONI = /^[=≈≠<>≤≥≃∼≡⇒→⟹]/;
  const formuleFatte = new Map();
  const misura = document.createElement('canvas').getContext('2d');
  let prova = null;

  // "2\\pi/3": la barra raddoppiata per sbaglio sarebbe un a capo. Resta com'è nelle matrici e nei sistemi
  const unaBarra = t => /\\begin|\\substack/.test(t) ? t : t.replace(/(?<!\\)\\\\(?=(?:pi|[dt]?frac|sqrt|text|textcolor|color|mathbb|vec|bar|hat|overline|left|right|sin|sen|cos|tan|tg|cot|arc[a-z]+|log|ln|lim|int|sum|infty|alpha|beta|gamma|delta|Delta|theta|vartheta|lambda|mu|rho|sigma|phi|varphi|omega|circ|cdot|times|pm|mp|le|leq|ge|geq|ne|neq|approx|equiv|in|notin|cup|cap|to|quad|qquad)(?![a-zA-Z]))/g, '\\');
  function impagina(tex) {
    tex = unaBarra(tex);
    tex = tex.replace(/\\(textcolor|color)\{\s*([a-zà-ù][a-zà-ù\s-]*?)\s*\}/gi, (t, c, n) => `\\${c}{${colore(n)}}`);
    const S = Scrittura.attiva && Scrittura, chiave = (S ? 'mano ' : '') + tex;
    if (formuleFatte.has(chiave)) return formuleFatte.get(chiave);
    if (!prova) { prova = document.createElement('div'); prova.id = 'voce-prova'; document.body.appendChild(prova); }
    katex.render('\\displaystyle ' + tex, prova, {
      output: 'html', strict: false, throwOnError: true,
      macros: { '\\sen': '\\operatorname{sen}', '\\tg': '\\operatorname{tg}', '\\arctg': '\\operatorname{arctg}' },
    });
    if (S) S.prepara(prova.querySelector('.katex-html'), tex);
    const basi = [...prova.querySelectorAll('.katex-html > .katex-base')];
    if (!basi.length) throw new Error('formula vuota');
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const b of basi) {
      const r = b.getBoundingClientRect();
      x0 = Math.min(x0, r.left); x1 = Math.max(x1, r.right); y0 = Math.min(y0, r.top); y1 = Math.max(y1, r.bottom);
    }
    const strut = basi[0].querySelector('.katex-strut');
    const linea = strut.getBoundingClientRect().bottom + (parseFloat(strut.style.verticalAlign) || 0) * CORPO;   // linea di base
    const f = { w: x1 - x0, h: y1 - y0, glifi: [], righe: [], segni: [], eq: null, base: linea - y0 };
    const neutro = getComputedStyle(prova).color, tinto = c => c === neutro ? undefined : c;

    const mano = S && S.raccolta(), W = S && CORPO * S.SPESSORE, spess = px => Math.round(W * Math.max(0.72, Math.min(1, px / CORPO)) * 10) / 10;
    let nl = tex.length;
    const testi = document.createTreeWalker(prova.querySelector('.katex-html'), NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let n; (n = testi.nextNode());) {
      const t = n.data.replace(/​/g, '');
      if (!t.trim() || n._via) continue;
      const cs = getComputedStyle(n.parentElement);
      const font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      misura.font = font;
      const y = r.top + misura.measureText(t).fontBoundingBoxAscent;
      const el = n.parentElement, px = parseFloat(cs.fontSize);
      if (S && el._g) S.scrivi(mano, el, (el._stira ? r : el.getBoundingClientRect()).left - x0, y - y0, px, misura.measureText(t), tinto(cs.color), spess(px));
      else f.glifi.push({ t, font, x: r.left - x0, y: y - y0, c: tinto(cs.color) });
      if (f.eq === null && RELAZIONI.test(t) && parseFloat(cs.fontSize) > CORPO * 0.9 && Math.abs(y - linea) < CORPO * 0.2) f.eq = r.left - x0;
    }
    if (S) for (const el of prova.querySelectorAll('.delimsizing.mult')) {   // parentesi alte, che KaTeX fa a pezzi
      const g = el._segno && S.segno(el._segno, nl++), r = el.getBoundingClientRect(), b = (r.right - r.left) * 0.16, v = { top: Infinity, bottom: -Infinity };
      for (const s of el.querySelectorAll('svg')) { const q = s.getBoundingClientRect(); v.top = Math.min(v.top, q.top); v.bottom = Math.max(v.bottom, q.bottom); }
      for (const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); w.nextNode();) {   // i pezzi sono lettere di un font: conta l'inchiostro
        const t = w.currentNode.data.replace(/\u200b/g, ''), cs = getComputedStyle(w.currentNode.parentElement);
        if (!t) continue;
        misura.font = `${cs.fontSize} ${cs.fontFamily}`; range.selectNodeContents(w.currentNode);
        const i = misura.measureText(t), y = range.getBoundingClientRect().top + i.fontBoundingBoxAscent;
        v.top = Math.min(v.top, y - i.actualBoundingBoxAscent); v.bottom = Math.max(v.bottom, y + i.actualBoundingBoxDescent);
      }
      if (g) for (const t of g.s) mano.metti(t, S.stira(g, { x0: r.left - x0 + b, x1: r.right - x0 - b, y0: v.top - y0, y1: v.bottom - y0 }), tinto(getComputedStyle(el).color), W);
    }
    for (const el of prova.querySelectorAll('.katex-html *')) {
      if (el.namespaceURI !== 'http://www.w3.org/1999/xhtml') continue;
      const cs = getComputedStyle(el), r = el.getBoundingClientRect(), lati = {};
      for (const l of ['Top', 'Right', 'Bottom', 'Left']) lati[l] = cs[`border${l}Style`] === 'none' ? 0 : parseFloat(cs[`border${l}Width`]);
      const riga = (x, y, w, h) => {
        if (w > 0 && h > 0 && S) { if (w > h) S.linea(mano, { x: x - x0 - 2, y: y - y0 + h / 2 }, { x: x - x0 + w + 2, y: y - y0 + h / 2 }, tinto(cs.color), spess(parseFloat(cs.fontSize)), nl++); else S.linea(mano, { x: x - x0 + w / 2, y: y - y0 }, { x: x - x0 + w / 2, y: y - y0 + h }, tinto(cs.color), W, nl++); }
        else if (w > 0 && h > 0) f.righe.push({ x: x - x0, y: y - y0, w, h, c: tinto(cs.color) });
      };
      riga(r.left, r.bottom - lati.Bottom, r.width, lati.Bottom);
      riga(r.left, r.top, r.width, lati.Top);
      riga(r.left, r.top, lati.Left, r.height);
      riga(r.right - lati.Right, r.top, lati.Right, r.height);
    }
    for (const svg of prova.querySelectorAll('svg')) {
      const r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, cs = tinto(getComputedStyle(svg).color);
      let c = { l: r.left, t: r.top, r: r.right, b: r.bottom };
      for (let p = svg.parentElement; p && p !== prova; p = p.parentElement) {
        if (getComputedStyle(p).overflowX !== 'hidden') continue;
        const q = p.getBoundingClientRect();
        c = { l: Math.max(c.l, q.left), t: Math.max(c.t, q.top), r: Math.min(c.r, q.right), b: Math.min(c.b, q.bottom) };
      }
      if (S) {
        if (svg.closest('.delimsizing.mult')?._segno) continue;
        const accento = svg.closest('.katex-accent'), q = { x0: c.l - x0, x1: c.r - x0, y0: c.t - y0, y1: c.b - y0 }, px = parseFloat(getComputedStyle(svg).fontSize);
        if (svg.closest('.sqrt') && svg.getAttribute('width') === '400em' && (svg.getAttribute('preserveAspectRatio') || '').startsWith('xMinYMin')) { S.radice(mano, q, px, cs, spess(px), nl++); continue; }
        if (accento && (vb.width === 471 || vb.height === 522) && !/\\(over|under)left/.test(tex)) { S.frecciaSopra(mano, q, px, cs, spess(px) * 0.85); continue; }
        if (accento && /\\widehat/.test(tex) && !/\\widetilde/.test(tex)) { S.cappello(mano, q, px, cs, spess(px)); continue; }
      }
      const par = svg.getAttribute('preserveAspectRatio') || 'xMidYMid meet';
      let sx = 1, sy = 1, ox = 0, oy = 0;
      if (vb && vb.width) {
        sx = r.width / vb.width; sy = r.height / vb.height;
        if (!par.startsWith('none')) {
          sx = sy = par.includes('slice') ? Math.max(sx, sy) : Math.min(sx, sy);
          ox = (r.width - vb.width * sx) * (par.includes('xMin') ? 0 : par.includes('xMax') ? 1 : 0.5);
          oy = (r.height - vb.height * sy) * (par.includes('YMin') ? 0 : par.includes('YMax') ? 1 : 0.5);
        }
        ox -= vb.x * sx; oy -= vb.y * sy;
      }
      for (const p of svg.querySelectorAll('path')) f.segni.push({
        c: cs, path: new Path2D(p.getAttribute('d')), x: r.left + ox - x0, y: r.top + oy - y0, sx, sy,
        cx: c.l - x0, cy: c.t - y0, cw: c.r - c.l, ch: c.b - c.t,
      });
      for (const n of svg.querySelectorAll('line')) {               // \\cancel e simili
        const [ax, ay, bx, by] = ['x1', 'y1', 'x2', 'y2'].map(k => n[k].baseVal.value);
        const l = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / l * 2.5, ny = (bx - ax) / l * 2.5;
        const path = new Path2D();
        path.moveTo(ax + nx, ay + ny); path.lineTo(bx + nx, by + ny); path.lineTo(bx - nx, by - ny); path.lineTo(ax - nx, ay - ny);
        f.segni.push({ c: cs, path, x: r.left - x0, y: r.top - y0, sx: 1, sy: 1, cx: c.l - x0 - 3, cy: c.t - y0 - 3, cw: c.r - c.l + 6, ch: c.b - c.t + 6 });
      }
    }
    if (S) f.mano = mano.fine();
    prova.textContent = '';
    if (formuleFatte.size > 300) formuleFatte.clear();
    formuleFatte.set(chiave, f);
    return f;
  }

  // ─── Forme ─────────────────────────────────────────────────────────────────
  function fFormula(f, x, y, corpo, colore) {
    const k = corpo / CORPO, w = f.w * k, h = f.h * k;
    return { type: 'formula', f, v: [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }], strokeColor: colore, strokeWidth: 0 };
  }
  function centrata(f, x, y, corpo, colore) {
    const k = corpo / CORPO;
    return fFormula(f, x - f.w * k / 2, y - f.h * k / 2, corpo, colore);
  }
  function fTesto(content, x, y, fontSize, colore, stile = {}) {
    if (Scrittura.attiva) return fFormula(Scrittura.testo(content, stile.peso ? 1.6 : 1), x, y, fontSize, colore);
    return { type: 'text', x, y, content, fontSize, strokeColor: colore, strokeWidth: 0, ...(stile.font && { font: stile.font }), ...(stile.peso && { peso: stile.peso }) };
  }
  const larghezzaTesto = (s, corpo, stile) => Scrittura.attiva ? Scrittura.larghezza(s, corpo) : larghezzaStampa(s, corpo, stile);
  function larghezzaStampa(s, corpo, stile = {}) {
    misura.font = scrittura(corpo, stile);
    return misura.measureText(s).width;
  }
  function ascesa(corpo, stile = {}) {                             // dalla cima del testo alla linea di base
    if (Scrittura.attiva) return corpo * Scrittura.BASE;
    misura.font = scrittura(corpo, stile);
    const b = misura.measureText('H').actualBoundingBoxAscent;
    misura.textBaseline = 'top';
    const t = misura.measureText('H').actualBoundingBoxAscent;
    misura.textBaseline = 'alphabetic';
    return b - t;
  }
  function aCapo(s, corpo, max, stile) {
    const righe = [''];
    for (const p of s.split(/\s+/)) {
      const r = righe[righe.length - 1], n = r ? r + ' ' + p : p;
      if (r && larghezzaTesto(n, corpo, stile) > max) righe.push(p); else righe[righe.length - 1] = n;
    }
    return righe;
  }
  function riquadro(forme) {
    const q = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const s of forme) {
      let ps = shapeBboxPoints(s);
      if (s.type === 'text') {
        const righe = s.content.split('\n');
        ps = [{ x: s.x, y: s.y }, { x: s.x + Math.max(...righe.map(r => larghezzaStampa(r, s.fontSize, s))), y: s.y + righe.length * s.fontSize * 1.25 }];
      }
      for (const p of ps) { q.x0 = Math.min(q.x0, p.x); q.y0 = Math.min(q.y0, p.y); q.x1 = Math.max(q.x1, p.x); q.y1 = Math.max(q.y1, p.y); }
    }
    return q;
  }
  function sposta(forme, dx, dy) {
    for (const s of forme) transformShapeCoords(s, deepCloneShape(s), (x, y) => ({ x: x + dx, y: y + dy }));
  }

  const F = Figure({ impagina, unaBarra, tinta, pieno, centrata, fFormula, fTesto, larghezzaTesto, ascesa, aCapo, riquadro, CORPO, colore, fondo: () => tab().bgColor });

  // ─── Triangolo ─────────────────────────────────────────────────────────────
  // Restituisce { l: {a,b,c}, g: {A,B,C} } o lancia un errore da mostrare.
  function risolviTriangolo(d) {
    const cos = x => Math.cos(gradi(x)), sin = x => Math.sin(gradi(x));
    const acos = x => Math.acos(lim(x, -1, 1)) * 180 / Math.PI;
    const L = ['a', 'b', 'c'], G = ['A', 'B', 'C'], l = {}, g = {};
    L.forEach(k => { if (d[k] > 0) l[k] = d[k]; });
    G.forEach(k => { if (d[k] > 0 && d[k] < 180) g[k] = d[k]; });
    const nl = L.filter(k => l[k]), ng = G.filter(k => g[k]);
    const impossibile = () => { throw new Error('Con questi dati il triangolo non esiste.'); };
    if (nl.length === 2) {
      const i = L.findIndex(k => !l[k]), [p, q] = nl;
      if (g[G[i]]) l[L[i]] = Math.sqrt(l[p] ** 2 + l[q] ** 2 - 2 * l[p] * l[q] * cos(g[G[i]]));   // angolo compreso
      else if (ng.length) {                                                                       // angolo opposto a uno dei due
        const gn = ng[0], noto = gn.toLowerCase(), altro = noto === p ? q : p;
        const s = l[altro] * sin(g[gn]) / l[noto];
        if (s > 1 + 1e-9) impossibile();
        const terzo = 180 - g[gn] - Math.asin(Math.min(1, s)) * 180 / Math.PI;
        if (terzo <= 0) impossibile();
        l[L[i]] = l[noto] * sin(terzo) / sin(g[gn]);
      } else throw new Error('Per il triangolo manca un dato.');
    } else if (nl.length < 2) {
      if (ng.length < 2) throw new Error('Per il triangolo manca un dato.');
      const manca = G.find(k => !g[k]);
      if (manca) g[manca] = 180 - G.reduce((s, k) => s + (g[k] || 0), 0);
      if (G.some(k => g[k] <= 0) || Math.abs(g.A + g.B + g.C - 180) > 0.5) impossibile();
      const k0 = nl[0] || 'a', k = (l[k0] || 1) / sin(g[k0.toUpperCase()]);
      L.forEach((k1, i) => { l[k1] = k * sin(g[G[i]]); });
    }
    // Da qui comandano i lati: gli angoli si ricalcolano sempre
    const m = Math.max(l.a, l.b, l.c);
    if (!(l.a + l.b + l.c - 2 * m > m * 1e-6)) impossibile();
    const ang = (a, b, c) => acos((b * b + c * c - a * a) / (2 * b * c));
    return { l, g: { A: ang(l.a, l.b, l.c), B: ang(l.b, l.a, l.c), C: ang(l.c, l.a, l.b) } };
  }

  function triangolo(arg, m) {
    const d = {};
    for (const [, k, v] of arg.matchAll(/(?:^|\s)([abcABC])\s*=\s*(\d+(?:[.,]\d+)?)/g)) d[k] = parseFloat(v.replace(',', '.'));
    const nomi = ((arg.match(/nomi\s*=\s*"?([^\s"]+)/) || [])[1] || 'A,B,C').split(',');
    const et = (arg.match(/lati\s*=\s*"([^"]*)"/) || arg.match(/lati\s*=\s*(\S+)/) || [])[1];
    const lati = et ? et.split(et.includes(';') ? ';' : ',').map(s => s.trim()) : ['a', 'b', 'c'].map(k => d[k] ? String(d[k]).replace('.', '{,}') : '');
    const { l, g } = risolviTriangolo(d);

    // Con un angolo retto: in basso a sinistra, coi cateti orizzontale e verticale.
    // Altrimenti la base è il lato più lungo, così il vertice in alto resta sopra la base.
    const V = { A: 'a', B: 'b', C: 'c' }, tre = ['A', 'B', 'C'];
    const retto = tre.find(k => Math.abs(g[k] - 90) < 0.05);
    let sx, dx, su;
    if (retto) {
      const [p, q] = tre.filter(k => k !== retto);               // lato retto–p = quello di fronte a q
      [dx, su] = l[V[q]] >= l[V[p]] ? [p, q] : [q, p];           // il cateto lungo in orizzontale
      sx = retto;
    } else {
      su = tre.reduce((p, k) => l[V[k]] > l[V[p]] + 1e-9 ? k : p, 'C');
      [sx, dx] = tre.filter(k => k !== su);
    }
    const base = l[V[su]], fianco = l[V[dx]];                    // sx–dx e sx–su
    const P = { [sx]: { x: 0, y: 0 }, [dx]: { x: base, y: 0 }, [su]: { x: fianco * Math.cos(gradi(g[sx])), y: -fianco * Math.sin(gradi(g[sx])) } };
    const k = Math.min(m.figL / base, m.figA / -P[su].y);
    for (const q of tre) { P[q].x *= k; P[q].y *= k; }
    const c = { x: (P.A.x + P.B.x + P.C.x) / 3, y: (P.A.y + P.B.y + P.C.y) / 3 };
    const corto = Math.min(l.a, l.b, l.c) * k;
    const curva = v => ({ type: 'curva', closed: false, v, strokeColor: m.figura, strokeWidth: m.tratto * 0.7 });

    const dentro = F.argomenti(arg).o.riempi, [tp, op] = (dentro || '').split(':');   // riempi=giallo:0.4
    const forme = [...(dentro ? [{ ...curva([sx, dx, su].map(q => ({ ...P[q] }))), strokeWidth: 0, strokeColor: tinta(tp) ? pieno(tp) : m.figura, riempi: F.opac(op) ?? 0.22, suo: op !== undefined, campo: true, muta: true, vera: !!tinta(tp) }] : []),
      { type: 'polygon', v: [{ ...P[sx] }, { ...P[dx] }, { ...P[su] }], closed: true, vera: !!m.linea, strokeColor: m.linea || m.figura, strokeWidth: m.tratto }];
    for (const q of tre) {
      const O = P[q];
      const [u, w] = tre.filter(z => z !== q).map(z => { const n = Math.hypot(P[z].x - O.x, P[z].y - O.y); return { x: (P[z].x - O.x) / n, y: (P[z].y - O.y) / n }; });
      if (q === retto) {
        const r = Math.min(m.fs * 0.6, corto * 0.2);
        forme.push(curva([{ x: O.x + u.x * r, y: O.y + u.y * r }, { x: O.x + (u.x + w.x) * r, y: O.y + (u.y + w.y) * r }, { x: O.x + w.x * r, y: O.y + w.y * r }]));
      } else if (d[q] && Math.abs(d[q] - g[q]) < 0.5) {           // angolo dato: arco e misura
        const r = Math.min(m.fs * 1.1, corto * 0.28), a0 = Math.atan2(u.y, u.x);
        let da = Math.atan2(w.y, w.x) - a0;
        if (da > Math.PI) da -= 2 * Math.PI;
        if (da < -Math.PI) da += 2 * Math.PI;
        forme.push(curva(Array.from({ length: 17 }, (_, i) => ({ x: O.x + r * Math.cos(a0 + da * i / 16), y: O.y + r * Math.sin(a0 + da * i / 16) }))));
        const f = impagina(String(Math.round(g[q] * 10) / 10).replace('.', '{,}') + '^\\circ'), s = m.fs * 0.72, bis = a0 + da / 2;
        const stretto = (f.h * s / CORPO / 2) / Math.sin(Math.abs(da) / 2);   // negli angoli piccoli la misura va più in là
        const R = Math.max(stretto, r + s * 0.3) + (f.w * Math.abs(Math.cos(bis)) + f.h * Math.abs(Math.sin(bis))) * s / CORPO / 2;
        forme.push(centrata(f, O.x + R * Math.cos(bis), O.y + R * Math.sin(bis), s, m.figura));
      }
    }
    const fuori = (p, n, tex, s, gap) => {                        // etichetta spinta fuori lungo n
      if (!tex) return;
      let f;
      try { f = impagina(tex); } catch (e) { return; }
      const e = gap + (f.w * Math.abs(n.x) + f.h * Math.abs(n.y)) * s / CORPO / 2;
      forme.push(centrata(f, p.x + n.x * e, p.y + n.y * e, s, m.figura));
    };
    const voce = k => ((arg.match(new RegExp(k + '\\s*=\\s*"?([^"\\s]+)')) || [])[1] || ''), vertici = k => tre.filter((q, i) => voce(k).split(/[,;]/).includes(nomi[i]) || voce(k) === 'tutte');
    const segno = (a, b, c) => forme.push({ ...curva([a, b]), strokeColor: colore(c), strokeWidth: m.tratto * 0.8 }), C_ = F.COSTR, cerchio = (o, r) => forme.push({ ...curva(Array.from({ length: 73 }, (_, i) => ({ x: o.x + r * Math.cos(i * Math.PI / 36), y: o.y + r * Math.sin(i * Math.PI / 36) }))), strokeColor: colore('blu') });
    const piedi = [];
    for (const [k, f, col, let_] of [['altezze?', (q, r, s) => C_.piede([q, r, s]), 'giallo', 'H'], ['mediane?', (q, r, s) => C_.medio([r, s]), 'verde', 'M'], ['bisettrici?e?', (q, r, s) => C_.bisettrice([r, q, s]), 'viola', 'K']]) {
      const vv = vertici(k);
      for (const q of vv) {
        const [r, s] = tre.filter(z => z !== q).map(z => P[z]), H = f(P[q], r, s);
        segno(P[q], H, col);
        if (let_ === 'H') {
          const b = Math.hypot(r.x - H.x, r.y - H.y) > Math.hypot(s.x - H.x, s.y - H.y) ? r : s, e = m.fs * 0.4, u = { x: (b.x - H.x), y: (b.y - H.y) }, w = { x: P[q].x - H.x, y: P[q].y - H.y }, hu = Math.hypot(u.x, u.y), hw = Math.hypot(w.x, w.y);
          if (hw > 1e-6) forme.push(curva([{ x: H.x + u.x / hu * e, y: H.y + u.y / hu * e }, { x: H.x + u.x / hu * e + w.x / hw * e, y: H.y + u.y / hu * e + w.y / hw * e }, { x: H.x + w.x / hw * e, y: H.y + w.y / hw * e }]));
        }
        piedi.push([H, r, s, vv.length > 1 ? `${let_}_${nomi[tre.indexOf(q)]}` : let_, col]);
      }
    }
    if (/inscritta/.test(arg)) { const I = C_.incentro([P.A, P.B, P.C]), T = C_.piede([I, P.A, P.B]); cerchio(I, Math.hypot(T.x - I.x, T.y - I.y)); }
    if (/circoscritta/.test(arg)) { const O = C_.circocentro([P.A, P.B, P.C]); cerchio(O, Math.hypot(P.A.x - O.x, P.A.y - O.y)); }
    for (const [H, r, s, t, col] of piedi) {
      const n = { x: s.y - r.y, y: r.x - s.x }, h = Math.hypot(n.x, n.y), v = n.x * (H.x - c.x) + n.y * (H.y - c.y) < 0 ? -1 : 1, f = impagina(t), e = m.fs * 0.15 + (f.w * Math.abs(n.x / h) + f.h * Math.abs(n.y / h)) * m.fs * 0.8 / CORPO / 2;
      forme.push(centrata(f, H.x + v * n.x / h * e, H.y + v * n.y / h * e, m.fs * 0.8, colore(col)));
    }
    tre.forEach((q, i) => {
      const n = { x: P[q].x - c.x, y: P[q].y - c.y }, h = Math.hypot(n.x, n.y);
      fuori(P[q], { x: n.x / h, y: n.y / h }, nomi[i], m.fs, m.fs * 0.18);
      const [r, s] = tre.filter(z => z !== q).map(z => P[z]);
      const mezzo = { x: (r.x + s.x) / 2, y: (r.y + s.y) / 2 }, k0 = piedi.some(([H]) => Math.hypot(H.x - mezzo.x, H.y - mezzo.y) < Math.hypot(r.x - s.x, r.y - s.y) * 0.1) ? 0.25 : 0.5;   // in mezzo c'è il piede della mediana
      const M = { x: r.x + (s.x - r.x) * k0, y: r.y + (s.y - r.y) * k0 }, t = { x: s.y - r.y, y: r.x - s.x }, ht = Math.hypot(t.x, t.y);
      const v = (t.x * (M.x - c.x) + t.y * (M.y - c.y)) < 0 ? -1 : 1;
      fuori(M, { x: v * t.x / ht, y: v * t.y / ht }, lati[i], m.fs * 0.92, m.fs * 0.28);
    });
    return forme;
  }

  // ─── Posto sulla pagina ────────────────────────────────────────────────────
  const tocca = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
  const libero = (r, ost) => !ost.some(o => tocca(r, o));
  const largo = (r, p) => ({ x0: r.x0 - p, y0: r.y0 - p, x1: r.x1 + p, y1: r.y1 + p });

  // Parte di pagina che si vede, al netto dei pannelli sui lati; quelli in alto
  // e in basso restano come ostacoli.
  function vista(t) {
    const tr = t.transform, mondo = r => ({ x0: (r.left - tr.tx) / tr.scale, y0: (r.top - tr.ty) / tr.scale, x1: (r.right - tr.tx) / tr.scale, y1: (r.bottom - tr.ty) / tr.scale });
    const b = { left: 20, top: 16, right: canvas.width - 20, bottom: canvas.height - 16 }, pannelli = [];
    if (!modulo.hidden && modulo.offsetWidth) pannelli.push(mondo(modulo.getBoundingClientRect()));   // il campo per scrivere resta aperto: non ci si disegna sotto
    for (const p of ALL_PANELS) {
      const r = p.getBoundingClientRect();
      if (!r.width) continue;
      if (p.dataset.edge === 'right') b.right = Math.min(b.right, r.left - 12);
      else if (p.dataset.edge === 'left') b.left = Math.max(b.left, r.right + 12);
      else pannelli.push(mondo(r));
    }
    return { ...mondo(b), pannelli, cx: (canvas.width / 2 - tr.tx) / tr.scale, cy: (canvas.height / 2 - tr.ty) / tr.scale };   // cx, cy: il centro dello schermo, pannelli compresi
  }
  function misure(t) {
    const s = t.transform.scale, v = vista(t), fs = lim(canvas.height * 0.04, 20, 34) / s;
    const largh = v.x1 - v.x0;
    chiaro = luminance(t.bgColor) > 0.5;
    const col = Math.min(largh, Math.max(largh * 0.4, fs * 15));
    return { fs, v, col, gap: fs * 0.5, figL: col * 0.8, figA: (v.y1 - v.y0) * 0.36, tratto: 2.5 / s,
             base: colore('bianco'), titolo: colore('giallo'), griglia: colore('griglia'), griglia2: colore('griglia2'), figura: state.activeColor, colore: null, stile: {} };
  }
  // colore=, font=, grandezza=, grassetto: del comando, o scelti prima con «stile»
  const GRANDEZZE = { piccolo: 0.75, piccola: 0.75, normale: 1, grande: 1.4, grandissimo: 1.9, grandissima: 1.9, enorme: 2.4 };
  function vesti(m, o, nome) {
    const g = lim(GRANDEZZE[o.grandezza] || parseFloat(String(o.grandezza).replace(',', '.')) || 1, 0.4, 4), c = o.colore && tinta(o.colore), z = { ...m };
    if (c) { z.colore = z.figura = c; z.nomeColore = o.colore; if (/^(titolo|testo|formula|passo|tabella)$/.test(nome)) z.base = z.titolo = c; }
    if (o.font || o.grassetto) z.stile = { font: carattere(o.font), peso: o.grassetto && o.grassetto !== 'no' ? 'bold' : undefined };
    if (g !== 1) { z.fs *= g; z.gap *= g; z.figL = Math.min(z.figL * g, m.v.x1 - m.v.x0); z.figA *= g; z.tratto *= Math.sqrt(g); z.scritta = g; }
    return z;
  }
  function ostacoli(ric) {
    const t = ric.t, out = [...domani(t).bl.values()];              // un blocco di Claude occupa tutto il suo riquadro, lì dove sarà a coda finita
    if (coda.some(o => o.t === t && o.tipo === 'pulisci')) return out;   // sta per essere pulita
    for (const s of [...t.strokes, ...t.highlighters]) {           // a pezzi: un tratto lungo non blocca tutto il suo riquadro
      const attorno = s.seq > ric.seq0 ? ric.m.fs * 2.5 : 0;       // qui si sta scrivendo adesso: più distanza
      for (let i = 0; i < s.points.length; i += 8) {
        const r = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
        for (const p of s.points.slice(i, i + 9)) { r.x0 = Math.min(r.x0, p.x); r.y0 = Math.min(r.y0, p.y); r.x1 = Math.max(r.x1, p.x); r.y1 = Math.max(r.y1, p.y); }
        out.push(largo(r, s.width / 2 + attorno));
      }
    }
    for (const s of t.shapes) if (!s.bl) out.push(riquadro([s]));
    return out;
  }
  // Ingombro dell'ultima richiesta disegnata: quella nuova si mette lì vicino
  function ultimaRichiesta(t, ric) {
    const pend = coda.filter(o => o.t === t && o.forme && o.ric !== ric);
    const n = Math.max(0, ...pend.map(o => o.ric.n), ...t.shapes.map(s => s.br || 0));
    if (!n) return null;
    const rs = pend.filter(o => o.ric.n === n).map(o => o.r), fatte = t.shapes.filter(s => s.br === n);
    if (fatte.length) rs.push(riquadro(fatte));
    return rs.reduce((a, b) => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) }));
  }
  // Angolo in alto a sinistra di una colonna larga W: H si deve vedere, e fino a
  // HH non ci deve essere niente sotto (può uscire dallo schermo: la vista scorre)
  function cerca(ric, ost, W, H, HH) {
    const { t, m } = ric, v = m.v, g = m.gap * 3;
    const pieni = ost.map(r => largo(r, m.gap)), pann = v.pannelli.map(r => largo(r, m.gap * 0.5));
    const u = ultimaRichiesta(t, ric), vicino = u && tocca(u, v) ? u : null, passo = m.fs * 0.6;
    let meglio = null, minimo = Infinity;
    const tenta = (x, y) => {
      const costo = vicino ? Math.min(Math.abs(x - vicino.x0) + Math.abs(y - vicino.y1 - g), Math.abs(x - vicino.x1 - g * 2) + Math.abs(y - vicino.y0))
                           : (x - v.x0) * 1.5 + (y - v.y0);
      if (costo >= minimo || x < v.x0 || x + W > v.x1 + 1 || y < v.y0 || y + H > v.y1 + 1) return;
      if (libero({ x0: x, y0: y, x1: x + W, y1: y + H }, pann) && libero({ x0: x, y0: y, x1: x + W, y1: y + HH }, pieni)) { minimo = costo; meglio = { x, y, eq: null }; }
    };
    const colonna = x => { if (vicino) tenta(x, vicino.y1 + g); for (let y = v.y0; y + H <= v.y1 + 1; y += passo) tenta(x, y); };
    colonna(v.x0); colonna((v.x0 + v.x1) / 2);                     // due colonne allineate, finché si può
    if (!meglio) for (let x = v.x0; x + W <= v.x1 + 1; x += passo) colonna(x);
    return meglio;
  }
  // Apre una colonna nuova; se non c'è un posto decente si va sotto tutto, mai nei buchi
  function apri(ric, w, h) {
    const { m } = ric, ost = ostacoli(ric), r = m.fs * 1.7;
    const H = Math.max(h, r * 4), HH = Math.max(h + r * 4, r * 10);
    ric.col = ric.sotto ? null : cerca(ric, ost, Math.max(w, m.col), H, HH) || cerca(ric, ost, Math.max(w, m.fs * 11), H, HH);
    if (ric.col) return;
    const fondo = Math.max(m.v.y0, ...ost.filter(o => o.x1 > m.v.x0 && o.x0 < m.v.x1).map(o => o.y1));
    ric.col = { x: m.v.x0, y: fondo + m.gap * 3, eq: null };
    ric.sotto = true;
  }
  function colloca(ric, forme, opz = {}) {
    const { t, m } = ric, r = riquadro(forme), w = r.x1 - r.x0, h = r.y1 - r.y0;
    if (!ric.col) apri(ric, w, h);
    const dove = () => {
      const c = ric.col;
      let x = c.x;
      if (opz.passo && opz.eq != null && c.eq != null) x = Math.max(c.x, c.eq - opz.eq);
      if (x + w > m.v.x1) x = Math.max(c.x, m.v.x1 - w);
      return { x0: x, y0: c.y, x1: x + w, y1: c.y + h };
    };
    let q = dove();
    const ost = ostacoli(ric);
    if (!libero(largo(q, m.gap * 0.4), ost)) { apri(ric, w, h); q = dove(); }
    sposta(forme, q.x0 - r.x0, q.y0 - r.y0);
    ric.col.y = q.y1 + (opz.dopo ?? m.gap);
    if (opz.eq != null) ric.col.eq = q.x0 + opz.eq;
    return q;
  }
  // Il posto libero più vicino a (x, y): per i blocchi cambiati o spostati
  // gia: dov'era il blocco; a quello che già copriva resta sovrapposto
  function pressoA(ric, w, h, x, y, gia, attorno) {
    const m = ric.m, ost = (attorno || ostacoli(ric).filter(r => !gia || !tocca(r, gia))).map(r => largo(r, m.gap * 0.4)), ok = (x, y) => libero({ x0: x, y0: y, x1: x + w, y1: y + h }, ost);
    if (ok(x, y) && (gia || libero({ x0: x, y0: y, x1: x + w, y1: y + h }, m.v.pannelli))) return { x, y };
    let meglio = null, minimo = Infinity;
    const p = m.fs * 0.5;
    for (let b = m.v.y0; b + h <= m.v.y1 + 1; b += p) for (let a = m.v.x0; a + w <= m.v.x1 + 1; a += p) {
      const c = Math.hypot(a - x, b - y);
      if (c < minimo && ok(a, b) && libero({ x0: a, y0: b, x1: a + w, y1: b + h }, m.v.pannelli)) { minimo = c; meglio = { x: a, y: b }; }
    }
    return meglio;
  }
  // Fra i pannelli in alto e quelli in basso, per chi sta fra x0 e x1
  function fascia(m, x0, x1) {
    const v = m.v;
    let su = v.y0, giu = v.y1;
    for (const p of v.pannelli) if (p.x0 < x1 && p.x1 > x0) { if ((p.y0 + p.y1) / 2 < v.cy) su = Math.max(su, p.y1 + m.gap); else giu = Math.min(giu, p.y0 - m.gap); }
    return { su, giu };
  }
  // Tutta la lavagna scende di quanto serve a far stare qualcosa in cima
  function scendi(ric, dy) {
    const g = gruppo(ric.t, [], true);
    if (g.r && dy > 0.5) accoda({ tipo: 'trasla', t: ric.t, ric, bl: g.bl, mano: new Set(g.mano), dx: 0, dy });
  }
  // Dopo una figura il resto va alla sua destra, se c'è posto; altrimenti sotto
  function affianca(ric, q) {
    const m = ric.m, x = q.x1 + m.fs * 1.5, L = Math.min(m.col, m.v.x1 - x);
    const r = { x0: x, y0: q.y0, x1: x + L, y1: Math.max(q.y1, q.y0 + m.fs * 8) };
    if (L > m.fs * 10 && libero(r, [...ostacoli(ric), ...m.v.pannelli])) ric.col = { x, y: q.y0, eq: null };
  }

  // ─── Coda: i blocchi compaiono uno dopo l'altro e si aggiungono a penna alzata ───
  let coda = [], scorri = null;
  const fermo = () => !drawing && !ss.drawing && !ptrs.size && !textEdit.active;

  // Un solo Annulla toglie tutta la richiesta, finché in mezzo non si è scritto altro
  function annullabile(ric) {
    const t = ric.t, pila = t.undoStack;
    if (ric.foto && pila[pila.length - 1] === ric.foto) return;
    ric.foto = { strokes: [...t.strokes], highlighters: [...t.highlighters], shapes: [...t.shapes] };
    pila.push(ric.foto); t.redoStack = []; syncUndoUI();
  }
  function aggiungi(o, forme, desc, br = o.ric.n) {
    const t = o.t;
    annullabile(o.ric);
    const era = o.tipo === 'blocco' && t.voceLivello && t.voceLivello.n === o.n ? t.voceLivello : null, k = Math.max(1, forme.length - 1);   // ridisegnato: resta al suo livello
    t.voceLivello = null;
    t.shapes = [...t.shapes, ...forme.map((s, i) => ({ ...s, id: 's' + (++shapeIdSeq), seq: era ? era.da + (era.a - era.da) * i / k : ++t.seq, bl: o.n, br, bd: desc }))];
  }
  function esegui(o) {
    const t = o.t, forme = t.shapes.filter(s => s.bl === o.n);
    if (!state.tabs.includes(t)) return;
    state.dirty = true;
    if (o.tipo === 'blocco') aggiungi(o, o.forme, o.desc);
    else if (o.tipo === 'togli' && forme.length) {
      annullabile(o.ric);
      if (t === tab() && sel.items) clearSelection();
      const q = forme.filter(s => !s.cornice).map(s => s.seq);
      t.voceLivello = q.length ? { n: o.n, da: Math.min(...q), a: Math.max(...q) } : null;
      t.shapes = t.shapes.filter(s => s.bl !== o.n);
    } else if (o.tipo === 'opacita' && forme.length) {
      annullabile(o.ric);
      if (t === tab() && sel.items) clearSelection();
      const nuove = new Map(forme.map(s => [s, { ...s, bd: descriviOpacita(s.bd, o.v, o.linee) }]));
      sfuma([...nuove.values()].filter(s => !s.cornice), o.v, o.linee, true);
      t.shapes = t.shapes.map(s => nuove.get(s) || s);
    } else if (o.tipo === 'livello' && forme.length) {
      const l = nuovoLivello(t, forme, o.dove, o.rif && t.shapes.filter(s => s.bl === o.rif));
      if (!l) return;
      annullabile(o.ric);
      if (t === tab() && sel.items) clearSelection();
      t.shapes = t.shapes.map(s => l.has(s) ? { ...s, seq: l.get(s) } : s);
    } else if (o.tipo === 'evidenzia' && forme.length) {
      const m = o.ric.m, q = riquadro(forme), o2 = m.fs * 0.3, v2 = m.fs * 0.2, r = { x0: q.x0 - o2, y0: q.y0 - v2, x1: q.x1 + o2, y1: q.y1 + v2 };
      aggiungi(o, [{ type: 'roundedRect', cornice: true, rx: m.fs * 0.35, strokeColor: o.colore || m.titolo, strokeWidth: m.tratto,
        v: [{ x: r.x0, y: r.y0 }, { x: r.x1, y: r.y0 }, { x: r.x1, y: r.y1 }, { x: r.x0, y: r.y1 }] }], forme[0].bd, forme[0].br);
    } else if (o.tipo === 'trasla') {
      annullabile(o.ric);
      if (t === tab() && sel.items) clearSelection();
      const mio = s => (s.bl && o.bl.has(s.bl)) || o.mano.has(s);
      const nuovo = new Map();
      t.shapes = t.shapes.map(s => { if (!mio(s)) return s; const c = deepCloneShape(s); sposta([c], o.dx, o.dy); nuovo.set(s, c); return c; });
      for (const k of ['strokes', 'highlighters']) t[k] = t[k].map(s => { if (!o.mano.has(s)) return s; const c = { ...s, points: s.points.map(p => ({ ...p, x: p.x + o.dx, y: p.y + o.dy })) }; nuovo.set(s, c); return c; });
      for (const [v, n] of nuovo) if (epoca.has(v)) epoca.set(n, epoca.get(v));
      for (const z of coda) if (z.mano) z.mano = new Set([...z.mano].map(s => nuovo.get(s) || s));
      for (const g of o.ric.segni || []) if (g.items.some(s => nuovo.has(s))) { g.items = g.items.map(s => nuovo.get(s) || s); g.r = { x0: g.r.x0 + o.dx, y0: g.r.y0 + o.dy, x1: g.r.x1 + o.dx, y1: g.r.y1 + o.dy }; }
      if (t === tab()) itemsChanged(null);
    } else if (o.tipo === 'zoom') {                                // il punto (wx; wy) della pagina resta dov'è sullo schermo
      const tr = t.transform, sx = o.wx * tr.scale + tr.tx, sy = o.wy * tr.scale + tr.ty, ns = tr.scale * o.k;
      if (t === tab()) applyZoom(ns, sx, sy); else { tr.tx = sx - o.wx * ns; tr.ty = sy - o.wy * ns; tr.scale = ns; }
    } else if (o.tipo === 'toglimano') {
      annullabile(o.ric);
      if (t === tab() && sel.items) clearSelection();
      for (const k of ['strokes', 'highlighters', 'shapes']) t[k] = t[k].filter(s => !o.scelti.has(s));
    } else if (o.tipo === 'pulisci') {
      annullabile(o.ric);
      if (t === tab()) clearSelection();
      t.strokes = []; t.highlighters = []; t.shapes = [];
    }
  }
  function accoda(o) { coda.push(o); state.dirty = true; }

  function faiVedere(o) {
    const v = vista(o.t), tr = o.t.transform;
    if (o.r.y0 >= v.y0 && o.r.y1 <= v.y1 && libero(o.r, v.pannelli)) return;
    // scorre quanto basta per il blocco e tre righe ancora, senza nasconderne l'inizio
    const giu = Math.min(o.r.y1 + (v.y1 - v.y0) * 0.3 - v.y1, o.r.y0 - v.y0 - (v.y1 - v.y0) * 0.12);
    const ty = tr.ty - (o.r.y0 < v.y0 ? o.r.y0 - v.y0 : Math.max(giu, 0)) * tr.scale;
    if (o.r.y0 < v.y0 || ty < tr.ty) scorri = { t: o.t, da: tr.ty, a: ty, t0: performance.now() };
  }

  function disegnaParte(o, p) {
    if (p >= 1) { disegnaInsieme(o.forme, true); return; }
    if (!o.figura) {                                               // testo e formule: da sinistra a destra
      const l = o.r.x1 - o.r.x0, b = o.r.y1 - o.r.y0;
      ctx.save();
      ctx.beginPath(); ctx.rect(o.r.x0 - b, o.r.y0 - b, b + l * p, b * 3); ctx.clip();
      disegnaInsieme(o.forme, true);
      ctx.restore();
      return;
    }
    // Figure: assi e griglia affiorano, le linee si tracciano una dopo l'altra, in fondo punti ed etichette
    const linea = s => !s.fisso && !s.dopo && !s.riempi && s.quando === undefined && (s.type === 'curva' || s.type === 'polygon');
    o.giri = o.giri || o.forme.filter(linea).map(s => { const v = s.type === 'polygon' ? [...s.v, s.v[0]] : s.v; return { s, v, l: v.slice(1).map((b, i) => b.salto ? 0 : Math.hypot(b.x - v[i].x, b.y - v[i].y)) }; });
    const svela = (s, a) => { if (a <= 0) return; ctx.save(); ctx.globalAlpha = Math.min(1, a); renderShape(s); ctx.restore(); };
    const tot = o.giri.reduce((a, g) => a + g.l.reduce((x, y) => x + y, 0), 0);
    let manca = lim((p - 0.1) / 0.68, 0, 1) * tot;
    for (const s of o.forme) if (s.fisso) svela(s, p / 0.3); else if (s.quando !== undefined) svela(s, (p - s.quando) / 0.16); else if (!linea(s)) svela(s, (p - 0.72) / 0.28);
    for (const { s, v, l } of o.giri) {
      if (manca <= 0) break;
      const q = [v[0]];
      for (let i = 0; i < l.length && manca > 0; i++) {
        const a = v[i], b = v[i + 1], k = Math.min(1, manca / (l[i] || 1e-9));
        manca -= l[i];
        q.push(b.salto || k >= 1 ? b : { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
      }
      renderShape({ ...s, type: 'curva', v: q });
    }
  }

  // Chiamata da render() a ogni fotogramma, già in coordinate della pagina
  function fotogramma() {
    if (!coda.length && !scorri) return;
    const ora = performance.now();
    if (scorri) {
      if (ptrs.size || !state.tabs.includes(scorri.t)) scorri = null;   // chi scrive ha ripreso in mano la lavagna
      else {
        const p = Math.min(1, (ora - scorri.t0) / 260);
        scorri.t.transform.ty = scorri.da + (scorri.a - scorri.da) * (1 - (1 - p) ** 3);
        if (p >= 1) scorri = null;
      }
    }
    for (const o of coda) {
      if (o.t0 === undefined) {
        o.t0 = ora;
        if (o.forme && o.t === tab() && fermo()) faiVedere(o);
        if (o.forme && o.ric.primo === undefined) o.ric.primo = ora - o.ric.inizio;
      }
      const p = o.forme ? Math.min(1, (ora - o.t0) / o.dur) : 1;
      if (o.forme && o.t === tab()) disegnaParte(o, p);
      o.fatto = p >= 1;
      if (p < 0.6) break;                                          // il prossimo parte quando questo è a buon punto
    }
    if (fermo()) while (coda.length && coda[0].fatto) { const o = coda.shift(); esegui(o); o.ric.chiudi(); }
    state.dirty = true;
  }

  // ─── Comandi ───────────────────────────────────────────────────────────────
  const COMANDO = new RegExp(`^(titolo|testo|formula|passo|triangolo|${Object.keys(F.DISEGNI).join('|')}|cambia|colore|font|grandezza|opacita|livello|sposta|allinea|disponi|stile|penna|sfondo|pannelli|togli|evidenzia|pulisci|chiedi|niente)(?:\\s+(.*))?$`);
  const PULISCI = /pulisc|pulit|(?:cancell\w*|togli|leva|via)\s+(?:tutt|la\s+(?:lavagna|pagina))|ricominc|svuot|azzer/i;

  function comando(ric, riga) {
    if (!/^(titolo|testo|formula|passo)\b/.test(riga)) riga = riga.replace(/opacità/g, 'opacita');
    const c = riga.match(COMANDO);
    if (!c) { registra('riga scartata: ' + riga); return; }
    if (c[1] === 'niente') { ric.niente = true; return; }          // l'insegnante parlava agli studenti
    const [, nome, arg = ''] = c, t = ric.t;
    const m0 = ric.m = ric.m || misure(t);
    ric.n = ric.n || (t.voceR = (t.voceR || 0) + 1);
    const num = parseInt((arg.match(/#\s*(\d+)/) || arg.match(/^(\d+)/) || [])[1], 10), resto = arg.replace(/^#?\s*\d+\s*/, '').trim();
    const avvisa = (s, r) => { mostra(s, true); ric.avviso = true; registra(s + ' ' + r); };

    if (nome === 'chiedi') { mostra((arg.match(/^"(.*)"\s*$/) || [, arg])[1]); ric.avviso = true; return; }
    if (nome === 'pulisci') {
      if (PULISCI.test(ric.testo)) { accoda({ tipo: 'pulisci', t, ric }); ric.col = null; }
      else registra('pulisci ignorato: ' + ric.testo);
      return;
    }
    if (nome === 'togli' && /^(segn[io]\b|s\d+\b)/i.test(arg)) {             // quelli fatti a mano, numerati nello stato
      const quali = (arg.match(/\d+/g) || []).map(Number), scelti = segniDi(ric).filter((s, i) => !quali.length || quali.includes(i + 1)).flatMap(s => s.items);
      if (scelti.length) accoda({ tipo: 'toglimano', t, ric, scelti: new Set(scelti) });
      return;
    }
    if (nome === 'pannelli') { pannelli(!/^\s*nascondi/i.test(arg), arg.replace(/^\s*(nascondi|mostra)/i, '')); ric.m = null; return; }
    if (nome === 'penna') { const c = tinta(arg.replace(/"/g, '').trim()); if (c) { selectColor(c); ric.m = null; } return; }
    if (nome === 'sfondo') { quandoFermo(() => { if (!state.tabs.includes(t)) return; const c = fondo(arg.replace(/"/g, '')); if (c) sfondo(c, t); else registra('sfondo che non c\'è: ' + arg); }); ric.m = null; return; }
    if (nome === 'stile') {                                        // da qui in poi, su questa pagina
      const o = F.argomenti(arg).o;
      t.voceStile = /normale|^$/.test(arg.trim()) ? null : { ...t.voceStile, ...Object.fromEntries(Object.entries(o).filter(([k]) => /^(colore|font|grandezza|grassetto)$/.test(k))) };
      return;
    }
    if (nome === 'togli') { if (num) accoda({ tipo: nome, t, ric, n: num }); return; }
    if (nome === 'evidenzia') { if (num) accoda({ tipo: nome, t, ric, n: num, colore: tinta((arg.match(/colore=(\S+)/) || [])[1]) }); return; }

    if (nome === 'opacita') {                                      // opacita #N 0.4, opacita #N linee 0.4
      const v = F.opac(resto.replace(/linee|"/g, ''));
      if (num && v !== undefined) accoda({ tipo: nome, t, ric, n: num, v, linee: /linee/.test(resto) }); else registra('riga scartata: ' + riga);
      return;
    }
    if (nome === 'livello') {                                      // livello #N davanti, livello #N sotto #M
      const rif = parseInt((resto.match(/#\s*(\d+)/) || [])[1], 10), dove = /sotto|dietro|fondo/.test(resto) ? rif ? 'sotto' : 'dietro' : /giù|giu|indietro/.test(resto) ? 'giu' : rif ? 'sopra' : /\bsu\b|avanti(?<!davanti)/.test(resto) ? 'su' : 'davanti';
      if (num) accoda({ tipo: nome, t, ric, n: num, dove, rif });
      return;
    }

    // Un pezzo da muovere: i blocchi nominati con ciò che portano con sé, più i segni a mano nominati
    const pezzo = (nums, tutto, segni) => {
      const d = domani(t), g = gruppo(t, nums, tutto, d), mano = new Set([...g.mano, ...segni.flatMap(z => z.items)]), rr = [...(g.r ? [g.r] : []), ...segni.map(z => segnoDomani(z, d))];
      return { bl: g.bl, mano, r: rr.length ? unione(rr) : null };
    };
    const trasla = (p, dx, dy) => { if (Math.abs(dx) + Math.abs(dy) > 0.01) accoda({ tipo: 'trasla', t, ric, bl: p.bl, mano: p.mano, dx, dy }); };
    // Ogni cosa nominata è un pezzo rigido: un blocco con quello che porta con sé, o un segno a mano
    const pezzi = b => {
      const d = domani(t), presi = new Set(b.segni.flatMap(z => z.items)), visti = new Set(), out = [];
      const figli = n => /\sdentro=#?\d/.test(d.desc.get(n) || '') ? 1 : 0;
      for (const n of (b.tutto ? [...d.bl.keys()] : b.nums).sort((x, y) => figli(x) - figli(y))) {   // prima chi porta, poi chi è portato
        if (visti.has(n)) continue;
        const p = pezzo([n], false, []);
        if (!p.r) continue;
        p.bl.forEach(k => visti.add(k)); presi.forEach(z => p.mano.delete(z));
        p.titolo = /^titolo\b/.test(d.desc.get(n) || ''); p.n = n;
        out.push(p);
      }
      const portati = new Set(out.flatMap(p => [...p.mano]));
      for (const z of b.tutto ? segniDi(ric).filter(z => !z.items.some(i => portati.has(i))) : b.segni) { const p = pezzo([], false, [z]); if (p.r) out.push(p); }
      return b.tutto ? out : [...b.nums.map(n => out.find(p => p.n === n)), ...out.filter(p => !p.n)].filter((p, i, v) => p && v.indexOf(p) === i);   // nell'ordine in cui sono stati nominati
    };
    if (nome === 'sposta') {                                       // quello che è nominato si muove insieme, disposto com'è
      const b = bersagli(ric, arg), di = b.resto.match(/di=\s*"?(-?[\d.,]+)\s*;\s*(-?[\d.,]+)/);
      if (!b.tutto && !b.segni.length && b.nums.length === 1 && ric.mossi && ric.mossi.has(b.nums[0])) return;   // si è già mosso col suo gruppo
      const g = pezzo(b.nums, b.tutto, b.segni);
      if (!g.r) { registra('niente da spostare: ' + riga); return; }
      const u = (ric.pag || foglio(t)).k, num = z => parseFloat(z.replace(',', '.'));
      let p = di ? { x: g.r.x0 + num(di[1]) * u, y: g.r.y0 - num(di[2]) * u } : meta(ric, g.r, b.resto, b.segni.length > 0, false, g.bl);
      // verso un lato dello schermo: il posto libero più vicino; «al centro» o accanto a qualcosa è proprio lì
      if (!di && !p.q && !b.tutto && !/centro/.test(b.resto)) p = pressoA(ric, g.r.x1 - g.r.x0, g.r.y1 - g.r.y0, p.x, p.y, null, intorno(t, g.bl, g.mano)) || p;
      if (p.q && /sopra/.test(b.resto)) scendi(ric, fascia(ric.m, p.x, p.x + g.r.x1 - g.r.x0).su - p.y);   // in cima non c'è posto: scende tutto, lui compreso
      ric.mossi = new Set([...(ric.mossi || []), ...g.bl]);
      trasla(g, p.x - g.r.x0, p.y - g.r.y0);
      return;
    }
    if (nome === 'allinea') {                                      // ognuno si muove per conto suo, lungo una direzione sola
      const b = bersagli(ric, arg), buoni = pezzi(b);
      if (buoni.length < 2) { registra('allinea: servono almeno due cose: ' + riga); return; }
      const come = b.resto.toLowerCase(), orizz = /alto|basso|mezzo|riga/.test(come), sp = come.match(/spazio=\s*"?([\w.,]+)/), u = (ric.pag || foglio(t)).k;
      const A = orizz ? ['y0', 'y1', 'x0', 'x1'] : ['x0', 'x1', 'y0', 'y1'], [a0, a1, b0, b1] = A, med = k => (k.r[a0] + k.r[a1]) / 2;
      const meta_ = /alto|sinistra|colonna/.test(come) ? Math.min(...buoni.map(p => p.r[a0])) : /basso|destra/.test(come) ? Math.max(...buoni.map(p => p.r[a1])) : buoni.reduce((z, p) => z + med(p), 0) / buoni.length;
      const fila = [...buoni].sort((p, q) => p.r[b0] - q.r[b0]), lungo = fila.reduce((z, p) => z + p.r[b1] - p.r[b0], 0);
      // distanze uguali: quelle che ci stanno fra il primo e l'ultimo, ma mai meno di un respiro (niente sovrapposizioni)
      const passo = !sp ? null : /ugual/.test(sp[1]) ? Math.max((Math.max(...fila.map(p => p.r[b1])) - fila[0].r[b0] - lungo) / (fila.length - 1), ric.m.gap * 2) : parseFloat(sp[1].replace(',', '.')) * u;
      let dove = fila[0].r[b0];
      for (const p of fila) {
        const da = /alto|sinistra|colonna/.test(come) ? meta_ - p.r[a0] : /basso|destra/.test(come) ? meta_ - p.r[a1] : meta_ - med(p), db = passo == null || !Number.isFinite(passo) ? 0 : dove - p.r[b0];
        dove += p.r[b1] - p.r[b0] + (passo || 0);
        trasla(p, orizz ? db : da, orizz ? da : db);
      }
      return;
    }
    if (nome === 'disponi') {                                      // in fila, in colonna o in ordine: mai sovrapposti, centrati sullo schermo se non si dice dove
      const b = bersagli(ric, arg);
      if (!b.nums.length && !b.segni.length) b.tutto = true;
      const m = ric.m, v = m.v, come = b.resto.toLowerCase(), ps = pezzi(b);
      if (!ps.length) { registra('niente da disporre: ' + riga); return; }
      const sp = come.match(/spazio=\s*"?([\d.,]+)/), u = (ric.pag || foglio(t)).k, dato = sp && parseFloat(sp[1].replace(',', '.')) * u;
      const gx = dato || m.gap * 3, gy = dato || m.gap * 2.5, L = p => p.r.x1 - p.r.x0, A = p => p.r.y1 - p.r.y0, cx = p => (p.r.x0 + p.r.x1) / 2, cy = p => (p.r.y0 + p.r.y1) / 2;
      let righe;
      if (/colonn|sotto l.altr|vertical|incolonn/.test(come)) righe = (b.tutto ? [...ps].sort((p, q) => cy(p) - cy(q)) : ps).map(p => [p]);
      else if (/riga|fila|fianc|accanto|orizzont/.test(come)) righe = [b.tutto ? [...ps].sort((p, q) => cx(p) - cx(q)) : ps];
      else {                                                       // in ordine: restano le righe che ci sono già, ogni titolo per conto suo
        righe = [];
        for (const p of [...ps].sort((p, q) => cy(p) - cy(q))) {
          const r = righe[righe.length - 1];
          if (r && !p.titolo && !r.titolo && Math.min(p.r.y1, r.y1) - Math.max(p.r.y0, r.y0) >= 0.4 * Math.min(A(p), r.y1 - r.y0)) { r.push(p); r.y0 = Math.min(r.y0, p.r.y0); r.y1 = Math.max(r.y1, p.r.y1); }
          else righe.push(Object.assign([p], { y0: p.r.y0, y1: p.r.y1, titolo: p.titolo }));
        }
        righe.forEach(r => r.sort((p, q) => cx(p) - cx(q)));
      }
      const W = v.x1 - v.x0, ordine = !/colonn|sotto l.altr|vertical|incolonn|riga|fila|fianc|accanto|orizzont/.test(come);
      // una riga che non sta nello schermo va a capo
      const capo = (rr, gx) => rr.flatMap(r => { const out = [[]]; let w = 0; for (const p of r) { const c = out[out.length - 1]; if (c.length && w + gx + L(p) > W) { out.push([p]); w = L(p); } else { w += (c.length ? gx : 0) + L(p); c.push(p); } } return out; });
      const conta = (rr, gx, gy) => { const mis = rr.map(r => ({ r, w: r.reduce((z, p) => z + L(p), 0) + gx * (r.length - 1), h: Math.max(...r.map(A)) })); return { mis, gx, gy, TW: Math.max(...mis.map(z => z.w)), TH: mis.reduce((z, k) => z + k.h, 0) + gy * (mis.length - 1) }; };
      const luogo = come.replace(/spazio=\S+/, '').replace(/colonn\w*|sotto l.altr\w*|vertical\w*|incolonn\w*|riga|fila|fianc\w*|accanto|orizzont\w*/g, ' ');
      const detto = /centro|destra|sinistra|alto|basso|sopra|sotto|#\s*\d/.test(luogo), miei = new Set(ps.flatMap(p => [...p.bl])), mano = new Set(ps.flatMap(p => [...p.mano]));
      let D = conta(capo(righe, gx), gx, gy);
      const banda = () => fascia(m, v.cx - D.TW / 2, v.cx + D.TW / 2), alto = () => { const f = banda(); return f.giu - f.su; }, quanto = E => Math.min(alto() / E.TH, W / E.TW);
      if (quanto(D) < 1) {                                         // non ci sta: si provano altre disposizioni e si tiene quella che ci sta meglio
        const prove = [D];
        if (ordine) {                                              // le righe si riempiono fino al bordo, i titoli restano soli
          const piene = [];
          for (const r of righe) { const u = piene[piene.length - 1]; if (r[0].titolo || !u || u[0].titolo) piene.push([...r]); else u.push(...r); }
          prove.push(conta(capo(piene, gx), gx, gy));
        }
        if (!dato) for (const E of [...prove]) if (E.mis.length > 1) {   // le distanze si stringono, fino a un respiro
          const stretto = Math.max(m.gap, (alto() - (E.TH - gy * (E.mis.length - 1))) / (E.mis.length - 1));
          if (stretto < gy) prove.push(conta(E.mis.map(z => z.r), gx, stretto));
        }
        prove.push(conta(righe, gx, gy));                          // senza andare a capo: guardata da più lontano può starci meglio
        D = prove.find(E => quanto(E) >= 1) || prove.reduce((a, E) => quanto(E) > quanto(a) + 0.01 ? E : a);
      }
      const { mis, TW, TH } = D, f = banda();
      let x = Math.max(v.x0, Math.min(v.cx - TW / 2, v.x1 - TW)), y = v.cy - TH / 2;
      if (detto) ({ x, y } = meta(ric, { x0: x, y0: y, x1: x + TW, y1: y + TH }, luogo, false, true, miei));
      const su = f.su, giu = f.giu, k = Math.min((giu - su) / TH, W / TW);
      if (k < 0.999 && k >= 0.5 && !/#\s*\d/.test(luogo)) {         // non ci sta nemmeno così: si guarda da un po' più lontano
        x = (v.x0 + v.x1 - TW) / 2; y = (su + giu - TH) / 2;
        accoda({ tipo: 'zoom', t, ric, k, wx: (v.x0 + v.x1) / 2, wy: (su + giu) / 2 });
      } else {
        if (!/#\s*\d/.test(luogo)) y = TH > giu - su ? su : /alto/.test(luogo) ? su : /basso/.test(luogo) ? giu - TH : detto && !/centro/.test(luogo) ? Math.max(su, Math.min(y, giu - TH)) : su + (giu - su - TH) / 2;
        if (!detto && !b.tutto) ({ x, y } = pressoA(ric, TW, TH, x, y, null, intorno(t, miei, mano)) || { x, y });   // c'è altro in mezzo: lì vicino
      }
      let yy = y;
      for (const R of mis) {
        let xx = x + (TW - R.w) / 2;
        for (const p of R.r) { trasla(p, xx - p.r.x0, yy + (R.h - A(p)) / 2 - p.r.y0); xx += L(p) + D.gx; }
        yy += R.h + D.gy;
      }
      ric.mossi = new Set([...(ric.mossi || []), ...miei]);
      return;
    }
    // Un blocco che cambia tiene il suo numero e il suo posto
    const inArrivo = nome === 'sposta' && coda.filter(o => o.t === t && o.n === num && o.forme).pop();
    if (inArrivo && inArrivo.t0 === undefined) { coda.splice(coda.indexOf(inArrivo), 1); trasloca(ric, num, inArrivo.forme.map(s => ({ ...s, bd: inArrivo.desc })), resto, inArrivo.dur, inArrivo.figura); return; }
    const suoi = num ? t.shapes.filter(s => s.bl === num && !s.cornice) : [], descr = suoi.length ? suoi[0].bd : '';
    if (/^(cambia|colore|font|grandezza|sposta)$/.test(nome)) {
      if (!suoi.length) { registra('blocco che non c\'è: ' + riga); return; }
      if (nome === 'cambia') { disegna(ric, resto, { n: num, r: riquadro(suoi), eq: suoi[0].f && suoi[0].f.eq != null ? suoi[0].v[0].x + suoi[0].f.eq * (suoi[0].v[1].x - suoi[0].v[0].x) / suoi[0].f.w : null }, avvisa); return; }
      if (nome === 'sposta') { trasloca(ric, num, suoi, resto); return; }
      const prima = (descr.match(/\sgrandezza=([\d.]+)/) || [])[1] || 1, v = resto.replace(/^"|"$/g, '');
      const val = nome === 'grandezza' ? String(Math.round(lim((GRANDEZZE[v] || parseFloat(v.replace(',', '.')) || 1) * prima, 0.4, 4) * 100) / 100) : v;
      disegna(ric, descr.replace(new RegExp(`\\s${nome}=("[^"]*"|\\S+)`), '') + ` ${nome}=${/\s/.test(val) ? `"${val}"` : val}`, { n: num, r: riquadro(suoi) }, avvisa);
      return;
    }
    disegna(ric, riga, null, avvisa);
  }

  // Riquadro di un blocco, anche se sta ancora comparendo
  function posto(t, n) {
    const a = t.shapes.filter(s => s.bl === n && !s.cornice), c = coda.filter(o => o.t === t && o.n === n && o.forme).pop();
    return c ? c.r : a.length ? riquadro(a) : null;
  }
  function centraSu(forme, b) {
    const r = riquadro(forme), w = r.x1 - r.x0, h = r.y1 - r.y0, x = (b.x0 + b.x1 - w) / 2, y = (b.y0 + b.y1 - h) / 2;
    sposta(forme, x - r.x0, y - r.y0);
    return { x0: x, y0: y, x1: x + w, y1: y + h };
  }
  // «#1 #2 s3 centro»: i blocchi (#N) e i segni a mano (sN) nominati in testa, poi il resto
  function bersagli(ric, testo) {
    const re = /\s*(?:(tutt[oaie])\b|(ultim[oa])\b|(nuov[ie])\b|#\s*(\d+)|s(\d+)\b|segn[io]\s+((?:\d+[\s,]*)+)|(\d+)\b)[\s,]*/iy, b = { tutto: false, nums: [], segni: [], resto: '' };
    let m, fine = 0;
    const blocco = n => { if (n && !b.nums.includes(n)) b.nums.push(n); };
    while ((m = re.exec(testo))) {
      fine = re.lastIndex;
      if (m[1]) b.tutto = true; else if (m[2]) blocco(ultimo(ric, domani(ric.t))); else if (m[3]) (ric.nuovi || []).forEach(blocco); else if (m[4] || m[7]) blocco(+(m[4] || m[7]));
      else for (const k of (m[5] || m[6]).match(/\d+/g)) { const g = segniDi(ric)[k - 1]; if (g && !b.segni.includes(g)) b.segni.push(g); }
    }
    b.resto = testo.slice(fine).trim();
    return b;
  }
  // La lavagna come sarà a coda finita: dove sta ogni blocco, anche quelli che devono ancora comparire o spostarsi,
  // e di quanto si saranno mossi i segni a mano. I comandi di una stessa risposta ragionano su questa, non su quello che si vede adesso
  function domani(t) {
    const per = new Map(), bl = new Map(), desc = new Map(), mano = new Map();
    for (const s of t.shapes) if (s.bl && !s.cornice) { if (!per.has(s.bl)) per.set(s.bl, []); per.get(s.bl).push(s); }
    for (const [n, f] of per) { bl.set(n, riquadro(f)); desc.set(n, f[0].bd); }
    for (const o of coda) if (o.t === t) {
      if (o.tipo === 'pulisci') { bl.clear(); desc.clear(); }
      else if (o.tipo === 'togli') bl.delete(o.n);
      else if (o.tipo === 'blocco' && o.r) { bl.set(o.n, o.r); desc.set(o.n, o.desc); }
      else if (o.tipo === 'trasla') {
        for (const n of o.bl) { const r = bl.get(n); if (r) bl.set(n, { x0: r.x0 + o.dx, y0: r.y0 + o.dy, x1: r.x1 + o.dx, y1: r.y1 + o.dy }); }
        for (const z of o.mano) { const k = mano.get(z) || [0, 0]; mano.set(z, [k[0] + o.dx, k[1] + o.dy]); }
      }
    }
    return { bl, desc, mano };
  }
  const mosso = (r, k) => k ? { x0: r.x0 + k[0], y0: r.y0 + k[1], x1: r.x1 + k[0], y1: r.y1 + k[1] } : r;
  const segnoDomani = (g, d) => mosso(g.r, d.mano.get(g.items[0]));
  const ultimo = (ric, d) => ric.ultimo && d.bl.has(ric.ultimo) ? ric.ultimo : Math.max(0, ...d.bl.keys()) || null;
  const scatola = s => s.points ? (b => ({ x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h }))(strokeBboxW(s)) : riquadro([s]);
  // Quello che resta fermo attorno a chi si muove
  function intorno(t, bl, mano) {
    const d = domani(t); mano = new Set(mano);
    return [...[...d.bl].filter(([n]) => !bl.has(n)).map(([, r]) => r), ...sciolti(t).filter(s => !mano.has(s) && (!s.points || s.points.length)).map(s => mosso(scatola(s), d.mano.get(s)))];
  }
  // Dove va a finire il riquadro r: un lato, un angolo o il centro dello schermo, oppure rispetto a un blocco o a un segno (q).
  // fine: vicino e sulla stessa riga, come una scritta che continua; altrimenti alla distanza fra due blocchi
  function meta(ric, r, dove, fine, asse, miei) {
    const { t, m } = ric, v = m.v, w = r.x1 - r.x0, h = r.y1 - r.y0, dentro = (a, lo, hi) => Math.max(lo, Math.min(a, hi));
    const d = domani(t), rr = [];
    let sg = false, n = null;
    for (const z of dove.matchAll(/#\s*(\d+)|\bs\s*(\d+)\b|\b(ultim[oa]|tutt[oaie])\b/gi)) {
      if (z[1]) { if (d.bl.has(+z[1])) { rr.push(d.bl.get(+z[1])); n = +z[1]; } }
      else if (z[2]) { const g = segniDi(ric)[z[2] - 1]; if (g) { rr.push(segnoDomani(g, d)); sg = true; } }
      else if (/^u/i.test(z[3])) { const k = ultimo(ric, d); if (k) { rr.push(d.bl.get(k)); n = k; } }
      else { rr.push(...intorno(t, miei || new Set(), new Set())); asse = true; }   // tutto quello che c'è, tranne chi si sta muovendo
    }
    const q = rr.length ? unione(rr) : null;
    if (rr.length > 1) { asse = true; n = null; }
    const sotto = /sotto|giù|giu/.test(dove), sopra = /sopra/.test(dove), sin = /sinistra|prima/.test(dove);
    let x = r.x0, y = r.y0;
    if (q && /sovrappo|dentro|addosso/.test(dove)) { x = (q.x0 + q.x1 - w) / 2; y = (q.y0 + q.y1 - h) / 2; }
    else if (q && (fine || (sg && rr.length === 1))) {
      const hq = q.y1 - q.y0, k = Math.max(Math.min(hq, h || hq) * 0.45, m.fs * 0.3), my = (q.y0 + q.y1 - h) / 2, mx = asse ? (q.x0 + q.x1 - w) / 2 : q.x0;
      if (sotto) { x = mx; y = q.y1 + k * 1.3; } else if (sopra) { x = mx; y = q.y0 - h - k * 1.3; } else if (sin) { x = q.x0 - w - k; y = my; } else { x = q.x1 + k; y = my; }
    }
    else if (q) {                                                  // fra blocchi: accanto alla stessa altezza (in mezzo, se è più basso), sopra e sotto dal bordo sinistro o in asse
      const my = h <= q.y1 - q.y0 ? (q.y0 + q.y1 - h) / 2 : q.y0, mx = asse ? (q.x0 + q.x1 - w) / 2 : q.x0;
      if (sotto) { x = mx; y = q.y1 + m.gap * 2; } else if (sopra) { x = mx; y = q.y0 - h - m.gap * 2; } else if (sin) { x = q.x0 - w - m.gap * 3; y = my; } else { x = q.x1 + m.gap * 3; y = my; }
    }
    else {
      const su = /alto|\bsu\b|sopra/.test(dove), giu = /basso|giù|giu|sotto/.test(dove);
      if (/centro/.test(dove)) { x = dentro(v.cx - w / 2, v.x0, Math.max(v.x0, v.x1 - w)); if (!su && !giu) y = v.cy - h / 2; }
      if (/destra/.test(dove)) x = v.x1 - w; if (/sinistra/.test(dove)) x = v.x0;
      if (su) y = v.y0; if (giu) y = v.y1 - h;
    }
    return { x, y, q, n };
  }
  // Che cosa si muove insieme: i blocchi nominati, quelli disegnati dentro di loro, i segni a mano che hanno sopra
  function gruppo(t, nums, tutto, d = domani(t)) {
    const bl = new Set(tutto ? d.bl.keys() : nums.filter(n => d.bl.has(n)));
    for (let cresce = true; cresce;) { cresce = false; for (const [n, ds] of d.desc) { const p = d.bl.has(n) && !bl.has(n) && parseInt((String(ds).match(/\sdentro=#?(\d+)/) || [])[1], 10); if (p && bl.has(p)) { bl.add(n); cresce = true; } } }
    const rr = [...bl].map(n => largo(d.bl.get(n), 4)), box = s => mosso(scatola(s), d.mano.get(s));
    const mano = sciolti(t).filter(s => (!s.points || s.points.length) && (tutto || rr.some(r => { const b = box(s), x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2; return x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1; })));
    const tutti = [...rr, ...mano.map(box)];
    return { bl, mano, r: tutti.length ? unione(tutti) : null };
  }
  function trasloca(ric, n, suoi, dove, dur = 200, figura) {
    const { t, m } = ric, forme = suoi.map(deepCloneShape), r = riquadro(forme), w = r.x1 - r.x0, h = r.y1 - r.y0, v = m.v;
    const { x, y, q } = meta(ric, r, dove);
    accoda({ tipo: 'togli', t, ric, n });
    if (q && /sovrappo|dentro|addosso/.test(dove)) { accoda({ tipo: 'blocco', t, ric, forme, r: centraSu(forme, q), n, dur, figura, desc: suoi[0].bd }); return; }
    const p = !q && /centro/.test(dove) ? { x, y } : pressoA(ric, w, h, x, y) || { x, y };   // «al centro» è proprio il centro, anche se c'è altro
    sposta(forme, p.x - r.x0, p.y - r.y0);
    accoda({ tipo: 'blocco', t, ric, forme, r: { x0: p.x, y0: p.y, x1: p.x + w, y1: p.y + h }, n, dur, figura, desc: suoi[0].bd });
  }

  function disegna(ric, riga, al, avvisa) {
    const c = riga.match(COMANDO), t = ric.t;
    if (!c) { registra('riga scartata: ' + riga); return; }
    const [, nome, arg = ''] = c, DIS = F.DISEGNI[nome];
    const coda_ = arg.match(/^"(.*?)"\s*((?:[a-z]+=(?:"[^"]*"|\S+)\s*)*)$/), scritta = /^(titolo|testo|formula|passo)$/.test(nome);
    const str = (scritta ? coda_ ? coda_[1] : arg.replace(/^"|"$/g, '') : arg).trim(), a = F.argomenti(scritta ? (coda_ || [])[2] || '' : arg);
    // Lo stile della pagina entra nella riga: così il blocco resta com'è anche se lo stile cambia
    const st = t.voceStile || {}, piu = al ? [] : Object.entries(st).filter(([k]) => a.o[k] === undefined && (scritta || nome === 'tabella' || k !== 'colore'));
    piu.forEach(([k, v]) => { a.o[k] = v; });
    Scrittura.attiva = Scrittura.pronta && MIA.test(a.o.font || '');   // la scrittura dell'insegnante solo se chiesta; vale fino al prossimo disegno
    const desc = riga + piu.map(([k, v]) => ` ${k}=${/\s/.test(v) ? `"${v}"` : v}`).join(''), m0 = vesti(ric.m, a.o, nome);
    // dopo=s3, sotto=s3, sopra=, prima= (anche #N): la scritta continua quella fatta a mano, alla sua altezza e subito accanto
    let verso = !al && ['dopo', 'accanto', 'sotto', 'sopra', 'prima'].find(k => a.o[k]);
    const dove_ = verso && a.o[verso], versoSegno = verso && /^s\d+$/i.test(dove_) && segniDi(ric)[dove_.slice(1) - 1];
    if (versoSegno && !a.o.grandezza) ric.scala = lim((versoSegno.riga || versoSegno.r.y1 - versoSegno.r.y0) / 0.92 / ric.m.fs, 0.45, 3);
    const k_ = scritta && !al && !a.o.grandezza && ric.scala || 1, m = k_ === 1 ? m0 : { ...m0, fs: m0.fs * k_, gap: m0.gap * k_, tratto: m0.tratto * Math.sqrt(k_) };
    if (a.o.colore && a.o.riempi && tinta(a.o.colore)) m.linea = pieno(a.o.colore);   // contorno nero attorno a una zona colorata
    const metti = (forme, opz) => {
      const r = riquadro(forme), w = r.x1 - r.x0, h = r.y1 - r.y0, v = m.v;
      const qui = (p, rif) => {                                    // messo dove è stato detto: il resto della risposta continua lì sotto
        sposta(forme, p.x - r.x0, p.y - r.y0);
        const q = { x0: p.x, y0: p.y, x1: p.x + w, y1: p.y + h };
        ric.col = { x: verso === 'dopo' && rif ? rif.x0 : q.x0, y: (rif && verso !== 'accanto' ? Math.max(q.y1, rif.y1) : q.y1) + m.gap, eq: opz && opz.eq != null ? q.x0 + opz.eq : null }; ric.ancorato = true;
        return q;
      };
      if (verso) {
        // accanto a una scritta a mano, o una scritta che ne continua un'altra: vicina e sulla stessa riga. Fra blocchi: alla distanza dei blocchi
        const stretto = verso !== 'accanto' && (/\bs\s*\d/i.test(dove_) || (scritta && /dopo|prima/.test(verso))), asse = nome === 'titolo' && /sopra|sotto/.test(verso);
        let p = meta(ric, r, `${verso} ${dove_}`, stretto, asse);
        if (p.q && !stretto && !/sopra|sotto/.test(verso) && (p.x + w > v.x1 || p.x < v.x0)) {      // di lato non c'è posto
          const serve = p.x < v.x0 ? v.x0 - p.x : v.x1 - p.x - w, g = p.n && gruppo(t, [p.n]);
          const mosso_ = g && g.r && { x0: g.r.x0 + serve, y0: g.r.y0, x1: g.r.x1 + serve, y1: g.r.y1 };
          if (mosso_ && mosso_.x0 >= v.x0 && mosso_.x1 <= v.x1 && libero(largo(mosso_, m.gap * 0.4), intorno(t, g.bl, g.mano))) {   // si fa spazio spostando l'altro, se non finisce su qualcosa
            accoda({ tipo: 'trasla', t, ric, bl: g.bl, mano: new Set(g.mano), dx: serve, dy: 0 });
            p = meta(ric, r, `${verso} ${dove_}`, false, asse);
          } else p = meta(ric, r, `sotto ${dove_}`, false, asse);                                  // non ci sta nemmeno così: sotto
        }
        if (p.q && verso === 'sopra' && !stretto) {                   // in cima non c'è posto: tutto il resto scende
          const manca = fascia(m, p.x, p.x + w).su - p.y;
          if (manca > 0.5) { scendi(ric, manca); p = meta(ric, r, `${verso} ${dove_}`, stretto, asse); }
        }
        if (p.q) return qui(p, p.q);
      }
      if (!al && a.o.posto) {                                      // un punto dello schermo: lì, o nel posto libero più vicino
        const x0 = Math.max(v.x0, Math.min(v.cx - w / 2, v.x1 - w)), p = meta(ric, { x0, y0: v.cy - h / 2, x1: x0 + w, y1: v.cy + h / 2 }, String(a.o.posto).toLowerCase());
        const ost = ostacoli(ric).map(z => largo(z, m.gap * 0.4));
        let lib = pressoA(ric, w, h, p.x, p.y);
        for (let y = p.y, i = 0; !lib && i < 600; y += m.fs * 0.5, i++) if (libero({ x0: p.x, y0: y, x1: p.x + w, y1: y + h }, ost)) lib = { x: p.x, y };
        return qui(lib || p);
      }
      const base = !al && a.o.sovrapposto && posto(t, parseInt(a.o.sovrapposto.replace(/\D/g, ''), 10));
      if (base) return centraSu(forme, base);
      if (!al) return colloca(ric, forme, opz);
      accoda({ tipo: 'togli', t, ric, n: al.n });
      if (a.o.sovrapposto) return centraSu(forme, al.r);
      const x = al.eq != null && opz && opz.eq != null ? al.eq - opz.eq : al.r.x0;
      const p = pressoA(ric, w, h, Math.max(ric.m.v.x0, Math.min(x, ric.m.v.x1 - w)), al.r.y0, al.r);
      if (!p) { ric.col = null; return colloca(ric, forme, opz); }
      sposta(forme, p.x - r.x0, p.y - r.y0);
      return { x0: p.x, y0: p.y, x1: p.x + w, y1: p.y + h };
    };
    const blocco = (forme, q, dur, figura) => {
      for (const k of ['opacita', 'opacitalinee']) { const v = F.opac(a.o[k]); if (v !== undefined) sfuma(forme, v, k === 'opacitalinee'); }
      const n = al ? al.n : t.voceN = Math.max(t.voceN || 0, ...t.shapes.map(s => s.bl || 0)) + 1;
      if (!al) { ric.ultimo = n; (ric.nuovi = ric.nuovi || []).push(n); }
      accoda({ tipo: 'blocco', t, ric, forme, r: q, n, dur, figura, desc });
    };
    if (scritta) {
      if (!str) return;
      if (nome === 'titolo' || nome === 'testo') {
        const tit = nome === 'titolo', corpo = m.fs * (tit ? 1.2 : 0.95), { forme } = F.misto(str, corpo, tit ? m.titolo : m.base, Math.max(m.col, m.fs * 12), m.stile);
        blocco(forme, metti(forme, { dopo: m.gap * (tit ? 1.2 : 1) }), 260);
        return;
      }
      const t0 = performance.now();
      let f, corpo = m.fs * 1.1, forme;
      try {
        f = impagina(str);
        ric.ms.push(performance.now() - t0);
        const largo_ = f.w * corpo / CORPO, q_ = verso === 'dopo' && meta(ric, { x0: 0, y0: 0, x1: largo_, y1: corpo }, `dopo ${dove_}`, true);
        // accanto a una scritta c'è solo lo spazio fino al bordo: si stringe un po', e se non basta va a capo sotto
        if (q_ && q_.q && q_.x + largo_ > m.v.x1) { const k = (m.v.x1 - q_.x) / largo_; if (k >= 0.6) corpo *= k; else verso = 'sotto'; }
        corpo *= Math.min(1, (m.v.x1 - m.v.x0) / (f.w * corpo / CORPO));
        forme = [fFormula(f, 0, 0, corpo, m.base)];
      } catch (e) {                                                // LaTeX che KaTeX non capisce: com'è scritto
        f = null;
        registra('formula non letta: ' + str + ' — ' + e.message);
        forme = [fTesto(str, 0, 0, m.fs * 0.9, m.base)];
      }
      blocco(forme, metti(forme, { passo: nome === 'passo', eq: f && f.eq != null ? f.eq * corpo / CORPO : null }), 260);
      return;
    }
    if (nome === 'figura' && a.o.dentro) {                           // sulle coordinate di un altro blocco o della pagina: il posto è quello, non si cerca
      const n = parseInt(a.o.dentro.replace(/\D/g, ''), 10);
      m.mappa = n ? mappaBlocco(t, n) : ric.pag || foglio(t);
      if (!m.mappa) { avvisa('Non trovo la figura su cui disegnare.', riga); return; }
    }
    let forme;
    try { forme = nome === 'triangolo' ? triangolo(arg, m) : DIS(a, m); }
    catch (e) { avvisa(e instanceof TypeError || e instanceof RangeError ? 'Non sono riuscito a disegnarlo.' : e.message, riga + (e instanceof TypeError ? ' ' + e.stack : '')); return; }
    if (!forme.length) return;
    if (forme.some(s => s.v && s.v.some(p => !Number.isFinite(p.x + p.y)))) { avvisa('Non sono riuscito a disegnarlo.', riga); return; }
    if (m.mappa) { if (al) accoda({ tipo: 'togli', t, ric, n: al.n }); blocco(forme, riquadro(forme), 450, true); return; }
    const q = metti(forme);
    blocco(forme, q, nome === 'grafico' ? 900 : nome === 'segni' || nome === 'intervalli' ? 1300 : nome === 'tabella' ? 450 : 650, true);
    if (!al && !ric.ancorato) affianca(ric, q);
  }

  // ─── Sfondo ────────────────────────────────────────────────────────────────
  // Passando da scuro a chiaro il bianco diventa nero, e così gli altri colori della tavolozza
  const FONDI = {
    nero: '#000000', antracite: '#1B1D21', ardesia: '#23282D', grigio: '#23282D', lavagna: '#1F3D2E', verde: '#1F3D2E', bosco: '#12301F', petrolio: '#0F3A42', turchese: '#0B3F3C',
    blu: '#0E2240', notte: '#0A1128', indaco: '#1E1F4B', viola: '#2A1840', bordeaux: '#3B1220', rosso: '#4A1418', marrone: '#2E2018',
    bianco: '#FFFFFF', avorio: '#FFFDF3', crema: '#FFFBEA', carta: '#FFFBEA', beige: '#F2E8D5', sabbia: '#EADBBE', giallo: '#FFF6C2', arancione: '#FFE3C2', pesca: '#FFE9DA', rosa: '#FCE7EF',
    lilla: '#ECE6FA', celeste: '#DDF1FC', azzurro: '#BFE3FA', cielo: '#BFE3FA', menta: '#E0F5E9', argento: '#E3E6EA',
  };
  // Nome detto a voce → colore dello sfondo. «chiaro» e «scuro» valgono per ogni tinta: verde-chiaro, rosso-scuro
  function fondo(nome) {
    const q = leggiTinta(nome, k => FONDI[k] || TINTE[ALTRI[k] || k]);
    if (!q) return /^#[0-9a-f]{6}$/i.test(String(nome).trim()) ? String(nome).trim() : null;
    const base = TINTE[q.k] ? TINTE[q.k][0] : FONDI[q.detto];
    if (q.tono) return q.detto === 'grigio' || q.detto === 'nero' ? (q.tono === 'chiar' ? '#E3E6EA' : '#1B1D21') : mescola(base, q.tono === 'chiar' ? '#FFFFFF' : '#000000', q.tono === 'chiar' ? 0.76 : 0.74);
    return FONDI[q.detto] || FONDI[q.k] || mescola(base, '#000000', 0.7);
  }
  function sfondo(c, t = tab()) {
    if (!/^#[0-9a-f]{6}$/i.test(c)) return;
    const prima = luminance(t.bgColor) > 0.5, dopo = luminance(c) > 0.5, vecchio = t.bgColor;
    t.bgColor = c;
    const mappa = new Map(prima === dopo ? [] : Object.keys(TINTE).flatMap(k => ['', 'chiar', 'scur'].map(z => [inTinta(k, z, prima ? 1 : 0).toLowerCase(), inTinta(k, z, dopo ? 1 : 0)])).reverse());
    const k = x => mappa.get(String(x || '').toLowerCase()) || x, visti = new Set();
    for (const foto of [t, ...t.undoStack, ...t.redoStack]) for (const s of [...foto.strokes, ...(foto.shapes || [])]) {
      if (visti.has(s)) continue;
      visti.add(s);
      if (s.color) s.color = k(s.color);
      if (s.strokeColor && !s.vera) s.strokeColor = k(s.strokeColor);
      if (s.fondo === vecchio) s.fondo = c;
      if (s.velo === vecchio) s.velo = c;
    }
    if (t === tab() && mappa.size) { const n = k(state.activeColor); if (n !== state.activeColor) selectColor(n); }
    if (t === tab()) { itemsChanged(null); renderPalette(); }
    state.dirty = true;
  }

  // ─── Stato della lavagna, in parole ────────────────────────────────────────
  // I segni fatti a mano arrivano a Claude in due modi: un'immagine della pagina e, qui, dove stanno.
  // Coordinate di pagina: la parte che si vede va da x = 0 a x = 100, y sale dal basso con la stessa unità.
  function foglio(t) {
    const tr = t.transform, w = canvas.width / tr.scale, h = canvas.height / tr.scale, x0 = -tr.tx / tr.scale, y0 = -tr.ty / tr.scale, u = w / 100;
    return { x0, y0, w, h, k: u, T: p => ({ x: x0 + p.x * u, y: y0 + h - p.y * u }), inv: p => ({ x: (p.x - x0) / u, y: (y0 + h - p.y) / u }) };
  }
  // Dalle coordinate di una figura o di un grafico già sulla pagina alla pagina, e ritorno
  function mappaBlocco(t, n) {
    const c = coda.filter(o => o.t === t && o.n === n && o.forme).pop(), s = (c ? c.forme : t.shapes.filter(s => s.bl === n)).find(s => s.rif && s.v && s.v.length === s.rif.n);
    if (!s) return null;
    const { a, b, assi } = s.rif, A = s.v[s.rif.i], B = s.v[s.rif.j], X = b.x - a.x, Y = b.y - a.y;
    if (assi) {
      const ux = (B.x - A.x) / X, uy = (B.y - A.y) / Y;
      return { k: Math.min(Math.abs(ux), Math.abs(uy)), T: p => ({ x: A.x + (p.x - a.x) * ux, y: A.y + (p.y - a.y) * uy }), inv: p => ({ x: a.x + (p.x - A.x) / ux, y: a.y + (p.y - A.y) / uy }) };
    }
    // similitudine con l'asse y capovolto: w = A + β·coniugato(z − a)
    const d2 = X * X + Y * Y, dx = B.x - A.x, dy = B.y - A.y, p = (dx * X - dy * Y) / d2, q = (dx * Y + dy * X) / d2, m2 = p * p + q * q;
    return { k: Math.sqrt(m2), T: z => { const x = z.x - a.x, y = a.y - z.y; return { x: A.x + p * x - q * y, y: A.y + p * y + q * x }; },
             inv: w => { const x = w.x - A.x, y = w.y - A.y; return { x: a.x + (p * x + q * y) / m2, y: a.y - (p * y - q * x) / m2 }; } };
  }
  const NOMI_FORME = { circle: 'cerchio', ellipse: 'ellisse', text: 'scritta', line: 'linea', arrow: 'freccia', rect: 'rettangolo', roundedRect: 'rettangolo', square: 'quadrato', cube: 'cubo', cuboid: 'parallelepipedo', prism: 'prisma', pyramid: 'piramide', cone: 'cono', cylinder: 'cilindro', sphere: 'sfera' };
  // Quando un segno è stato visto la prima volta: i tratti fatti fra una richiesta e l'altra stanno insieme
  // (una riga scritta di seguito), quelli fatti in momenti diversi no (le mosse di una partita)
  const epoca = new WeakMap();
  let epoche = 0;
  const sciolti = t => [...t.strokes, ...t.highlighters, ...t.shapes.filter(s => !s.bl)];
  const unione = v => ({ x0: Math.min(...v.map(r => r.x0)), y0: Math.min(...v.map(r => r.y0)), x1: Math.max(...v.map(r => r.x1)), y1: Math.max(...v.map(r => r.y1)) });
  function segniAMano(t) {
    const u = foglio(t).k, seg = [];
    for (const s of [...t.strokes, ...t.highlighters].filter(s => s.points.length).sort((a, b) => (a.seq || 0) - (b.seq || 0))) {
      const v = s.points, a = v[0], b = v[v.length - 1], box = strokeBboxW(s), r = { x0: box.x, y0: box.y, x1: box.x + box.w, y1: box.y + box.h };
      let L = 0, area = 0, scarto = 0;
      const c = Math.hypot(b.x - a.x, b.y - a.y), diam = Math.max(box.w, box.h);
      v.forEach((p, i) => { const q = v[(i + 1) % v.length]; if (i < v.length - 1) L += Math.hypot(q.x - p.x, q.y - p.y); area += p.x * q.y - q.x * p.y; if (c) scarto = Math.max(scarto, Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / c); });
      const tondo = c < diam * 0.45 && diam > u * 0.6 && 2 * Math.PI * Math.abs(area) / (L + c) ** 2 > 0.6;
      seg.push({ items: [s], r, a, b, diam, tipo: diam < u * 0.5 ? 'punto' : tondo ? 'cerchio' : c > L * 0.85 && scarto < c * 0.12 ? 'linea' : 'segno', seq: s.seq || 0, evid: t.highlighters.includes(s), ep: epoca.get(s) ?? Infinity });
    }
    const unisci = (p, q, tipo) => {
      p.items.push(...q.items); p.tipo = tipo; p.seq = Math.max(p.seq, q.seq); p.r = unione([p.r, q.r]); p.diam = Math.max(p.diam, q.diam);
      seg.splice(seg.indexOf(q), 1);
    };
    // Due linee che si tagliano verso la metà, e non tagliano altro, sono una croce (non le righe di una griglia)
    const linee = seg.filter(s => s.tipo === 'linea'), taglio = (p, q) => {
      const d = (p.b.x - p.a.x) * (q.b.y - q.a.y) - (p.b.y - p.a.y) * (q.b.x - q.a.x);
      if (Math.abs(d) < 1e-9) return null;
      return [((q.a.x - p.a.x) * (q.b.y - q.a.y) - (q.a.y - p.a.y) * (q.b.x - q.a.x)) / d, ((q.a.x - p.a.x) * (p.b.y - p.a.y) - (q.a.y - p.a.y) * (p.b.x - p.a.x)) / d];
    };
    const lung = s => Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y), tagli = new Map(linee.map(p => [p, linee.filter(q => { const z = q !== p && lung(q) > lung(p) * 0.4 && lung(q) < lung(p) * 2.5 && taglio(p, q); return z && z.every(k => k > 0.02 && k < 0.98); })]));
    for (const [p, v] of tagli) if (v.length === 1 && tagli.get(v[0]).length === 1 && seg.includes(p) && seg.includes(v[0]) && taglio(p, v[0]).every(k => k > 0.2 && k < 0.8)) unisci(p, v[0], 'croce');
    // Una scritta: tratti dello stesso momento, sulla stessa riga e vicini, o uno sopra l'altro (=, i, frazioni).
    // Restano fuori le linee e i cerchi molto più grandi del resto: una griglia, una sottolineatura, un cerchio attorno
    const alt = seg.map(s => s.r.y1 - s.r.y0).filter(h => h > u).sort((a, b) => a - b), riga = alt.length ? alt[alt.length >> 1] : u * 3;
    const capo = seg.map((_, i) => i), trova = i => capo[i] === i ? i : (capo[i] = trova(capo[i]));
    const grande = (p, q) => (p.tipo === 'linea' || p.tipo === 'cerchio') && p.diam > 2.6 * Math.max(q.diam, riga);
    for (let i = 0; i < seg.length; i++) for (let j = i + 1; j < seg.length; j++) {
      const p = seg[i], q = seg[j];
      if (p.ep !== q.ep || p.evid !== q.evid || grande(p, q) || grande(q, p)) continue;
      const hp = p.r.y1 - p.r.y0, hq = q.r.y1 - q.r.y0, H = Math.max(hp, hq, riga * 0.6), wp = p.r.x1 - p.r.x0, wq = q.r.x1 - q.r.x0;
      const sopraV = Math.min(p.r.y1, q.r.y1) - Math.max(p.r.y0, q.r.y0), sopraH = Math.min(p.r.x1, q.r.x1) - Math.max(p.r.x0, q.r.x0);
      if ((sopraV >= 0.35 * Math.min(hp, hq) && -sopraH < 0.5 * H) || (sopraH >= 0.5 * Math.min(wp, wq) && -sopraV < 0.35 * H) || (Math.min(p.diam, q.diam) < riga * 0.5 && Math.hypot(Math.max(0, -sopraH), Math.max(0, -sopraV)) < 0.8 * riga)) capo[trova(i)] = trova(j);   // l'ultimo: puntini e accenti
    }
    const gruppi = new Map();
    seg.forEach((s, i) => { const k = trova(i); gruppi.set(k, [...(gruppi.get(k) || []), s]); });
    const out = [...gruppi.values()].map(g => g.length === 1 ? g[0] : { items: g.flatMap(s => s.items), r: unione(g.map(s => s.r)), a: g[0].a, b: g[0].b, tipo: 'scritta o disegno', seq: Math.max(...g.map(s => s.seq)), evid: g[0].evid, riga: Math.max(...g.map(s => s.r.y1 - s.r.y0)) });
    for (const s of t.shapes) if (!s.bl) {
      const v = shapeBboxPoints(s), xs = v.map(p => p.x), ys = v.map(p => p.y);
      if (v.length) out.push({ items: [s], r: { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }, a: v[0], b: v[v.length - 1], tipo: NOMI_FORME[s.type] || 'forma', detto: s.type === 'text' ? String(s.content || '').slice(0, 60) : '', seq: s.seq || 0 });
    }
    return out.sort((a, b) => a.seq - b.seq);
  }
  const segniDi = ric => ric.segni || (ric.segni = segniAMano(ric.t));
  function descriviMano(t, { segni, pag }) {
    const n1 = x => String(Math.round(x * 10) / 10), n2 = x => String(Math.round(x * 100) / 100), pt = (p, f) => `(${f(p.x)};${f(p.y)})`;
    const figure = [...new Set(t.shapes.filter(s => s.bl).map(s => s.bl))].map(n => ({ n, r: riquadro(t.shapes.filter(s => s.bl === n && !s.cornice)), m: mappaBlocco(t, n) }));
    const uno = (s, i) => {
      const c = { x: (s.r.x0 + s.r.x1) / 2, y: (s.r.y0 + s.r.y1) / 2 }, linea = s.tipo === 'linea', su = figure.filter(f => f.m && f.r.x0 <= c.x && c.x <= f.r.x1 && f.r.y0 <= c.y && c.y <= f.r.y1);
      return `s${i + 1} ${s.evid ? 'evidenziatore, ' : ''}${s.tipo}${s.detto ? ` "${s.detto}"` : ''} ` + (linea ? `${pt(pag.inv(s.a), n1)}-${pt(pag.inv(s.b), n1)}` : `${pt(pag.inv(c), n1)} largo ${n1((s.r.x1 - s.r.x0) / pag.k)} alto ${n1((s.r.y1 - s.r.y0) / pag.k)}`) +
        su.map(f => ` = in #${f.n} ${linea ? `${pt(f.m.inv(s.a), n2)}-${pt(f.m.inv(s.b), n2)}` : pt(f.m.inv(c), n2)}`).join('');
    };
    const salta = Math.max(0, segni.length - 40);
    const dove = figure.map(f => { const a = pag.inv({ x: f.r.x0, y: f.r.y1 }), b = pag.inv({ x: f.r.x1, y: f.r.y0 }); return `#${f.n} x ${n1(a.x)}..${n1(b.x)} y ${n1(a.y)}..${n1(b.y)}`; });
    return `\nSegni fatti a mano dall'insegnante (s1, s2…), dal più vecchio al più nuovo, col centro in coordinate di pagina (si vede x 0..100, y 0..${n1(pag.h / pag.k)}): ${salta ? `(altri ${salta} più vecchi) ` : ''}${segni.slice(salta).map((s, i) => uno(s, i + salta)).join('; ')}${dove.length ? `\nPosto dei blocchi: ${dove.join('; ')}` : ''}`;
  }
  function stato(t, mano) {
    const bl = new Map();
    for (const s of t.shapes) if (s.bl && !s.cornice && !bl.has(s.bl)) bl.set(s.bl, s.bd);
    const alto = n => Math.min(...t.shapes.filter(s => s.bl === n && !s.cornice).map(s => s.seq)), ordine = [...bl.keys()].sort((a, b) => alto(a) - alto(b));
    const p = [...bl].sort((a, b) => a[0] - b[0]).map(([n, d]) => `#${n} ${d.length > 320 ? d.slice(0, 320) + '…' : d}`);
    if (ordine.some((n, i) => i && n < ordine[i - 1])) p.push('livelli dal fondo: ' + ordine.map(n => '#' + n).join(' '));
    if (t.voceStile) p.push('stile: ' + Object.entries(t.voceStile).map(([k, v]) => `${k}=${v}`).join(' '));
    if (mano && mano.segni.length) p.push(descriviMano(t, mano));
    else if (bl.size) {
      const pag = mano && mano.pag || foglio(t), n1 = x => String(Math.round(x));
      p.push('\nPosto dei blocchi (x da 0 a sinistra a 100 a destra, y da 0 in basso a ' + n1(pag.h / pag.k) + ' in alto): ' + [...bl.keys()].sort((a, b) => a - b).map(n => {
        const r = riquadro(t.shapes.filter(s => s.bl === n && !s.cornice)), a = pag.inv({ x: r.x0, y: r.y1 }), b = pag.inv({ x: r.x1, y: r.y0 });
        return `#${n} x ${n1(a.x)}..${n1(b.x)} y ${n1(a.y)}..${n1(b.y)}`; }).join('; '));
    }
    if (bl.size) p.push('il prossimo blocco sarà #' + (Math.max(t.voceN || 0, ...bl.keys()) + 1));
    return (p.join('; ') || 'vuota') + (t.bgColor === '#000000' ? '' : `; sfondo ${luminance(t.bgColor) > 0.5 ? 'chiaro' : 'scuro'} ${t.bgColor}`);
  }

  // ─── Dialogo col PC ────────────────────────────────────────────────────────
  const barra = document.createElement('div');
  barra.id = 'voce-barra'; barra.className = 'panel edge-top';
  barra.dataset.edge = 'top'; barra.dataset.zone = 'center';
  barra.innerHTML = historyPanel.querySelector('.drag-handle').outerHTML +
    '<button id="voce-mic" class="tb-btn" type="button" role="switch" aria-checked="false" aria-label="Microfono" title="Accendi il microfono"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/><path class="sbarra" d="M4 4l16 16"/></svg></button>' +
    '<button id="voce-tastiera" class="tb-btn" type="button" title="Scrivi la richiesta" aria-label="Scrivi la richiesta"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/></svg></button>' +
    '<form id="voce-form" hidden><input id="voce-testo" placeholder="Che cosa disegno?" autocomplete="off" enterkeyhint="send" aria-label="Richiesta per Claude">' +
    '<button id="voce-invia">Disegna</button></form>';
  const OCCHIO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>';
  const richiama = document.createElement('button');               // resta da solo in un angolo quando i pannelli sono nascosti
  richiama.id = 'voce-richiama'; richiama.type = 'button'; richiama.hidden = true; richiama.title = 'Mostra i pannelli'; richiama.setAttribute('aria-label', 'Mostra i pannelli');
  richiama.innerHTML = OCCHIO + '</svg>';
  richiama.addEventListener('click', () => pannelli(true));
  document.body.appendChild(richiama);
  const nascondi = document.createElement('button');
  nascondi.id = 'btn-nascondi'; nascondi.type = 'button'; nascondi.className = 'tb-btn'; nascondi.title = 'Nascondi i pannelli'; nascondi.setAttribute('aria-label', 'Nascondi i pannelli');
  nascondi.innerHTML = OCCHIO + '<line x1="4" y1="20" x2="20" y2="4"/></svg>';
  nascondi.addEventListener('click', () => pannelli(false));
  canvasPanel.appendChild(nascondi);
  const avviso = document.createElement('div');
  avviso.id = 'voce-stato'; avviso.setAttribute('role', 'status');
  document.body.append(barra, avviso);
  const [mic, modulo, campo] = ['#voce-mic', '#voce-form', '#voce-testo'].map(q => barra.querySelector(q));

  // In basso al centro, come un sottotitolo: la frase capita, le domande di Claude, gli errori.
  // Dopo un po' si toglie da sé.
  let svanisce = 0;
  function mostra(testo, errore, pensa) {                          // pensa: Claude la sta leggendo, resta finché non ha finito
    clearTimeout(svanisce);
    avviso.textContent = testo; avviso.classList.toggle('errore', !!errore); avviso.classList.toggle('pensa', !!pensa);
    if (testo && !pensa) svanisce = setTimeout(() => { avviso.textContent = ''; }, Math.max(6000, testo.length * 110));
  }
  // Dove sta il PC. La pagina servita dal PC lo ha in casa. Dentro l'app (che prende la pagina da GitHub Pages)
  // arriva lungo il cavo, su 127.0.0.1: senza cavo non risponde nessuno e Inkfinite resta quello di sempre.
  // Altrove non lo si cerca nemmeno. ?pc=8421 serve alle prove: un PC su un'altra porta di questa macchina.
  const PC = (() => {
    const prova = new URLSearchParams(location.search).get('pc') || '';
    if (/^\d{2,5}$/.test(prova)) return 'http://127.0.0.1:' + prova;
    if (['localhost', '127.0.0.1'].includes(location.hostname)) return '';
    return window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform() ? 'http://127.0.0.1:8420' : null;
  })();
  const posta = (via, d) => fetch(PC + via, { method: 'POST', body: JSON.stringify(d) }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
  const registra = testo => { posta('/registro', { testo }).catch(() => {}); };

  let attesa = [], corrente = null, muto = false;

  // La pagina è quella aperta quando si manda la richiesta, anche se poi si cambia
  // detta: quando è finita la frase, se è stata detta a voce
  function richiedi(testo, t = tab(), detta) {
    return new Promise(risolvi => {
      const ric = { id: Math.random().toString(36).slice(2), testo, t, ms: [], detta };
      ric.chiudi = () => {                                         // finita: nessuna riga in arrivo, niente in coda
        if (!ric.finita || coda.some(o => o.ric === ric)) return;
        if (ric.primo !== undefined) registra(`${ric.detta ? `dall'ultima parola ${((ric.inizio + ric.primo - ric.detta) / 1000).toFixed(2)} s, ` : ''}primo segno ${(ric.primo / 1000).toFixed(2)} s, tutto ${((performance.now() - ric.inizio) / 1000).toFixed(2)} s, formule ${ric.ms.map(x => Math.round(x)).join(' ')} ms`);
        risolvi(ric);
      };
      attesa.push(ric);
      prossima();
    });
  }
  function prossima() {
    if (corrente || !attesa.length) return;
    // lo stato va letto a lavagna ferma: prima finisce di comparire la richiesta precedente
    if (coda.length) { setTimeout(prossima, 60); return; }
    const ric = corrente = attesa.shift();
    ric.inizio = performance.now(); ric.seq0 = ric.t.seq;
    ric.pag = foglio(ric.t); ric.segni = segniAMano(ric.t);
    const nuovi = sciolti(ric.t).filter(s => !epoca.has(s));
    if (nuovi.length) { epoche++; nuovi.forEach(s => epoca.set(s, epoche)); }
    let immagine;
    if (ric.segni.length) try { immagine = renderRitaglio(ric.t, ric.pag, 1000, ric.segni.map((s, i) => ({ x: s.r.x0, y: s.r.y0, t: 's' + (i + 1) }))).toDataURL('image/jpeg', 0.8); } catch (e) { registra('immagine non riuscita: ' + e.message); }
    mostra(ric.testo, false, true);
    posta('/richiesta', { id: ric.id, testo: ric.testo, stato: stato(ric.t, { segni: ric.segni, pag: ric.pag }), immagine, voce: !!ric.detta }).catch(() => finita(ric, 'Il PC non risponde.'));
  }
  function finita(ric, errore) {
    if (corrente !== ric) return;
    corrente = null; ric.finita = true;
    if (errore) mostra(errore, true); else if (!ric.avviso) mostra(ric.niente ? '' : ric.testo);
    ric.chiudi();
    prossima();
  }
  // ─── Comandi immediati ─────────────────────────────────────────────────────
  // Non passano da Claude. Whisper sulle parole isolate a volte sbaglia una lettera
  // («Anula», «Rivai»): nelle parole lunghe se ne perdona una, e le doppie non contano.
  const scempie = s => s.replace(/(.)\1/g, '$1');
  function simile(a, b) {
    return a === b || unaLettera(a, b) || unaLettera(scempie(a), scempie(b));
  }
  function unaLettera(a, b) {
    if (a === b) return true;
    if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
    let i = 0, j = 0;
    while (a[i] && a[i] === b[i]) i++;
    while (a.length - j > i && b.length - j > i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
    return Math.max(a.length, b.length) - i - j <= 1;
  }
  // Il microfono resta acceso mentre si spiega: niente parole che si dicono per caso («avanti»).
  const IMMEDIATI = [
    [() => annulla(), 'annulla', 'annulla tutto', 'annulla l\'ultima cosa'],
    [() => redo(), 'rifai', 'ripristina'],
    [() => svuota(), 'pulisci', 'pulisci tutto', 'pulisci la lavagna', 'pulisci la pagina', 'cancella tutto', 'cancella la lavagna', 'cancella la pagina', 'svuota la lavagna', 'svuota la pagina'],
    [() => addTab(), 'nuova pagina', 'pagina nuova', 'apri una nuova pagina', 'apri una pagina nuova', 'aggiungi una pagina'],
    [() => switchTab(state.activeTabIndex + 1), 'pagina avanti', 'pagina successiva', 'pagina dopo', 'prossima pagina'],
    [() => switchTab(state.activeTabIndex - 1), 'pagina indietro', 'pagina precedente', 'pagina prima'],
    [() => pannelli(false), 'nascondi i pannelli', 'nascondi pannelli', 'togli i pannelli', 'leva i pannelli', 'via i pannelli'],
    [() => pannelli(false, 'tutti'), 'nascondi tutti i pannelli', 'togli tutti i pannelli'],
    [() => pannelli(true), 'mostra i pannelli', 'mostra pannelli', 'mostra tutti i pannelli', 'rimetti i pannelli', 'riporta i pannelli', 'fai vedere i pannelli', 'fammi vedere i pannelli'],
    [() => griglia(true), 'metti la griglia', 'mostra la griglia', 'accendi la griglia', 'aggiungi la griglia'],
    [() => griglia(false), 'togli la griglia', 'nascondi la griglia', 'leva la griglia', 'spegni la griglia'],
    [() => document.getElementById('btn-zoom-in').click(), 'ingrandisci', 'ingrandisci la lavagna'],
    [() => document.getElementById('btn-zoom-out').click(), 'rimpicciolisci', 'rimpicciolisci la lavagna'],
    ...['bianca', 'rossa', 'blu', 'verde', 'gialla', 'viola', 'arancione', 'nera', 'azzurra', 'celeste', 'turchese', 'rosa', 'fucsia', 'lilla', 'indaco', 'marrone', 'grigia', 'oro', 'corallo', 'bordeaux', 'menta'].map(c => [() => { chiaro = luminance(tab().bgColor) > 0.5; selectColor(colore(c)); }, `penna ${c}`, `matita ${c}`]),
    [() => spegni(), 'spegni il microfono', 'spegni microfono', 'chiudi il microfono'],
  ].flatMap(([fai, ...frasi]) => frasi.map(f => [f.split(/[\s']+/), fai]));

  function immediato(testo) {
    const p = testo.toLowerCase().replace(/per favore|[^\p{L}\p{N}\s'’]/gu, ' ').trim().split(/[\s'’]+/);
    return (IMMEDIATI.find(([f]) => f.length === p.length && f.every((x, i) => simile(x, p[i]))) || [])[1];
  }
  // Se Claude sta ancora disegnando, annulla ferma quella richiesta e toglie ciò che è già comparso
  function annulla() {
    if (corrente && !corrente.n && !coda.length) { corrente.sospesa = true; attesa = []; return; }   // si decide alla prima riga
    if (!corrente && !attesa.length && !coda.length) { undo(); return; }
    const vive = new Set([...coda.map(o => o.ric), corrente].filter(Boolean)), pila = tab().undoStack;
    coda = []; attesa = [];
    if ([...vive].some(r => r.foto && r.foto === pila[pila.length - 1])) undo();
    const r = corrente;
    if (r) { r.avviso = true; finita(r); }
  }
  function svuota() { const t = tab(); accoda({ tipo: 'pulisci', t, ric: { t, chiudi() {} } }); }
  // Pannelli nascosti su richiesta. Senza nomi: tutti tranne quello della voce, che serve a richiamarli; «tutto» nasconde anche quello
  const PANNELLI = { strumenti: () => toolbar, colori: () => palettePanel, pagine: () => tabPanel, annulla: () => historyPanel, vista: () => canvasPanel, voce: () => barra };
  function pannelli(si, quali = '') {
    const nomi = Object.keys(PANNELLI), detti = nomi.filter(n => quali.toLowerCase().includes(n));
    for (const n of detti.length ? detti : si || /tutt/i.test(quali) ? nomi : nomi.slice(0, 5)) PANNELLI[n]().classList.toggle('via', !si);
    const via = nomi.filter(n => PANNELLI[n]().classList.contains('via'));
    document.body.classList.toggle('senza-strumenti', via.includes('strumenti') || via.includes('colori'));
    richiama.hidden = !via.length;
    richiama.classList.toggle('accanto', !via.includes('vista'));
    if (via.includes('pagine')) closeMinimap();
    if (via.includes('vista')) closeCustomColorPicker();
    repositionPanels();
  }
  function griglia(si) { if (tab().gridEnabled !== si) document.getElementById('btn-grid').click(); }

  function ricevi(testo, t, detta) {
    const fai = immediato(testo);
    if (!fai) { richiedi(testo, t, detta); return; }
    mostra(testo);
    quandoFermo(fai);
  }
  function quandoFermo(fai) { if (fermo()) fai(); else setTimeout(quandoFermo, 60, fai); }   // mai mentre la penna scrive

  // ─── Interruttore del microfono ────────────────────────────────────────────
  // Acceso, il PC ascolta di continuo, stacca le frasi alle pause e le manda qui una
  // per una. Spento, il microfono del PC è chiuso.
  const IO = Math.random().toString(36).slice(2);                  // questa pagina
  let stato_mic = 'spento';

  function segna(nuovo) {
    stato_mic = mic.dataset.mic = richiama.dataset.mic = nuovo;
    mic.setAttribute('aria-checked', nuovo === 'acceso');
    mic.title = { spento: 'Accendi il microfono', apre: 'Il microfono si sta aprendo', acceso: 'Spegni il microfono' }[nuovo];
  }
  async function accendi() {
    segna('apre');
    let errore = '';
    try { errore = (await posta('/accendi', { chi: IO })).errore; } catch (e) { errore = 'Il PC non risponde.'; }
    if (stato_mic !== 'apre') { if (!errore) posta('/spegni', { chi: IO }).catch(() => {}); return; }   // spento nel frattempo
    segna(errore ? 'spento' : 'acceso');
    if (errore) mostra(errore, true);
  }
  function spegni() {
    const era = stato_mic;
    segna('spento');
    if (era === 'acceso') posta('/spegni', { chi: IO }).catch(() => {});   // se cade il collegamento ci pensa il PC
  }
  segna('spento');
  mic.addEventListener('click', () => { if (stato_mic === 'spento') accendi(); else spegni(); });
  mic.addEventListener('keydown', e => e.stopPropagation());        // spazio e invio premono il pulsante, non la lavagna

  // Il pannello sta fra gli altri solo finché il PC risponde: senza, Inkfinite è quello di sempre
  let collegato = false, vestito = false;
  function compari() {
    document.body.classList.add('voce-pc');
    if (ALL_PANELS.includes(barra)) return;
    ALL_PANELS.push(barra);
    barra.classList.add('collegata');
    if (!vestito) { vestito = true; makeDraggable(barra); new ResizeObserver(repositionPanels).observe(barra); }
    restorePanelLayout(); repositionPanels();
  }
  function scompari() {
    document.body.classList.remove('voce-pc');
    const i = ALL_PANELS.indexOf(barra);
    if (i < 0) return;
    ALL_PANELS.splice(i, 1);
    barra.classList.remove('collegata');
    repositionPanels();
  }
  function collega() {
    const fonte = new EventSource(PC + '/eventi?' + IO);
    fonte.onopen = () => {
      collegato = true;
      if (muto) mostra('');
      muto = false; compari();
      if (!Scrittura.pronta) fetch(PC + '/scrittura').then(r => r.json()).then(Scrittura.carica).catch(() => {});
    };
    fonte.onerror = () => {
      fonte.close();                                               // si riprova da capo, a intervalli fissi
      const era = collegato;
      collegato = false; muto = true; segna('spento'); scompari();
      if (corrente) finita(corrente, 'Il PC non risponde.');
      else if (PC === '') mostra('Il PC non risponde.', true);     // la pagina del PC senza il PC non serve
      else if (era) mostra('PC scollegato.', true);                // nell'app si dice una volta, poi silenzio
      setTimeout(collega, 3000);
    };
    fonte.onmessage = e => {
      const d = JSON.parse(e.data);
      if (d.chi) {                                                 // microfono: solo per la pagina che l'ha acceso
        if (d.chi !== IO) return;
        if (d.tipo === 'frase') ricevi(d.testo, tab(), performance.now() - d.eta * 1000);
        else if (d.tipo === 'spento') { segna('spento'); mostra(d.testo, true); }
        return;
      }
      if (!corrente || d.id !== corrente.id) return;
      if (corrente.sospesa) {                                      // «annulla» valeva per questa, o per il disegno di prima?
        corrente.sospesa = false;
        if (d.riga === 'niente') quandoFermo(undo);
        else { corrente.avviso = true; mostra(''); finita(corrente); return; }
      }
      if (d.tipo === 'riga') {
        try { comando(corrente, d.riga); } catch (err) { registra('errore su: ' + d.riga + ' — ' + err.stack); }
      } else finita(corrente, d.tipo === 'errore' ? d.testo : '');
    };
  }

  // Il campo per scrivere si apre e si chiude solo dal suo pulsante, e alla riapertura della pagina è come lo si è lasciato
  const tastiera = barra.querySelector('#voce-tastiera');
  function apriCampo(aperto) {
    modulo.hidden = !aperto;
    tastiera.classList.toggle('active-tool', aperto); tastiera.setAttribute('aria-pressed', aperto);
    tastiera.title = aperto ? 'Chiudi il campo per scrivere' : 'Scrivi la richiesta';
  }
  apriCampo(false);                                                // si parte sempre con microfono e campo spenti; il campo resta aperto finché non lo si chiude
  try { localStorage.removeItem('voce-campo'); } catch (e) {}
  tastiera.addEventListener('click', () => {
    apriCampo(modulo.hidden);
    if (!modulo.hidden) { mostra(''); campo.focus(); }
  });
  modulo.addEventListener('submit', e => {
    e.preventDefault();
    const testo = campo.value.trim();
    if (!testo) return;
    campo.value = '';                                              // resta aperto e pronto per la prossima
    ricevi(testo, tab());
  });
  campo.addEventListener('keydown', e => e.stopPropagation());     // niente scorciatoie della lavagna mentre si scrive
  canvas.addEventListener('pointerdown', () => campo.blur());
  document.getElementById('fm-new').addEventListener('click', () => {
    if (boardIsEmpty()) { coda = []; posta('/nuova', {}).catch(() => {}); }
  });

  if (PC != null && window.katex) {
    ['Main', 'Math', 'Size1', 'Size2', 'Size3', 'Size4', 'AMS'].forEach(n => document.fonts.load(`${n === 'Math' ? 'italic ' : ''}100px KaTeX_${n}`));
    collega();
  }

  return {
    fotogramma, richiedi, ricevi, immediato: t => !!immediato(t), impagina, unaBarra, risolviTriangolo, riquadro, F, sfondo, FONDI, fondo, tinta, stato: () => stato(tab(), { segni: segniAMano(tab()), pag: foglio(tab()) }),
    ferma: () => !coda.length && !corrente && !attesa.length,
    // per le prove: esegue comandi scritti a mano, senza Claude
    prova(testo, righe) {
      const ric = { testo, t: tab(), ms: [], inizio: performance.now(), chiudi() {} };
      righe.forEach(r => comando(ric, r));
      return ric;
    },
  };
})();
