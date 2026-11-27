// ── Éditeur de devis ──────────────────────────────────────────────────────────
// État local complet (champs + lignes) envoyé en un seul PUT /devis/{id} (remplacement
// intégral des lignes côté API). Autosave débouncé tant que le devis est en brouillon.

const DVE_ICON = {
  back:   '<svg fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7"/></svg>',
  eye:    '<svg fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  edit:   '<svg fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/></svg>',
  print:  '<svg fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M7 9V3h10v6M7 18H5a2 2 0 01-2-2v-5a2 2 0 012-2h14a2 2 0 012 2v5a2 2 0 01-2 2h-2M7 14h10v7H7z"/></svg>',
  download: '<svg fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19h14"/></svg>',
  check:  '<svg fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  unlock: '<svg fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path stroke-linecap="round" d="M8 11V7a4 4 0 017.5-2"/></svg>',
  copy:   '<svg fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/></svg>',
  trash:  '<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 002 2h8a2 2 0 002-2l1-12M9 7V4h6v3"/></svg>',
  dup:    '<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/></svg>',
  grip:   '<svg width="12" height="16" viewBox="0 0 12 16" fill="currentColor"><circle cx="3" cy="3" r="1.4"/><circle cx="9" cy="3" r="1.4"/><circle cx="3" cy="8" r="1.4"/><circle cx="9" cy="8" r="1.4"/><circle cx="3" cy="13" r="1.4"/><circle cx="9" cy="13" r="1.4"/></svg>',
  up:     '<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 15l6-6 6 6"/></svg>',
  down:   '<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 9l6 6 6-6"/></svg>',
  plus:   '<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" d="M12 5v14M5 12h14"/></svg>',
  pct:    '<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path stroke-linecap="round" d="M19 5L5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/></svg>',
  x:      '<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/></svg>',
};

let dv = null;            // devis courant (lignes / échéancier : quantités en chaînes saisies)
let dvMode = 'edit';      // 'edit' | 'preview'
let dvSaveTimer = null;
let dvSaving = null;      // promesse de la sauvegarde en cours
let dvDirty = false;
let dvErrors = {};        // erreurs de validation renvoyées par l'API (clé → message)
let dvDragIdx = null;

const isFinalise = () => dv.statut === 'finalise';
const emetteur   = () => DEVIS_EMETTEURS[dv.entreprise] || Object.values(DEVIS_EMETTEURS)[0];
const numStr     = n => (n === null || n === undefined ? '' : String(n).replace('.', ','));
// Type de remise envoyé à l'API seulement si une valeur est saisie (sinon pas de remise)
const remiseTypeOut = (type, valeur) => (devisParseNum(valeur) ? type : null);
const computeAll = () => devisCompute(dv.lignes, dv.taux_tva, dv.remise_type, dv.remise_valeur);

function fromServer(d) {
  return {
    ...d,
    remise_type: d.remise_type || 'pct', // type affiché par défaut dans le sélecteur % / €
    remise_valeur: numStr(d.remise_valeur),
    lignes: d.lignes.map(l => ({
      ...l, unite: devisUnite(l.unite), quantite: numStr(l.quantite), prix_unitaire: numStr(l.prix_unitaire),
      remise_valeur: numStr(l.remise_valeur),
    })),
    echeancier: (d.echeancier || []).map(e => ({ libelle: e.libelle, pourcentage: numStr(e.pourcentage) })),
  };
}

function toPayload() {
  return {
    numero: dv.numero, entreprise: dv.entreprise, date_devis: dv.date_devis, date_validite: dv.date_validite || '',
    client_nom: dv.client_nom, client_adresse: dv.client_adresse, chantier_adresse: dv.chantier_adresse,
    objet: dv.objet, taux_tva: dv.taux_tva, moyen_reglement: dv.moyen_reglement,
    date_limite_reglement: dv.date_limite_reglement || '', mentions: dv.mentions,
    remise_type: remiseTypeOut(dv.remise_type, dv.remise_valeur), remise_valeur: devisParseNum(dv.remise_valeur),
    echeancier: dv.echeancier.map(e => ({ libelle: e.libelle, pourcentage: devisParseNum(e.pourcentage) ?? 0 })),
    lignes: dv.lignes.map(l => ({
      type: l.type, designation: l.designation, unite: l.unite || '',
      quantite: devisParseNum(l.quantite), prix_unitaire: devisParseNum(l.prix_unitaire),
      remise_type: remiseTypeOut(l.remise_type, l.remise_valeur), remise_valeur: devisParseNum(l.remise_valeur),
    })),
  };
}

// Devis tel qu'il serait imprimé (nombres parsés) — utilisé par l'aperçu et l'impression.
function forDocument() {
  return { ...dv, ...toPayload(), statut: dv.statut };
}

// ── Sauvegarde ────────────────────────────────────────────────────────────────
function setSaveState(state, text) {
  const el = document.getElementById('dve-save-state');
  if (!el) return;
  el.className = `dve-save-state ${state}`;
  el.textContent = text;
}

function markDirty() {
  if (isFinalise()) return;
  dvDirty = true;
  setSaveState('dirty', 'Modifications non enregistrées');
  clearTimeout(dvSaveTimer);
  dvSaveTimer = setTimeout(saveNow, 1200);
}

