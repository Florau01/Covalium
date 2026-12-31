// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { describe, expect, it } from 'vitest';
import { assignCip } from '../../src/core/cip';
import raw from '../../src/data/mecanismes.json';
import { applyArrows, type Arrow, describe as tell, exposeH, follows, freeElectrons, landing, parseMechanism, type Step, stepOf } from '../../src/core/mechanism';
import { formulaOf, formulaText, graphOf, type Molecule, parseMolecule } from '../../src/core/molecule';
import { writeSmiles } from '../../src/core/smiles';
import { arrowCurves, loneMarks } from '../../src/draw/arrows';
import { chemRuns, fragments, mechanismSvg, settle, stepScene } from '../../src/draw/mechanism';
import { buildScene } from '../../src/draw/scene';

const M = (atoms: readonly (readonly [string, number, number, number?, (number | null)?])[], bonds: readonly (readonly [number, number, number?])[] = []): Molecule =>
  parseMolecule({ atoms: atoms.map(([el, x, y, charge = 0, hydrogens = null], i) => ({ id: i + 1, el, x, y, charge, hydrogens })), bonds: bonds.map(([a, b, order = 1], i) => ({ id: 100 + i, a, b, order })) });
let n = 0;
const W = (from: number[], to: number[], half = false): Arrow => ({ id: ++n, from, to, half, bend: null });
const run = (mol: Molecule, ...arrows: Arrow[]) => applyArrows({ mol, arrows });
const kinds = raw as unknown as readonly { readonly kind: readonly [string, string]; readonly list: readonly { readonly name: readonly [string, string]; readonly steps: readonly { readonly title: readonly [string, string] }[] }[] }[];
const book = kinds.flatMap((k) => k.list).map((x) => ({ name: x.name[0], steps: parseMechanism({ steps: x.steps.map((s) => ({ ...s, title: s.title[0] })) }).steps }));
const all = book.flatMap((x) => x.steps.map((s, k) => [x.name, k, s, x.steps[k + 1]] as const));

describe('décompte des électrons', () => {
  it('doublets et électrons seuls des espèces usuelles', () => {
    const free = (m: Molecule) => freeElectrons(m)[0];
    expect([free(M([['O', 0, 0]])), free(M([['O', 0, 0, -1]])), free(M([['O', 0, 0, 1]])), free(M([['N', 0, 0]])), free(M([['C', 0, 0, 1]])), free(M([['C', 0, 0, -1]]))]).toEqual([4, 6, 2, 2, 0, 2]);
    expect([free(M([['Br', 0, 0, -1]])), free(M([['Cl', 0, 0, 0, 0]])), free(M([['C', 0, 0, 0, 3]])), free(M([['H', 0, 0, 1]])), free(M([['Fe', 0, 0, 2]]))]).toEqual([8, 7, 1, 0, null]);
  });
  it('SN2 : charges, liaisons et hydrogènes justes', () => {
    const r = run(M([['O', 0, 0, -1], ['C', 2, 0], ['Br', 3, 0]], [[2, 3]]), W([1], [2]), W([2, 3], [3]));
    expect(r.ok && writeSmiles(r.mol)).toBe('OC.[Br-]');
  });
  it('une rupture homolytique donne deux radicaux', () => {
    const r = run(M([['Cl', 0, 0], ['Cl', 1, 0]], [[1, 2]]), W([1, 2], [1], true), W([1, 2], [2], true));
    expect(r.ok && freeElectrons(r.mol)).toEqual([7, 7]);
    expect(r.ok && r.mol.atoms.map((a) => a.charge)).toEqual([0, 0]);
  });
});

