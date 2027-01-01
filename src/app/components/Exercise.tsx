// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { batch, signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { assignCip, type Comparison, decisivePath, type Label, type Ref } from '../../core/cip';
import { condensedGroup } from '../../core/condensed';
import { type Graph, graphOf, type Molecule } from '../../core/molecule';
import { lang, tr } from '../i18n';
import { cipWorker, library, loadLibrary, mol, notify, space, tab } from '../state';
import { Duel, RANKS } from './Duel';
import { Icon } from './Icon';
import { MiniMol } from './MiniMol';
import { Chem } from './Reagents';

/** Molécule tirée au sort, ou null pour travailler sur le dessin en cours. */
const drawn = signal<Molecule | null>(null);
const focus = signal<number | null>(null);
/** Substituants choisis, dans l'ordre a, b, c, d (clé : identifiant d'atome, ou 'H'). */
const order = signal<readonly (number | 'H')[]>([]);
const answer = signal<'R' | 'S' | null>(null);
const checked = signal(false);
const score = signal({ good: 0, total: 0 });
const level = signal<'easy' | 'hard'>('easy');

/** Molécule à laquelle se rapportent les réponses en cours. */
let answered: Molecule | null = null;
const reset = () => batch(() => { order.value = []; answer.value = null; checked.value = false; });
const centres = (m: Molecule) => assignCip(m).labels.filter((l): l is Label & { unit: { kind: 'TH' } } => l.unit.kind === 'TH' && /[RS]/.test(l.descriptor) && l.rankings[0].order.length === 4);
/** Sphère la plus lointaine qu'il faut atteindre pour classer les quatre groupes. */
const depth = (l: Label) => Math.max(...l.rankings[0].comparisons.map((c) => decisivePath(c).steps.at(-1)?.sphere ?? 9));

/** Tire au sort une molécule de la bibliothèque dont un centre a la difficulté voulue. */
async function shuffle(): Promise<void> {
  await loadLibrary();
  const pool = library.value.filter((c) => c.molecule.bonds.some((b) => b.stereo === 'up' || b.stereo === 'down') && c.molecule.atoms.length <= 32);
  for (let i = 0; i < 60; i++) {
    const { molecule } = pool[Math.floor(Math.random() * pool.length)];
    if (molecule === drawn.peek()) continue;
    const r = await cipWorker.call('cip', molecule).catch(() => null);
    const fit = r?.labels.filter((l) => l.unit.kind === 'TH' && /[RS]/.test(l.descriptor) && l.rankings[0].order.length === 4 && (level.value === 'easy' ? depth(l) <= 2 : depth(l) >= 3));
    if (!fit?.length) continue;
    const l = fit[Math.floor(Math.random() * fit.length)];
    batch(() => { drawn.value = molecule; focus.value = l.unit.kind === 'TH' ? molecule.atoms[l.unit.focus].id : null; reset(); });
    return;
  }
  notify('Aucune molécule de cette difficulté n’a été trouvée', 'error');
}

const keyOf = (r: Ref): number | 'H' => r.atom ?? 'H';
const label = (g: Graph, k: number | 'H', centre: number) => (k === 'H' ? 'H' : condensedGroup(g, g.atomIndex.get(k)!, centre));

