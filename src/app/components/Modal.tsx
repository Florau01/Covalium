// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { Icon } from './Icon';
import { tr } from '../i18n';

export function Modal({ title, wide = false, onClose, children }: { title: string; wide?: boolean; onClose: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null);
  // Avant l'affichage : une touche Échap pressée aussitôt ferme bien la fenêtre.
  useLayoutEffect(() => ref.current!.showModal(), []);
  return (
    <dialog
      ref={ref} class={wide ? 'large' : ''} aria-label={title} onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) ref.current!.close(); }}
    >
      <header>
        <h2>{title}</h2>
        <button class="tool" aria-label={tr('Fermer la fenêtre')} title={tr('Fermer')} onClick={() => ref.current!.close()}><Icon name="x" /></button>
      </header>
      {children}
    </dialog>
  );
}