describe('règles', () => {
  const text = (r: ReturnType<typeof run>) => (r.ok ? 'ok' : r.problems[0].text);
  it('refuse ce qui viole la valence ou part de rien', () => {
    expect(text(run(M([['O', 0, 0, -1], ['C', 2, 0], ['Br', 3, 0]], [[2, 3]]), W([1], [2])))).toMatch(/aurait \{n\} liaisons/);
    expect(text(run(M([['C', 0, 0], ['C', 2, 0]]), W([1], [2])))).toMatch(/pas de doublet/);
    expect(text(run(M([['O', 0, 0], ['H', 2, 0], ['O', 3, 0]], [[2, 3]]), W([1], [2])))).toMatch(/aurait \{n\} liaisons/);
    expect(text(run(M([['Cl', 0, 0], ['Cl', 1, 0]], [[1, 2]]), W([1, 2], [1], true)))).toMatch(/nombre impair/);
    expect(text(run(M([['C', 0, 0], ['O', 1, 0]], [[1, 2]]), W([1, 2], [1]), W([1, 2], [2])))).toMatch(/Trop de flèches/);
    expect(text(run(M([['C', 0, 0], ['O', 1, 0], ['N', 4, 0], ['N', 5, 0]], [[1, 2], [3, 4]]), W([1, 2], [3, 4])))).toMatch(/ne relie pas/);
    expect(text(run(M([['O', 0, 0]])))).toMatch(/Trace une flèche/);
  });
  it('ne donne pas deux fois le même doublet', () => {
    expect(text(run(M([['N', 0, 0], ['B', 2, 0], ['B', 0, 2]]), W([1], [2]), W([1], [3])))).toMatch(/pas de doublet/);
  });
  it('la liaison se fait avec l’extrémité la plus proche, sauf choix explicite', () => {
    const m = M([['C', 0, 0], ['C', 1, 0], ['H', 3, 0], ['Br', 4, 0]], [[1, 2, 2], [3, 4]]);
    expect(landing(m, { from: [1, 2], to: [3] })).toEqual({ pair: [2, 3] });
    expect(landing(m, { from: [1, 2], to: [1, 3] })).toEqual({ pair: [1, 3] });
    expect(landing(m, { from: [1, 2], to: [1, 2] })).toBeNull();
  });
  it('retire un relief devenu faux', () => {
    const m = parseMolecule({ atoms: [['O', -2, 0, -1], ['C', 0, 0], ['Br', 1, 0], ['C', -0.5, 0.9], ['F', -0.5, -0.9]].map(([el, x, y, charge = 0], i) => ({ id: i + 1, el, x, y, charge })), bonds: [{ id: 10, a: 2, b: 3, order: 1, stereo: 'up' }, { id: 11, a: 2, b: 4, order: 1, stereo: 'down' }, { id: 12, a: 2, b: 5, order: 1 }] });
    const r = run(m, W([1], [2]), W([2, 3], [3]));
    expect(r.ok && r.flattened).toBe(true);
    expect(r.ok && r.mol.bonds.every((b) => b.stereo === 'none')).toBe(true);
  });
  it('un H rendu visible ne change pas la molécule', () => {
    const m = M([['O', 0, 0, 1], ['C', 1, 0]], [[1, 2]]);
    const x = exposeH(m, 1, { x: -1, y: 0 });
    expect(formulaText(formulaOf(x))).toBe(formulaText(formulaOf(m)));
    expect(x.atoms).toHaveLength(3);
  });
});