async function saveNow() {
  clearTimeout(dvSaveTimer);
  if (dvSaving) { await dvSaving; }
  if (!dvDirty || isFinalise()) return true;
  dvDirty = false;
  setSaveState('saving', 'Enregistrement…');
  dvSaving = API.req('PUT', `/devis/${DEVIS_ID}`, toPayload())
    .then(saved => {
      dv.updated_at = saved.updated_at;
      if (dvErrors.numero) { delete dvErrors.numero; refreshInvalid(); }
      if (!dvDirty) {
        const t = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
        setSaveState('', `Enregistré à ${t}`);
      }
      return true;
    })
    .catch(e => {
      dvDirty = true;
      dvErrors = { ...dvErrors, ...(e.errors || {}) };
      refreshInvalid();
      setSaveState('error', e.errors?.numero || e.message || 'Erreur d\'enregistrement');
      return false;
    })
    .finally(() => { dvSaving = null; });
  return dvSaving;
}

window.addEventListener('beforeunload', e => {
  if (dvDirty || dvSaving) { saveNow(); e.preventDefault(); e.returnValue = ''; }
});
document.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveNow(); }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'p') { e.preventDefault(); doPrint(); }
});

// ── Rendu ─────────────────────────────────────────────────────────────────────
function renderAll() {
  const root = document.getElementById('dve-root');
  const e = emetteur();
  root.style.setProperty('--dv-c1', e.couleur);
  root.style.setProperty('--dv-c2', e.couleur2);
  document.title = `Devis ${dv.numero} — Portail`;

  const showEditor = !isFinalise() && dvMode === 'edit';
  root.innerHTML = `
    ${renderTopbar()}
    <div class="dve-layout px-3 py-4 sm:px-6 sm:py-5 ${showEditor ? '' : 'is-preview'}">
      <div id="dve-main" class="min-w-0">${showEditor ? renderPaper() : `<div class="dv-preview-wrap">${renderDevisDocument(forDocument(), e)}</div>`}</div>
      <aside class="dve-side flex flex-col gap-4" id="dve-side">${renderSide(showEditor)}</aside>
    </div>`;

  if (showEditor) {
    renderLines();
    autosizeAll();
  }
  refreshComputed();
  refreshInvalid();
  fitPreview();
}

// Aperçu A4 (210 mm) réduit pour tenir dans la largeur disponible (mobile / tablette)
function fitPreview() {
  const wrap = document.querySelector('.dv-preview-wrap');
  const doc = wrap?.querySelector('.dvd');
  if (!doc) return;
  doc.style.zoom = '';
  const sheetW = doc.querySelector('.dvd-sheet').offsetWidth;
  const z = Math.min(1, wrap.clientWidth / sheetW);
  if (z < 1) doc.style.zoom = z.toFixed(3);
}
window.addEventListener('resize', () => fitPreview());

function renderTopbar() {
  const fin = isFinalise();
  return `
  <div class="dve-topbar px-4 sm:px-6 py-3 flex items-center gap-3 flex-wrap">
    <a href="/devis.php" class="dv-icon-btn" title="Retour aux devis"><span class="w-5 h-5">${DVE_ICON.back}</span></a>
    <div class="flex items-center gap-2 min-w-0">
      <span class="text-sm text-gray-500">Devis</span>
      ${fin
        ? `<span class="font-bold text-gray-900 text-lg">${esc(dv.numero)}</span>`
        : `<input id="dve-numero" data-field="numero" value="${esc(dv.numero)}" class="dve-field dve-field-lg" style="width:180px;margin-left:0" title="Numéro du devis (modifiable)">`}
      <span class="dv-status dv-status-${dv.statut}">${fin ? 'Finalisé' : 'Brouillon'}</span>
    </div>
    <span id="dve-save-state" class="dve-save-state">${fin && dv.finalise_at ? `Finalisé le ${devisFmtDate(dv.finalise_at.slice(0, 10))}` : 'Enregistré'}</span>
    <div class="flex-1"></div>
    <div class="flex items-center gap-2 flex-wrap">
      ${fin ? '' : `<button type="button" class="dve-btn" data-act="toggle-mode">${dvMode === 'edit' ? DVE_ICON.eye + 'Aperçu' : DVE_ICON.edit + 'Modifier'}</button>`}
      <button type="button" class="dve-btn" data-act="print" title="Imprimer (Ctrl/Cmd + P)">${DVE_ICON.print}Imprimer</button>
      <button type="button" class="dve-btn" data-act="pdf">${DVE_ICON.download}Télécharger PDF</button>
      ${fin
        ? `<button type="button" class="dve-btn" data-act="duplicate">${DVE_ICON.copy}Dupliquer</button>
           <button type="button" class="dve-btn" data-act="reopen">${DVE_ICON.unlock}Repasser en brouillon</button>`
        : `<button type="button" class="dve-btn dve-btn-primary" data-act="finalise">${DVE_ICON.check}Finaliser</button>`}
    </div>
  </div>`;
}

