// ── Devis : export PDF vectoriel généré dans le navigateur ────────────────────
// jsPDF + jspdf-autotable (CDN, cf. devis.php / devis_edit.php) : aucun service serveur.
// Mise en page calquée sur renderDevisDocument() (devis_doc.js), en millimètres.

const DVP = { W: 210, H: 297, ML: 13, MR: 13, MT: 12, MB: 20 };
const DVP_DARK  = [31, 41, 55];
const DVP_GREY  = [107, 114, 128];
const DVP_MUTED = [138, 143, 152];
const DVP_LINE  = [229, 231, 235];

function dvpRgb(hex) {
  const n = parseInt(String(hex).replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
// Teinte claire : mélange de la couleur avec du blanc (pct = part de couleur)
function dvpTint(hex, pct) {
  return dvpRgb(hex).map(c => Math.round(255 - (255 - c) * pct));
}
// Les polices standard PDF (WinAnsi) n'ont pas les espaces fines d'Intl fr-FR
function dvpTxt(s) {
  return String(s ?? '').replace(/[   ]/g, ' ');
}
const dvpEur = n => dvpTxt(devisFmtEur(n));
const dvpNum = n => dvpTxt(devisFmtNum(n));

// Logo (webp) → PNG redimensionné via canvas, jsPDF ne lisant que PNG/JPEG
async function dvpLoadImage(src, maxPx = 900) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const scale = Math.min(1, maxPx / img.naturalWidth);
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * scale);
  c.height = Math.round(img.naturalHeight * scale);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return { data: c.toDataURL('image/png'), ratio: img.naturalWidth / img.naturalHeight };
}

function dvpFont(doc, size, style = 'normal', color = DVP_DARK) {
  doc.setFont('helvetica', style);
  doc.setFontSize(size);
  doc.setTextColor(...color);
}
const dvpLh = (size, factor = 1.4) => size * 0.3528 * factor; // hauteur de ligne en mm

// Libellé gris à gauche, valeur à droite, sur une largeur donnée. Renvoie le y suivant.
function dvpKv(doc, x, y, w, label, value, size = 8.5) {
  dvpFont(doc, size, 'normal', DVP_GREY);
  doc.text(dvpTxt(label), x, y);
  dvpFont(doc, size, 'normal', DVP_DARK);
  const lines = doc.splitTextToSize(dvpTxt(value), w * 0.62);
  doc.text(lines, x + w, y, { align: 'right' });
  return y + dvpLh(size) * lines.length + 0.6;
}

function dvpLabel(doc, x, y, text, c1) {
  dvpFont(doc, 6.8, 'bold', c1);
  doc.text(dvpTxt(text).toUpperCase(), x, y, { charSpace: 0.35 });
}