describe('le catalogue', () => {
  it('donnent les bons produits', () => {
    const last = Object.fromEntries(book.map((x) => [x.name, writeSmiles(x.steps.at(-1)!.mol).replace(/\[H\]/g, 'H').split('.').sort().join(' + ')]));
    expect(last).toMatchInlineSnapshot(`
      {
        "Acide carboxylique et BH3": "B[OH2+] + CC(OH)(H)H",
        "Acylation de Friedel-Crafts": "CC(=O)C1=CC=CC=C1 + ClH + [Al](Cl)(Cl)Cl",
        "Acylation par un anhydride": "CC(=O)C1=CC=CC=C1 + O=C(OH)C + [Al](Cl)(Cl)Cl",
        "Acétalisation": "CC(OC)OC + O(H)H + [OH2+]H",
        "Addition de HBr sur un alcène": "C(C(C)(C)Br)H",
        "Addition de Michael": "O=C(C)C(C(=O)C)CC(C(=O)C)H + [OH-]",
        "Addition d’un alcool sur un alcène": "C(C(C)(C)OC)H + H[OH+]C",
        "Addition d’un organomagnésien": "CC(C)(OH)C + O + [Mg+]Br",
        "Addition oxydante SN2": "[Pd](C)Br",
        "Addition radicalaire de HBr": "BrCC(C)H + [Br]",
        "Alcool et chlorure de thionyle": "C(C)Cl + H[N+]1=CC=CC=C1 + O=S=O + [Cl-]",
        "Alcool tertiaire et HBr": "CC(C)(C)Br + OH",
        "Aldolisation dirigée par le LDA": "O=C(C(C)(C)C)[C@H](C)[C@@H](OH)C1=CC=CC=C1",
        "Aldolisation en milieu basique": "HOC(C)CC=O + [OH-]",
        "Alkylation avec réarrangement": "BrH + CCC(H)(CH)C1=CC=CC=C1 + [Al](Cl)(Cl)Cl",
        "Alkylation de Friedel-Crafts": "CC(C)C1=CC=CC=C1 + ClH + [Al](Cl)(Cl)Cl",
        "Alkylation d’un énolate": "C(C(=O)C)C + [I-]",
        "Alkylation d’une amine": "H[NH3+] + NC + [I-]",
        "Amide : azote peu basique": "CC([O-])=[NH2+]",
        "Amide : n(N) vers π*(C=O)": "[NH2+]=C[O-]",
        "Amide de Weinreb et LiAlH4": "HC(C)=O + H[OH2+] + N(C)(OC)H",
        "Amide à partir d’un chlorure d’acyle": "H[NH2+]C + N(H)(C)C(C)=O + [Cl-]",
        "Anhydride et alcool": "HOC(=O)C + O(CC)C(C)=O",
        "Assistance anchimérique par le soufre": "C1=CC=CC=C1SCCO",
        "Attaque nucléophile dans π*(C=O)": "OC(C)(C)[O-]",
        "Benzène": "C=1C=CC=CC1",
        "Bromation allylique": "C1(C=CCCC1)Br + [Br]",
        "Bromation du benzène": "BrC1=CC=CC=C1 + BrH + [Fe](Br)(Br)Br",
        "Bromation d’un alcène": "C1CCC[C@@H]([C@H]1Br)Br",
        "Bromation en α d’une cétone": "HBr + O=C(C)CBr",
        "Bromation par le NBS": "COC1=CC=C(C=C1)Br + HN1C(=O)CCC1=O",
        "Bromolactonisation": "O1C(=O)CCC1CBr",
        "Carbonyle métallique : donation et rétrodonation": "[Ni]=C=O",
        "Cation allyle": "[CH2+]C=C",
        "Cation benzylique": "C=C1C=CC=C[CH+]1",
        "Chloration du benzène": "ClC1=CC=CC=C1 + ClH + [Fe](Cl)(Cl)Cl",
        "Chloration d’un anilide": "CC(=O)N(H)C1=C(C=C(C)C=C1)Cl + HCl",
        "Chloration radicalaire du méthane": "CCl + [Cl]",
        "Chlorure d’acyle par PCl5": "C1=CC=CC=C1C(=O)Cl + O=P(Cl)(Cl)Cl + [Cl-]",
        "Chlorure d’acyle par SOCl2": "CC(=O)Cl + O=S=O + [Cl-]",
        "Condensation de Claisen": "C(=C([O-])\\OCC)/C(C)=O + CCOH + HOCC",
        "Copulation diazoïque": "HO + [O-]C1=CC=C(C=C1)N=NC1=CC=CC=C1",
        "Crotonisation (E1cB)": "C(/C=O)=C\\C + OH + [OH-]",
        "Cycloaddition azoture-alcyne": "N1=NN(C)C=C1",
        "Cyclopropanation par CH2Cl2 et MeLi": "C1(Cl)C2CCCCC21",
        "Cyclopropanation par le dichlorocarbène": "C1(Cl)(Cl)CC1",
        "Diazotation de l’aniline": "HOH + O + [N+](C1=CC=CC=C1)#N",
        "Diels-Alder : HO du diène, BV du diénophile": "C1C=CCCC1",
        "Dihydroxylation par KMnO4 dilué": "[Mn]1(O[C@@H](C)[C@@H](C)O1)(=O)[O-]",
        "Dihydroxylation par OsO4": "[Os]1(OCCO1)(=O)=O",
        "Décarboxylation d’un acide β-cétonique": "C(=O)=O + CC(OH)=C",
        "Déprotection d’un Boc": "C(=O)=O + CCN(H)H + HOC(=O)C(F)(F)F",
        "Déprotection d’un Fmoc": "HN(H)CC + HN1CCCCC1 + O=C=O",
        "Déprotection d’un ester tert-butylique": "C(C)(C)=C + CC(OH)=O + HOC(=O)C(F)(F)F",
        "Déprotection d’un éther silylé": "O(CC)H + [OH-]",
        "Déprotection d’un éther tert-butylique": "C(C)(C)=C + CCOH + HOC(=O)C(F)(F)F",
        "Déshydratation de Burgess": "C(/C)=C(\\C)C + [O-]S(N(C(OC)=O)H)(=O)=O",
        "Déshydratation d’un alcool": "C=C(C)C + H[OH2+] + OH",
        "Désulfonation": "C1(=CC=CC=C1)H + H[OH2+] + S(=O)(=O)=O",
        "E1cB d’un β-chlorodiester": "C(=C)(C(=O)OCC)C(=O)OCC + CCOH + [Cl-]",
        "E2 : σ(C–H) vers σ*(C–Br)": "C=C + OH + [Br-]",
        "Effet anomère : n(O) vers σ*(C–Cl)": "C[O+]=C + [Cl-]",
        "Ester et DIBAL-H": "CC(=O)H + H[OH2+] + O(C)H",
        "Estérification de Fischer": "CC(=O)OC + H[OH2+] + OH",
        "Felkin-Anh polaire": "C(CCC)[C@H](OH)[C@H](N(C)C)CCC",
        "Formation de l’ion nitronium": "O=[N+]=O + OH + [O-]S(=O)(=O)O",
        "Formation d’une bromhydrine": "CC(CBr)OH + H[OH2+] + [Br-]",
        "Formation d’une cyanhydrine": "N#CC(C)(OH)C + [C-]#N",
        "Formation d’une imine": "HOH + H[OH2+] + N(/C)=C(\\C)C",
        "Hydratation acide d’un alcène": "C(C(C)(C)OH)H + [OH2+]H",
        "Hydroboration d’un alcyne": "CC(C=O)(H)H + [OH-]",
        "Hydroboration-oxydation": "BO + CC(COH)H + [OH-]",
        "Hydrolyse acide d’un amide": "CC(=O)OH + O + [NH2+](H)H",
        "Hydrolyse basique d’un nitrile": "HO + O=C(C)N(H)H + [OH-]",
        "Hyperconjugaison d’un carbocation": "C=C + [H+]",
        "Inversion de configuration par SN2": "O[C@@H](C)C(=O)[O-]",
        "Iodation du benzène": "C1(=CC=CC=C1)I + HCl",
        "Ion éthanoate": "CC([O-])=O",
        "Liaison π de l’éthène": "C=C",
        "Migration d’un alkyle et E1": "C/C(C)=C(\\C)C + H[OH+]H",
        "Modèle de Cram chélaté": "O([C@@H]([C@H](OC)C)C)H",
        "Modèle de Felkin-Anh": "C[C@H](OH)[C@@H](C)C1=CC=CC=C1",
        "Mononitration du m-xylène": "C1(=C(C)C=C(C)C=C1)[N+]([O-])=O + H[OH2+]",
        "Métathèse croisée (Chauvin)": "C(C)=CC + [Ru]=C",
        "Métathèse cyclisante (RCM)": "C=1COCC1 + [Ru]=C",
        "Nitration du benzène": "C1(=CC=CC=C1)[N+]([O-])=O + H[OH2+]",
        "Nitrile et DIBAL-H": "CC(=N\\H)\\H",
        "Ouverture d’un époxyde en milieu acide": "CC(C)(COH)OC + [OH2+]H",
        "Ouverture d’un époxyde en milieu basique": "COCC(C)OH + [O-]C",
        "Oxydation de Dess-Martin": "CC(C)=O + HOC(C)=O + [I]1(OC(=O)C)OC(=O)C2=CC=CC=C12 + [O-]C(=O)C",
        "Oxydation de Ley-Griffith (schéma simplifié)": "CC(H)=O + HO[Ru-](=O)(=O)[O-] + H[OH2+]",
        "Oxydation de Swern": "HCSC + O=C(H)C",
        "Oxydation d’un alcool par le chrome(VI)": "CC(C)=O + HO[Cr-](=O)=O + H[OH2+]",
        "Ozonolyse": "O1C(C)OOC1C",
        "Phénolate": "O=C1C=CC=C[CH-]1",
        "Polymérisation radicalaire": "COCCCCC",
        "Protection d’un alcool en THP": "C1CCOC(C1H)OCC + [OH2+]H",
        "Protection d’un alcool en éther silylé": "H[N+]1=CNC=C1 + O(CC)[Si](C(C)(C)C)(C)C + [Cl-]",
        "Protection d’un alcyne vrai": "C(#CC)[Si](C)(C)C + [Cl-]",
        "Protection d’une amine en Boc": "HOC(C)(C)C + N(H)(CC)C(OC(C)(C)C)=O + O=C=O",
        "Préparation d’un N-oxyde": "C[N+](C)(C)[O-] + HOH",
        "Préparation d’un ylure de phosphonium": "P(C1=CC=CC=C1)(C1=CC=CC=C1)(C1=CC=CC=C1)=C(C)H",
        "Recouvrement nul par symétrie": "HC",
        "Réaction de Baeyer-Villiger": "CC(=O)OC1=CC=CC=C1 + HOC(=O)C + [OH2+]H",
        "Réaction de Cannizzaro": "HOCH + [O-]C(H)=O",
        "Réaction de Claisen-Schmidt": "C(/C(=O)C)=C\\C1=CC=CC=C1 + H[O-] + OH",
        "Réaction de Diels-Alder": "C1C=CCCC1",
        "Réaction de Horner-Wadsworth-Emmons": "C(/C(=O)OCC)=C\\C1=CC=CC=C1 + CCOP(=O)(OCC)[O-]",
        "Réaction de Michaelis-Arbuzov": "C(C)Br + CCOP(OCC)(=O)CC(=O)OCC",
        "Réaction de Mitsunobu": "O(C(=O)C)[C@@H](C)CC + P(C1=CC=CC=C1)(C1=CC=CC=C1)(C1=CC=CC=C1)=O",
        "Réaction de Wittig": "C=C(C)C + P(C1=CC=CC=C1)(C1=CC=CC=C1)(C1=CC=CC=C1)=O",
        "Réaction d’Appel": "Br[C@@H](C)CC + P(C1=CC=CC=C1)(C1=CC=CC=C1)(C1=CC=CC=C1)=O",
        "Réarrangement de Beckmann": "CN(C(C)=O)H + OH + [OH2+]H",
        "Réarrangement de Claisen": "C(C=O)CC=C",
        "Réarrangement de Cope": "C(/C=C/C)C/C=C/C",
        "Réarrangement d’Hofmann": "C(=O)=O + CN(H)H + [OH-]",
        "Réarrangement d’un carbocation": "CC(C)(C(CH)H)Br",
        "Réarrangement pinacolique": "CC(C)(C(C)=O)C + H[OH2+] + OH",
        "Réduction de l’ozonide par Me2S": "CC=O + C[S+](C)[O-] + O=CC",
        "Réduction d’un amide en amine": "HC(C)(N(C)C)H",
        "Réduction d’un ester par LiAlH4": "HC(C)(OH)H + O",
        "Réduction par le borohydrure": "B + HC(C)(OH)C + O",
        "Réduction par un hydrure d’étain": "C(C)H + [Sn](C)(C)C",
        "Rétention par double SN2": "[C@@H](C)(C(=O)[O-])O",
        "SN2 : attaque dans σ*(C–Br)": "CSC + [Br-]",
        "Saponification d’un ester": "HOCC + [O-]C(C)=O",
        "Substitution SN2′": "COC(C)/C=C/C1=CC=CC=C1 + [Cl-]",
        "Substitution nucléophile SN1": "CC(C)(C)OH + H[OH2+] + [Br-]",
        "Substitution nucléophile SN2": "OC + [Br-]",
        "Substitution nucléophile aromatique": "COC1=CC=C(C=C1)[N+](=O)[O-] + [F-]",
        "Substitution par un aryne": "C1(=C(C=CC=C1)N)H + [NH2-]",
        "Sulfonation du benzène": "HOS(=O)(=O)C1=CC=CC=C1 + O",
        "Suroxydation d’un aldéhyde en acide": "CC(=O)OH + HO[Cr-](=O)=O + H[OH2+]",
        "Synthèse de Williamson": "O(CC)C + [I-]",
        "Système allyle : ψ1, ψ2, ψ3": "C=C[CH2+]",
        "Tautomérie céto-énolique, milieu acide": "C=C(OH)C + H[OH2+]",
        "Tautomérie céto-énolique, milieu basique": "HOC(=C)C + [OH-]",
        "Transestérification basique": "COC(C)=O + [O-]CC",
        "Transmétallation avec un acide boronique": "OB(O)O + [Pd](C)C1=CC=CC=C1",
        "Wheland : accepteur, attaque en méta": "O=[N+]([O-])C=1[CH+]C(Br)C=CC1",
        "Wheland : accepteur, attaque en para": "O=[N+]([O-])C=1C=CC(Br)[CH+]C1",
        "Wheland : donneur, attaque en para": "COC=1C=CC(Br)[CH+]C1",
        "Wittig avec un ylure non stabilisé": "C\\C=C/C1=CC=CC=C1 + P(C1=CC=CC=C1)(C1=CC=CC=C1)(C1=CC=CC=C1)=O",
        "Échange d’halogène (Finkelstein)": "ICC(C)=O + [Cl-]",
        "Électrocyclisation d’un triène": "C1C=CC=CC1",
        "Élimination E1": "C=C(C)C + H[OH2+] + [Br-]",
        "Élimination E2": "C=C(C)C + CCOH + [Br-]",
        "Élimination de Cope (N-oxyde)": "C=C1CCCCC1 + O(N(C)C)H",
        "Élimination d’Hofmann": "C=C + N(C)(C)C + OH",
        "Élimination d’un sélénoxyde": "C=1C(=O)CCCC1 + O([Se]C1=CC=CC=C1)H",
        "Élimination réductrice": "CC1=CC=CC=C1 + [Pd]",
        "Énolate": "O=C(C)[CH2-]",
        "Énolate cinétique": "C=1CCCC(C)C1[O-] + CC(C)N(C(C)C)H",
        "Énolate thermodynamique": "C=1(C)CCCCC1[O-] + O=C1C(CCCC1C)H",
        "Époxydation d’une énone par H2O2": "O1CC1C(=O)C + [OH-]",
        "Époxydation par un peracide": "CC(OH)=O + O1CC1",
        "Époxyde à partir d’une chlorhydrine": "O1CC1 + OH + [Cl-]",
        "β-Chloroamine et eau": "C[N+](C)(CC(C)OH)H",
        "β-Chloroamine et soude": "CN(C)C(CO)C",
      }
    `);
  });
  it('configurations : inversion, rétention, modèles de Cram et de Felkin-Anh, alcènes E ou Z', () => {
    const labels = (name: string) => book.find((x) => x.name === name)!.steps.map((s) => assignCip(s.mol).labels.map((l) => l.descriptor).join(''));
    expect(labels('Inversion de configuration par SN2')).toEqual(['R', 'S']);
    expect(labels('Rétention par double SN2')).toEqual(['R', 'S', 'R']);
    expect(labels('Réaction de Mitsunobu').slice(2)).toEqual(['R', 'R', 'R', 'R', 'S']);
    expect(labels('Réaction d’Appel').slice(1)).toEqual(['R', 'R', 'R', 'S']);
    expect(labels('Modèle de Felkin-Anh').at(-1)).toBe('SS');
    expect(labels('Felkin-Anh polaire').at(-1)).toBe('SR');
    expect(labels('Modèle de Cram chélaté').slice(-2)).toEqual(['RR', 'RR']);
    expect(labels('Dihydroxylation par KMnO4 dilué')).toEqual(['Z', 'SR']);
    expect(labels('Aldolisation dirigée par le LDA')[0]).toBe('Z');
    expect(labels('Wittig avec un ylure non stabilisé').at(-1)).toBe('Z');
    for (const n of ['Réaction de Horner-Wadsworth-Emmons', 'Réaction de Claisen-Schmidt', 'Crotonisation (E1cB)', 'Substitution SN2′']) expect(labels(n).at(-1)).toBe('E');
  });

  it('aucune liaison n’en croise une autre', () => {
    for (const { name, steps } of book) steps.forEach(({ mol }, n) => {
      const at = new Map(mol.atoms.map((a) => [a.id, a]));
      const side = (p: { x: number; y: number }, q: typeof p, r: typeof p) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
      for (const u of mol.bonds) for (const v of mol.bonds) {
        if (u.id >= v.id || [u.a, u.b].some((x) => x === v.a || x === v.b)) continue;
        const [p, q, r, t] = [u.a, u.b, v.a, v.b].map((x) => at.get(x)!);
        expect(side(p, q, r) * side(p, q, t) < 0 && side(r, t, p) * side(r, t, q) < 0, `${name}, étape ${n + 1} : liaisons croisées`).toBe(false);
      }
    });
  });

  it('le dibromé est bien trans : deux centres de même descripteur', () => {
    const d = assignCip(book.find((x) => x.name === 'Bromation d’un alcène')!.steps.at(-1)!.mol).labels.map((l) => l.descriptor);
    expect(d).toHaveLength(2); expect(d[0]).toBe(d[1]);
  });
  it.each(all)('%s, étape %i : atomes et charge conservés, suite cohérente, phrase pour chaque flèche', (_name, _k, s, next) => {
    for (const a of s.arrows) expect(tell(s.mol, a)?.text).toBeTruthy();
    expect(graphOf(s.mol).valenceError.some(Boolean)).toBe(false);
    if (!s.arrows.length) return;
    const r = applyArrows(s);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(formulaText(formulaOf(r.mol))).toBe(formulaText(formulaOf(s.mol)));
    expect(next && follows(r, next.mol)).toBe(true);
  });
  it.each(all)('%s, étape %i : chaque flèche part de ses électrons et pointe sur sa cible, en un seul arc', (_name, _k, s) => {
    const { curves, lone } = stepScene(s, { color: null, terminal: false, pairs: true });
    const at = (id: number) => { const a = s.mol.atoms.find((x) => x.id === id)!; return { x: a.x * 44, y: -a.y * 44 }; };
    const to = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y);
    const mid = (ids: readonly number[]) => { const [p, q] = ids.map(at); return q ? { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 } : p; };
    for (const c of curves) {
      const a = s.arrows.find((x) => x.id === c.id)!;
      const [first, last] = [c.points[0], c.points[16]];
      const start = a.from.length === 2 ? to(first, mid(a.from)) : Math.min(...lone.filter((l) => l.atom === a.from[0]).map((l) => to(first, l.at)), to(first, at(a.from[0])) - 18);
      expect(start, 'départ').toBeLessThan(16);
      const old = a.to.length === 2 && s.mol.bonds.some((b) => a.to.includes(b.a) && a.to.includes(b.b));
      const target = old ? mid(a.to) : at(a.to.length === 1 ? a.to[0] : a.to.find((x) => !a.from.includes(x))!);
      expect(to(last, target), 'arrivée').toBeLessThan(old ? 15 : 21);
      // La pointe regarde l'atome visé.
      if (!old) { const p = c.points[15]; const [u, w] = [Math.atan2(last.y - p.y, last.x - p.x), Math.atan2(target.y - last.y, target.x - last.x)]; expect(Math.abs(Math.atan2(Math.sin(u - w), Math.cos(u - w))), 'visée').toBeLessThan(0.45); }
      const turns = c.points.slice(1, -1).map((p, i) => { const [o, q] = [c.points[i], c.points[i + 2]]; return (p.x - o.x) * (q.y - p.y) - (p.y - o.y) * (q.x - p.x); }).filter((x) => Math.abs(x) > 0.3);
      expect(turns.every((x) => x > 0) || turns.every((x) => x < 0), 'un seul arc').toBe(true);
    }
  });
  it.each(all)('%s, étape %i : dessin net, sans atomes superposés ni flèche perdue', (_name, _k, s) => {
    const v = stepScene(s, { color: null, terminal: false, pairs: true });
    expect(v.curves).toHaveLength(s.arrows.length);
    for (const c of v.curves) { expect(c.d + c.head).not.toMatch(/NaN|Infinity/); expect(Math.hypot(c.points[0].x - c.points[16].x, c.points[0].y - c.points[16].y)).toBeGreaterThan(8); }
    for (let i = 0; i < s.mol.atoms.length; i++) for (let j = i + 1; j < s.mol.atoms.length; j++) { const [a, b] = [s.mol.atoms[i], s.mol.atoms[j]]; expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.el}${a.id} ${b.el}${b.id}`).toBeGreaterThan(0.6); }
    if (!s.arrows.some((a) => a.to.length === 2)) for (const b of s.mol.bonds) { const [p, q] = [b.a, b.b].map((id) => s.mol.atoms.find((a) => a.id === id)!); expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeCloseTo(1, 0); }
    const free = freeElectrons(s.mol);
    // Les électrons déjà dessinés dans une orbitale ne le sont pas une seconde fois.
    const inside = (id: number) => (s.mol.orbitals ?? []).reduce((t, o) => t + (o.atoms.length === 1 && o.atoms[0] === id ? o.electrons : 0), 0);
    expect(v.lone.reduce((t, l) => t + (l.pair ? 2 : 1), 0)).toBe(free.reduce<number>((t, f, i) => t + Math.max(0, (f ?? 0) - inside(s.mol.atoms[i].id)), 0));
  });
});

describe('export et fichiers', () => {
  it('SVG autonome, texte échappé', () => {
    const steps: Step[] = [stepOf(M([['O', 0, 0]]), { over: '<script>H2SO4 & Δ', title: '"><img src=x onerror=1>' }), stepOf(M([['N', 0, 0]]))];
    const { svg } = mechanismSvg({ steps }, { color: null, terminal: false, pairs: true, background: '#ffffff', titles: true, accent: '#b01b6c' });
    expect(svg).not.toMatch(/<script|<img|NaN|Infinity/);
    expect(mechanismSvg({ steps: [] }, { color: null, terminal: false, pairs: true, background: null, titles: true, accent: '#000' }).height).toBeGreaterThan(0);
  });
  it('indices des formules, pas des températures', () => {
    expect(chemRuns('H2SO4, 60 °C').filter((r) => r.sub).map((r) => r.t)).toEqual(['2', '4']);
    expect(chemRuns('SN2 puis E1, avec AlCl3 et CH3OH').filter((r) => r.sub).map((r) => r.t)).toEqual(['3', '3']);
    expect(chemRuns('H2SO4, 60 °C').map((r) => r.t).join('')).toBe('H2SO4, 60 °C');
  });
  it('refuse un mécanisme abîmé, sans planter', () => {
    const good = JSON.parse(JSON.stringify({ steps: book[0].steps })) as { steps: { arrows: { from: unknown; to: unknown; bend: unknown }[]; over: unknown }[] };
    expect(parseMechanism(good).steps).toHaveLength(2);
    expect(parseMechanism(undefined).steps).toHaveLength(0);
    for (const spoil of [(g: typeof good) => { g.steps[0].arrows[0].from = [999]; }, (g: typeof good) => { g.steps[0].arrows[0].to = []; }, (g: typeof good) => { g.steps[0].arrows[0].to = [1, 1]; }, (g: typeof good) => { g.steps[0].arrows[0].bend = 1e9; }, (g: typeof good) => { g.steps[0].over = {}; }, (g: typeof good) => { g.steps = Array(40).fill(g.steps[0]); }]) {
      const g = JSON.parse(JSON.stringify(good)); spoil(g);
      expect(() => parseMechanism(g)).toThrow(/abîmé/);
    }
  });
  it('flèches au hasard : jamais d’exception, ni atome ou charge perdus', () => {
    let seed = 5; const rnd = (k: number) => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), seed | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) % k; };
    let done = 0;
    for (let t = 0; t < 1500; t++) {
      const s = all[rnd(all.length)][2];
      const ids = s.mol.atoms.map((a) => a.id);
      const end = () => { if (rnd(2) && s.mol.bonds.length) { const b = s.mol.bonds[rnd(s.mol.bonds.length)]; return [b.a, b.b]; } return [ids[rnd(ids.length)]]; };
      const arrows = Array.from({ length: 1 + rnd(3) }, () => W(end(), end(), rnd(5) === 0));
      arrowCurves(s.mol, buildScene(s.mol, { color: null, terminal: false, mode: 'skeletal' }), loneMarks(s.mol, buildScene(s.mol, { color: null, terminal: false, mode: 'skeletal' })), arrows);
      const r = applyArrows({ mol: s.mol, arrows });
      if (!r.ok) { expect(r.problems.length).toBeGreaterThan(0); continue; }
      done++;
      expect(formulaText(formulaOf(r.mol))).toBe(formulaText(formulaOf(s.mol)));
      const drawn = settle(s.mol, r.mol, r.touched);
      expect(drawn.atoms.every((a) => Number.isFinite(a.x) && Number.isFinite(a.y))).toBe(true);
      expect(fragments(drawn).reduce((k, f) => k + f.size, 0)).toBe(ids.length);
    }
    expect(done).toBeGreaterThan(8);
  }, 30_000);
});

describe('BnMgBr sur l’acétone', () => {
  const m = parseMolecule({ atoms: [['Br', 0, 2], ['Mg', 0, 1], ['C', -0.87, 0.5], ['C', -0.87, -0.5], ['C', 1.2, 0], ['O', 1.2, -1], ['C', 2.1, 0.5], ['C', 0.7, 0.9]].map(([el, x, y], i) => ({ id: i + 1, el, x, y })), bonds: [[1, 2, 1], [2, 3, 1], [3, 4, 1], [5, 6, 2], [5, 7, 1], [5, 8, 1]].map(([a, b, order], i) => ({ id: i + 20, a, b, order })) });
  it('c’est le carbone qui attaque, même si le magnésium est plus près', () => {
    expect(landing(m, { from: [2, 3], to: [5] })).toEqual({ pair: [3, 5] });
    const r = applyArrows({ mol: m, arrows: [{ id: 1, from: [2, 3], to: [5], half: false, bend: null }, { id: 2, from: [5, 6], to: [6], half: false, bend: null }] });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const charge = (id: number) => r.mol.atoms.find((a) => a.id === id)!.charge;
    expect([charge(2), charge(3), charge(5), charge(6)]).toEqual([1, 0, 0, -1]);
    expect(r.mol.bonds.some((b) => [b.a, b.b].sort().join() === '3,5')).toBe(true);
  });
  it('un hydrure part avec son doublet, une double liaison garde son bout le plus proche', () => {
    const h = parseMolecule({ atoms: [['B', 1, 0], ['H', 0, 0], ['C', 2, 0], ['C', 5, 0], ['C', 6, 0], ['H', 7, 0], ['Br', 8, 0]].map(([el, x, y], i) => ({ id: i + 1, el, x, y })), bonds: [[1, 2, 1], [4, 5, 2], [6, 7, 1]].map(([a, b, order], i) => ({ id: i + 20, a, b, order })) });
    expect(landing(h, { from: [1, 2], to: [3] })).toEqual({ pair: [2, 3] });
    expect(landing(h, { from: [4, 5], to: [6] })).toEqual({ pair: [5, 6] });
  });
  it('un arc réglé à la main passe où on le demande, des deux côtés', () => {
    for (const bend of [-1.4, -0.5, 0.5, 1, 2]) {
      const [c] = stepScene(stepOf(m, { arrows: [{ id: 1, from: [2, 3], to: [5], half: false, bend }] }), { color: null, terminal: false, pairs: true }).curves;
      expect(c.bend).toBeCloseTo(bend, 0);
      expect(Math.sign(c.bend)).toBe(Math.sign(bend));
    }
  });
});
