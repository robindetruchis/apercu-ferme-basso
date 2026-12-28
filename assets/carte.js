/* Carte des randonnées de la Ferme Basso.
   Fond de carte : IGN (Géoplateforme), gratuit et sans clé. Aucune bibliothèque extérieure. */
(() => {
// tr() (translations) and ASSETS (path to the assets folder) come from site.js
const LANGUE = document.documentElement.lang === 'en' ? 'en-GB' : 'fr-FR'; // 1,250.5 or 1 250,5, as in the pages
const FONDS = {
  plan:  { nom: 'Plan', url: (z, x, y) => `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&TILEMATRIXSET=PM&FORMAT=image/png&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}` },
  photo: { nom: 'Vue aérienne', url: (z, x, y) => `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&FORMAT=image/jpeg&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}` }
};
const ZMIN = 9, ZMAX = 17, REF = 256 * 2 ** 14;
const SVG = 'http://www.w3.org/2000/svg';
const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
const proj = (lat, lon) => [(lon + 180) / 360, (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2];
const FERME = [42.49373, 2.14171], O = proj(...FERME);
const borne = (v, a, b) => Math.max(a, Math.min(b, v));

/* p = [lat*1e5, lon*1e5, altitude, distance, …] */
const lire = p => { const o = []; for (let i = 0; i < p.length; i += 4) o.push({ lat: p[i] / 1e5, lon: p[i + 1] / 1e5, alt: p[i + 2], d: p[i + 3] }); return o; };

class Carte {
  constructor(el, { traces, points = [], surTrace, surSurvol }) {
    Object.assign(this, { el, traces, surTrace, surSurvol, tuiles: new Map(), fond: 'plan', visible: false });
    el.classList.add('carte');
    el.tabIndex = 0;
    el.setAttribute('role', 'region');
    el.innerHTML = `<div class="c-tuiles"></div><svg class="c-traces" aria-hidden="true"><g></g></svg><div class="c-points"></div>
      <div class="c-ctrl"><button type="button" data-z="1" aria-label="${tr('Zoomer')}">+</button><button type="button" data-z="-1" aria-label="${tr('Dézoomer')}">−</button></div>
      <div class="c-haut"><div class="c-fonds" role="group" aria-label="${tr('Fond de carte')}">${Object.entries(FONDS).map(([k, f]) => `<button type="button" data-fond="${k}" aria-pressed="${k === 'plan'}">${tr(f.nom)}</button>`).join('')}</div>
      <button type="button" class="c-plein" aria-pressed="false">${tr('Plein écran')}</button><button type="button" class="c-tout">${tr('Recentrer')}</button></div>
      <div class="c-indice" aria-hidden="true"></div><p class="c-panne" hidden>${tr('Le fond de carte ne se charge pas. Vérifiez votre connexion ; le tracé et le GPX restent disponibles.')}</p>
      <div class="c-attrib">© <a href="https://www.ign.fr/" target="_blank" rel="noopener">IGN</a></div>`;
    this.dT = el.querySelector('.c-tuiles'); this.dP = el.querySelector('.c-points');
    this.g = el.querySelector('.c-traces g'); this.indice = el.querySelector('.c-indice');
    this.dessineTraces(); this.points = points.map(p => this.ajoutePoint(p));
    this.curseur = document.createElement('i'); this.curseur.className = 'c-curseur'; this.curseur.hidden = true; this.dP.append(this.curseur);
    this.ecoute();
    this.recadre();
    new ResizeObserver(() => { const l = this.l; this.mesure(); if (!l) this.recadre(); this.rend(); }).observe(el);
    new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { this.visible = true; this.rend(); } }, { rootMargin: '300px' }).observe(el);
  }
  mesure() { this.l = this.el.clientWidth; this.h = this.el.clientHeight; }
  dessineTraces() {
    for (const t of this.traces) {
      const pts = lire(t.p); t.pts = pts;
      const d = 'M' + pts.map(p => { const [x, y] = proj(p.lat, p.lon); return ((x - O[0]) * REF).toFixed(1) + ' ' + ((y - O[1]) * REF).toFixed(1); }).join('L');
      const g = document.createElementNS(SVG, 'g'); g.setAttribute('class', 't' + (t.couleur ? ' t-' + t.couleur : ''));
      for (const c of ['bord', 'trait', 'zone']) { const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', d); p.setAttribute('class', c); p.setAttribute('vector-effect', 'non-scaling-stroke'); g.append(p); }
      const z = g.lastChild;
      z.addEventListener('mouseenter', () => this.surSurvol && this.surSurvol(t.id));
      z.addEventListener('mouseleave', () => this.surSurvol && this.surSurvol(null));
      z.dataset.id = t.id;
      z.addEventListener('click', e => { if (!this.aBouge && this.surTrace) this.surTrace(t.id, this.sous(e)); });
      t.g = g; this.g.append(g);
    }
  }
  /* tous les tracés sous le pointeur : près de la ferme, plusieurs randonnées partagent le même chemin */
  sous(e) { return [...new Set(document.elementsFromPoint(e.clientX, e.clientY).filter(x => x.classList.contains('zone') && this.el.contains(x)).map(x => x.dataset.id))]; }
  ajoutePoint({ lat, lon, nom, type = '' }) {
    const e = document.createElement('div'); e.className = 'c-point ' + type; e.innerHTML = `<i></i><span>${nom}</span>`;
    this.dP.append(e); return { e, x: proj(lat, lon) };
  }
  montre(ids) { /* ids : liste de tracés à mettre en avant, ou null pour tous */
    for (const t of this.traces) {
      const actif = !ids || ids.includes(t.id);
      t.g.classList.toggle('pale', !actif); t.g.classList.toggle('fort', !!ids && actif);
      if (ids && !actif) this.g.prepend(t.g); // on recule les autres : déplacer le tracé survolé ferait perdre le clic
    }
  }
  cache(ids) { this.caches = ids || []; for (const t of this.traces) t.g.style.display = this.caches.includes(t.id) ? 'none' : ''; }
  recadre(ids, doux) {
    this.mesure(); if (!this.l) return;
    let a = [1, 1], b = [0, 0];
    for (const t of this.traces) { if (ids ? !ids.includes(t.id) : (this.caches || []).includes(t.id)) continue; for (const p of t.pts) { const q = proj(p.lat, p.lon); for (const i of [0, 1]) { a[i] = Math.min(a[i], q[i]); b[i] = Math.max(b[i], q[i]); } } }
    if (a[0] > b[0]) return;
    // on garde de la place pour les boutons en haut et les étiquettes sur les côtés
    const m = Math.min(90, this.l * .13), haut = this.el.querySelector('.c-haut').offsetHeight + 34, bas = this.bas || 48;
    const z = borne(Math.log2(Math.min((this.l - 2 * m) / (b[0] - a[0] || 1e-9), (this.h - haut - bas) / (b[1] - a[1] || 1e-9)) / 256), ZMIN, 16);
    this.va((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - (haut - bas) / 2 / (256 * 2 ** z), z, doux);
  }
  va(cx, cy, z, doux) {
    cancelAnimationFrame(this.anim);
    if (!doux || calme || this.cx === undefined) { Object.assign(this, { cx, cy, z }); this.rend(); return; }
    const s = { cx: this.cx, cy: this.cy, z: this.z }, t0 = performance.now(), dur = 450;
    const pas = t => { const k = Math.min(1, (t - t0) / dur), e = 1 - (1 - k) ** 3; this.cx = s.cx + (cx - s.cx) * e; this.cy = s.cy + (cy - s.cy) * e; this.z = s.z + (z - s.z) * e; this.peint(k < 1); if (k < 1) this.anim = requestAnimationFrame(pas); };
    this.anim = requestAnimationFrame(pas);
  }
  zoom(dz, px = this.l / 2, py = this.h / 2, doux) {
    const z = borne(this.z + dz, ZMIN, ZMAX), s0 = 256 * 2 ** this.z, s1 = 256 * 2 ** z;
    const x = this.cx + (px - this.l / 2) / s0, y = this.cy + (py - this.h / 2) / s0;
    this.va(x - (px - this.l / 2) / s1, y - (py - this.h / 2) / s1, z, doux);
  }
  bouge(dx, dy) { const s = 256 * 2 ** this.z; this.cx = borne(this.cx - dx / s, .3, .7); this.cy = borne(this.cy - dy / s, .2, .6); this.rend(); }
  rend() { if (this.attente) return; this.attente = requestAnimationFrame(() => { this.attente = 0; this.peint(); }); }
  peint(enCours) {
    if (!this.l || this.cx === undefined) return;
    const S = 256 * 2 ** this.z, ox = this.cx * S - this.l / 2, oy = this.cy * S - this.h / 2;
    this.g.setAttribute('transform', `translate(${O[0] * S - ox} ${O[1] * S - oy}) scale(${S / REF})`);
    for (const p of this.points) { const x = p.x[0] * S - ox; p.e.style.transform = `translate(${x}px,${p.x[1] * S - oy}px)`; p.w ||= p.e.lastChild.offsetWidth + 24; p.e.classList.toggle('gauche', x + p.w > this.l && x > p.w); }
    if (this.pos) this.curseur.style.transform = `translate(${this.pos[0] * S - ox}px,${this.pos[1] * S - oy}px)`;
    if (this.visible) this.peintTuiles(S, ox, oy, enCours);
  }
  peintTuiles(S, ox, oy, enCours) {
    const tz = borne(Math.round(this.z + (devicePixelRatio > 1.3 ? .4 : 0)), ZMIN, 18), n = 2 ** tz, c = S / n, utiles = new Set();
    if (!enCours) for (let y = Math.floor(oy / c); y <= (oy + this.h) / c; y++) for (let x = Math.floor(ox / c); x <= (ox + this.l) / c; x++) {
      const k = `${this.fond}/${tz}/${x}/${y}`; utiles.add(k);
      if (!this.tuiles.has(k)) {
        const i = new Image(); i.alt = ''; i.draggable = false; i.decoding = 'async';
        i.onload = () => { i.classList.add('ok'); this.el.querySelector('.c-panne').hidden = true; this.charge = true; clearTimeout(this.menage); this.menage = setTimeout(() => this.nettoie(), 350); };
        i.onerror = () => { if (!this.charge) this.el.querySelector('.c-panne').hidden = false; };
        i.src = FONDS[this.fond].url(tz, x, y); this.dT.append(i); this.tuiles.set(k, { i, z: tz, x, y });
      }
    }
    if (!enCours) this.utiles = utiles;
    for (const t of this.tuiles.values()) { const q = S / 2 ** t.z; t.i.style.transform = `translate(${t.x * q - ox}px,${t.y * q - oy}px) scale(${q / 256 * 1.002})`; }
    if (this.tuiles.size > 260) this.nettoie();
  }
  nettoie() { for (const [k, t] of this.tuiles) if (!this.utiles.has(k)) { t.i.remove(); this.tuiles.delete(k); } }
  place(p) { this.curseur.hidden = !p; if (p) { this.pos = proj(p.lat, p.lon); this.rend(); } }
  dis(t) { this.indice.textContent = t; this.el.classList.add('indique'); clearTimeout(this.ti); this.ti = setTimeout(() => this.el.classList.remove('indique'), 1400); }
  plein(o) {
    this.el.classList.toggle('plein', o); document.documentElement.classList.toggle('carte-pleine', o);
    const b = this.el.querySelector('.c-plein'); b.setAttribute('aria-pressed', o); b.textContent = tr(o ? 'Quitter le plein écran' : 'Plein écran');
    requestAnimationFrame(() => { this.mesure(); this.recadre(this.cible); });
  }
  ecoute() {
    const el = this.el, pos = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.z) this.zoom(+b.dataset.z, undefined, undefined, true);
      if (b.dataset.fond) { this.fond = b.dataset.fond; el.querySelectorAll('[data-fond]').forEach(x => x.setAttribute('aria-pressed', x === b)); el.classList.toggle('photo', this.fond === 'photo'); this.rend(); }
      if (b.classList.contains('c-plein')) this.plein(!el.classList.contains('plein'));
      if (b.classList.contains('c-tout')) this.recadre(this.cible, true);
    });
    let der = null;
    el.addEventListener('mousedown', e => { if (e.button || e.target.closest('button,a')) return; der = [e.clientX, e.clientY]; this.aBouge = false; this.actif = true; });
    addEventListener('mousemove', e => { if (!der) return; const dx = e.clientX - der[0], dy = e.clientY - der[1]; if (!this.aBouge && Math.hypot(dx, dy) < 4) return; this.aBouge = true; el.classList.add('glisse'); der = [e.clientX, e.clientY]; this.bouge(dx, dy); });
    addEventListener('mouseup', () => { der = null; el.classList.remove('glisse'); });
    el.addEventListener('mouseleave', () => { this.actif = false; });
    el.addEventListener('dblclick', e => { if (!e.target.closest('button,a')) this.zoom(1, ...pos(e), true); });
    el.addEventListener('wheel', e => {
      if (e.ctrlKey || e.metaKey || this.actif || el.classList.contains('plein')) { e.preventDefault(); this.zoom(borne(-e.deltaY * (e.deltaMode ? .05 : .004), -.6, .6), ...pos(e)); }
      else this.dis(tr('Cliquez sur la carte pour zoomer avec la molette'));
    }, { passive: false });
    let tt = null;
    const etat = e => { const r = el.getBoundingClientRect(), T = [...e.touches].map(t => [t.clientX - r.left, t.clientY - r.top]); const x = T.reduce((s, t) => s + t[0], 0) / T.length, y = T.reduce((s, t) => s + t[1], 0) / T.length; return { n: T.length, x, y, e: T.length > 1 ? Math.hypot(T[0][0] - T[1][0], T[0][1] - T[1][1]) : 0 }; };
    el.addEventListener('touchstart', e => { tt = etat(e); this.aBouge = false; }, { passive: true });
    el.addEventListener('touchmove', e => {
      const s = etat(e); if (!tt) { tt = s; return; }
      if (s.n < 2 && !el.classList.contains('plein')) { this.dis(tr('Utilisez deux doigts pour déplacer la carte')); return; }
      if (e.cancelable) e.preventDefault(); this.aBouge = true;
      if (s.n === tt.n) { if (s.e && tt.e) { const z = Math.log2(s.e / tt.e); this.zoom(z, s.x, s.y); } this.bouge(s.x - tt.x, s.y - tt.y); }
      tt = s;
    }, { passive: false });
    el.addEventListener('touchend', () => { tt = null; }, { passive: true });
    el.addEventListener('keydown', e => {
      if (e.key === 'Escape' && el.classList.contains('plein')) { this.plein(false); return; }
      if (e.target !== el) return;
      const f = { ArrowLeft: [80, 0], ArrowRight: [-80, 0], ArrowUp: [0, 80], ArrowDown: [0, -80] }[e.key];
      if (f) { e.preventDefault(); this.bouge(...f); }
      if (e.key === '+' || e.key === '=') this.zoom(1, undefined, undefined, true);
      if (e.key === '-') this.zoom(-1, undefined, undefined, true);
    });
  }
}

