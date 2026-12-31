// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { signal } from '@preact/signals';
import { ATOM_ORBITALS, BOND_ORBITALS, EMPTY, type Molecule, type Orbital, type OrbitalKind } from '../../core/molecule';
import type { Point } from '../../draw/geometry';
import { addOrbital, angleOf, changeOrbital, dropOrbital, energyRank, lobesOf, onAtom, ORBITAL_SIGN, orbitalName, type Overlap, overlapsOf } from '../../draw/orbitals';
import { toScreen } from '../../draw/scene';
import { tr } from '../i18n';
import { setSetting, settings } from '../state';
import { Icon } from './Icon';

/** Orbitale choisie : dans le dessin (étape null) ou dans une étape de mécanisme. */
export const held = signal<{ readonly step: number | null; readonly id: number } | null>(null);
/** Orbitale que pose l'outil, dans les deux espaces. */
export const brush = signal<OrbitalKind>('p');
export const heldIn = (step: number | null, mol: Molecule): Orbital | undefined => (held.value && held.value.step === step ? mol.orbitals?.find((o) => o.id === held.value!.id) : undefined);

const NAMES: Readonly<Record<OrbitalKind, string>> = {
  s: 'Orbitale s', p: 'Orbitale p', sp: 'Hybride sp', sp2: 'Hybride sp²', sp3: 'Hybride sp³', d: 'Orbitale d à quatre lobes', dz2: 'Orbitale dz²',
  sigma: 'σ : liaison simple', 'sigma*': 'σ* : antiliante d’une liaison simple', pi: 'π : liaison double', 'pi*': 'π* : antiliante d’une liaison double',
};
const alone: Molecule = { atoms: [{ id: 1, el: 'C', x: 0, y: 0, charge: 0, isotope: 0, hydrogens: null }], bonds: [], nextId: 2 };
const pairOf: Molecule = { atoms: [{ ...alone.atoms[0], x: -0.5 }, { ...alone.atoms[0], id: 2, x: 0.5 }], bonds: [{ id: 3, a: 1, b: 2, order: 2, stereo: 'none' }], nextId: 4 };
export function OrbitalIcon({ kind, size = 34 }: { kind: OrbitalKind; size?: number }) {
  const base = onAtom(kind) ? alone : pairOf;
  const [m, id] = addOrbital(base, onAtom(kind) ? [1] : [1, 2], kind, kind === 'd' ? { angle: Math.PI / 4 } : onAtom(kind) ? { angle: Math.PI / 2 } : {}) ?? [EMPTY, 0];
  const o = m.orbitals?.find((x) => x.id === id);
  const r = onAtom(kind) ? 44 : 66;
  return (
    <svg class="orbital-icon" width={size} height={size} viewBox={`${-r} ${-r} ${2 * r} ${2 * r}`} aria-hidden="true">
      {o && lobesOf(m, o).map((l, i) => <path key={i} class={`lobe ${l.sign > 0 ? 'plus' : 'minus'}`} d={l.d} />)}
      {!onAtom(kind) && <line x1="-22" y1="0" x2="22" y2="0" class="axis" />}
    </svg>
  );
}
/** Choix de l'orbitale à poser. */
export function OrbitalPicker({ on, pick }: { on: OrbitalKind | null; pick: (k: OrbitalKind) => void }) {
  const row = (label: string, list: readonly OrbitalKind[]) => (
    <div class="orbital-row" role="group" aria-label={tr(label)}><h3>{tr(label)}</h3><div>{list.map((k) => <button key={k} title={tr(NAMES[k])} aria-label={tr(NAMES[k])} aria-pressed={on === k} onClick={() => pick(k)}><OrbitalIcon kind={k} /><span>{ORBITAL_SIGN[k]}</span></button>)}</div></div>
  );
  return <div class="orbital-picker">{row('Sur un atome', ATOM_ORBITALS)}{row('Sur une liaison', BOND_ORBITALS)}</div>;
}

