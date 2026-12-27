document.documentElement.classList.add('js');
// Translated pages load i18n.js first; French pages keep the text as written here
const tr = fr => (window.TEXTES && window.TEXTES[fr]) || fr;
// Folder of the scripts and tracks: es/, ca/ and en/ pages are one level below
const ASSETS = document.documentElement.lang === 'fr' ? 'assets/' : '../assets/';
const calme = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// En-tête : devient opaque quand on fait défiler la page
const header = document.querySelector('.site-header');
const majHeader = () => header && header.classList.toggle('scrolled', window.scrollY > 40);
majHeader();
window.addEventListener('scroll', majHeader, { passive: true });

// Menu mobile
const burger = document.querySelector('.burger');
const nav = document.querySelector('.nav');
const menuMobile = o => { nav.classList.toggle('open', o); burger.setAttribute('aria-expanded', o); burger.textContent = tr(o ? 'Fermer' : 'Menu'); if (o) header.classList.add('scrolled'); else majHeader(); };
if (burger) burger.addEventListener('click', () => menuMobile(!nav.classList.contains('open')));

// Menu « Que faire » : clic, survol, clavier (Échap le referme)
const derouls = [...document.querySelectorAll('.deroulant')];
const deroule = (d, o) => { d.classList.toggle('ouvert', o); d.querySelector('.deroulant-btn').setAttribute('aria-expanded', o); };
derouls.forEach(d => {
  const b = d.querySelector('.deroulant-btn'), large = () => matchMedia('(min-width:1101px) and (hover:hover)').matches;
  let t;
  b.addEventListener('click', e => { e.stopPropagation(); deroule(d, large() && e.detail && d.matches(':hover') ? true : !d.classList.contains('ouvert')); });
  d.addEventListener('mouseenter', () => { if (large()) { clearTimeout(t); deroule(d, true); } });
  d.addEventListener('mouseleave', () => { if (large()) t = setTimeout(() => deroule(d, false), 180); });
  d.addEventListener('focusout', e => { if (large() && !d.contains(e.relatedTarget)) deroule(d, false); });
});
document.addEventListener('click', e => derouls.forEach(d => { if (!d.contains(e.target)) deroule(d, false); }));
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const d = derouls.find(x => x.classList.contains('ouvert'));
  if (d) { deroule(d, false); d.querySelector('.deroulant-btn').focus(); }
  else if (nav && nav.classList.contains('open')) { menuMobile(false); burger.focus(); }
});

// Recherche : la loupe ouvre une fenêtre, les fiches ne sont chargées qu'à ce moment-là
const loupes = [...document.querySelectorAll('.loupe')];
if (loupes.length && window.HTMLDialogElement && !document.querySelector('[data-recherche=page]')) {
  const dlg = document.createElement('dialog');
  dlg.className = 'cherche'; dlg.setAttribute('aria-label', tr('Rechercher sur le site'));
  dlg.innerHTML = `<form class="cherche-page" action="recherche.html" role="search"><label class="sr-only" for="q-loupe">${tr('Votre recherche')}</label><input id="q-loupe" type="search" name="q" placeholder="${tr('Activité pour enfants, Wi-Fi, luge…')}" autocomplete="off"><button class="btn" type="submit">${tr('Chercher')}</button><button type="button" class="cherche-fermer" aria-label="${tr('Fermer la recherche')}">✕</button></form>
    <div class="sugg">${['Avec des enfants', 'Quand il pleut', 'Sans voiture', 'Luge', 'Bains chauds', 'Prix', 'Wi-Fi'].map(t => `<button type="button">${tr(t)}</button>`).join('')}</div><p class="r-etat" role="status"></p><ol class="r-liste"></ol>`;
  document.body.append(dlg);
  const q = dlg.querySelector('input'), liste = dlg.querySelector('.r-liste'), etat = dlg.querySelector('.r-etat');
  const script = src => new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ko; document.head.append(s); });
  let pret;
  const charge = () => pret || (pret = script(ASSETS === 'assets/' ? 'assets/recherche-index.js' : 'recherche-index.js').then(() => script(ASSETS + 'recherche.js')).catch(() => { pret = null; etat.textContent = tr("La recherche n'a pas pu se charger."); }));
  const montre = async () => {
    const v = q.value.trim(); await charge(); if (v !== q.value.trim() || !window.chercherSite) return;
    const L = v ? chercherSite(q.value) : [];
    dlg.classList.toggle('a-cherche', !!v);
    liste.innerHTML = L.slice(0, 6).map(carteRecherche).join('');
    etat.innerHTML = !v ? '' : L.length > 6 ? `<a href="recherche.html?q=${encodeURIComponent(v)}">${tr('Voir les {n} résultats').replace('{n}', L.length)}</a>` : L.length ? tr(L.length > 1 ? '{n} résultats' : '{n} résultat').replace('{n}', L.length) : tr('Rien trouvé. Essayez un seul mot, ou appelez Véronique : <a href="tel:+33677753334">06 77 75 33 34</a>.');
  };
  loupes.forEach(l => l.addEventListener('click', e => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); if (nav && nav.classList.contains('open')) menuMobile(false); dlg.showModal(); charge(); q.focus(); q.select(); }));
  let tq; q.addEventListener('input', () => { clearTimeout(tq); tq = setTimeout(montre, 90); });
  dlg.querySelectorAll('.sugg button').forEach(b => b.addEventListener('click', () => { q.value = b.textContent; montre(); q.focus(); }));
  dlg.querySelector('.cherche-fermer').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => { const v = loupes.find(l => l.offsetParent); if (v) v.focus(); });
  liste.addEventListener('click', e => { if (e.target.closest('a')) dlg.close(); });
}