/* Profil d'altitude : on le parcourt, le point suit sur la carte */
class Profil {
  constructor(el, surPoint) {
    this.el = el; this.surPoint = surPoint; el.classList.add('profil'); el.tabIndex = 0;
    el.setAttribute('role', 'slider'); el.setAttribute('aria-label', tr("Profil d'altitude : flèches gauche et droite pour suivre le parcours")); el.setAttribute('aria-valuemin', 0);
    new ResizeObserver(() => this.trace && this.dessine()).observe(el);
    const va = x => { const r = el.getBoundingClientRect(); this.a((x - r.left - this.mg) / (this.L - this.mg - this.md) * this.total); };
    el.addEventListener('pointermove', e => { if (this.trace) va(e.clientX); });
    el.addEventListener('pointerdown', e => { if (this.trace) va(e.clientX); });
    el.addEventListener('pointerleave', () => { if (document.activeElement !== el) this.quitte(); });
    el.addEventListener('blur', () => this.quitte());
    el.addEventListener('focus', () => { if (this.trace && el.matches(':focus-visible')) this.a(this.ici || 0); });
    el.addEventListener('keydown', e => { const p = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (p) { e.preventDefault(); this.a((this.ici || 0) + p * this.total / 60); } });
  }
  montre(trace) { this.trace = trace; this.pts = trace.pts || lire(trace.p); this.ici = 0; this.dessine(); }
  dessine() {
    const L = this.L = this.el.clientWidth, H = this.H = this.el.clientHeight, p = this.pts;
    if (!L) return;
    this.total = p[p.length - 1].d; const alts = p.map(q => q.alt), mn = Math.min(...alts), mx = Math.max(...alts), ec = Math.max(mx - mn, 120);
    const pas = [20, 50, 100, 200, 250, 500].find(v => ec / v <= 5) || 500;
    this.a0 = Math.floor((mn - ec * .08) / pas) * pas; this.a1 = Math.ceil((mx + ec * .1) / pas) * pas;
    this.mg = 62; this.md = 14; this.mh = 14; this.mb = 28;
    this.X = d => this.mg + d / this.total * (L - this.mg - this.md); this.Y = a => H - this.mb - (a - this.a0) / (this.a1 - this.a0) * (H - this.mb - this.mh);
    const nb = v => v.toLocaleString(LANGUE); let s = '';
    for (let a = this.a0; a <= this.a1; a += pas) s += `<line class="gr" x1="${this.mg}" x2="${L - this.md}" y1="${this.Y(a)}" y2="${this.Y(a)}"/><text x="${this.mg - 8}" y="${this.Y(a) + 4}" text-anchor="end">${nb(a)} m</text>`;
    const km = this.total / 1000, pk = [.1, .5, 1, 2, 5].find(v => km / v <= (L < 500 ? 5 : 11)) || 5;
    for (let k = 0; k <= km + 1e-6; k += pk) { const x = this.X(k * 1000); if (x < L - 24 || k === 0) s += `<text x="${x}" y="${H - 8}" text-anchor="${k ? 'middle' : 'start'}">${nb(+k.toFixed(1))}${k ? '' : ' km'}</text>`; }
    const ligne = p.map(q => this.X(q.d).toFixed(1) + ' ' + this.Y(q.alt).toFixed(1)).join('L');
    const im = alts.indexOf(mx), xm = this.X(p[im].d), bout = xm > L - 90 ? 'end' : xm < 130 ? 'start' : 'middle';
    this.el.innerHTML = `<svg width="${L}" height="${H}" aria-hidden="true">${s}<path class="aire" d="M${ligne}L${this.X(this.total)} ${H - this.mb}L${this.mg} ${H - this.mb}Z"/><path class="ligne" d="M${ligne}"/><circle class="haut" cx="${xm}" cy="${this.Y(mx)}" r="4"/><g class="vise" visibility="hidden"><line y1="${this.mh}" y2="${H - this.mb}"/><circle r="5"/></g></svg><div class="bulle" hidden></div>`;
    this.v = this.el.querySelector('.vise'); this.b = this.el.querySelector('.bulle');
    this.el.setAttribute('aria-valuemax', Math.round(this.total));
  }
  a(d) {
    d = borne(d, 0, this.total); this.ici = d; const p = this.pts; let i = 1; while (i < p.length - 1 && p[i].d < d) i++;
    const a = p[i - 1], b = p[i], k = b.d > a.d ? borne((d - a.d) / (b.d - a.d), 0, 1) : 0, m = c => a[c] + (b[c] - a[c]) * k;
    const x = this.X(d), y = this.Y(m('alt')); this.v.setAttribute('visibility', 'visible');
    const l = this.v.firstChild, c = this.v.lastChild; l.setAttribute('x1', x); l.setAttribute('x2', x); c.setAttribute('cx', x); c.setAttribute('cy', y);
    const t = `${(d / 1000).toLocaleString(LANGUE, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km, ${Math.round(m('alt')).toLocaleString(LANGUE)} m`;
    this.b.hidden = false; this.b.textContent = t; const w = this.b.offsetWidth; this.b.style.left = borne(x - w / 2, 0, this.L - w) + 'px'; this.b.style.top = Math.max(0, y - 42) + 'px';
    this.el.setAttribute('aria-valuenow', Math.round(d)); this.el.setAttribute('aria-valuetext', t);
    this.surPoint({ lat: m('lat'), lon: m('lon') });
  }
  quitte() { if (this.v) { this.v.setAttribute('visibility', 'hidden'); this.b.hidden = true; } this.surPoint(null); }
}