function renderPaper() {
  const e = emetteur();
  return `
  <div class="dve-paper">
    <div class="px-4 pt-5 pb-5 sm:px-8 sm:pt-6 flex flex-wrap justify-between gap-x-6 gap-y-4">
      <div>
        <img src="${esc(e.logo)}" alt="${esc(e.raison_sociale)}" style="height:54px;max-width:240px;object-fit:contain;object-position:left">
        <div class="text-xs text-gray-500 mt-2 leading-relaxed">${esc(e.adresse).replace(/\n/g, '<br>')}${e.telephone ? `<br>Tél. ${esc(e.telephone)}` : ''}</div>
      </div>
      <div class="grid gap-x-4 gap-y-1 items-center" style="grid-template-columns:auto minmax(0,150px)">
        <label class="dve-label" style="margin:0" for="dve-date">Date du devis</label>
        <input id="dve-date" type="date" data-field="date_devis" value="${esc(dv.date_devis)}" class="dve-field" style="margin-left:0">
        <label class="dve-label" style="margin:0" for="dve-validite">Valable jusqu'au</label>
        <input id="dve-validite" type="date" data-field="date_validite" value="${esc(dv.date_validite || '')}" class="dve-field" style="margin-left:0">
      </div>
    </div>

    <div class="px-4 sm:px-8 grid gap-4 md:grid-cols-2">
      <div class="dve-box">
        <label class="dve-label">Adresse du chantier</label>
        <input data-field="chantier_adresse" value="${esc(dv.chantier_adresse)}" class="dve-field" placeholder="82 rue Faidherbe, Mouvaux">
        <label class="dve-label mt-2">Objet du devis</label>
        <input data-field="objet" value="${esc(dv.objet)}" class="dve-field font-semibold" placeholder="Aménagement commerce">
      </div>
      <div class="dve-box" style="background:#fff">
        <label class="dve-label">Client</label>
        <input data-field="client_nom" value="${esc(dv.client_nom)}" class="dve-field dve-field-lg" placeholder="Nom du client">
        <textarea data-field="client_adresse" rows="2" class="dve-field" placeholder="Adresse&#10;Code postal Ville">${esc(dv.client_adresse)}</textarea>
      </div>
    </div>

    <div class="dve-lines-wrap px-2 sm:px-5 pt-6 pb-2">
      <div class="dve-lines-head">
        <span></span><span>Réf.</span><span>Désignation</span><span>Unité</span>
        <span style="text-align:right">Qté</span><span style="text-align:right">P.U. HT</span><span style="text-align:right">Montant HT</span><span></span>
      </div>
      <div id="dve-lines"></div>
      <div class="dve-add-bar">
        <button type="button" data-act="add" data-type="article">${DVE_ICON.plus}Article</button>
        <button type="button" data-act="add" data-type="section">${DVE_ICON.plus}Section</button>
        <button type="button" data-act="add" data-type="texte">${DVE_ICON.plus}Texte libre</button>
      </div>
    </div>

    <div class="px-4 sm:px-8 py-5 grid gap-6 md:grid-cols-2 items-end" style="border-top:1px solid var(--c-card-border);margin-top:12px">
      <div>
        <label class="dve-label">Mentions en bas de devis</label>
        <textarea data-field="mentions" rows="2" class="dve-field text-sm">${esc(dv.mentions)}</textarea>
      </div>
      <div id="dve-paper-totals" class="text-sm"></div>
    </div>
  </div>`;
}

function lineHtml(l, i, r) {
  const actions = `
    <div class="dve-line-actions">
      <button type="button" class="dv-icon-btn dve-touch-only" data-line-act="up" title="Monter">${DVE_ICON.up}</button>
      <button type="button" class="dv-icon-btn dve-touch-only" data-line-act="down" title="Descendre">${DVE_ICON.down}</button>
      ${l.type === 'article' ? `<button type="button" class="dv-icon-btn${l.remise_type ? ' active' : ''}" data-line-act="remise" title="Remise sur la ligne">${DVE_ICON.pct}</button>` : ''}
      <button type="button" class="dv-icon-btn" data-line-act="dup" title="Dupliquer la ligne">${DVE_ICON.dup}</button>
      <button type="button" class="dv-icon-btn danger" data-line-act="del" title="Supprimer la ligne">${DVE_ICON.trash}</button>
    </div>`;
  const handle = `<div class="dve-handle" data-handle title="Glisser pour déplacer">${DVE_ICON.grip}</div>`;

  if (l.type === 'section') {
    return `<div class="dve-line dve-line-section" data-idx="${i}">
      ${handle}<div class="dve-ref" data-ref>${r.ref}</div>
      <div class="dve-section-span"><input data-lf="designation" value="${esc(l.designation)}" class="dve-field" placeholder="Titre de la section (ex. Gros œuvre / démolition)"></div>
      <div class="dve-amount" data-amount>${devisFmtEur(r.sousTotal)}</div>
      ${actions}
    </div>`;
  }
  if (l.type === 'texte') {
    return `<div class="dve-line dve-line-texte" data-idx="${i}">
      ${handle}<div></div>
      <div class="dve-texte-span"><textarea data-lf="designation" rows="1" class="dve-field" placeholder="Texte libre (remarque, précision…)">${esc(l.designation)}</textarea></div>
      ${actions}
    </div>`;
  }
  return `<div class="dve-line" data-idx="${i}">
    ${handle}<div class="dve-ref" data-ref>${r.ref}</div>
    <textarea data-lf="designation" rows="1" class="dve-field" placeholder="Désignation de l'ouvrage">${esc(l.designation)}</textarea>
    <input data-lf="unite" value="${esc(l.unite)}" list="dve-unites" class="dve-field" placeholder="Unité" title="Unité">
    <input data-lf="quantite" value="${esc(l.quantite)}" inputmode="decimal" class="dve-field dve-num" placeholder="Qté" title="Quantité">
    <input data-lf="prix_unitaire" value="${esc(l.prix_unitaire)}" inputmode="decimal" class="dve-field dve-num" placeholder="P.U. HT" title="Prix unitaire HT">
    <div class="dve-amount" data-amount></div>
    ${actions}
    ${l.remise_type ? `
    <div class="dve-remise-row">
      <span>Remise</span>
      <div class="dve-seg">${remiseSeg(l.remise_type, 'data-line-act="remise-type"')}</div>
      <input data-lf="remise_valeur" value="${esc(l.remise_valeur)}" inputmode="decimal" class="dve-field dve-num" placeholder="0" title="Remise sur la ligne">
      <span class="dve-remise-amount" data-remise-amount></span>
      <button type="button" class="dv-icon-btn" data-line-act="remise-del" title="Retirer la remise">${DVE_ICON.x}</button>
    </div>` : ''}
  </div>`;
}