// Réservation : la barre de l'accueil ouvre Elloha avec les dates et le nombre de personnes
document.querySelectorAll('form[data-elloha]').forEach(f => {
  const a = f.elements.arrivee, d = f.elements.depart, p2 = n => String(n).padStart(2, '0'), iso = x => `${x.getFullYear()}-${p2(x.getMonth() + 1)}-${p2(x.getDate())}`;
  const plus = (s, n) => { const [y, m, j] = s.split('-').map(Number); return iso(new Date(y, m - 1, j + n)); }, fr = s => s.split('-').reverse().join('/');
  a.min = iso(new Date()); d.min = plus(a.min, 1);
  a.addEventListener('change', () => { if (!a.value) return; d.min = plus(a.value, 1); if (!d.value || d.value <= a.value) d.value = plus(a.value, 7); });
  f.addEventListener('submit', e => {
    if (!a.value || !d.value || d.value <= a.value) return; // sans dates complètes : la page Réserver
    e.preventDefault();
    window.open(`${f.dataset.elloha}&dateTo=${fr(d.value)}&dateFrom=${fr(a.value)}&NbAdultes1=${f.elements.personnes.value}`, '_blank', 'noopener');
  });
});
// Sur la fiche d'un gîte, le calendrier Elloha ouvre ce gîte, et non la liste des cinq
document.querySelectorAll('[data-gite-elloha]').forEach(z => {
  const regle = () => { const c = z.querySelector('[data-booking-url]'), u = 'https://reservation2.elloha.com?id=' + z.dataset.giteElloha; if (c && c.getAttribute('data-booking-url') !== u) c.setAttribute('data-booking-url', u); };
  new MutationObserver(regle).observe(z, { childList: true, subtree: true }); regle();
});

// Fiche Google : chargée seulement au clic
document.querySelectorAll('[data-google]').forEach(z => z.querySelector('button').addEventListener('click', () => {
  z.innerHTML = `<iframe src="${z.dataset.google}" title="${tr('Fiche Google des gîtes de la Ferme Basso : note, avis et plan')}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>`;
}));

// Effet d'onde au clic sur les boutons
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('.btn');
  if (!b || calme) return;
  const r = b.getBoundingClientRect();
  const t = Math.max(r.width, r.height) * 2;
  const o = document.createElement('span');
  o.className = 'onde';
  o.style.cssText = `width:${t}px;height:${t}px;left:${e.clientX - r.left - t / 2}px;top:${e.clientY - r.top - t / 2}px`;
  b.appendChild(o);
  setTimeout(() => o.remove(), 650);
});

