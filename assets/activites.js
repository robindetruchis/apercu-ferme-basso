// Liste « Toutes les activités » : filtres, aussi par l'adresse (tourisme.html?pour=enfants)
(() => {
  const zone = document.getElementById('activites'); if (!zone) return;
  const B = [...zone.querySelectorAll('.filtres button')], compte = zone.querySelector('.filtre-compte');
  const filtre = k => {
    let n = 0;
    zone.querySelectorAll('.groupe').forEach(g => {
      let v = 0; g.querySelectorAll('.act').forEach(a => { const o = !k || a.dataset.t.split(' ').includes(k); a.hidden = !o; if (o) v++; });
      g.hidden = !v; n += v;
    });
    zone.classList.toggle('montre-age', k === 'enfants');
    B.forEach(b => b.setAttribute('aria-pressed', b.dataset.f === k));
    compte.textContent = tr(n > 1 ? '{n} activités' : '{n} activité').replace('{n}', n);
  };
  B.forEach(b => b.addEventListener('click', () => { filtre(b.dataset.f); history.replaceState(null, '', b.dataset.f ? `?pour=${b.dataset.f}#activites` : location.pathname); }));
  const k = new URLSearchParams(location.search).get('pour');
  if (k && B.some(b => b.dataset.f === k)) filtre(k);
})();