// Sélecteur % / € (remise de ligne ou globale) ; `attr` porte l'action déclenchée au clic
function remiseSeg(type, attr) {
  return [['pct', '%'], ['montant', '€']].map(([v, label]) =>
    `<button type="button" ${attr} data-value="${v}" class="${type === v ? 'active' : ''}">${label}</button>`).join('');
}

function renderLines() {
  const box = document.getElementById('dve-lines');
  if (!box) return;
  const { rows } = computeAll();
  let html = '';
  dv.lignes.forEach((l, i) => {
    html += lineHtml(l, i, rows[i]);
    const next = dv.lignes[i + 1];
    // Fin de section : raccourci « + article » dans cette section
    if (rows.some((r, j) => j <= i && r.type === 'section') && (!next || next.type === 'section')) {
      html += `<button type="button" class="dve-add-in-section" data-act="add-in-section" data-after="${i}">${DVE_ICON.plus}Ajouter un article</button>`;
    }
  });
  box.innerHTML = html || `<div class="text-center text-sm text-gray-400 py-10">Aucune ligne — ajoutez une section ou un article ci-dessous.</div>`;
  box.querySelectorAll('textarea').forEach(autosize);
}

function renderSide(showEditor) {
  const totals = `
    <div class="dve-total-card">
      <div class="text-xs uppercase tracking-wider font-semibold opacity-75 mb-2">Total du devis</div>
      <div class="row" data-remise-only><span>Total HT avant remise</span><span data-total="ht-brut"></span></div>
      <div class="row" data-remise-only><span data-total="remise-label"></span><span data-total="remise"></span></div>
      <div class="row"><span data-total="ht-label">Total HT</span><span data-total="ht"></span></div>
      <div class="row"><span data-total="tva-label"></span><span data-total="tva"></span></div>
      <div class="ttc"><span class="text-sm">Total TTC</span><strong data-total="ttc"></strong></div>
    </div>`;

  if (!showEditor) {
    const info = isFinalise()
      ? `<div class="card p-4 text-sm text-gray-600 leading-relaxed">
           <div class="font-semibold text-gray-900 mb-1">Devis finalisé</div>
           Prêt à être envoyé au client. Pour le modifier, repassez-le en brouillon — ou dupliquez-le pour en faire une variante.
         </div>`
      : `<div class="card p-4 text-sm text-gray-600">Aperçu du rendu imprimé. Le filigrane « Brouillon » disparaît une fois le devis finalisé.</div>`;
    return totals + info + renderSideInfos();
  }

  return `
    ${totals}
    <div class="card p-4">
      <label class="dve-label">Entreprise</label>
      <div class="dve-ent-switch">
        ${Object.entries(DEVIS_EMETTEURS).map(([k, e]) => `
          <button type="button" data-act="entreprise" data-value="${esc(k)}" class="${dv.entreprise === k ? 'active' : ''}" title="${esc(k)}">
            <img src="${esc(e.logo)}" alt="${esc(k)}"></button>`).join('')}
      </div>
      <label class="dve-label mt-4">Taux de TVA</label>
      <div class="dve-tva-switch">
        ${[20, 10, 5.5, 0].map(t => `<button type="button" data-act="tva" data-value="${t}" class="${Number(dv.taux_tva) === t ? 'active' : ''}">${String(t).replace('.', ',')} %</button>`).join('')}
      </div>
      <label class="dve-label mt-4" for="dve-remise">Remise globale (sur le total HT)</label>
      <div class="flex items-center gap-2">
        <div class="dve-seg" id="dve-remise-seg">${remiseSeg(dv.remise_type, 'data-act="remise-type"')}</div>
        <input id="dve-remise" data-field="remise_valeur" value="${esc(dv.remise_valeur)}" inputmode="decimal" class="dve-input" style="text-align:right" placeholder="Aucune">
      </div>
    </div>

    <div class="card p-4">
      <div class="font-semibold text-gray-900 text-sm mb-3">Règlement</div>
      <label class="dve-label">Moyen de règlement</label>
      <input data-field="moyen_reglement" value="${esc(dv.moyen_reglement)}" class="dve-input mb-3">
      <label class="dve-label">Date limite de règlement</label>
      <input type="date" data-field="date_limite_reglement" value="${esc(dv.date_limite_reglement || '')}" class="dve-input mb-3">
      <div class="flex items-center justify-between mb-1.5">
        <label class="dve-label" style="margin:0">Échéancier</label>
        <span id="dve-ech-sum" class="text-xs font-semibold"></span>
      </div>
      <div id="dve-ech">${renderEcheancier()}</div>
      <button type="button" data-act="ech-add" class="text-xs font-medium mt-1 hover:underline" style="color:var(--c-accent-dark)">+ Ajouter une échéance</button>
    </div>

    <div class="card p-4">
      <div class="font-semibold text-gray-900 text-sm mb-2">Avant de finaliser</div>
      <div id="dve-checklist"></div>
    </div>`;
}