/** Orbitale sous un point du dessin, ou null. */
export function orbitalAt(mol: Molecule, p: Point): number | null {
  const s = toScreen(p);
  for (const o of [...(mol.orbitals ?? [])].reverse()) if (lobesOf(mol, o).some((l) => l.discs.some((c) => Math.hypot(s.x - c.x, s.y - c.y) < c.r + 2))) return o.id;
  return null;
}
/** Contour de l'orbitale choisie. */
export const OrbitalHalo = ({ mol, step }: { mol: Molecule; step: number | null }) => { const o = heldIn(step, mol); return o ? <g class="lobe-on" pointer-events="none">{lobesOf(mol, o).map((l, i) => <path key={i} d={l.d} />)}</g> : null; };
export const pointAngle = (mol: Molecule, atom: number, p: Point, free: boolean): number => {
  const a = mol.atoms.find((x) => x.id === atom)!;
  const raw = Math.atan2(p.y - a.y, p.x - a.x);
  return free ? raw : Math.round(raw / (Math.PI / 12)) * (Math.PI / 12);
};

const STEP = Math.PI / 12;
/** Réglages de l'orbitale choisie, puis ses recouvrements. */
export function OrbitalBar({ mol, step, change }: { mol: Molecule; step: number | null; change: (m: Molecule) => void }) {
  const o = heldIn(step, mol);
  const all = overlapsOf(mol);
  const mine = o ? all.filter((x) => x.a === o.id || x.b === o.id) : all;
  const single = o?.atoms.length === 1;
  const patch = (p: Partial<Orbital>) => o && change(changeOrbital(mol, o.id, p));
  const twin = () => {
    if (!o) return;
    const r = addOrbital(mol, o.atoms, o.kind, { angle: angleOf(mol, o) + Math.PI / 2, phase: o.phase, electrons: o.electrons, size: o.size });
    if (r) { change(r[0]); held.value = { step, id: r[1] }; }
  };
  return (
    <div class="orbital-bar" role="group" aria-label={tr('Réglages de l’orbitale')}>
      {o ? (
        <div class="row">
          <strong>{orbitalName(mol, o)}</strong>
          <button class="secondary" onClick={() => patch({ phase: o.phase === 1 ? -1 : 1 })}>{tr('Inverser la phase')}</button>
          {single && o.kind !== 's' && <><button class="tool" title={tr('Tourner de 15° vers la gauche')} aria-label={tr('Tourner de 15° vers la gauche')} onClick={() => patch({ turn: o.turn + STEP })}><Icon name="rotate-ccw" size={18} /></button><button class="tool" title={tr('Tourner de 15° vers la droite')} aria-label={tr('Tourner de 15° vers la droite')} onClick={() => patch({ turn: o.turn - STEP })}><Icon name="rotate-cw" size={18} /></button></>}
          <button class="tool" title={tr('Orbitale plus petite')} aria-label={tr('Orbitale plus petite')} disabled={o.size <= 0.55} onClick={() => patch({ size: Math.round((o.size - 0.15) * 100) / 100 })}><Icon name="minus" size={18} /></button>
          <button class="tool" title={tr('Orbitale plus grande')} aria-label={tr('Orbitale plus grande')} disabled={o.size >= 1.75} onClick={() => patch({ size: Math.round((o.size + 0.15) * 100) / 100 })}><Icon name="plus" size={18} /></button>
          <span class="segments" role="group" aria-label={tr('Électrons dans l’orbitale')}>{([0, 1, 2] as const).map((n) => <button key={n} aria-pressed={o.electrons === n} title={tr(['Vide', 'Un électron', 'Deux électrons'][n])} onClick={() => patch({ electrons: n })}>{tr('{n} e⁻', { n })}</button>)}</span>
          {single && o.kind !== 's' && <button class="secondary" title={tr('Ajoute la même orbitale à angle droit')} onClick={twin}>{tr('Doubler à 90°')}</button>}
          <button class="secondary danger" onClick={() => { change(dropOrbital(mol, o.id)); held.value = null; }}>{tr('Supprimer')}</button>
        </div>
      ) : <p class="muted">{tr(mol.orbitals ? 'Touche une orbitale pour la régler, ou un atome ou une liaison pour en ajouter une.' : 'Touche un atome ou une liaison pour y poser l’orbitale. Tire depuis un atome pour l’orienter.')}</p>}
      {mol.orbitals && <label class="switch"><input type="checkbox" role="switch" checked={settings.value.overlap} onChange={(e) => setSetting('overlap', e.currentTarget.checked)} />{tr('Montrer le recouvrement')}</label>}
      {mine.length > 0 && <div class="overlaps">{mine.slice(0, 6).map((x, i) => <Interaction key={`${x.a}-${x.b}`} mol={mol} x={x} open={i === 0 && mine.length < 3} />)}</div>}
    </div>
  );
}

