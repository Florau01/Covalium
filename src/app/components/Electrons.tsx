// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { batch, signal } from '@preact/signals';
import { cage, cluster, count, D_METALS, ORG_EXAMPLES, ORG_LIGANDS, type OrgComplex, type OrgFamily, orgLigand, possible, type Verdict, verdict } from '../../core/electrons';
import { metalEntry } from '../../core/metals';
import { colon, dec, tr } from '../i18n';
import { Icon } from './Icon';
import { roman } from './Paths';
import { Trail } from '../study';
import { TrailBar } from './StudyBar';
import { Fx } from './SubNav';

const complex = signal<OrgComplex>(ORG_EXAMPLES[0].c);
const complexTrail = new Trail(complex);
const amas = signal({ metal: 'Os', n: 3, co: 12, h: 0, charge: 0 });
const set = (p: Partial<OrgComplex>) => (complex.value = { ...complex.value, ...p });
const FAMILIES: readonly (readonly [OrgFamily, string])[] = [['L', 'Ligands L : un doublet donné'], ['X', 'Ligands X : un électron partagé'], ['pi', 'Liés par leur système π'], ['multi', 'Liaisons multiples et cas à part']];
const VERDICTS: Readonly<Record<Verdict, readonly [string, string]>> = {
  full: ['18 électrons : saturé', 'Les neuf orbitales de valence du métal sont remplies. Pour réagir, le complexe doit d’abord perdre un ligand.'],
  square: ['16 électrons : stable en plan carré', 'Habituel pour un métal d8 des groupes 9 et 10. Il reste un site : ce complexe peut fixer un ligand ou subir une addition oxydante.'],
  linear: ['14 électrons : courant pour un d10', 'Avec des ligands encombrés, un métal d10 reste à deux voisins. Très réactif pour l’addition oxydante.'],
  open: ['Moins de 18 électrons', 'Il manque des électrons. Le complexe est réactif, ou bien ses ligands encombrés, donneurs π ou à champ faible le protègent.'],
  over: ['Plus de 18 électrons', 'Des électrons occupent des orbitales antiliantes : le complexe s’oxyde facilement. Les complexes de Werner à champ faible, comme [Ni(H₂O)₆]²⁺, ne suivent pas la règle.'],
};
/** « η5-C5H5 » : l'hapticité en exposant, les atomes en indice. */
export const OrgSymbol = ({ text: raw }: { text: string }) => { const text = tr(raw); const h = /^(η)(\d)-(.*)$/.exec(text); return h ? <>{h[1]}<sup>{h[2]}</sup>-<Fx text={h[3]} /></> : <Fx text={text} />; };
const chargeText = (q: number) => (q ? `${Math.abs(q) > 1 ? Math.abs(q) : ''}${q > 0 ? '+' : '−'}` : '');
export function OrgFormula({ c }: { c: OrgComplex }) {
  const kinds = [...new Set(c.ligands)].map((k) => ({ s: orgLigand(k).symbol, n: c.ligands.filter((x) => x === k).length }));
  return <span class="formula-c">[{c.metal}{kinds.map(({ s, n }) => { const simple = n === 1 && !/[-=≡]/.test(s) && s.length < 4; const atom = /^[A-Z][a-z]?$/.test(s); return <span key={s}>{simple || atom ? <OrgSymbol text={s} /> : <>(<OrgSymbol text={s} />)</>}{n > 1 && <sub>{n}</sub>}</span>; })}]{c.charge !== 0 && <sup>{chargeText(c.charge)}</sup>}</span>;
}
function Stepper({ label, value, min, max, show, onValue }: { label: string; value: number; min: number; max: number; show?: string; onValue: (n: number) => void }) {
  return <div class="field stepper-field"><span>{label}</span><div class="stepper"><button class="tool" disabled={value <= min} aria-label={`${label} −`} onClick={() => onValue(value - 1)}><Icon name="minus" size={18} /></button><b>{show ?? value}</b><button class="tool" disabled={value >= max} aria-label={`${label} +`} onClick={() => onValue(value + 1)}><Icon name="plus" size={18} /></button></div></div>;
}