function renderSideInfos() {
  return `<div class="card p-4 text-xs text-gray-500 leading-relaxed">
    Créé le ${devisFmtDate((dv.created_at || '').slice(0, 10))}<br>
    Dernière modification le ${devisFmtDate((dv.updated_at || '').slice(0, 10))}
  </div>`;
}

function renderEcheancier() {
  return dv.echeancier.map((e, i) => `
    <div class="dve-ech-line" data-ech="${i}">
      <input data-ef="libelle" value="${esc(e.libelle)}" class="dve-input" placeholder="Libellé">
      <input data-ef="pourcentage" value="${esc(e.pourcentage)}" inputmode="decimal" class="dve-input" style="text-align:right" placeholder="%">
      <button type="button" class="dv-icon-btn danger" style="width:22px;height:22px" data-act="ech-del" title="Retirer">${DVE_ICON.x}</button>
    </div>`).join('') || '<div class="text-xs text-gray-400 mb-1">Aucune échéance</div>';
}

// Met à jour références, montants, totaux, checklist sans re-render (préserve le focus).
function refreshComputed() {
  const { rows, htBrut, remise, ht, tva, ttc } = computeAll();
  const remiseLabel = `Remise${dv.remise_type === 'pct' && remise ? ' ' + devisRemiseLabel('pct', dv.remise_valeur) : ''}`;

  document.querySelectorAll('#dve-lines .dve-line').forEach(el => {
    const r = rows[Number(el.dataset.idx)];
    if (!r) return;
    const ref = el.querySelector('[data-ref]');
    if (ref) ref.textContent = r.ref;
    const rem = el.querySelector('[data-remise-amount]');
    if (rem) rem.textContent = r.remise ? `−${devisFmtEur(r.remise)} (brut ${devisFmtEur(r.brut)})` : '';
    const amt = el.querySelector('[data-amount]');
    if (!amt) return;
    const v = r.type === 'section' ? r.sousTotal : r.montant;
    amt.textContent = v === null ? '—' : devisFmtEur(v);
    amt.classList.toggle('empty', v === null || (r.type === 'section' && !v));
  });

  const set = (k, v) => document.querySelectorAll(`[data-total="${k}"]`).forEach(el => { el.textContent = v; });
  set('ht-brut', devisFmtEur(htBrut));
  set('remise-label', remiseLabel);
  set('remise', `−${devisFmtEur(remise)}`);
  set('ht-label', remise ? 'Total HT net' : 'Total HT');
  document.querySelectorAll('[data-remise-only]').forEach(el => { el.hidden = !remise; });
  set('ht', devisFmtEur(ht));
  set('tva-label', `TVA ${devisFmtNum(devisParseNum(dv.taux_tva))} %`);
  set('tva', devisFmtEur(tva));
  set('ttc', devisFmtEur(ttc));

  const paperTotals = document.getElementById('dve-paper-totals');
  if (paperTotals) {
    paperTotals.innerHTML = (remise ? `
      <div class="flex justify-between py-1 text-gray-600"><span>Total HT avant remise</span><span class="tabular-nums">${devisFmtEur(htBrut)}</span></div>
      <div class="flex justify-between py-1 dvd-remise"><span>${remiseLabel}</span><span class="tabular-nums">−${devisFmtEur(remise)}</span></div>` : '') + `
      <div class="flex justify-between py-1 text-gray-600"><span>Total HT${remise ? ' net' : ''}</span><span class="tabular-nums">${devisFmtEur(ht)}</span></div>
      <div class="flex justify-between py-1 text-gray-600"><span>TVA ${devisFmtNum(devisParseNum(dv.taux_tva))} %</span><span class="tabular-nums">${devisFmtEur(tva)}</span></div>
      <div class="flex justify-between py-2 mt-1 font-bold text-base" style="border-top:2px solid var(--dv-c1);color:var(--dv-c1)"><span>Total TTC</span><span class="tabular-nums">${devisFmtEur(ttc)}</span></div>`;
  }

  const sumEl = document.getElementById('dve-ech-sum');
  const pctSum = dv.echeancier.reduce((s, e) => s + (devisParseNum(e.pourcentage) || 0), 0);
  if (sumEl) {
    const ok = !dv.echeancier.length || Math.abs(pctSum - 100) < 0.001;
    sumEl.textContent = dv.echeancier.length ? `${devisFmtNum(pctSum)} %` : '';
    sumEl.style.color = ok ? '#3E9B6A' : '#B7791F';
  }

  const checklist = document.getElementById('dve-checklist');
  if (checklist) {
    const articles = dv.lignes.filter(l => l.type === 'article');
    const checks = [
      ['Client renseigné', dv.client_nom.trim() !== ''],
      ['Objet du devis renseigné', dv.objet.trim() !== ''],
      ['Au moins un article', articles.length > 0],
      ['Articles désignés et chiffrés', articles.length > 0 && articles.every(l =>
        l.designation.trim() && devisParseNum(l.quantite) !== null && devisParseNum(l.prix_unitaire) !== null)],
      ['Sections titrées', dv.lignes.every(l => l.type !== 'section' || l.designation.trim())],
      ['Remises inférieures aux montants', rows.every(r => r.montant === null || r.montant >= 0) && ht >= 0],
      ['Échéancier à 100 %', !dv.echeancier.length || Math.abs(pctSum - 100) < 0.001],
    ];
    checklist.innerHTML = checks.map(([label, ok]) =>
      `<div class="dve-check ${ok ? 'ok' : ''}"><span class="dot"></span>${label}</div>`).join('');
  }
}

