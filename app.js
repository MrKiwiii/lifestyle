/* Tenue West American, page web privée, version « Cartes ».
   Catalogue : catalogue.js ; rubriques du guide : guide.js (générés depuis le guide). Relevés plus récents : base partagée, collection
   « releves », un document par pièce (id « jean-r », « chaudes-m2 ») : { verifie, prix, prixDu, pre, promo: {p, fin, n, part} | null, ta,
   etat: 'ok'|'rupture'|'lien', nom, lien, boutique, d, perte, alt } ; seuls les champs présents remplacent ceux du catalogue.
   Nouveautés : collection « journal », documents { date, texte }.
   Choix et tailles de la propriétaire : document privé data/users/<id>/suivi ; tailles supposées : prive/tailles (propriétaire seule).
   Toute autre personne (lien partagé) règle les siens, gardés sur son appareil. */
(function () {
'use strict';
const C = window.CATALOGUE, G = window.GUIDE;
const NB = ' ';
const VIEUX = 14; // jours après lesquels un prix est « à revérifier »
const NIVEAU = { r: 'Le meilleur', m: 'Moyen', p: 'Petit prix' };
const $ = (s, r) => (r || document).querySelector(s);

/* ------------------------------------------------------------------ texte, nombres, dates */
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const typo = (s) => String(s == null ? '' : s).replace(/'/g, '’').replace(/ ([:;!?»])/g, NB + '$1').replace(/« /g, '«' + NB)
  .replace(/(\d) (€|\$|%|mm|cm|h|oz)(?![\wÀ-ÿ])/g, '$1' + NB + '$2').replace(/(\d) (\d{3})(?!\d)/g, '$1' + NB + '$2');
const T = (s) => esc(typo(s));
const sur = (u) => (typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/.test(u)) ? u : null;
const sep = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, NB);
const eur = (n) => {
  const r = Math.round(n * 100) / 100, ent = Math.abs(r - Math.round(r)) < 0.005;
  const [a, b] = (ent ? String(Math.round(r)) : r.toFixed(2)).split('.');
  return sep(a) + (b ? ',' + b : '') + NB + '€';
};
const eur0 = (n) => eur(Math.round(n));
const entre = (a, b) => Math.round(a) === Math.round(b) ? eur0(a) : sep(Math.round(a)) + ' à ' + eur0(b);
const nombre = (s) => { const n = parseFloat(String(s).replace(/[^\d,.]/g, '').replace(',', '.')); return isFinite(n) && n >= 0 ? n : null; };
const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const auj = () => iso(new Date());
const estIso = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const jj = (s) => { if (!estIso(s)) return ''; const [a, m, j] = s.split('-'); return j + '/' + m + (a === auj().slice(0, 4) ? '' : '/' + a); };
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const enLettres = (s) => { const [a, m, j] = s.split('-').map(Number); return (j === 1 ? '1er' : j) + ' ' + MOIS[m - 1] + ' ' + a; };
const joursDepuis = (s) => estIso(s) ? Math.round((Date.parse(auj()) - Date.parse(s)) / 864e5) : 999;
const liste = (L, mot) => L.length < 2 ? L.join('') : L.slice(0, -1).join(', ') + ' ' + (mot || 'et') + ' ' + L[L.length - 1];
const virg = (n) => String(n).replace('.', ',');
const maj = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const pl = (n, un, des) => n + ' ' + (n > 1 ? des : un);
const sansAccent = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const IC = (d) => '<svg class="ic" viewBox="0 0 18 18" aria-hidden="true"><path d="' + d + '" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
const GAUCHE = IC('M11 4L6 9l5 5'), DROITE = IC('M7 4l5 5-5 5'), BAS = IC('M4 7l5 5 5-5'), COCHE = IC('M3 9.5l4 4 8-9'), CROIX = IC('M5 5l8 8M13 5l-8 8'), COEUR = IC('M9 15.2C3.8 11.4 2.2 9.2 2.2 6.7A3.5 3.5 0 0 1 9 5.3a3.5 3.5 0 0 1 6.8 1.4C15.8 9.2 14.2 11.4 9 15.2z');
const retourHTML = (x) => '<a class="retour" href="' + esc(x.h) + '">' + GAUCHE + T(x.t) + '</a>', PLUS = { h: '#plus', t: 'Plus' };
// renvois d'une rubrique du guide à l'autre : {{20}}
const hrefRub = (id) => ({ mots: '#lexique-mots', marques: '#lexique', boutiques: '#boutiques' })[id] || '#guide-' + id;
const renvoi = (h) => h.replace(/\{\{(\w+)\}\}/g, (m, id) => G.titres[id] ? '<a href="' + hrefRub(id) + '">' + T(G.titres[id]) + '</a>' : '');
const TR = (s) => renvoi(T(s));
const HR = (h) => renvoi(typo(h)); // texte avec balises, contrôlé à la génération (p, ol, li, b)
const dehors = (u, txt, cl) => '<a' + (cl ? ' class="' + cl + '"' : '') + ' href="' + esc(u) + '" target="_blank" rel="noopener">' + txt + '</a>';

/* ------------------------------------------------------------------ catalogue + relevés */
// CHOIX : les clés proposées pour chaque besoin, dans l'ordre (r, m, p, et parfois r2, m2…) ; p.c = la clé, p.t = le niveau de budget
const BASE = Object.create(null), CHOIX = Object.create(null), BESOIN = Object.create(null), TENUE = Object.create(null);
C.pieces.forEach(p => { p.c = p.id.slice(p.b.length + 1); BASE[p.id] = p; (CHOIX[p.b] = CHOIX[p.b] || []).push(p.c); });
C.besoins.forEach(b => { BESOIN[b.id] = b; });
C.tenues.forEach(t => { TENUE[t.id] = t; });
const RUB = Object.assign(Object.create(null), G.rubriques);
const REL = {}; let JOURNAL = [];
const GROUPES = ['haut', 'bas', 'jean', 'pied', 'chausse', 'ceinture', 'tete', 'col', 'unique', 'texte'];
const cacheP = {};
function tailleSure(ta) {
  if (!ta || typeof ta !== 'object' || !GROUPES.includes(ta.g)) return null;
  const L = (x) => Array.isArray(x) ? x.slice(0, 60) : undefined;
  return { g: ta.g, l: L(ta.l), p: L(ta.p), n: typeof ta.n === 'string' ? ta.n : '', us: !!ta.us };
}
function piece(id) {
  if (cacheP[id]) return cacheP[id];
  const b = BASE[id], r = REL[id]; let o = b;
  if (r && estIso(r.verifie) && (!b.v || r.verifie >= b.v)) {
    o = Object.assign({}, b, { v: r.verifie, pd: estIso(r.prixDu) ? r.prixDu : null });
    if (typeof r.prix === 'number' && r.prix > 0) o.p = r.prix;
    if (typeof r.pre === 'string') o.pre = r.pre;
    if ('promo' in r) o.promo = r.promo && typeof r.promo.p === 'number' ? { p: r.promo.p, fin: estIso(r.promo.fin) ? r.promo.fin : null, n: String(r.promo.n || ''), part: !!r.promo.part } : null;
    if ('ta' in r) o.ta = tailleSure(r.ta);
    if (typeof r.nom === 'string') { if (r.nom !== b.n) delete o.co; o.n = r.nom; o.m = r.nom.split(/[ ,]/)[0]; if (b.m && r.nom.startsWith(b.m)) o.m = b.m; }
    if (sur(r.lien)) o.u = r.lien;
    if (typeof r.boutique === 'string') o.s = r.boutique;
    if (typeof r.d === 'string') o.d = r.d;
    if (typeof r.perte === 'string') o.perte = r.perte;
    if (Array.isArray(r.alt)) o.alt = r.alt.filter(a => a && a.l && sur(a.u)).map(a => [String(a.l), a.u]);
    if (r.etat === 'rupture' || r.etat === 'lien') o.etat = r.etat;
  }
  return (cacheP[id] = o);
}
const boutique = (s) => Object.prototype.hasOwnProperty.call(C.boutiques, s) ? C.boutiques[s] : { n: String(s) };
const promoActive = (p) => p.promo && (p.promo.fin ? auj() <= p.promo.fin : joursDepuis(p.v) <= 10) ? p.promo : null;
const prixDuJour = (p) => { const x = promoActive(p); return x && !x.part ? x.p : p.p; };
const prixTxt = (p) => (p.pre ? p.pre + ' ' : '') + eur(p.p);
const prixRond = (p) => (p.pre ? p.pre + ' ' : '') + eur0(p.p);
const parPaire = (p) => p.lot > 1 ? eur(p.p / p.lot) : '';
const lotTxt = (p) => p.lot > 1 ? 'Lot de ' + p.lot + ' paires, soit ' + parPaire(p) + ' la paire' : '';
// r2, m3… : un choix de plus, qui n'est pas la pièce retenue du guide
const niveauDe = (p) => p.c === p.t ? NIVEAU[p.t] : { r: 'Haut de gamme', m: NIVEAU.m, p: NIVEAU.p }[p.t];

/* ------------------------------------------------------------------ état enregistré */
// v 2 (22/12/2026) : garde = les modèles gardés avec le cœur, { 'boots-r': true } ; niveau = le budget réglé (r, m, p ou '') ; etat et paye se notent par modèle.
// tenues ne sert plus qu'à convertir une liste d'avant.
const DEFAUT = { v: 2, garde: {}, niveau: '', tenues: {}, choix: {}, etat: {}, paye: {}, opt: {}, tailles: {}, mesures: {}, budget: null, cibles: {}, soins: {} };
// PROPRIO : la page appartient à la personne qui regarde. SUPPOSEES : tailles supposées par le guide, lues dans la base
// (prive/tailles, réservé à la propriétaire) : elles ne sont pas dans le code, car la page peut être partagée.
let PROPRIO = false, SUPPOSEES = {}, INSTALLABLE = false;
function prendreSupposees(d) {
  const o = {};
  ['haut', 'bas', 'w', 'l', 'pied', 'ceinture', 'tete'].forEach(g => { o[g] = Array.isArray(d && d[g]) ? d[g].filter(x => typeof x === 'number' || typeof x === 'string').slice(0, 20) : []; });
  SUPPOSEES = o;
}
const estObjet = (x) => x && typeof x === 'object' && !Array.isArray(x);
function fusion(a, b) {
  const o = Object.assign({}, a);
  Object.keys(b || {}).forEach(k => { o[k] = estObjet(b[k]) && estObjet(o[k]) ? fusion(o[k], b[k]) : estObjet(b[k]) ? fusion({}, b[k]) : b[k]; });
  return o;
}
const vide = (o) => !o || Object.keys(o).length === 0;
let ETAT = fusion(DEFAUT, {});
// Avant la v 2, la liste était faite de tenues. Jamais touchée (la tenue de référence, cochée d'office), elle part vide ; personnalisée, elle garde
// exactement ses pièces. La conversion reste en mémoire et part avec le premier geste ; les anciens champs ne sont pas effacés.
let CONV = null;
function convertir(d) {
  const E = fusion(DEFAUT, d), tenues = fusion({ reference: true }, E.tenues), L = C.tenues.filter(t => tenues[t.id] === true), garde = {};
  const sienne = !tenues.reference || L.length > 1 || typeof E.budget === 'number' || ['choix', 'etat', 'opt'].some(k => Object.values(E[k]).some(Boolean));
  if (sienne) L.forEach(t => t.propres.concat(t.opt.filter(b => E.opt[b] === true)).forEach(b => { garde[b + '-' + (CHOIX[b].includes(E.choix[b]) ? E.choix[b] : 'r')] = true; }));
  return { v: 2, garde: fusion(garde, E.garde) };
}
function charger(d) { CONV = d && !(d.v >= 2) ? convertir(d) : null; return fusion(fusion(DEFAUT, d || {}), CONV || {}); }
const CLE = 'west-american-suivi', CLE_VU = 'west-american-vu';
// Dans un compte, la copie locale ne vit que le temps de l'onglet : rien ne reste sur un appareil prêté. Sans compte, elle reste sur l'appareil.
function lireLocal() {
  for (const nom of ['sessionStorage', 'localStorage']) { try { const s = window[nom].getItem(CLE); if (s) return JSON.parse(s); } catch (e) { /* stockage indisponible */ } }
  return null;
}
function ecrireLocal() { try { window[M.mode === 'local' ? 'localStorage' : 'sessionStorage'].setItem(CLE, JSON.stringify(ETAT)); } catch (e) { /* stockage indisponible */ } }
function oublierAppareil() { try { localStorage.removeItem(CLE); } catch (e) { /* stockage indisponible */ } }

const M = { ref: null, mode: 'ouverture', recu: false, existe: false, attente: {}, enVol: null, minuteur: 0, essais: 0 };
const MESSAGES = { ouverture: 'Ouverture…', ok: 'Enregistré dans ton compte', envoi: 'Enregistrement…', lent: 'Connexion lente', local: 'Enregistré sur cet appareil', souci: 'Pas encore enregistré' };
// l'état s'affiche au pied de la page ; en haut seulement s'il y a un souci
function statut(k) {
  M.statut = k; const souci = k === 'souci' || k === 'lent', al = $('#alerte-sync');
  $('#sync').textContent = MESSAGES[k];
  al.hidden = !souci; al.textContent = souci ? MESSAGES[k] : '';
}

function changer(patch, sansRendu) {
  ETAT = fusion(ETAT, patch);
  M.attente = fusion(M.attente, patch);
  ecrireLocal();
  if (!sansRendu) rendre(); else majNombre();
  planifier(700);
  if (patch.cibles) M.copie = true;
}
// Les prix suivis sont recopiés dans un document privé à part : la vérification du mois ne lit que celui-là.
async function copierCibles() {
  if (!M.copie || !M.base || M.mode !== 'compte') return;
  M.copie = false;
  const prix = {}; Object.keys(ETAT.cibles).forEach(id => { if (cibleDe(id)) prix[id] = cibleDe(id); });
  try { await M.base.doc('data/users/' + M.uid + '/cibles').set({ prix, maj: auj() }); } catch (e) { M.copie = true; }
}
function planifier(ms) {
  if (M.mode !== 'compte') return;
  clearTimeout(M.minuteur);
  M.minuteur = setTimeout(vider, ms);
}
async function vider() {
  if (M.mode !== 'compte' || !M.recu || M.enVol || vide(M.attente)) return;
  const lot = CONV ? fusion(CONV, M.attente) : M.attente; CONV = null; M.attente = {}; M.enVol = lot; statut('envoi');
  try {
    if (M.existe) await M.ref.update(lot);
    else { await M.ref.set(fusion(ETAT, {})); M.existe = true; }
    M.essais = 0; M.enVol = null;
    if (vide(M.attente)) { statut('ok'); copierCibles(); } else planifier(300);
  } catch (e) {
    M.enVol = null; M.attente = fusion(lot, M.attente); M.essais++;
    const code = e && e.code;
    // refus net d'une écriture bien formée : la personne ne peut pas écrire ici, ses choix restent sur l'appareil
    if (code === 'invalid_argument') { if (M.existe && M.essais < 3) { M.existe = false; planifier(400); statut('souci'); } else modeLocal(); }
    else if (M.essais < 5 && !['revoked', 'not_granted', 'capability_disabled', 'capability_removed', 'quota_exceeded'].includes(code)) { statut('souci'); planifier(2000 * M.essais + Math.random() * 1000); }
    else modeLocal();
  }
}
function modeLocal() { M.mode = 'local'; statut('local'); ecrireLocal(); }
// Sans compte Claude, claude.ai pose en bas de l'écran un bandeau « Connectez-vous » qui ne se ferme pas : au téléphone, les rubriques
// passent alors en haut. Le réglage est gardé sur l'appareil pour ne pas bouger à la visite suivante.
const CLE_HAUT = 'west-american-haut';
function rubriquesEnHaut(oui) {
  document.body.classList.toggle('sans-compte', oui);
  try { if (oui) localStorage.setItem(CLE_HAUT, '1'); else localStorage.removeItem(CLE_HAUT); } catch (e) { /* stockage indisponible */ }
}
async function connecter() {
  const use = window.claude && typeof window.claude.use === 'function' ? window.claude.use : null;
  if (!use) { rubriquesEnHaut(false); modeLocal(); rendreDoux(); return; }
  let db = null, user = null, id = null, ecrit = false;
  try {
    [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    if (user) { [id, PROPRIO] = await Promise.all([user.id(), user.isOwner()]); ecrit = PROPRIO || await user.canEdit(); }
  } catch (e) { /* indisponible */ }
  rubriquesEnHaut(!db);
  if (db) { suivreCatalogue(db); if (PROPRIO) suivrePrive(db); }
  // une personne invitée n'écrit pas dans la base : ses choix restent sur son appareil
  if (!db || !id || !ecrit) { modeLocal(); rendreDoux(); return; }
  M.base = db; M.uid = id;
  M.ref = db.doc('data/users/' + id + '/suivi'); M.mode = 'compte'; oublierAppareil(); rendreDoux();
  const lent = setTimeout(() => { if (!M.recu) statut('lent'); }, 10000);
  M.ref.onSnapshot((s) => {
    const cache = s.metadata && s.metadata.fromCache;
    if (s.exists) {
      M.existe = true;
      const neuf = fusion(fusion(charger(s.data() || {}), M.enVol || {}), M.attente);
      if (M.enVol && M.enVol.v) CONV = null; // la conversion est déjà en route
      if (JSON.stringify(neuf) !== JSON.stringify(ETAT)) { ETAT = neuf; ecrireLocal(); rendreDoux(); }
    }
    if (!cache) {
      clearTimeout(lent); M.recu = true;
      if (!M.enVol && vide(M.attente)) statut('ok'); else planifier(200);
    }
  }, () => { clearTimeout(lent); modeLocal(); });
}
function suivrePrive(db) {
  db.doc('prive/tailles').onSnapshot((s) => { if (s.exists) { prendreSupposees(s.data()); rendreDoux(); } }, () => { /* pas de tailles supposées */ });
}
function suivreCatalogue(db) {
  db.collection('releves').onSnapshot((q) => {
    Object.keys(REL).forEach(k => delete REL[k]); Object.keys(cacheP).forEach(k => delete cacheP[k]); Object.keys(cacheT).forEach(k => delete cacheT[k]);
    q.docs.forEach(d => { if (BASE[d.id]) REL[d.id] = d.data(); });
    rendreDoux();
  }, () => { /* le catalogue de la page reste affiché */ });
  db.collection('journal').onSnapshot((q) => {
    // la plus récente d'abord ; le même jour, l'identifiant le plus grand
    JOURNAL = q.docs.map(d => Object.assign({}, d.data(), { id: String(d.id) })).filter(x => estIso(x.date) && typeof x.texte === 'string').sort((a, b) => a.date + a.id < b.date + b.id ? 1 : -1).slice(0, 6);
    rendreDoux();
  }, () => { /* pas de nouveautés */ });
}

/* ------------------------------------------------------------------ lecture de l'état */
const choixDe = (b) => CHOIX[b].includes(ETAT.choix[b]) ? ETAT.choix[b] : 'r';
const idsDe = (b) => CHOIX[b].map(c => b + '-' + c);
const gardee = (id) => ETAT.garde[id] === true;
// etat et paye sont notés par modèle ; avant la v 2 ils l'étaient par sorte de pièce, pour le modèle choisi : ces notes-là restent lues
const parModele = (o, id) => o[id] !== undefined ? o[id] : BASE[id].c === choixDe(BASE[id].b) ? o[BASE[id].b] : undefined;
const etatP = (id) => { const e = parModele(ETAT.etat, id); return e === 'ai' || e === 'achete' ? e : ''; };
const payeP = (id) => { const n = parModele(ETAT.paye, id); return typeof n === 'number' ? n : piece(id).p; };
const etatDe = (b) => etatP(idsDe(b).find(etatP) || b + '-r');
const listeIds = () => C.pieces.map(p => p.id).filter(id => gardee(id) || etatP(id));
const aAcheter = () => listeIds().filter(id => !etatP(id));
const choisie = (b) => piece(b + '-' + choixDe(b));
const enPlus = (b) => ETAT.opt[b] === true || idsDe(b).some(id => gardee(id) || etatP(id)); // une pièce facultative compte dans une tenue dès qu'on la garde
const miennes = (g) => Array.isArray(ETAT.tailles[g]) ? ETAT.tailles[g] : SUPPOSEES[g] || [];
const confirmee = (g) => Array.isArray(ETAT.tailles[g]);
const besoinsDe = (t) => t.propres.concat(t.opt.filter(enPlus));
// les pièces d'une tenue dans l'ordre d'affichage : les facultatives comptées à leur place, les autres à la fin
function ordreTenue(t) {
  const L = [];
  t.propres.forEach(b => { L.push(b); t.opt.filter(o => enPlus(o) && BESOIN[o].apres === b).forEach(o => L.push(o)); });
  t.opt.filter(o => enPlus(o) && !L.includes(o)).forEach(o => L.push(o));
  return L.concat(t.opt.filter(o => !enPlus(o)));
}
const somme = (L, f) => L.reduce((a, b) => a + f(b), 0);
const resteDe = (L) => somme(L.filter(b => !etatDe(b)), b => choisie(b).p);
const promosDe = (L) => somme(L.filter(b => !etatDe(b)), b => choisie(b).p - prixDuJour(choisie(b)));

/* ------------------------------------------------------------------ tailles */
const valT = (x) => Array.isArray(x) ? x[1] : x;
const UNITE = { ceinture: ' cm', tete: ' cm' };
const libT = (g, x, us) => Array.isArray(x) ? virg(x[1]) + (us ? ' (' + x[0] + ' US)' : '') : typeof x === 'number' ? virg(x) + (UNITE[g] || '') : String(x);
const libMoi = (g, x) => typeof x === 'number' ? virg(x) + (UNITE[g] || '') : x;
// chaussettes : [étiquette, pointure mini, pointure maxi] ; une demi-pointure entre deux tailles va dans les deux
const plage = (e) => Array.isArray(e) && typeof e[1] === 'number' && typeof e[2] === 'number';
const chausseMoi = (e) => (miennes('pied') || []).some(x => x >= e[1] - 0.5 && x <= e[2] + 0.5);
const libChausse = (e) => /^\d\d-\d\d$/.test(e[0]) ? e[0] : e[0] + ' (' + virg(e[1]) + ' à ' + virg(e[2]) + ')';
// k : ok (en stock), doute (existe, stock non lu), non (pas dans ta taille), rien (à vérifier), sans (pas de taille) ; aller : proposer Mes tailles
function verdict(p) {
  const ta = p.ta;
  if (p.etat === 'rupture') return { k: 'non', x: 'Plus en stock' };
  if (p.etat === 'lien') return { k: 'non', x: 'Lien à revoir' };
  if (!ta) return { k: 'rien', x: 'Tailles à vérifier' };
  if (ta.g === 'unique') return { k: 'sans', x: 'Taille unique' };
  if (ta.g === 'texte') return { k: 'sans', x: ta.n };
  if (ta.g === 'col') {
    const c = nombre(ETAT.mesures.cou);
    if (!c) return { k: 'rien', x: 'Indique ton tour de cou', aller: true };
    const s = (ta.l || ta.p || []).find(x => x * 2.54 >= c - 0.3);
    return s ? { k: 'doute', x: 'Col ' + virg(s) + ' proposé pour ' + virg(c) + ' cm, stock non lu' } : { k: 'non', x: 'Pas de col assez large pour ' + virg(c) + ' cm' };
  }
  if (ta.g === 'jean') {
    const W = miennes('w'), L = miennes('l');
    if (!W.length) return { k: 'rien', x: 'Indique ta taille de jean', aller: true };
    const trouve = (src) => (src || []).filter(e => W.includes(e[0]) && (!e[1].length || !L.length || e[1].some(x => L.includes(x))))
      .map(e => 'W' + e[0] + (e[1].length && L.length ? ' L' + e[1].filter(x => L.includes(x)).join('/') : ''));
    const a = trouve(ta.l), b = trouve(ta.p);
    if (a.length) return { k: 'ok', x: 'En stock : ' + liste(a) };
    if (b.length) return { k: 'doute', x: 'Existe en ' + liste(b) + ', stock non lu' };
    const autre = (ta.l || []).concat(ta.p || []).filter(e => W.includes(e[0])).map(e => 'W' + e[0]);
    if (autre.length) return { k: 'non', x: liste(autre) + ' existe, mais pas en L' + L.join('/') };
    return { k: 'non', x: 'Rien en ' + liste(W.map(w => 'W' + w), 'ni') };
  }
  if (ta.g === 'chausse') {
    const pieds = miennes('pied') || [];
    if (!pieds.length) return { k: 'rien', x: 'Indique ta pointure', aller: true };
    const vont = (src) => (src || []).filter(e => plage(e) && chausseMoi(e)).map(libChausse), s = vont(ta.l), o = vont(ta.p);
    if (s.length) return { k: 'ok', x: 'En stock : ' + liste(s) };
    if (o.length) return { k: 'doute', x: 'Existe en ' + liste(o) + ', stock non lu' };
    return { k: 'non', x: 'Rien en ' + liste(pieds.map(x => libMoi('pied', x)), 'ni') };
  }
  const mine = miennes(ta.g) || [];
  if (!mine.length) return { k: 'rien', x: ta.g === 'tete' ? 'Indique ton tour de tête' : 'Indique ta taille', aller: true };
  const dans = (src) => (src || []).filter(x => mine.includes(valT(x))).map(x => libT(ta.g, x, ta.us));
  const a = dans(ta.l), b = dans(ta.p);
  if (a.length) return { k: 'ok', x: 'En stock : ' + liste(a) };
  if (b.length) return { k: 'doute', x: 'Existe en ' + liste(b) + ', stock non lu' };
  return { k: 'non', x: 'Rien en ' + liste(mine.map(x => libMoi(ta.g, x)), 'ni') };
}
const LETTRES = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL', '6XL'];
function reglette(p) {
  const ta = p.ta; if (!ta || ['unique', 'texte', 'col'].includes(ta.g)) return '';
  let cases = [];
  if (ta.g === 'haut' || ta.g === 'bas') {
    const mine = miennes(ta.g), l = ta.l || [], o = ta.p || [];
    const idx = l.concat(o, mine).map(x => LETTRES.indexOf(x)).filter(i => i >= 0);
    if (!idx.length) return '';
    const a = Math.min(...idx), b = Math.max(...idx);
    cases = LETTRES.slice(a, b + 1).map(x => [x, l.includes(x) ? 'on' : o.includes(x) ? 'pr' : 'off', mine.includes(x)]);
  } else if (ta.g === 'jean') {
    const W = miennes('w'), L = miennes('l'), c = {};
    const note = (src, k) => (src || []).forEach(e => { const bon = !e[1].length || !L.length || e[1].some(x => L.includes(x)); const v = bon ? k : 'off'; if (!c[e[0]] || c[e[0]] === 'off') c[e[0]] = v; });
    note(ta.l, 'on'); note(ta.p, 'pr'); W.forEach(w => { if (!c[w]) c[w] = 'off'; });
    const base = W.length ? [Math.min(...W) - 8, Math.max(...W) + 8] : [28, 46];
    cases = Object.keys(c).map(Number).sort((x, y) => x - y).filter(w => w >= base[0] && w <= base[1]).map(w => ['W' + w, c[w], W.includes(w)]);
  } else if (ta.g === 'chausse') {
    const pieds = miennes('pied') || [], vu = new Map();
    (ta.l || []).filter(plage).forEach(e => vu.set(e[0], [e, 'on'])); (ta.p || []).filter(plage).forEach(e => { if (!vu.has(e[0])) vu.set(e[0], [e, 'pr']); });
    let L = [...vu.values()].sort((x, y) => x[0][1] - y[0][1]);
    if (pieds.length) { const pres = L.filter(x => x[0][2] >= Math.min(...pieds) - 3 && x[0][1] <= Math.max(...pieds) + 1); if (pres.length) L = pres; }
    cases = L.map(x => [/^[A-Z]+$/.test(x[0][0]) ? x[0][0] + ' ' + x[0][1] + '-' + x[0][2] : x[0][0], x[1], chausseMoi(x[0])]);
  } else {
    const mine = miennes(ta.g) || [], c = new Map(), lab = (x) => Array.isArray(x) ? '≈' + virg(x[1]) : virg(x);
    (ta.l || []).forEach(x => c.set(valT(x), [lab(x), 'on'])); (ta.p || []).forEach(x => { if (!c.has(valT(x))) c.set(valT(x), [lab(x), 'pr']); });
    mine.forEach(x => { if (!c.has(x)) c.set(x, [virg(x), 'off']); });
    const pas = ta.g === 'ceinture' ? 20 : 3;
    let cles = [...c.keys()].sort((x, y) => x - y);
    if (mine.length) cles = cles.filter(x => x >= Math.min(...mine) - pas && x <= Math.max(...mine) + (ta.g === 'ceinture' ? 10 : 2));
    cases = cles.map(x => [c.get(x)[0], c.get(x)[1], mine.includes(x)]);
  }
  if (!cases.length) return '';
  const mot = { on: 'en stock', pr: 'proposée, stock non lu', off: 'absente' };
  return '<ul class="run" aria-label="Tailles">' + cases.map(c => '<li class="' + c[1] + (c[2] ? ' moi' : '') + '">' + esc(c[0]) + '<span class="sr"> ' + mot[c[1]] + (c[2] ? ', ta taille' : '') + '</span></li>').join('') + '</ul>';
}

/* ------------------------------------------------------------------ suivi des prix */
// ETAT.cibles : par pièce, le prix à partir duquel la personne veut être prévenue. HISTO : relevés passés, [date, prix, promo ou null]
const HISTO = window.HISTORIQUE || {};
const cibleDe = (id) => typeof ETAT.cibles[id] === 'number' && ETAT.cibles[id] > 0 ? ETAT.cibles[id] : null;
const atteint = (id) => { const c = cibleDe(id); if (!c) return false; const p = piece(id); return !p.etat && prixDuJour(p) <= c + 0.001; };
const suivies = () => Object.keys(ETAT.cibles).filter(id => BASE[id] && cibleDe(id));
const alertesPrix = () => suivies().filter(id => atteint(id) && !etatP(id));
function historiqueDe(p) {
  const L = (Array.isArray(HISTO[p.id]) ? HISTO[p.id] : []).filter(x => Array.isArray(x) && estIso(x[0]) && x[1] > 0), d = p.pd || p.v, der = L[L.length - 1];
  const promo = p.promo && !p.promo.part ? p.promo.p : null;
  // un relevé plus récent que l'historique, venu de la base
  return d && (!der || (d > der[0] && (p.p !== der[1] || promo !== (der[2] || null)))) ? L.concat([[d, p.p, promo]]) : L;
}
// le prix d'avant, si celui du jour a baissé d'au moins 10 % depuis le relevé précédent ; seulement un prix encore frais, pour un modèle disponible et pas encore acheté
function baisseDe(p) {
  const L = historiqueDe(p), x = L[L.length - 2], a = x ? x[2] || x[1] : 0;
  return a && prixDuJour(p) <= a * 0.9 && joursDepuis(jourPrix(p)) <= VIEUX && !souciDe(p) && !etatP(p.id) ? a : 0;
}
const plusForte = (a, b) => prixDuJour(a) / baisseDe(a) - prixDuJour(b) / baisseDe(b);
const prixBaisse = (p) => ({ d: eur(prixDuJour(p)), dx: '<s><span class="sr">avant </span>' + esc(eur(baisseDe(p))) + '<span class="sr">, maintenant </span></s>' });
function suiviHTML(p) {
  // lu : le dernier relevé ; un prix resté le même porte les deux dates
  const c = cibleDe(p.id), L = historiqueDe(p), cle = 'suivi', lu = p.pd || p.v || '', bas = L.reduce((a, x) => { const v = x[2] || x[1]; return !a || v < a[1] ? [x[0], v] : a; }, null);
  return '<details class="plus" id="d-suivi" data-cle="' + cle + '"' + (ouverts.has(cle) ? ' open' : '') + '><summary>' + T(c ? 'Prix suivi : ' + eur(c) : 'Suivre le prix') + BAS + '</summary><div>' +
    '<label class="cible"><span>Préviens-moi à</span><span class="cible-p"><input class="champ" id="cible" data-id="' + p.id + '" inputmode="decimal" autocomplete="off" placeholder="ex. ' + Math.max(1, Math.floor(p.p * 0.9 / (p.p > 40 ? 5 : 1)) * (p.p > 40 ? 5 : 1)) + '" value="' + (c ? virg(c) : '') + '"><span>€ ou moins</span></span></label>' +
    '<p class="aide-run">' + T(PROPRIO ? 'La page te le signale, et Claude te prévient après sa vérification du 8 de chaque mois. Pour cela, il ne lit que les prix que tu écris ici, pas tes tailles ni tes achats.' : 'La page te le signalera quand tu reviendras, si le prix a baissé.') + '</p>' +
    (L.length ? '<h4>Prix relevés</h4><ul class="lignes">' + L.slice(-6).reverse().map((x, i) => '<li><span>' + T(!i && lu > x[0] ? jj(x[0]) + ' au ' + jj(lu) : jj(x[0])) + '</span><span class="td">' + esc(eur(x[1])) + (x[2] ? '<small class="ts">' + T('promo ' + eur(x[2])) + '</small>' : '') + '</span></li>').join('') + '</ul>' + (L.length > 1 || (L[0][2] && L[0][2] < L[0][1]) ? '<p>' + T('Le plus bas relevé : ' + eur(bas[1]) + ', le ' + jj(bas[0]) + '.') + '</p>' : '') : '') + '</div></details>';
}
const sousTonPrix = (p) => atteint(p.id) ? '<p class="vd ok" id="sous">' + T('Sous ton prix : ' + eur(prixDuJour(p)) + ', tu voulais ' + eur(cibleDe(p.id)) + ' ou moins') + '</p>' : '';
// sans refaire la vue : un bouton touché juste après la saisie doit rester en place
function majSuivi(id) {
  const c = cibleDe(id), s = $('#d-suivi summary'), z = $('#sous-zone');
  if (s) s.innerHTML = T(c ? 'Prix suivi : ' + eur(c) : 'Suivre le prix') + BAS;
  if (z) z.innerHTML = sousTonPrix(piece(id));
}
function suivisHTML() {
  const S = suivies().map(piece);
  return '<h3 class="st">Prix suivis' + (S.length ? '<small>' + T(PROPRIO ? 'Vérifiés le 8 de chaque mois.' : 'La page te signale une baisse quand tu reviens.') + '</small>' : '') + '</h3>' +
    (S.length ? '<section class="carte"><ul class="lignes">' + S.map(p => '<li><a class="in" id="s-' + p.id + '" href="#piece-' + p.b + '-' + p.c + '"><b>' + T(BESOIN[p.b].n) + '</b><small>' + T(p.n) + '</small></a><span class="td">' + esc(eur(prixDuJour(p))) + '<small' + (atteint(p.id) ? ' class="bon">sous ton prix' : '>' + T('attendu : ' + eur(cibleDe(p.id)))) + '</small></span></li>').join('') + '</ul></section>'
      : '<p class="vide" style="margin-top:0">' + T('Aucun pour l\'instant. Ouvre la fiche d\'un modèle, puis « Suivre le prix ».') + '</p>');
}

/* ------------------------------------------------------------------ tuiles */
// t titre, m précision, c précision courte (téléphone), s mention qui la remplace sur téléphone (promo, taille), d à droite, cl classe
// k marque (au-dessus du modèle), q pastille de couleur et r coloris en plus (HTML déjà sûr), dx prix barré (HTML déjà sûr)
const tuile = (o) => '<a class="tuile' + (o.cl ? ' ' + o.cl : '') + '"' + (o.id ? ' id="' + o.id + '"' : '') + ' href="' + esc(o.h) + '">' + (o.ic || '') + '<b class="tt">' + T(o.t) + '</b><span class="tb"><span class="tm">' +
  (o.m ? '<span class="' + (o.c ? 'grand' : '') + (o.s ? ' cede' : '') + '">' + (o.k || o.q || o.r ? '<span class="mq">' + (o.q || '') + T(o.k || '') + (o.r || '') + '</span>' : '') + T(o.m) + '</span>' : '') +
  (o.c ? '<span class="petit' + (o.s ? ' cede' : '') + '">' + (o.q || '') + T(o.c) + (o.r || '') + '</span>' : '') + (o.s ? '<span class="ts' + (o.s === SOUS || o.s.endsWith(STOCK) ? ' bon' : '') + '">' + T(o.s) + '</span>' : '') + '</span>' +
  (o.d ? '<span class="td">' + (o.dx || '') + T(o.d) + '</span>' : '') + '</span></a>';
// l'image de la sorte de pièce, une photo détourée, avec une ombre légère (img/<photo ou sorte>.webp, à côté de app.js ; st = 'mob' : la photo MobLand si la sorte en a une) : en image de fond, chargée seulement par les vues qui la montrent ; décorative, donc muette
const IMG = (document.currentScript?.getAttribute('src') || '').replace(/[^/]*$/, '') + 'img/';
document.head.appendChild(document.createElement('style')).textContent = C.besoins.flatMap(b => [[b.id, b.photo || b.id], [b.id + '-mob', b.photoMob]]).filter(x => x[1]).map(([c, f]) => '.des-' + c + '{background-image:url("' + IMG + f + '.webp")}').join('');
const dessin = (b, st) => '<i class="des des-' + b + (st && BESOIN[b].photoMob ? '-mob' : '') + '" aria-hidden="true"></i>';
// « Mon conseil » se tait si la pièce est épuisée, si son lien est à revoir ou si elle n'existe pas à la taille de la personne
const conseil = (p) => p.co && !souciDe(p) ? p.co : '';
const jourPrix = (p) => p.pd || p.v;
const etatTxt = (e) => e === 'ai' ? 'à toi' : 'acheté';
const souciDe = (p) => p.etat === 'rupture' ? 'épuisé' : p.etat === 'lien' ? 'lien à revoir' : verdict(p).k === 'non' ? 'pas à ta taille' : '';
const SOUS = 'sous ton prix', STOCK = 'en stock pour toi';
// « en stock » seulement quand le stock de la taille a été lu (verdict ok vient des listes lues, jamais des tailles « proposées »)
const mentionDe = (p) => {
  const x = promoActive(p);
  return souciDe(p) || (atteint(p.id) ? SOUS : x ? (x.part ? 'promo ' + eur0(x.p) : x.fin ? (x.fin === auj() ? 'promo jusqu\'à ce soir' : 'promo jusqu\'au ' + jj(x.fin)) : 'promo du ' + jj(p.pd || p.v)) : verdict(p).k === 'ok' ? STOCK : '');
};
// le prix d'une tuile : en promo entière, le prix promo avec le prix normal barré au-dessus (les totaux restent aux prix normaux)
const prixTuile = (p) => { const x = promoActive(p); return x && !x.part && !p.pre && x.p < p.p ? { d: eur0(x.p), dx: '<s><span class="sr">prix normal </span>' + esc(eur0(p.p)) + '<span class="sr">, promo </span></s>' } : { d: prixRond(p) }; };

/* la couleur d'une pièce de style, lue dans son nom puis sa description : une seule famille trouvée, sinon pas de pastille */
const TEINTES = [['bleu marine', '#232c45', 'bleu marine|marine|navy'], ['noir', '#1c1c1c', 'noire?s?|black'], ['gris', '#8b8b88', 'grise?s?|anthracite|ardoise|grey'],
  ['blanc', '#f3efe6', 'blanc(?:he)?s?|écru|crème|off-white'], ['bleu', '#4a6e96', 'bleue?s?|denim|indigo'], ['marron', '#6e4b2e', 'marron|brune?s?|brown|cognac|chocolat|café|coffee|bark|coyote|tan|tabac|oro'],
  ['beige', '#cdb994', 'beige|camel|sable|pebble'], ['vert', '#56603f', 'verte?s?|olive|kaki'], ['rouge', '#8d2f2a', 'rouge|bordeaux|burgundy']]
  .map(([n, c, s]) => [n, c, new RegExp('(^|[^a-zà-ÿ])(?:' + s + ')(?![a-zà-ÿ])', 'i')]);
function teinteDe(txt) {
  let s = ' ' + (txt || '') + ' ', f = [];
  TEINTES.forEach(t => { if (t[2].test(s)) { f.push(t); s = s.replace(new RegExp(t[2].source, 'gi'), ' '); } });
  return f.length === 1 ? f[0] : null;
}
let STYLE = null;
const deStyle = (b) => { if (!STYLE) { STYLE = new Set(); C.tenues.filter(t => !t.th).forEach(t => [].concat(t.propres, t.opt, t.base || [], t.communs || []).forEach(x => STYLE.add(x))); } return STYLE.has(b); };
const colorisEnPlus = (p) => (p.alt || []).filter(a => /^(en |plus (claire?|sombre) ?: |le même en )/i.test(a[0]) && teinteDe(a[0])).length;
// la marque en petit au-dessus du modèle, le nom en entier ; c reste la marque seule, pour les téléphones
function nomTuile(p) {
  const k = p.m && p.n.startsWith(p.m) ? p.m : '', m = k ? p.n.slice(k.length).replace(/^[\s,]+/, '') : '';
  const sans = (s) => !TEINTES.some(x => x[2].test(' ' + s + ' ')), t = deStyle(p.b) ? teinteDe(p.n) || (sans(p.n) ? teinteDe(p.d) : null) : null, n = deStyle(p.b) ? colorisEnPlus(p) : 0;
  return { k: m ? k : '', m: m || p.n, c: p.m, q: t ? '<span class="sr">couleur ' + t[0] + ', </span>' : '', r: n ? '<span class="nc"> · +' + n + ' coloris</span>' : '' };
}
function tuileBesoin(b, opt, pre) {
  const p = choisie(b), e = etatDe(b);
  if (opt && !enPlus(b)) return tuile({ cl: 'pointille', id: (pre || 't-') + b, h: '#piece-' + b, t: BESOIN[b].n, m: 'facultatif', ic: dessin(b) });
  return tuile(Object.assign({ cl: e ? 'a-toi' : '', id: (pre || 't-') + b, h: '#piece-' + b, t: BESOIN[b].n, s: e ? '' : mentionDe(p), ic: dessin(b, p.st) }, nomTuile(p), e ? { d: etatTxt(e) } : prixTuile(p)));
}

// un modèle précis, pour les rubriques qui citent les leurs (mod dans guide.js)
function tuileModele(id) {
  const p = piece(id), e = etatP(id);
  return tuile(Object.assign({ cl: e ? 'a-toi' : '', id: 'k-' + id, h: '#piece-' + id, t: BESOIN[p.b].n, s: e ? '' : mentionDe(p), ic: dessin(p.b, p.st) }, nomTuile(p), e ? { d: etatTxt(e) } : prixTuile(p)));
}

// la grille d'une tenue : deux sortes de chaussettes facultatives pas encore comptées tiennent en une seule tuile ;
// les accessoires pas encore comptés sont à part, sous la tenue
const accessoire = (b) => !!BESOIN[b].acc;
function grilleTenue(t) {
  const L = ordreTenue(t).filter(b => !accessoire(b) || enPlus(b)), libres = t.opt.filter(o => !enPlus(o) && !accessoire(o)), groupe = libres.length > 1 && libres.every(o => BESOIN[o].paires);
  return L.filter(b => !groupe || !libres.includes(b)).map(b => tuileBesoin(b, t.opt.includes(b))).join('') + (groupe ? tuile({ cl: 'pointille', id: 't-plus', h: '#piece-' + libres[0], t: 'Ajouter d\'autres chaussettes', m: 'facultatif', ic: dessin(libres[0]) }) : '');
}
function accessoiresHTML(t) {
  const L = t.opt.filter(b => accessoire(b) && !enPlus(b));
  if (!L.length) return '';
  return '<h3 class="st">' + T('Accessoires') + '<small>' + T('Facultatifs. Garde un modèle avec le cœur pour l\'ajouter au total.') + '</small></h3><div class="grille basse" id="accessoires">' +
    L.map(b => { const p = choisie(b); return tuile(Object.assign({ cl: 'pointille', id: 'a-' + b, h: '#piece-' + b, t: BESOIN[b].n, s: mentionDe(p), ic: dessin(b, p.st) }, nomTuile(p), prixTuile(p))); }).join('') + '</div>';
}

/* ------------------------------------------------------------------ idées de tenues, routines et collections */
function alertesHTML() {
  const A = alertesPrix(); if (!A.length) return '';
  const p = piece(A[0]);
  return '<a class="bandeau prix" id="b-prix" href="' + (A.length > 1 ? '#liste' : '#piece-' + p.b + '-' + p.c) + '"><span><b>' + T(A.length > 1 ? A.length + ' pièces sont passées sous ton prix' : 'Sous ton prix') + '</b> ' + T(A.length > 1 ? liste(A.map(id => BESOIN[BASE[id].b].n)) : BESOIN[p.b].n + ', ' + p.n + ' : ' + eur(prixDuJour(p))) + '</span>' + DROITE + '</a>';
}
function bandeauHTML() {
  if (!PROPRIO) return '';
  const j = JOURNAL[0]; if (!j || joursDepuis(j.date) > 21 || vuJournal() === cleJournal(j)) return '';
  return '<section class="bandeau" aria-label="Quoi de neuf"><p><b>' + T('Nouveau, ' + jj(j.date)) + '</b> ' + T(j.texte) + '</p><button type="button" class="bt petit" id="b-vu" data-act="vu">Vu</button></section>';
}
const cleJournal = (j) => j.date + ' ' + j.texte.slice(0, 60);
let VU = null;
function vuJournal() { if (VU === null) { try { VU = localStorage.getItem(CLE_VU) || ''; } catch (e) { VU = ''; } } return VU; }
const nomTheme = (t) => t.th === 'mindset' ? 'Mindset ' : t.th === 'objets' ? 'Objets ' : t.th === 'soin' ? 'Soin ' : 'Tenue ';
function vueTenues(r) {
  const t = TENUE[r.id], L = besoinsDe(t), n = L.filter(b => !etatDe(b)).length, reste = resteDe(L), pr = promosDe(L);
  const tout = (k) => somme(t.propres, b => piece(b + '-' + k).p), uni = ['r', 'm', 'p'].find(k => t.propres.every(b => choixDe(b) === k));
  const base = t.base.concat(t.communs), dedans = L.every(b => etatDe(b) || idsDe(b).some(gardee));
  // quatre thèmes : Style (les tenues, sans th), Soin (les routines), Mindset (les livres) et Objets ; les pastilles ne montrent que celles du thème ouvert
  const th = t.th || '', soin = !!th, livres = th === 'mindset', objets = th === 'objets';
  const autres = [['soin', 'Soin'], ['mindset', 'Mindset'], ['objets', 'Objets']].map(([k, nom]) => [C.tenues.find(x => x.th === k), nom, k]).filter(x => x[0]);
  const theme = (h, nom, oui) => '<a href="' + h + '"' + (oui ? ' aria-current="page"' : '') + '>' + nom + '</a>';
  return retourHTML(PLUS) + '<h2 class="titre">' + T(th ? 'Idées à suivre' : 'Idées de tenues') + '</h2><h3 class="sr">' + T(nomTheme(t) + t.t) + '</h3>' +
    (autres.length ? '<nav class="themes" aria-label="Thèmes">' + theme('#reference', 'Style', !th) + autres.map(([x, nom, k]) => theme('#' + x.id, nom, th === k)).join('') + '</nav>' : '') +
    '<div class="glisse"><ul class="chips" aria-label="' + (livres || objets ? 'Collections' : soin ? 'Routines' : 'Tenues') + '">' + C.tenues.filter(x => (x.th || '') === th).map(x => '<li><a class="chip" id="te-' + x.id + '" href="#' + x.id + '"' + (x.id === t.id ? ' aria-current="page"' : '') + '>' + T(x.t) + '</a></li>').join('') + '</ul></div>' +
    '<div class="total"><div><p class="gros" id="gros">' + esc(eur0(reste)) + '</p><p class="sousg">' + T(n ? 'encore ' + (livres ? pl(n, 'livre', 'livres') : objets ? pl(n, 'objet', 'objets') : soin ? pl(n, 'produit', 'produits') : pl(n, 'pièce', 'pièces')) + (pr > 0.5 ? ', ' + eur0(reste - pr) + ' avec les promos' : '') : 'tu as tout ce qu\'il faut') + '</p></div>' +
      '<label class="choixb"><span class="sr">Budget de la tenue</span><span class="cb" aria-hidden="true">' + T(uni ? NIVEAU[uni] : 'Mélange') + BAS + '</span><select id="s-budget" data-id="' + t.id + '">' + (uni ? '' : '<option value="" selected>Mélange</option>') +
        ['r', 'm', 'p'].map(k => '<option value="' + k + '"' + (uni === k ? ' selected' : '') + '>' + T(NIVEAU[k] + ', ' + eur0(tout(k))) + '</option>').join('') + '</select></label></div>' +
    '<div class="grille" id="grille">' + grilleTenue(t) + '</div>' +
    '<div class="acts"><button type="button" class="bt doux" id="b-liste" data-act="liste" data-id="' + t.id + '">' + (dedans ? COCHE + 'Tout est dans ma liste' : 'Tout ajouter à ma liste') + '</button>' +
      (soin ? '' : '<button type="button" class="bt doux" id="b-taille" data-act="mataille" data-id="' + t.id + '">' + T('Choisir à ma taille') + '</button>') + '</div>' +
    (base.length ? '<h3 class="st">' + T('Avec ta tenue de référence') + '<small>' + T('Ces pièces y sont déjà comptées.') + '</small></h3><div class="grille basse">' + base.map(b => { const e = etatDe(b), p = choisie(b); return tuile(Object.assign({ cl: e ? 'a-toi' : 'douce', id: 'r-' + b, h: '#piece-' + b, t: BESOIN[b].n, ic: dessin(b, p.st) }, nomTuile(p), e ? { d: etatTxt(e) } : prixTuile(p))); }).join('') + '</div>' : '') +
    accessoiresHTML(t) +
    '<section class="carte savoir"><h3>' + T(t.sub) + '</h3><p>' + T(t.lede) + '</p>' + (base.length ? '<p>' + T('Tenue complète, pièces de référence comprises : ') + '<b>' + esc(eur0(reste + resteDe(base))) + '</b>.</p>' : '') +
      (t.tip ? '<p>' + T(t.tip) + (t.tipLien && sur(t.tipLien[1]) ? ' ' + dehors(t.tipLien[1], T('Voir la ' + t.tipLien[0])) : '') + '</p>' : '') + '</section>';
}

/* ------------------------------------------------------------------ rayons */
// une sorte peut être dans deux rayons (la montre de sport : Sport, et Montres et bijoux)
const RAYONS = [
  ['S\'habiller', [['hauts', 'Hauts', 'chemise tshirt oxford chemisenoire henley pull hoodie tshirtsport'], ['bas', 'Bas', 'jean pantalon jogging short'], ['vestes', 'Vestes', 'veste vestejean blouson manteau gilet coupevent vestehab'], ['chaussures', 'Chaussures', 'boots baskets running bottines bottes-travail chaussons'],
    ['dessous', 'Chaussettes, caleçons', 'chaussettes chaudes quotidien calecon'], ['accessoires', 'Accessoires', 'casquette ceinture lunettes bonnet echarpe gants bandana cravate'], ['bijoux', 'Montres et bijoux', 'montre montresport bracelet bague collier'], ['sacs', 'Sacs', 'sac sacoche sacsport portefeuille valise trousse'], ['sport', 'Sport', 'running tshirtsport short jogging coupevent montresport sacsport gourde halteres tapis-sport elastiques corde']]],
  ['Prendre soin de soi', [['visage', 'Visage', 'creme nettoyant serum solaire yeux levres'], ['corps', 'Corps et parfum', 'parfum douche deodorant gommage lait-corps mains brosse-dents ongles tondeuse-corps'], ['barbe', 'Barbe et cheveux', 'tondeuse-barbe rasoir gel-raser apres-rasage huile-barbe peigne-barbe shampoing coiffant']]],
  ['Au quotidien', [['son', 'Son et recharge', 'casque ecouteurs enceinte batterie chargeur'], ['maison', 'Maison et bureau', 'lampe mug peignoir chaussons support-pc sous-main carnet stylo'], ['sommeil', 'Sommeil', 'reveil oreiller masque-nuit bouchons'], ['entretien', 'Entretien des habits', 'brosse graisse-cuir embauchoirs defroisseur anti-bouloches cintres'], ['voyage', 'Voyage et poche', 'valise trousse couteau parapluie gourde carnet stylo'],
    ['livres', 'Livres', C.besoins.filter(b => /^(Habitudes|Productivité|Argent)$/.test(b.f)).map(b => b.id).join(' ')]]]
].map(([t, L]) => ({ t, L: L.map(([id, n, s]) => ({ id, n, s: s.split(' ').filter(b => BESOIN[b]) })) }));
const ORDRE_RAYONS = ['visage', 'corps', 'barbe']; // ces rayons mènent à « Dans quel ordre ? »
const RAYON = Object.create(null);
// une sorte ajoutée plus tard au catalogue et oubliée ici reste trouvable
const oubliees = C.besoins.map(b => b.id).filter(b => !RAYONS.some(g => g.L.some(x => x.s.includes(b))));
if (oubliees.length) RAYONS[2].L.push({ id: 'autres', n: 'Autres', s: oubliees });
RAYONS.forEach(g => g.L.forEach(x => { RAYON[x.id] = x; }));
const rayonDe = (b) => Object.values(RAYON).find(x => x.s.includes(b));
// d'où l'on vient : pour la page d'une sorte, et pour celle d'un modèle (qui peut venir de la page de la sorte)
const RETOURS = { sorte: null, piece: null, look: null, ordre: null, soins: null };
const aVoir = (b) => idsDe(b).map(piece).filter(p => (!ETAT.niveau || p.t === ETAT.niveau) && !souciDe(p));
const enStock = (S) => somme(S, b => aVoir(b).filter(p => verdict(p).k === 'ok').length);
// le prix et le stock sont ceux de la page que la tuile ouvre (Americana ou MobLand), jamais ceux de l'autre style
function tuileSorte(b) {
  const V = aVoir(b), L = V.filter(p => !p.st === !(enMob && aMob(b))), e = etatDe(b), n = L.filter(p => verdict(p).k === 'ok').length, bas = L.sort((x, y) => prixDuJour(x) - prixDuJour(y))[0];
  return tuile({ cl: e ? 'a-toi' : '', id: 'n-' + b, h: hSorte(b, enMob), t: BESOIN[b].n, ic: dessin(b, enMob), m: bas ? 'dès ' + eur(prixDuJour(bas)) + (prixDuJour(bas) < bas.p ? ', en promo' : '') : V.length ? 'seulement en ' + (enMob ? 'Americana' : 'MobLand') : 'rien avec tes réglages', s: n ? n + ' ' + STOCK : '', d: e ? etatTxt(e) : '' });
}
// les tailles dès la première visite : trois menus, une seule fois, et on peut passer. PASSE est gardé sur l'appareil ; SAISIE : la personne est en train de choisir.
const CLE_PASSE = 'west-american-tailles', TROIS = [['haut', 'Haut'], ['w', 'Pantalon'], ['pied', 'Pointure']];
let PASSE = false, SAISIE = false; try { PASSE = !!localStorage.getItem(CLE_PASSE); } catch (e) { /* stockage indisponible */ }
function passer() { PASSE = true; SAISIE = false; try { localStorage.setItem(CLE_PASSE, '1'); } catch (e) { /* stockage indisponible */ } }
function taillesHTML() {
  if (!SAISIE && TROIS.some(([g]) => miennes(g).length)) passer(); // déjà connues : on ne les redemande plus
  if (PASSE) return reglageHTML();
  return '<section class="carte trois" aria-labelledby="ac-t"><h3 id="ac-t">' + T('Tes tailles, une seule fois') + '</h3><p>' + T('Je te montre ensuite ce qui est en stock pour toi.') + '</p><div>' +
    TROIS.map(([g, n]) => '<label for="ac-' + g + '">' + n + choixMenu('ac-' + g, 'data-trois="' + g + '"', 'Choisir', GTAILLES.find(x => x[0] === g)[3].map(x => [x, nomTaille(g, x)]), miennes(g)[0]) + '</label>').join('') +
    '</div><p class="ok"><button type="button" class="bt plein" id="ac-ok" data-act="passer">Voir ce qui me va</button><button type="button" class="lien" id="ac-passer" data-act="passer">Passer</button></p></section>';
}
const SUITE = { 'S\'habiller': 'De la tête aux pieds.', 'Prendre soin de soi': 'Visage, corps et barbe.', 'Au quotidien': 'Les objets qui servent.' };
// les plus fortes baisses, dans le budget choisi ; à une ou deux, rien : le coin aurait l'air vide
function baissesHTML() {
  const L = C.pieces.map(x => piece(x.id)).filter(p => (!ETAT.niveau || p.t === ETAT.niveau) && baisseDe(p)).sort(plusForte).slice(0, 6);
  return L.length < 3 ? '' : '<h3 class="st duo2" id="st-baisse">' + T('Ça a baissé.') + ' <span>' + T('Entre deux relevés.') + '</span></h3><div class="glisse"><div class="grille sortes baisses">' +
    L.map(p => tuile(Object.assign({ id: 'ba-' + p.id, h: '#piece-' + p.id, ic: dessin(p.b, p.st), t: BESOIN[p.b].n, m: p.n.split(', ')[0] }, prixBaisse(p)))).join('') + '</div></div><p class="suite"><button type="button" class="bt doux" id="b-baisses" data-act="baisses">Tous les prix en baisse</button></p>';
}
const accueilHTML = () => alertesHTML() + alerteSoins() + bandeauHTML() + taillesHTML() + baissesHTML() + RAYONS.map(g => '<h3 class="st duo2">' + T(g.t) + '. <span>' + T(SUITE[g.t]) + '</span></h3><div class="rayons">' + g.L.map(x => '<a id="ra-' + x.id + '" href="#rayon-' + x.id + '">' + dessin(x.s[0]) + '<b>' + T(x.n) + '</b>' + (enStock(x.s) ? '<small>' + enStock(x.s) + ' à ta taille</small>' : '') + '</a>').join('') + '</div>').join('') +
  '<a class="appel" id="ac-insp" href="#inspirations"><span><b>Inspirations</b><small>' + T(C.looks.length + ' looks de films, de séries et de la rue') + '</small></span>' + ['gilet', 'boots'].map(dessin).join('') + '</a>' +
  '<a class="suivant" href="#pieces"><span>' + T('Toutes les pièces, par prix ou en promo') + '</span>' + DROITE + '</a>';
// la ligne de réglages : le budget, et les tailles qui comptent pour les sortes montrées
const GROUPE = { haut: ['haut'], bas: ['bas'], jean: ['w', 'l'], pied: ['pied'], chausse: ['pied'], ceinture: ['ceinture'], tete: ['tete'] };
const nomTaille = (g, x) => (g === 'w' ? 'W' : g === 'l' ? 'L' : '') + libMoi(g, x);
function reglageHTML(sortes) {
  const utiles = new Set(!sortes ? TROIS.map(x => x[0]) : sortes.reduce((a, b) => a.concat(idsDe(b)), []).reduce((a, id) => a.concat(GROUPE[(piece(id).ta || {}).g] || []), []));
  const mes = [...new Set(GTAILLES.map(x => x[0]).filter(g => utiles.has(g) && miennes(g).length).map(g => (g === 'pied' ? 'pointure' + NB : '') + miennes(g).map(x => nomTaille(g, x)).join('/')))];
  return '<button type="button" class="reglage" id="b-reglages" data-act="reglages"><span>' + T([ETAT.niveau ? NIVEAU[ETAT.niveau] : 'Tous budgets'].concat(!utiles.size ? [] : mes.length ? mes.join(', ') : 'tailles à indiquer').join(' · ')) + '</span><b>Changer</b></button>';
}
function vueRayon(r) {
  const x = RAYON[r.id];
  return retourHTML({ h: '#accueil', t: 'Tous les rayons' }) + '<h2 class="titre">' + T(x.n) + '</h2>' + (ORDRE_RAYONS.includes(r.id) ? versOrdre() + versSoins() : '') + reglageHTML(x.s) + '<div class="grille sortes">' + x.s.map(tuileSorte).join('') + '</div>';
}

/* ------------------------------------------------------------------ une sorte de pièce : chaque budget avec un modèle visible et les autres repliés, pareil en Americana et en MobLand */
const VOIR = { duel: false };
const defiler = (el) => el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
// une sorte d'habit a deux pages : Americana (#piece-boots) et MobLand (#piece-boots-mobland ; st, liste MOBLAND de pieces.js). Le conseil (« Si tu hésites ») et la comparaison n'existent qu'en Americana
let enMob = false; // le dernier style regardé : le vêtement suivant s'ouvre dans le même
const aMob = (b) => idsDe(b).some(id => BASE[id].st);
const hSorte = (b, st) => '#piece-' + b + (st && aMob(b) ? '-mobland' : '');
const duStyle = (b, st) => idsDe(b).map(piece).filter(p => (p.st || '') === st);
const parBudget = (b, t, st) => duStyle(b, st || '').filter(q => q.t === t);
const teteBudget = (b, t, st) => { const L = parBudget(b, t, st); return L.find(conseil) || L.find(q => !souciDe(q)) || L[0]; };
// « Si tu hésites » : le modèle conseillé de la sorte (conseils.js). S'il n'est pas sûr dans la taille, épuisé ou hors budget, le conseil suivant, au budget le plus proche
// une taille seulement décrite en texte n'est pas sûre quand les autres modèles de la sorte ont des tailles lues
const vague = (p) => p.ta && p.ta.g === 'texte' && idsDe(p.b).some(id => GROUPE[(piece(id).ta || {}).g]);
const surete = (p) => { const v = verdict(p); return souciDe(p) ? 2 : v.k === 'ok' || v.aller || (v.k === 'sans' && !vague(p)) ? 0 : 1; };
function reponse(b) {
  const un = b + '-' + BESOIN[b].un, loin = (p) => Math.abs('pmr'.indexOf(p.t) - 'pmr'.indexOf(BESOIN[b].un[0]));
  const p = duStyle(b, '').filter(x => !ETAT.niveau || x.t === ETAT.niveau).sort((x, y) => surete(x) - surete(y) || (y.id === un) - (x.id === un) || !!y.co - !!x.co || loin(x) - loin(y) || x.p - y.p)[0];
  return surete(p) < 2 ? p : null;
}
const coeur = (p) => '<button type="button" class="coeur" id="co-' + p.id + '" data-act="coeur" data-id="' + p.id + '" aria-pressed="' + gardee(p.id) + '"><span class="sr">' + T('Garder ' + p.n) + '</span>' + COEUR + '</button>';
const verdictHTML = (p, id) => { const v = verdict(p); return '<p class="vd ' + v.k + '"' + (id ? ' id="' + id + '"' : '') + '>' + T(v.x) + (v.aller ? ' dans <a href="#tailles">Mes tailles</a>' : '') + '</p>'; };
const perteHTML = (p) => p.perte ? '<p class="pd"><b>Ce que tu perds' + NB + ':</b> ' + T(p.perte) + '</p>' : '';
const voirHTML = (p, simple) => sur(p.u) ? dehors(p.u, 'Voir le produit<span class="sr">' + T(' chez ' + boutique(p.s).n + ', nouvel onglet') + '</span>', simple ? 'bt' : 'bt plein') : '<p class="pd">' + T('Pas de lien : à prendre chez ' + boutique(p.s).n.charAt(0).toLowerCase() + boutique(p.s).n.slice(1) + '.') + '</p>';
const vdUtile = (p) => { const v = verdict(p); return v.k === 'sans' || v.aller ? '' : v; };
const notesHTML = (p) => agePrix(p) + (p.lot > 1 ? '<p class="pd">' + T(lotTxt(p)) + '</p>' : '') + promoHTML(p) + (atteint(p.id) ? '<p class="vd ok">' + T(maj(SOUS)) + '</p>' : '');
const versFiche = (p) => '<p><a href="#piece-' + p.id + '">' + T('Tailles, suivi du prix et achat') + '</a></p>';
function ligneModele(p, conseille) {
  const e = etatP(p.id), x = promoActive(p), v = vdUtile(p), g = gardee(p.id), cle = 'm-' + p.id, i = p.n.indexOf(', '), dit = [conseille ? 'si tu hésites' : '', e ? etatTxt(e) : g ? 'dans ta liste' : ''].filter(Boolean).join(', ');
  return '<details class="mod ligne" id="m-' + p.id + '" data-cle="' + cle + '"' + (ouverts.has(cle) ? ' open' : '') + '><summary><span>' + (dit ? '<span class="niv">' + T(maj(dit)) + '</span>' : '') + '<b>' + T(i > 0 ? p.n.slice(0, i) : p.n) + '</b>' + (i > 0 ? '<span class="nd">' + T(maj(p.n.slice(i + 2))) + '</span>' : '') + (v ? '<span class="vd ' + v.k + '">' + T(v.x) + '</span>' : '') + '</span>' +
    '<span class="lp">' + esc(prixTxt(p)) + (x ? '<small>' + T('promo ' + eur(x.p)) + '</small>' : '') + '</span>' + BAS + '</summary><div><p class="pd">' + T('Chez ' + boutique(p.s).n) + '</p>' + notesHTML(p) + (conseil(p) ? '<p class="co">' + T(conseil(p)) + '.</p>' : '') + (p.d ? '<p>' + avecMots(T(p.d)) + '</p>' : '') + perteHTML(p) +
    '<div class="duo">' + voirHTML(p, true) + '<button type="button" class="bt" id="co-' + p.id + '" data-act="coeur" data-id="' + p.id + '" aria-pressed="' + g + '">' + (g ? COCHE + 'Dans ma liste' : COEUR + 'Garder') + '<span class="sr">' + T(' : ' + p.n) + '</span></button></div>' + versFiche(p) + '</div></details>';
}
const DUEL = [['Prix', prixTxt], ['Modèle', p => p.n], ['Pourquoi lui', p => conseil(p) || p.d], ['Ce que tu perds', p => p.perte || (p.t === 'r' ? 'Rien : c\'est la référence.' : 'Rien de noté.')]];
const fourchette = (L) => pl(L.length, 'modèle', 'modèles') + ', ' + entre(Math.min(...L.map(p => p.p)), Math.max(...L.map(p => p.p)));
// un budget : son modèle en tête (P, le conseil de la sorte, dans le sien), puis les autres repliés, du moins cher au plus cher
function budgetHTML(b, t, st, P) {
  const L = parBudget(b, t, st), un = P && P.t === t ? P : teteBudget(b, t, st), reste = L.filter(p => p !== un).sort((x, y) => x.p - y.p), cle = 't-' + b + '-' + (st || 'us') + '-' + t, lignes = reste.map(p => ligneModele(p)).join('');
  if (!un) return '';
  return '<section class="budget"><h3 class="st">' + T(t === 'r' && L.length > 1 ? 'Haut de gamme' : NIVEAU[t]) + '<small>' + T(fourchette(L)) + '</small></h3><div class="bloc">' + ligneModele(un, un === P) +
    (ETAT.niveau || reste.length < 3 ? lignes : '<details class="tiroir" id="' + cle + '" data-cle="' + cle + '"' + (ouverts.has(cle) ? ' open' : '') + '><summary>' + T('Les ' + reste.length + ' autres') + BAS + '</summary>' + lignes + '</details>') + '</div></section>';
}
function stylesHTML(b, st) {
  return '<nav class="styles" aria-label="Choisir le style">' + [['', 'Americana'], ['mob', 'MobLand']].map(([k, n]) => '<a id="b-' + n.toLowerCase() + '" href="' + hSorte(b, k) + '"' + (k === st ? ' aria-current="page"' : '') + '>' + n + '</a>').join('') + '</nav>' +
    '<p class="dit">' + T((st ? 'Sobre, sans marque voyante, esprit campagne anglaise' : 'Workwear et western') + '. ' + fourchette(duStyle(b, st)) + '.') + '</p>';
}
function vueSorte(r) {
  const b = r.id, x = BESOIN[b], k = ETAT.niveau, deux = aMob(b), st = r.st || '', P = st ? null : reponse(b), budgets = ['p', 'm', 'r'].filter(t => !k || t === k), dispo = (s) => duStyle(b, s).some(p => (!k || p.t === k) && surete(p) < 2), autre = st ? '' : 'mob';
  if (deux) enMob = !!st;
  const rien = dispo(st) ? '' : '<p class="vide" id="aucun">' + T('Aucun modèle' + (deux ? (st ? ' MobLand' : ' Americana') : '') + ' disponible avec tes réglages pour l\'instant.') + (deux && dispo(autre) ? ' <a href="' + hSorte(b, autre) + '">' + T('Regarde aussi ' + (st ? 'Americana' : 'MobLand')) + '</a>' : '') + '</p>';
  return retourHTML(RETOURS.sorte || { h: '#rayon-' + rayonDe(b).id, t: rayonDe(b).n }) + '<div class="entete">' + dessin(b, st) + '<div><h2 class="titre">' + T(x.n) + '</h2><p>' + T(fourchette(idsDe(b).map(piece).filter(p => !k || p.t === k))) + '</p></div></div>' + (x.aide ? '<p class="lede">' + T(x.aide) + '</p>' : '') +
    (deux ? stylesHTML(b, st) : '') + reglageHTML([b]) +
    (VOIR.duel && !k && !st ? '<div class="duel" id="duel">' + DUEL.map(([t, f]) => '<section><h3>' + T(t) + '</h3>' + ['r', 'm', 'p'].map(q => P && P.t === q ? P : teteBudget(b, q)).map(p => '<p><span>' + T(NIVEAU[p.t]) + '</span> ' + T(f(p)) + '</p>').join('') + '</section>').join('') + '</div>'
      : rien + '<div class="budgets">' + budgets.map(t => budgetHTML(b, t, st, P)).join('') + '</div>') +
    (k || st ? '' : '<div class="acts"><button type="button" class="bt doux" id="b-duel" data-act="voir" data-k="duel">' + T(VOIR.duel ? 'Revenir aux modèles' : 'Comparer les 3 budgets') + '</button></div>') +
    (st ? '<p class="note">' + T('L\'esprit de la série, pas les pièces exactes des acteurs. ') + '<a href="' + hrefRub('27') + '">' + T('Le style MobLand dans le guide') + '</a></p>' : '') +
    avecHTML(b, st) +
    (x.acc ? '<p class="note">' + T('Va avec : ') + x.acc.filter(t => TENUE[t]).map(t => '<a href="#' + t + '">' + T(TENUE[t].t) + '</a>').join(', ') + '.</p>' : '') +
    (G.dePiece[b] ? '<div class="rangs">' + rang(hrefRub(G.dePiece[b]), 'Dans le guide : ' + G.titres[G.dePiece[b]], 'Les marques, les alternatives, les prix') + '</div>' : '');
}

/* ------------------------------------------------------------------ dans quel ordre mettre les soins */
// [id, titre, précision, [[sorte, geste], …], remarque] ; ordre et rasage : conseils de l'American Academy of Dermatology (liens dans SOURCES_ORDRE)
const ORDRE = [
  ['matin', 'Le matin', 'Visage', [['nettoyant', 'Sur peau humide. Rince à l\'eau tiède et sèche en tapotant.'], ['serum', 'Trois ou quatre gouttes, sur peau bien sèche.'], ['yeux', 'Une noisette par œil, tapotée du bout de l\'annulaire.'], ['creme', 'Sur tout le visage et le cou.'], ['levres', 'Maintenant, puis quand tu en as besoin.'], ['solaire', 'Toujours en dernier : deux doigts de produit, même en hiver.']],
    'Tu te rases ? Fais-le après le nettoyant. Si le sérum pique ensuite, garde-le pour les jours sans rasage.'],
  ['soir', 'Le soir', 'Visage', [['nettoyant', 'Pour enlever la crème solaire et la saleté de la journée.'], ['yeux', 'Le même geste que le matin.'], ['creme', 'Sur tout le visage et le cou.'], ['levres', 'Une couche épaisse avant de dormir.']],
    'Ni sérum vitamine C ni protection solaire : ils servent le matin.'],
  ['douche', 'La douche', 'Corps et cheveux', [['tondeuse-corps', 'Avant la douche, sur peau sèche. Seulement quand tu en as besoin.'], ['shampoing', 'Deux ou trois fois par semaine. Laisse poser deux à trois minutes, puis rince.'], ['douche', 'À l\'eau tiède plutôt que chaude.'], ['gommage', 'Une ou deux fois par semaine, en petits cercles. Pas le jour de la tondeuse.'], ['lait-corps', 'Juste après, sur peau encore un peu humide.'], ['deodorant', 'Sur peau propre et bien sèche, le soir de préférence.'], ['parfum', 'En dernier, sur le cou ou les poignets, sans frotter.']]],
  ['rasage', 'Le rasage', 'Après la douche, la peau est plus souple', [['gel-raser', 'Sur peau mouillée à l\'eau chaude. Attends une minute.'], ['rasoir', 'Dans le sens du poil. Rince la lame à chaque passage.'], ['apres-rasage', 'Rince à l\'eau froide, sèche en tapotant, puis applique.'], ['creme', 'Ensuite, reprends la routine du matin ou du soir.']]],
  ['barbe', 'La barbe', 'Si tu la gardes', [['tondeuse-barbe', 'Sur barbe sèche et peignée. Commence long.'], ['huile-barbe', 'Après la crème : trois ou quatre gouttes, jusqu\'à la peau.'], ['peigne-barbe', 'Dans le sens des poils, pour répartir l\'huile.']]]
];
const SOURCES_ORDRE = [['L\'ordre des soins', 'https://www.aad.org/public/everyday-care/skin-care-basics/care/apply-skin-care-certain-order'], ['Le rasage', 'https://www.aad.org/public/everyday-care/skin-care-basics/hair/how-to-shave']];
const versOrdre = () => '<div class="rangs">' + rang('#ordre', 'Dans quel ordre les mettre ?', 'Matin, soir, douche et rasage') + '</div>';
const vueOrdre = () => retourHTML(RETOURS.ordre || { h: '#accueil', t: 'Tous les rayons' }) + '<h2 class="titre">Dans quel ordre ?</h2><p class="lede">' + T('Du plus liquide au plus épais, et la protection solaire toujours en dernier.') + '</p>' +
  '<div class="chips routines" role="group" aria-label="Aller à une routine">' + ORDRE.map(([k, t]) => '<button type="button" class="chip" id="b-o' + k + '" data-act="style" data-k="o' + k + '">' + T(t) + '</button>').join('') + '</div>' +
  '<p class="carte douce"><b>' + T('Pour commencer :') + '</b> ' + T('nettoyant, crème et protection solaire suffisent. Trop de produits à la fois peuvent irriter la peau. Ajoute-les un par un.') + '</p>' +
  ORDRE.map(([k, t, s, L, n]) => '<section><h3 class="st style" id="st-o' + k + '">' + T(t) + '<small>' + T(s) + '</small></h3><ol class="ordre">' + L.map(([b, g], i) => '<li>' + rang('#piece-' + b, BESOIN[b].n, g, '', '<i class="num" aria-hidden="true">' + (i + 1) + '</i>' + dessin(b)) + '</li>').join('') + '</ol>' + (n ? '<p class="note">' + T(n) + '</p>' : '') + '</section>').join('') +
  '<p class="note">' + T('Si un produit brûle ou si ta peau reste rouge, arrête-le et demande à un médecin. Sources, en anglais : ') + SOURCES_ORDRE.map(([t, u]) => dehors(u, T(t))).join(', ') + '.</p>';

/* ------------------------------------------------------------------ mes produits de soin : ouverts quand, finis quand */
// ETAT.soins : par sorte, { o: jour d'ouverture ou null (fini), d: durée prévue en jours (j : elle a été mesurée), m: mois de garde une fois ouvert }. Privé, comme la liste.
// durées de départ, en jours : des estimations pour un format courant ; « Fini » les remplace par la durée vraiment mesurée
const DUREES = { creme: 60, nettoyant: 90, serum: 60, solaire: 30, yeux: 90, levres: 90, parfum: 365, douche: 30, deodorant: 60, gommage: 90, 'lait-corps': 60, mains: 60, 'gel-raser': 90, 'apres-rasage': 120, 'huile-barbe': 120, shampoing: 90, coiffant: 120 };
const GARDES = [3, 6, 9, 12, 18, 24, 36], BIENTOT = 14;
const SOINS = Object.keys(DUREES).filter(b => BESOIN[b]);
const plusJours = (s, n) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + n); return iso(d); };
const plusMois = (s, n) => { const d = new Date(s + 'T12:00'), j = d.getDate(); d.setMonth(d.getMonth() + n); if (d.getDate() !== j) d.setDate(0); return iso(d); };
const duree = (n) => n < 14 ? pl(n, 'jour', 'jours') : n < 60 ? Math.round(n / 7) + ' semaines' : Math.round(n / 30.4) + ' mois';
function soinDe(b) {
  const x = ETAT.soins[b]; if (!estObjet(x) || !SOINS.includes(b)) return null;
  const d = x.d >= 1 && x.d <= 1100 ? Math.round(x.d) : DUREES[b], m = GARDES.includes(x.m) ? x.m : b === 'serum' ? 6 : 12, s = { b, d, m, o: estIso(x.o) ? x.o : null, mien: idsDe(b).find(etatP) };
  if (!s.o) return Object.assign(s, { k: 'fini', x: 'Fini' + (x.j ? ' : il a duré ' + duree(d) : '') });
  const fin = plusJours(s.o, d), perime = plusMois(s.o, m), rf = -joursDepuis(fin), rp = -joursDepuis(perime);
  s.reste = Math.min(rf, rp);
  return Object.assign(s, rp < 0 ? { k: 'stop', x: 'Ouvert depuis trop longtemps : à garder ' + m + ' mois, pas plus' } : rp <= BIENTOT && rp <= rf ? { k: 'alerte', x: 'À finir avant le ' + jj(perime) } :
    rf <= 0 ? { k: 'alerte', x: 'Sans doute fini : regarde ce qu\'il reste' } : rf <= BIENTOT ? { k: 'alerte', x: 'Bientôt fini, dans ' + duree(rf) + ' environ' } : { k: 'ok', x: 'Encore ' + duree(s.reste) + ' environ' });
}
const mesSoins = () => SOINS.map(soinDe).filter(Boolean);
const aSurveiller = () => mesSoins().filter(s => s.k === 'stop' || s.k === 'alerte');
const soinsTxt = () => { const n = mesSoins().filter(s => s.o).length, a = aSurveiller().length; return a ? pl(a, 'produit à surveiller', 'produits à surveiller') : n ? pl(n, 'produit ouvert', 'produits ouverts') : 'Quand ils sont ouverts, quand les racheter'; };
const versSoins = () => '<div class="rangs">' + rang('#soins', 'Mes produits de soin', soinsTxt()) + '</div>';
const alerteSoins = () => aSurveiller().length ? versSoins() : '';
function produitHTML(s) {
  const b = s.b, n = BESOIN[b].n, cle = 'soin-' + b, lui = '<span class="sr">' + T(' : ' + n) + '</span>', durees = [...new Set([15, 30, 60, 90, 120, 180, 365, s.d])].sort((x, y) => x - y), retirer = '<button type="button" class="bt petit nu" id="so-r-' + b + '" data-act="soinretire" data-b="' + b + '">Retirer' + lui + '</button>';
  return '<li class="it soin">' + dessin(b) + '<div class="ix"><h3 class="in" id="so-' + b + '">' + T(n) + '</h3>' + (s.mien ? '<p class="nom">' + T(piece(s.mien).n) + '</p>' : '') + (s.o ? '<p class="nom">' + T('Ouvert le ' + jj(s.o)) + '</p>' : '') + '<p class="etat ' + s.k + '">' + T(s.x) + '</p></div>' +
    '<div class="sg"><button type="button" class="bt petit" id="so-a-' + b + '" data-act="' + (s.o ? 'soinfini' : 'soinouvre') + '" data-b="' + b + '">' + (s.o ? 'Il est fini' : T('J\'en ouvre un')) + lui + '</button>' + (s.k === 'ok' ? '' : '<a class="bt petit" href="#piece-' + esc(s.mien || b) + '">Racheter' + lui + '</a>') + (s.o ? '' : retirer) + '</div>' +
    (s.o ? '<details class="plus" data-cle="' + cle + '"' + (ouverts.has(cle) ? ' open' : '') + '><summary>Modifier' + lui + BAS + '</summary><div class="sm"><label for="so-o-' + b + '">' + T('Ouvert le') + '</label><input class="champ" type="date" id="so-o-' + b + '" data-soin="o" data-b="' + b + '" value="' + s.o + '" max="' + auj() + '">' +
      '<label for="so-d-' + b + '">' + T('Il me dure') + '</label><select class="champ" id="so-d-' + b + '" data-soin="d" data-b="' + b + '">' + durees.map(x => '<option value="' + x + '"' + (x === s.d ? ' selected' : '') + '>' + T(duree(x)) + '</option>').join('') + '</select>' +
      '<label for="so-m-' + b + '">' + T('À garder une fois ouvert') + '</label><select class="champ" id="so-m-' + b + '" data-soin="m" data-b="' + b + '">' + GARDES.map(x => '<option value="' + x + '"' + (x === s.m ? ' selected' : '') + '>' + x + ' mois</option>').join('') + '</select>' +
      retirer + '</div></details>'
      : '') + '</li>';
}
function vueSoins() {
  const rg = { stop: 0, alerte: 1, fini: 2, ok: 3 }, L = mesSoins().sort((a, b) => rg[a.k] - rg[b.k] || (a.reste || 0) - (b.reste || 0)), libres = SOINS.filter(b => !L.some(s => s.b === b));
  return retourHTML(RETOURS.soins || { h: '#accueil', t: 'Tous les rayons' }) + '<h2 class="titre">Mes produits de soin</h2><p class="lede">' + T('Note le jour où tu ouvres un produit. La page te dit quand le racheter.') + '</p>' +
    (libres.length ? '<label class="ajout"><span>' + T('J\'ouvre un produit aujourd\'hui') + '</span><select class="champ" id="so-plus"><option value="">Choisir un produit</option>' + libres.map(b => '<option value="' + b + '">' + T(BESOIN[b].n) + '</option>').join('') + '</select></label>' : '') +
    (L.length ? '<ul class="its soins">' + L.map(produitHTML).join('') + '</ul>' : '') +
    '<p class="note">' + T('Les durées sont des estimations. Quand un produit est fini, touche « Il est fini » : la page retient combien de temps il t\'a duré.') + '</p>' +
    '<p class="note">' + T('Sur l\'emballage, le dessin d\'un pot ouvert dit combien de mois le garder : 12M veut dire 12 mois. S\'il sent mauvais ou change d\'aspect, jette-le avant.') + '</p>' +
    '<p class="note">' + T('Ces dates restent privées : elles sont gardées ' + (M.mode === 'compte' ? 'dans ton compte' : 'sur cet appareil') + ', comme ta liste.') + '</p>';
}

/* ------------------------------------------------------------------ un modèle : tailles, suivi du prix, achat */
const ouverts = new Set();
function promoHTML(p) {
  const x = promoActive(p); if (!x) return '';
  const fin = x.fin ? (x.fin === auj() ? 'jusqu\'à ce soir' : 'jusqu\'au ' + jj(x.fin)) : '';
  return '<p class="promo">' + T('Promo : ' + eur(x.p) + [x.n, fin].filter(Boolean).map(s => ', ' + s).join('')) + '</p>';
}
function detailsHTML(p) {
  const bq = boutique(p.s), L = [], r = reglette(p), cle = p.b;
  if (r) L.push(r, '<p class="aide-run">' + T('Plein : en stock. Contour : stock non lu. Barré : absent. Cerclé : ta taille.') + '</p>');
  if (p.ta && p.ta.n && p.ta.g !== 'texte') L.push('<p>' + T(p.ta.n) + '</p>');
  L.push('<p>' + T(bq.n + (p.v ? ', ' + (p.pd ? 'tailles du ' : 'vérifié le ') + jj(p.v) : ', prix indicatif') + (p.pd ? ', prix du ' + jj(p.pd) : '') + '.' + (bq.port ? ' ' + bq.port : '')) + '</p>');
  (p.alt || []).forEach(a => { if (sur(a[1])) L.push('<p>' + dehors(a[1], T(a[0])) + '</p>'); });
  return '<details class="plus" data-cle="' + esc(cle) + '"' + (ouverts.has(cle) ? ' open' : '') + '><summary>' + T('Tailles, boutique et date du prix') + BAS + '</summary><div>' + L.join('') + '</div></details>';
}
// l'âge du prix, dit seulement quand il est trop vieux (ou inconnu)
function agePrix(p) {
  const j = jourPrix(p);
  return !j ? '<p class="age">' + T('Prix indicatif : vérifie-le sur le site.') + '</p>' : joursDepuis(j) > VIEUX ? '<p class="age">' + T('Prix du ' + jj(j) + ', à revérifier sur le site.') + '</p>' : '';
}
function vuePiece(r) {
  const b = r.id, p = piece(b + '-' + r.c), e = etatP(p.id), n = BESOIN[b].n, autres = duStyle(b, p.st || '').length - 1, g = gardee(p.id);
  const bouton = (k, txt) => '<button type="button" class="bt" id="e-' + k + '" data-act="etat" data-id="' + p.id + '" data-e="' + k + '" aria-pressed="' + (e === k) + '">' + (e === k ? COCHE : '') + T(txt) + '</button>';
  return retourHTML(RETOURS.piece || { h: hSorte(b, p.st), t: n }) + '<div class="piece"><section class="carte pm">' + dessin(b, p.st) + '<p class="illu">' + T('Image d\'illustration') + '</p><h2 class="' + (n.length <= 8 ? 'g1' : n.length <= 15 ? 'g2' : 'g3') + '">' + T(n) + '</h2><p class="niv">' + T(niveauDe(p)) + '</p>' +
      '<div class="pl"><p class="pn" id="pn">' + T(p.n) + '</p><p class="pp" id="pp">' + esc(prixTxt(p)) + '</p></div>' +
      agePrix(p) + (p.lot > 1 ? '<p class="pd">' + T(lotTxt(p)) + '</p>' : '') + promoHTML(p) + '<div id="sous-zone">' + sousTonPrix(p) + '</div>' + verdictHTML(p, 'vd') + (conseil(p) ? '<p class="co"><i>Mon conseil</i> ' + T(conseil(p)) + '.</p>' : '') + (p.d ? '<p class="pd">' + avecMots(T(p.d)) + '</p>' : '') + perteHTML(p) +
      // l'adresse à copier : certains ordinateurs refusent d'ouvrir un site depuis Claude (03/12/2026, liens des livres)
      voirHTML(p) + (sur(p.u) ? '<button type="button" class="lien" id="b-copier" data-act="lienboutique" data-u="' + esc(p.u) + '">' + T('Copier l\'adresse de la boutique') + '</button>' : '') +
      '<button type="button" class="bt" id="co-' + p.id + '" data-act="coeur" data-id="' + p.id + '" aria-pressed="' + g + '">' + (g ? COCHE + 'Dans ma liste' : COEUR + 'Garder dans ma liste') + '</button><div class="duo">' + bouton('ai', 'Je l\'ai déjà') + bouton('achete', 'Acheté') + '</div>' +
      detailsHTML(p) + suiviHTML(p) + '</section>' +
    '<section class="autres">' + rang(hSorte(b, p.st), 'Voir les ' + autres + ' autres modèles' + (p.st ? ' MobLand' : ''), p.st ? 'Rangés par budget' : 'Et comparer les 3 budgets') + (G.dePiece[b] ? rang(hrefRub(G.dePiece[b]), 'Dans le guide : ' + G.titres[G.dePiece[b]], 'Les marques, les alternatives, les prix') : '') + '</section></div>';
}

/* ------------------------------------------------------------------ rubrique : pièces */
// q : mots cherchés dans le nom, la marque, la sorte de pièce, la famille et la boutique ; tri : la liste à plat, triée
const F = { th: '', f: '', taille: false, promo: false, baisse: false, tri: '', q: '' };
const TRIS = [['', 'Ordre du guide'], ['prix', 'Prix croissant'], ['prixd', 'Prix décroissant'], ['marque', 'Marque, de A à Z']];
// thème d'une sorte de pièce : celui de la tenue, de la routine ou de la collection qui la contient
const THEMES = [['', 'Tout'], ['style', 'Style'], ['soin', 'Soin'], ['mindset', 'Mindset'], ['objets', 'Objets']];
const THEME = Object.create(null);
C.tenues.forEach(t => t.propres.concat(t.opt).forEach(b => { THEME[b] = THEME[b] || t.th || 'style'; }));
const danstheme = (b) => (!F.th || THEME[b] === F.th) && (!F.f || BESOIN[b].f === F.f);
const motsP = () => nu(F.q).toLowerCase().split(' ').filter(Boolean);
const filtreP = () => F.taille || F.promo || F.baisse || !!F.tri || motsP().length > 0;
const texteDeP = (p) => nu([p.n, p.m, BESOIN[p.b].n, BESOIN[p.b].f, boutique(p.s).n].join(' ')).toLowerCase();
const filtrees = () => {
  const mots = motsP(), L = C.pieces.map(x => piece(x.id)).filter(p => danstheme(p.b) && (!F.promo || promoActive(p)) && (!F.baisse || baisseDe(p)) && (!F.taille || ['ok', 'doute', 'sans'].includes(verdict(p).k)) && (!mots.length || mots.every(m => texteDeP(p).includes(m))));
  return F.tri === 'prix' ? L.sort((a, b) => prixDuJour(a) - prixDuJour(b)) : F.tri === 'prixd' ? L.sort((a, b) => prixDuJour(b) - prixDuJour(a)) : F.tri === 'marque' ? L.sort((a, b) => String(a.m || a.n).localeCompare(String(b.m || b.n), 'fr')) : F.baisse ? L.sort(plusForte) : L;
};
const besoinsFiltres = () => C.besoins.filter(b => danstheme(b.id));
function grillePieces() {
  if (!filtreP()) return '<div class="grille">' + besoinsFiltres().map(b => { const P = CHOIX[b.id].map(c => piece(b.id + '-' + c).p), e = etatDe(b.id); return tuile({ cl: e ? 'a-toi' : '', id: 'n-' + b.id, h: hSorte(b.id, enMob), t: b.n, ic: dessin(b.id, enMob), m: entre(Math.min(...P), Math.max(...P)), d: e ? etatTxt(e) : P.length > 3 ? P.length + ' choix' : '' }); }).join('') + '</div>';
  const L = filtrees();
  return L.length ? '<div class="grille">' + L.map(p => tuile(Object.assign({ id: 'f-' + p.id, h: '#piece-' + p.b + '-' + p.c, t: p.n, m: BESOIN[p.b].n, s: mentionDe(p) }, F.baisse ? prixBaisse(p) : prixTuile(p)))).join('') + '</div>' : '<p class="vide">' + T(motsP().length ? 'Aucune pièce pour « ' + F.q.trim() + ' » avec ces filtres. Essaie un mot plus court, ou choisis « Tout ».' : 'Aucune pièce avec ces filtres. Retire « Dans ma taille » ou change de famille.') + '</p>';
}
const comptePieces = () => T(filtreP() ? filtrees().length + ' pièces sur ' + C.pieces.length : besoinsFiltres().length + ' sortes de pièces, ' + somme(besoinsFiltres(), b => CHOIX[b.id].length) + ' choix');
function vuePieces() {
  const fam = F.th ? [...new Set(C.besoins.filter(b => THEME[b.id] === F.th).map(b => b.f))] : [];
  const tri = TRIS.find(x => x[0] === F.tri) || TRIS[0];
  return retourHTML({ h: '#accueil', t: 'Tous les rayons' }) + '<h2 class="titre">Toutes les pièces</h2>' +
    '<div class="outils-p"><label class="cherche"><span class="sr">Chercher dans les pièces</span><input class="champ" type="search" id="q-pieces" placeholder="' + T('Nom, marque, boutique…') + '" value="' + esc(F.q) + '" autocomplete="off" spellcheck="false" enterkeyhint="search"></label>' +
    '<label class="choixb"><span class="sr">Trier les pièces</span><span class="cb" aria-hidden="true">' + T(tri[1]) + BAS + '</span><select id="s-tri">' + TRIS.map(x => '<option value="' + x[0] + '"' + (x[0] === F.tri ? ' selected' : '') + '>' + T(x[1]) + '</option>').join('') + '</select></label></div>' +
    '<div class="themes" role="group" aria-label="Thème">' + THEMES.map(([k, nom]) => '<button type="button" id="f-th-' + (k || 'tout') + '" data-act="theme" data-v="' + k + '" aria-pressed="' + (F.th === k) + '">' + nom + '</button>').join('') + '</div>' +
    (fam.length > 1 ? '<div class="glisse"><div class="chips" role="group" aria-label="Famille">' + [''].concat(fam).map(f => '<button type="button" class="chip" id="f-f-' + (f ? sansAccent(f) : 'tout') + '" data-act="famille" data-v="' + esc(f) + '" aria-pressed="' + (F.f === f) + '">' + (f || 'Tout') + '</button>').join('') + '</div></div>' : '') +
    '<div class="chips bascules" role="group" aria-label="Filtrer"><button type="button" class="chip" id="f-taille" data-act="filtre" data-k="taille" aria-pressed="' + F.taille + '">Dans ma taille</button><button type="button" class="chip" id="f-promo" data-act="filtre" data-k="promo" aria-pressed="' + F.promo + '">En promo</button><button type="button" class="chip" id="f-baisse" data-act="filtre" data-k="baisse" aria-pressed="' + F.baisse + '">En baisse</button></div>' +
    '<p class="compte" id="compte" aria-live="polite">' + comptePieces() + '</p><div id="gp">' + grillePieces() + '</div>';
}

/* ------------------------------------------------------------------ rubrique : ma liste */
function chiffres() {
  const L = listeIds(), reste = L.filter(id => !etatP(id)), ach = L.filter(id => etatP(id) === 'achete'), ai = L.filter(id => etatP(id) === 'ai');
  const du = somme(reste, id => piece(id).p), dep = somme(ach, payeP), bu = typeof ETAT.budget === 'number' ? ETAT.budget : null, tot = du + dep;
  return { reste, ach, ai, du, promos: somme(reste, id => piece(id).p - prixDuJour(piece(id))), dep, bu, tot, max: bu ? Math.max(bu, tot) : tot || 1 };
}
const budgetTxt = (x) => x.bu === null ? 'Écris le montant que tu te donnes.' : x.tot > x.bu ? 'Tu dépasses de ' + eur0(x.tot - x.bu) + '.' : 'Il te reste ' + eur0(x.bu - x.tot) + ' de marge.';
const jaugeHTML = (x) => x.bu ? '<i class="a" style="width:' + (x.dep / x.max * 100).toFixed(1) + '%"></i><i class="r" style="width:' + (x.du / x.max * 100).toFixed(1) + '%"></i>' : '';
function majBilan() {
  const x = chiffres();
  $('#bl-dep').textContent = eur0(x.dep); const t = $('#bu-txt'); t.innerHTML = T(budgetTxt(x)); t.className = x.bu !== null && x.tot > x.bu ? 'alerte-b' : '';
  const j = $('#jauge'); j.hidden = !x.bu; j.innerHTML = jaugeHTML(x);
}
const nomLien = (p) => sur(p.u) ? dehors(p.u, T(p.n)) : T(p.n);
function itemHTML(id) {
  const p = piece(id), x = promoActive(p), s = souciDe(p), n = BESOIN[p.b].n;
  return '<li class="it">' + dessin(p.b, p.st) + '<div class="ix"><a class="in" id="i-' + id + '" href="#piece-' + id + '">' + T(n) + '</a><p class="nom">' + nomLien(p) + '</p>' + (s ? '<p class="ts">' + T(maj(s)) + '</p>' : '') + '</div><p class="ip">' + esc(prixTxt(p)) + (x ? '<small>' + T('promo ' + eur(x.p)) + '</small>' : '') + (p.lot > 1 ? '<small>' + T(parPaire(p) + ' la paire') + '</small>' : '') + '</p>' +
    '<div class="ig"><button type="button" class="bt petit" id="i-ac-' + id + '" data-act="etat" data-id="' + id + '" data-e="achete">Acheté<span class="sr">' + T(' : ' + n) + '</span></button><button type="button" class="bt petit nu" id="co-' + id + '" data-act="coeur" data-id="' + id + '">Retirer<span class="sr">' + T(' : ' + n) + '</span></button></div></li>';
}
const parBoutique = (L) => { const o = {}; L.forEach(id => { const s = piece(id).s; (o[s] = o[s] || []).push(id); }); return o; };
function vueListe() {
  const x = chiffres(), par = parBoutique(x.reste), cout = (L) => somme(L, id => piece(id).p);
  const groupes = Object.keys(par).sort((a, b) => cout(par[b]) - cout(par[a])).map(s => {
    const bq = boutique(s), tot = somme(par[s], id => prixDuJour(piece(id))), port = bq.port ? bq.port + (bq.des && tot < bq.des ? ' Il te manque ' + eur(bq.des - tot) + '.' : '') : '';
    return '<section class="carte"><div class="gh"><h3>' + T(bq.n) + '</h3>' + (par[s].length > 1 ? '<span class="gt">' + esc(eur(cout(par[s]))) + '</span>' : '') + '</div>' + (port ? '<p class="port">' + T(port) + '</p>' : '') + '<ul class="its">' + par[s].map(itemHTML).join('') + '</ul></section>';
  }).join('');
  return '<h2 class="titre">Ma liste</h2>' + (x.reste.length ? '<div class="total"><p>' + T(pl(x.reste.length, 'pièce à acheter', 'pièces à acheter')) + (x.promos > 0.5 ? '<small>' + T(eur0(x.du - x.promos) + ' avec les promos') + '</small>' : '') + '</p><strong class="gros" id="bl-reste">' + esc(eur0(x.du)) + '</strong></div><div class="cartes serrees">' + groupes + '</div>' +
      '<div class="acts"><button type="button" class="bt doux" id="b-copier" data-act="copier">Copier ma liste</button><button type="button" class="bt doux" id="b-vider" data-act="viderliste">Vider ma liste</button></div><div id="copie"></div>'
      : '<p class="vide">' + T(x.ach.length + x.ai.length ? 'Plus rien à acheter. Touche le cœur d\'une pièce pour la garder ici.' : 'Ta liste est vide. Touche le cœur d\'une pièce pour la garder ici.') + '</p><p class="suite"><a class="bt plein" href="#accueil">Voir les rayons</a></p>') +
    (x.ach.length ? '<h3 class="st">Acheté</h3><section class="carte"><ul class="its nu">' + x.ach.map(id => { const p = piece(id), n = BESOIN[p.b].n; return '<li class="it">' + dessin(p.b, p.st) + '<div class="ix"><a class="in" href="#piece-' + id + '">' + T(n) + '</a><p class="nom">' + T(p.n) + '</p></div><label class="ip"><span class="sr">' + T('Prix payé, ' + n) + '</span><input class="champ paye" id="paye-' + id + '" data-id="' + id + '" inputmode="decimal" autocomplete="off" value="' + virg(payeP(id).toFixed(2).replace(/\.00$/, '')) + '"></label><div class="ig"><button type="button" class="bt petit nu" id="i-re-' + id + '" data-act="etat" data-id="' + id + '" data-e="achete">' + T('Annuler l\'achat') + '<span class="sr">' + T(' : ' + n) + '</span></button></div></li>'; }).join('') + '</ul></section>' : '') +
    (x.ai.length ? '<h3 class="st">' + T('Déjà à toi') + '</h3><section class="carte"><ul class="lignes">' + x.ai.map(id => '<li><span><b>' + T(BESOIN[piece(id).b].n) + '</b><small>' + T(piece(id).n) + '</small></span><button type="button" class="bt petit" id="i-ra-' + id + '" data-act="etat" data-id="' + id + '" data-e="ai">Enlever</button></li>').join('') + '</ul></section>' : '') +
    '<h3 class="st">Mon budget</h3><div class="carte bilan"><label class="ligne-b"><span>Ce que tu te donnes, en euros</span><input class="champ" id="budget" inputmode="decimal" autocomplete="off" placeholder="ex. 600" value="' + (x.bu === null ? '' : virg(x.bu)) + '"></label><div class="jauge" id="jauge" aria-hidden="true"' + (x.bu ? '' : ' hidden') + '>' + jaugeHTML(x) + '</div><p id="bu-txt"' + (x.bu !== null && x.tot > x.bu ? ' class="alerte-b"' : '') + '>' + T(budgetTxt(x)) + '</p><p>' + T('Déjà dépensé : ') + '<b id="bl-dep">' + esc(eur0(x.dep)) + '</b></p></div>' + suivisHTML();
}
function texteListe() {
  const L = aAcheter(), par = parBoutique(L);
  return ['Ma liste Lifestyle by M., ' + jj(auj()), 'Reste à acheter : ' + eur0(somme(L, id => piece(id).p))].concat(Object.keys(par).map(s => '\n' + boutique(s).n + '\n' + par[s].map(id => { const p = piece(id); return '- ' + BESOIN[p.b].n + ' : ' + p.n + ', ' + prixTxt(p) + ' (' + verdict(p).x + ')' + (p.u ? '\n  ' + p.u : ''); }).join('\n'))).join('\n');
}

/* ------------------------------------------------------------------ rubrique : mes tailles */
const pasDe = (a, b, s) => { const o = []; for (let x = a; x <= b + 1e-9; x += s) o.push(Math.round(x * 10) / 10); return o; };
const GTAILLES = [
  ['haut', 'Chemises, t-shirts, vestes', 'Plusieurs tailles possibles si tu es entre deux.', LETTRES],
  ['bas', 'Joggings, shorts, caleçons', 'Souvent la même taille que tes hauts.', LETTRES],
  ['w', 'Jean, tour (W)', 'Le premier chiffre de l\'étiquette de ton jean.', [28, 29, 30, 31, 32, 33, 34, 36, 38, 40, 42, 44, 46, 48, 50, 52, 54]],
  ['l', 'Jean, longueur (L)', 'Le deuxième chiffre de l\'étiquette.', [30, 32, 34, 36]],
  ['pied', 'Chaussures (pointure EU)', 'Ajoute la demi-pointure si tu hésites.', [39, 40].concat(pasDe(40.5, 48.5, 0.5), [49, 50])],
  ['ceinture', 'Ceinture (cm)', 'De l\'ardillon au trou que tu utilises.', pasDe(80, 125, 5)],
  ['tete', 'Chapeau (tour de tête en cm)', 'Autour du front, un doigt au-dessus des sourcils.', pasDe(54, 62, 1)]
];
function conseilsHTML() {
  const m = ETAT.mesures, L = [], n = (k) => nombre(m[k]);
  const pouces = (c) => c / 2.54, proche = (v, S) => S.filter(x => Math.abs(x - v) <= 1.2).sort((a, b) => Math.abs(a - v) - Math.abs(b - v)).slice(0, 2).sort((a, b) => a - b);
  if (n('taille')) { const p = proche(pouces(n('taille')), GTAILLES[2][3]); if (p.length) L.push('Jean : ' + virg((Math.round(pouces(n('taille')) * 10) / 10)) + ' pouces de tour, donc ' + liste(p.map(x => 'W' + x), 'ou') + '.'); }
  if (n('entrejambe')) { const p = proche(pouces(n('entrejambe')), [30, 32, 34, 36]); if (p.length) L.push('Longueur de jean : ' + liste(p.map(x => 'L' + x), 'ou') + '.'); }
  if (n('tete')) L.push('Chapeau : ' + virg(n('tete')) + ' cm. Les Stetson taillent environ 1 cm plus grand.');
  if (n('cou')) L.push('Oxford L.L.Bean : col de ' + virg(Math.ceil(pouces(n('cou')) * 2 - 0.2) / 2) + ' pouces.');
  if (n('pied')) L.push('Boots Red Wing : cherche ' + virg(n('pied')) + ' cm dans le tableau de la fiche, et descends d\'une demi-pointure.');
  return L.length ? L.map(x => '<li>' + T(x) + '</li>').join('') : '<li>' + T('Remplis tes mesures : les tailles conseillées s\'affichent ici.') + '</li>';
}
// un réglage : son nom, ses valeurs (une croix pour en retirer une) et un menu ; pre distingue la page de la fenêtre
const choixMenu = (id, attr, vide, L, act) => '<select class="champ" id="' + id + '" ' + attr + '><option value="">' + T(vide) + '</option>' + L.map(([v, t]) => '<option value="' + v + '"' + (v === act ? ' selected' : '') + '>' + T(t) + '</option>').join('') + '</select>';
const niveauHTML = (pre) => '<div class="rt"><label for="' + pre + 'niveau">Budget</label><div class="rc">' + choixMenu(pre + 'niveau', 'data-niveau', 'Tous les budgets', ['p', 'm', 'r'].map(k => [k, NIVEAU[k]]), ETAT.niveau) + '</div></div>';
function tailleHTML(g, pre) {
  const [, t, a, S] = GTAILLES.find(x => x[0] === g), ok = confirmee(g), mine = miennes(g);
  return '<div class="rt"><label for="' + pre + g + '">' + T(t) + '</label>' + (pre === 'tl-' ? '<p class="aide">' + T(a) + '</p>' : '') + (!ok && mine.length ? '<p class="etq">' + T('Supposée : ' + mine.map(x => nomTaille(g, x)).join(', ')) + '</p>' : '') + '<div class="rc">' +
    (ok ? mine.map(x => '<button type="button" class="chip ok" id="' + pre + g + '-' + String(x).replace('.', '_') + '" data-act="taille" data-g="' + g + '" data-v="' + x + '"><span class="sr">Retirer </span>' + T(nomTaille(g, x)) + CROIX + '</button>').join('') : '') +
    choixMenu(pre + g, 'data-taille="' + g + '"', ok ? 'Ajouter' : 'Choisir', S.filter(x => !ok || !mine.includes(x)).map(x => [x, nomTaille(g, x)])) + '</div>' +
    (ok && (SUPPOSEES[g] || []).length ? '<button type="button" class="lien" id="' + pre + 'raz-' + g + '" data-act="taille-raz" data-g="' + g + '">' + T('Revenir à la taille supposée') + '</button>' : '') + '</div>';
}
// la fenêtre « Changer » : l'essentiel, sans quitter la page
function remplirReglages() {
  const d = $('#reglages'), a = document.activeElement, id = a && d.contains(a) && a.id;
  d.innerHTML = '<h2 id="rg-t">' + T('Mes réglages') + '</h2>' + niveauHTML('rg-') + ['haut', 'bas', 'w', 'pied'].map(g => tailleHTML(g, 'rg-')).join('') + '<button type="button" class="bt plein" id="rg-ok" data-act="fermer">Voir les pièces</button><p><a href="#tailles">Toutes mes tailles et mes mesures</a></p>';
  const el = id && document.getElementById(id); if (el) el.focus();
}
function vueTailles() {
  return retourHTML(PLUS) + '<h2 class="titre">Mes tailles et mon budget</h2><p class="lede">' + T('Choisis tes tailles : toute la page s\'y adapte. Tu peux en mettre plusieurs.') + '</p><section class="carte rts">' + niveauHTML('tl-') + GTAILLES.map(x => tailleHTML(x[0], 'tl-')).join('') + '</section>' +
    '<section class="carte gtaille"><div class="gh"><h3>Mes mesures</h3><span class="etq ok">' + T('en centimètres') + '</span></div><div class="mesures">' +
    C.mesures.map(([k, t, how, use]) => '<div class="mes"><label for="me-' + k + '">' + T(t) + '</label><p class="aide">' + T(how + ' ' + use) + '</p><div class="mc">' + (k === 'largeur' ? '<select class="champ" id="me-largeur" data-mesure="largeur"><option value="">-</option>' + ['Normale', 'Large'].map(x => '<option' + (ETAT.mesures.largeur === x ? ' selected' : '') + '>' + x + '</option>').join('') + '</select>' : '<input class="champ" id="me-' + k + '" data-mesure="' + k + '" inputmode="decimal" autocomplete="off" value="' + esc(ETAT.mesures[k] || '') + '"> <span>cm</span>') + '</div></div>').join('') + '</div>' +
    '<h3 style="margin-top:24px">' + T('Tailles conseillées') + '</h3><ul class="paires" id="conseils">' + conseilsHTML() + '</ul></section>' +
    '<p class="note">' + T(PROPRIO ? 'Tes tailles, tes mesures et tes choix restent dans ton espace privé : personne d\'autre ne les voit, même si tu partages la page. Claude peut les relire quand tu le lui demandes.'
      : 'Tes tailles, tes mesures et tes choix restent sur cet appareil : personne d\'autre ne les voit.') + '</p>' +
    '<p style="margin:10px 4px 0"><button type="button" class="lien" id="raz" data-act="raz">' + T('Remettre à zéro ma liste et mes achats') + '</button></p>';
}

/* ------------------------------------------------------------------ rubrique : lexique (marques et mots) */
let MARQUES_ICI = false;
const marqueHTML = (m) => { const n = m.q ? piecesTrouvees(m.q).length : 0; return '<li><p class="mn">' + dehors(m.u, T(m.n)) + '</p><p class="mo">' + T(m.o) + '</p><p>' + T(maj(m.d)) + '</p>' + (n ? '<a class="lien ici" href="' + esc(hashCherche(m.q, 'pieces')) + '">' + pl(n, 'pièce', 'pièces') + ' ici</a>' : '') + '</li>'; };
const motHTML = (m) => '<li><p class="mn">' + T(m[0]) + '</p><p>' + T(m[1]) + '</p>' + (RUB[m[2]] ? '<p class="mo"><a href="' + hrefRub(m[2]) + '">' + T('Dans le guide : ' + G.titres[m[2]]) + '</a></p>' : '') + '</li>';
const MOTS = G.mots.map(m => m[0].replace(/ \(.*$/, '').replace(/^Cousu /, '')).filter(x => x.length > 3 && x !== 'Brut').sort((a, b) => b.length - a.length);
const RE_MOTS = new RegExp('(^|[^\\wÀ-ÿ-])(' + MOTS.join('|') + ')(?![\\wÀ-ÿ-])', 'gi');
const avecMots = (h) => h.replace(RE_MOTS, (x, a, m) => a + '<a class="mot" href="' + hashCherche(m, 'mots') + '">' + m + '</a>');
function vueLexique(r) {
  const mots = r.id === 'mots', L = C.marques.filter(m => !MARQUES_ICI || m.q);
  return retourHTML(PLUS) + '<h2 class="titre">Lexique</h2><div class="chips" style="margin:10px 0 0"><a class="chip" id="lx-marques" href="#lexique"' + (mots ? '' : ' aria-current="page"') + '>' + T('Les marques, ' + C.marques.length) + '</a><a class="chip" id="lx-mots" href="#lexique-mots"' + (mots ? ' aria-current="page"' : '') + '>' + T('Les mots, ' + G.mots.length) + '</a></div>' +
    (mots ? '<ul class="mliste" style="margin-top:16px">' + G.mots.map(motHTML).join('') + '</ul>'
      : '<div class="glisse" style="margin-top:10px"><div class="lettres" role="group" aria-label="Aller à la lettre">' + [...new Set(C.marques.map(m => m.l))].map(l => '<button type="button" data-act="lettre" data-l="' + (l === '#' ? 'n' : l) + '">' + (l === '#' ? '0-9' : l) + '</button>').join('') + '</div></div>' +
        '<div class="chips" style="margin-top:10px"><button type="button" class="chip" id="fm-ici" data-act="marquesici" aria-pressed="' + MARQUES_ICI + '">Avec des pièces ici</button></div>' +
        '<p class="compte" id="compte-m">' + T(L.length + ' marques sur ' + C.marques.length) + '</p>' +
        [...new Set(L.map(m => m.l))].map(l => '<section class="mgroupe" id="m-' + (l === '#' ? 'n' : l) + '"><h3>' + (l === '#' ? '0 à 9' : l) + '</h3><ul class="mliste">' + L.filter(m => m.l === l).map(marqueHTML).join('') + '</ul></section>').join(''));
}

/* ------------------------------------------------------------------ recherche : pièces, guide, marques, mots, boutiques, rubriques */
const Q = { q: '', type: '', tout: {}, vue: '' };
const TYPES = [['sortes', 'Sortes de pièces'], ['rubriques', 'Rubriques'], ['pieces', 'Modèles'], ['looks', 'Inspirations'], ['guide', 'Guide'], ['marques', 'Marques'], ['mots', 'Mots'], ['boutiques', 'Boutiques']];
const ESSAIS = ['santiags', 'Filson', 'flanelle', 'Yellowstone', 'chaussettes chaudes', 'cuir', 'retouche'];
// claude.ai efface une adresse qui contient autre chose que des lettres simples, des chiffres et des tirets
const enAdresse = (q) => nu(q).replace(/[^a-z0-9]+/g, '-').slice(0, 48).replace(/^-+|-+$/g, '');
const hashCherche = (q, type) => { const k = enAdresse(q); return k ? '#recherche-' + k + (type ? '--' + type : '') : '#accueil'; };
const enClair = (k) => ESSAIS.concat(C.marques.map(m => m.q || m.n)).find(x => enAdresse(x) === k) || k.replace(/-/g, ' ');
// ce qu'on tape n'est pas toujours le mot choisi par la page
const VOISINS = { jean: 'denim pantalon', pantalon: 'chino', chemise: 'pression nacre', chemisenoire: 'chemise', hoodie: 'hoodie pull capuche molleton', jogging: 'survetement', baskets: 'sneakers tennis', boots: 'bottes bottines cuir santiag', 'bottes-travail': 'boots chaussures de securite',
  henley: 't-shirt boutons', manteau: 'parka doudoune hiver', sacoche: 'bandouliere', parfum: 'eau de toilette', coiffant: 'gel pate cire',
  bottines: 'bottes derbies ville mariage', running: 'course baskets', casquette: 'trucker', chapeau: 'cowboy western', ceinture: 'cuir', calecon: 'slip boxer sous-vetement', chaudes: 'hiver froid', quotidien: 'bureau coton', montre: 'bracelet', lunettes: 'soleil',
  blouson: 'cuir perfecto aviateur bomber', vestehab: 'blazer mariage daim', coupevent: 'pluie impermeable', tshirt: 'tee', tshirtsport: 'tee', short: 'bermuda',
  bracelet: 'bijou gourmette manchette accessoire', bague: 'bijou chevaliere anneau accessoire', collier: 'bijou pendentif chaine accessoire', bonnet: 'hiver froid laine accessoire',
  echarpe: 'hiver froid laine cache-cou accessoire', gants: 'hiver froid cuir accessoire', bandana: 'foulard accessoire', cravate: 'tricot soie habille mariage accessoire', portefeuille: 'porte-cartes porte-cles cuir accessoire',
  sac: 'tote cabas sac-a-dos accessoire', gourde: 'bouteille thermos isotherme sport accessoire', sacsport: 'duffle salle sport accessoire',
  montresport: 'chronometre course sport accessoire' };
const nu = (s) => sansAccent(String(s == null ? '' : s)).replace(/œ/g, 'oe').replace(/[’'`]/g, ' ').replace(/\{\{\w+\}\}|<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
// tous les mots tapés doivent être là ; accents, pluriels et ordre ne comptent pas
const motsDe = (q) => nu(q).split(/[^a-z0-9&.+]+/).filter(Boolean).slice(0, 8).map(m => m.length > 3 ? m.replace(/[sx]$/, '') : m);
const dedans = (txt, m, debut) => { for (let i = txt.indexOf(m); i >= 0; i = txt.indexOf(m, i + 1)) if (!debut || i === 0 || !/[a-z0-9]/.test(txt[i - 1])) return true; return false; };
const points = (x, M, debut) => { let n = 0; for (const m of M) { if (dedans(x.t, m, debut)) n += x.t.startsWith(m) ? 5 : 3; else if (dedans(x.r, m, debut)) n += 1; else return 0; } return n; };
const cacheT = {};
function texteP(id) {
  if (cacheT[id]) return cacheT[id];
  const p = piece(id), b = BESOIN[p.b];
  return (cacheT[id] = { t: nu(p.n + ' ' + b.n), r: nu([b.f, boutique(p.s).n, niveauDe(p), p.d, VOISINS[p.b]].join(' ')) });
}
function piecesTrouvees(q) { const M = motsDe(q); return M.length ? C.pieces.filter(x => points(texteP(x.id), M, true)) : []; }
const rang = (h, t, m, d, ic) => '<a class="choixc" href="' + esc(h) + '">' + (ic || '') + '<span><b>' + T(t) + '</b>' + (m ? '<small>' + T(m) + '</small>' : '') + '</span>' + (d || DROITE) + '</a>';
// un modèle précis en une ligne, avec son prix et son cœur
const rangModele = (p, t, m, ic) => { const s = souciDe(p), x = promoActive(p); return '<div class="rang-m">' + rang('#piece-' + p.id, t, m + (s ? ', ' + s : ''), '<span class="td">' + esc(prixTxt(p)) + (x ? '<small class="ts">' + T('promo ' + eur(x.p)) + '</small>' : '') + '</span>', ic || dessin(p.b, p.st)) + coeur(p) + '</div>'; };
// tout ce qui ne change pas : fabriqué une fois
let FONDS = null;
function fonds() {
  if (FONDS) return FONDS;
  const L = [], poser = (type, t, r, html) => L.push({ type, t: nu(t), r: nu(r), html });
  [['Idées de tenues', '#reference', 'total budget tenue'], ['Inspirations', '#inspirations', 'looks films series cinema idees style'], ['Toutes les pièces', '#pieces', 'choix promo'], ['Ma liste', '#liste', 'achats acheter depense budget prix suivis'], ['Mes tailles et mon budget', '#tailles', 'mesures pointure tour tete cou reglages'],
    ['Lexique', '#lexique', 'marques mots glossaire'], ['Boutiques', '#boutiques', 'magasins region'], ['Le guide', '#guide', ''], ['Partager', '#partager', 'adresse lien qr code installer autre appareil']]
    .forEach(x => poser('rubriques', x[0], x[2], rang(x[1], x[0], 'Rubrique')));
  C.tenues.forEach(t => { const nom = nomTheme(t) + t.t; poser('rubriques', nom, t.sub + ' ' + t.lede + ' ' + (t.tip || ''), rang('#' + t.id, nom, t.sub)); });
  G.groupes.forEach(g => g.r.filter(id => RUB[id]).forEach(id => {
    const R = RUB[id];
    poser('rubriques', R.t, R.lede, rang(hrefRub(id), R.t, 'Guide, ' + g.t.toLowerCase()));
    R.c.forEach((x, i) => {
      const h = '#guide-' + id + '-' + i;
      if (x.k === 'c') poser('guide', x.b + ' ' + (x.m || ''), [R.t, x.tag, x.o, x.t, x.w].join(' '), rang(h, x.b + (x.m ? ', ' + x.m : ''), R.t + (x.tag ? ', ' + x.tag.charAt(0).toLowerCase() + x.tag.slice(1) : ''), x.p ? '<span class="td">' + T(x.p) + '</span>' : ''));
      else if (x.k === 'o') poser('guide', x.b + ' entretien', x.m + ' ' + x.i.join(' '), rang(h, x.b, R.t + ', ' + x.m));
      else if (x.k === 't') poser('guide', x.l, R.t + ' ' + x.h, rang(h, x.l, R.t));
    });
  }));
  C.looks.forEach(l => poser('looks', l.o + ' ' + l.t, l.l.map(x => x[1]).join(' '), rang('#inspirations-' + l.id, l.t, l.o)));
  C.marques.forEach(m => poser('marques', m.n, m.o + ' ' + m.d, () => marqueHTML(m)));
  G.mots.forEach(m => poser('mots', m[0], m[1], () => motHTML(m)));
  let n = 0;
  C.locales.forEach(d => d.shops.forEach(s => poser('boutiques', s.b, [d.n, s.tag, s.addr, s.t].join(' '), rang('#boutiques-' + n++, s.b, d.n + ', ' + s.tag.toLowerCase().replace('france', 'France')))));
  return (FONDS = L);
}
// faute de frappe : les noms les plus proches de ce qui a été tapé
let NOMS = null;
function distance(a, b) {
  let l = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(l[j] + 1, n[j - 1] + 1, l[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); l = n; }
  return l[b.length];
}
function proches(q) {
  if (!NOMS) {
    NOMS = new Map(); const poser = (s) => String(s).split(/[\s,/’'()«»]+/).forEach(x => { const k = nu(x); if (k.length >= 4 && !NOMS.has(k)) NOMS.set(k, x); });
    C.marques.forEach(m => poser(m.n)); G.mots.forEach(m => poser(m[0])); Object.values(G.titres).forEach(poser); C.besoins.forEach(b => poser(b.n)); C.pieces.forEach(p => poser(p.n)); C.locales.forEach(d => d.shops.forEach(s => poser(s.b)));
    C.looks.forEach(l => poser(l.o.match(/[A-ZÀ-Ý][\wÀ-ÿ]+/g).join(' '))); // les noms propres : acteurs, films
  }
  const S = [];
  motsDe(q).filter(m => m.length >= 4).forEach(m => NOMS.forEach((x, k) => {
    const d = Math.min(distance(m, k), distance(m, k.slice(0, m.length)), distance(m, k.slice(0, m.length + 1)));
    if (d > 0 && d <= (m.length >= 6 ? 2 : 1) && k[0] === m[0]) S.push([d, Math.abs(k.length - m.length), x]);
  }));
  return [...new Set(S.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]))].slice(0, 4);
}
function chercher(q) {
  const M = motsDe(q); if (M.join('').length < 2) return null;
  const essai = (debut) => {
    const R = fonds().map(x => [points(x, M, debut), x]).filter(x => x[0]);
    C.pieces.forEach(x => {
      const n = points(texteP(x.id), M, debut); if (!n) return;
      const p = piece(x.id);
      R.push([n, { type: 'pieces', html: rangModele(p, p.n, BESOIN[p.b].n + ', ' + niveauDe(p).toLowerCase()) }]);
    });
    C.besoins.forEach(x => { const n = points({ t: nu(x.n), r: nu(x.f + ' ' + (VOISINS[x.id] || '')) }, M, debut); if (n) R.push([n, { type: 'sortes', html: () => tuileSorte(x.id) }]); });
    // une rubrique dont le nom répond écarte celles qui ne font que citer le mot
    const nommee = R.some(x => x[1].type === 'rubriques' && x[0] >= 3);
    return R.filter(x => x[1].type !== 'rubriques' || !nommee || x[0] >= 3).sort((a, b) => b[0] - a[0]);
  };
  const R = essai(true); if (R.length) return R;
  const A = essai(false); A.approche = true; return A;
}
const MAX = 6;
function resultatsHTML() {
  const R = chercher(Q.q);
  if (!R) return accueilHTML();
  const P = R.length && !R.approche ? [] : proches(Q.q), aide = P.length ? '<p class="compte">' + T('Tu cherchais peut-être :') + '</p><div class="chips" id="proches">' + P.map(x => '<button type="button" class="chip" data-act="essai" data-q="' + esc(x) + '">' + T(x) + '</button>').join('') + '</div>' : '';
  if (!R.length) return '<p class="vide">' + T('Rien pour « ' + Q.q.trim() + ' ».' + (P.length ? '' : ' Essaie un mot plus court, ou le nom d\'une marque.')) + '</p>' + aide;
  const par = {}; R.forEach(x => { (par[x[1].type] = par[x[1].type] || []).push(x[1]); });
  const la = TYPES.filter(t => par[t[0]]), type = par[Q.type] ? Q.type : '';
  // le groupe qui répond le mieux passe devant ; à peu près égal, les pièces d'abord, et une rubrique qui porte ce nom avant tout
  const force = (t) => { const n = R.find(x => x[1].type === t)[0]; return n + (t === 'sortes' ? 6 : t === 'pieces' ? 3 : t === 'guide' ? 1 : t === 'rubriques' && n >= 3 ? 5 : 0); };
  const ordre = la.slice().sort((a, b) => force(b[0]) - force(a[0]));
  return '<p class="compte" id="compte-q">' + T(R.approche ? 'Rien d\'exact. Ce qui s\'en approche :' : pl(R.length, 'résultat', 'résultats')) + '</p>' + (R.approche ? aide : '') +
    (la.length > 1 ? '<div class="glisse"><div class="chips" role="group" aria-label="Sorte de résultats"><button type="button" class="chip" id="qt-tout" data-act="sorte" data-v="" aria-pressed="' + !type + '">Tout</button>' + la.map(t => '<button type="button" class="chip" id="qt-' + t[0] + '" data-act="sorte" data-v="' + t[0] + '" aria-pressed="' + (type === t[0]) + '">' + t[1] + ' ' + par[t[0]].length + '</button>').join('') + '</div></div>' : '') +
    ordre.filter(t => !type || t[0] === type).map(t => {
      const L = par[t[0]], vus = type || Q.tout[t[0]] ? L : L.slice(0, MAX), h = vus.map(x => typeof x.html === 'function' ? x.html() : x.html).join('');
      return '<h3 class="st">' + t[1] + '</h3>' + (t[0] === 'marques' || t[0] === 'mots' ? '<ul class="mliste">' + h + '</ul>' : t[0] === 'sortes' ? '<div class="grille sortes">' + h + '</div>' : '<div class="rangs">' + h + '</div>') +
        (vus.length < L.length ? '<p class="suite"><button type="button" class="bt doux petit" id="qv-' + t[0] + '" data-act="toutvoir" data-v="' + t[0] + '">' + T('Voir les ' + (L.length - vus.length) + ' autres') + '</button></p>' : '');
    }).join('');
}
function vueRecherche() {
  return '<section class="une"><h2 class="titre">' + T('La bonne pièce.') + ' <span>' + T('Au bon prix.') + '</span></h2><label class="cherche"><span class="sr">Chercher partout</span><input class="champ" type="search" id="q-tout" placeholder="' + T('Boots, Levi\'s, parfum…') + '" value="' + esc(Q.q) + '" autocomplete="off" spellcheck="false" enterkeyhint="search"></label><img src="' + IMG + 'accueil-lac.webp" alt="" width="1600" height="1067"></section><div id="zone-q">' + resultatsHTML() + '</div>';
}
function majRecherche(q) {
  Q.q = q; Q.type = ''; Q.tout = {};
  $('#zone-q').innerHTML = resultatsHTML();
  noterRecherche();
}
// l'adresse suit ce qu'on tape, pour le retrouver en revenant d'un résultat
function noterRecherche() {
  const h = hashCherche(Q.q, Q.type);
  try { history.replaceState(null, '', h); } catch (e) { /* adresse inchangée */ }
  Q.vue = location.hash; RETOURS.sorte = RETOURS.piece = { h, t: nomDe({ vue: 'recherche' }) };
}

/* ------------------------------------------------------------------ rubrique : boutiques */
function vueBoutiques() {
  let n = 0;
  const carte = (s) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(s.b + ', ' + s.addr);
  return retourHTML(PLUS) + '<h2 class="titre">Boutiques</h2><p class="lede">' + T('Relevé d\'octobre et novembre 2026. Appelle avant de te déplacer.') + '</p>' +
    C.locales.map(d => '<h3 class="st">' + T(d.n) + '</h3><div class="cartes">' + d.shops.map(s => '<article class="carte shop" id="v-' + n++ + '"><p class="et">' + T(maj(s.tag.toLowerCase().replace('france', 'France'))) + '</p><h3>' + T(s.b) + '</h3><p class="adr">' + T(s.addr + (s.r ? ', note ' + s.r + '/5' : '')) + '</p><p>' + T(s.t) + '</p>' +
      s.tel.map(x => '<p class="tel">' + esc(x[0].replace(/ /g, NB)) + (x[1] ? ', ' + T(x[1]) : '') + '</p>').join('') + '<div class="fl">' + dehors(carte(s), 'Itinéraire', 'bt petit') + s.liens.filter(l => sur(l[1])).map(l => dehors(l[1], T(l[0]), 'bt petit')).join('') + '</div></article>').join('') + '</div>').join('') +
    (C.alerte ? '<section class="carte douce alerte"><p>' + T(C.alerte) + '</p></section>' : '') +
    '<h3 class="st">Commander en ligne</h3><div class="grille basse">' + tuile({ h: '#guide-livraison', t: G.titres.livraison, m: RUB.livraison.x }) + tuile({ h: '#guide-24', t: G.titres[24], m: RUB[24].x }) + tuile({ h: '#guide-25', t: G.titres[25], m: 'Promos et nouveautés' }) + '</div>' +
    '<h3 class="st">' + T('À retenir') + '</h3><section class="carte"><ul class="paires deux">' + C.reperes.map(r => '<li><b>' + T(r[0]) + '</b>' + T(r[1]) + '</li>').join('') + '</ul></section>';
}

/* ------------------------------------------------------------------ rubrique : guide */
const amorceRub = (id) => id === 'mots' ? G.mots.length + ' mots expliqués' : id === 'marques' ? C.marques.length + ' marques, de A à Z' : id === 'boutiques' ? C.locales.map(d => d.n).join(', ') : RUB[id].x;
function vueGuide() {
  return retourHTML(PLUS) + '<h2 class="titre">Le guide</h2><p class="lede">' + T('Tout le guide, rubrique par rubrique : les marques, leurs histoires, les alternatives et les prix.') + '</p>' +
    G.groupes.map(g => '<h3 class="st">' + T(g.t) + '</h3><div class="grille basse">' + g.r.map(id => tuile({ id: 'g-' + id, h: hrefRub(id), t: G.titres[id], m: amorceRub(id) })).join('') + '</div>').join('');
}
const actif = (x) => !x.fin || auj() <= x.fin;
function ficheHTML(x, i) {
  return '<article class="carte fiche" id="v-' + i + '">' + (x.tag ? '<p class="et">' + T(x.tag) + '</p>' : '') + '<div class="fh"><h4>' + T(x.b) + '</h4>' + (x.p ? '<p class="fp">' + T(x.p) + '</p>' : '') + '</div>' + (x.m ? '<p class="fm">' + T(x.m) + '</p>' : '') + (x.o ? '<p>' + TR(x.o) + '</p>' : '') + (x.t ? '<p>' + TR(x.t) + '</p>' : '') +
    (x.ok && actif({ fin: x.okfin }) ? '<p class="ok">' + TR(x.ok) + '</p>' : '') + (x.w ? '<p class="att"><b>Attention' + NB + ':</b> ' + TR(x.w) + '</p>' : '') + (x.nl ? '<p>' + TR(maj(x.nl)) + '</p>' : '') +
    (x.l ? '<div class="fl">' + x.l.filter(l => sur(l[1])).map(l => dehors(l[1], T(l[0]), 'bt petit')).join('') + '</div>' : '') + '</article>';
}
function soinHTML(x, i) {
  return '<article class="carte fiche" id="v-' + i + '"><h4>' + T(x.b) + '</h4><p class="fm">' + T(x.m) + '</p><ol>' + x.i.map(s => '<li>' + TR(s) + '</li>').join('') + '</ol>' + (x.n ? '<p>' + TR(x.n) + '</p>' : '') +
    '<div class="fl">' + (x.a && sur(x.a[1]) ? dehors(x.a[1], T(x.a[0] + ', ' + x.a[2]), 'bt petit') : '') + (sur(x.s[1]) ? dehors(x.s[1], T('Conseils ' + x.s[0]), 'bt petit') : '') + '</div></article>';
}
const paires = (L) => '<ul class="paires deux">' + L.map(i => '<li><b>' + T(i[0]) + '</b>' + TR(i[1]) + '</li>').join('') + '</ul>';
const BLOCS = {
  s: (x) => '<h3 class="st">' + T(x.t) + (x.x ? '<small>' + T(x.x) + '</small>' : '') + '</h3>',
  p: (x) => '<p class="parag">' + HR(x.h) + '</p>',
  n: (x) => '<p class="note">' + (x.l ? '<b>' + T(x.l) + NB + ':</b> ' : '') + HR(x.h) + '</p>',
  t: (x, i) => '<section class="carte douce bloc texte" id="v-' + i + '"><h3>' + T(x.l) + '</h3>' + HR(x.h) + '</section>',
  e: (x) => '<section class="carte bloc"><h3>' + T(x.t) + '</h3><ul class="lignes">' + x.r.map(l => '<li><span>' + T(l[0]) + '<small>' + TR(l[1]) + '</small></span><span class="td">' + T(entre(l[2], l[3])) + '</span></li>').join('') + '</ul></section>',
  l: (x) => '<h3 class="st">' + T(x.l) + '</h3><div class="cartes">' + x.i.map(i => '<div class="carte"><h3>' + T(i[0]) + '</h3><p>' + TR(i[1]) + '</p></div>').join('') + '</div>',
  d: (x) => '<section class="carte bloc"><ul class="paires deux">' + x.i.map(i => '<li><b>' + (sur(i[2]) ? dehors(i[2], T(i[0])) : T(i[0])) + '</b>' + TR(i[1]) + '</li>').join('') + '</ul></section>',
  w: (x) => '<div class="teintes">' + x.i.map(i => '<div class="teinte"><i style="background:' + esc(i[3]) + '"></i><b>' + T(i[2]) + '</b><span>' + T(i[0] + ' : ' + i[1]) + '</span></div>').join('') + '</div>',
  a: (x) => '<div class="cartes">' + x.i.map(i => '<section class="carte palette"><h3>' + T(i[0]) + '</h3><p>' + TR(maj(i[1])) + '</p><ul>' + i[2].map(c => '<li><i style="background:' + esc(c[1]) + '"></i>' + T(c[0]) + '</li>').join('') + '</ul></section>').join('') + '</div>',
  g: (x) => '<section class="carte bloc"><h3>' + T(x.t) + '</h3>' + paires(x.i) + '</section>',
  x: (x) => '<details class="carte replie bloc"><summary>' + T(x.t + ', ' + x.i.length) + BAS + '</summary>' + paires(x.i) + '</details>'
};
function blocsHTML(L) {
  let h = '', file = [];
  const poser = () => { if (file.length) { h += '<div class="cartes">' + file.join('') + '</div>'; file = []; } };
  // v-<rang> : la recherche mène droit à la fiche
  L.forEach((x, i) => { if (!actif(x)) return; if (x.k === 'c') file.push(ficheHTML(x, i)); else if (x.k === 'o') file.push(soinHTML(x, i)); else { poser(); h += BLOCS[x.k] ? BLOCS[x.k](x, i) : ''; } });
  poser(); return h;
}
function vueRubrique(r) {
  const R = RUB[r.id], ordre = G.groupes.reduce((a, g) => a.concat(g.r), []).filter(id => RUB[id]), suiv = ordre[ordre.indexOf(r.id) + 1];
  return '<a class="retour" href="#guide">' + GAUCHE + 'Le guide</a><h2 class="titre" style="margin-top:2px">' + T(R.t) + '</h2>' + (R.lede ? '<p class="lede">' + TR(R.lede) + '</p>' : '') +
    (r.id === '25' && PROPRIO && JOURNAL.length ? '<section class="carte douce bloc nouv"><h3>' + T('Quoi de neuf sur la page') + '</h3>' + JOURNAL.map(j => '<p><b>' + jj(j.date) + '</b> ' + T(j.texte) + '</p>').join('') + '</section>' : '') +
    (R.b && R.b.length ? '<h3 class="st">' + T(R.b.length > 1 ? 'Dans les rayons' : 'Dans le rayon') + '</h3><div class="grille courte basse">' + R.b.map(b => tuileBesoin(b, false, 'k-')).join('') + '</div>' + (R.c[0] && R.c[0].k === 's' ? '' : '<h3 class="st">Dans le guide</h3>') : '') +
    blocsHTML(R.c) +
    (R.mod ? '<h3 class="st">Garde-les dans ta liste</h3><div class="grille courte basse">' + R.mod.filter(id => BASE[id]).map(tuileModele).join('') + '</div>' : '') +
    (suiv ? '<a class="suivant" href="' + hrefRub(suiv) + '"><span>' + T('Suivant : ' + RUB[suiv].t) + '</span>' + DROITE + '</a>' : '');
}

/* ------------------------------------------------------------------ inspirations : des looks vus ailleurs (inspirations.js) */
// chaque look mène aux modèles des rayons ; ni total ni « tout ajouter » : on y prend une pièce, pas une tenue imposée
const LOOK = Object.create(null); C.looks.forEach(l => { LOOK[l.id] = l; });
const piecesLook = (l) => l.l.filter(x => x[2]).map(x => BASE[x[2]]), dePage = (p, b, st) => p.b === b && (p.st || '') === (st || '');
// b, st : la page d'où l'on regarde le look ; sa pièce passe en premier
const planche = (l, b, st) => '<span class="planche">' + piecesLook(l).sort((x, y) => dePage(y, b, st) - dePage(x, b, st)).filter((p, i, L) => L.findIndex(q => q.b === p.b) === i).slice(0, 4).map(p => dessin(p.b, p.st)).join('') + '</span>';
const tuileLook = (l, m, b, st) => '<a class="tuile" id="lk-' + l.id + '" href="#inspirations-' + l.id + '">' + planche(l, b, st) + '<b class="tt">' + T(l.t) + '</b><span class="tm">' + T(m) + '</span></a>';
// sur la page d'une sorte : les looks où un de ses modèles apparaît, et ce qui l'accompagne ; « les » : la page montre plusieurs modèles
function avecHTML(b, st) {
  const L = C.looks.filter(l => piecesLook(l).some(p => dePage(p, b, st)));
  return !L.length ? '' : '<h3 class="st" id="st-avec">Avec quoi les porter<small>' + T('Dans les tenues d\'Inspirations') + '</small></h3><div class="glisse"><div class="grille looks">' + L.map(l => {
    const N = [...new Set(piecesLook(l).map(p => p.b).filter(k => k !== b))].slice(0, 3).map(k => BESOIN[k].n.charAt(0).toLowerCase() + BESOIN[k].n.slice(1)), fin = N.pop();
    return tuileLook(l, fin ? 'Avec ' + (N.length ? N.join(', ') + ' et ' : '') + fin : l.o, b, st);
  }).join('') + '</div></div>';
}
function vueInspirations() {
  const G3 = [['mob', 'MobLand', 'Et la campagne anglaise'], ['us', 'Americana', 'Workwear et western'], ['pont', 'Les deux ensemble', 'Un peu de chaque style']];
  const titre = (k, t, s) => '<h3 class="st style" id="st-l' + k + '">' + T(t) + '<small>' + T(s) + '</small></h3>';
  return '<h2 class="titre">Inspirations</h2><p class="lede">' + T(C.looks.length + ' looks vus dans des films, des séries, des blogs et des magazines. Chacun mène aux modèles des rayons qui s\'en approchent.') + '</p>' +
    '<div class="chips styles" role="group" aria-label="Aller à un style">' + G3.concat([['idees', 'Petites idées']]).map(([k, t]) => '<button type="button" class="chip" id="b-l' + k + '" data-act="style" data-k="l' + k + '">' + T(t) + '</button>').join('') + '</div>' +
    G3.map(([k, t, s]) => titre(k, t, s) + '<div class="grille looks">' + C.looks.filter(l => l.g === k).map(l => tuileLook(l, l.o)).join('') + '</div>').join('') +
    titre('idees', 'Petites idées', 'Un seul détail à changer, dans la tenue ou autour') + [...new Set(C.idees.map(x => x[3]))].map((th, i) => '<section class="carte' + (i ? ' bloc' : '') + '"><h3>' + T(th) + '</h3><ul class="paires deux">' + C.idees.filter(x => x[3] === th).map(([t, u, s]) => '<li><b>' + T(t) + '</b>' + dehors(u, T(s)) + '</li>').join('') + '</ul></section>').join('') +
    '<h3 class="st">Ce qui revient partout</h3><section class="carte">' + paires(C.regles) + '</section>';
}
function vueLook(r) {
  const l = LOOK[r.id], suiv = C.looks[C.looks.indexOf(l) + 1], sans = l.l.filter(x => x[2] && !x[0]).length, avec = l.l.some(x => x[0]);
  return retourHTML(RETOURS.look || { h: '#inspirations', t: 'Inspirations' }) + '<h2 class="titre">' + T(l.t) + '</h2><p class="lede">' + T(l.o) + '</p><div class="piece vu"><section>' + planche(l) +
      '<p>' + T(l.p) + '</p><p class="carte douce"><b>' + T('À piquer :') + '</b> ' + T(l.a) + '</p>' + (l.n ? '<p>' + T(l.n) + '</p>' : '') +
      dehors(l.u, T(l.texte ? 'Lire l\'article' : 'Voir les photos') + '<span class="sr">' + T(' : ' + l.t + ', nouvel onglet') + '</span>', 'bt plein') + '<p class="src">' + T('Source : ' + l.s) + '</p>' +
      '<button type="button" class="lien" id="b-copier" data-act="lienboutique" data-u="' + esc(l.u) + '">' + T('Copier l\'adresse de l\'article') + '</button></section>' +
    '<section class="autres"><h3 class="st">' + T('Les pièces') + '<small>' + T('Sous chaque pièce, un modèle des rayons, pas forcément celui de la photo. ' + (!avec ? 'L\'article ne donne pas les couleurs.' : 'La pastille montre la couleur portée' + (sans ? ', quand l\'article la donne.' : '.'))) + '</small></h3>' +
      l.l.map(([c, n, id, k]) => { const p = id && piece(id); return p ? rangModele(p, n, (k === 'x' ? '' : 'Proche : ') + p.n, '<i class="porte"' + (c ? ' style="--c:' + esc(c) + '"' : '') + '>' + dessin(p.b, p.st) + '</i>') : '<p class="choixc absent"><span><b>' + T(n) + '</b><small>' + T('Pas encore dans les rayons') + '</small></span></p>'; }).join('') + '</section></div>' +
    (suiv ? '<a class="suivant" href="#inspirations-' + suiv.id + '"><span>' + T('Suivant : ' + suiv.t) + '</span>' + DROITE + '</a>' : '');
}

/* ------------------------------------------------------------------ rubrique : partager */
function vuePartager() {
  const N = C.qr.n;
  const code = '<svg class="qr" viewBox="-3 -3 ' + (N + 6) + ' ' + (N + 6) + '" role="img" aria-label="QR code de l\'adresse de la page"><rect x="-3" y="-3" width="' + (N + 6) + '" height="' + (N + 6) + '" fill="#fff"/><path d="' + C.qr.d + '" fill="#000"/></svg>';
  return retourHTML(PLUS) + '<h2 class="titre">Partager</h2><div class="cartes serrees">' +
    '<section class="carte"><h3>Adresse de la page</h3><p class="adr-t" id="adresse">' + esc(C.adresse) + '</p><button type="button" class="bt" id="b-adresse" data-act="adresse">' + T('Copier l\'adresse') + '</button></section>' +
    '<section class="carte" id="d-ail"><h3>Sur un autre appareil</h3>' + code + '<p>' + T('Scanne ce code avec l\'appareil photo du téléphone, ou tape l\'adresse.') + '</p><p>' + T(PROPRIO ? 'Connecte-toi avec ton compte Claude : tu retrouves tes tailles, tes choix et ta liste. Dans l\'application Claude, la page est aussi rangée dans Artefacts.' : 'Tes tailles et tes choix restent sur chaque appareil.') + '</p></section>' +
    (PROPRIO ? '<section class="carte" id="d-part"><h3>' + T('Donner la page à quelqu\'un') + '</h3><ol class="pas"><li>' + T('Sur un ordinateur, ouvre la page et clique sur « Partager », en haut.') + '</li><li>' + T('Sous « Qui a accès », choisis « Toute personne ayant le lien ».') + '</li><li>' + T('Copie le lien et envoie-le. La personne n\'a pas besoin de compte Claude.') + '</li></ol><p>' + T('Tes tailles, tes achats et ton budget restent privés : chacun règle les siens, gardés sur son appareil. Pour arrêter le partage, choisis « Vous seul » au même endroit.') + '</p></section>' : '') +
    (INSTALLABLE ? '<section class="carte"><h3>Sur cet ordinateur</h3><p>' + T('La page peut s\'installer comme une application, avec sa fenêtre et son icône.') + '</p><button type="button" class="bt" id="b-installer" data-act="installer">Installer</button></section>' : '') + '</div>';
}

/* ------------------------------------------------------------------ rubrique : plus */
// les photos sous licence CC BY 2.0 : auteur, titre, lien et retouches à écrire ; les autres (Unsplash, domaine public) ne demandent rien
const CREDITS = [['Vintage Polo Ralph Lauren jacket, safari pockets', 'Vintage_Polo_Ralph_Lauren_jacket,_safari_pockets.jpg', 'Menswear Market'], ['Limited Edition Barbour by To Ki To', 'Limited_Edition_Barbour_by_To_Ki_To_(11983496123)_(2).jpg', 'Robert Sheie'], ['Polo Ralph Lauren bomber jacket, stone coloured', 'Polo_Ralph_Lauren_bomber_jacket,_stone_coloured.jpg', 'Menswear Market'],
  ['Polo Ralph Lauren Gun Patch Sweater', 'Polo_Ralph_Lauren_Gun_Patch_Sweater_(13973497074).jpg', 'Robert Sheie'], ['Polo Ralph Lauren, Sport Coat', 'Polo_Ralph_Lauren_-_Sport_Coat.jpg', 'Robert Sheie']];
const creditsHTML = () => '<details class="carte replie bloc" id="credits"><summary>Crédits photos' + BAS + '</summary><p>' + T('Photos de Robert Sheie et Menswear Market (menswear-market.com), sous licence ') + dehors('https://creativecommons.org/licenses/by/2.0/', 'CC BY 2.0') + T('. Elles sont détourées et retouchées.') + '</p><ul class="lignes">' +
  CREDITS.map(([t, f, a]) => '<li><span>' + dehors('https://commons.wikimedia.org/wiki/File:' + f, T(t)) + '<small>' + T(a) + '</small></span></li>').join('') + '</ul></details>';
const vuePlus = () => '<h2 class="titre">Plus</h2><div class="rangs">' + [['#tailles', 'Mes tailles et mon budget', 'Pour voir ce qui te va'], ['#soins', 'Mes produits de soin', soinsTxt()], ['#pieces', 'Toutes les pièces', 'Par prix, par marque, dans ta taille ou en promo'], ['#reference', 'Idées de tenues', 'Et des routines de soin, des livres, des objets'],
  ['#guide', 'Le guide', 'Les marques, leurs histoires, les alternatives'], ['#lexique', 'Le lexique', C.marques.length + ' marques et ' + G.mots.length + ' mots expliqués'], ['#boutiques', 'Les boutiques', 'Les magasins, leur adresse et leur téléphone'], ['#partager', 'Partager la page', 'L\'adresse et le QR code']].map(x => rang(x[0], x[1], x[2])).join('') + '</div>' + creditsHTML();

/* ------------------------------------------------------------------ affichage */
const VUES = { rayon: vueRayon, sorte: vueSorte, plus: vuePlus, tenues: vueTenues, piece: vuePiece, pieces: vuePieces, liste: vueListe, tailles: vueTailles, lexique: vueLexique, boutiques: vueBoutiques, guide: vueGuide, rubrique: vueRubrique, partager: vuePartager, recherche: vueRecherche, inspirations: vueInspirations, look: vueLook, ordre: vueOrdre, soins: vueSoins };
function route() {
  let h = ''; try { h = decodeURIComponent(location.hash.slice(1)); } catch (e) { /* adresse illisible */ }
  if (TENUE[h]) return { vue: 'tenues', id: h };
  let m = /^piece-([a-z]+(?:-[a-z]+)*?)(?:-(mobland|[rmp]\d{0,2}))?$/.exec(h);
  if (m && BESOIN[m[1]]) return CHOIX[m[1]].includes(m[2]) ? { vue: 'piece', id: m[1], c: m[2] } : { vue: 'sorte', id: m[1], st: m[2] === 'mobland' && aMob(m[1]) ? 'mob' : '' };
  if (/^rayon-/.test(h) && RAYON[h.slice(6)]) return { vue: 'rayon', id: h.slice(6) };
  m = /^recherche(?:-([a-z0-9]+(?:-[a-z0-9]+)*))?(?:--([a-z]+))?$/.exec(h);
  if (m) return { vue: 'recherche', q: m[1] || '', type: TYPES.some(t => t[0] === m[2]) ? m[2] : '' };
  // n : le rang d'une fiche ou d'une boutique à montrer (la recherche y mène)
  m = /^guide-(\w+?)(?:-(\d{1,3}))?$/.exec(h);
  if (m && RUB[m[1]]) return { vue: 'rubrique', id: m[1], n: m[2] };
  m = /^boutiques(?:-(\d{1,3}))?$/.exec(h);
  if (m) return { vue: 'boutiques', n: m[1] };
  if (/^inspirations-/.test(h) && LOOK[h.slice(13)]) return { vue: 'look', id: h.slice(13) };
  if (/^inspirations/.test(h)) return { vue: 'inspirations' };
  if (h === 'lexique-mots') return { vue: 'lexique', id: 'mots' };
  if (h === 'marques' || h === 'lexique') return { vue: 'lexique', id: 'marques' };
  return ['pieces', 'liste', 'tailles', 'guide', 'partager', 'plus', 'ordre', 'soins'].includes(h) ? { vue: h } : { vue: 'recherche', q: '', type: '' };
}
const memeRoute = (a, b) => !!a && !!b && a.vue === b.vue && (a.id || '') === (b.id || '') && (a.c || '') === (b.c || '') && (a.n || '') === (b.n || '') && (a.st || '') === (b.st || '');
const hashDe = (r) => r.vue === 'recherche' ? hashCherche(Q.q, Q.type) : '#' + (r.vue === 'tenues' ? r.id : r.vue === 'piece' ? 'piece-' + r.id + '-' + r.c : r.vue === 'sorte' ? hSorte(r.id, r.st).slice(1) : r.vue === 'rayon' ? 'rayon-' + r.id : r.vue === 'rubrique' ? 'guide-' + r.id : r.vue === 'look' ? 'inspirations-' + r.id : r.vue === 'lexique' && r.id === 'mots' ? 'lexique-mots' : r.vue);
const cleH = (r) => r.vue === 'recherche' ? '#recherche' : hashDe(r);
const nomDe = (r) => r.vue === 'tenues' ? TENUE[r.id].t : r.vue === 'rubrique' ? RUB[r.id].t : r.vue === 'look' ? LOOK[r.id].t : r.vue === 'rayon' ? RAYON[r.id].n : r.vue === 'sorte' ? BESOIN[r.id].n : r.vue === 'recherche' ? (enAdresse(Q.q) ? 'Recherche' : 'Tous les rayons') : { pieces: 'Toutes les pièces', liste: 'Ma liste', tailles: 'Mes tailles', lexique: 'Lexique', boutiques: 'Boutiques', guide: 'Le guide', partager: 'Partager', inspirations: 'Inspirations', plus: 'Plus', ordre: 'Dans quel ordre ?', soins: 'Mes produits de soin' }[r.vue];
// à quelle profondeur est une vue : en remontant, on retrouve la liste où on l'avait laissée
const FOND = { recherche: 0, liste: 0, plus: 0, rayon: 1, pieces: 1, tenues: 1, guide: 1, lexique: 1, boutiques: 1, partager: 1, tailles: 1, inspirations: 0, look: 2, rubrique: 2, ordre: 2, soins: 2, sorte: 3, piece: 4 };
// l'entrée du menu à marquer ; une pièce suit la page d'où l'on vient
const MENU = { recherche: 'accueil', rayon: 'accueil', ordre: 'accueil', soins: 'accueil', pieces: 'accueil', liste: 'liste', inspirations: 'inspirations', look: 'inspirations' };
let derniere = null, aRefaire = false, menuDe = 'accueil';
const HAUTEURS = {}; // où l'on en était dans chaque liste, pour y revenir depuis une pièce
const saisie = () => { const a = document.activeElement; return !!a && ($('#vue').contains(a) || $('#reglages').contains(a)) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName); };
function majNombre() {
  const n = aAcheter().length, el = $('#nb-liste');
  el.hidden = !n; el.textContent = n;
}
function rendre() {
  const r = route(), vue = $('#vue'), a = document.activeElement, id = a && a.id, dedans = a && vue.contains(a), g0 = $('.glisse', vue), gx = g0 ? g0.scrollLeft : 0;
  // l'adresse porte la recherche (lien « x pièces ici », retour d'un résultat) ; on ne la relit que si elle a changé
  if (r.vue === 'recherche' && (location.hash !== Q.vue || !derniere || derniere.vue !== 'recherche')) {
    Q.vue = location.hash;
    if (!r.q || r.q !== enAdresse(Q.q)) { Q.q = r.q ? enClair(r.q) : ''; Q.tout = {}; }
    Q.type = r.type;
  }
  // d'un vêtement à un look : on met de côté les retours du vêtement, et on les reprend en y revenant, sinon les deux pages se renvoient l'une à l'autre
  const d = derniere, X = RETOURS.look;
  if (r.vue === 'look' && !memeRoute(d, r)) {
    if (!d || !['sorte', 'piece', 'look'].includes(d.vue)) RETOURS.look = null;
    else if (d.vue === 'sorte' && !(RETOURS.sorte && RETOURS.sorte.h === hashDe(r))) RETOURS.look = { h: hashDe(d), t: nomDe(d), menu: menuDe, avant: Object.assign({}, RETOURS) };
  } else if (r.vue === 'sorte' && X && X.h === hashDe(r)) { menuDe = X.menu; Object.assign(RETOURS, X.avant); }
  else if (!['look', 'sorte', 'piece'].includes(r.vue)) RETOURS.look = null;
  // le guide des soins revient au rayon d'où l'on vient, même après avoir ouvert un produit
  if ((r.vue === 'ordre' || r.vue === 'soins') && d && ![r.vue, 'sorte', 'piece'].includes(d.vue)) RETOURS[r.vue] = d.vue === 'rayon' || d.vue === 'plus' ? { h: hashDe(d), t: nomDe(d) } : null;
  if (r.vue === 'sorte') RETOURS.piece = { h: hashDe(r), t: nomDe(r) };
  else if (['rayon', 'tenues', 'pieces', 'liste', 'rubrique', 'recherche', 'look', 'ordre', 'soins'].includes(r.vue)) { RETOURS.sorte = RETOURS.piece = { h: hashDe(r), t: nomDe(r) }; menuDe = MENU[r.vue] || 'plus'; }
  if (r.vue === 'recherche') F.baisse = false; // choisi depuis l'accueil : « Toutes les pièces » les remontre toutes
  const actuelle = r.vue === 'sorte' || r.vue === 'piece' ? menuDe : MENU[r.vue] || 'plus';
  document.querySelectorAll('.rubriques a').forEach(x => { if (x.dataset.menu === actuelle) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); });
  vue.innerHTML = VUES[r.vue](r);
  if (dedans && id) { const el = document.getElementById(id); if (el) el.focus({ preventScroll: true }); }
  const gl = $('.glisse', vue), cour = gl && $('[aria-current], [aria-pressed="true"]', gl);
  if (gl) { if (memeRoute(derniere, r)) gl.scrollLeft = gx; else if (cour) gl.scrollLeft = Math.max(0, cour.offsetLeft - gl.offsetLeft - 60); }
  majNombre(); aRefaire = false;
  const v = C.pieces.map(p => jourPrix(piece(p.id))).filter(Boolean).sort(), vieux = v.filter(d => joursDepuis(d) > VIEUX).length;
  $('#releve').textContent = typo(v.length ? 'Prix lus entre le ' + enLettres(v[0]) + ' et le ' + enLettres(v[v.length - 1]) + (vieux ? ' ; ' + pl(vieux, 'est', 'sont') + ' à revérifier' : '') + '.' : '');
  derniere = r;
  if ($('#reglages').open) remplirReglages();
}
// pas de nouvel affichage pendant une saisie ni pendant un appui : le bouton touché doit rester en place jusqu'au clic
let appui = false;
function rendreDoux() { if (saisie() || appui) aRefaire = true; else rendre(); }
const refaireSiBesoin = () => { if (aRefaire && !appui && !saisie()) rendre(); };
// montre la fiche ou la boutique demandée par l'adresse
function viser(r) {
  const el = r.n ? document.getElementById('v-' + r.n) : null; if (!el) return false;
  el.scrollIntoView({ block: 'center' }); el.classList.add('vise'); setTimeout(() => el.classList.remove('vise'), 2600);
  return true;
}
function ouvrirRecherche() {
  if (route().vue !== 'recherche') location.hash = hashCherche(Q.q, Q.type);
  rendre(); window.scrollTo(0, 0);
  const el = $('#q-tout'); if (el) { el.focus({ preventScroll: true }); el.select(); }
}
function annoncer(txt) {
  const el = $('#annonce'); el.textContent = typo(txt); el.hidden = false;
  clearTimeout(annoncer.t); annoncer.t = setTimeout(() => { el.hidden = true; }, 2600);
}

/* ------------------------------------------------------------------ gestes */
function acheter(id, e) {
  const p = piece(id), b = p.b, apres = etatP(id) === e ? null : e, patch = { etat: { [id]: apres }, paye: { [id]: apres === 'achete' ? prixDuJour(p) : null } };
  if (!etatDe(b)) patch.choix = { [b]: p.c };
  else if (ETAT.etat[b] && choixDe(b) === p.c) { patch.etat[b] = null; patch.paye[b] = null; } // une note d'avant la v 2, par sorte : elle passe au modèle
  changer(patch);
  annoncer(BESOIN[b].n + (apres === 'ai' ? ' : déjà à toi' : apres === 'achete' ? ' : acheté' : gardee(id) ? ' : à acheter' : ' : c\'est annulé'));
}
// un bouton qui efface se touche deux fois
function sur2(el, txt) { if (el.dataset.sur === '1') return true; el.dataset.sur = '1'; el.textContent = typo(txt); return false; }
const nul = (L) => L.reduce((a, k) => { a[k] = null; return a; }, {});
function toutPasser(id, k) {
  const o = {}; TENUE[id].propres.concat(TENUE[id].opt).filter(b => !etatDe(b)).forEach(b => { o[b] = k; });
  changer({ choix: o }); annoncer(TENUE[id].t + ' : ' + NIVEAU[k].toLowerCase());
}
const GESTES = {
  lienboutique: (d, el) => {
    // le presse-papiers ne répond pas dans le cadre de Claude : l'adresse s'affiche tout de suite, déjà sélectionnée, pour Ctrl+C
    const i = document.createElement('input'); i.readOnly = true; i.value = d.u; i.className = 'adresse'; i.setAttribute('aria-label', 'Adresse à copier avec Ctrl+C');
    const aide = document.createElement('p'); aide.className = 'pd'; aide.textContent = typo('Fais Ctrl+C, puis colle l\'adresse dans un nouvel onglet avec Ctrl+V.');
    el.replaceWith(i, aide); i.focus(); i.select();
    i.addEventListener('focus', () => i.select());
  },
  coeur: (d) => {
    const id = d.id, b = BASE[id].b, oui = !gardee(id);
    // le modèle gardé devient aussi celui des idées de tenues, sauf si une pièce de cette sorte est déjà achetée
    changer(oui ? Object.assign({ garde: { [id]: true } }, etatDe(b) ? {} : { choix: { [b]: BASE[id].c } }) : { garde: { [id]: null }, opt: { [b]: null } });
    annoncer(oui ? 'Gardé dans ta liste' : 'Retiré de ta liste');
  },
  viderliste: (d, el) => {
    if (!sur2(el, 'Toucher encore pour vider')) return;
    const L = aAcheter(); changer({ garde: nul(L), opt: nul(L.map(id => BASE[id].b)) }); annoncer('Liste vidée. Tes achats sont gardés.');
  },
  voir: (d) => { VOIR[d.k] = !VOIR[d.k]; rendre(); window.scrollTo(0, 0); },
  reglages: () => { remplirReglages(); $('#reglages').showModal(); },
  fermer: () => { $('#reglages').close(); },
  passer: () => { passer(); rendre(); const el = $('#b-reglages'); if (el) el.focus({ preventScroll: true }); if (TROIS.some(([g]) => miennes(g).length)) annoncer('Tailles enregistrées'); },
  vu: () => { VU = cleJournal(JOURNAL[0]); try { localStorage.setItem(CLE_VU, VU); } catch (e) { /* stockage indisponible */ } rendre(); },
  marquesici: () => { MARQUES_ICI = !MARQUES_ICI; rendre(); },
  chercher: () => ouvrirRecherche(),
  essai: (d) => { $('#q-tout').value = d.q; majRecherche(d.q); },
  sorte: (d) => { Q.type = d.v; $('#zone-q').innerHTML = resultatsHTML(); noterRecherche(); const el = document.getElementById('qt-' + (d.v || 'tout')); if (el) el.focus({ preventScroll: true }); },
  toutvoir: (d) => { Q.tout[d.v] = true; $('#zone-q').innerHTML = resultatsHTML(); },
  soinouvre: (d) => { changer({ soins: { [d.b]: { o: auj() } } }); annoncer('Ouvert aujourd\'hui'); },
  soinfini: (d) => { const s = soinDe(d.b), n = joursDepuis(s.o); changer({ soins: { [d.b]: { o: null, d: n >= 7 ? n : s.d, j: n >= 7 } } }); annoncer(n >= 7 ? 'Fini. Il a duré ' + duree(n) : 'Fini'); },
  soinretire: (d, el) => { if (!sur2(el, 'Toucher encore pour retirer')) return; changer({ soins: { [d.b]: null } }); annoncer('Retiré de tes produits'); },
  style: (d) => defiler(document.getElementById('st-' + d.k)),
  lettre: (d) => {
    const el = document.getElementById('m-' + d.l);
    if (el) defiler(el);
    else annoncer('Aucune marque à cette lettre avec ces filtres');
  },
  theme: (d) => { F.th = d.v; F.f = ''; rendre(); },
  famille: (d) => { F.f = d.v; rendre(); },
  filtre: (d) => { F[d.k] = !F[d.k]; rendre(); },
  baisses: () => { Object.assign(F, { th: '', f: '', taille: false, promo: false, baisse: true, tri: '', q: '' }); location.hash = '#pieces'; },
  adresse: () => {
    const repli = () => { try { getSelection().selectAllChildren($('#adresse')); } catch (e) { /* sélection impossible */ } annoncer('Adresse sélectionnée : copie-la à la main'); };
    try { navigator.clipboard.writeText(C.adresse).then(() => annoncer('Adresse copiée'), repli); } catch (e) { repli(); }
  },
  mataille: (d) => {
    if (!GTAILLES.some(([g]) => miennes(g).length)) { annoncer('Indique d\'abord tes tailles, dans Plus'); return; }
    const o = {}, rang = { ok: 0, sans: 0, doute: 1, rien: 2, non: 3 };
    TENUE[d.id].propres.concat(TENUE[d.id].opt).forEach(b => {
      if (etatDe(b) || (accessoire(b) && !enPlus(b))) return;
      const act = choixDe(b), k = (c) => rang[verdict(piece(b + '-' + c)).k];
      if (k(act) < 2) return;
      // d'abord le même niveau de budget, puis les autres
      const niveaux = { r: ['r', 'm', 'p'], m: ['m', 'p', 'r'], p: ['p', 'm', 'r'] }[piece(b + '-' + act).t];
      const ordre = [act].concat(CHOIX[b].filter(c => c !== act).sort((x, y) => niveaux.indexOf(x[0]) - niveaux.indexOf(y[0]) || CHOIX[b].indexOf(x) - CHOIX[b].indexOf(y)));
      const best = ordre.slice().sort((x, y) => k(x) - k(y) || ordre.indexOf(x) - ordre.indexOf(y))[0];
      if (best !== act && k(best) < k(act)) o[b] = best;
    });
    const n = Object.keys(o).length;
    if (n) changer({ choix: o });
    annoncer(n ? pl(n, 'pièce changée', 'pièces changées') + ' pour ta taille' : 'Tes choix vont déjà à ta taille, ou il n\'y a pas mieux');
  },
  etat: (d) => acheter(d.id, d.e),
  // ajoute ce qui manque, sans rien retirer : une pièce gardée à part ne doit pas partir avec la tenue
  liste: (d) => {
    const L = besoinsDe(TENUE[d.id]).filter(b => !etatDe(b) && !idsDe(b).some(gardee)), garde = {};
    L.forEach(b => { garde[choisie(b).id] = true; });
    if (L.length) changer({ garde });
    annoncer(L.length ? pl(L.length, 'pièce ajoutée', 'pièces ajoutées') + ' à ta liste' : 'Tout est déjà dans ta liste');
  },
  taille: (d) => {
    const v = /^[\d.]+$/.test(d.v) ? Number(d.v) : d.v, avant = confirmee(d.g) ? miennes(d.g) : [];
    const L = avant.includes(v) ? avant.filter(x => x !== v) : avant.concat([v]);
    const ordre = GTAILLES.find(x => x[0] === d.g)[3];
    changer({ tailles: { [d.g]: L.length ? ordre.filter(x => L.includes(x)) : null } });
  },
  'taille-raz': (d) => changer({ tailles: { [d.g]: null } }),
  copier: () => {
    const t = texteListe(), repli = () => { $('#copie').innerHTML = '<textarea class="copie" id="copie-t" readonly></textarea>'; const x = $('#copie-t'); x.value = t; x.focus(); x.select(); annoncer('Copie bloquée : le texte est sélectionné, copie-le à la main'); };
    try { navigator.clipboard.writeText(t).then(() => annoncer('Liste copiée'), repli); } catch (e) { repli(); }
  },
  raz: (d, el) => {
    if (!sur2(el, 'Toucher encore pour tout effacer (liste, choix, achats)')) return;
    const n = (k) => nul(Object.keys(ETAT[k]));
    changer({ garde: n('garde'), choix: n('choix'), etat: n('etat'), paye: n('paye'), opt: n('opt'), tenues: n('tenues'), soins: n('soins'), budget: null, niveau: '' });
    annoncer('Liste et achats remis à zéro. Tes tailles et tes prix suivis sont gardés.');
  },
  installer: async () => {
    try { const d = await window.claude.use('desktop'); const r = await d.install.request(); if (r === 'installed') annoncer('Installation en cours'); else if (r === 'failed' || r === 'unavailable') annoncer('Installation impossible ici'); } catch (e) { annoncer('Installation impossible ici'); }
  }
};
document.addEventListener('click', (e) => {
  // claude.ai prend pour lui les clics sur les liens internes : la page n'en voit que le changement d'adresse, d'où des boutons pour tout le reste
  const el = e.target.closest('[data-act]'); if (!el) return;
  const g = GESTES[el.dataset.act]; if (g) g(el.dataset, el);
});
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName)) { e.preventDefault(); ouvrirRecherche(); }
});
document.addEventListener('toggle', (e) => { const d = e.target; if (d.dataset && d.dataset.cle) { if (d.open) ouverts.add(d.dataset.cle); else ouverts.delete(d.dataset.cle); } }, true);
document.addEventListener('input', (e) => {
  const el = e.target;
  if (el.id === 'q-tout') { majRecherche(el.value); if (el.getBoundingClientRect().top < 130) window.scrollTo(0, 0); } // la photo se retire quand on tape : le champ ne doit pas sortir de l'écran
  else if (el.id === 'q-pieces') { F.q = el.value.slice(0, 60); $('#compte').innerHTML = comptePieces(); $('#gp').innerHTML = grillePieces(); }
  else if (el.id === 'budget') { changer({ budget: el.value.trim() ? nombre(el.value) : null }, true); majBilan(); }
  else if (el.dataset.mesure && el.tagName === 'INPUT') { changer({ mesures: { [el.dataset.mesure]: el.value.trim().slice(0, 12) } }, true); $('#conseils').innerHTML = conseilsHTML(); }
});
document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.id === 's-budget') { const k = el.value, id = el.dataset.id; if (k) { el.blur(); toutPasser(id, k); const s = $('#s-budget'); if (s) s.focus({ preventScroll: true }); } }
  else if (el.id === 'so-plus') { const b = el.value; if (b) { el.blur(); changer({ soins: { [b]: { o: auj() } } }); annoncer(BESOIN[b].n + ' : ouvert aujourd\'hui'); } }
  else if (el.dataset.soin) { const k = el.dataset.soin, v = k === 'o' ? el.value : Number(el.value); if (k !== 'o' || (estIso(v) && v <= auj() && v > '2000')) { changer({ soins: { [el.dataset.b]: { [k]: v } } }); } else rendre(); }
  else if (el.dataset.taille) { if (el.value) GESTES.taille({ g: el.dataset.taille, v: el.value }); }
  else if (el.dataset.trois) { SAISIE = true; changer({ tailles: { [el.dataset.trois]: el.value ? [/^[\d.]+$/.test(el.value) ? Number(el.value) : el.value] : null } }); }
  else if ('niveau' in el.dataset) changer({ niveau: el.value });
  else if (el.id === 's-tri') { F.tri = TRIS.some(x => x[0] === el.value) ? el.value : ''; rendre(); const s = $('#s-tri'); if (s) s.focus({ preventScroll: true }); }
  else if (el.dataset.mesure === 'largeur') changer({ mesures: { largeur: el.value } }, true);
  else if (el.id === 'cible') {
    const id = el.dataset.id, n = el.value.trim() ? nombre(el.value) : null, v = n && n > 0 ? Math.round(n * 100) / 100 : null;
    changer({ cibles: { [id]: v } }, true); majSuivi(id);
    annoncer(v ? (atteint(id) ? 'Déjà sous ton prix : ' + eur(prixDuJour(piece(id))) : 'Prix suivi : ' + eur(v)) : 'Suivi arrêté');
  }
  else if (el.classList.contains('paye')) { const n = nombre(el.value); if (n !== null) { changer({ paye: { [el.dataset.id]: n } }, true); majBilan(); } }
});
document.addEventListener('pointerdown', () => { appui = true; }, true);
['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, () => { setTimeout(() => { appui = false; refaireSiBesoin(); }, 90); }, true));
document.addEventListener('focusout', () => { setTimeout(refaireSiBesoin, 60); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { clearTimeout(M.minuteur); vider(); } });
window.addEventListener('scroll', () => { if (derniere && memeRoute(derniere, route())) HAUTEURS[cleH(derniere)] = window.scrollY; }, { passive: true });
window.addEventListener('hashchange', () => {
  const avant = derniere, r = route(), lien = avant && RETOURS[avant.vue];
  if ($('#reglages').open) $('#reglages').close();
  // la recherche est déjà à l'écran (ouverte par la loupe) : on ne la refait pas, pour garder le clavier ouvert
  if (r.vue === 'recherche' && memeRoute(avant, r) && location.hash === Q.vue) return;
  if (!memeRoute(avant, r)) VOIR.duel = false;
  rendre();
  if (memeRoute(avant, r) && r.vue !== 'recherche') return;
  if (viser(r)) return;
  if (avant && r.vue === 'sorte' && avant.vue === 'sorte' && avant.id === r.id) return; // d'un style à l'autre, la page ne bouge pas
  const revient = avant && (lien && lien.h === hashDe(r) || FOND[r.vue] < FOND[avant.vue] && !(avant.vue === 'sorte' && r.vue === 'look'));
  window.scrollTo(0, revient ? HAUTEURS[cleH(r)] || 0 : 0);
});

/* ------------------------------------------------------------------ application de bureau (facultative) */
async function bureau() {
  if (!window.claude || typeof window.claude.use !== 'function') return;
  let d = null; try { d = await window.claude.use('desktop'); } catch (e) { return; }
  if (!d) return;
  if (d.app && d.app.dock) {
    try {
      await document.fonts.load('700 120px "Inter"', 'WA');
      const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
      x.fillStyle = '#EBE5D8'; x.fillRect(0, 0, 256, 256); x.fillStyle = '#201E1A';
      x.font = '700 124px "Inter", sans-serif'; x.textAlign = 'center'; x.fillText('WA', 128, 172);
      await d.app.dock.setIcon(c.toDataURL('image/png'));
    } catch (e) { /* icône par défaut */ }
  }
  try { if (d.install && await d.install.state() === 'available') { INSTALLABLE = true; rendreDoux(); } } catch (e) { /* pas d'installation ici */ }
}

/* ------------------------------------------------------------------ départ */
const local = lireLocal(); if (local) ETAT = charger(local);
try { if (localStorage.getItem(CLE_HAUT)) document.body.classList.add('sans-compte'); } catch (e) { /* stockage indisponible */ }
statut('ouverture');
rendre(); viser(route());
connecter();
bureau();
})();