export function Electrons() {
  const c = complex.value;
  const n = count(c);
  const ok = possible(n);
  const [head, why] = VERDICTS[verdict(n)];
  const same = (a: OrgComplex, b: OrgComplex) => a.metal === b.metal && a.charge === b.charge && a.mm === b.mm && [...a.ligands].sort().join() === [...b.ligands].sort().join();
  const notes = n.rows.map((r) => r.ligand).filter((l) => l.note);
  return (
    <div class="bench2 count-lab">
      <div class="stack">
        <div class="pane">
          <h2>{tr('Complexe')}</h2>
          <details><summary>{tr('Exemples')}<span class="count">{ORG_EXAMPLES.length}</span></summary><div class="chips">{ORG_EXAMPLES.map((e) => <button key={e.name} class="chip" aria-pressed={same(e.c, c)} onClick={() => (complex.value = e.c)}>{tr(e.name)}</button>)}</div></details>
          <div class="metals d-block" role="group" aria-label={tr('Métal')}>{D_METALS.map((row, i) => <div key={i}>{row.map((e) => <button key={e.el} aria-pressed={e.el === c.metal} onClick={() => set({ metal: e.el })}>{e.el}</button>)}</div>)}</div>
          <div class="two-fields"><Stepper label={tr('Charge du complexe')} value={c.charge} min={-4} max={6} show={chargeText(c.charge) || '0'} onValue={(charge) => set({ charge })} /><Stepper label={tr('Liaisons métal–métal')} value={c.mm} min={0} max={4} onValue={(mm) => set({ mm })} /></div>
          <h3>{tr('Autour du métal')}</h3>
          <div class="chips">{c.ligands.length === 0 && <p class="muted">{tr('Ajoute des ligands ci-dessous.')}</p>}{[...new Set(c.ligands)].map((k) => <button key={k} class="chip on" aria-label={tr('Retirer {l}', { l: tr(orgLigand(k).symbol) })} onClick={() => { const i = c.ligands.lastIndexOf(k); set({ ligands: c.ligands.filter((_, j) => j !== i) }); }}><OrgSymbol text={orgLigand(k).symbol} /> × {c.ligands.filter((x) => x === k).length}<Icon name="x" size={14} /></button>)}{c.ligands.length > 0 && <button class="link" onClick={() => set({ ligands: [], mm: 0, charge: 0 })}>{tr('Tout retirer')}</button>}</div>
          {FAMILIES.map(([f, title], i) => <details key={f} open={i === 0}><summary>{tr(title)}</summary><div class="chips">{ORG_LIGANDS.filter((l) => l.family === f).map((l) => <button key={l.key} class="chip" title={tr(l.name)} disabled={c.ligands.length >= 9} onClick={() => set({ ligands: [...c.ligands, l.key] })}><OrgSymbol text={l.symbol} /></button>)}</div></details>)}
        </div>
      </div>
      <div class="stack">
        <div class="pane" role="status">
          <p class="big-formula"><OrgFormula c={c} /></p>
          <TrailBar trail={complexTrail} />
          {!ok ? <p class="warn">{n.d < 0 || n.state > n.group ? tr('Impossible : {m} n’a que {g} électrons de valence à engager.', { m: c.metal, g: n.group }) : tr('Improbable : le métal porterait plus de dix électrons d.')}</p> : (
            <>
              <p class="total"><strong>{n.total}</strong> <span>{tr(head)}</span></p>
              <p>{tr(why)}</p>
              <p class="muted">{c.metal}({roman(n.state)}), d<sup>{n.d}</sup> · {tr('type')} ML<sub>{n.l}</sub>X<sub>{n.x}</sub>{c.charge !== 0 && <sup>{chargeText(c.charge)}</sup>} · {tr('coordinence')} {n.sites}</p>
              <table class="delta two-counts">
                <thead><tr><th /><th>{tr('Modèle covalent')}</th><th>{tr('Modèle ionique')}</th></tr></thead>
                <tbody>
                  <tr><th>{c.metal}</th><td>{c.metal}(0){colon()}{n.group}</td><td>{c.metal}({roman(n.state)}){colon()}{n.d}</td></tr>
                  {n.rows.map((r) => <tr key={r.ligand.key}><th>{r.n > 1 && `${r.n} `}<OrgSymbol text={r.ligand.symbol} /></th><td>+{r.covalent}</td><td>+{r.ionic}</td></tr>)}
                  {c.mm > 0 && <tr><th>{tr('Liaisons métal–métal')}</th><td>+{c.mm}</td><td>+{c.mm}</td></tr>}
                  {c.charge !== 0 && <tr><th>{tr('Charge')} {chargeText(c.charge)}</th><td>{c.charge > 0 ? `−${c.charge}` : `+${-c.charge}`}</td><td class="muted">{tr('déjà comptée')}</td></tr>}
                  <tr class="sum"><th>{tr('Total')}</th><td>{n.total}</td><td>{n.total}</td></tr>
                </tbody>
              </table>
              {notes.length > 0 && <ul class="facts">{notes.map((l) => <li key={l.key}><OrgSymbol text={l.symbol} />{colon()}{tr(l.note!)}</li>)}</ul>}
            </>
          )}
        </div>
        <details class="pane"><summary>{tr('Amas : combien de liaisons métal–métal ?')}</summary><Cluster /></details>
      </div>
    </div>
  );
}
function Cluster() {
  const a = amas.value;
  const { total, bonds } = cluster(a.metal, a.n, a.co, a.h, a.charge);
  const put = (p: Partial<typeof a>) => (amas.value = { ...a, ...p });
  const whole = Number.isInteger(bonds) && bonds >= 0;
  const known: readonly (readonly [string, typeof a])[] = [['Mn2(CO)10', { metal: 'Mn', n: 2, co: 10, h: 0, charge: 0 }], ['Fe2(CO)9', { metal: 'Fe', n: 2, co: 9, h: 0, charge: 0 }], ['Os3(CO)12', { metal: 'Os', n: 3, co: 12, h: 0, charge: 0 }], ['Ir4(CO)12', { metal: 'Ir', n: 4, co: 12, h: 0, charge: 0 }], ['Rh6(CO)16', { metal: 'Rh', n: 6, co: 16, h: 0, charge: 0 }]];
  return (
    <>
      <div class="chips">{known.map(([f, x]) => <button key={f} class="chip" aria-pressed={JSON.stringify(x) === JSON.stringify(a)} onClick={() => batch(() => { amas.value = x; })}><Fx text={f} /></button>)}</div>
      <div class="two-fields">
        <label class="field"><span>{tr('Métal')}</span><select value={a.metal} onChange={(e) => put({ metal: e.currentTarget.value })}>{D_METALS.flat().map((e) => <option key={e.el}>{e.el}</option>)}</select></label>
        <Stepper label={tr('Nombre de métaux')} value={a.n} min={2} max={8} onValue={(n) => put({ n })} /><Stepper label="CO" value={a.co} min={0} max={30} onValue={(co) => put({ co })} /><Stepper label="H" value={a.h} min={0} max={8} onValue={(h) => put({ h })} /><Stepper label={tr('Charge')} value={a.charge} min={-6} max={4} show={chargeText(a.charge) || '0'} onValue={(charge) => put({ charge })} />
      </div>
      <p>N = {a.n} × {metalEntry(a.metal).group} + 2 × {a.co}{a.h > 0 && ` + ${a.h}`}{a.charge !== 0 && (a.charge > 0 ? ` − ${a.charge}` : ` + ${-a.charge}`)} = <b>{total}</b></p>
      <p>x = (18 × {a.n} − {total}) / 2 = <b>{dec(bonds, 1)}</b></p>
      {whole ? <p>{cage(a.n, bonds) ? tr(cage(a.n, bonds)!) : bonds > (a.n * (a.n - 1)) / 2 ? tr('Trop de liaisons pour ces métaux : la formule est sans doute incomplète.') : null}</p> : <p class="muted">{tr('Nombre non entier : il reste un électron célibataire, ou il manque un ligand.')}</p>}
      <p class="muted">{tr('Un CO pontant apporte aussi 2 électrons à l’amas entier. À partir de six métaux, la règle des 18 électrons ne suffit plus : on utilise celles de Wade et Mingos.')}</p>
    </>
  );
}