// Applique les erreurs API (clés "client_nom", "lignes.3.designation"…) sur les champs.
function refreshInvalid() {
  document.querySelectorAll('.dve-field.invalid, .dve-input.invalid').forEach(el => el.classList.remove('invalid'));
  Object.keys(dvErrors).forEach(key => {
    const m = key.match(/^lignes\.(\d+)\.(\w+)$/);
    if (m) {
      const line = document.querySelector(`#dve-lines .dve-line[data-idx="${m[1]}"]`);
      const sel = m[2] === 'montant' ? '[data-lf="quantite"], [data-lf="prix_unitaire"]' : `[data-lf="${m[2]}"]`;
      line?.querySelectorAll(sel).forEach(el => el.classList.add('invalid'));
    } else {
      document.querySelector(`[data-field="${key}"]`)?.classList.add('invalid');
    }
  });
}

// Tailwind (CDN) applique son preflight après le premier rendu : on recalcule aussi au
// chargement complet et au redimensionnement (la largeur change le nombre de lignes).
function autosizeAll() {
  document.querySelectorAll('#dve-root textarea.dve-field').forEach(autosize);
}
window.addEventListener('load', autosizeAll);
window.addEventListener('resize', autosizeAll);

function autosize(ta) {
  if (CSS.supports?.('field-sizing', 'content')) return;
  ta.style.height = 'auto';
  ta.style.height = ta.scrollHeight + 2 + 'px';
}

// ── Lignes : ajout / suppression / déplacement ────────────────────────────────
function newLine(type) {
  if (type === 'section') return { type, designation: '', unite: '', quantite: '', prix_unitaire: '' };
  if (type === 'texte')   return { type, designation: '', unite: '', quantite: '', prix_unitaire: '' };
  return { type: 'article', designation: '', unite: 'Forfait', quantite: '1', prix_unitaire: '' };
}

