// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { EXT, FORMER } from './brand';
import { type Opened, pickFile, saveFile, takeOpened } from './platform';
import { chemWorker, cleanName, deserialise, markSaved, notify, openTab, serialise, space, title } from './state';

/** Enregistre l'onglet actif. Renvoie false si la personne a annulé ou en cas d'échec. */
export async function save(): Promise<boolean> {
  const name = `${title.value}.${EXT}`;
  try {
    if (!(await saveFile(name, new Blob([serialise()], { type: 'application/json' })))) return false;
    markSaved();
    notify(`${name} enregistré`);
    return true;
  } catch {
    notify('Le fichier n’a pas pu être enregistré', 'error');
    return false;
  }
}

const MAX_FILE = 5_000_000;
const TOO_BIG = 'Fichier trop volumineux (5 Mo au maximum)';

/** Ouvre un contenu dans un onglet. Il vient de l'extérieur : `deserialise` et les lecteurs de molécules contrôlent tout. */
async function openText({ name: file, text, error }: Opened): Promise<void> {
  try {
    if (error) throw new Error(error === 'trop' ? TOO_BIG : 'Fichier illisible');
    // Un fichier pris dans un autre logiciel commence parfois par une marque d'ordre des octets.
    text = text.replace(/^\ufeff/, '');
    if (!text.trim()) throw new Error('Ce fichier est vide. S’il ne devrait pas l’être, ouvre-le depuis un autre gestionnaire de fichiers.');
    const name = cleanName(file.replace(new RegExp(`(\\.(${EXT}|${FORMER}))?\\.[^.]*$`), ''));
    if (/\.(mol|sdf|mdl)$/i.test(file) || /V[23]000\s*$/m.test(text)) { openTab(await chemWorker.call('fromMolfile', text.split('$$$$')[0]), name, true); space.value = 'molecule'; }
    else if (/\.(smi|smiles|txt)$/i.test(file)) { openTab(await chemWorker.call('fromSmiles', text.trim().split(/\s/)[0]), name, true); space.value = 'molecule'; }
    else {
      const d = deserialise(text);
      openTab(d.molecule, d.name, true, d.part);
      // On arrive là où le fichier a quelque chose à montrer.
      const full = { molecule: d.molecule.atoms.length, mechanism: d.part.mechanism?.steps.length, bench: (d.part.bench?.pieces.length ?? 0) + (d.part.bench?.notes.length ?? 0), reagents: d.part.reagents?.length };
      const here = space.value as keyof typeof full;
      if (!full[here]) space.value = (Object.keys(full) as (keyof typeof full)[]).find((k) => full[k]) ?? 'molecule';
    }
  } catch (e) {
    notify(e instanceof Error ? e.message : 'Fichier illisible', 'error');
  }
}

export async function openFile(file: File): Promise<void> {
  if (file.size > MAX_FILE) return openText({ name: file.name, text: '', error: 'trop' });
  await openText(await file.text().then((text) => ({ name: file.name, text }), () => ({ name: file.name, text: '', error: 'illisible' })));
}

/** Android : le sélecteur est ouvert et lu côté natif, jusqu'au bout. La page, elle, croirait la taille annoncée, parfois zéro. */
export async function openPicked(): Promise<void> {
  try {
    const got = await pickFile();
    if (got) await openText(got);
  } catch {
    notify('Fichier illisible', 'error');
  }
}

/** Ouvre ce que le système a confié à l'application : double-clic, « Ouvrir avec », fichier donné à une fenêtre déjà ouverte. */
export async function receive(): Promise<void> {
  for (const got of await takeOpened()) await openText(got);
}
