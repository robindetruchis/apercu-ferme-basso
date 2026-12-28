/* Recherche du site, sans serveur ni IA.
   - accents, majuscules, pluriels et terminaisons ignorés
   - fautes de frappe tolérées (une ou deux lettres)
   - synonymes : la liste SENS ci-dessous, à compléter librement
   Les fiches viennent de recherche-index.js, fabriqué avec le site.
   es/, ca/, en/: recherche-index.js (written by tools/translate.py) also brings the words of its language in
   window.RECHERCHE_MOTS; the French lists and rules below are then not used. */
(() => {
  const MOTS = window.RECHERCHE_MOTS;
  const VIDES = new Set((MOTS ? MOTS.empty : "accepte acceptes autorise autorises admis a au aux avec ce ces cet cette chez comme dans de des du elle en est et il ils je la le les leur lui ma mais me mes moi mon ne nos notre nous on ont ou par pas plus pour que quel quelle quels quelles quand qui sa se ses si son sont sur ta te tes ton tu un une vers vos votre vous y c d j l m n s t qu etre avoir fait faire peut peux pouvez puis il ya comment ou quoi est-ce soit cherche chercher voudrais veux trouver trouve souhaite besoin possible aimerais envie autour pres proche coin ici la-bas tres bien voir savoir connaitre bon bonne meilleur meilleure pendant lors jour jours journee avez vous-avez as ai").split(' '));
  const SENS = MOTS ? MOTS.meaning : [
    'enfant gamin gosse bebe bambin famille familial ado adolescent fille garcon kid poussette mome',
    'pluie pleut pleuvoir mauvais orage abri interieur couvert gris averse',
    'randonnee rando marche marcher balade promenade sentier trek trekking randonner promener balader hiking parcours boucle',
    'bain thermes eau-chaude source spa piscine baignade baigner nager jacuzzi hammam sauna detente relaxer relaxation bien-etre thermal balneo',
    'ski skier neige piste glisse station snowboard surf',
    'neige hiver raquette luge ski',
    'luge traineau bobsleigh',
    'raquette snowshoe',
    'animal animaux bete faune ours loup marmotte isard zoo sauvage',
    'cheval poney equitation equestre chevaux cavalier galop ane',
    'escalade grimper grimpe varappe falaise bloc grimpeur climbing',
    'velo vtt cyclisme bicyclette cycliste gravel bike',
    'peche pecher pecheur truite poisson',
    'train gare sncf ter canari',
    'voiture parking garer stationner stationnement route',
    'wifi internet connexion reseau web fibre teletravail',
    'prix tarif cout couter combien cher budget euro payer montant',
    'reserver reservation disponibilite disponible libre date louer location booking',
    'telephone appeler contact joindre numero mail ecrire email',
    'draps linge serviette couette literie drap',
    'chauffage electricite radiateur froid chaud',
    'lit couchage dormir chambre canape',
    'poterie ceramique potier tasse vaisselle cadeau souvenir artisan artisanat boutique magasin shopping achat acheter',
    'fromage manger brebis produit terroir local yaourt gourmand gastronomie gouter',
    'eglise chapelle patrimoine monument histoire roman religion culture vieux ancien',
    'chateau citadelle rempart vauban fort forteresse fortifie medieval',
    'grotte souterrain spéléo speleologie caverne stalactite',
    'science solaire four energie experience musee exposition',
    'lac etang eau riviere cascade torrent',
    'fleur flore plante botanique jardin',
    'sensation frisson adrenaline extreme aventure vertige',
    'facile simple accessible debutant tranquille plat',
    'difficile dur sportif expert engage alpin',
    'course courir running trail footing jogging coureur',
    'voler avion planeur air vol parapente aerien',
    'canyon canyoning rappel rafting',
    'accrobranche arbre tyrolienne',
    'chien chiens animal-de-compagnie toutou',
    'avis commentaire note temoignage etoile recommandation',
    'acces venir arriver itineraire plan adresse gps trajet aller',
    'meteo temps climat temperature',
    'fete agenda evenement marche concert spectacle animation',
    'soleil lever aube panorama vue point-de-vue coucher photo',
    'machine laver lessive lave-linge buanderie',
    'barbecue grillade pique-nique jardin terrasse',
    'annuler annulation retracter remboursement'
  ];
  const expressions = t => MOTS ? Object.entries(MOTS.phrases).reduce((s, [de, en]) => s.replace(new RegExp(de, 'g'), en), t) : t.replace(/\b(2|deux) jours?\b/g, 'deuxjours').replace(/sensations? fortes?/g, 'sensation').replace(/\bgr ?10\b/g, 'grdix').replace(/\b([1-9]|1[0-6]) ?(ans|mois)\b/g, 'enfants').replace(/\b(mamie|mamies|papi|papis|papy|papys|grand mere|grands? parents?|grand pere|seniors?|retraites?|personnes? agees?|ages?|agees?)\b/g, 'tranquille').replace(/\blou(er|ation|ations)\b(?=.*\b(ski|skis|raquette|raquettes|velo|velos|materiel|chaussures)\b)/g, 'magasin').replace(/\blocations?\b(?=.*\b(ski|skis|raquette|raquettes|velo|velos|materiel|chaussures)\b)/g, 'magasin').replace(/\bsuper ?marches?\b/g, 'supermarche').replace(/\b(les|mes|nos|pour|avec|des) (tout[ -])?petits\b/g, 'enfants'); // phrases read as one word
  const norme = t => { const s = t.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/wi[\s-]?fi/g, 'wifi'); return expressions(s).replace(/[^a-z0-9]+/g, ' ').trim(); };
  const FINS = MOTS ? MOTS.endings : ['issements', 'issement', 'ements', 'ement', 'ations', 'ation', 'ateur', 'euses', 'euse', 'eurs', 'eur', 'ades', 'ade', 'iques', 'ique', 'antes', 'ante', 'ants', 'ant', 'ees', 'ee', 'aux', 'al', 'ers', 'er', 'ez', 'es', 'ir', 'e', 's', 'x'];
  // mots que les règles ci-dessous confondraient
  const EXCEPTIONS = MOTS ? {} : { planeur: 'planeur', planeurs: 'planeur', planes: 'planes', cours: 'lecon', courses: 'achat', course: 'course', courir: 'course', coureur: 'course', restaurant: 'restaurant', restaurants: 'restaurant', restau: 'restaurant', resto: 'restaurant', restos: 'restaurant', forte: 'intense', fortes: 'intense' };
  const racine = m => { if (EXCEPTIONS[m]) return EXCEPTIONS[m]; if (m.length < 4 || /\d/.test(m)) return m; for (const f of FINS) if (m.endsWith(f) && m.length - f.length >= (f.length > 2 ? 4 : 3)) return f === 'aux' ? m.slice(0, -3) : m.slice(0, -f.length); return m; };
  // mots trop généraux : ils ne comptent que s'il n'y a rien d'autre
  const VAGUES = new Set((MOTS ? MOTS.vague : 'activite idee loisir occuper occupation chose visite visiter sortie sortir decouvrir vacances sejour ferme planes region montagne gite gites basso week end').split(' ').map(racine));
  // distance de frappe (lettre en trop, manquante, changée ou inversée)
  const ecart = (a, b, max) => {
    if (Math.abs(a.length - b.length) > max) return 9;
    let p = [], q = [...Array(b.length + 1).keys()], r;
    for (let i = 1; i <= a.length; i++) {
      r = [i]; let mini = i;
      for (let j = 1; j <= b.length; j++) {
        r[j] = Math.min(q[j] + 1, r[j - 1] + 1, q[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) r[j] = Math.min(r[j], p[j - 2] + 1);
        mini = Math.min(mini, r[j]);
      }
      if (mini > max) return 9;
      p = q; q = r;
    }
    return q[b.length];
  };
  let FICHES, GROUPES, VOCAB, FREQ;
  const prepare = () => {
    if (FICHES) return;
    FREQ = new Map();
    FICHES = window.RECHERCHE.map(f => {
      const m = new Map(), met = (t, p) => { for (const w of norme(t).split(' ')) if (w && !VIDES.has(w) && !(p < 10 && /^\d{1,2}$/.test(w))) { const r = racine(w); if ((m.get(r) || 0) < p) m.set(r, p); } };
      met(f.x, 1); met(f.c, 2.5); met(f.d, 4); met(f.k, 6); met(f.t, 10);
      for (const r of m.keys()) FREQ.set(r, (FREQ.get(r) || 0) + 1);
      return { f, m };
    });
    VOCAB = [...FREQ.keys()];
    GROUPES = SENS.map(g => new Set(g.split(' ').flatMap(w => norme(w).split(' ').map(racine))));
    for (const g of GROUPES) for (const r of g) if (!FREQ.has(r)) FREQ.set(r, 0);
    VOCAB = [...FREQ.keys()];
  };
  const rarete = r => Math.log(1 + FICHES.length / (1 + (FREQ.get(r) || 0)));
  // ce que veut dire un mot tapé : lui-même, ses débuts, ses fautes, ses synonymes, avec une confiance
  const sens = (mot, dernier) => {
    const r = racine(mot), s = new Map(), met = (x, c) => { if ((s.get(x) || 0) < c) s.set(x, c); };
    if (FREQ.has(r)) met(r, 1);
    if (r.length >= 3) for (const v of VOCAB) if (v !== r && v.startsWith(r) && (dernier || v.length - r.length <= 3)) met(v, .75);
    if (!FREQ.has(r) && mot.length >= 4) {
      const max = mot.length >= 9 ? 2 : 1; let best = 9, qui = [];
      for (const v of VOCAB) { if (v.length < 3) continue; const e = Math.min(ecart(r, v, max), ecart(mot, v, max)); if (e > max) continue; const c = e - (v[0] === r[0] ? .5 : 0); if (c < best) { best = c; qui = [v]; } else if (c === best) qui.push(v); }
      if (![...s.values()].some(c => c >= .75)) qui.slice(0, 4).forEach(v => met(v, .7));
    }
    const base = [...s].filter(([, c]) => c >= .7);
    for (const [x, c] of base) for (const g of GROUPES) if (g.has(x)) for (const y of g) met(y, c * .55);
    return s;
  };
  const chercher = (q, max = 40) => {
    prepare();
    const n = norme(q); if (!n) return [];
    const pers = n.match(/(\d+)\s*(personne|pers|adult|couchage|place|ami|convive|pax|people|guest|friend)/) || n.match(/(?:pour|a|on est|sommes|para|per|for|somos|som)\s+(\d+)$/), nb = pers ? +pers[1] : 0;
    let mots = n.split(' ').filter(m => !VIDES.has(m) && !(nb && (+m === nb || /^(personn?e|persona|pers|adult[eo]?|couchage|place|ami|amigo|amic|people|guest|friend)s?$/.test(m))));
    const activite = MOTS ? new RegExp(`\\b(${MOTS.activity})`).test(n) : /\b(que faire|activite|occuper|occupation|sortie|sortir|visiter|idee|loisir|s amuser)/.test(n);
    const chien = /\bchiens?\b/.test(n);
    const precis = mots.filter(m => !VAGUES.has(racine(m)));
    if (precis.length) mots = precis;
    mots = [...new Set(mots)];
    const S = mots.map((m, i) => sens(m, i === mots.length - 1 && !/\s$/.test(q)));
    const out = [];
    for (const { f, m } of FICHES) {
      let total = 0, trouves = 0;
      for (const s of S) {
        let best = 0;
        for (const [r, c] of s) { const p = m.get(r); if (p) best = Math.max(best, p * c * (c === 1 ? rarete(r) : Math.min(rarete(r), 2.2))); }
        if (best > 0) { trouves++; total += best; }
      }
      if (S.length) { if (!trouves) total = 0; else total *= (trouves / S.length) ** 1.6; }
      if (nb && f.g) { if (nb >= f.g[0] - 1 && nb <= f.g[1]) total += 40 - (f.g[1] - nb); }
      else if (nb && nb > 10 && f.u === 'gites.html') total += 40;
      if (chien && /\bchien/.test(f.k + ' ' + f.x)) total += 14;
      if (/^Chien ou chat/.test(f.t) && /\b(chiens?|chats?|animal|animaux)\b/.test(n) && /\b(accept|autoris|admis|venir|avec|amener|prendre)/.test(n)) total += 200;
      if (f.q && activite) total *= .35;
      if (f.l) total *= trouves === S.length && precis.length ? .6 : 0;
      if (f.p && !precis.length) total = total * 3 + (f.u === 'planes.html' && /planes/.test(n) ? 60 : 25);
      if (total > 1.2) out.push([total, f]);
    }
    out.sort((a, b) => b[0] - a[0]);
    if (!out.length) return [];
    const seuil = out[0][0] * .16, vus = new Set();
    return out.filter(([s, f]) => s >= seuil && !vus.has(f.u + f.t) && vus.add(f.u + f.t)).slice(0, max).map(([, f]) => f);
  };
  const h = t => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const carte = f => `<li><a href="${f.u}"><small>${h(f.c)}${f.i ? `<span>${h(f.i)}</span>` : ''}</small><b>${h(f.t)}</b><span>${h(f.d)}</span></a></li>`;
  window.chercherSite = chercher; window.carteRecherche = carte;

  // page recherche.html
  const form = document.querySelector('[data-recherche=page]');
  if (!form) return;
  const champ = form.elements.q, etat = document.querySelector('.r-etat'), liste = document.querySelector('.r-liste');
  const montre = q => {
    const L = chercher(q);
    liste.innerHTML = L.map(carte).join('');
    etat.innerHTML = !q.trim() ? '' : L.length ? tr(L.length > 1 ? '{n} résultats pour « {q} »' : '{n} résultat pour « {q} »').replace('{n}', L.length).replace('{q}', () => h(q.trim())) : tr('Rien trouvé pour « {q} ». Essayez un seul mot, regardez <a href="tourisme.html#activites">toutes les activités</a>, ou demandez à Véronique : <a href="tel:+33677753334">06 77 75 33 34</a>.').replace('{q}', () => h(q.trim()));
  };
  const q0 = new URLSearchParams(location.search).get('q') || '';
  champ.value = q0; montre(q0);
  let t;
  champ.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { montre(champ.value); history.replaceState(null, '', champ.value.trim() ? '?q=' + encodeURIComponent(champ.value.trim()) : location.pathname); }, 120); });
  form.addEventListener('submit', e => { e.preventDefault(); montre(champ.value); const p = liste.querySelector('a'); if (p) p.focus(); });
  if (!q0) champ.focus({ preventScroll: true });
})();