// Apparition douce des photos et cartes au défilement
if ('IntersectionObserver' in window && !calme) {
  const io = new IntersectionObserver(es => es.forEach(en => {
    if (en.isIntersecting) { en.target.classList.add('vu'); io.unobserve(en.target); }
  }), { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('main figure, .gite-row, .mosaique, .itin, .saison, .carte-image, .autres a, .encadre, .conseil, .idee, .gite-carte, .etape figure')
    .forEach(el => { el.classList.add('apparait'); io.observe(el); });
}

// Carrousel photo
document.querySelectorAll('.carrousel').forEach(c => {
  const piste = c.querySelector('.piste');
  const pas = () => piste.querySelector('li').getBoundingClientRect().width + 16;
  c.querySelector('.c-prec').onclick = () => piste.scrollBy({ left: -pas(), behavior: calme ? 'auto' : 'smooth' });
  c.querySelector('.c-suiv').onclick = () => piste.scrollBy({ left: pas(), behavior: calme ? 'auto' : 'smooth' });
});

// YouTube video of la-ferme.html, loaded on click
document.querySelectorAll('.video[data-youtube]').forEach(v => {
  v.querySelector('.lecture').addEventListener('click', () => {
    const id = v.dataset.youtube;
    v.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0" title="${tr('Un été à la ferme')}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe><a class="repli" href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener">${tr('Ouvrir sur YouTube')}</a>`;
  });
});

// Fiche gîte : « Voir les photos ». Les calendriers d'Elloha peuvent grandir pendant la descente : on se recale à l'arrivée.
document.querySelectorAll('[data-vers-photos]').forEach(l => l.addEventListener('click', () => {
  const but = document.getElementById('photos'); let libre = false;
  const stop = () => { libre = true; };
  ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(t => addEventListener(t, stop, { once: true, passive: true }));
  [1200, 2200, 3500].forEach(d => setTimeout(() => {
    if (!libre && Math.abs(but.getBoundingClientRect().top - (parseFloat(getComputedStyle(but).scrollMarginTop) || 0)) > 40) but.scrollIntoView();
  }, d));
}));

// Visionneuse photo
const boutons = [...document.querySelectorAll('[data-full]')];
if (boutons.length) {
  const lb = document.createElement('div');
  lb.className = 'lightbox';
  lb.setAttribute('role', 'dialog');
  lb.setAttribute('aria-modal', 'true');
  lb.setAttribute('aria-label', tr('Photo agrandie'));
  lb.innerHTML = `<img alt=""><button class="fermer">${tr('Fermer')} ✕</button><button class="prec" aria-label="${tr('Photo précédente')}">‹</button><button class="suiv" aria-label="${tr('Photo suivante')}">›</button><p class="legende"></p><span class="compteur"></span>`;
  document.body.appendChild(lb);
  const img = lb.querySelector('img'), cpt = lb.querySelector('.compteur'), leg = lb.querySelector('.legende');
  let i = 0, retour = null;
  const montre = n => {
    i = (n + boutons.length) % boutons.length;
    img.classList.add('change');
    const src = boutons[i].dataset.full;
    const pre = new Image();
    pre.onload = pre.onerror = () => { img.src = src; img.alt = boutons[i].querySelector('img').alt; img.classList.remove('change'); };
    pre.src = src;
    cpt.textContent = `${i + 1} / ${boutons.length}`;
    leg.textContent = (boutons[i].querySelector('.leg') || boutons[i].querySelector('img')).textContent || boutons[i].querySelector('img').alt;
  };
  const ferme = () => { lb.classList.remove('open'); document.documentElement.style.overflow = ''; if (retour) retour.focus(); };
  boutons.forEach((b, n) => b.addEventListener('click', () => { retour = b; montre(n); lb.classList.add('open'); document.documentElement.style.overflow = 'hidden'; setTimeout(() => lb.querySelector('.fermer').focus(), 30); }));
  lb.querySelector('.fermer').onclick = ferme;
  lb.querySelector('.prec').onclick = () => montre(i - 1);
  lb.querySelector('.suiv').onclick = () => montre(i + 1);
  lb.addEventListener('click', e => { if (e.target === lb) ferme(); });
  document.addEventListener('keydown', e => {
    if (!lb.classList.contains('open')) return;
    if (e.key === 'Escape') ferme();
    if (e.key === 'Tab') { // le clavier reste dans la visionneuse
      const f = [...lb.querySelectorAll('button')], k = f.indexOf(document.activeElement);
      e.preventDefault(); f[(k + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    }
    if (e.key === 'ArrowLeft') montre(i - 1);
    if (e.key === 'ArrowRight') montre(i + 1);
  });
}

// Formulaires (contact, livre d'or) : envoi.php les transmet par e-mail à la famille.
// Si l'envoi ne marche pas (site ouvert sur l'ordinateur, hébergeur sans PHP), on propose la messagerie du visiteur, message déjà rempli.
const parMessagerie = form => {
  const noms = { nom: 'Nom', email: 'E-mail', telephone: 'Téléphone', 'gite[]': 'Gîte', arrivee: 'Arrivée', depart: 'Départ', personnes: 'Personnes', sejour: 'Séjour', message: 'Message' };
  const d = new FormData(form), corps = Object.entries(noms).map(([k, t]) => [t, d.getAll(k).filter(Boolean).map(v => /^\d{4}-\d\d-\d\d$/.test(v) ? v.split('-').reverse().join('/') : v).join(', ')]).filter(([, v]) => v).map(([t, v]) => `${t} : ${v}`).join('\n');
  const sujet = { contact: 'Question sur les gîtes', 'livre-dor': "Un mot pour le livre d'or" }[d.get('formulaire')] || 'Message';
  return `mailto:${['vs.gatefait', 'gmail.com'].join('@')}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(corps)}`;
};
document.querySelectorAll('form.form').forEach(form => {
  const q = new URLSearchParams(location.search), ch = n => form.elements[n];
  if (form.dataset.pre) { // arrivée depuis une fiche de gîte ou la page Réserver
    form.querySelectorAll('[name="gite[]"]').forEach(c => { if (c.value === 'Gîte ' + q.get('gite')) c.checked = true; });
    for (const n of ['arrivee', 'depart', 'personnes']) if (q.get(n) && ch(n)) ch(n).value = q.get(n);
    const j = new Date(), auj = `${j.getFullYear()}-${String(j.getMonth() + 1).padStart(2, '0')}-${String(j.getDate()).padStart(2, '0')}`;
    if (ch('arrivee')) { ch('arrivee').min = auj; ch('depart').min = ch('arrivee').value || auj; ch('arrivee').addEventListener('change', () => { ch('depart').min = ch('arrivee').value || auj; }); }
  }
  const erreur = (c, t) => {
    const l = c.closest('label') || c.parentNode; l.classList.toggle('faux', !!t); c.setAttribute('aria-invalid', !!t);
    let e = l.querySelector('.err'); if (!e && t) { e = document.createElement('span'); e.className = 'err'; l.append(e); } if (e) e.textContent = t || '';
  };
  const juge = c => {
    if (c.type === 'checkbox') return c.required && !c.checked ? tr('Cochez cette case pour continuer.') : '';
    const v = c.value.trim();
    if (c.required && !v) return tr('Ce champ est obligatoire.');
    if (c.type === 'email' && v && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return tr('Adresse incomplète. Exemple : nom@exemple.fr');
    if (c.type === 'tel' && v && v.replace(/\D/g, '').length < 9) return tr('Numéro incomplet.');
    if (c.type === 'number' && v && (+v < +c.min || +v > +c.max)) return tr('Entre {min} et {max} personnes. Au-delà, prenez plusieurs gîtes et dites-le dans le message.').replace('{min}', c.min).replace('{max}', c.max);
    if (c.name === 'arrivee' && v && v < c.min) return tr('Cette date est déjà passée.');
    if (c.name === 'depart' && v && ch('arrivee').value && v <= ch('arrivee').value) return tr("Le départ doit être après l'arrivée.");
    return '';
  };
  const champs = [...form.querySelectorAll('input,select,textarea')].filter(c => c.name !== 'gite[]' && c.type !== 'hidden');
  champs.forEach(c => c.addEventListener('change', () => { if (c.closest('.faux') || c.value) erreur(c, juge(c)); }));
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const msg = form.querySelector('.form-msg'), faux = champs.filter(c => { const t = juge(c); erreur(c, t); return t; });
    msg.classList.toggle('erreur', !!faux.length);
    if (faux.length) { msg.textContent = faux.length > 1 ? tr('{n} champs sont à corriger.').replace('{n}', faux.length) : tr('1 champ est à corriger.'); faux[0].focus(); return; }
    const bouton = form.querySelector('[type=submit]'); bouton.disabled = true; msg.textContent = tr('Envoi en cours…');
    try {
      const r = await fetch(form.dataset.envoi, { method: 'POST', headers: { Accept: 'application/json' }, body: new FormData(form) }), j = await r.json();
      if (!j.ok) { msg.classList.add('erreur'); msg.textContent = tr(j.message); if (r.status >= 500) throw 0; }
      else { msg.textContent = tr(j.message); form.reset(); }
    } catch {
      msg.classList.add('erreur');
      msg.innerHTML = `${tr("L'envoi n'a pas fonctionné d'ici.")} <a class="btn" href="${parMessagerie(form).replace(/"/g, '&quot;')}">${tr('Envoyer avec ma messagerie')}</a> ${tr('ou appelez le')} <a href="tel:+33677753334">06 77 75 33 34</a>.`;
    }
    bouton.disabled = false;
  });
});