export function Exercise() {
  const own = drawn.value === null;
  const m = drawn.value ?? mol.value;
  const list = centres(m);
  const g = graphOf(m);
  useEffect(() => {
    if (m !== (drawn.peek() ?? mol.peek())) return;
    if (!list.some((l) => m.atoms[l.unit.focus].id === focus.value)) { focus.value = list[0] ? m.atoms[list[0].unit.focus].id : null; reset(); }
    if (answered !== m) { answered = m; reset(); }
  }, [m]);
  const l = list.find((x) => m.atoms[x.unit.focus].id === focus.value);
  const head = (
    <div class="row quiz-head">
      <div class="segments" role="group" aria-label={tr('Molécule de l’exercice')}>
        <button aria-pressed={own} onClick={() => { drawn.value = null; reset(); }}>{tr('Mon dessin')}</button>
        <button aria-pressed={!own} onClick={() => void shuffle()}>{tr('Au hasard')}</button>
      </div>
      <div class="segments" role="group" aria-label={tr('Difficulté')}>
        {([['easy', 'Deux sphères au plus'], ['hard', 'Trois sphères ou plus']] as const).map(([k, n]) => <button key={k} aria-pressed={level.value === k} onClick={() => { level.value = k; if (!own) void shuffle(); }}>{tr(n)}</button>)}
      </div>
      {score.value.total > 0 && <span class="score" role="status">{tr(!score.value.good ? 'Ton score : aucune bonne réponse sur {n}' : score.value.good > 1 ? 'Ton score : {g} bonnes réponses sur {n}' : 'Ton score : {g} bonne réponse sur {n}', { g: score.value.good, n: score.value.total })} <button class="link" onClick={() => (score.value = { good: 0, total: 0 })}>{tr('Remettre à zéro')}</button></span>}
      <p class="muted level">{tr(level.value === 'easy' ? 'Facile : les quatre groupes se distinguent à une ou deux liaisons du centre.' : 'Difficile : il faut aller à trois liaisons du centre, ou plus loin, pour les distinguer.')}</p>
    </div>
  );
  // Un centre sans coin dessiné existe bien : il lui manque seulement son relief.
  const flat = own && !l && assignCip(m).undefinedSites.some((u) => u.kind === 'TH');
  if (!l) return (
    <div class="exercise">{head}
      <div class="empty-state"><h2>{tr(own ? (!m.atoms.length ? 'Ta feuille est vide' : flat ? 'Il manque un relief sur ton dessin' : 'Ton dessin n’a pas de centre stéréogène') : 'Classer soi-même')}</h2>
        {own && m.atoms.length > 0 && <p>{tr(flat ? 'Un centre stéréogène est bien là, mais sans coin plein ni hachuré : ajoute-le pour pouvoir le classer.' : 'Il faut un atome qui porte quatre groupes différents, avec un coin plein ou hachuré.')}</p>}
        <p>{tr('L’application cache R et S. Tu classes les quatre groupes, tu donnes le descripteur, puis elle montre la sphère où ton raisonnement s’écarte.')}</p>
        <div class="actions">
          <button class="secondary" onClick={() => batch(() => { drawn.value = null; space.value = 'molecule'; tab.value = 'draw'; })}><Icon name="pencil" size={17} />{tr('Dessiner')}</button>
          <button class="primary" onClick={() => void shuffle()}><Icon name="shuffle" size={17} />{tr('Au hasard')}</button>
        </div></div>
    </div>
  );

  const truth = l.rankings[0].order.map(keyOf);
  const centre = l.unit.focus;
  // Le dessin a pu changer depuis la dernière réponse : un groupe disparu ne compte plus.
  const here = new Set(truth);
  const picked = order.value.every((k) => here.has(k)) ? order.value : [];
  const toggle = (k: number | 'H') => { if (!checked.value) order.value = picked.includes(k) ? picked.slice(0, picked.indexOf(k)) : [...picked, k]; };
  const ready = picked.length === 4 && answer.value !== null;
  const check = () => batch(() => {
    checked.value = true;
    score.value = { good: score.value.good + Number(picked.every((k, i) => k === truth[i]) && answer.value === l.descriptor), total: score.value.total + 1 };
  });
  const others = g.neighbors[centre].map((n) => m.atoms[n.atom].id);
  const slots: (number | 'H')[] = [...others, ...(others.length < 4 ? ['H' as const] : [])];
  return (
    <div class="exercise">
      {head}
      <div class="quiz">
        <div class="pane">
          <h2>{list.length > 1 ? tr('Touche un centre, puis ses quatre groupes de a à d') : tr('Touche les quatre groupes, de a à d')}</h2>
          <MiniMol
            molecule={m} label={tr('Molécule de l’exercice')} marked={new Set([centre])}
            picks={[...others.map((id) => g.atomIndex.get(id)!), ...list.map((x) => x.unit.focus).filter((i) => i !== centre && !others.includes(m.atoms[i].id))]}
            atomName={(i) => (others.includes(m.atoms[i].id) ? tr('Groupe {g}', { g: condensedGroup(g, i, centre) }) : tr('Autre centre'))}
            onPick={(i) => { const { id } = m.atoms[i]; if (others.includes(id)) toggle(id); else { focus.value = id; reset(); } }}
            badges={picked.flatMap((k, rank) => (k === 'H' ? [] : [{ atom: g.atomIndex.get(k)!, rank }]))} labels={checked.value ? [l] : []}
          />
        </div>
        <div class="pane answers">
          <h2>{tr('Ton classement')}</h2>
          <div class="slots">
            {slots.map((k) => {
              const at = picked.indexOf(k);
              return (
                <button key={k} aria-pressed={at >= 0} disabled={checked.value} onClick={() => toggle(k)}>
                  <span class={`rank ${at >= 0 ? `rank-${RANKS[at]}` : 'rank-none'}`}>{at >= 0 ? RANKS[at] : ''}</span><span><Chem text={label(g, k, centre)} /></span>
                </button>
              );
            })}
          </div>
          <h2>{tr('Ton descripteur')}</h2>
          <div class="row">
            <div class="segments big" role="group" aria-label={tr('Ton descripteur')}>{(['R', 'S'] as const).map((d) => <button key={d} aria-pressed={answer.value === d} disabled={checked.value} onClick={() => (answer.value = d)}>{d}</button>)}</div>
            {!checked.value ? <button class="primary" disabled={!ready} onClick={check}>{tr('Vérifier')}</button>
              : <><button class="secondary" onClick={reset}>{tr('Recommencer')}</button><button class="primary" onClick={() => {
                const i = list.indexOf(l);
                if (own && i + 1 < list.length) { focus.value = m.atoms[list[i + 1].unit.focus].id; reset(); } else void shuffle();
              }}>{own && list.indexOf(l) + 1 < list.length ? tr('Centre suivant') : tr('Autre molécule')}</button></>}
            {!checked.value && picked.length > 0 && <button class="secondary" onClick={reset}>{tr('Effacer')}</button>}
          </div>
          {checked.value && <Feedback l={l} truth={truth} g={g} centre={centre} />}
        </div>
      </div>
    </div>
  );
}