const ferme = { lat: FERME[0], lon: FERME[1], nom: 'Ferme Basso', type: 'ferme' };

/* Page d'une randonnée */
document.querySelectorAll('[data-rando]').forEach(z => {
  const n = z.dataset.rando, T = window.TRACES[n], pts = JSON.parse(z.dataset.points || '[]');
  const boutons = [...z.querySelectorAll('[data-variante]')], volets = [...z.querySelectorAll('[data-volet]')], gpx = z.querySelector('.gpx-lien');
  const carte = new Carte(z.querySelector('.zone-carte'), { traces: T.map((t, i) => ({ ...t, id: t.c, couleur: i % 2 ? 'b' : 'a' })), points: [ferme, ...pts], surTrace: c => choisit(c) });
  carte.el.setAttribute('aria-label', tr('Carte du parcours'));
  const profil = new Profil(z.querySelector('.zone-profil'), p => carte.place(p));
  const ensemble = z.dataset.ensemble === '1';
  function choisit(c, premier) {
    const t = T.find(x => x.c === c);
    boutons.forEach(b => b.setAttribute('aria-pressed', b.dataset.variante === c)); volets.forEach(v => { v.hidden = v.dataset.volet !== c; });
    if (T.length > 1) carte.montre([c]);
    profil.montre(t); if (gpx) { gpx.href = ASSETS + 'gpx/' + t.g; gpx.setAttribute('download', t.g); const s = gpx.querySelector('span'), nom = tr(t.n); if (s) s.textContent = T.length > 1 ? `${tr(' : ')}${nom.charAt(0).toLowerCase() + nom.slice(1)}` : ''; }
    if (!ensemble) { carte.cible = [c]; carte.recadre([c], !premier); }
  }
  boutons.forEach(b => b.addEventListener('click', () => choisit(b.dataset.variante)));
  choisit(T[0].c, true);
});

