'use strict';
// Lavagna a voce: i calcoli. Espressioni, grafici, tabelle, schemi dei segni, figure, forze.
// Ogni disegno riceve gli argomenti letti da argomenti() e le misure m, e restituisce
// un elenco di forme di Inkfinite attorno all'origine: dove metterle lo decide voce.js.

window.Figure = function (K) {
  const { impagina, centrata, fFormula, fTesto, larghezzaTesto, CORPO } = K;
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));
  const gradi = a => a * Math.PI / 180;
  const errore = s => { throw new Error(s); };
  const fra = (n, f) => Array.from({ length: n }, (_, i) => f(i));

  // ─── Argomenti di un comando ───────────────────────────────────────────────
  // "stringa":colore, chiave=valore, parole sciolte
  function argomenti(arg) {
    const a = { str: [], col: [], o: {}, parole: [], testo: arg };
    for (const [, k, kq, kv, s, c, p] of arg.matchAll(/([a-zàèéìòù]+)=(?:"([^"]*)"|(\S+))|"([^"]*)"(?::([#\wàèéìòù-]+))?|(\S+)/gi)) {
      if (k) a.o[k.toLowerCase()] = kq ?? kv;
      else if (s !== undefined) { a.str.push(s); a.col.push(c); }
      else a.parole.push(p.toLowerCase());
    }
    return a;
  }
  const elenco = s => (s || '').split(/[;\n]/.test(s || '') ? /\s*[;\n]\s*/ : /\s+/).map(x => x.trim()).filter(Boolean);
  const si = v => v !== undefined && !/^(no|0|false)$/i.test(v);

  // ─── Espressioni ───────────────────────────────────────────────────────────
  // Un lettore scritto apposta: mai eval su quello che arriva dal modello.
  // Ogni nodo: f(x, y) il valore, t il LaTeX, p la precedenza (1 somma, 2 prodotto, 3 potenza, 4 atomo)
  const FUNZ = {
    sin: ['\\sin', Math.sin], sen: ['\\sin', Math.sin], cos: ['\\cos', Math.cos], tan: ['\\tan', Math.tan], tg: ['\\tan', Math.tan],
    cot: ['\\cot', v => 1 / Math.tan(v)], sec: ['\\sec', v => 1 / Math.cos(v)], csc: ['\\csc', v => 1 / Math.sin(v)],
    arcsin: ['\\arcsin', Math.asin], asin: ['\\arcsin', Math.asin], arccos: ['\\arccos', Math.acos], acos: ['\\arccos', Math.acos],
    arctan: ['\\arctan', Math.atan], atan: ['\\arctan', Math.atan], arctg: ['\\arctan', Math.atan],
    sinh: ['\\sinh', Math.sinh], cosh: ['\\cosh', Math.cosh], tanh: ['\\tanh', Math.tanh],
    ln: ['\\ln', Math.log], log: ['\\log', Math.log10], exp: ['', Math.exp], sqrt: ['', Math.sqrt], radq: ['', Math.sqrt], cbrt: ['', Math.cbrt],
    abs: ['', Math.abs], sgn: ['\\operatorname{sgn}', Math.sign], int: ['', Math.floor], floor: ['', Math.floor],
  };
  const COST = { pi: [Math.PI, '\\pi'], e: [Math.E, 'e'] };

  function potenza(a, b) {
    if (a >= 0 || Number.isInteger(b)) return Math.pow(a, b);
    for (const q of [3, 5, 7]) {                                   // x^(1/3) vale anche per x negativo
      const p = b * q;
      if (Math.abs(p - Math.round(p)) < 1e-9) return (Math.round(p) % 2 ? -1 : 1) * Math.pow(-a, b);
    }
    return NaN;
  }
  const numTex = v => String(Math.round(v * 1e6) / 1e6).replace('.', '{,}');

  function leggi(testo) {
    const s = testo.replace(/[−–]/g, '-').replace(/[·×]/g, '*').replace(/\*\*/g, '^').replace(/²/g, '^2').replace(/³/g, '^3').replace(/π/g, 'pi').replace(/√/g, 'sqrt')
      .replace(/(\d),(\d)/g, '$1.$2').replace(/\\(cdot|left|right)/g, m => m === '\\cdot' ? '*' : '').replace(/\\/g, '').replace(/[{[]/g, '(').replace(/[}\]]/g, ')');
    const tok = [], lettere = new Set();
    for (const [t] of s.matchAll(/\d+\.?\d*|\.\d+|[a-zA-Z]+|[-+*/^()|,]|\S/g)) {
      if (/^[\d.]/.test(t)) { tok.push({ n: parseFloat(t) }); continue; }
      if (!/^[a-z]/i.test(t)) { if (!'-+*/^()|,'.includes(t)) errore(`Non so leggere «${testo}».`); tok.push({ s: t }); continue; }
      for (let r = t; r;) {                                        // "xsin" è x per sin
        let k = r.length;
        while (k > 1 && !FUNZ[r.slice(0, k).toLowerCase()] && !COST[r.slice(0, k).toLowerCase()]) k--;
        const w = r.slice(0, k), l = w.toLowerCase();
        if (FUNZ[l]) tok.push({ fn: l });
        else if (l === 'pi' || w === 'e') tok.push({ c: l });
        else { tok.push({ v: w }); lettere.add(w); }
        r = r.slice(k);
      }
    }
    // Con una lettera sola che non è x né y (tempo, angolo…) quella fa da x
    const altre = [...lettere].filter(l => l !== 'x' && l !== 'y');
    if (altre.length > 1 || (altre.length && lettere.has('x'))) errore(`In «${testo}» ci sono lettere senza valore.`);
    let i = 0, modulo = 0;
    const qui = c => tok[i] && tok[i].s === c, prendi = c => { if (!qui(c)) errore(`Non so leggere «${testo}».`); i++; };
    const par = (n, p) => n.p < p ? `\\left(${n.t}\\right)` : n.t;
    function somma() {
      let a = prodotto();
      while (qui('+') || qui('-')) {
        const piu = tok[i++].s === '+', b = prodotto(), l = a;
        a = { p: 1, t: l.t + (piu ? '+' : '-') + (piu ? b.t : par(b, 2)), f: piu ? (x, y) => l.f(x, y) + b.f(x, y) : (x, y) => l.f(x, y) - b.f(x, y) };
      }
      return a;
    }
    const attacca = () => tok[i] && (tok[i].n !== undefined || tok[i].v || tok[i].fn || tok[i].c || qui('(') || (qui('|') && !modulo));
    function prodotto() {
      let a = segno();
      for (;;) {
        const l = a;
        if (qui('/')) {
          i++; const b = segno();
          a = { p: 4, t: `\\frac{${l.t}}{${b.t}}`, f: (x, y) => l.f(x, y) / b.f(x, y), fraz: true };
        } else if (qui('*') || attacca()) {
          if (qui('*')) i++;
          const b = segno(), punto = b.num || (l.num && b.fraz) ? '\\cdot ' : ' ';
          a = { p: 2, t: par(l, 2) + punto + par(b, 2), f: (x, y) => l.f(x, y) * b.f(x, y) };
        } else return a;
      }
    }
    function segno() {
      if (qui('-')) { i++; const a = segno(); return { p: 1, t: '-' + par(a, 2), f: (x, y) => -a.f(x, y) }; }
      if (qui('+')) { i++; return segno(); }
      return elevato();
    }
    function elevato() {
      const a = atomo();
      if (!qui('^')) return a;
      i++; const b = segno();
      return { p: 3, t: `${a.p < 4 || a.fraz || a.fun ? `\\left(${a.t}\\right)` : a.t}^{${b.t}}`, f: (x, y) => potenza(a.f(x, y), b.f(x, y)) };
    }
    function atomo() {
      const k = tok[i++];
      if (!k) errore(`Non so leggere «${testo}».`);
      if (k.n !== undefined) return { p: 4, t: numTex(k.n), f: () => k.n, num: true };
      if (k.c) return { p: 4, t: COST[k.c][1], f: () => COST[k.c][0] };
      if (k.v) return { p: 4, t: k.v, f: k.v === 'y' ? (x, y) => y : x => x };
      if (k.s === '(') { const a = somma(); prendi(')'); return { ...a }; }
      if (k.s === '|') {
        modulo++; const a = somma(); modulo--; prendi('|');
        return { p: 4, t: `\\left|${a.t}\\right|`, f: (x, y) => Math.abs(a.f(x, y)) };
      }
      if (k.fn) {
        const [tex, fn] = FUNZ[k.fn];
        let esp = null;
        if (qui('^')) { i++; esp = atomo(); }                       // sin^2(x)
        let a, parentesi = qui('(');
        if (parentesi) { i++; const m0 = modulo; modulo = 0; a = somma(); modulo = m0; prendi(')'); } else a = elevato();
        const val = (x, y) => fn(a.f(x, y)), semplice = !parentesi || /^(\d*|[a-z]|\\pi)*$/.test(a.t);
        let t = k.fn === 'exp' ? `e^{${a.t}}` : /sqrt|radq/.test(k.fn) ? `\\sqrt{${a.t}}` : k.fn === 'cbrt' ? `\\sqrt[3]{${a.t}}`
              : k.fn === 'abs' ? `\\left|${a.t}\\right|` : /int|floor/.test(k.fn) ? `\\lfloor ${a.t}\\rfloor` : null;
        if (t) return esp ? { p: 3, t: `\\left(${t}\\right)^{${esp.t}}`, f: (x, y) => potenza(val(x, y), esp.f(x, y)) } : { p: 4, t, f: val };
        t = `${tex}${esp ? `^{${esp.t}}` : ''}${semplice ? ' ' + a.t : `\\left(${a.t}\\right)`}`;
        return { p: 4, t, fun: true, f: esp ? (x, y) => potenza(val(x, y), esp.f(x, y)) : val };
      }
      errore(`Non so leggere «${testo}».`);
    }
    const r = somma();
    if (i < tok.length) errore(`Non so leggere «${testo}».`);
    r.trig = tok.some(k => ['sin', 'sen', 'cos', 'tan', 'tg', 'cot', 'sec', 'csc'].includes(k.fn));
    r.y = lettere.has('y'); r.x = lettere.size > (r.y ? 1 : 0);
    return r;
  }
  function numero(s) {
    const v = leggi(String(s)).f(NaN, NaN);
    if (Number.isNaN(v)) errore(`«${s}» non è un numero.`);
    return v;
  }
  // Un angolo detto in gradi ("120", "120°") o in radianti ("2pi/3"): sempre in gradi, e come l'hanno detto
  function angolo(s) {
    const rad = /pi|π|rad/i.test(s), v = numero(String(s).replace(/°|gradi|rad(ianti)?/gi, ''));
    return { g: rad ? v * 180 / Math.PI : v, rad };
  }
  const angTex = (g, rad) => rad ? esatto(gradi(g), true) : `${numTex(Math.round(g * 100) / 100)}^\\circ`;
  // Opacità: "0.4", "0,4", "40%", "40" o una parola → 0–1; undefined se non c'è
  function opac(s) {
    const q = String(s ?? '').trim().toLowerCase().replace(',', '.'), v = parseFloat(q);
    if (Number.isNaN(v)) return /trasp|legg|tenu|bass|sfum/.test(q) ? 0.15 : /med|met|mezz|semi/.test(q) ? 0.5 : /alt|fort|inten/.test(q) ? 0.8 : /pien|copr|opac|tot/.test(q) ? 1 : undefined;
    return lim(/%/.test(q) || v > 1 ? v / 100 : v, 0, 1);
  }
  function estremi(s) {                                            // "-2..6"
    const p = (s || '').split(/\.\.+|…/);
    if (p.length !== 2) return null;
    const a = numero(p[0]), b = numero(p[1]);
    return a === b ? null : a < b ? [a, b] : [b, a];
  }

  // Il numero scritto esatto, se si riconosce: 3, 2/3, 2√3, (1+√5)/2, π/6. Altrimenti due decimali.
  function esatto(z, conPi) {
    const vic = (a, b) => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b));
    const seg = z < 0 ? '-' : '', a = Math.abs(z);
    if (vic(z, Math.round(z))) return String(Math.round(z) || 0);
    if (conPi) for (const d of [1, 2, 3, 4, 6, 12]) {
      const n = Math.round(a * d / Math.PI);
      if (n && n < 60 && vic(n * Math.PI / d, a)) return `${seg}${d === 1 ? '' : '\\frac{'}${n === 1 ? '' : n}\\pi${d === 1 ? '' : `}{${d}}`}`;
    }
    const fr = (n, d) => d === 1 ? String(n) : `\\frac{${n}}{${d}}`;
    for (let d = 2; d <= 12; d++) if (vic(a * d, Math.round(a * d))) return seg + fr(Math.round(a * d), d);
    const radice = n => { let c = 1; for (let k = Math.floor(Math.sqrt(n)); k > 1; k--) if (n % (k * k) === 0) { c = k; break; } return [c, n / (c * c)]; };
    for (let k = 1; k <= 6; k++) {
      const n = Math.round(a * a * k * k);
      if (n && n < 400 && vic(Math.sqrt(n) / k, a)) {
        const [c, q] = radice(n);
        return seg + fr(`${c === 1 ? '' : c}\\sqrt{${q}}`, k);
      }
    }
    for (let r = 1; r <= 6; r++) for (let p = 1; p <= 12; p++) for (const pp of [p, -p]) {
      const n = Math.round((r * z - pp) ** 2), u = r * z - pp;
      if (n > 1 && n < 200 && vic(Math.sign(u) * Math.sqrt(n), u)) {
        const [c, q] = radice(n);
        if (q > 1) return fr(`${pp}${u > 0 ? '+' : '-'}${c === 1 ? '' : c}\\sqrt{${q}}`, r);
      }
    }
    return numTex(Math.round(z * 100) / 100);
  }

  // "-2<=x<3", "x>1 o x<0", "x=2"  →  intervalli {a, b, ai, bi}
  const tuttoR = () => ({ a: -Infinity, b: Infinity, ai: false, bi: false });
  function condizione(s) {
    s = s.replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/≠|=\/=|\\ne/g, '!=').trim();
    if (/^(sempre|r|ℝ|per ogni x)$/i.test(s)) return [tuttoR()];
    if (/^(mai|impossibile|nessuna|∅)$/i.test(s)) return [];
    const taglia = (p, q) => ({ a: Math.max(p.a, q.a), ai: p.a === q.a ? p.ai && q.ai : p.a > q.a ? p.ai : q.ai, b: Math.min(p.b, q.b), bi: p.b === q.b ? p.bi && q.bi : p.b < q.b ? p.bi : q.bi });
    const pieno = i => i.a < i.b || (i.a === i.b && i.ai && i.bi);
    return s.split(/\s+(?:o|oppure|vel)\s+|∨/).flatMap(c => c.split(/\s+(?:e|ed)\s+|∧/).map(semplice).reduce((P, Q) => P.flatMap(p => Q.map(q => taglia(p, q))).filter(pieno)));
    function semplice(c) {
      const p = c.split(/(!=|<=|>=|<|>|=)/).map(x => x.trim()), iv = tuttoR();
      const var_ = x => /^[a-z]$/i.test(x) && x !== 'e';
      if (p.length !== 3 && p.length !== 5) errore(`Non so leggere «${s}».`);
      for (let i = 0; i + 2 < p.length; i += 2) {
        let [l, op, r] = p.slice(i, i + 3);
        if (!var_(l)) { [l, r] = [r, l]; op = op.replace(/[<>]/, k => k === '<' ? '>' : '<'); }
        if (!var_(l)) errore(`Non so leggere «${s}».`);
        const v = numero(r);
        if (op === '!=') return [{ ...tuttoR(), b: v }, { ...tuttoR(), a: v }];
        if (op[0] !== '<') { iv.a = v; iv.ai = op.includes('='); }
        if (op[0] !== '>') { iv.b = v; iv.bi = op.includes('='); }
      }
      return [iv];
    }
  }
  function condTex(s) {                                            // "x<-1/2 o x>=3" → LaTeX
    if (/^(sempre|r|ℝ|per ogni x)$/i.test(s.trim())) return '\\forall x';
    if (/^(mai|impossibile|nessuna|∅)$/i.test(s.trim())) return '\\nexists x';
    const segno = { '<=': '\\le ', '>=': '\\ge ', '!=': '\\ne ', '<': '<', '>': '>', '=': '=', o: '\\,\\lor\\,', e: '\\,\\land\\,' };
    return s.replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/≠/g, '!=').replace(/\s+(?:o|oppure|vel)\s+/g, '∨').replace(/\s+(?:e|ed)\s+/g, '∧')
      .split(/(!=|<=|>=|<|>|=|∨|∧)/).map(p => p.trim()).map(p => p === '∨' ? segno.o : p === '∧' ? segno.e : segno[p] || (/^[a-z]$/i.test(p) && p !== 'e' ? p : esatto(numero(p), /pi|π/.test(p)))).join('');
  }
  const dentro = (ivs, x) => ivs.some(i => (x > i.a || (i.ai && x >= i.a - 1e-9)) && (x < i.b || (i.bi && x <= i.b + 1e-9)));

  // ─── Pezzi comuni ──────────────────────────────────────────────────────────
  const curva = (v, strokeColor, strokeWidth, x) => ({ type: 'curva', closed: false, v: v.map(p => ({ ...p })), strokeColor, strokeWidth, ...x });
  const campita = (v, colore, alpha = 0.22) => ({ type: 'curva', closed: false, v: v.map(p => ({ ...p })), strokeColor: colore, strokeWidth: 0, riempi: alpha, muta: true, ...(alpha < 1 && { campo: true }) });   // campo: zona colorata, le si può cambiare l'opacità
  const tanti = (segmenti, colore, w, x) => curva(segmenti.flatMap(s => s.map((p, i) => i ? { ...p } : { ...p, salto: true })), colore, w, x);
  const arco = (o, r, a0, a1, n = 24, ry = r) => fra(n + 1, i => { const a = a0 + (a1 - a0) * i / n; return { x: o.x + r * Math.cos(a), y: o.y - ry * Math.sin(a) }; });   // antiorario sullo schermo
  function freccia(a, b, colore, w, x = {}) {
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1, u = { x: (b.x - a.x) / l, y: (b.y - a.y) / l }, h = Math.min(w * 5, l * 0.6), k = h * 0.4;
    const c = { x: b.x - u.x * h, y: b.y - u.y * h };
    return [curva([{ ...a }, c], colore, w, x), { ...campita([{ ...b }, { x: c.x - u.y * k, y: c.y + u.x * k }, { x: c.x + u.y * k, y: c.y - u.x * k }], colore, 1), ...x }];
  }
  const pallino = (p, r, colore, w, vuoto) => vuoto ? curva(arco(p, r, 0, 2 * Math.PI, 20), colore, w, { riempi: 1, fondo: K.fondo(), dopo: true })
                                                    : { ...campita(arco(p, r, 0, 2 * Math.PI, 20), colore, 1), dopo: true };
  // Etichetta scritta alla buona ("5 cm", "x^2", "alfa") → LaTeX
  function mate(s) {
    s = K.unaBarra(String(s).trim());
    if (/[\\{]/.test(s)) return s.replace(/(?<![\p{L}\d}\\])(\d*\s*\\pi|\d+)\s*\/\s*(\d+)(?![\d.,{])/gu, '\\frac{$1}{$2}');   // anche 2\pi/3 va in colonna
    s = s.replace(/(\d)[,.](\d)/g, '$1{,}$2').replace(/%/g, '\\%').replace(/°/g, '^\\circ ').replace(/π/g, '\\pi ');
    s = s.replace(/(?<![\p{L}\\])pi greco(?!\p{L})/giu, 'pi').replace(/(?<![\p{L}\\])(alfa|beta|gamma|delta|teta|omega|fi|pi)(?!\p{L})/giu, g => ({ alfa: '\\alpha ', beta: '\\beta ', gamma: '\\gamma ', delta: '\\delta ', teta: '\\theta ', omega: '\\omega ', fi: '\\varphi ', pi: '\\pi ' })[g.toLowerCase()]);
    s = s.replace(/(\d)\s*\*?\s*(?=\\(?:pi|alpha|beta|gamma|delta|theta|omega|varphi) )/g, '$1').replace(/\(([^()]+)\)\s*\/\s*(\d+)/g, '\\frac{$1}{$2}')   // 2pi/3, a/2, (a+b)/2
      .replace(/(?<![\p{L}\d}])(\d*(?:\\(?:pi|alpha|beta|gamma|delta|theta|omega|varphi) |\p{L})|\d+)\s*\/\s*(\d+)(?![\d.,{])/gu, '\\frac{$1}{$2}');
    s = s.replace(/(^|[^\\\p{L}])(\p{L}[\p{L}'’]+(?:\s+\p{L}[\p{L}'’]+)*)/gu, (t, a, w) => /^(\p{L}['’]+|\p{Lu}{2})$/u.test(w) ? t.replace(/’/g, "'") : `${a}\\text{${w}}`);
    return s.replace(/\s+(?=[\d\\(])|(?<=\d)\s+/g, '\\ ');
  }
  const tex = s => { try { return impagina(s); } catch (e) { return impagina(`\\text{${s.replace(/[\\{}$^_#%&~]/g, ' ')}}`); } };
  const scatola = (f, p, c) => { const k = c / CORPO; return { x0: p.x - f.w * k / 2, y0: p.y - f.h * k / 2, x1: p.x + f.w * k / 2, y1: p.y + f.h * k / 2 }; };
  // Etichetta accostata a p nella direzione n
  function accanto(p, n, testo, corpo, gap, colore) {
    if (!testo) return [];
    const f = tex(testo), e = gap + (f.w * Math.abs(n.x) + f.h * Math.abs(n.y)) * corpo / CORPO / 2;
    return [centrata(f, p.x + n.x * e, p.y + n.y * e, corpo, colore)];
  }
  // Sceglie il posto più libero attorno a p: meno linee coperte, lontano dalle altre etichette
  const vicine = (r, o, pad) => o.x0 - pad < r.x1 && o.x1 + pad > r.x0 && o.y0 - pad < r.y1 && o.y1 + pad > r.y0;
  const coperti = (r, punti, s) => { let n = 0; for (const v of punti) if (v.x > r.x0 - s && v.x < r.x1 + s && v.y > r.y0 - s && v.y < r.y1 + s) n++; return n; };
  function posa(p, testo, corpo, gap, colore, st, preferiti = [45, 135, -45, -135, 90, -90, 0, 180]) {
    const f = tex(testo), kk = corpo / CORPO / 2;
    let meglio = null, minimo = Infinity;
    preferiti.forEach((g, i) => [gap, gap * 2.4, gap * 4.5].forEach((d, j) => {
      const n = { x: Math.cos(gradi(g)), y: -Math.sin(gradi(g)) }, e = d + (f.w * Math.abs(n.x) + f.h * Math.abs(n.y)) * kk;
      const q = { x: p.x + n.x * e, y: p.y + n.y * e }, r = scatola(f, q, corpo);
      let costo = i * 0.6 + j * 2.5 + coperti(r, st.punti, corpo * 0.1) * 3;
      for (const o of st.scatole) if (vicine(r, o, corpo * 0.25)) costo += 60;
      if (st.quadro && (r.x0 < st.quadro.x0 || r.x1 > st.quadro.x1 || r.y0 < st.quadro.y0 || r.y1 > st.quadro.y1)) costo += 40;
      if (costo < minimo) { minimo = costo; meglio = { q, r }; }
    }));
    st.scatole.push(meglio.r);
    return { ...centrata(f, meglio.q.x, meglio.q.y, corpo, colore), dopo: true, velo: K.fondo() };
  }

  // ─── Grafici ───────────────────────────────────────────────────────────────
  function passoBello(d) {
    const p = 10 ** Math.floor(Math.log10(d)), k = d / p;
    return (k <= 1.0001 ? 1 : k <= 2.0001 ? 2 : k <= 5.0001 ? 5 : 10) * p;
  }
  function campioni(x0, x1, n) {
    const xs = fra(n + 1, i => x0 + (x1 - x0) * i / n);
    if (x1 - x0 < 200) for (let x = Math.ceil(x0 * 2) / 2; x <= x1; x += 0.5) xs.push(x);       // i buchi stanno quasi sempre lì
    return [...new Set(xs)].sort((a, b) => a - b);
  }
  // Spezzate della funzione dentro [y0, y1], staccate dove c'è un salto; più i punti vuoti
  function traccia(f, x0, x1, y0, y1) {
    const H = y1 - y0, xs = campioni(x0, x1, 400), tratti = [[]], vuoti = [];
    const ok = Number.isFinite, stacca = () => { if (tratti[tratti.length - 1].length) tratti.push([]); };
    const punto = (x, y) => tratti[tratti.length - 1].push({ x, y });
    const unisci = (xa, ya, xb, yb, g) => {
      if (Math.abs(yb - ya) <= H * 0.02 || (ya > y1 && yb > y1) || (ya < y0 && yb < y0)) { punto(xb, yb); return; }
      const xm = (xa + xb) / 2, ym = f(xm);
      if (!g || !ok(ym)) { if (!ok(ym) || Math.abs(yb - ya) > H * 0.05) stacca(); punto(xb, yb); return; }
      unisci(xa, ya, xm, ym, g - 1); unisci(xm, ym, xb, yb, g - 1);
    };
    const bordo = (xs_, xn) => {                                    // fin dove esiste, partendo da dove esiste
      for (let i = 0; i < 45; i++) { const m = (xs_ + xn) / 2; if (ok(f(m))) xs_ = m; else xn = m; }
      return [xs_, f(xs_)];
    };
    let px = null, py = NaN, fine = null;
    for (const x of xs) {
      const y = f(x);
      if (ok(y)) {
        if (px === null) punto(x, y);
        else if (ok(py)) unisci(px, py, x, y, 14);
        else {
          const [bx, by] = bordo(x, px), liscio = Math.abs(by) < 1e6 && Math.abs(f((bx + x) / 2) - by) < H * 0.2;
          if (liscio && fine && Math.abs(fine.x - bx) < 1e-6 && Math.abs(fine.y - by) < H * 1e-3) vuoti.push({ x: Math.round(bx * 1e6) / 1e6, y: by });   // manca un punto solo
          stacca(); punto(bx, by); unisci(bx, by, x, y, 14);
        }
      } else if (ok(py)) { const [bx, by] = bordo(px, x); unisci(px, py, bx, by, 14); fine = { x: bx, y: by }; stacca(); }
      px = x; py = y;
    }
    const out = [];
    for (const v of tratti) {                                       // taglio in alto e in basso
      let r = [];
      for (let i = 0; i < v.length; i++) {
        const a = v[i - 1], b = v[i], in_ = p => p.y >= y0 && p.y <= y1;
        if (a && in_(a) !== in_(b) || (a && !in_(a) && !in_(b) && (a.y > y1) !== (b.y > y1))) {
          const taglia = Y => ({ x: a.x + (b.x - a.x) * (Y - a.y) / (b.y - a.y), y: Y });
          if (in_(a)) { r.push(taglia(b.y > y1 ? y1 : y0)); out.push(r); r = []; }
          else if (in_(b)) r = [taglia(a.y > y1 ? y1 : y0)];
          else out.push([taglia(a.y > y1 ? y1 : y0), taglia(b.y > y1 ? y1 : y0)]);
        }
        if (in_(b)) r.push(b);
      }
      if (r.length) out.push(r);
    }
    return { tratti: out.filter(v => v.length > 1), vuoti };
  }
  // Curva F(x, y) = 0 a quadretti (marching squares), poi i pezzetti si cuciono
  function implicita(F, x0, x1, y0, y1) {
    const N = 140, hx = (x1 - x0) / N, hy = (y1 - y0) / N, e = 1e-7 * Math.PI;   // lo scarto evita gli zeri esatti sui nodi
    const g = fra(N + 1, i => fra(N + 1, j => F(x0 + i * hx + e, y0 + j * hy + e)));
    const cap = new Map(), segm = [];
    const nodo = (i, j, o) => {                                     // lato orizzontale o verticale della griglia
      const a = g[i][j], b = o ? g[i + 1][j] : g[i][j + 1];
      if (!Number.isFinite(a) || !Number.isFinite(b) || (a > 0) === (b > 0)) return null;
      let p = 0, q = 1;
      const val = t => F(x0 + (i + (o ? t : 0)) * hx + e, y0 + (j + (o ? 0 : t)) * hy + e);
      for (let k = 0; k < 14; k++) { const m = (p + q) / 2; if ((val(m) > 0) === (a > 0)) p = m; else q = m; }
      const v = val((p + q) / 2);
      if (Math.abs(v) > Math.abs(a) + Math.abs(b)) return null;      // polo, non zero
      return { k: `${o}${i},${j}`, x: x0 + (i + (o ? p : 0)) * hx + e, y: y0 + (j + (o ? 0 : p)) * hy + e };
    };
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const c = [nodo(i, j, 1), nodo(i + 1, j, 0), nodo(i, j + 1, 1), nodo(i, j, 0)].filter(Boolean);
      for (let k = 0; k + 1 < c.length; k += 2) {
        const s = [c[k], c[k + 1]], n = segm.push(s) - 1;
        for (const p of s) cap.set(p.k, [...(cap.get(p.k) || []), n]);
      }
    }
    const usati = new Set(), out = [];
    segm.forEach((s, n) => {
      if (usati.has(n)) return;
      usati.add(n);
      const v = [...s];
      for (const fine of [1, 0]) for (;;) {
        const p = fine ? v[v.length - 1] : v[0], m = (cap.get(p.k) || []).find(q => !usati.has(q));
        if (m === undefined) break;
        usati.add(m);
        const q = segm[m][0].k === p.k ? segm[m][1] : segm[m][0];
        if (fine) v.push(q); else v.unshift(q);
      }
      if (v.length > 2) out.push(v.map(({ x, y }) => ({ x, y })));
    });
    return out;
  }
  const tondo = v => Math.abs(v - Math.round(v * 12) / 12) < 1e-6 ? Math.round(v * 12) / 12 : v;
  function zeri(f, x0, x1, n = 800) {
    const xs = campioni(x0, x1, n), out = [], scala = Math.max(1e-9, ...xs.map(x => Math.abs(f(x))).filter(v => v < 1e6).slice(0, 4000));
    const agg = x => { x = tondo(x); if (!out.some(o => Math.abs(o - x) < (x1 - x0) * 1e-5)) out.push(x); };
    xs.forEach((b, i) => {
      const fb = f(b);
      if (Math.abs(fb) < 1e-12) { agg(b); return; }
      const a = xs[i - 1], fa = i ? f(a) : NaN;
      if (fa * fb < 0) {
        let p = a, q = b;
        for (let k = 0; k < 60; k++) { const m = (p + q) / 2, fm = f(m); if (fm === 0) { p = q = m; break; } if (fm * fa > 0) p = m; else q = m; }
        if (Math.abs(f(p)) < Math.abs(fa) + Math.abs(fb) && Math.abs(f(p)) < scala * 1e-3) agg((p + q) / 2);
      }
    });
    for (const p of culmini(x => Math.abs(f(x)), x0, x1, n)) if (Math.abs(f(p.x)) < 1e-7) agg(p.x);   // zeri senza cambio di segno
    return out.sort((a, b) => a - b);
  }
  function culmini(f, x0, x1, n = 800) {
    const xs = campioni(x0, x1, n), out = [];
    for (let i = 1; i < xs.length - 1; i++) {
      const [a, b, c] = [f(xs[i - 1]), f(xs[i]), f(xs[i + 1])], s = b >= a && b > c ? 1 : b <= a && b < c ? -1 : 0;
      if (!s || ![a, b, c].every(Number.isFinite)) continue;
      let p = xs[i - 1], q = xs[i + 1];
      for (let k = 0; k < 70; k++) { const u = p + (q - p) / 3, v = q - (q - p) / 3; if (s * f(u) < s * f(v)) p = u; else q = v; }
      let x = (p + q) / 2;
      const t = [tondo(x), Math.round(x * 12) / 12].find(t => Math.abs(t - x) < 1e-4 && s * f(t) >= s * f(x) - 1e-9);
      if (t !== undefined) x = t;
      if (Math.abs(f(x)) < 1e5 && Math.abs(f(x) - b) <= Math.abs(b - a) + Math.abs(b - c) + 1e-9) out.push({ x, y: f(x), max: s > 0 });
    }
    return out;
  }

  // "y=x^2", "x^2+y^2=4", "x=2", "f(x)=…", "x^2 se x<0; x+1 se x>=0"
  function relazione(s) {
    const r = { s };
    const nome = s.match(/^\s*([a-zA-Z]'?)\s*\(\s*[a-z]\s*\)\s*=/);
    if (nome) { r.nome = nome[1]; s = s.slice(nome[0].length); }
    if (/\bse\b|\bper\b/.test(s)) {
      r.tipo = 'f';
      r.pezzi = s.split(/;/).map(p => { const [e, c] = p.split(/\b(?:se|per)\b/); return { n: leggi(e.replace(/^\s*y\s*=/, '')), iv: c ? condizione(c.trim()) : [{ a: -Infinity, b: Infinity }] }; });
      r.f = x => { const p = r.pezzi.find(p => dentro(p.iv, x)); return p ? p.n.f(x) : NaN; };
      r.tex = r.nome ? `${r.nome}(x)` : 'y'; r.trig = r.pezzi.some(p => p.n.trig);
      return r;
    }
    const p = s.split('=');
    if (p.length > 2) errore(`Non so leggere «${s}».`);
    if (p.length === 2) {
      const [a, b] = p.map(leggi), y = [a, b].find(n => n.t === 'y'), x = [a, b].find(n => n.t === 'x');
      const altro = k => k === a ? b : a;
      if (y && !altro(y).y) return Object.assign(r, { tipo: 'f', f: altro(y).f, tex: r.s.includes('y') ? `y=${altro(y).t}` : altro(y).t, trig: altro(y).trig });
      if (x && !altro(x).y && !altro(x).x) return Object.assign(r, { tipo: 'v', x: altro(x).f(), tex: `x=${altro(x).t}` });
      return Object.assign(r, { tipo: 'i', F: (u, v) => a.f(u, v) - b.f(u, v), tex: `${a.t}=${b.t}` });
    }
    const n = leggi(s);
    if (n.y) errore(`A «${s}» manca l'uguale.`);
    return Object.assign(r, { tipo: 'f', f: n.f, tex: (r.nome ? `${r.nome}(x)=` : 'y=') + n.t, trig: n.trig });
  }
  // "A(1;0) B(2;sin(1)) (3)"
  function punti(s) {
    const out = [];
    for (let i = 0; i < (s || '').length; i++) {
      if (s[i] !== '(') continue;
      const nome = (s.slice(0, i).match(/(?:^|[\s;,)])([A-Za-z]\w*'*)$/) || [])[1];
      let g = 1, j = i + 1, pezzi = [''];
      for (; j < s.length && g; j++) {
        if (s[j] === '(') g++;
        if (s[j] === ')' && !--g) break;
        if (g === 1 && s[j] === ';') pezzi.push(''); else pezzi[pezzi.length - 1] += s[j];
      }
      if (pezzi.length === 1 && pezzi[0].split(',').length === 2) pezzi = pezzi[0].split(',');
      out.push({ nome, c: pezzi.map(x => x.trim()) });
      i = j;
    }
    return out;
  }

  function grafico(a, m) {
    const { o } = a, rel = a.str.map((s, i) => ({ ...relazione(s), col: a.col[i] }));
    const asint = elenco((o.asintoti || '').replace(/\s*=\s*/g, '=')).map(s => relazione(s.trim()));
    const f1 = rel.find(r => r.tipo === 'f'), funz = rel.filter(r => r.tipo === 'f');
    const pts = punti(o.punti).map(p => ({ nome: p.nome, x: numero(p.c[0]), y: p.c[1] === undefined ? (f1 ? f1.f(numero(p.c[0])) : 0) : numero(p.c[1]) }));
    const dati = punti((o.dati || '').replace(/[^\s()]+;[^\s()]+/g, '($&)').replace(/\(\(/g, '(').replace(/\)\)/g, ')')).map(p => ({ x: numero(p.c[0]), y: numero(p.c[1] ?? 0) }));
    if (!rel.length && !pts.length && !dati.length && !o.x) errore('Per il grafico manca la funzione.');
    const trig = rel.some(r => r.trig), coniche = rel.some(r => r.tipo === 'i');
    const tratto = estremi(o.area || o.tra);
    const segna = (o.segna || '').toLowerCase();

    // Finestra: quella chiesta, o quella che contiene le cose interessanti
    let X = estremi(o.x), Y = estremi(o.y);
    const ix = [...pts, ...dati].map(p => p.x), iy = [...pts, ...dati].map(p => p.y);
    if (tratto) ix.push(...tratto);
    asint.forEach(r => { if (r.tipo === 'v') ix.push(r.x); });
    rel.forEach(r => { if (r.tipo === 'v') ix.push(r.x); (r.pezzi || []).forEach(p => p.iv.forEach(i => [i.a, i.b].forEach(v => Number.isFinite(v) && ix.push(v)))); });
    if (coniche && (!X || !Y)) {                                    // dove sta la curva
      const v = rel.filter(r => r.tipo === 'i').flatMap(r => implicita(r.F, -12, 12, -12, 12).flat());
      const q = k => { const s = v.map(p => p[k]).sort((p, q) => p - q); return s.length ? [s[0], s[s.length - 1]] : [-5, 5]; };
      const gira = rel.filter(r => r.tipo === 'i').every(r => !implicita(r.F, -12, 12, -12, 12).some(v => v.some(p => Math.abs(p.x) > 11.9 || Math.abs(p.y) > 11.9)));
      const [a0, a1] = gira ? q('x') : [-6, 6], [b0, b1] = gira ? q('y') : [-6, 6], pad = Math.max(a1 - a0, b1 - b0) * 0.18;
      X = X || [Math.min(a0, 0, ...ix) - pad, Math.max(a1, 0, ...ix) + pad]; Y = Y || [Math.min(b0, 0, ...iy) - pad, Math.max(b1, 0, ...iy) + pad];
    }
    const vicini = [];
    for (const r of funz) {
      if (!X && !r.trig) { vicini.push(...zeri(r.f, -12, 12, 600), ...culmini(r.f, -12, 12, 600).map(p => p.x)); }
      for (const g of funz) if (!X && g !== r && !r.trig && !g.trig) vicini.push(...zeri(x => r.f(x) - g.f(x), -12, 12, 600));
    }
    if (!X) {
      if (trig && !ix.length) X = [-2 * Math.PI, 2 * Math.PI];
      else if (dati.length && !funz.length) { const d = Math.max(...ix, 0) - Math.min(...ix, 0) || 1; X = [Math.min(0, ...ix) - (Math.min(...ix) < 0 ? d * 0.08 : d * 0.04), Math.max(0, ...ix) + d * 0.1]; }
      else {
        const t = [...ix, ...vicini, 0], a0 = Math.min(...t), a1 = Math.max(...t), pad = Math.max(1.5, (a1 - a0) * 0.25);
        X = [a0 - pad, a1 + pad];
        if (X[1] - X[0] < 8) { const c = (X[0] + X[1]) / 2; X = [c - 4, c + 4]; }
        X = [Math.floor(X[0] * 2) / 2, Math.ceil(X[1] * 2) / 2];
      }
    }
    const speciali = [];
    for (const r of funz) {
      speciali.push(...culmini(r.f, X[0], X[1]).map(p => ({ ...p, t: 'estremo', r })), ...zeri(r.f, X[0], X[1]).map(x => ({ x, y: 0, t: 'zero', r })));
      if (Number.isFinite(r.f(0)) && X[0] <= 0 && X[1] >= 0) speciali.push({ x: 0, y: r.f(0), t: 'asse', r });
    }
    funz.forEach((r, i) => funz.slice(i + 1).forEach(g => speciali.push(...zeri(x => r.f(x) - g.f(x), X[0], X[1]).map(x => ({ x, y: r.f(x), t: 'incrocio', r })))));
    if (!Y) {
      const v = funz.flatMap(r => campioni(X[0], X[1], 200).map(r.f)).filter(Number.isFinite).sort((p, q) => p - q);
      const q = k => v[Math.round(k * (v.length - 1))], tutto = v.length ? v[v.length - 1] - v[0] : 0;
      const t = [...iy, ...speciali.map(p => p.y).filter(y => Math.abs(y) < 1e4), ...asint.filter(r => r.tipo === 'f').map(r => r.f(0)).filter(Number.isFinite), 0];
      const pari = (X[1] - X[0]) * m.figA * 1.15 / (m.figL * 1.1), capi = funz.flatMap(r => [r.f(X[0]), r.f(X[1])]).filter(Number.isFinite);
      let a0 = Math.min(...t), a1 = Math.max(...t), d = a1 - a0;
      const su = Math.sign(capi.reduce((p, y) => p + Math.sign(y - (a0 + a1) / 2), 0));   // da che parte se ne va la curva
      const allarga = h => { if (d < h) { const g = h - d; a0 -= g * (0.5 - su * 0.3); a1 += g * (0.5 + su * 0.3); d = h; } };
      const visti = () => v.filter(y => y >= a0 && y <= a1).length / (v.length || 1);
      if (v.length && !trig && !o.x) allarga(pari);                  // unità uguali, coi punti importanti in vista
      if (v.length && (trig || o.x || visti() < 0.35)) {
        a0 = Math.min(...t); a1 = Math.max(...t);
        const stretto = q(0.92) - q(0.08), [p0, p1] = tutto <= stretto * 2.2 + 1e-9 ? [v[0], v[v.length - 1]] : [q(0.15), q(0.85)];   // senza code infinite
        a0 = Math.min(a0, p0); a1 = Math.max(a1, p1);
      }
      d = a1 - a0 || 2;
      if (a1 === a0) { a0 -= 1; a1 += 1; }
      Y = [a0 - (a0 < 0 || funz.length ? d * 0.08 : d * 0.04), a1 + d * 0.1];
    }
    // Unità uguali sui due assi, quando si può senza deformare troppo
    const Wm = m.figL * 1.1, Hm = m.figA * 1.15;
    let ux = Wm / (X[1] - X[0]), uy = Hm / (Y[1] - Y[0]);
    const uguali = coniche || /ugual|monom/.test(o.unita || '') || (ux / uy > 0.6 && ux / uy < 1.7 && !(o.x && o.y) && !dati.length);
    if (uguali) {
      const u = Math.min(ux, uy);
      if (!o.x && !coniche) { const w = Math.min(Wm / u, (X[1] - X[0]) * 1.35) - (X[1] - X[0]); X = [X[0] - w / 2, X[1] + w / 2]; }
      ux = uy = u;
    }
    const W = (X[1] - X[0]) * ux, H = (Y[1] - Y[0]) * uy;
    const P = (x, y) => ({ x: (x - X[0]) * ux, y: (Y[1] - y) * uy }), in_ = p => p.x >= X[0] - 1e-9 && p.x <= X[1] + 1e-9 && p.y >= Y[0] - 1e-9 && p.y <= Y[1] + 1e-9;
    const st = { punti: [], scatole: [], quadro: { x0: -m.fs, y0: -m.fs, x1: W + m.fs, y1: H + m.fs } };
    const forme = [], sopra = [], w = m.tratto, pic = m.fs * 0.6, fisso = { fisso: true }, velo = { fisso: true, velo: K.fondo() };

    // Griglia, assi, tacche
    const ox = lim(0, X[0], X[1]), oy = lim(0, Y[0], Y[1]), O = P(ox, oy);
    const pi = trig && (o.x ? /pi|π/.test(o.x) : true);
    const px = o.passox ? numero(o.passox) : pi ? [Math.PI / 6, Math.PI / 4, Math.PI / 2, Math.PI, 2 * Math.PI].find(d => d * ux > m.fs * 1.5) || 4 * Math.PI : passoBello(m.fs * 1.6 / ux);
    const py = o.passoy ? numero(o.passoy) : uguali && !pi ? px : passoBello(m.fs * 1.5 / uy);
    const tacche = (a0, a1, d) => { const r = []; for (let k = Math.ceil(a0 / d - 1e-9); k * d <= a1 + 1e-9 * d && r.length < 80; k++) r.push(k * d); return r; };
    const tx = tacche(X[0], X[1], px), ty = tacche(Y[0], Y[1], py);
    if (o.griglia !== 'no') forme.push(tanti([...tx.map(x => [P(x, Y[0]), P(x, Y[1])]), ...ty.map(y => [P(X[0], y), P(X[1], y)])], m.griglia, w * 0.4, { ...fisso, muta: true }));
    const assi = [...freccia({ x: 0, y: O.y }, { x: W + m.fs * 0.5, y: O.y }, m.base, w * 0.75, fisso), ...freccia({ x: O.x, y: H }, { x: O.x, y: -m.fs * 0.5 }, m.base, w * 0.75, fisso)];
    const [nx, ny] = o.assi ? o.assi.split(o.assi.includes(';') ? ';' : ',') : ['x', 'y'];
    const tr = [], tl = w * 1.6;
    for (const x of tx) {
      if (Math.abs(x - ox) < px * 1e-6) continue;
      const p = P(x, oy); tr.push([{ x: p.x, y: p.y - tl }, { x: p.x, y: p.y + tl }]);
      if (p.x < pic * 0.3 || p.x > W - pic * 0.2) continue;
      const f = tex(pi ? esatto(x, true) : numTex(x)), c = pic * (pi ? 0.95 : 1), q = { x: p.x, y: p.y + tl + m.fs * 0.1 + f.h * c / CORPO / 2 };
      sopra.push({ ...centrata(f, q.x, q.y, c, m.base), ...velo }); st.scatole.push(scatola(f, q, c));
    }
    for (const y of ty) {
      if (Math.abs(y - oy) < py * 1e-6) continue;
      const p = P(ox, y); tr.push([{ x: p.x - tl, y: p.y }, { x: p.x + tl, y: p.y }]);
      if (p.y < pic * 0.4) continue;
      const f = tex(numTex(y)), q = { x: p.x - tl - m.fs * 0.12 - f.w * pic / CORPO / 2, y: p.y };
      sopra.push({ ...centrata(f, q.x, q.y, pic, m.base), ...velo }); st.scatole.push(scatola(f, q, pic));
    }
    assi.push(tanti(tr, m.base, w * 0.6, { ...fisso, muta: true }));
    const sotto = p => ({ x: p.x, y: p.y });
    {
      const fx = tex(mate(nx)), fy = tex(mate(ny)), c = m.fs * 0.8, lungo = fx.w * c / CORPO > m.fs * 1.5;
      const qx = { x: lungo ? W + m.fs * 0.5 - fx.w * c / CORPO / 2 : W + m.fs * 0.45, y: O.y + (lungo && Y[0] < 0 ? -1 : 1) * (m.fs * 0.35 + fx.h * c / CORPO / 2 + (lungo && Y[0] >= 0 ? pic * 1.1 : 0)) };
      const qy = { x: O.x + m.fs * 0.35 + fy.w * c / CORPO / 2, y: -m.fs * 0.3 };
      assi.push({ ...centrata(fx, qx.x, qx.y, c, m.base), ...fisso }, { ...centrata(fy, qy.x, qy.y, c, m.base), ...fisso });
      st.scatole.push(scatola(fx, qx, c), scatola(fy, qy, c));
    }
    st.punti.push(...fra(60, i => ({ x: W * i / 59, y: O.y })), ...fra(40, i => ({ x: O.x, y: H * i / 39 })));

    // Curve
    const giro = [m.figura === m.base ? K.colore('blu') : m.figura, ...['giallo', 'rosso', 'verde', 'viola'].map(K.colore)].filter((c, i, v) => v.indexOf(c) === i);
    const scelti = rel.filter(r => r.col).map(r => K.colore(r.col)), liberi = giro.filter(c => !scelti.includes(c));
    let prossimo = 0;
    rel.forEach(r => {
      r.colore = r.col ? K.colore(r.col) : rel.length === 1 && m.colore ? m.colore : (liberi.length ? liberi : giro)[prossimo++ % (liberi.length || giro.length)];
      let v;
      if (r.tipo === 'f') { const t = traccia(r.f, X[0], X[1], Y[0], Y[1]); v = t.tratti; t.vuoti.forEach(p => in_(p) && sopra.push(pallino(P(p.x, p.y), w * 2, r.colore, w * 0.8, true))); }
      else if (r.tipo === 'v') v = r.x >= X[0] && r.x <= X[1] ? [[{ x: r.x, y: Y[0] }, { x: r.x, y: Y[1] }]] : [];
      else v = implicita(r.F, X[0], X[1], Y[0], Y[1]);
      r.v = v.map(t => t.map(p => P(p.x, p.y)));
      r.v.forEach(t => st.punti.push(...t.filter((p, i) => !(i % Math.max(1, Math.round(t.length / 120))))));
      for (const p of r.pezzi || []) for (const iv of p.iv) for (const [x, incl] of [[iv.a, iv.ai], [iv.b, iv.bi]]) {   // estremi dei tratti: pieni o vuoti
        const y = Number.isFinite(x) ? p.n.f(x) : NaN;
        if (!Number.isFinite(y) || !in_({ x, y })) continue;
        const altri = r.pezzi.flatMap(q => q === p ? [] : q.iv.filter(j => j.a === x || j.b === x).map(() => q.n.f(x)));
        if (!altri.some(z => Math.abs(z - y) < 1e-9)) sopra.push(pallino(P(x, y), w * 2, r.colore, w * 0.8, !incl));
      }
    });
    if (tratto) {
      const [a0, a1] = tratto, g = o.tra || funz.length > 1 && !o.area ? funz[1] : null;
      if (!f1) errore('Per l’area manca la funzione.');
      const y = (f, x) => { const v = f(x); return lim(Number.isFinite(v) ? v : 0, Y[0], Y[1]); }, n = 90, xx = fra(n + 1, i => a0 + (a1 - a0) * i / n);
      const bordo = [...xx.map(x => P(x, y(f1.f, x))), ...xx.slice().reverse().map(x => P(x, g ? y(g.f, x) : 0))];
      forme.push(campita(bordo, f1.colore, 0.3));
      forme.push(tanti([a0, a1].map(x => [P(x, y(f1.f, x)), P(x, g ? y(g.f, x) : 0)]), f1.colore, w * 0.6));
    }
    forme.push(...assi);
    for (const r of asint) {
      const v = r.tipo === 'v' ? [[P(r.x, Y[0]), P(r.x, Y[1])]] : r.tipo === 'f' ? traccia(r.f, X[0], X[1], Y[0], Y[1]).tratti.map(t => [t[0], t[t.length - 1]].map(p => P(p.x, p.y))) : [];
      v.forEach(t => { forme.push(curva(t, K.colore('rosso'), w * 0.7, { tratti: true, fisso: true })); st.punti.push(...fra(40, i => ({ x: t[0].x + (t[1].x - t[0].x) * i / 39, y: t[0].y + (t[1].y - t[0].y) * i / 39 }))); });
    }
    rel.forEach(r => r.v.forEach(v => forme.push(curva(v, r.colore, w * 1.25))));
    for (const t of elenco(o.tangente)) {
      const x = numero(t), d = 1e-4, k = tondo((f1.f(x + d) - f1.f(x - d)) / (2 * d)), y = f1.f(x);
      if (!Number.isFinite(k)) continue;
      const tv = traccia(u => y + k * (u - x), X[0], X[1], Y[0], Y[1]).tratti[0];
      if (tv) forme.push(curva([tv[0], tv[tv.length - 1]].map(p => P(p.x, p.y)), K.colore('verde'), w));
      if (!pts.some(p => Math.abs(p.x - x) < 1e-9)) pts.push({ x, y, muto: true });
    }
    if (dati.length) {
      const c = rel.length ? K.colore('giallo') : giro[0];
      if (o.unisci !== 'no') forme.push(curva(dati.map(p => P(p.x, p.y)), c, w));
      dati.forEach(p => { sopra.push(pallino(P(p.x, p.y), w * 2, c)); st.punti.push(P(p.x, p.y)); });
    }
    // Punti chiesti e punti trovati dalla pagina
    const coppia = p => `\\left(${esatto(p.x, pi)};${esatto(p.y, false)}\\right)`;
    for (const [re, t] of [[/zer|asse ?x|radic/, 'zero'], [/estrem|vertic|massim|minim/, 'estremo'], [/incroc|interse/, 'incrocio'], [/asse ?y|asse/, 'asse']]) {
      if (!re.test(segna)) continue;
      for (const p of speciali) {
        if (p.t !== t || (t === 'estremo' && /massim/.test(segna) && !/minim|estrem/.test(segna) && !p.max) || !in_(p)) continue;
        if (pts.length < 10 && !pts.some(q => Math.abs(q.x - p.x) < 1e-6 && Math.abs(q.y - p.y) < 1e-6)) pts.push({ x: p.x, y: p.y, coord: true });
      }
    }
    for (const p of pts) {
      if (!in_(p)) continue;
      const q = P(p.x, p.y);
      if (si(o.proiezioni)) forme.push(tanti([[q, P(p.x, oy)], [q, P(ox, p.y)]], m.base, w * 0.5, { tratti: true, fisso: true }));
      sopra.push(pallino(q, w * 1.9, m.base));
      const t = p.muto ? '' : p.coord ? coppia(p) : p.nome ? mate(p.nome) + (si(o.coordinate) ? coppia(p) : '') : si(o.coordinate) ? coppia(p) : '';
      if (t) sopra.push(posa(q, t, m.fs * 0.72, m.fs * 0.28, m.base, st));
    }
    // Nome della curva, se ce n'è più d'una o se è stato dato
    rel.forEach(r => {
      if (!(r.nome || rel.length > 1 || si(o.etichette)) || o.etichette === 'no' || !r.v.length) return;
      const v = r.v.reduce((p, q) => q.length > p.length ? q : p), lato = v[v.length - 1].x >= v[0].x ? [0.97, 0.9, 0.8, 0.7, 0.04, 0.1, 0.2, 0.3] : [0.03, 0.1, 0.2, 0.3, 0.97, 0.9, 0.8, 0.7];
      const t = r.nome && r.tex.length > 22 ? `${r.nome}(x)` : r.tex, f = tex(t), c = m.fs * 0.72;
      let meglio = null, minimo = Infinity;
      for (const k of lato) {
        const q = v[Math.round(k * (v.length - 1))], s0 = { punti: st.punti, scatole: [...st.scatole], quadro: { x0: 0, y0: 0, x1: W + m.fs * 2, y1: H } };
        const e = posa(q, t, c, m.fs * 0.25, r.colore, s0), b = s0.scatole.pop();
        const costo = st.punti.filter(p => p.x > b.x0 && p.x < b.x1 && p.y > b.y0 && p.y < b.y1).length * 3 + st.scatole.filter(z => z.x0 < b.x1 && z.x1 > b.x0 && z.y0 < b.y1 && z.y1 > b.y0).length * 60
          + (b.x0 < 0 || b.y0 < 0 || b.y1 > H || b.x1 > W + m.fs * 2 ? 40 : 0) + lato.indexOf(k) * 0.5;
        if (costo < minimo) { minimo = costo; meglio = [e, b]; }
      }
      if (meglio) { sopra.push(meglio[0]); st.scatole.push(meglio[1]); }
    });
    ancora(forme, q => ({ x: X[0] + q.x / ux, y: Y[1] - q.y / uy }), true);
    return [...forme, ...sopra];
  }

  // ─── Testo con formule in mezzo: "Sia $x>0$, allora" ───────────────────────
  function misto(s, c, colore, max, stile = {}) {
    if (!s.includes('$')) {
      const righe = K.aCapo(s, c, max, stile), f = fTesto(righe.join('\n'), 0, 0, c, colore, stile);
      return { forme: [f], w: Math.max(...righe.map(r => larghezzaTesto(r, c, stile))), h: righe.length * c * 1.25 };
    }
    const pezzi = s.split(/\$([^$]*)\$/).flatMap((p, i) => i % 2 ? [{ f: tex(p) }] : p.split(/(\s+)/).filter(Boolean).map(t => /^\s+$/.test(t) ? { sp: true } : { t }));
    const righe = [[]], k = c * 1.12 / CORPO, spazio = larghezzaTesto(' a', c, stile) - larghezzaTesto('a', c, stile);
    let x = 0;
    for (const p of pezzi) {
      p.w = p.sp ? spazio : p.f ? p.f.w * k : larghezzaTesto(p.t, c, stile);
      if (x + p.w > max && x) { righe.push([]); x = 0; if (p.sp) continue; }
      p.x = x; x += p.w; righe[righe.length - 1].push(p);
    }
    const forme = [], sale = K.ascesa(c, stile);                      // dalla cima del testo alla linea di base
    let y = 0, w = 0;
    for (const r of righe) {
      const su = Math.max(sale, ...r.filter(p => p.f).map(p => p.f.base * k)), giu = Math.max(c * 1.25 - sale, ...r.filter(p => p.f).map(p => (p.f.h - p.f.base) * k));
      let att = null;
      for (const p of r) {
        if (p.f) { forme.push(fFormula(p.f, p.x, y + su - p.f.base * k, c * 1.12, colore)); att = null; }
        else if (p.sp) { if (att) att.content += ' '; }
        else if (Scrittura.attiva) forme.push(fTesto(p.t, p.x, y + su - sale, c, colore, stile));
        else if (att) att.content += p.t;
        else forme.push(att = fTesto(p.t, p.x, y + su - sale, c, colore, stile));
        if (!p.sp) w = Math.max(w, p.x + p.w);
      }
      y += su + giu;
    }
    return { forme, w, h: y };
  }
  function muovi(forme, dx, dy) { for (const s of forme) { if (s.v) s.v.forEach(p => { p.x += dx; p.y += dy; }); else { s.x += dx; s.y += dy; } } return forme; }

  // Due punti di ogni linea con le loro coordinate nella figura: da lì si risale dalla pagina alla figura,
  // anche dopo che il blocco è stato spostato o ingrandito. assi: le due scale sono diverse (grafici)
  function ancora(forme, inv, assi) {
    for (const s of forme) if (s.v && s.v.length > 1) {
      let i = 0, j = 0;
      s.v.forEach((p, n) => { if (p.x + p.y < s.v[i].x + s.v[i].y) i = n; if (p.x + p.y > s.v[j].x + s.v[j].y) j = n; });
      const a = s.v[i], b = s.v[j];
      if (assi ? Math.min(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) > 1e-3 : dist(a, b) > 1e-3) s.rif = { n: s.v.length, i, j, a: inv(a), b: inv(b), assi: !!assi };
    }
    return forme;
  }

  // ─── Tabelle ───────────────────────────────────────────────────────────────
  function tabella(a, m) {
    const righe = a.str.map(s => s.split('|').map(c => c.trim())).filter(r => r.length);
    if (!righe.length) errore('La tabella è vuota.');
    const n = Math.max(...righe.map(r => r.length)), larg = (m.v.x1 - m.v.x0), testa = !a.parole.includes('semplice') && a.o.intestazione !== 'no';
    righe.forEach(r => { while (r.length < n) r.push(''); });
    let c = m.fs * 0.85, celle, W, H;
    for (let g = 0; g < 4; g++) {                                    // se non ci sta, si va a capo e poi si rimpicciolisce
      const max = Math.max(c * 4, Math.min(c * 12, larg / n - c * 1.4));
      celle = righe.map((r, i) => r.map((t, j) => misto(t, c, (testa && i === 0) || (a.parole.includes('laterale') && j === 0) ? m.titolo : m.base, max, m.stile)));
      W = fra(n, j => Math.max(c * 1.6, ...celle.map(r => r[j].w)) + c * 1.2); H = celle.map(r => Math.max(c * 1.25, ...r.map(x => x.h)) + c * 0.6);
      if (W.reduce((p, q) => p + q, 0) <= larg) break;
      c *= 0.82;
    }
    const xs = [0], ys = [0];
    W.forEach(w => xs.push(xs[xs.length - 1] + w)); H.forEach(h => ys.push(ys[ys.length - 1] + h));
    const X = xs[n], Y = ys[righe.length], linee = (k, doppia) => tanti(k, m.griglia2, m.tratto * (doppia ? 0.9 : 0.5), { fisso: true });
    const forme = [linee([...xs.map(x => [{ x, y: 0 }, { x, y: Y }]), ...ys.map(y => [{ x: 0, y }, { x: X, y }])])];
    if (testa && righe.length > 1) forme.push(linee([[{ x: 0, y: ys[1] }, { x: X, y: ys[1] }]], true));
    celle.forEach((r, i) => r.forEach((t, j) => forme.push(...muovi(t.forme, (xs[j] + xs[j + 1] - t.w) / 2, (ys[i] + ys[i + 1] - t.h) / 2))));
    return forme;
  }

  // ─── Penna ─────────────────────────────────────────────────────────────────
  // Cifre, lettere e segni a tratto, ricalcati sulla scrittura dell'insegnante. Altezza 1, y verso il basso;
  // ogni tratto è una lista x,y ("~" davanti: curva morbida). Ciò che manca qui lo scrive KaTeX.
  const GLIFI = {
    0: '~.62,.1 .36,0 .06,.22 .0,.6 .2,.96 .46,.94 .68,.6 .7,.2 .56,.06', 1: '~0,.47 .36,.3 .62,0|.62,0 .5,1', 2: '~0,.04 .45,0 .68,.16 .56,.46 .26,.8 .34,.97 .85,.97',
    3: '~0,.05 .45,0 .64,.14 .28,.44 .62,.6 .64,.84 .36,1 0,.93', 4: '.32,0 0,.62 .74,.6|.58,.32 .5,1', 5: '.66,.02 .14,.04 .08,.44|~.08,.44 .45,.38 .66,.62 .5,.92 .22,1 0,.92',
    6: '~.56,0 .2,.32 .02,.72 .2,.98 .5,.92 .6,.66 .36,.5 .06,.68', 7: '~0,.04 .4,.04 .68,0|.68,0 .28,1', 8: '~.58,.12 .32,0 .08,.2 .34,.48 .62,.76 .34,1 .03,.78 .3,.48 .58,.24 .56,.08', 9: '~.58,.18 .34,0 .05,.2 .16,.5 .44,.46 .6,.16 .56,.6 .42,1',
    N: '0,1 0,0 .48,1 .48,0', D: '~.06,.04 .42,0 .78,.24 .84,.58 .6,.92 .3,1 0,.96|.1,.04 0,.96', S: '~.72,0 .28,.18 .12,.36 .36,.52 .64,.68 .5,.88 0,1', I: '.06,.16 0,1', O: '~.5,.14 .24,.18 .02,.46 .08,.86 .36,1 .66,.8 .68,.42 .5,.2',
    x: '0,1 .84,.16|~.2,.18 .42,.68 .66,.96 .94,1', y: '~0,.3 .08,.66 .3,.74 .6,.34|~.62,.3 .5,1 .1,1.34', f: '~.6,.06 .4,0 .28,.24 .14,1.16|0,.46 .48,.42',
    ',': '.12,.86 0,1.14', '(': '~.3,-.1 .04,.28 .02,.74 .28,1.12', ')': '~0,-.1 .26,.28 .28,.74 .02,1.12', '·': '0,.54 .02,.56', π: '~0,.34 .3,.26 .84,.26|.26,.28 .2,1|~.6,.28 .56,.8 .66,1 .82,.94',
    '+': '0,.54 .92,.56|.45,.08 .47,1', '−': '0,.54 .72,.56', '=': '0,.4 .7,.4|0,.7 .7,.7', '≠': '0,.4 .7,.4|0,.7 .7,.7|.56,.1 .16,1', '>': '0,.18 .54,.54 .02,.9', '<': '.56,.16 0,.54 .5,.9',
    '≥': '0,.06 .54,.4 .02,.72|.04,1 .54,.86', '≤': '.56,.04 0,.4 .4,.68|0,.8 .5,1', '∨': '0,.14 .34,1 .68,.1', '∧': '0,1 .34,.1 .68,1', '∀': '0,0 .4,1 .8,0|.17,.42 .64,.42',
    '∄': '~0,.03 .42,0 .62,.02|.62,.02 .7,.95 .06,.97|.3,.44 .98,.42|.92,-.06 .14,1.26',
    '0t': '~.78,.2 .4,0 .06,.22 .08,.66 .4,.96 .74,.72 .98,.24 .88,.2',                     // lo zero largo che sta a cavallo delle verticali
    '+a': '0,.5 1,.58|.47,.06 .5,.96', '+b': '0,.6 1.02,.5|.52,.02 .48,1', '−a': '~0,.46 .3,.6 1.02,.6', '−b': '0,.52 .94,.54', '−c': '0,.46 .98,.62',
  };
  const tratti1 = {};
  // Con la scrittura raccolta si usano i segni veri; quelli qui sopra servono solo se manca.
  // «#2» in coda: la terza versione dello stesso segno
  const VERI = { '0t': ['0', 0, 1.04], '+a': ['+', 0, 1.6], '+b': ['+', 1, 1.6], '−a': ['−', 0, 1.6], '−b': ['−', 1, 1.6], '−c': ['−', 2, 1.6], '∄': ['∄', 0, 1] };
  const PIU_GRANDI = { '+': 1.35, '−': 1.35, '=': 1.35, '<': 1.35, '>': 1.35, '≤': 1.3, '≥': 1.3, '≠': 1.2 };
  function glifo(g, v = 0) {
    if (Scrittura.pronta) {
      const [c, n, k] = VERI[g] || [g, v, PIU_GRANDI[g] || 1], q = Scrittura.segno(c, n);
      if (q) { const dy = VERI[g] || Scrittura.SULL_ASSE.has(c) ? 0.5 - (q.y0 + q.y1) / 2 * k : 1 - k; return { s: q.s.map(t => t.map(p => ({ x: p.x * k, y: p.y * k + dy }))), w: q.w * k }; }
    }
    if (tratti1[g]) return tratti1[g];
    const s = GLIFI[g].split('|').map(t => {
      const p = t.replace('~', '').split(' ').map(q => { const [x, y] = q.split(',').map(Number); return { x, y }; });
      if (t[0] !== '~') return p;
      const out = [p[0]];                                          // Catmull-Rom: la curva passa per tutti i punti
      for (let i = 0; i + 1 < p.length; i++) {
        const [a, b, c, d] = [p[i - 1] || p[i], p[i], p[i + 1], p[i + 2] || p[i + 1]];
        for (let k = 1; k <= 6; k++) { const u = k / 6, f = h => 0.5 * (2 * b[h] + (c[h] - a[h]) * u + (2 * a[h] - 5 * b[h] + 4 * c[h] - d[h]) * u * u + (3 * b[h] - a[h] - 3 * c[h] + d[h]) * u ** 3); out.push({ x: f('x'), y: f('y') }); }
      }
      return out;
    });
    return tratti1[g] = { s, w: Math.max(...s.flat().map(p => p.x)) };
  }
  // LaTeX semplice → tratti, con l'asse (metà altezza) in y = 0. null se c'è qualcosa che la penna non sa scrivere
  const SIMBOLI = { le: '≤', ge: '≥', ne: '≠', lor: '∨', vee: '∨', land: '∧', pi: 'π', forall: '∀', nexists: '∄', cdot: '·', lt: '<', gt: '>' };
  function penna(t) {
    let i = 0;
    const visti = {};                                              // le versioni di uno stesso segno si alternano
    const no = {}, muta = (b, k, dx, dy) => b.s.map(s => s.map(p => ({ x: p.x * k + dx, y: p.y * k + dy })));
    const gruppo = () => { while (t[i] === ' ') i++; if (t[i] !== '{') throw no; i++; const r = riga(); if (t[i] !== '}') throw no; i++; return r; };
    function riga() {
      const b = { s: [], w: 0, su: 0.5, giu: 0.5 };
      let prima = 'inizio', prossimo = 0;
      const metti = (q, k = 1, dy = 0, stacco = 0.2) => { if (b.w) b.w += Math.max(stacco, prossimo); prossimo = 0; b.s.push(...muta(q, k, b.w, dy)); b.w += q.w * k; b.su = Math.max(b.su, q.su * k - dy); b.giu = Math.max(b.giu, q.giu * k + dy); };
      while (i < t.length && t[i] !== '}') {
        let c = t[i];
        if (c === ' ') { i++; continue; }
        if (c === '{') { metti(gruppo(), 1, 0, 0.08); prima = 'n'; continue; }
        if (c === '^' || c === '_') { i++; const q = t[i] === '{' ? gruppo() : (() => { const r = penna(t[i++]); if (!r) throw no; return r; })(); metti(q, 0.58, c === '^' ? -0.5 : 0.48, 0.1); continue; }
        if (c === '\\') {
          const m = /^\\([a-zA-Z]+|.)/.exec(t.slice(i)); i += m[0].length;
          const n = m[1];
          if (/^[,;:! ]$/.test(n)) { prossimo = Math.max(prossimo, 0.4); continue; }
          if (n === 'left' || n === 'right') continue;
          if (n === 'frac') {
            const a = gruppo(), d = gruppo(), k = 0.84, w = Math.max(a.w, d.w) * k + 0.16, g = 0.2;
            metti({ w, su: g + (a.su + a.giu) * k, giu: g + (d.su + d.giu) * k, s: [...muta(a, k, (w - a.w * k) / 2, -g - a.giu * k), ...muta(d, k, (w - d.w * k) / 2, g + d.su * k), [{ x: 0, y: 0.02 }, { x: w, y: -0.02 }]] });
            prima = 'n'; continue;
          }
          if (n === 'sqrt') {
            const a = gruppo(), su = a.su + 0.18, w = a.w + 0.6;
            metti({ w, su, giu: a.giu, s: [[{ x: 0, y: 0.1 }, { x: 0.14, y: 0.02 }, { x: 0.28, y: a.giu }, { x: 0.46, y: -su }, { x: w, y: -su }], ...muta(a, 1, 0.52, 0)] });
            prima = 'n'; continue;
          }
          if (!SIMBOLI[n]) throw no;
          c = SIMBOLI[n];
        } else i++;
        if (c === '-') c = '−';
        if (!GLIFI[c] && !(Scrittura.pronta && Scrittura.segno(c))) throw no;
        const rel = '<>=≤≥≠∨∧'.includes(c), op = '+−'.includes(c) && prima === 'n', q = glifo(c, visti[c] = (visti[c] ?? t.length % 3 - 1) + 1);
        if (c === '−' && !op) metti({ s: [[{ x: 0, y: 0.04 }, { x: 0.5, y: 0.05 }]], w: 0.5, su: 0, giu: 0 });
        else metti({ s: q.s.map(s => s.map(p => ({ x: p.x, y: p.y - 0.5 }))), w: q.w, su: 0.5, giu: 0.5 }, op ? 0.8 : 1, 0, rel ? 0.42 : op ? 0.3 : 0.2);
        prossimo = rel ? 0.42 : op ? 0.3 : 0;
        prima = rel || op || c === '(' || (c === '−' && !op) ? 'op' : 'n';
      }
      return b;
    }
    try { const b = riga(); return i < t.length ? null : b; } catch (e) { if (e === no) return null; throw e; }
  }
  // Un'etichetta alta H: misure e modo di metterla, centrata sull'asse y (a penna o, se serve, in KaTeX)
  const stampa = () => Scrittura.pronta && !Scrittura.attiva;      // chiesti i caratteri normali: valgono anche nelle tabelle
  function etichetta(t, H, w) {
    const b = t && !stampa() && penna(t);
    if (b) return { w: b.w * H, su: b.su * H, giu: b.giu * H, metti: (x, y, col, x1) => tanti(b.s.map(s => s.map(p => ({ x: x + p.x * H, y: y + p.y * H }))), col, w, x1) };
    const f = tex(t || '\\ '), c = H * 1.35, h = f.h * c / CORPO;
    return { w: f.w * c / CORPO, su: h / 2, giu: h / 2, metti: (x, y, col) => fFormula(f, x, y - h / 2, c, col) };
  }
  const segnato = (g, x, y, H, col, w) => { if (stampa()) return centrata(tex({ '0t': '0', '∄': '\\nexists', S: '\\text{S}', I: '\\text{I}', N: '\\text{N}', O: '\\text{O}' }[g] || (g[0] === '+' ? '+' : '-')), x, y, H * 1.4, col); const q = glifo(g), x0 = x - q.w * H / 2; return tanti(q.s.map(s => s.map(p => ({ x: x0 + p.x * H, y: y + (p.y - 0.5) * H }))), col, w); };

  // ─── Schemi: segni e intervalli ────────────────────────────────────────────
  // Le colonne di una tabella sono, nell'ordine, intervallo, zero, intervallo…: tratti consecutivi di colonne buone
  function tratti(buono) {
    const t = [];
    buono.forEach((b, k) => { if (!b) return; const u = t[t.length - 1]; if (u && u[1] === k - 1) u[1] = k; else t.push([k, k]); });
    return t;
  }
  function soluzione(tt, val, X, pi) {
    const N = val.length, ex = v => esatto(v, pi);
    const s = tt.map(([p, q]) => {
      const a = p % 2 ? val[(p - 1) / 2] : p ? val[p / 2 - 1] : X ? X[0] : -Infinity, b = q % 2 ? val[(q - 1) / 2] : q < 2 * N ? val[q / 2] : X ? X[1] : Infinity;
      const ai = p % 2 || (X && !p), bi = q % 2 || (X && q === 2 * N);
      if (a === b) return `x=${ex(a)}`;
      if (a === -Infinity && b === Infinity) return '\\forall x\\in\\mathbb{R}';
      if (a === -Infinity) return `x${bi ? '\\le ' : '<'}${ex(b)}`;
      if (b === Infinity) return `x${ai ? '\\ge ' : '>'}${ex(a)}`;
      return `${ex(a)}${ai ? '\\le ' : '<'}x${bi ? '\\le ' : '<'}${ex(b)}`;
    });
    return tex(`\\text{Sol: }${!s.length ? '\\varnothing' : /forall/.test(s[0]) ? s[0] : `\\{\\,${s.join('\\ \\lor\\ ')}\\,\\}`}`);
  }
  // "(x+5)/(6-x)" → numeratore e denominatore, se la barra divide tutta l'espressione
  function spezza(s) {
    let l = 0, k = -1;
    for (let i = 0; i < s.length; i++) {
      if ('(['.includes(s[i])) l++; else if (')]'.includes(s[i])) l--;
      else if (!l && s[i] === '/') { if (k >= 0) return null; k = i; } else if (!l && i && '+-−'.includes(s[i])) return null;
    }
    const via = t => /^\(([^()]*)\)$/.test(t.trim()) ? t.trim().slice(1, -1) : t.trim();
    return k > 0 && /x/.test(s.slice(k + 1)) ? [via(s.slice(0, k)), via(s.slice(k + 1))] : null;
  }
  // La tabella dei segni come la disegna l'insegnante: numeri sopra la linea, verticali piene che passano sotto gli zeri,
  // segni nudi, in rosso gli zeri del denominatore e il non esiste. I riquadri solo se richiesti.
  function segni(a, m) {
    const { o } = a, X = estremi(o.x), E = X || [-60, 60], fr = a.str.length === 1 && !o.sotto && !o.denominatore && spezza(a.str[0]);
    const su = fr ? [fr[0]] : a.str, giu = fr ? [fr[1]] : elenco(o.sotto || o.denominatore);
    const fatt = [...su.map(s => ({ n: leggi(s) })), ...giu.map(s => ({ n: leggi(s), giu: true }))];
    if (!fatt.length) errore('Per la tabella dei segni mancano i fattori.');
    const pi = fatt.some(f => f.n.trig), dove = (o.dove || '').replace(/≥/, '>=').replace(/≤/, '<='), incl = dove.includes('=');
    const quadri = si(o.riquadri) && (o.riquadri || 'si');
    if ((quadri || si(o.soluzione)) && !/^[<>]/.test(dove)) errore('Per la soluzione serve sapere se si cerca maggiore o minore di zero.');
    for (const f of fatt) f.z = zeri(f.n.f, E[0], E[1], 2400);
    const val = [...new Set(fatt.flatMap(f => f.z).map(v => Math.round(v * 1e6) / 1e6))].sort((p, q) => p - q), N = val.length;
    if (N > 12) errore('La tabella ha troppi zeri: serve un intervallo più stretto.');
    const bordo = (v, e, d) => !X ? v + d : Math.abs(v - e) < 1e-5 ? NaN : (v + e) / 2;   // fuori dall'intervallo chiesto la colonna resta vuota
    const meta = fra(N + 1, i => !N ? (X ? (X[0] + X[1]) / 2 : 0) : i === 0 ? bordo(val[0], E[0], -1) : i === N ? bordo(val[N - 1], E[1], 1) : (val[i - 1] + val[i]) / 2);
    const zero = (f, v) => f.z.some(z => Math.abs(z - v) < 1e-5), segno = (f, v) => Number.isFinite(v) ? Math.sign(f.n.f(v)) : NaN;

    const uno = fatt.length === 1 && !giu.length, conta = { N: 0, D: 0 };
    const nomi = uno ? [] : fatt.map(f => { if (!giu.length) return f.n.t; const l = f.giu ? 'D' : 'N'; return (f.giu ? giu : su).length > 1 ? `${l}_{${++conta[l]}}` : l; });
    nomi.push(o.nome ? mate(o.nome) : uno ? fatt[0].n.t : giu.length ? '\\frac{N}{D}' : '');
    const ult = nomi.length - 1, rosso = K.colore('rosso');

    let H = m.fs * 0.78, w, et, num, sx, col, capi, L;               // H: altezza di una cifra; tutte le misure sono in H
    for (let giro = 0; giro < 2; giro++) {
      w = H * 0.12; et = nomi.map(t => t ? etichetta(t, H, w) : null); num = val.map(v => etichetta(esatto(v, pi), H, w));
      sx = Math.max(0, ...et.map(e => e ? e.w : 0)) + H * 1.2;
      const cols = fra(N + 1, i => Math.max(i && i < N ? 4.4 * H : 3.7 * H, ...num.slice(Math.max(0, i - 1), i + 1).map(n => n.w + H * 0.8))), stretta = Math.max(0.72, Math.min(1, (m.col * 0.98 - sx) / cols.reduce((p, q) => p + q, 0)));
      col = cols.map(q => q * stretta);
      L = col.reduce((p, q) => p + q, 0);
      if (sx + L <= m.col) break;
      if (!giro) H *= Math.max(0.6, m.col / (sx + L));
    }
    capi = [sx]; col.forEach(q => capi.push(capi[capi.length - 1] + q));
    const x = i => capi[i + 1], top = N ? Math.max(...num.map(n => n.su + n.giu)) + H * 0.55 : 0, y = [];
    let q = top;
    nomi.forEach((t, i) => {
      if (i === ult && !uno) { q += H * 0.45; }                      // qui passa la linea
      const e = et[i], mezzo = Math.max(H * 1.05, (e ? e.su : 0) + H * 0.3);
      y.push(q + mezzo); q += mezzo + Math.max(H * (i === ult ? 0.85 : 1.05), (e ? e.giu : 0) + H * 0.15);
    });
    const fondo = Math.max(y[ult] + H * 0.85, q), forme = [], oriz = h => curva([{ x: sx, y: h }, { x: sx + L, y: h }], m.base, w);
    num.forEach((n, j) => forme.push(n.metti(x(j) - n.w / 2, top - H * 0.55 - n.giu, m.base)));
    forme.push(oriz(top));
    val.forEach((v, j) => forme.push(curva([{ x: x(j), y: top }, { x: x(j), y: fondo }], m.base, w)));
    const largo = Math.max(0, ...et.map(e => e ? e.w : 0));
    let mano = 0;
    const metti = (s, j, i) => forme.push(segnato(s > 0 ? ['+a', '+b'][mano++ % 2] : ['−a', '−b', '−c'][mano++ % 3], (capi[j] + capi[j + 1]) / 2, y[i], H, m.base, w));
    const esito = meta.map(v => fatt.reduce((p, f) => p * segno(f, v), 1)), manca = val.map(v => fatt.some(f => f.giu && zero(f, v)));
    nomi.forEach((t, i) => {
      if (i === ult && !uno) forme.push(oriz((y[i - 1] + y[i] + (et[i - 1] ? et[i - 1].giu : H / 2) - (et[i] ? et[i].su : H / 2)) / 2));
      if (et[i]) forme.push(et[i].metti((largo - et[i].w) / 2, y[i], m.base));
      for (let k = 0; k <= 2 * N; k++) {                             // da sinistra a destra: colonna, zero, colonna…
        const j = k >> 1;
        if (k % 2 === 0) { const s = i === ult ? esito[j] : segno(fatt[i], meta[j]); if (s) metti(s, j, i); }
        else if (i === ult && manca[j]) forme.push(segnato('∄', x(j), y[i], H * 1.05, rosso, w));
        else if (i === ult || zero(fatt[i], val[j])) forme.push(segnato('0t', x(j), y[i], H * 1.06, i < ult && fatt[i].giu ? rosso : m.base, w));
      }
    });
    if (!dove) return forme;
    const buono = fra(2 * N + 1, k => k % 2 ? incl && !manca[(k - 1) / 2] : !!esito[k / 2] && (dove[0] === '>') === (esito[k / 2] > 0));
    if (quadri) buono.forEach((b, k) => {
      if (!b) return;
      const cx = k % 2 ? x((k - 1) / 2) : (capi[k / 2] + capi[k / 2 + 1]) / 2, l = H * 0.82, h = H * 0.78, c = [[-l, -h], [l, -h], [l, h], [-l, h], [-l, -h]];
      forme.push(curva(c.map(([p, r]) => ({ x: cx + p, y: y[ult] + r })), K.colore(/^(s[iì]|true|1)$/i.test(quadri) ? 'verde' : quadri), w * 0.9));
    });
    if (si(o.soluzione)) forme.push({ ...fFormula(soluzione(tratti(buono), val, X, pi), 0, fondo + H * 0.7, m.fs, m.base), dopo: true });
    return forme;
  }
  // La parabola delle disequazioni di secondo grado come la disegna l'insegnante: solo l'asse x, gli zeri in verde
  // col valore accanto, in rosso con un + i tratti sopra l'asse, in blu con un − quelli sotto. È uno schema, non è in scala.
  function parabola(a, m) {
    const { o } = a;
    let s = a.str[0] || errore('Per la parabola manca il trinomio.'), dove = (o.dove || '').replace(/≥/, '>=').replace(/≤/, '<=');
    const rel = /^(.*?)\s*(<=|>=|≤|≥|<|>)\s*0\s*$/.exec(s);         // scritta come disequazione: "x^2-3x+2>0"
    if (rel) { s = rel[1]; dove = dove || rel[2].replace('≥', '>=').replace('≤', '<='); }
    const f = leggi(s).f, C = f(0), A = (f(1) + f(-1)) / 2 - C, B = (f(1) - f(-1)) / 2;
    if (!(Math.abs(A) > 1e-9) || Math.abs(f(3) - (9 * A + 3 * B + C)) > 1e-6 * (1 + Math.abs(f(3)))) errore('Per la parabola serve un trinomio di secondo grado.');
    const D = B * B - 4 * A * C, eps = 1e-9 * (B * B + Math.abs(4 * A * C) + 1);
    const val = D > eps ? [(-B - Math.sqrt(D)) / (2 * A), (-B + Math.sqrt(D)) / (2 * A)].sort((p, q) => p - q) : D >= -eps ? [-B / (2 * A)] : [], N = val.length;
    const H = m.fs * 0.78, w = H * 0.12, v = A > 0 ? -1 : 1;         // v: sullo schermo i rami vanno in su (−1) o in giù
    const rosso = K.colore('rosso'), blu = K.colore('blu'), verde = K.colore('verde'), tinta = q => q > 0 ? rosso : blu;
    // g(x): quanto la curva sta dalla parte dei rami, con il vertice in x = 0
    const d = N === 2 ? 1.9 * H : 0, g0 = N === 2 ? -1.9 * H : N === 1 ? 0 : 1.3 * H, alto = 4.2 * H + Math.max(0, g0);
    const k = N === 2 ? -g0 / (d * d) : 4.2 * H / (2.3 * H) ** 2, g = x => k * x * x + g0, largo = h => Math.sqrt((h - g0) / k);
    const pezzo = (x0, x1, col) => curva(fra(25, i => { const x = x0 + (x1 - x0) * i / 24; return { x, y: v * g(x) }; }), col, w * 1.3);
    const X = largo(alto), hs = Math.max(1.6 * H, g0 + H), xs = largo(hs) + 1.5 * H;   // dove stanno i segni dei rami
    const et = val.map(z => etichetta(esatto(z, false), H, w));
    const L = Math.max(xs + 1.2 * H, ...et.map(e => d + e.w + 0.8 * H)), forme = [curva([{ x: -L, y: 0 }, { x: L, y: 0 }], m.base, w)];
    if (N === 2) forme.push(pezzo(-X, -d, tinta(A)), pezzo(-d, d, tinta(-A)), pezzo(d, X, tinta(A)));
    else forme.push(pezzo(-X, X, tinta(A)));
    const zx = N === 2 ? [-d, d] : N ? [0] : [];
    zx.forEach(x => forme.push({ ...campita(arco({ x, y: 0 }, H * 0.36, 0, 2 * Math.PI, 28), verde, 1), muta: false, dopo: true }));
    // i valori dalla parte dell'arco, all'esterno degli zeri; con uno zero solo, dalla parte libera
    et.forEach((e, i) => { const y = -v * (H * (N === 2 ? 0.4 : 0.55) + (v < 0 ? e.su : e.giu)); forme.push(e.metti(N === 2 ? (i ? d + H * 0.4 : -d - H * 0.4 - e.w) : -e.w / 2, y, verde)); });
    const segno = (q, x, y, n, c) => forme.push(segnato(q > 0 ? ['+a', '+b'][n] : ['−a', '−b'][n], x, y, H * c, tinta(q), w * 1.15));
    segno(A, -xs, v * hs, 0, 1.5); segno(A, xs, v * hs, 1, 1.5);
    if (N === 2) segno(-A, 0, -v * H * 0.9, 0, 1.35);
    if (!dove || !si(o.soluzione)) return forme;
    if (!/^[<>]/.test(dove)) errore('Per la soluzione serve sapere se si cerca maggiore o minore di zero.');
    const esito = N === 2 ? [A, -A, A] : fra(N + 1, () => A), buono = fra(2 * N + 1, i => i % 2 ? dove.includes('=') : (dove[0] === '>') === (esito[i / 2] > 0));
    const sotto = v < 0 ? Math.max(0, -g0, ...et.map(e => H * 0.55 + e.su + e.giu)) : alto;
    forme.push({ ...fFormula(soluzione(tratti(buono), val, null, false), -L, sotto + H * 0.9, m.fs, m.base), dopo: true });
    return forme;
  }
  // L'intersezione come la disegna l'insegnante: verticali tratteggiate, una linea per condizione, campitura interrotta
  // sulle linee dove ci sono tutte, e sotto NO o SI colonna per colonna
  function intervalli(a, m) {
    const { o } = a, righe = a.str.map((s, i) => ({ t: condTex(s), iv: condizione(s), col: a.col[i] }));
    if (!righe.length) errore('Mancano le condizioni.');
    const val = [...new Set(righe.flatMap(r => r.iv.flatMap(i => [i.a, i.b])).filter(Number.isFinite))].sort((p, q) => p - q), N = val.length, pi = a.str.some(s => /pi|π/.test(s));
    const meta = fra(N + 1, i => !N ? 0 : i === 0 ? val[0] - 1 : i === N ? val[N - 1] + 1 : (val[i - 1] + val[i]) / 2);
    const un = /union/.test(o.esito || ''), fin = o.esito !== 'no';
    const vale = x => un ? righe.some(r => dentro(r.iv, x)) : righe.every(r => dentro(r.iv, x));

    const solo = val.some((v, j) => vale(v) && !vale(meta[j]) && !vale(meta[j + 1])), base = solo ? 4.6 : 3.5;   // un valore isolato: serve posto per NO SI NO
    let H = m.fs * 0.78, w, et, num, sx, col, L;
    for (let giro = 0; giro < 2; giro++) {
      w = H * 0.12; et = righe.map(z => etichetta(z.t, H, w)); num = val.map(v => etichetta(esatto(v, pi), H, w));
      sx = Math.max(...et.map(e => e.w)) + H * 0.9;
      const cols = fra(N + 1, i => Math.max(i && i < N ? Math.max(4.4, base) * H : base * H, ...num.slice(Math.max(0, i - 1), i + 1).map(n => n.w + H * 0.8))), stretta = Math.max(0.76, Math.min(1, (m.col * 0.98 - sx) / cols.reduce((p, q) => p + q, 0)));
      col = cols.map(q => q * stretta); L = col.reduce((p, q) => p + q, 0);
      if (sx + L <= m.col) break;
      if (!giro) H *= Math.max(0.6, m.col / (sx + L));
    }
    const capi = [sx]; col.forEach(q => capi.push(capi[capi.length - 1] + q));
    const x = i => capi[i + 1], top = (N ? Math.max(...num.map(n => n.su + n.giu)) : 0) + H * 0.55, passo = H * [0, 2.6, 2.6, 2.3, 2.05][Math.min(4, righe.length)], y = [];
    et.forEach((e, i) => y.push(i ? y[i - 1] + Math.max(passo, et[i - 1].giu + e.su + H * 0.4) : top + Math.max(H * 1.35, e.su + H * 0.3)));
    const fondo = y[y.length - 1] + H * 1.4, forme = [];
    num.forEach((n, j) => forme.push(n.metti(x(j) - n.w / 2, top - H * 0.55 - n.giu, m.base)));
    forme.push(curva([{ x: sx, y: top }, { x: sx + L, y: top }], m.base, w));
    val.forEach((v, j) => {
      const d = w * 2.6, p = w * 4.9, n = Math.max(1, Math.round((fondo - top - H * 0.3 - d) / p)), k = (fondo - top - H * 0.3 - d) / n;
      forme.push(tanti(fra(n + 1, i => [{ x: x(j), y: top + H * 0.3 + i * k }, { x: x(j), y: top + H * 0.3 + i * k + d }]), m.base, w));
    });
    righe.forEach((z, i) => {
      const ok = v => dentro(z.iv, v), c = K.colore(z.col || m.colore || 'verde'), r = H * 0.36;
      forme.push(et[i].metti(0, y[i], m.base));
      const pall = val.map((v, j) => { const s = ok(meta[j]), d = ok(meta[j + 1]), q = ok(v); return s !== d || q !== (s && d) ? (q ? 'pieno' : 'vuoto') : ''; });
      for (let j = 0; j <= N; j++) if (ok(meta[j])) {
        let k = j; while (k < N && ok(meta[k + 1]) && ok(val[k])) k++;
        const p = j ? capi[j] + (pall[j - 1] === 'vuoto' ? r : 0) : sx + H * 0.45, q = k < N ? capi[k + 1] - (pall[k] === 'vuoto' ? r : 0) : sx + L;
        forme.push(curva([{ x: p, y: y[i] }, { x: q, y: y[i] }], c, w));
        j = k;
      }
      pall.forEach((t, j) => { if (t === 'vuoto') forme.push(curva(arco({ x: x(j), y: y[i] }, r, 0, 2 * Math.PI, 28), c, w)); else if (t) forme.push({ ...campita(arco({ x: x(j), y: y[i] }, r * 1.05, 0, 2 * Math.PI, 28), c, 1), muta: false, dopo: true }); });
    });
    if (!fin) return forme;
    const buono = fra(2 * N + 1, k => vale(k % 2 ? val[(k - 1) / 2] : meta[k / 2])), giallo = K.colore(o.campitura || 'giallo');
    const fasce = [[top + H * 0.3, y[0] - H * 0.46], ...y.map((v, i) => [v + H * 0.46, i + 1 < y.length ? y[i + 1] - H * 0.46 : fondo])];
    for (let j = 0; j <= N; j++) if (buono[2 * j]) {
      const x0 = capi[j] + H * 0.5, x1 = capi[j + 1] - H * 0.5, seg = [];
      for (const [y0, y1] of fasce) for (let c = Math.ceil((x0 + y0) / H + 0.3) * H; c < x1 + y1; c += H) {   // x + y = c, tagliata sulla fascia
        const p = Math.max(x0, c - y1), q = Math.min(x1, c - y0);
        if (q - p > H * 0.3) seg.push([{ x: p, y: c - p }, { x: q, y: c - q }]);
      }
      if (seg.length) forme.push(tanti(seg, giallo, w));
    }
    const si_ = (cx, b) => { const H1 = H * 0.92, q = b ? ['S', 'I'] : ['N', 'O'], g = q.map(t => glifo(t)), s = H1 * (b ? 0.45 : 0.26), l = (g[0].w + g[1].w) * H1 + s; let p = cx - l / 2; q.forEach((t, i) => { forme.push(segnato(t, p + g[i].w * H1 / 2, fondo + H * 0.95, H1, m.base, w)); p += g[i].w * H1 + s; }); };
    for (let k = 0; k <= 2 * N; k++) {
      if (k % 2 === 0) si_((capi[k / 2] + capi[k / 2 + 1]) / 2, buono[k]);
      else if (buono[k] && !buono[k - 1] && !buono[k + 1]) si_(x((k - 1) / 2), true);   // la soluzione è un solo valore
    }
    if (si(o.soluzione)) forme.push({ ...fFormula(soluzione(tratti(buono), val, null, pi), 0, fondo + H * 1.9, m.fs, m.base), dopo: true });
    return forme;
  }

  // ─── Figure ────────────────────────────────────────────────────────────────
  // Coordinate con la y verso l'alto e un'unità qualsiasi: scala e posto vengono dopo.
  const V = (x, y) => ({ x, y }), piu = (a, b, k = 1) => V(a.x + b.x * k, a.y + b.y * k), meno = (a, b) => V(a.x - b.x, a.y - b.y);
  const lun = a => Math.hypot(a.x, a.y), dist = (a, b) => lun(meno(a, b)), dir = a => { const l = lun(a) || 1; return V(a.x / l, a.y / l); };
  const incrocia = (a, b, c, d) => {
    const r = meno(b, a), s = meno(d, c), k = r.x * s.y - r.y * s.x;
    if (Math.abs(k) < 1e-12) errore('Due rette parallele non si incontrano.');
    const q = meno(c, a); return piu(a, r, (q.x * s.y - q.y * s.x) / k);
  };
  const piede = (p, a, b) => { const r = meno(b, a), q = meno(p, a); return piu(a, r, (q.x * r.x + q.y * r.y) / (r.x * r.x + r.y * r.y || 1)); };
  const polare = (o, r, g) => V(o.x + r * Math.cos(gradi(g)), o.y + r * Math.sin(gradi(g)));
  const circoc = (a, b, c) => { const m1 = V((a.x + b.x) / 2, (a.y + b.y) / 2), m2 = V((a.x + c.x) / 2, (a.y + c.y) / 2), n = (p, q) => V(-(q.y - p.y), q.x - p.x); return incrocia(m1, piu(m1, n(a, b)), m2, piu(m2, n(a, c))); };
  const COSTR = {
    medio: ([a, b]) => V((a.x + b.x) / 2, (a.y + b.y) / 2), piede: ([p, a, b]) => piede(p, a, b), interseca: ([a, b, c, d]) => incrocia(a, b, c, d),
    baricentro: p => V(p.reduce((s, q) => s + q.x, 0) / p.length, p.reduce((s, q) => s + q.y, 0) / p.length),
    circocentro: ([a, b, c]) => circoc(a, b, c),
    incentro: ([a, b, c]) => { const x = dist(b, c), y = dist(a, c), z = dist(a, b), s = x + y + z; return V((a.x * x + b.x * y + c.x * z) / s, (a.y * x + b.y * y + c.y * z) / s); },
    ortocentro: ([a, b, c]) => incrocia(a, piede(a, b, c), b, piede(b, a, c)),
    bisettrice: ([a, o, b]) => { const u = dir(meno(a, o)), w = dir(meno(b, o)), d = piu(o, piu(u, w)); return incrocia(o, d, a, b); },   // dove taglia il lato opposto
    simmetrico: ([p, o]) => V(2 * o.x - p.x, 2 * o.y - p.y), riflesso: ([p, a, b]) => { const h = piede(p, a, b); return V(2 * h.x - p.x, 2 * h.y - p.y); },
    ruota: ([p, o], [g]) => { const a = Math.atan2(p.y - o.y, p.x - o.x) * 180 / Math.PI; return polare(o, dist(p, o), a + g); },
    polare: ([o], [r, g]) => polare(o, r, g), divide: ([a, b], [t]) => piu(a, meno(b, a), t), trasla: ([p, a, b]) => piu(p, meno(b, a)),
    tangente: ([p, o], [r, q]) => { const d = dist(p, o), a = Math.atan2(p.y - o.y, p.x - o.x) * 180 / Math.PI; if (d <= r) errore('Da un punto interno non passano tangenti.'); return polare(o, r, a + (q === 2 ? -1 : 1) * Math.acos(r / d) * 180 / Math.PI); },
  };
  const scomponi = s => s.includes('-') ? s.split('-').filter(Boolean) : s.match(/\p{L}[\d'’_]*/gu) || [];

  // Aggiunge a una scena gli elementi scritti nelle opzioni: valgono per ogni figura
  function elementi(S, o) {
    const P = S.P, pt = n => P[n.replace(/’/g, "'")] || errore(`Nella figura manca il punto ${n}.`);
    for (const [, nome, cosa, arg] of (o.punti || '').matchAll(/([\p{L}][\p{L}\d'_]*)\s*=?\s*(\p{L}*)\(((?:[^()]|\([^()]*\))*)\)/gu)) {
      const p = arg.split(arg.includes(';') ? ';' : ',').map(x => x.trim());
      if (cosa) {
        const f = COSTR[cosa.toLowerCase()] || errore(`Non so costruire «${cosa}».`);
        P[nome] = f(p.filter(x => P[x]).map(x => P[x]), p.filter(x => !P[x]).map(/^(polare|ruota)$/i.test(cosa) ? (x => /pi|π/i.test(x) ? angolo(x).g : numero(x)) : numero));
      } else P[nome] = V(numero(p[0]), numero(p[1] ?? 0));
    }
    const voci = s => elenco((s || '').includes(';') ? s : (s || '').replace(/,(?=\s*\p{Lu})/gu, ' ')), due = s => { const i = s.indexOf(':'); return i < 0 ? [s, ''] : [s.slice(0, i).trim(), s.slice(i + 1).trim()]; };
    const co = s => { const [col, op] = due(s); return { col, op: opac(op) }; };   // "rosso:0.5"
    const spezzata = (s, x) => {
      const [q, c] = due(s), n = scomponi(q); for (let i = 1; i < n.length; i++) S.segm.push({ a: pt(n[i - 1]), b: pt(n[i]), ...co(c), n: [n[i - 1], n[i]], ...x });
      if (S.libera && n.length > 3 && n[0] === n[n.length - 1]) S.contorni.push({ v: n.map(pt), n });
    };
    voci(o.linee).forEach(s => spezzata(s)); voci(o.tratteggi).forEach(s => spezzata(s, { tratti: true })); voci(o.frecce).forEach(s => spezzata(s, { freccia: true })); voci(o.rette).forEach(s => spezzata(s, { retta: true }));
    for (const s of voci(o.cerchi)) {
      const [q, c] = due(s), [n, r] = q.split(/[-,]/), O = pt(n.trim());
      const raggio = P[(r || '').trim()] ? dist(O, P[r.trim()]) : numero(r || 1); S.cerchi.push({ o: O, r: raggio, c: n.trim(), ...co(c) }); if (S.libera) S.contorni.push({ v: giroTondo(O, raggio), c: n.trim(), r: raggio });
    }
    for (const s of voci(o.archi)) { const [q, c] = due(s), n = scomponi(q), [a, O, b] = n.map(pt); S.archi.push({ a, o: O, b, ...co(c) }); }
    for (const s of voci(o.curve)) { const [q, c] = due(s); const n = q.split('~').join('-').split('-').filter(Boolean), v = liscia(n.map(pt)); S.curve.push({ v, ...co(c) }); if (S.libera && n.length > 3 && n[0] === n[n.length - 1]) S.contorni.push({ v, n }); }
    for (const s of voci(o.riempi)) {
      const [q, c] = due(s), C = q.match(/^([^-]+)-(.+)$/), n = scomponi(q);
      if (q === 'si' || K.tinta(q)) {                                // solo il colore: tutta la figura
        if (!S.contorni.length && S.libera) { const n = anello(S.segm); if (n) S.contorni.push({ v: n.map(pt), n }); }
        if (!S.contorni.length) errore('Non so quale zona colorare.');
        S.contorni.forEach(z => S.campi.push({ ...z, col: q === 'si' ? '' : q, op: opac(c) }));
        continue;
      }
      if (n.length >= 3) S.campi.push({ v: n.map(pt), ...co(c), n });
      else if (C && P[C[1]]) { const r = P[C[2]] ? dist(P[C[1]], P[C[2]]) : numero(C[2]); S.campi.push({ v: giroTondo(P[C[1]], r), ...co(c), c: C[1], r }); }
    }
    for (const s of voci(o.angoli)) { const [q, t] = due(s), [a, b, c] = scomponi(q).map(pt); S.angoli.push({ a, o: b, b: c, t }); }
    for (const s of voci(o.retti)) { const [a, b, c] = scomponi(s).map(pt); S.angoli.push({ a, o: b, b: c, retto: true }); }
    // un angolo senza i suoi lati resta per aria: quelli che mancano si tracciano
    const cè = (O, Q) => { const u = dir(meno(Q, O)), L = dist(O, Q), e = L * 1e-3; return S.segm.some(z => { const h = piede(O, z.a, z.b); if (dist(h, O) > e || (!z.retta && (h.x - z.a.x) * (z.b.x - h.x) + (h.y - z.a.y) * (z.b.y - h.y) < -e * e)) return false; return [z.a, z.b].some(q => { const d = meno(q, O); return d.x * u.x + d.y * u.y > L * 0.2 && Math.abs(d.x * u.y - d.y * u.x) < e * 5; }) || (z.retta && Math.abs((z.b.x - z.a.x) * u.y - (z.b.y - z.a.y) * u.x) < 1e-3 * dist(z.a, z.b)); }); };
    if (o.angoli || o.retti) for (const z of S.angoli.slice()) for (const Q of [z.a, z.b]) if (dist(z.o, Q) > 1e-9 && !cè(z.o, Q)) S.segm.push({ a: z.o, b: Q });
    for (const s of voci(o.etichette)) {
      const [q, t] = due(s), n = scomponi(q);
      if (n.length >= 2) S.lati.push({ a: pt(n[0]), b: pt(n[1]), t }); else S.nomi[n[0]] = t;
    }
    for (const s of voci(o.colori)) {
      const [q, c] = due(s), k = co(c), tinge = z => { z.col = k.col || z.col; z.op = k.op ?? z.op; }, C = q.match(/^([^-]+)-([\d.,]+)$/);
      if (C) { S.cerchi.filter(z => z.o === pt(C[1]) && Math.abs(z.r - numero(C[2])) < 1e-6).forEach(tinge); continue; }   // "O-2:rosso": quella circonferenza
      const n = scomponi(q), [a, b] = n.map(pt);
      if (b) { const v = n.map(pt), lati = v.map((p, i) => [p, v[(i + 1) % v.length]]); S.segm.filter(z => lati.some(([p, r]) => (z.a === p && z.b === r) || (z.a === r && z.b === p))).forEach(tinge); } else { S.colp[n[0]] = k.col; S.cerchi.filter(z => z.o === a).forEach(tinge); }
    }
    if (o.livelli) S.ordine = voci(o.livelli).map(q => {              // dal fondo in su: "ABCD O-2"
      const C = q.match(/^([^-]+)-(.+)$/), n = scomponi(q).filter(k => P[k]);
      return { n, c: n[0], r: C && P[C[1]] ? P[C[2]] ? dist(P[C[1]], P[C[2]]) : parseFloat(C[2]) : undefined };
    });
    if (o.nomi === 'no') Object.keys(P).forEach(k => { S.nomi[k] = ''; });
    else if (o.nasconde || o.nascondi) voci(o.nasconde || o.nascondi).forEach(k => { S.nomi[k] = ''; });
    return S;
  }
  const giroTondo = (o, r) => fra(61, i => polare(o, r, i * 6));
  function anello(segm) {                                           // i lati scritti uno per uno chiudono un poligono?
    const l = segm.filter(s => s.n), n = l.length ? [...l[0].n] : [];
    for (let i = 1; i < l.length; i++) { const u = n[n.length - 1], s = l.find(s => s.n.includes(u) && !s.n.includes(n[n.length - 2])); if (!s) break; const v = s.n.find(k => k !== u); n.push(v); if (v === n[0]) return n; }
    return null;
  }
  const scenaVuota = (P = {}) => ({ P, contorni: [], segm: [], cerchi: [], archi: [], curve: [], campi: [], angoli: [], lati: [], fuori: [], nomi: {}, colp: {}, punti: new Set() });
  function liscia(p) {                                              // Catmull-Rom; chiusa se il primo punto torna in fondo
    const ch = p.length > 3 && p[0] === p[p.length - 1], n = p.length - 1, q = i => ch ? p[((i % n) + n) % n] : p[lim(i, 0, n)], v = [];
    for (let i = 0; i < n; i++) for (let k = 0; k < 16; k++) {
      const t = k / 16, [a, b, c, d] = [q(i - 1), q(i), q(i + 1), q(i + 2)], f = (a, b, c, d) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
      v.push(V(f(a.x, b.x, c.x, d.x), f(a.y, b.y, c.y, d.y)));
    }
    return [...v, p[n]];
  }
  function disegna(S, m, opz = {}) {
    const tutti = [...Object.values(S.P), ...S.curve.flatMap(c => c.v), ...S.cerchi.flatMap(c => [V(c.o.x - c.r, c.o.y - c.r), V(c.o.x + c.r, c.o.y + c.r)]), ...S.segm.flatMap(s => [s.a, s.b]), ...S.campi.flatMap(c => c.v)];
    if (!tutti.length) errore('La figura è vuota.');
    const x0 = Math.min(...tutti.map(p => p.x)), x1 = Math.max(...tutti.map(p => p.x)), y0 = Math.min(...tutti.map(p => p.y)), y1 = Math.max(...tutti.map(p => p.y));
    const g = opz.grande || 1, M = m.mappa, k = M ? M.k : Math.min(m.figL * g / (x1 - x0 || 1e-9), m.figA * g / (y1 - y0 || 1e-9), m.figA * 1e6), T = M ? M.T : p => V((p.x - x0) * k, (y1 - p.y) * k);
    const w = m.tratto, forme = [], sopra = [], c = T(V((x0 + x1) / 2, (y0 + y1) / 2)), col = (s, d = m.figura) => s ? K.colore(s) : d;
    // Contorni: se il colore è quello di una zona, o bianco o nero attorno a una zona, è il colore vero
    const certa = s => s ? S.campi.length > 0 && (/^(ner|bianc)/i.test(s) || S.campi.some(f => f.col === s)) : !!m.linea, tratto = s => s ? (certa(s) ? K.pieno : K.colore)(s) : m.linea || m.figura;
    const st = { punti: [], scatole: [] };
    const segna = v => { for (let i = 1; i < v.length; i++) { const n = Math.max(1, Math.ceil(dist(v[i - 1], v[i]) / (m.fs * 0.2))); for (let j = 0; j <= n; j++) st.punti.push(piu(v[i - 1], meno(v[i], v[i - 1]), j / n)); } };
    const liv = (p, d) => S.ordine ? S.ordine.reduce((z, q, i) => (p.c !== undefined ? q.c === p.c && (q.r === undefined ? q.n.length === 1 : Math.abs(q.r - p.r) < 1e-6) : p.n && p.n.every(k => q.n.includes(k))) ? i : z, d) : d;
    const metti = (z, ...f) => forme.push(...f.map(s => ({ ...s, z })));   // z: livello dentro la figura
    S.campi.forEach(f => metti(liv(f, -1), { ...campita(f.v.map(T), f.col ? K.pieno(f.col) : m.figura, f.alpha), vera: !!f.col, ...(f.op !== undefined && { riempi: f.op, suo: true }) }));
    for (const s of S.curve) { const v = s.v.map(T); metti(99, curva(v, tratto(s.col), w * (s.sottile ? 0.6 : 1), { tratti: s.tratti, op: s.op, vera: certa(s.col) })); segna(v); }
    for (const s of S.cerchi) { const v = arco(T(s.o), s.r * k, 0, 2 * Math.PI, 72); metti(liv({ c: s.c, r: s.r }, 99), curva(v, tratto(s.col), w, { tratti: s.tratti, op: s.op, vera: certa(s.col) })); segna(v); }
    for (const s of S.archi) {
      const O = T(s.o), a = T(s.a), b = T(s.b), a0 = Math.atan2(O.y - a.y, a.x - O.x); let a1 = Math.atan2(O.y - b.y, b.x - O.x); if (a1 <= a0) a1 += 2 * Math.PI;
      const v = arco(O, dist(O, a), a0, a1, 40); metti(99, curva(v, tratto(s.col), w, { op: s.op, vera: certa(s.col) })); segna(v);
    }
    for (const s of S.segm) {
      let a = T(s.a), b = T(s.b);
      if (s.retta) { const u = dir(meno(b, a)), e = Math.max(m.fs, dist(a, b) * 0.18); [a, b] = [piu(a, u, -e), piu(b, u, e)]; }
      const x = { tratti: s.tratti, op: s.op, vera: certa(s.col) }; metti(liv(s, 99), ...(s.freccia ? freccia(a, b, tratto(s.col), w * 1.15, x) : [curva([a, b], tratto(s.col), w * (s.sottile ? 0.6 : 1), x)]));
      segna([a, b]);
    }
    const misure = [];
    for (const a of S.angoli) {
      const O = T(a.o), u = dir(meno(T(a.a), O)), v = dir(meno(T(a.b), O)), corto = Math.min(dist(O, T(a.a)), dist(O, T(a.b)));
      if (a.retto) { const r = Math.min(m.fs * 0.5, corto * 0.25); forme.push(curva([piu(O, u, r), piu(piu(O, u, r), v, r), piu(O, v, r)], m.figura, w * 0.7)); segna([piu(O, u, r), piu(piu(O, u, r), v, r), piu(O, v, r)]); continue; }
      const r = Math.min(m.fs * 1.1, corto * 0.35), a0 = Math.atan2(-u.y, u.x); let d = Math.atan2(-v.y, v.x) - a0;
      if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
      const colA = a.neutro ? m.figura : col(a.col, K.colore('giallo')), va = arco(O, r, a0, a0 + d, 20); forme.push(curva(va, colA, w * 0.8)); segna(va);
      if (a.t) misure.push({ a, O, r, a0, d, colA });
    }
    // le misure degli angoli dopo tutti gli archi: sulla bisettrice, più in là se lì coprono una linea o un'altra scritta
    for (const { a, O, r, a0, d, colA } of misure) {
      const f = tex(mate(a.t)), s = m.fs * 0.72, b = a0 + d / 2, stretto = f.h * s / CORPO / 2 / Math.max(0.15, Math.sin(Math.abs(d) / 2));
      const R0 = Math.max(stretto, r + s * 0.25) + (f.w * Math.abs(Math.cos(b)) + f.h * Math.abs(Math.sin(b))) * s / CORPO / 2;
      let meglio, minimo = Infinity;
      [0, 0.45, 0.95, 1.6, 2.4].forEach((piu_, i) => [0, 0.18, -0.18].forEach((giro, j) => {
        const bb = b + giro * d, R = R0 + piu_ * s, q = V(O.x + R * Math.cos(bb), O.y - R * Math.sin(bb)), box = scatola(f, q, s);
        const costo = i * 1.6 + (j ? 1.2 : 0) + coperti(box, st.punti, s * 0.05) * 3 + st.scatole.filter(z => vicine(box, z, s * 0.3)).length * 60;
        if (costo < minimo) { minimo = costo; meglio = { q, box }; }
      }));
      sopra.push(centrata(f, meglio.q.x, meglio.q.y, s, colA)); st.scatole.push(meglio.box);
    }
    for (const [n, p] of Object.entries(S.P)) {                     // un punto col nome in mezzo a un lato: la misura si sposta
      if ((S.nomi[n] ?? n) && !S.lati.some(l => l.a === p || l.b === p)) { const q = T(p); st.scatole.push({ x0: q.x - m.fs * 0.6, y0: q.y - m.fs * 0.6, x1: q.x + m.fs * 0.6, y1: q.y + m.fs * 0.6, prov: true }); }
    }
    const baric = v => V(v.reduce((s, p) => s + p.x, 0) / v.length, v.reduce((s, p) => s + p.y, 0) / v.length);
    for (const l of S.lati) {
      if (!l.t) continue;
      // fuori dal poligono di cui il lato fa parte; per le altre linee, lontano dal centro della figura
      const pol = S.contorni.find(z => z.n && z.v.some((p, i) => { const q = z.v[(i + 1) % z.v.length]; return (p === l.a && q === l.b) || (p === l.b && q === l.a); })), cc = pol ? T(baric(pol.v.slice(0, pol.v[0] === pol.v[pol.v.length - 1] ? -1 : undefined))) : c;
      const a = T(l.a), b = T(l.b), M = V((a.x + b.x) / 2, (a.y + b.y) / 2), u = dir(meno(b, a)), n = V(u.y, -u.x), fuori = (M.x - cc.x) * n.x + (M.y - cc.y) * n.y >= -1e-6 ? n : V(-n.x, -n.y);
      const f = tex(mate(l.t)), s = m.fs * 0.85; let meglio, minimo = Infinity;
      [fuori, V(-fuori.x, -fuori.y)].forEach((z, i) => [0.5, 0.38, 0.62, 0.27, 0.73].forEach((t, j) => [0.22, 0.6].forEach((g, h) => {   // dalla parte libera, di solito fuori
        const e = m.fs * g + (f.w * Math.abs(z.x) + f.h * Math.abs(z.y)) * s / CORPO / 2, p = piu(piu(a, meno(b, a), t), z, e), r = scatola(f, p, s);
        const costo = i * (pol ? 5 : 3) + Math.ceil(j / 2) * 2 + h * 2.5 + coperti(r, st.punti, 0) * 3 + st.scatole.filter(q => vicine(r, q, s * 0.3)).length * 60;
        if (costo < minimo) { minimo = costo; meglio = { p, r }; }
      })));
      sopra.push(centrata(f, meglio.p.x, meglio.p.y, s, col(l.col))); st.scatole.push(meglio.r);
    }
    st.scatole = st.scatole.filter(q => !q.prov);
    for (const { p, d, t, col: cc } of S.fuori) {                    // accanto a p, nella direzione d
      const f = tex(t), s = m.fs * 0.78, n = V(Math.cos(gradi(d)), -Math.sin(gradi(d))), e = m.fs * 0.2 + (f.w * Math.abs(n.x) + f.h * Math.abs(n.y)) * s / CORPO / 2, q = piu(T(p), n, e);
      sopra.push(centrata(f, q.x, q.y, s, col(cc, m.base))); st.scatole.push(scatola(f, q, s));
    }
    for (const [n, p] of Object.entries(S.P)) {
      const t = S.nomi[n] ?? n, q = T(p), colore = col(S.colp[n]);
      const usato = S.segm.filter(s => s.a === p || s.b === p).length;
      if (S.punti.has(n) || (t && !usato)) sopra.push(pallino(q, w * 1.8, colore));
      if (!t) continue;
      // i raggi che partono dal punto: i lati che finiscono lì e le linee che ci passano. Il nome va nel vuoto più largo, meglio se verso l'esterno
      const verso = z => Math.atan2(q.y - z.y, z.x - q.x) * 180 / Math.PI, raggi = [];
      for (const s of S.segm) {
        const A = T(s.a), B = T(s.b), da = dist(A, q), db = dist(B, q), h = piede(q, A, B);
        if (s.a === p || da < 1) { raggi.push(verso(B)); if (s.retta) raggi.push(verso(B) + 180); }
        else if (s.b === p || db < 1) { raggi.push(verso(A)); if (s.retta) raggi.push(verso(A) + 180); }
        else if (dist(q, h) < 1.5 && (s.retta || (h.x - A.x) * (B.x - h.x) + (h.y - A.y) * (B.y - h.y) > 0)) raggi.push(verso(A), verso(B));
      }
      const ang = [...new Set(raggi.map(a => Math.round(((a % 360) + 360) % 360)))].sort((a, b) => a - b), alCentro = dist(q, c) < m.fs * 0.5, esterno = Math.atan2(c.y - q.y, q.x - c.x) * 180 / Math.PI;
      let g0 = alCentro ? -45 : esterno, voto = -Infinity;
      ang.forEach((a, i) => {
        const b = i + 1 < ang.length ? ang[i + 1] : ang[0] + 360, mezzo = (a + b) / 2, scarto = alCentro ? 0 : Math.abs((((mezzo - esterno) % 360) + 540) % 360 - 180), k = b - a - scarto * 0.3;
        if (k > voto + 0.1) { voto = k; g0 = mezzo; }
      });
      sopra.push(posa(q, mate(t), m.fs * 0.95, m.fs * 0.2, colore, st, [0, 25, -25, 50, -50, 80, -80, 120, -120, 180].map(d => g0 + d)));
    }
    if (S.ordine) forme.sort((a, b) => (a.z ?? 99) - (b.z ?? 99));
    ancora(forme, M ? M.inv : q => V(x0 + q.x / k, y1 - q.y / k));
    return [...forme, ...sopra.map(s => ({ ...s, dopo: true, ...(s.type === 'formula' && { velo: K.fondo() }) }))];
  }
  const giro = (S, n, x) => n.forEach((a, i) => S.segm.push({ a: S.P[a], b: S.P[n[(i + 1) % n.length]], n: [a, n[(i + 1) % n.length]], ...x }));
  const nomiDa = (o, n) => { const d = o.nomi && o.nomi !== 'no' ? o.nomi.split(/[,;\s]+/) : []; return fra(n, i => d[i] || 'ABCDEFGHILMNOPQR'[i]); };
  const latiDa = (S, n, s) => { if (s) s.split(s.includes(';') ? ';' : ',').forEach((t, i) => { if (t.trim() && n[i]) S.lati.push({ a: S.P[n[i]], b: S.P[n[(i + 1) % n.length]], t: t.trim() }); }); };

  // Triangolo dai suoi dati (tre fra lati e angoli). Con un angolo retto: in basso a sinistra, coi cateti orizzontale e verticale;
  // altrimenti la base è il lato più lungo. Accetta le voci di figura (angoli, etichette, punti…): aggiungerle non lo gira.
  function triangolo(a, m) {
    const { o } = a, d = {}, tre = ['A', 'B', 'C'], opp = { A: 'a', B: 'b', C: 'c' };
    for (const [, k, v] of (a.testo || '').matchAll(/(?:^|\s)([abcABC])\s*=\s*(\d+(?:[.,]\d+)?)/g)) d[k] = parseFloat(v.replace(',', '.'));
    const N = nomiDa({ nomi: o.nomi }, 3).map((n, i) => n || tre[i]), nome = q => N[tre.indexOf(q)];
    const lati = o.lati !== undefined ? o.lati.split(o.lati.includes(';') ? ';' : ',').map(t => t.trim()) : ['a', 'b', 'c'].map(k => d[k] ? String(d[k]) : '');
    const { l, g } = K.risolviTriangolo(d), retto = tre.find(k => Math.abs(g[k] - 90) < 0.05);
    let sx, dx, su;
    if (retto) { const [p, q] = tre.filter(k => k !== retto); [dx, su] = l[opp[q]] >= l[opp[p]] ? [p, q] : [q, p]; sx = retto; }   // il cateto lungo in orizzontale
    else { su = tre.reduce((p, k) => l[opp[k]] > l[opp[p]] + 1e-9 ? k : p, 'C'); [sx, dx] = tre.filter(k => k !== su); }
    const S = scenaVuota(), P = S.P, base = l[opp[su]], fianco = l[opp[dx]], X = { [sx]: V(0, 0), [dx]: V(base, 0), [su]: V(fianco * Math.cos(gradi(g[sx])), fianco * Math.sin(gradi(g[sx]))) };
    tre.forEach(q => { P[nome(q)] = X[q]; });
    const giro_ = [sx, dx, su].map(nome); giro(S, giro_); S.contorni.push({ v: giro_.map(k => P[k]), n: giro_ });
    for (const q of tre) {
      const [r, s] = tre.filter(z => z !== q).map(z => X[z]);
      if (q === retto) S.angoli.push({ a: r, o: X[q], b: s, retto: true });
      else if (d[q] && Math.abs(d[q] - g[q]) < 0.5) S.angoli.push({ a: r, o: X[q], b: s, t: `${String(Math.round(g[q] * 10) / 10)}°`, neutro: true });   // angolo dato: arco e misura
    }
    tre.forEach((q, i) => { const [r, s] = tre.filter(z => z !== q).map(z => X[z]); if (lati[i]) S.lati.push({ a: r, b: s, t: lati[i] }); });
    const voce = (...k) => k.map(z => o[z]).find(z => z !== undefined) || '', vertici = v => tre.filter((q, i) => v.split(/[,;\s]+/).includes(N[i]) || /^tutt/.test(v));
    for (const [v, f, colore, let_] of [[voce('altezze', 'altezza'), (q, r, s) => piede(q, r, s), 'giallo', 'H'], [voce('mediane', 'mediana'), (q, r, s) => COSTR.medio([r, s]), 'verde', 'M'], [voce('bisettrici', 'bisettrice'), (q, r, s) => COSTR.bisettrice([r, q, s]), 'viola', 'K']]) {
      const vv = vertici(v);
      for (const q of vv) {
        const [r, s] = tre.filter(z => z !== q).map(z => X[z]), Hp = f(X[q], r, s), suUnVertice = dist(Hp, r) < 1e-9 * base || dist(Hp, s) < 1e-9 * base;
        const H = suUnVertice ? (dist(Hp, r) < dist(Hp, s) ? r : s) : Hp;
        S.segm.push({ a: X[q], b: H, col: colore });
        if (suUnVertice) continue;
        let k = vv.length > 1 ? `${let_}_${nome(q)}` : let_; while (P[k]) k += "'";
        P[k] = H; S.colp[k] = colore; if (vv.length > 1) S.nomi[k] = `${let_}_{${nome(q)}}`;
        if (let_ === 'H') S.angoli.push({ a: X[q], o: H, b: dist(r, H) > dist(s, H) ? r : s, retto: true });
      }
    }
    if (si(o.inscritta)) { const I = COSTR.incentro([X.A, X.B, X.C]); S.cerchi.push({ o: I, r: dist(I, piede(I, X.A, X.B)), col: 'blu' }); }
    if (si(o.circoscritta)) { const O = circoc(X.A, X.B, X.C); S.cerchi.push({ o: O, r: dist(O, X.A), col: 'blu' }); }
    return disegna(elementi(S, { ...o, nomi: o.nomi === 'no' ? 'no' : '' }), m);
  }
  function figura(a, m) { return disegna(elementi({ ...scenaVuota(), libera: true }, a.o), m, { grande: 1.1 }); }
  function poligono(a, m) {
    const { o } = a, n = lim(Math.round(numero(o.n || o.lati || 5)), 3, 20), N = nomiDa(o, n), S = scenaVuota(), O = V(0, 0);
    N.forEach((k, i) => { S.P[k] = polare(O, 1, -90 - 180 / n + 360 * i / n); });
    giro(S, N); S.contorni.push({ v: N.map(k => S.P[k]), n: N });
    if (n > 8 && !o.nomi) N.forEach(k => { S.nomi[k] = ''; });
    if (o.lato) S.lati.push({ a: S.P[N[0]], b: S.P[N[1]], t: o.lato });
    const centro = () => { if (!S.P.O) { S.P.O = O; S.punti.add('O'); } };
    if (si(o.circoscritta)) { centro(); S.cerchi.push({ o: O, r: 1, col: 'blu' }); }
    if (si(o.inscritta)) { centro(); S.cerchi.push({ o: O, r: Math.cos(Math.PI / n), col: 'blu' }); }
    if (o.apotema) { centro(); const H = COSTR.medio([S.P[N[0]], S.P[N[1]]]); S.segm.push({ a: O, b: H, tratti: true }); S.lati.push({ a: O, b: H, t: o.apotema === 'si' ? 'a' : o.apotema }); S.angoli.push({ a: O, o: H, b: S.P[N[1]], retto: true }); }
    return disegna(elementi(S, { ...o, nomi: o.nomi === 'no' ? 'no' : '' }), m);
  }
  function quadrilatero(tipo) {
    return (a, m) => {
      const { o } = a, N = nomiDa(o, 4), S = scenaVuota(), n = (k, d) => o[k] !== undefined ? numero(o[k]) : d;
      let v;
      if (tipo === 'quadrato') { const l = 1; v = [[0, 0], [l, 0], [l, l], [0, l]]; }
      else if (tipo === 'rettangolo') { const b = n('base', 5), h = n('altezza', 3); v = [[0, 0], [b, 0], [b, h], [0, h]]; }
      else if (tipo === 'rombo') { const d1 = n('d1', 6), d2 = n('d2', 4); v = [[-d1 / 2, 0], [0, -d2 / 2], [d1 / 2, 0], [0, d2 / 2]]; }
      else if (tipo === 'parallelogramma') { const b = n('base', 6), l = n('lato', 3.5), g = gradi(n('angolo', 60)); v = [[0, 0], [b, 0], [b + l * Math.cos(g), l * Math.sin(g)], [l * Math.cos(g), l * Math.sin(g)]]; }
      else {
        const [B, b] = (o.basi || '7,4').split(/[,;]/).map(numero), h = n('altezza', 3), t = o.tipo || a.parole.join(' ');
        const s = /rett/.test(t) ? 0 : /scal/.test(t) ? (B - b) * 0.28 : (B - b) / 2; v = [[0, 0], [B, 0], [s + b, h], [s, h]];
      }
      N.forEach((k, i) => { S.P[k] = V(...v[i]); });
      giro(S, N); latiDa(S, N, o.lati); S.contorni.push({ v: N.map(k => S.P[k]), n: N });
      if (tipo === 'quadrato' && o.lato) S.lati.push({ a: S.P[N[0]], b: S.P[N[1]], t: o.lato });
      const d = si(o.diagonali) || tipo === 'rombo' && o.diagonali !== 'no';
      if (d) [[0, 2], [1, 3]].forEach(([i, j]) => S.segm.push({ a: S.P[N[i]], b: S.P[N[j]], tratti: true }));
      if (o.h) {                                                     // altezza da mostrare, con la sua etichetta
        const p = S.P[N[3]], H = piede(p, S.P[N[0]], S.P[N[1]]); if (dist(H, S.P[N[0]]) > 1e-6) { S.P.H = H; S.angoli.push({ a: p, o: H, b: S.P[N[1]], retto: true }); S.segm.push({ a: p, b: H, tratti: true }); }
        S.lati.push({ a: p, b: H, t: o.h === 'si' ? 'h' : o.h });
      }
      if (/quadrato|rettangolo/.test(tipo)) S.angoli.push({ a: S.P[N[1]], o: S.P[N[0]], b: S.P[N[3]], retto: true });
      return disegna(elementi(S, { ...o, nomi: o.nomi === 'no' ? 'no' : '' }), m);
    };
  }
  function circonferenza(a, m) {
    const { o } = a, O = V(0, 0), c = o.centro || 'O', S = scenaVuota({ [c]: O });
    S.punti.add(c); S.cerchi.push({ o: O, r: 1, c }); S.contorni.push({ v: giroTondo(O, 1), c, r: 1 });
    for (const [, n, g] of (o.su || '').matchAll(/([\p{L}][\d']*)\s*[:=(]\s*(-?(?:\d+(?:\.\d+)?)?\*?(?:pi|π)?(?:\/\d+)?)/gu)) { S.P[n] = polare(O, 1, angolo(g).g); S.punti.add(n); }
    if (o.raggio) { const g = S.P.A && !si(o.diametro) ? null : 35, p = g === null ? S.P.A : polare(O, 1, g); S.segm.push({ a: O, b: p }); S.lati.push({ a: O, b: p, t: o.raggio === 'si' ? 'r' : o.raggio }); }
    if (o.diametro) { const d = [polare(O, 1, 180), polare(O, 1, 0)]; S.segm.push({ a: d[0], b: d[1] }); if (o.diametro !== 'si') S.lati.push({ a: d[0], b: O, t: o.diametro }); }
    for (const s of elenco(o.tangenti)) { const p = S.P[s] || errore(`Nella figura manca il punto ${s}.`), t = V(-p.y, p.x); S.segm.push({ a: piu(p, t, -0.9), b: piu(p, t, 0.9), col: 'giallo' }); }
    for (const s of elenco(o.settori || o.settore)) {
      const [q, col, op] = s.split(':'), [p, z] = scomponi(q).map(k => S.P[k] || errore(`Nella figura manca il punto ${k}.`)), a0 = Math.atan2(p.y, p.x); let a1 = Math.atan2(z.y, z.x); if (a1 <= a0) a1 += 2 * Math.PI;
      S.campi.push({ v: [O, ...fra(41, i => V(Math.cos(a0 + (a1 - a0) * i / 40), Math.sin(a0 + (a1 - a0) * i / 40)))], col, op: opac(op) }); S.segm.push({ a: O, b: p }, { a: O, b: z });
    }
    return disegna(elementi(S, o), m, { grande: 1.05 });
  }
  function goniometrica(a, m) {
    const { o } = a, S = scenaVuota(), O = V(0, 0), A = o.angolo !== undefined ? angolo(o.angolo) : null, g = A && A.g, rr = gradi(g || 0);
    const gruppo = o.angoli || (o.passo ? 'passo' : ''), dati = /notevol/.test(gruppo) ? [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330].map(g => ({ g }))
      : gruppo === 'passo' ? (p => p >= 5 ? fra(Math.round(360 / p), i => ({ g: i * p })) : errore('Il passo fra gli angoli è troppo piccolo.'))(angolo(o.passo).g) : elenco(gruppo.replace(/,/g, ' ')).map(angolo);
    const rad = o.radianti !== undefined ? si(o.radianti) : !!(A && A.rad) || dati.length > 0, fitti = dati.length > 12;
    S.P.O = O; S.cerchi.push({ o: O, r: 1, c: 'O' }); S.contorni.push({ v: giroTondo(O, 1), c: 'O', r: 1 });
    S.segm.push({ a: V(-1.3, 0), b: V(1.4, 0), freccia: true, col: 'grigio', sottile: true }, { a: V(0, -1.2), b: V(0, 1.35), freccia: true, col: 'grigio', sottile: true });
    if (dati.length) S.nomi.O = '';
    for (const d of dati) {                                          // raggio e misura, fuori dalla circonferenza
      const x = ((d.g % 360) + 360) % 360, asse = Math.abs(x % 90) < 1e-6 || Math.abs(x % 90 - 90) < 1e-6, suo = g !== null && Math.abs(((g - d.g) % 360 + 360) % 360) < 1e-6;
      if (!asse && o.raggi !== 'no') S.segm.push({ a: O, b: polare(O, 1, d.g), sottile: true });
      const v = asse ? d.g + (x === 180 || x === 270 ? -9 : 9) : d.g;   // sugli assi la misura si scosta dalla freccia
      S.fuori.push({ p: polare(O, fitti && Math.abs(x % 90 - 45) < 1e-6 ? 1.04 : 1, v), d: v, t: angTex(d.g, rad), col: suo ? 'giallo' : '' });
    }
    const out = [];
    if (g !== null) {
      const P = polare(O, 1, g), H = V(P.x, 0), u = esatto(Math.cos(rr)), v = esatto(Math.sin(rr)), nome = angTex(g, rad), arg = g < 0 ? `\\left(${nome}\\right)` : nome, valori = dati.length ? si(o.valori) : o.valori !== 'no';
      S.P.P = P; S.punti.add('P'); S.segm.push({ a: O, b: P, col: dati.length ? 'giallo' : '' });
      if (dati.length) S.nomi.P = '';
      if (Math.abs(P.x * P.y) > 1e-6 && valori) { S.segm.push({ a: H, b: P, col: 'rosso' }, { a: O, b: H, col: 'blu' }); }
      if (valori) out.push([`\\sin ${arg}=${v}`, 'rosso'], [`\\cos ${arg}=${u}`, 'blu']);
      const k = 0.26, n = Math.max(6, Math.round(Math.abs(g) / 6));
      S.curve.push({ v: fra(n + 1, i => polare(O, k, g * i / n)), col: 'giallo', sottile: true });
      if (!dati.length && Math.abs(g) > 1e-6) {                        // la misura sta nell'angolo, ma non sopra gli assi
        const G = Math.abs(g), d = Math.sign(g) * (G > 130 && G < 230 ? 50 : G >= 300 && G <= 360 ? 135 : G < 45 ? G * 0.54 : G / 2);
        S.fuori.push({ p: polare(O, k * (G < 40 ? Math.min(70 / G, 2.35) : G < 60 ? 1.15 : 1), d), d, t: nome, col: 'giallo' });
      }
      if (si(o.tangente) && Math.abs(P.x) > 1e-3) { const t = Math.tan(rr), T_ = V(1, t); if (Math.abs(t) < 3) { S.P.T = T_; S.segm.push({ a: V(1, 0), b: T_, col: 'verde' }, { a: P.x > 0 ? P : O, b: T_, tratti: true }); } out.push([`\\tan ${arg}=${esatto(t)}`, 'verde']); }
    }
    const forme = disegna(elementi(S, { ...o, angoli: '' }), m, { grande: fitti ? 1.75 : dati.length ? 1.5 : 1.25 }), q = K.riquadro(forme), c = m.fs * 0.95;   // i valori in colonna, accanto
    let y = q.y0 + m.fs * 0.6;
    for (const [t, col] of out) { const f = tex(t); forme.push({ ...fFormula(f, q.x1 + m.fs * 0.8, y, c, K.colore(col)), dopo: true }); y += f.h * c / CORPO + m.fs * 0.5; }
    return forme;
  }

  // Solidi in assonometria: uno spigolo è nascosto se tutte le facce che lo toccano guardano indietro
  function solido(a, m) {
    const { o } = a, tipo = a.parole[0] || 'cubo', S = scenaVuota(), n = (k, d) => { try { return o[k] !== undefined ? numero(o[k]) : d; } catch (e) { return d; } };
    const et = (k, d) => o[k] === undefined ? '' : o[k] === 'si' ? d : o[k], pr = (x, y, z) => V(x + z * 0.42, y + z * 0.3), piatto = 0.3;
    const riga = (p, q, x) => S.segm.push({ a: p, b: q, ...x }), O = V(0, 0);
    if (/cilindr|con[oi]|tronco|sfer/.test(tipo)) {
      const ell = (c, r, dietro, r2 = r * piatto) => { const f = (a0, a1) => fra(41, i => { const t = gradi(a0 + (a1 - a0) * i / 40); return V(c.x + r * Math.cos(t), c.y + r2 * Math.sin(t)); }); S.curve.push({ v: f(180, 360) }, { v: f(0, 180), tratti: dietro, sottile: dietro }); };
      const r = n('r', 1.2), h = n('h', 2.6), k = lim(2.4 / h, 0.2, 3) * 1, hh = h * k, rr = lim(r * k, 0.5, 2.6);
      if (/sfer/.test(tipo)) { S.cerchi.push({ o: O, r: 1 }); S.contorni.push({ v: giroTondo(O, 1) }); ell(O, 1, true); S.P.O = O; S.punti.add('O'); const q = V(1, 0); riga(O, q, { tratti: true }); S.lati.push({ a: O, b: q, t: et('r', 'r') }); }
      else {
        const r2 = /cilindr/.test(tipo) ? rr : /tronco/.test(tipo) ? rr * 0.55 : 0, su = V(0, hh);
        ell(O, rr, true); if (r2) ell(su, r2, false);
        const s = piatto * (rr - r2) / hh, cx = Math.sqrt(1 - Math.min(0.9, s) ** 2);           // dove il contorno tocca l'ellisse
        const g0 = Math.asin(s) * 180 / Math.PI, ar = (a0, a1, r, y) => fra(41, i => { const t = gradi(a0 + (a1 - a0) * i / 40); return V(r * Math.cos(t), y + r * piatto * Math.sin(t)); });
        S.contorni.push({ v: [...ar(180 - g0, 360 + g0, rr, 0), ...(r2 ? ar(g0, 180 - g0, r2, hh) : [su])] });
        for (const d of [-1, 1]) riga(V(d * rr * cx, rr * piatto * s), V(d * r2 * cx, hh + r2 * piatto * s));
        riga(O, su, { tratti: true, sottile: true }); riga(O, V(rr, 0), { tratti: true, sottile: true });
        S.lati.push({ a: su, b: O, t: et('h', 'h') }, { a: O, b: V(rr, 0), t: et('r', 'r') }); if (o.apotema || o.a) S.lati.push({ a: V(rr * cx, 0), b: V(r2, hh), t: et(o.apotema ? 'apotema' : 'a', 'a') });
      }
      return disegna(elementi(S, o), m);
    }
    const T = [], F = [];                                            // vertici e facce
    if (/cub|parallelep/.test(tipo)) {
      const cubo = /cub/.test(tipo), x = cubo ? 2 : n('a', 4), z = cubo ? 2 : n('b', 2.5), y = cubo ? 2 : n('c', 2.5);
      T.push([0, 0, 0], [x, 0, 0], [x, 0, z], [0, 0, z], [0, y, 0], [x, y, 0], [x, y, z], [0, y, z]);
      F.push([0, 1, 5, 4], [1, 2, 6, 5], [4, 5, 6, 7], [3, 2, 1, 0], [2, 3, 7, 6], [3, 0, 4, 7]);
    } else {
      const N = lim(Math.round(n('n', /piramid/.test(tipo) ? 4 : 3)), 3, 10), h = n('h', 2.8), gira = N === 4 ? 45 : N === 3 ? 100 : 90 / N + 8, base = fra(N, i => { const t = gradi(gira + 360 * i / N); return [1.5 * Math.cos(t), 1.5 * Math.sin(t)]; });
      base.forEach(([x, z]) => T.push([x, 0, z]));
      if (/piramid|tetra/.test(tipo)) { T.push([0, h, 0]); F.push(fra(N, i => N - 1 - i)); fra(N, i => F.push([i, (i + 1) % N, N])); }
      else { base.forEach(([x, z]) => T.push([x, h, z])); F.push(fra(N, i => N - 1 - i), fra(N, i => N + i)); fra(N, i => F.push([i, (i + 1) % N, N + (i + 1) % N, N + i])); }
    }
    const N = nomiDa(o, T.length), p = T.map(t => pr(...t)), lati = new Map();
    for (const f of F) {
      const ar = f.reduce((s, i, k) => { const q = p[f[(k + 1) % f.length]]; return s + p[i].x * q.y - q.x * p[i].y; }, 0), davanti = ar > 0;
      if (davanti) S.contorni.push({ v: f.map(i => p[i]) });
      f.forEach((i, k) => { const j = f[(k + 1) % f.length], c = [i, j].sort((u, v) => u - v).join(); lati.set(c, lati.get(c) || davanti); });
    }
    T.forEach((_, i) => { S.P[N[i]] = p[i]; if (!o.nomi || o.nomi === 'no') S.nomi[N[i]] = ''; });
    if (/piramid|tetra/.test(tipo)) {
      const c = COSTR.baricentro(p.slice(0, -1)), v = p[p.length - 1];
      if (o.nomi && o.nomi !== 'no') { const k = N[N.length - 1]; if (!o.nomi.split(/[,;\s]+/)[N.length - 1]) { delete S.P[k]; S.P.V = v; } }
      if (o.h !== undefined || o.altezza !== undefined) { S.P.H = c; riga(v, c, { tratti: true, sottile: true }); S.lati.push({ a: v, b: c, t: et(o.altezza !== undefined ? 'altezza' : 'h', 'h') }); }
    }
    for (const [c, vis] of lati) { const [i, j] = c.split(',').map(Number); riga(p[i], p[j], vis ? {} : { tratti: true, sottile: true }); }
    if (/cub|parallelep/.test(tipo)) { const L = [[0, 1], [1, 2], [2, 6]]; (o.lati || o.lato || '').split(/[,;]/).forEach((t, i) => { if (t.trim() && L[i]) S.lati.push({ a: p[L[i][0]], b: p[L[i][1]], t: t.trim() }); }); if (si(o.diagonale)) { riga(p[0], p[6], { col: 'rosso' }); if (o.diagonale !== 'si') S.lati.push({ a: p[0], b: p[6], t: o.diagonale, col: 'rosso' }); } }
    else if (o.lato) S.lati.push({ a: p[0], b: p[1], t: o.lato });
    return disegna(elementi(S, { ...o, nomi: '' }), m, { grande: 1.05 });
  }

  // ─── Forze e vettori ───────────────────────────────────────────────────────
  const vett = n => { const [, a, b] = n.match(/^(\\?[a-zA-Z]+?|\p{L})[_]?(.*)$/u) || [, n, '']; const l = /^\\/.test(n) ? n : a; return `\\vec{${l}}${b && !/^\\/.test(n) ? `_{${b}}` : ''}`; };
  const COLF = { P: 'rosso', N: 'verde', F: 'blu', A: 'giallo', T: 'viola', R: 'arancione' };
  const colf = n => COLF[n[0]] || 'blu';
  const VERSI = { su: 90, alto: 90, 'giù': 270, giu: 270, basso: 270, destra: 0, dx: 0, sinistra: 180, sx: 180 };
  function frecce(forme, st, C, elencoF, m, unita) {
    for (const f of elencoF) {
      const b = V(f.da.x + f.l * unita * Math.cos(gradi(f.g)), f.da.y - f.l * unita * Math.sin(gradi(f.g))), c = K.colore(f.col || colf(f.n));
      forme.push(...freccia(f.da, b, c, m.tratto * 1.2, f.tratti ? { tratti: true } : {}));
      for (let i = 0; i <= 20; i++) st.punti.push(piu(f.da, meno(b, f.da), i / 20));
      f.b = b; f.c = c;
    }
    for (const f of elencoF) forme.push(posa(f.b, f.t || vett(f.n), m.fs * 0.85, m.fs * 0.2, f.c, st, [0, 40, -40, 80, -80, 120, -120].map(d => f.g + d)));
  }
  const tratteggioTerra = (x0, x1, y, m) => [curva([V(x0, y), V(x1, y)], m.base, m.tratto, { fisso: true }), tanti(fra(Math.floor((x1 - x0) / (m.fs * 0.5)), i => [V(x0 + (i + 0.6) * m.fs * 0.5, y), V(x0 + (i + 0.1) * m.fs * 0.5, y + m.fs * 0.4)]), m.base, m.tratto * 0.5, { fisso: true })];
  function inclinato(a, m) {
    const { o } = a, g = lim(numero(o.angolo || 30), 5, 75), t = gradi(g), L = Math.min(m.figL * 0.95 / Math.cos(t), m.figA * 1.05 / Math.sin(t), m.figL * 1.05), b = L * Math.cos(t), h = L * Math.sin(t);
    const forme = [curva([V(0, 0), V(b, 0), V(0, -h), V(0, 0)], m.base, m.tratto)], st = { punti: [], scatole: [] };   // scende verso destra
    for (const [p, q] of [[V(0, 0), V(b, 0)], [V(b, 0), V(0, -h)], [V(0, -h), V(0, 0)]]) for (let i = 0; i <= 50; i++) st.punti.push(piu(p, meno(q, p), i / 50));
    const giu = V(Math.cos(t), Math.sin(t)), nor = V(Math.sin(t), -Math.cos(t)), l = Math.min(L * 0.17, m.fs * 2.4), c0 = piu(V(0, -h), giu, L * 0.46), C = piu(c0, nor, l * 0.35);
    const q = [piu(c0, giu, -l / 2), piu(c0, giu, l / 2)], cas = [...q, piu(q[1], nor, l * 0.7), piu(q[0], nor, l * 0.7), q[0]];
    forme.push(curva(cas, m.figura, m.tratto));
    const r = Math.min(L * 0.2, m.fs * 2), ar = arco(V(b, 0), r, Math.PI - t, Math.PI, 16); forme.push(curva(ar, K.colore('giallo'), m.tratto * 0.8)); st.punti.push(...ar);
    forme.push(...accanto(V(b - r * Math.cos(t / 2), -r * Math.sin(t / 2)), V(-Math.cos(t / 2), -Math.sin(t / 2)), mate(o.nome || `${numTex(g)}°`), m.fs * 0.8, m.fs * 0.15, K.colore('giallo')));
    const s = Math.sin(t), c = Math.cos(t), D = { P: [270, 1], Px: [-g, s], Py: [270 - g, c], N: [90 - g, c], A: [180 - g, s * 0.8], Fa: [180 - g, s * 0.8], T: [180 - g, s], F: [180 - g, s * 1.2] };
    const F = (o.forze || 'P,N').split(/[,;\s]+/).filter(Boolean).map(n => {
      const k = n.replace(/_|\/\/|⟂/g, '').replace(/^P(par|par\w*)$/i, 'Px').replace(/^P(per\w*)$/i, 'Py'), [gg, ll] = D[k] || D[k[0]] || errore(`Non conosco la forza ${n}.`);
      return { n: k, g: gg, l: ll, da: C, tratti: /^P[xy]$/.test(k) };
    });
    frecce(forme, st, C, F, m, Math.min(m.figA * 0.48, L * 0.5));
    return forme;
  }
  function leggiForze(s) {
    return elenco((s || '').replace(/,(?=\s*\S+:)/g, ' ')).map(z => {
      const [n, v, l] = z.split(':').map(x => x.trim()), g = VERSI[(v || 'destra').toLowerCase()] ?? numero(v || 0);
      return { n, g, l: l ? Math.abs(numero(l.replace(/[a-z ]+$/i, '') || 1)) : 1, misura: l };
    });
  }
  function corpo(a, m) {
    const { o } = a, F = leggiForze(o.forze), st = { punti: [], scatole: [] }, forme = [], l = m.fs * 1.5, mx = Math.max(0.1, ...F.map(f => f.l)), su = o.su || a.parole.join(' ');
    const q = [V(-l / 2, -l / 2), V(l / 2, -l / 2), V(l / 2, l / 2), V(-l / 2, l / 2), V(-l / 2, -l / 2)];
    if (/punto/.test(su)) forme.push(pallino(V(0, 0), m.fs * 0.2, m.figura)); else forme.push(curva(q, m.figura, m.tratto));
    for (let i = 1; i < 5; i++) for (let j = 0; j <= 10; j++) st.punti.push(piu(q[i - 1], meno(q[i], q[i - 1]), j / 10));
    if (/pian|terra|tavol/.test(su) || o.su === 'si') forme.push(...tratteggioTerra(-m.figL * 0.4, m.figL * 0.4, l / 2, m));
    if (/appes|fun|soffitt/.test(su)) { const y = -m.figA * 0.55; forme.push(curva([V(0, -l / 2), V(0, y)], m.base, m.tratto * 0.7), ...tratteggioTerra(-l, l, y, m).map(f => ({ ...f, v: f.v.map(p => ({ ...p, y: 2 * y - p.y })) }))); }
    if (o.massa) forme.push(centrata(tex(mate(o.massa)), 0, 0, m.fs * 0.65, m.base));
    F.forEach(f => { f.da = /punto/.test(su) || o.massa === undefined ? V(0, 0) : V(l / 2 * Math.sign(Math.round(Math.cos(gradi(f.g)) * 9)), -l / 2 * Math.sign(Math.round(Math.sin(gradi(f.g)) * 9))); });
    frecce(forme, st, V(0, 0), F, m, Math.min(m.figA * 0.55, m.figL * 0.42) / mx);
    if (/risult/.test(Object.keys(o).join(' ') + a.parole.join(' '))) {
      const R = F.reduce((s, f) => piu(s, V(f.l * Math.cos(gradi(f.g)), f.l * Math.sin(gradi(f.g)))), V(0, 0));
      if (lun(R) > 1e-6 * mx) frecce(forme, st, V(0, 0), [{ n: 'R', g: Math.atan2(R.y, R.x) * 180 / Math.PI, l: lun(R), da: V(0, 0), col: 'arancione' }], m, Math.min(m.figA * 0.55, m.figL * 0.42) / mx);
    }
    return forme;
  }
  function vettori(a, m) {
    const v = punti(a.str.join(' ') + ' ' + (a.o.punti || '')).map((p, i) => ({ n: p.nome || 'uvwz'[i], p: V(numero(p.c[0]), numero(p.c[1] ?? 0)) })), fa = a.parole.join(' ') + ' ' + (a.o.fa || '');
    if (!v.length) errore('Mancano i vettori.');
    const S = scenaVuota(), O = V(0, 0), col = ['blu', 'giallo', 'verde', 'viola'], et = (a0, b, t, c) => S.lati.push({ a: a0, b, t, col: c });
    v.forEach((z, i) => { S.segm.push({ a: O, b: z.p, freccia: true, col: col[i % 4] }); et(O, z.p, `\\vec{${z.n}}`, col[i % 4]); });
    if (v.length > 1 && /somm/.test(fa)) {
      const s = v.reduce((p, z) => piu(p, z.p), O);
      if (v.length === 2) S.segm.push({ a: v[0].p, b: s, tratti: true, sottile: true, col: 'grigio' }, { a: v[1].p, b: s, tratti: true, sottile: true, col: 'grigio' });
      else v.reduce((p, z, i) => { const q = piu(p, z.p); if (i) S.segm.push({ a: p, b: q, tratti: true, freccia: true, col: col[i % 4] }); return q; }, O);
      S.segm.push({ a: O, b: s, freccia: true, col: 'rosso' }); et(O, s, v.map(z => `\\vec{${z.n}}`).join('+'), 'rosso');
    }
    if (v.length > 1 && /differ|sottr/.test(fa)) { S.segm.push({ a: v[1].p, b: v[0].p, freccia: true, col: 'rosso' }); et(v[1].p, v[0].p, `\\vec{${v[0].n}}-\\vec{${v[1].n}}`, 'rosso'); }
    if (/compon/.test(fa)) v.forEach((z, i) => { const c = col[i % 4], X = V(z.p.x, 0), Y = V(0, z.p.y); S.segm.push({ a: O, b: X, freccia: true, col: c, tratti: true }, { a: O, b: Y, freccia: true, col: c, tratti: true }, { a: z.p, b: X, tratti: true, sottile: true, col: 'grigio' }, { a: z.p, b: Y, tratti: true, sottile: true, col: 'grigio' }); et(O, X, `\\vec{${z.n}}_x`, c); et(O, Y, `\\vec{${z.n}}_y`, c); });
    return disegna(S, m);
  }

  // ─── Insiemi, barre, torta ─────────────────────────────────────────────────
  function insiemi(a, m) {
    const v = a.str.map((s, i) => { const k = s.indexOf(':'); return { n: (k < 0 ? s : s.slice(0, k)).trim() || 'ABC'[i], e: k < 0 ? [] : s.slice(k + 1).split(/[,;]/).map(x => x.trim()).filter(Boolean) }; }).slice(0, 3);
    if (!v.length) errore('Mancano gli insiemi.');
    const R = Math.min(m.figL * 0.27, m.figA * (v.length === 3 ? 0.34 : 0.48)), C = v.length === 1 ? [V(0, 0)] : v.length === 2 ? [V(-R * 0.6, 0), V(R * 0.6, 0)] : [V(-R * 0.6, 0), V(R * 0.6, 0), V(0, R * 1.04)];
    const col = ['blu', 'giallo', 'verde'].map(K.colore), forme = [], in_ = (p, i) => dist(p, C[i]) <= R + 1e-6, che = (a.o.evidenzia || a.parole.join(' ') || '').toLowerCase();
    if (che && v.length > 1) {                                        // la zona si campisce a righe sottili: va bene per qualunque forma
      const dentroZ = p => { const q = C.map((_, i) => in_(p, i)); return /interse/.test(che) ? q.every(Boolean) : /union/.test(che) ? q.some(Boolean) : /simmetr/.test(che) ? q.filter(Boolean).length === 1 : /b\s*[-\\]\s*a/.test(che) ? q[1] && !q[0] : /differ|a\s*[-\\]\s*b/.test(che) ? q[0] && !q[1] : false; };
      const righe = [], d = R * 0.085;
      for (let k = -4 * R; k < 4 * R; k += d) {                      // a 45 gradi
        let da = null;
        for (let x = -2 * R; x <= 2 * R; x += R * 0.01) { const p = V(x, k - x); if (dentroZ(p)) da = da || p; else if (da) { righe.push([da, V(x - R * 0.01, k - x + R * 0.01)]); da = null; } }
      }
      if (righe.length) forme.push(tanti(righe, K.colore('rosso'), m.tratto * 0.5, { muta: true }));
    }
    C.forEach((c, i) => forme.push(curva(arco(c, R, 0, 2 * Math.PI, 72), col[i], m.tratto)));
    v.forEach((z, i) => { const g = gradi(v.length === 1 ? 90 : [135, 45, 270][i]); forme.push(...accanto(V(C[i].x + R * Math.cos(g), C[i].y - R * Math.sin(g)), V(Math.cos(g), -Math.sin(g)), mate(z.n), m.fs, m.fs * 0.1, col[i])); });
    const zone = new Map();
    v.forEach(z => z.e.forEach(e => { const k = v.map(q => q.e.includes(e) ? 1 : 0).join(''); zone.set(k, (zone.get(k) || new Set()).add(e)); }));
    for (const [k, s] of zone) {
      const q = k.split('').map(Number), dim = m.fs * 0.8, posti = [];
      for (let y = -2 * R; y <= 2.2 * R; y += dim * 1.15) for (let x = -2 * R; x <= 2 * R; x += dim * 1.25) { const p = V(x, y), mar = Math.min(...C.map((c, i) => (q[i] ? R - dist(p, c) : dist(p, c) - R))); if (mar > dim * 0.55) posti.push({ p, mar }); }
      const c = posti.length ? COSTR.baricentro(posti.map(z => z.p)) : V(0, 0); posti.sort((u, w) => dist(u.p, c) - dist(w.p, c));
      const usati = posti.slice(0, s.size).sort((u, w) => u.p.y - w.p.y || u.p.x - w.p.x); posti.splice(0, posti.length, ...usati);
      [...s].forEach((e, i) => { if (posti[i]) forme.push(centrata(tex(mate(e)), posti[i].p.x, posti[i].p.y, dim * 0.9, m.base)); });
    }
    return forme;
  }
  const coppie = (a) => a.str.map((s, i) => { const k = s.lastIndexOf(':'); return { n: s.slice(0, k).trim(), v: numero(s.slice(k + 1).replace('%', '')), s: s.slice(k + 1).trim(), col: a.col[i] }; });
  const CICLO = ['blu', 'giallo', 'rosso', 'verde', 'viola', 'arancione', 'grigio'];
  function barre(a, m) {
    const d = coppie(a); if (!d.length) errore('Per il grafico a barre mancano i dati.');
    const att = /istogr|attacc/.test(a.parole.join(' ')), H = m.figA, c = m.fs * 0.7, mx = Math.max(...d.map(z => z.v), 0), mn = Math.min(...d.map(z => z.v), 0), L = lim(m.figL / d.length, m.fs * 1.6, m.fs * 3.4), k = H / (mx - mn || 1), y = v => (mx - v) * k;
    const p = passoBello((mx - mn || 1) / 5), forme = [], riga = [], num = [];
    for (let v = Math.ceil(mn / p) * p; v <= mx + 1e-9; v += p) { riga.push([V(0, y(v)), V(L * d.length, y(v))]); const f = tex(numTex(v)); num.push({ ...centrata(f, -c * 0.4 - f.w * c / CORPO / 2, y(v), c, m.base), fisso: true }); }
    forme.push(tanti(riga, m.griglia, m.tratto * 0.4, { fisso: true, muta: true }), ...num);
    d.forEach((z, i) => {
      const x0 = i * L + (att ? 0 : L * 0.17), x1 = (i + 1) * L - (att ? 0 : L * 0.17), q = K.colore(z.col || m.nomeColore || (att ? 'blu' : CICLO[i % 7])), r = [V(x0, y(0)), V(x0, y(z.v)), V(x1, y(z.v)), V(x1, y(0)), V(x0, y(0))];
      forme.push(campita(r, q, 0.45), curva(r, q, m.tratto * 0.8));
      const t = misto(z.n, c, m.base, L * 1.05, m.stile); forme.push(...muovi(t.forme, (i + 0.5) * L - t.w / 2, y(mn) + c * 0.35).map(f => ({ ...f, fisso: true })));
      const f = tex(mate(z.s)); forme.push(centrata(f, (i + 0.5) * L, y(z.v) - (z.v < 0 ? -1 : 1) * (c * 0.2 + f.h * c / CORPO / 2), c, m.base));
    });
    forme.push(curva([V(0, y(0)), V(L * d.length, y(0))], m.base, m.tratto * 0.8, { fisso: true }));
    return forme;
  }
  function torta(a, m) {
    const d = coppie(a).filter(z => z.v > 0), tot = d.reduce((s, z) => s + z.v, 0); if (!tot) errore('Per la torta mancano i dati.');
    const R = Math.min(m.figA * 0.52, m.figL * 0.4), forme = [], et = [], c = m.fs * 0.72; let g = Math.PI / 2;
    d.forEach((z, i) => {
      const g1 = g - 2 * Math.PI * z.v / tot, q = K.colore(z.col || CICLO[i % 7]), v = [V(0, 0), ...arco(V(0, 0), R, g, g1, 60), V(0, 0)], b = (g + g1) / 2;
      forme.push(campita(v, q, 0.45), curva(v, q, m.tratto * 0.8));
      const perc = tex(numTex(Math.round(z.v / tot * 1000) / 10) + '\\%'); if (z.v / tot > 0.05) et.push(centrata(perc, R * 0.66 * Math.cos(b), -R * 0.66 * Math.sin(b), c * 0.95, m.base));
      const t = misto(z.n, c, q, m.fs * 6, m.stile), n = V(Math.cos(b), -Math.sin(b)); et.push(...muovi(t.forme, (R + c * 0.5) * n.x + (n.x - 1) * t.w / 2, (R + c * 0.5) * n.y + (n.y - 1) * t.h / 2));
      g = g1;
    });
    return [...forme, ...et];
  }

  const DISEGNI = {
    grafico, tabella, segni, parabola, intervalli, triangolo, figura, poligono, circonferenza, goniometrica, solido, inclinato, corpo, vettori, insiemi, barre, torta,
    quadrato: quadrilatero('quadrato'), rettangolo: quadrilatero('rettangolo'), rombo: quadrilatero('rombo'), parallelogramma: quadrilatero('parallelogramma'), trapezio: quadrilatero('trapezio'),
  };
  return { argomenti, opac, leggi, numero, esatto, condizione, zeri, culmini, relazione, misto, muovi, mate, COSTR, DISEGNI };
};
