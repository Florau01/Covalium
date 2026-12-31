// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { useSignal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useRef } from 'preact/hooks';
import { GENERICS, isGeneric, written } from '../../core/generic';
import { ORBITAL_SIGN } from '../../draw/orbitals';
import { DARK, LIGHT } from '../../draw/scene';
import { dark, loadSmiles, sameTool, type Tool, tool } from '../state';
import { dialog } from './Dialogs';
import { GroupMenu, useAway } from './GroupMenu';
import { Icon } from './Icon';
import { brush, held, OrbitalPicker } from './Orbitals';
import { both, tr } from '../i18n';

function Btn({ t, title, shortcut, children }: { t: Tool; title: string; shortcut?: string; children: ComponentChildren }) {
  return (
    <button
      class="tool" aria-pressed={sameTool(tool.value, t)} aria-label={title}
      title={shortcut ? `${title} (${shortcut})` : title} onClick={() => (tool.value = t)}
    >{children}</button>
  );
}

const Glyph = ({ children }: { children: ComponentChildren }) => (
  <svg class="glyph" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">{children}</svg>
);

function Ring({ n, aromatic = false }: { n: number; aromatic?: boolean }) {
  const start = Math.PI / 2 + (n % 4 === 0 ? Math.PI / n : 0);
  const p = Array.from({ length: n }, (_, k) => start + (2 * Math.PI * k) / n);
  const at = (a: number, r: number) => [12 + r * Math.cos(a), 12.5 - r * Math.sin(a)] as const;
  return (
    <Glyph>
      <polygon points={p.map((a) => at(a, 9).map((v) => v.toFixed(1)).join()).join(' ')} />
      {aromatic && [0, 2, 4].map((k) => {
        const [x1, y1] = at(p[k] + 0.12, 6);
        const [x2, y2] = at(p[k + 1] - 0.12, 6);
        return <line key={k} x1={x1} y1={y1} x2={x2} y2={y2} />;
      })}
    </Glyph>
  );
}

const ATOMS = ['C', 'N', 'O', 'S', 'P', 'F', 'Cl', 'Br', 'I', 'H'];

export function Toolbar() {
  const t = tool.value;
  const custom = t.kind === 'atom' && !ATOMS.includes(t.el) && !isGeneric(t.el) ? t.el : '';
  return (
    <nav class="rail" aria-label={tr('Outils de dessin')}>
      <div class="set3" role="group" aria-label={tr('Pointeur')}>
        <Btn t={{ kind: 'select' }} title={tr('Sélectionner et déplacer')} shortcut="V"><Icon name="mouse-pointer-2" /></Btn>
        <Btn t={{ kind: 'erase' }} title={tr('Gommer')} shortcut="X"><Icon name="eraser" /></Btn>
        <Btn t={{ kind: 'hand' }} title={tr('Déplacer la feuille')} shortcut={tr('Espace')}><Icon name="hand" /></Btn>
      </div>
      <div role="group" aria-label={tr('Liaisons')}>
        <Btn t={{ kind: 'bond', order: 1, stereo: 'none' }} title={tr('Liaison simple')} shortcut="1"><Glyph><line x1="4" y1="18" x2="20" y2="6" /></Glyph></Btn>
        <Btn t={{ kind: 'bond', order: 2, stereo: 'none' }} title={tr('Liaison double')} shortcut="2"><Glyph><line x1="3" y1="16" x2="18" y2="4.5" /><line x1="6" y1="19.5" x2="21" y2="8" /></Glyph></Btn>
        <Btn t={{ kind: 'bond', order: 3, stereo: 'none' }} title={tr('Liaison triple')} shortcut="3"><Glyph><line x1="4" y1="18" x2="20" y2="6" /><line x1="1.6" y1="14" x2="17" y2="2.6" /><line x1="7" y1="21.4" x2="22.4" y2="10" /></Glyph></Btn>
        <Btn t={{ kind: 'bond', order: 1, stereo: 'up' }} title={tr('Coin plein, vers l’avant')} shortcut="W"><Glyph><polygon class="fill" points="4,18.5 18,3.5 21.5,8.5" /></Glyph></Btn>
        <Btn t={{ kind: 'bond', order: 1, stereo: 'down' }} title={tr('Coin hachuré, vers l’arrière')} shortcut="D">
          <Glyph>{[0, 1, 2, 3, 4, 5].map((k) => {
            const f = k / 5;
            const [x, y, w] = [4.5 + 15 * f, 18 - 12 * f, 0.6 + 3.4 * f];
            return <line key={k} x1={x - 0.62 * w} y1={y - 0.78 * w} x2={x + 0.62 * w} y2={y + 0.78 * w} />;
          })}</Glyph>
        </Btn>
        <Btn t={{ kind: 'bond', order: 1, stereo: 'either' }} title={tr('Configuration inconnue (ondulée)')}><Glyph><path d="M3 19c0-4 4-1 5-4s-1-4 2-5 4 1 5-2-1-4 5-4" /></Glyph></Btn>
      </div>
      <div role="group" aria-label={tr('Cycles et chaînes')}>
        <Btn t={{ kind: 'ring', size: 6, aromatic: true }} title={tr('Benzène')} shortcut="A"><Ring n={6} aromatic /></Btn>
        {[6, 5, 4, 3, 7, 8].map((n) => (
          <Btn key={n} t={{ kind: 'ring', size: n, aromatic: false }} title={tr('Cycle à {n} atomes', { n })} shortcut={String(n) > '4' ? String(n) : undefined}><Ring n={n} /></Btn>
        ))}
        <Btn t={{ kind: 'chain' }} title={tr('Chaîne carbonée')} shortcut="K"><Glyph><polyline points="2,15 7,9 12,15 17,9 22,15" /></Glyph></Btn>
      </div>
      <div role="group" aria-label={tr('Atomes')}>
        {ATOMS.map((el) => (
          <Btn key={el} t={{ kind: 'atom', el }} title={tr('Atome {el}', { el })} shortcut={{ Cl: 'L', Br: 'B' }[el] ?? el}>
            <span class="el" style={{ color: (dark.value ? DARK : LIGHT)[el] }}>{el}</span>
          </Btn>
        ))}
        <Btn t={{ kind: 'charge', delta: 1 }} title={tr('Ajouter une charge positive')} shortcut="+"><Glyph><circle cx="12" cy="12" r="8.500" /><path d="M12 8.500v7M8.500 12h7" /></Glyph></Btn>
        <Btn t={{ kind: 'charge', delta: -1 }} title={tr('Ajouter une charge négative')} shortcut="−"><Glyph><circle cx="12" cy="12" r="8.500" /><path d="M8.500 12h7" /></Glyph></Btn>
        <button class={`other${custom ? ' on' : ''}`} aria-pressed={!!custom} title={tr('Choisir dans le tableau périodique')} onClick={() => (dialog.value = 'elements')}>
          {custom ? <span class="el">{custom}</span> : tr('Autre élément')}
        </button>
      </div>
      <GenericMenu />
      <GroupMenu />
      <OrbitalMenu />
      <Import />
    </nav>
  );
}