async function buildDevisPdf(devis, emetteur) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const { W, H, ML, MR, MT, MB } = DVP;
  const CW = W - ML - MR;
  const c1 = dvpRgb(emetteur.couleur);
  const { rows, htBrut, remise, ht, tva, ttc } = devisCompute(devis.lignes, devis.taux_tva, devis.remise_type, devis.remise_valeur);
  const colRemise = rows.some(r => r.remise); // colonne « Remise » seulement si utilisée
  const nCols = colRemise ? 7 : 6;
  const DVP_RED = [180, 35, 24];

  doc.setProperties({
    title: `Devis ${devis.numero}`,
    subject: devis.objet || '',
    author: emetteur.raison_sociale || '',
    creator: 'Portail Gestion SARL Moncomble',
  });

  // ── En-tête ────────────────────────────────────────────────────────────────
  let yLeft = MT;
  try {
    const logo = await dvpLoadImage(emetteur.logo);
    const lw = Math.min(75, 20 * logo.ratio);
    const lh = lw / logo.ratio;
    doc.addImage(logo.data, 'PNG', ML, MT, lw, lh);
    yLeft = MT + lh + 5;
  } catch {
    dvpFont(doc, 14, 'bold', c1);
    doc.text(dvpTxt(emetteur.raison_sociale), ML, MT + 8);
    yLeft = MT + 14;
  }
  dvpFont(doc, 8.5, 'normal', [75, 85, 99]);
  const addr = [...(emetteur.adresse || '').split('\n'),
    emetteur.telephone && `Tél. ${emetteur.telephone}`, emetteur.email].filter(Boolean);
  addr.forEach(l => { doc.text(dvpTxt(l), ML, yLeft); yLeft += dvpLh(8.5, 1.45); });

  dvpFont(doc, 30, 'bold', c1);
  doc.text('DEVIS', W - MR, MT + 10, { align: 'right' });
  dvpFont(doc, 11, 'bold');
  doc.text(dvpTxt(`N° ${devis.numero}`), W - MR, MT + 17, { align: 'right' });
  let yRight = MT + 24;
  yRight = dvpKv(doc, W - MR - 58, yRight, 58, 'Date', devisFmtDate(devis.date_devis));
  if (devis.date_validite) yRight = dvpKv(doc, W - MR - 58, yRight, 58, "Valable jusqu'au", devisFmtDate(devis.date_validite));

  // ── Encadrés Chantier / Objet et Client ────────────────────────────────────
  const boxY = Math.max(yLeft, yRight) + 6;
  const rightW = 82, gap = 6, leftW = CW - rightW - gap, pad = 5;

  dvpFont(doc, 9.5, 'bold');
  const chantierLines = doc.splitTextToSize(dvpTxt(devis.chantier_adresse || '—'), leftW - 2 * pad);
  const objetLines    = doc.splitTextToSize(dvpTxt(devis.objet || '—'), leftW - 2 * pad);
  dvpFont(doc, 11, 'bold');
  const clientNom = doc.splitTextToSize(dvpTxt(devis.client_nom || '—'), rightW - 2 * pad);
  dvpFont(doc, 9.5, 'normal');
  const clientAdr = doc.splitTextToSize(dvpTxt(devis.client_adresse || ''), rightW - 2 * pad);

  const leftH  = pad + 3 + chantierLines.length * dvpLh(9.5) + 5 + objetLines.length * dvpLh(9.5) + pad;
  const rightH = pad + 3 + clientNom.length * dvpLh(11) + 1 + clientAdr.length * dvpLh(9.5) + pad;
  const boxH = Math.max(leftH, rightH, 28);

  doc.setFillColor(...dvpTint(emetteur.couleur2, 0.12));
  doc.roundedRect(ML, boxY, leftW, boxH, 2.5, 2.5, 'F');
  doc.setDrawColor(217, 220, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(ML + leftW + gap, boxY, rightW, boxH, 2.5, 2.5, 'S');

  let y = boxY + pad + 1.5;
  dvpLabel(doc, ML + pad, y, 'Chantier', c1);
  y += 4.2;
  dvpFont(doc, 9.5, 'bold');
  doc.text(chantierLines, ML + pad, y);
  y += chantierLines.length * dvpLh(9.5) + 3.2;
  dvpLabel(doc, ML + pad, y, 'Objet du devis', c1);
  y += 4.2;
  dvpFont(doc, 9.5, 'bold');
  doc.text(objetLines, ML + pad, y);

  const cx = ML + leftW + gap + pad;
  y = boxY + pad + 1.5;
  dvpLabel(doc, cx, y, 'Client', c1);
  y += 5;
  dvpFont(doc, 11, 'bold');
  doc.text(clientNom, cx, y);
  y += clientNom.length * dvpLh(11) + 0.6;
  dvpFont(doc, 9.5, 'normal');
  doc.text(clientAdr, cx, y);

  // ── Tableau des lignes ─────────────────────────────────────────────────────
  const secStyle = { fillColor: dvpTint(emetteur.couleur2, 0.16), textColor: c1, fontStyle: 'bold', lineWidth: 0 };
  const body = rows.map(r => {
    if (r.type === 'section') {
      return [
        { content: r.ref, styles: secStyle },
        { content: dvpTxt(r.designation || 'Section sans titre').toUpperCase(), colSpan: nCols - 2, styles: secStyle },
        { content: dvpEur(r.sousTotal), styles: { ...secStyle, halign: 'right' } },
      ];
    }
    if (r.type === 'texte') {
      return ['', { content: dvpTxt(r.designation), colSpan: nCols - 1, styles: { fontStyle: 'italic', textColor: [75, 85, 99] } }];
    }
    const pu = devisParseNum(r.prix_unitaire);
    const cells = [
      r.ref, dvpTxt(r.designation), dvpTxt(devisUnite(r.unite)), dvpNum(devisParseNum(r.quantite)),
      pu !== null ? dvpEur(pu) : '', r.montant !== null ? dvpEur(r.montant) : '',
    ];
    if (colRemise) {
      cells.splice(5, 0, r.remise ? { content: '-' + dvpTxt(devisRemiseLabel(r.remise_type, r.remise_valeur)), styles: { textColor: DVP_RED } } : '');
    }
    return cells;
  });

  const head = ['RÉF.', 'DÉSIGNATION', 'UNITÉ', 'QTÉ', 'P.U. HT', 'MONTANT HT'];
  const colStyles = [
    { cellWidth: 11, textColor: DVP_GREY },
    { cellWidth: 'auto' },
    { cellWidth: 16, halign: 'center' },
    { cellWidth: 16, halign: 'right' },
    { cellWidth: 24, halign: 'right' },
    { cellWidth: 27, halign: 'right', fontStyle: 'bold' },
  ];
  if (colRemise) {
    head.splice(5, 0, 'REMISE');
    colStyles.splice(5, 0, { cellWidth: 19, halign: 'right' });
  }
  const HEAD_ALIGN = colStyles.map(c => c.halign || 'left');
  HEAD_ALIGN[0] = 'center';
  doc.autoTable({
    startY: boxY + boxH + 7,
    head: [head],
    body: body.length ? body : [[{ content: 'Aucune ligne', colSpan: nCols, styles: { halign: 'center', textColor: DVP_MUTED } }]],
    theme: 'plain',
    margin: { left: ML, right: MR, top: MT + 4, bottom: MB + 2 },
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    styles: {
      font: 'helvetica', fontSize: 8.8, textColor: DVP_DARK, valign: 'top', overflow: 'linebreak',
      cellPadding: { top: 1.9, bottom: 1.9, left: 2, right: 2 },
      lineColor: [236, 237, 239], lineWidth: { bottom: 0.2 },
    },
    headStyles: { fillColor: c1, textColor: 255, fontStyle: 'bold', fontSize: 7.2, lineWidth: 0,
                  cellPadding: { top: 2.4, bottom: 2.4, left: 2, right: 2 } },
    columnStyles: Object.fromEntries(colStyles.map((c, i) => [i, c])),
    didParseCell: d => { if (d.section === 'head') d.cell.styles.halign = HEAD_ALIGN[d.column.index]; },
  });

  // ── Règlement + totaux (gardés ensemble, sur une nouvelle page si besoin) ──
  const totW = 70, condW = CW - totW - 8, tx = W - MR - totW;
  const echeancier = (devis.echeancier || []).filter(e => devisParseNum(e.pourcentage));
  const bankRows = emetteur.iban ? 3 : 0;
  const condRows = 1 + (devis.moyen_reglement ? 1 : 0) + (devis.date_limite_reglement ? 1 : 0) + echeancier.length + bankRows;
  const blockH = Math.max(condRows * 4.6 + 8, 32 + (remise ? 14 : 0)) + 7 + 34;

  y = doc.lastAutoTable.finalY + 7;
  if (y + blockH > H - MB) { doc.addPage(); y = MT + 4; }
  const blockTop = y;

  dvpLabel(doc, ML, y, 'Conditions de règlement', c1);
  y += 4.6;
  if (devis.moyen_reglement)       y = dvpKv(doc, ML, y, condW, 'Moyen', devis.moyen_reglement);
  if (devis.date_limite_reglement) y = dvpKv(doc, ML, y, condW, 'Date limite', devisFmtDate(devis.date_limite_reglement));
  if (echeancier.length) {
    y += 1;
    doc.setDrawColor(209, 213, 219);
    doc.setLineWidth(0.2);
    doc.setLineDashPattern([0.4, 0.6], 0);
    echeancier.forEach(e => {
      const pct = devisParseNum(e.pourcentage);
      dvpFont(doc, 8.5);
      doc.text(dvpTxt(e.libelle), ML, y);
      doc.text(`${dvpNum(pct)} %`, ML + condW - 30, y, { align: 'right' });
      doc.text(dvpEur(devisRound2(ttc * pct / 100)), ML + condW, y, { align: 'right' });
      doc.line(ML, y + 1.4, ML + condW, y + 1.4);
      y += 4.6;
    });
    doc.setLineDashPattern([], 0);
    y += 1.5;
  }
  if (emetteur.iban) {
    y = dvpKv(doc, ML, y, condW, 'Banque', emetteur.banque);
    y = dvpKv(doc, ML, y, condW, 'IBAN', emetteur.iban);
    y = dvpKv(doc, ML, y, condW, 'BIC', emetteur.bic);
  }
  const condEnd = y;

  y = blockTop;
  doc.setDrawColor(236, 237, 239);
  doc.setLineWidth(0.2);
  const totRows = remise ? [
    ['Total HT avant remise', dvpEur(htBrut)],
    [dvpTxt(`Remise${devis.remise_type === 'pct' ? ' ' + devisRemiseLabel('pct', devis.remise_valeur) : ''}`), '-' + dvpEur(remise), DVP_RED],
    ['Total HT net', dvpEur(ht)],
  ] : [['Total HT', dvpEur(ht)]];
  totRows.push([`TVA ${dvpNum(devisParseNum(devis.taux_tva))} %`, dvpEur(tva)]);
  totRows.forEach(([l, v, color]) => {
    dvpFont(doc, 9.5, 'normal', color || DVP_GREY);
    doc.text(l, tx + 3, y + 1);
    dvpFont(doc, 9.5, 'normal', color || DVP_DARK);
    doc.text(v, tx + totW - 3, y + 1, { align: 'right' });
    doc.line(tx, y + 3.2, tx + totW, y + 3.2);
    y += 7;
  });
  doc.setFillColor(...c1);
  doc.roundedRect(tx, y - 1, totW, 11, 2, 2, 'F');
  dvpFont(doc, 9.5, 'bold', [255, 255, 255]);
  doc.text('Total TTC', tx + 3.5, y + 5.8);
  dvpFont(doc, 13, 'bold', [255, 255, 255]);
  doc.text(dvpEur(ttc), tx + totW - 3.5, y + 6, { align: 'right' });
  const totEnd = y + 11;

  // ── Mentions + bon pour accord ─────────────────────────────────────────────
  const sy = Math.max(condEnd, totEnd) + 6;
  doc.setDrawColor(184, 189, 198);
  doc.setLineWidth(0.35);
  doc.setLineDashPattern([1.2, 1], 0);
  doc.roundedRect(tx, sy, totW, 34, 2.5, 2.5, 'S');
  doc.setLineDashPattern([], 0);
  dvpLabel(doc, tx + 4, sy + 5, 'Bon pour accord', c1);
  dvpFont(doc, 7.5, 'normal', DVP_GREY);
  doc.text(doc.splitTextToSize('Date, signature du client précédée de la mention « Lu et approuvé, bon pour accord »', totW - 8), tx + 4, sy + 9.5);

  if (devis.mentions) {
    dvpFont(doc, 8, 'bold', [75, 85, 99]);
    const ml = doc.splitTextToSize(dvpTxt(devis.mentions).toUpperCase(), condW);
    doc.text(ml, ML, sy + 34 - (ml.length - 1) * dvpLh(8) - 1);
  }

  // ── Conditions générales (CGI puis CGV), 2 colonnes ────────────────────────
  const cgPage = (title, articles) => {
    doc.addPage();
    dvpFont(doc, 11, 'bold', c1);
    doc.text(dvpTxt(title).toUpperCase(), ML, MT + 6, { charSpace: 0.5 });
    doc.setDrawColor(...dvpRgb(emetteur.couleur2));
    doc.setLineWidth(0.6);
    doc.line(ML, MT + 9, W - MR, MT + 9);

    const colGap = 7, colW = (CW - colGap) / 2, top = MT + 15, size = 7.6, lh = dvpLh(size, 1.38);
    let col = 0;
    y = top;
    articles.forEach(([titre, texte], i) => {
      dvpFont(doc, size, 'bold');
      const head = doc.splitTextToSize(dvpTxt(`Article ${i + 1} – ${titre}`), colW);
      dvpFont(doc, size, 'normal');
      const lines = doc.splitTextToSize(dvpTxt(texte), colW);
      const h = (head.length + lines.length) * lh + 2.2;
      if (y + h > H - MB) {
        if (col === 0) { col = 1; y = top; }
        else { doc.addPage(); col = 0; y = MT + 4; }
      }
      const x = ML + col * (colW + colGap);
      dvpFont(doc, size, 'bold', [17, 24, 39]);
      doc.text(head, x, y, { lineHeightFactor: 1.38 });
      y += head.length * lh;
      dvpFont(doc, size, 'normal', [55, 65, 81]);
      doc.text(lines, x, y, { lineHeightFactor: 1.38 });
      y += lines.length * lh + 2.2;
    });
  };
  cgPage("Conditions générales d'intervention", DEVIS_CGI);
  cgPage('Conditions générales de vente', devisCgv(emetteur));

  // ── Sur chaque page : pied de page légal en bas, filigrane si brouillon ────
  const pages = doc.getNumberOfPages();
  const legal = dvpTxt(devisEmetteurLegal(emetteur));
  const draft = devis.statut !== 'finalise';
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    const fy = H - 11;
    doc.setDrawColor(...DVP_LINE);
    doc.setLineWidth(0.2);
    doc.line(ML, fy - 3, W - MR, fy - 3);
    dvpFont(doc, 7, 'normal', DVP_MUTED);
    doc.text(doc.splitTextToSize(legal, CW - 45), ML, fy);
    doc.text(dvpTxt(`Devis ${devis.numero} — page ${p} / ${pages}`), W - MR, fy, { align: 'right' });

    if (draft) {
      doc.saveGraphicsState();
      doc.setGState(new doc.GState({ opacity: 0.07 }));
      dvpFont(doc, 88, 'bold', [226, 75, 74]);
      const tw = doc.getTextWidth('BROUILLON'), a = 28 * Math.PI / 180;
      doc.text('BROUILLON', W / 2 - (tw / 2) * Math.cos(a), H * 0.45 + (tw / 2) * Math.sin(a), { angle: 28 });
      doc.restoreGraphicsState();
    }
  }

  return doc;
}

function devisPdfFilename(devis) {
  const name = `Devis ${devis.numero}${devis.client_nom ? ' - ' + devis.client_nom : ''}`;
  return name.replace(/[\\/:*?"<>|\r\n]+/g, ' ').trim() + '.pdf';
}

async function downloadDevisPdf(devis, emetteur) {
  if (!window.jspdf?.jsPDF) { UI.toast('Module PDF non chargé (connexion au CDN ?)', 'error'); return; }
  try {
    const doc = await buildDevisPdf(devis, emetteur);
    doc.save(devisPdfFilename(devis));
  } catch (e) {
    console.error(e);
    UI.toast('Génération du PDF impossible', 'error');
  }
}