/* Page qui rassemble les douze randonnées */
const tous = document.querySelector('[data-toutes-randos]');
if (tous) {
  const fiches = [...document.querySelectorAll('[data-fiche]')], info = document.querySelector('.carte-info');
  const traces = Object.entries(window.TRACES).flatMap(([n, L]) => L.map(t => ({ ...t, id: n + '-' + t.c, n: n, couleur: 'a' })));
  const de = n => traces.filter(t => t.n === n).map(t => t.id);
  let choix = null;
  const carte = new Carte(tous, { traces, points: [ferme], surTrace: (id, L) => ouvre(numeros(L.length ? L : [id])), surSurvol: id => { if (!choix) carte.montre(id ? de(id.split('-')[0]) : null); } });
  const numeros = L => [...new Set(L.map(i => i.split('-')[0]))].sort((a, b) => a - b), lienDe = n => fiches.find(x => x.dataset.fiche === n).querySelector('h3 a');
  const nom = document.createElement('div'); // le nom de la randonnée, qui suit la souris
  // un clic sur un tracé ouvre la page de la randonnée ; si plusieurs passent là, on choisit
  const ouvre = L => {
    nom.hidden = true;
    if (L.length === 1) { location.href = lienDe(L[0]).getAttribute('href'); return; }
    choix = L[0]; carte.montre(L.flatMap(de)); fiches.forEach(f => f.classList.toggle('choisie', L.includes(f.dataset.fiche)));
    info.hidden = false; info.innerHTML = `<button type="button" aria-label="${tr('Fermer')}">✕</button><b>${tr('{n} randonnées passent ici').replace('{n}', L.length)}</b><ul>${L.map(n => `<li><a href="${lienDe(n).getAttribute('href')}">${n}. ${lienDe(n).textContent}</a></li>`).join('')}</ul>`;
    info.querySelector('button').onclick = () => fixe(null); info.querySelector('a').focus({ preventScroll: true });
  };
  // au survol, le nom de la randonnée suit la souris
  nom.className = 'c-nom'; nom.hidden = true; nom.setAttribute('aria-hidden', 'true'); tous.append(nom);
  tous.addEventListener('mousemove', e => {
    const L = e.buttons || !e.target.classList.contains('zone') ? [] : numeros(carte.sous(e)); nom.hidden = !L.length; if (!L.length) return;
    nom.textContent = L.length === 1 ? `${L[0]}. ${lienDe(L[0]).textContent}` : `${tr('{n} randonnées passent ici').replace('{n}', L.length)}`;
    const r = tous.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, w = nom.offsetWidth;
    nom.style.transform = `translate(${borne(x - w / 2, 6, Math.max(6, r.width - w - 6))}px,${y > 60 ? y - nom.offsetHeight - 16 : y + 22}px)`;
  });
  tous.addEventListener('mouseleave', () => { nom.hidden = true; });
  tous.setAttribute('aria-label', tr('Carte des douze randonnées'));
  const fixe = n => {
    choix = n; carte.montre(n ? de(n) : null); fiches.forEach(f => f.classList.toggle('choisie', f.dataset.fiche === n));
    if (!n) { info.hidden = true; carte.bas = 0; return; }
    const f = fiches.find(x => x.dataset.fiche === n);
    info.hidden = false; info.innerHTML = `<button type="button" aria-label="${tr('Fermer')}">✕</button><b>${f.querySelector('h3').textContent}</b><span>${f.dataset.resume}</span><a class="btn" href="${f.querySelector('a').getAttribute('href')}">${tr('Voir la randonnée')}</a>`;
    carte.bas = info.offsetHeight + 60;
    info.querySelector('button').onclick = () => { fixe(null); carte.recadre(null, true); };
  };
  fiches.forEach(f => {
    f.addEventListener('mouseenter', () => { if (!choix) carte.montre(de(f.dataset.fiche)); });
    f.addEventListener('mouseleave', () => { if (!choix) carte.montre(null); });
    f.querySelector('.sur-carte').addEventListener('click', () => { const n = f.dataset.fiche; fixe(n); carte.recadre(de(n), true); if (innerWidth < 1000) tous.scrollIntoView({ behavior: calme ? 'auto' : 'smooth', block: 'center' }); });
  });
  const filtres = [...document.querySelectorAll('[data-niveau]')], compte = document.querySelector('.filtre-compte');
  filtres.forEach(b => b.addEventListener('click', () => {
    filtres.forEach(x => x.setAttribute('aria-pressed', x === b)); const v = b.dataset.niveau; let k = 0; const caches = [];
    fiches.forEach(f => { const ok = v === 'tous' || f.dataset.niveaux.split(' ').includes(v); f.hidden = !ok; if (ok) k++; else caches.push(...de(f.dataset.fiche)); });
    compte.textContent = tr(k > 1 ? '{n} randonnées' : '{n} randonnée').replace('{n}', k); fixe(null); carte.cache(caches); carte.recadre(null, true);
  }));
}
})();