/** R, Ar, X, Nu… : la place d'un groupe quelconque. */
function GenericMenu() {
  const open = useSignal(false);
  const host = useRef<HTMLDivElement>(null);
  useAway(host, open.value, () => { open.value = false; });
  const t = tool.value;
  const on = t.kind === 'atom' && isGeneric(t.el) ? t.el : null;
  return (
    <div class="groups" ref={host}>
      <button class="wide" aria-expanded={open.value} aria-pressed={!!on} title={tr('Symboles génériques : R, Ar, X, Nu…')} onClick={() => (open.value = !open.value)}>
        <span>{on ? written(on) : 'R, X, Nu…'}</span><Icon name="chevron-down" size={16} />
      </button>
      {open.value && (
        <div class="pop shelf" role="group" aria-label={tr('Symboles génériques')}>
          <div class="shelf-grid">{GENERICS.map((x) => <button key={x.el} title={both(x.name)} aria-pressed={on === x.el} onClick={() => { tool.value = { kind: 'atom', el: x.el }; open.value = false; }}><span>{x.label}</span><small>{both(x.name)}</small></button>)}</div>
          <p class="muted small">{tr('Pratique pour écrire un mécanisme général. La 3D, R/S et la masse sont alors impossibles : le groupe n’est pas défini.')}</p>
        </div>
      )}
    </div>
  );
}

/** Orbitales à poser sur le dessin. */
function OrbitalMenu() {
  const open = useSignal(false);
  const host = useRef<HTMLDivElement>(null);
  useAway(host, open.value, () => { open.value = false; });
  const t = tool.value;
  return (
    <div class="groups" ref={host}>
      <button class="wide" aria-expanded={open.value} aria-pressed={t.kind === 'orbital'} title={tr('Dessiner des orbitales et leur recouvrement')} onClick={() => (open.value = !open.value)}>
        <span>{t.kind === 'orbital' ? tr('Orbitale {n}', { n: ORBITAL_SIGN[t.key] }) : tr('Orbitales')}</span><Icon name="chevron-down" size={16} />
      </button>
      {open.value && <div class="pop shelf"><OrbitalPicker on={t.kind === 'orbital' ? t.key : null} pick={(key) => { brush.value = key; held.value = null; tool.value = { kind: 'orbital', key }; open.value = false; }} /><p class="muted small">{tr('Bleu et orange sont les deux phases. Deux lobes de même phase qui se touchent se recouvrent.')}</p></div>}
    </div>
  );
}

/** Case où coller un SMILES : la molécule s'ouvre aussitôt, dans un onglet si la feuille est occupée. */
function Import() {
  const text = useSignal('');
  const run = async (s: string) => {
    if (s.trim() && (await loadSmiles(s, 'tab'))) text.value = '';
  };
  return (
    <form class="import" onSubmit={(e) => { e.preventDefault(); void run(text.value); }}>
      <label for="import">{tr('Importer')}</label>
      <input
        id="import" value={text.value} placeholder={tr('Colle un SMILES')} title={tr('Colle un SMILES : la molécule s’ouvre aussitôt')} spellcheck={false} autocomplete="off" autocapitalize="off" maxLength={5000}
        onInput={(e) => (text.value = e.currentTarget.value)}
        onPaste={(e) => {
          const s = e.clipboardData?.getData('text/plain').trim();
          if (!s || text.value) return;
          e.preventDefault();
          text.value = s;
          void run(s);
        }}
      />
    </form>
  );
}