const VERDICT = { bonding: 'recouvrement liant', antibonding: 'recouvrement antiliant', none: 'recouvrement nul par symétrie' } as const;
const FILLING = [
  'Aucun électron à partager : l’interaction ne change rien.', 'Un seul électron descend : faible stabilisation.', 'Deux électrons descendent dans le niveau liant : l’interaction stabilise.',
  'Trois électrons, dont un dans le niveau antiliant : faible stabilisation.', 'Quatre électrons : le niveau antiliant se remplit aussi, l’interaction déstabilise.',
] as const;
function Interaction({ mol, x, open }: { mol: Molecule; x: Overlap; open: boolean }) {
  const [p, q] = [x.a, x.b].map((id) => mol.orbitals!.find((o) => o.id === id)!);
  // L'orbitale la plus basse, ou la plus remplie à énergie égale, est à gauche.
  const [a, b] = energyRank(p) < energyRank(q) || (energyRank(p) === energyRank(q) && p.electrons >= q.electrons) ? [p, q] : [q, p];
  const total = a.electrons + b.electrons;
  const text = x.kind === 'none' ? tr('Les contributions des deux phases s’annulent : ces orbitales n’interagissent pas.')
    : `${tr(FILLING[total])}${x.kind === 'antibonding' ? ` ${tr('Le dessin montre la combinaison antiliante : inverse une phase pour voir la combinaison liante.')}` : ''}`;
  return (
    <details open={open}>
      <summary>{orbitalName(mol, a)}{a.electrons > b.electrons ? ' → ' : ' / '}{orbitalName(mol, b)}<em class={x.kind}>{tr(VERDICT[x.kind])}</em></summary>
      <div class="overlap-body">{x.kind !== 'none' && <Levels left={orbitalName(mol, a)} right={orbitalName(mol, b)} a={a} b={b} />}<p>{text}</p></div>
    </details>
  );
}
/** Diagramme d'interaction à deux niveaux ; seules les positions relatives comptent. */
function Levels({ left, right, a, b }: { left: string; right: string; a: Orbital; b: Orbital }) {
  const spread = Math.min(4, energyRank(b) - energyRank(a));
  const [ya, yb] = [62 + spread * 5, 62 - spread * 5];
  const [low, high] = [ya + 26 - spread * 3, yb - 30 + spread * 3];
  const n = a.electrons + b.electrons;
  const level = (x: number, y: number, e: number, key: string) => (
    <g key={key}><line x1={x - 21} y1={y} x2={x + 21} y2={y} class="level" />
      {Array.from({ length: e }, (_, i) => { const at = x + (e === 1 ? 0 : i ? 6 : -6); const up = i === 0; return <path key={i} class="spin" d={up ? `M${at} ${y + 9}V${y - 9}M${at} ${y - 9}l-4 5` : `M${at} ${y - 9}V${y + 9}M${at} ${y + 9}l4 -5`} />; })}</g>
  );
  return (
    <svg class="levels" viewBox="0 0 250 124" role="img" aria-label={tr('Diagramme d’interaction : deux niveaux de départ, un niveau liant et un niveau antiliant')}>
      <path class="tie" d={`M50 ${ya}L104 ${low}M50 ${ya}L104 ${high}M200 ${yb}L146 ${low}M200 ${yb}L146 ${high}`} />
      {level(29, ya, a.electrons, 'a')}{level(221, yb, b.electrons, 'b')}{level(125, low, Math.min(2, n), 'l')}{level(125, high, Math.max(0, n - 2), 'h')}
      <text x="29" y={Math.min(120, ya + 24)}>{left}</text><text x="221" y={Math.min(120, yb + 24)}>{right}</text>
    </svg>
  );
}
