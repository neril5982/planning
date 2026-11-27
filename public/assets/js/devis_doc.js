// ── Devis : calculs + rendu du document (A4) ──────────────────────────────────
// Partagé par l'éditeur (aperçu à l'écran) et l'impression (#print-view, cf. style.css).

const DEVIS_UNITES = ['Forfait', 'Ens', 'U', 'm²', 'm³', 'ml', 'h', 'j', 'kg', 't'];

// « m2 » / « m3 » (saisie clavier) → « m² » / « m³ »
function devisUnite(u) {
  return String(u ?? '').trim().replace(/^(c?m)\s*([23])$/i, (_, m, n) => m.toLowerCase() + (n === '2' ? '²' : '³'));
}

// Accepte "1 234,50", "1234.5", 12 → nombre ; vide/invalide → null
function devisParseNum(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = String(v).replace(/\s| | /g, '').replace(',', '.');
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const _fmtEur = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const _fmtNum = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 3 });
function devisFmtEur(n) { return _fmtEur.format(n || 0); }
function devisFmtNum(n) { return n === null || n === undefined ? '' : _fmtNum.format(n); }
function devisRound2(n) { return Math.round((n + Number.EPSILON) * 100) / 100; }

function devisFmtDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}
function devisFmtDateLong(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

// Montant de la remise sur une base HT : 'pct' = pourcentage, 'montant' = € déduits.
// Même calcul que devis_remise() côté API.
function devisRemise(base, type, valeur) {
  const v = devisParseNum(valeur);
  if (!type || !v) return 0;
  return devisRound2(type === 'pct' ? base * v / 100 : v);
}

// Libellé court d'une remise (« 10 % » / « 50,00 € »), '' si aucune
function devisRemiseLabel(type, valeur) {
  const v = devisParseNum(valeur);
  if (!type || !v) return '';
  return type === 'pct' ? `${devisFmtNum(v)} %` : devisFmtEur(v);
}

// Numérotation hiérarchique (section "1", articles "1.1", "1.2"…) + montants + sous-totaux.
// Montant d'un article = quantité × P.U. − remise de ligne ; la remise globale s'applique
// ensuite sur la somme des articles (htBrut) pour donner le total HT.
function devisCompute(lignes, tauxTva, remiseType = null, remiseValeur = null) {
  let sec = 0, art = 0, ht = 0;
  let currentSection = null;
  const rows = lignes.map(l => {
    const r = { ...l, ref: '', montant: null, brut: null, remise: 0 };
    if (l.type === 'section') {
      sec++; art = 0;
      r.ref = String(sec);
      r.sousTotal = 0;
      currentSection = r;
    } else if (l.type === 'article') {
      art++;
      r.ref = sec ? `${sec}.${art}` : String(art);
      const q = devisParseNum(l.quantite), pu = devisParseNum(l.prix_unitaire);
      if (q !== null && pu !== null) {
        r.brut = devisRound2(q * pu);
        r.remise = devisRemise(r.brut, l.remise_type, l.remise_valeur);
        r.montant = devisRound2(r.brut - r.remise);
      }
      ht += r.montant || 0;
      if (currentSection) currentSection.sousTotal += r.montant || 0;
    }
    return r;
  });
  rows.forEach(r => { if (r.type === 'section') r.sousTotal = devisRound2(r.sousTotal); });
  const htBrut = devisRound2(ht);
  const remise = devisRemise(htBrut, remiseType, remiseValeur);
  ht = devisRound2(htBrut - remise);
  const tva = devisRound2(ht * (devisParseNum(tauxTva) || 0) / 100);
  return { rows, htBrut, remise, ht, tva, ttc: devisRound2(ht + tva) };
}

// ── Conditions générales (texte repris du devis Excel Moncomble) ──────────────
const DEVIS_CGI = [
  ['Objet', "Les présentes Conditions Générales d'Intervention définissent les modalités d'exécution des travaux réalisés par l'entreprise. Toute commande implique leur acceptation sans réserve par le client."],
  ['Validité du devis', "Le devis est valable 30 jours à compter de sa date d'émission. Les prix indiqués sont établis selon les conditions économiques en vigueur à la date du devis."],
  ['Acceptation du devis', "Les travaux débuteront uniquement après : signature du devis avec la mention « Bon pour accord, daté, signé » ; versement de l'acompte éventuellement prévu ; obtention des autorisations administratives lorsque celles-ci sont nécessaires."],
  ['Nature des prestations', "Les travaux comprennent uniquement les prestations décrites dans le devis. Toute prestation supplémentaire fera l'objet d'un devis complémentaire ou d'un ordre de travaux signé par le client. Aucune prestation supplémentaire ne sera réalisée sans accord préalable."],
  ['Accès au chantier', "Le client s'engage à : permettre un accès libre au chantier ; fournir l'eau et l'électricité nécessaires aux travaux, sauf mention contraire ; garantir la disponibilité des locaux durant toute la durée du chantier ; retirer les objets fragiles, meubles ou équipements susceptibles d'être endommagés. Tout retard imputable au client pourra entraîner une prolongation du délai d'exécution."],
  ['Protection des lieux', "L'entreprise met en œuvre les protections nécessaires. Toutefois : les poussières liées aux travaux restent inévitables ; certaines nuisances sonores sont inhérentes au chantier ; les zones non concernées par les travaux doivent être protégées par le client lorsque cela est nécessaire."],
  ["Délais d'exécution", "Les délais sont donnés à titre indicatif. Ils pourront être prolongés notamment en cas de : intempéries ; rupture d'approvisionnement ; retard d'autres corps d'état ; modifications demandées par le client ; découverte de désordres cachés ; cas de force majeure. Aucune pénalité ne pourra être appliquée sans convention expresse."],
  ['Travaux imprévus', "Lors de travaux de rénovation, des désordres non visibles lors de l'établissement du devis peuvent apparaître (humidité, fissures, réseaux défectueux, supports non conformes, présence d'amiante ou de plomb, etc.). Ces travaux feront l'objet d'un devis complémentaire."],
  ['Supports existants', "L'entreprise ne peut être tenue responsable : de la mauvaise tenue de matériaux existants ; de défauts structurels ; de supports non conformes ; d'installations anciennes non apparentes. La préparation du support est réalisée dans les limites prévues au devis."],
  ['Réseaux existants', "Le client est tenu de signaler l'emplacement des réseaux électriques, conduites d'eau, gaz, chauffage, télécommunications et évacuations. L'entreprise ne pourra être tenue responsable d'un réseau non signalé ou inconnu."],
  ['Fournitures du client', "Lorsque certains matériaux sont fournis par le client : l'entreprise ne garantit ni leur qualité ni leur conformité ; les retards de livraison restent à la charge du client ; la garantie de l'entreprise ne couvre pas ces fournitures."],
  ['Nettoyage', "Le chantier est nettoyé en fin d'intervention. Le nettoyage comprend : enlèvement des gravats liés aux travaux ; balayage sommaire. Il ne comprend pas : nettoyage de vitres ; ménage complet ; remise en état après poussières fines. Sauf mention spécifique dans le devis."],
  ['Évacuation des déchets', "Les déchets issus des travaux sont évacués conformément à la réglementation, sauf indication contraire dans le devis."],
  ['Réception des travaux', "La réception intervient à la fin des travaux, contradictoirement avec le client. Toute réserve devra être formulée par écrit. Sans réserve, les travaux sont réputés acceptés."],
  ['Garantie', "Les travaux bénéficient des garanties légales applicables : garantie de parfait achèvement ; garantie biennale lorsqu'elle est applicable ; garantie décennale pour les ouvrages concernés. La garantie ne couvre pas : l'usure normale ; le défaut d'entretien ; les dégradations causées par un tiers ; une mauvaise utilisation."],
  ['Conditions de paiement', "Sauf disposition contraire : acompte de 30 % à la commande ; situations intermédiaires selon l'avancement ; solde à réception des travaux. Tout retard de paiement entraîne : intérêts de retard selon le taux légal majoré ; indemnité forfaitaire de recouvrement conformément à la réglementation lorsque celle-ci est applicable."],
  ['Suspension des travaux', "En cas de non-paiement d'une échéance, l'entreprise pourra suspendre les travaux jusqu'au règlement complet des sommes dues. Le délai d'exécution sera prolongé d'autant."],
  ['Responsabilité', "L'entreprise est responsable des dommages directement imputables à son intervention. Elle ne pourra être tenue responsable : des dommages indirects ; des pertes d'exploitation ; des défauts existants avant travaux ; des désordres provenant d'autres entreprises."],
  ['Force majeure', "L'entreprise ne pourra être tenue responsable des retards ou impossibilités d'exécution résultant d'un événement imprévisible et irrésistible."],
  ['Réserve de propriété', "Les matériaux fournis restent la propriété de l'entreprise jusqu'au paiement intégral des factures."],
  ['Contestations', "Toute réclamation devra être formulée par écrit dans un délai raisonnable après la découverte du désordre. À défaut d'accord amiable, le litige relèvera des juridictions territorialement compétentes."],
];

function devisCgv(emetteur) {
  const mediateur = (emetteur.mediateur || '').trim();
  return [
    ["Champ d'application", "Les présentes Conditions Générales de Vente (CGV) s'appliquent à tous les devis, commandes et travaux réalisés par l'entreprise. Toute commande implique l'acceptation sans réserve des présentes CGV."],
    ['Devis', "Les devis sont gratuits (sauf mention contraire) et valables pendant une durée de 30 jours à compter de leur date d'émission. Les prix sont exprimés en euros (€) hors taxes ou toutes taxes comprises selon le régime fiscal de l'entreprise."],
    ['Formation du contrat', "Le contrat est réputé conclu après : signature du devis ; mention « Bon pour accord » ; versement de l'acompte prévu."],
    ['Prix', "Les prix comprennent uniquement les prestations mentionnées au devis. Toute prestation supplémentaire fera l'objet d'un devis complémentaire accepté par le client."],
    ['Modalités de paiement', "Sauf disposition particulière : 30 % à la commande ; paiements intermédiaires selon l'avancement des travaux ; solde à la réception. Le paiement s'effectue par virement, chèque, espèces (dans les limites légales)."],
    ['Retard de paiement', "Tout retard entraîne de plein droit : des intérêts de retard au taux légal majoré, à compter du lendemain de la date d'échéance ; l'indemnité forfaitaire de recouvrement prévue par la réglementation, lorsqu'elle est applicable (notamment entre professionnels). L'entreprise se réserve le droit de suspendre les travaux jusqu'au paiement des sommes dues."],
    ['Délais', "Les délais sont donnés à titre indicatif. Ils peuvent être prolongés notamment en cas : d'intempéries ; de rupture d'approvisionnement ; de modification des travaux ; d'intervention d'autres entreprises ; de force majeure."],
    ['Rétractation', "Lorsque le client bénéficie d'un droit de rétractation en vertu des dispositions applicables (notamment en cas de contrat conclu hors établissement avec un consommateur), il dispose du délai légal prévu par le Code de la consommation. Si le client demande le démarrage des travaux avant la fin de ce délai, il en fait la demande expresse par écrit et reconnaît les conséquences prévues par la loi."],
    ['Garanties', "Les travaux bénéficient des garanties légales applicables. L'entreprise est couverte par une assurance responsabilité civile professionnelle et, le cas échéant, une assurance décennale pour les travaux concernés."],
    ['Réserve de propriété', "Les fournitures restent la propriété de l'entreprise jusqu'au paiement intégral des factures."],
    ['Responsabilité', "L'entreprise ne saurait être responsable : des dommages dus à un mauvais entretien ; des modifications réalisées par un tiers ; des défauts préexistants non visibles ; des dommages indirects."],
    ['Données personnelles', "Les informations recueillies sont utilisées uniquement dans le cadre de la relation commerciale et sont traitées conformément à la réglementation applicable en matière de protection des données."],
    ['Médiation de la consommation', "Conformément aux dispositions applicables, tout consommateur a le droit de recourir gratuitement à un médiateur de la consommation en vue de la résolution amiable d'un litige." + (mediateur ? ` Médiateur : ${mediateur}.` : '')],
    ['Tribunal compétent', "À défaut d'accord amiable, le litige sera porté devant la juridiction compétente selon les règles légales applicables."],
  ];
}

function devisArticlesHtml(list) {
  return list.map(([titre, texte], i) =>
    `<p class="dvd-art"><strong>Article ${i + 1} – ${esc(titre)} :</strong> ${esc(texte)}</p>`).join('');
}

function devisEmetteurLegal(e) {
  return [e.raison_sociale, (e.adresse || '').replace(/\n/g, ' – '),
          e.siret && `SIRET ${e.siret}`, e.rm_rcs, e.tva_intra && `TVA ${e.tva_intra}`]
    .filter(Boolean).join(' · ');
}

// Marges d'impression portées par le document lui-même : @page { margin: 0 } puis un cadre
// <table> dont le <thead>/<tfoot> (espaceur haut, pied de page légal) se répète sur chaque page.
// Les marges @page seules sont ignorées par Safari et par Chrome en « Marges : Aucune ».
function devisPrintPageStyle() {
  return '@page { size: A4 portrait; margin: 0; }';
}

// Le pied de page légal est en position fixe (répété en bas de chaque page imprimée) ; le
// <tfoot> vide réserve sa hauteur pour que le contenu ne passe jamais dessous.
function devisWrapSheetsForPrint(view, devis, emetteur) {
  const footer = document.createElement('div');
  footer.className = 'dvd-pf-fixed';
  footer.innerHTML = `<span>${esc(devisEmetteurLegal(emetteur))}</span><span>Devis ${esc(devis.numero)}</span>`;
  view.querySelector('.dvd')?.appendChild(footer);
  view.querySelectorAll('.dvd-sheet').forEach(sheet => {
    const frame = document.createElement('table');
    frame.className = 'dvd-print-frame';
    frame.innerHTML = `<thead><tr><td><div class="dvd-pf-top"></div></td></tr></thead>
      <tfoot><tr><td><div class="dvd-pf-bottom"></div></td></tr></tfoot>
      <tbody><tr><td class="dvd-pf-body"></td></tr></tbody>`;
    const body = frame.querySelector('.dvd-pf-body');
    while (sheet.firstChild) body.appendChild(sheet.firstChild);
    sheet.appendChild(frame);
  });
}

function renderDevisDocument(devis, emetteur) {
  const { rows, htBrut, remise, ht, tva, ttc } = devisCompute(devis.lignes, devis.taux_tva, devis.remise_type, devis.remise_valeur);
  const nl = s => esc(s).replace(/\n/g, '<br>');
  // Colonne « Remise » uniquement si au moins un article en porte une
  const colRemise = rows.some(r => r.remise);
  const nCols = colRemise ? 7 : 6;
  const brand = `--dv-c1:${emetteur.couleur};--dv-c2:${emetteur.couleur2}`;
  const draft = devis.statut !== 'finalise';

  const lignesHtml = rows.map(r => {
    if (r.type === 'section') {
      return `<tr class="dvd-row-section"><td class="dvd-ref">${r.ref}</td>
        <td colspan="${nCols - 2}">${esc(r.designation) || '<em>Section sans titre</em>'}</td>
        <td class="dvd-num">${devisFmtEur(r.sousTotal)}</td></tr>`;
    }
    if (r.type === 'texte') {
      return `<tr class="dvd-row-texte"><td></td><td colspan="${nCols - 1}">${nl(r.designation)}</td></tr>`;
    }
    return `<tr class="dvd-row-article">
      <td class="dvd-ref">${r.ref}</td>
      <td class="dvd-desig">${nl(r.designation)}</td>
      <td class="dvd-center">${esc(devisUnite(r.unite))}</td>
      <td class="dvd-num">${devisFmtNum(devisParseNum(r.quantite))}</td>
      <td class="dvd-num">${devisParseNum(r.prix_unitaire) !== null ? devisFmtEur(devisParseNum(r.prix_unitaire)) : ''}</td>
      ${colRemise ? `<td class="dvd-num dvd-remise">${r.remise ? '−' + devisRemiseLabel(r.remise_type, r.remise_valeur) : ''}</td>` : ''}
      <td class="dvd-num dvd-strong">${r.montant !== null ? devisFmtEur(r.montant) : ''}</td>
    </tr>`;
  }).join('');

  const echeancier = (devis.echeancier || []).filter(e => devisParseNum(e.pourcentage));
  const echeancierHtml = echeancier.length ? `
    <table class="dvd-echeancier">
      ${echeancier.map(e => `<tr><td>${esc(e.libelle)}</td><td class="dvd-num">${devisFmtNum(devisParseNum(e.pourcentage))} %</td>
        <td class="dvd-num">${devisFmtEur(devisRound2(ttc * devisParseNum(e.pourcentage) / 100))}</td></tr>`).join('')}
    </table>` : '';

  const banque = emetteur.iban ? `
    <div class="dvd-kv"><span>Banque</span><span>${esc(emetteur.banque)}</span></div>
    <div class="dvd-kv"><span>IBAN</span><span class="dvd-mono">${esc(emetteur.iban)}</span></div>
    <div class="dvd-kv"><span>BIC</span><span class="dvd-mono">${esc(emetteur.bic)}</span></div>` : '';

  return `
  <div class="dvd" style="${brand}">
    <section class="dvd-sheet">
      ${draft ? '<div class="dvd-watermark">BROUILLON</div>' : ''}
      <header class="dvd-header">
        <div class="dvd-emetteur">
          <img src="${esc(emetteur.logo)}" alt="${esc(emetteur.raison_sociale)}" class="dvd-logo">
          <div class="dvd-emetteur-lines">
            ${nl(emetteur.adresse)}
            ${emetteur.telephone ? `<br>Tél. ${esc(emetteur.telephone)}` : ''}
            ${emetteur.email ? `<br>${esc(emetteur.email)}` : ''}
          </div>
        </div>
        <div class="dvd-title-block">
          <div class="dvd-title">Devis</div>
          <div class="dvd-numero">N° ${esc(devis.numero)}</div>
          <div class="dvd-meta">
            <div class="dvd-kv"><span>Date</span><span>${devisFmtDate(devis.date_devis)}</span></div>
            ${devis.date_validite ? `<div class="dvd-kv"><span>Valable jusqu'au</span><span>${devisFmtDate(devis.date_validite)}</span></div>` : ''}
          </div>
        </div>
      </header>

      <div class="dvd-parties">
        <div class="dvd-box dvd-box-soft">
          <div class="dvd-label">Chantier</div>
          <div class="dvd-strong">${esc(devis.chantier_adresse) || '—'}</div>
          <div class="dvd-label" style="margin-top:3mm">Objet du devis</div>
          <div class="dvd-strong">${esc(devis.objet) || '—'}</div>
        </div>
        <div class="dvd-box dvd-box-client">
          <div class="dvd-label">Client</div>
          <div class="dvd-client-nom">${esc(devis.client_nom) || '—'}</div>
          <div>${nl(devis.client_adresse)}</div>
        </div>
      </div>

      <table class="dvd-table">
        <colgroup><col style="width:11mm"><col><col style="width:16mm"><col style="width:16mm"><col style="width:24mm">${colRemise ? '<col style="width:19mm">' : ''}<col style="width:27mm"></colgroup>
        <thead><tr>
          <th>Réf.</th><th style="text-align:left">Désignation</th><th>Unité</th>
          <th class="dvd-num">Qté</th><th class="dvd-num">P.U. HT</th>${colRemise ? '<th class="dvd-num">Remise</th>' : ''}<th class="dvd-num">Montant HT</th>
        </tr></thead>
        <tbody>${lignesHtml || `<tr><td colspan="${nCols}" class="dvd-center" style="padding:8mm;color:#9CA3AF">Aucune ligne</td></tr>`}</tbody>
      </table>

      <div class="dvd-bottom">
        <div class="dvd-conditions">
          <div class="dvd-label">Conditions de règlement</div>
          ${devis.moyen_reglement ? `<div class="dvd-kv"><span>Moyen</span><span>${esc(devis.moyen_reglement)}</span></div>` : ''}
          ${devis.date_limite_reglement ? `<div class="dvd-kv"><span>Date limite</span><span>${devisFmtDate(devis.date_limite_reglement)}</span></div>` : ''}
          ${echeancierHtml}
          ${banque}
        </div>
        <div class="dvd-totaux">
          ${remise ? `
          <div class="dvd-kv"><span>Total HT avant remise</span><span>${devisFmtEur(htBrut)}</span></div>
          <div class="dvd-kv dvd-remise"><span>Remise${devis.remise_type === 'pct' ? ' ' + devisRemiseLabel('pct', devis.remise_valeur) : ''}</span><span>−${devisFmtEur(remise)}</span></div>` : ''}
          <div class="dvd-kv"><span>Total HT${remise ? ' net' : ''}</span><span>${devisFmtEur(ht)}</span></div>
          <div class="dvd-kv"><span>TVA ${devisFmtNum(devisParseNum(devis.taux_tva))} %</span><span>${devisFmtEur(tva)}</span></div>
          <div class="dvd-ttc"><span>Total TTC</span><span>${devisFmtEur(ttc)}</span></div>
        </div>
      </div>

      <div class="dvd-signature-row">
        <div class="dvd-mentions">${nl(devis.mentions)}</div>
        <div class="dvd-signature">
          <div class="dvd-label">Bon pour accord</div>
          <div class="dvd-signature-hint">Date, signature du client précédée de la mention « Lu et approuvé, bon pour accord »</div>
        </div>
      </div>
    </section>

    <section class="dvd-sheet dvd-sheet-cg">
      <h2 class="dvd-cg-title">Conditions générales d'intervention</h2>
      <div class="dvd-cg-cols">${devisArticlesHtml(DEVIS_CGI)}</div>
    </section>

    <section class="dvd-sheet dvd-sheet-cg">
      <h2 class="dvd-cg-title">Conditions générales de vente</h2>
      <div class="dvd-cg-cols">${devisArticlesHtml(devisCgv(emetteur))}</div>
    </section>
  </div>`;
}

// Rendu imprimable dans `view`. Résout quand les images sont chargées.
function renderDevisForPrint(view, devis, emetteur) {
  view.innerHTML = `<style>${devisPrintPageStyle()}</style>` + renderDevisDocument(devis, emetteur);
  devisWrapSheetsForPrint(view, devis, emetteur);
  const imgs = [...view.querySelectorAll('img')].filter(i => !i.complete);
  return Promise.all(imgs.map(i => new Promise(r => { i.onload = i.onerror = r; })));
}

// Imprime : rendu dans #print-view (masqué à l'écran, seul visible à l'impression).
function printDevis(devis, emetteur) {
  let view = document.getElementById('print-view');
  if (!view) {
    view = document.createElement('div');
    view.id = 'print-view';
    document.body.appendChild(view);
  }
  const prevTitle = document.title;
  document.title = `Devis ${devis.numero}${devis.client_nom ? ' - ' + devis.client_nom : ''}`; // nom du PDF proposé
  renderDevisForPrint(view, devis, emetteur).then(() => {
    window.print();
    document.title = prevTitle;
  });
}