function insertLine(index, line, focusField = 'designation') {
  dv.lignes.splice(index, 0, line);
  dvErrors = {};
  renderLines();
  refreshComputed();
  markDirty();
  const el = document.querySelector(`#dve-lines .dve-line[data-idx="${index}"] [data-lf="${focusField}"]`);
  el?.focus();
  el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

// Bloc déplacé : une section emporte ses articles/textes jusqu'à la section suivante.
function blockRange(idx) {
  if (dv.lignes[idx].type !== 'section') return [idx, idx];
  let end = idx;
  while (end + 1 < dv.lignes.length && dv.lignes[end + 1].type !== 'section') end++;
  return [idx, end];
}

function moveLine(from, to /* index d'insertion dans le tableau d'origine */) {
  const [start, end] = blockRange(from);
  if (to >= start && to <= end + 1) return;
  const block = dv.lignes.splice(start, end - start + 1);
  const insertAt = to > end ? to - block.length : to;
  dv.lignes.splice(insertAt, 0, ...block);
  dvErrors = {};
  renderLines();
  refreshComputed();
  markDirty();
}

// Boutons monter / descendre (écrans tactiles, où le glisser-déposer HTML5 ne fonctionne pas).
// Une section saute par-dessus le bloc voisin entier.
function moveLineStep(idx, dir) {
  const isSection = dv.lignes[idx].type === 'section';
  let to;
  if (dir < 0) {
    if (idx === 0) return;
    if (!isSection) to = idx - 1;
    else {
      to = idx - 1;
      while (to > 0 && dv.lignes[to].type !== 'section') to--;
    }
  } else {
    const [, end] = blockRange(idx);
    if (end + 1 >= dv.lignes.length) return;
    to = isSection ? blockRange(end + 1)[1] + 1 : idx + 2;
  }
  moveLine(idx, to);
}

// ── Actions ───────────────────────────────────────────────────────────────────
function doPrint() {
  printDevis(forDocument(), emetteur());
}

// PDF généré dans le navigateur à partir de l'état affiché (devis_pdf.js)
async function doDownloadPdf(btn) {
  btn.disabled = true;
  const label = btn.innerHTML;
  btn.innerHTML = `<span class="w-4 h-4 border-2 rounded-full animate-spin spinner"></span>Génération…`;
  try { await downloadDevisPdf(forDocument(), emetteur()); }
  finally { btn.disabled = false; btn.innerHTML = label; }
}

async function doFinalise() {
  const ok = await saveNow();
  if (!ok) { UI.toast('Corrigez les erreurs avant de finaliser', 'error'); return; }
  try {
    const d = await API.req('PUT', `/devis/${DEVIS_ID}/statut`, { statut: 'finalise' });
    dv = fromServer(d);
    dvErrors = {};
    dvMode = 'preview';
    renderAll();
    UI.toast('Devis finalisé — prêt à être envoyé', 'success');
  } catch (e) {
    dvErrors = e.errors || {};
    if (dvMode !== 'edit') { dvMode = 'edit'; renderAll(); } else { refreshInvalid(); }
    const n = Object.keys(dvErrors).length;
    UI.toast(n ? `${e.message} : ${Object.values(dvErrors)[0]}${n > 1 ? ` (+${n - 1})` : ''}` : e.message, 'error');
    document.querySelector('.dve-field.invalid')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
}

function doReopen() {
  openModal(`
    <h3 class="text-base font-bold text-gray-900 mb-2">Repasser en brouillon ?</h3>
    <p class="text-sm text-gray-600 mb-5">Le devis <strong>${esc(dv.numero)}</strong> redeviendra modifiable. S'il a déjà été envoyé au client,
      pensez plutôt à le <strong>dupliquer</strong> pour garder une trace de la version envoyée.</p>
    <div class="flex justify-end gap-2">
      <button type="button" class="dve-btn" onclick="closeModal()">Annuler</button>
      <button type="button" class="dve-btn" id="dve-confirm-dup">${DVE_ICON.copy}Dupliquer</button>
      <button type="button" class="dve-btn dve-btn-primary" id="dve-confirm-reopen">Repasser en brouillon</button>
    </div>`);
  document.getElementById('dve-confirm-dup').addEventListener('click', () => { closeModal(); doDuplicate(); });
  document.getElementById('dve-confirm-reopen').addEventListener('click', async () => {
    try {
      dv = fromServer(await API.req('PUT', `/devis/${DEVIS_ID}/statut`, { statut: 'brouillon' }));
      closeModal();
      dvMode = 'edit';
      renderAll();
      UI.toast('Devis repassé en brouillon', 'success');
    } catch (e) { UI.toast(e.message, 'error'); }
  });
}

async function doDuplicate() {
  await saveNow();
  try {
    const d = await API.post(`/devis/${DEVIS_ID}/dupliquer`);
    window.location.href = `/devis_edit.php?id=${d.id}`;
  } catch (e) { UI.toast(e.message, 'error'); }
}

// ── Événements (délégation sur la racine, rendue une seule fois) ─────────────
function bindEvents() {
  const root = document.getElementById('dve-root');

  root.addEventListener('input', e => {
    const t = e.target;
    if (t.tagName === 'TEXTAREA') autosize(t);

    if (t.dataset.field) {
      dv[t.dataset.field] = t.value;
      if (dvErrors[t.dataset.field]) { delete dvErrors[t.dataset.field]; t.classList.remove('invalid'); }
    } else if (t.dataset.lf) {
      const idx = Number(t.closest('.dve-line').dataset.idx);
      if (t.dataset.lf === 'unite' && devisUnite(t.value) !== t.value.trim()) t.value = devisUnite(t.value);
      dv.lignes[idx][t.dataset.lf] = t.value;
      t.classList.remove('invalid');
    } else if (t.dataset.ef) {
      const idx = Number(t.closest('[data-ech]').dataset.ech);
      dv.echeancier[idx][t.dataset.ef] = t.value;
    } else {
      return;
    }
    refreshComputed();
    markDirty();
  });

  root.addEventListener('keydown', e => {
    const t = e.target;
    // Entrée sur Qté / P.U. → nouvel article juste en dessous
    if (e.key === 'Enter' && (t.dataset.lf === 'prix_unitaire' || t.dataset.lf === 'quantite' || t.dataset.lf === 'unite')) {
      e.preventDefault();
      const idx = Number(t.closest('.dve-line').dataset.idx);
      insertLine(idx + 1, newLine('article'));
    }
    if (e.key === 'Enter' && t.dataset.lf === 'designation' && t.tagName === 'INPUT') {
      e.preventDefault();
      const idx = Number(t.closest('.dve-line').dataset.idx);
      insertLine(idx + 1, newLine('article'));
    }
  });

  root.addEventListener('click', e => {
    const lineAct = e.target.closest('[data-line-act]');
    if (lineAct) {
      const idx = Number(lineAct.closest('.dve-line').dataset.idx);
      if (lineAct.dataset.lineAct === 'del') {
        dv.lignes.splice(idx, 1);
        dvErrors = {};
        renderLines(); refreshComputed(); markDirty();
      } else if (lineAct.dataset.lineAct === 'dup') {
        insertLine(idx + 1, { ...dv.lignes[idx] });
      } else if (lineAct.dataset.lineAct === 'up' || lineAct.dataset.lineAct === 'down') {
        moveLineStep(idx, lineAct.dataset.lineAct === 'up' ? -1 : 1);
      } else if (lineAct.dataset.lineAct === 'remise') {
        if (!dv.lignes[idx].remise_type) {
          dv.lignes[idx].remise_type = 'pct';
          dv.lignes[idx].remise_valeur = '';
          renderLines(); refreshComputed(); refreshInvalid();
        }
        document.querySelector(`#dve-lines .dve-line[data-idx="${idx}"] [data-lf="remise_valeur"]`)?.focus();
      } else if (lineAct.dataset.lineAct === 'remise-type') {
        dv.lignes[idx].remise_type = lineAct.dataset.value;
        lineAct.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('active', b === lineAct));
        refreshComputed(); markDirty();
      } else if (lineAct.dataset.lineAct === 'remise-del') {
        dv.lignes[idx].remise_type = null;
        dv.lignes[idx].remise_valeur = '';
        delete dvErrors[`lignes.${idx}.remise_valeur`];
        renderLines(); refreshComputed(); refreshInvalid(); markDirty();
      }
      return;
    }

    const act = e.target.closest('[data-act]');
    if (!act) return;
    switch (act.dataset.act) {
      case 'add':            insertLine(dv.lignes.length, newLine(act.dataset.type)); break;
      case 'add-in-section': insertLine(Number(act.dataset.after) + 1, newLine('article')); break;
      case 'toggle-mode':    dvMode = dvMode === 'edit' ? 'preview' : 'edit'; renderAll(); break;
      case 'print':          doPrint(); break;
      case 'pdf':            doDownloadPdf(act); break;
      case 'finalise':       doFinalise(); break;
      case 'reopen':         doReopen(); break;
      case 'duplicate':      doDuplicate(); break;
      case 'entreprise':
        dv.entreprise = act.dataset.value;
        renderAll(); markDirty(); break;
      case 'tva':
        dv.taux_tva = Number(act.dataset.value);
        document.querySelectorAll('[data-act="tva"]').forEach(b => b.classList.toggle('active', b === act));
        refreshComputed(); markDirty(); break;
      case 'remise-type':
        dv.remise_type = act.dataset.value;
        document.querySelectorAll('[data-act="remise-type"]').forEach(b => b.classList.toggle('active', b === act));
        refreshComputed(); markDirty(); break;
      case 'ech-add':
        dv.echeancier.push({ libelle: '', pourcentage: '' });
        document.getElementById('dve-ech').innerHTML = renderEcheancier();
        document.querySelector(`[data-ech="${dv.echeancier.length - 1}"] [data-ef="libelle"]`)?.focus();
        refreshComputed(); markDirty(); break;
      case 'ech-del':
        dv.echeancier.splice(Number(act.closest('[data-ech]').dataset.ech), 1);
        document.getElementById('dve-ech').innerHTML = renderEcheancier();
        refreshComputed(); markDirty(); break;
    }
  });

  // ── Glisser-déposer (via la poignée uniquement, pour ne pas gêner la sélection de texte)
  root.addEventListener('mousedown', e => {
    const h = e.target.closest('[data-handle]');
    if (h) h.closest('.dve-line').draggable = true;
  });
  root.addEventListener('mouseup', () => {
    if (dvDragIdx === null) document.querySelectorAll('.dve-line[draggable="true"]').forEach(el => { el.draggable = false; });
  });
  root.addEventListener('dragstart', e => {
    const line = e.target.closest?.('.dve-line');
    if (!line) return;
    dvDragIdx = Number(line.dataset.idx);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(dvDragIdx));
    const [s, end] = blockRange(dvDragIdx);
    for (let i = s; i <= end; i++) document.querySelector(`.dve-line[data-idx="${i}"]`)?.classList.add('dragging');
  });
  const clearDrop = () => document.querySelectorAll('.drop-before, .drop-after').forEach(el => el.classList.remove('drop-before', 'drop-after'));
  root.addEventListener('dragover', e => {
    if (dvDragIdx === null) return;
    const line = e.target.closest('.dve-line');
    if (!line) return;
    e.preventDefault();
    clearDrop();
    const rect = line.getBoundingClientRect();
    line.classList.add(e.clientY < rect.top + rect.height / 2 ? 'drop-before' : 'drop-after');
  });
  root.addEventListener('drop', e => {
    if (dvDragIdx === null) return;
    const line = e.target.closest('.dve-line');
    if (!line) return;
    e.preventDefault();
    const idx = Number(line.dataset.idx);
    const to = line.classList.contains('drop-before') ? idx : idx + 1;
    clearDrop();
    moveLine(dvDragIdx, to);
  });
  root.addEventListener('dragend', () => {
    dvDragIdx = null;
    clearDrop();
    document.querySelectorAll('.dve-line').forEach(el => { el.draggable = false; el.classList.remove('dragging'); });
  });
}

async function init() {
  document.getElementById('dve-unites').innerHTML = DEVIS_UNITES.map(u => `<option value="${u}">`).join('');
  try {
    dv = fromServer(await API.get(`/devis/${DEVIS_ID}`));
  } catch (e) {
    document.getElementById('dve-root').innerHTML =
      `<div class="p-10 text-center text-gray-500">${esc(e.message)} — <a href="/devis.php" class="underline">retour aux devis</a></div>`;
    return;
  }
  dvMode = isFinalise() ? 'preview' : 'edit';
  bindEvents();
  renderAll();
}

init();