function Feedback({ l, truth, g, centre }: { l: Label; truth: readonly (number | 'H')[]; g: Graph; centre: number }) {
  void lang.value;
  const mine = order.value;
  const ranked = mine.every((k, i) => k === truth[i]);
  const named = answer.value === l.descriptor;
  // Dans tout classement faux, au moins un couple voisin du bon classement est inversé.
  const wrong = l.rankings[0].comparisons.map((c, i) => ({ c, i })).filter(({ i }) => mine.indexOf(truth[i]) > mine.indexOf(truth[i + 1]));
  const sphere = (c: Comparison) => decisivePath(c).steps.at(-1)?.sphere ?? 1;
  return (
    <div class="feedback" role="status">
      <p class={ranked && named ? 'good' : 'bad'}>
        <Icon name={ranked && named ? 'check' : 'triangle-alert'} size={18} />
        {ranked && named ? tr('Juste : le centre est {d}.', { d: l.descriptor })
          : ranked ? tr('Ton classement est juste, mais le centre est {d}. Place d à l’arrière, puis lis le sens de a vers b vers c.', { d: l.descriptor })
            : named ? tr('Le centre est bien {d}, mais par chance : ton classement contient une erreur.', { d: l.descriptor })
              : tr('Le centre est {d}. Ton classement s’écarte ici :', { d: l.descriptor })}
      </p>
      {wrong.map(({ c, i }) => (
        <div key={i}>
          <h3>{tr('Tu as mis {b} avant {a}, l’écart se joue en sphère {n}', { a: label(g, truth[i], centre), b: label(g, truth[i + 1], centre), n: sphere(c) })}</h3>
          <Duel c={c} pair={i} center={g.mol.atoms[centre].el} />
        </div>
      ))}
    </div>
  );
}
