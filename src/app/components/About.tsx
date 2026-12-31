// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { useSignal } from '@preact/signals';
import site from '../../../marque/site.json';
import { NAME } from '../brand';
import { isNative } from '../platform';
import { colon, tr } from '../i18n';
import { SOURCES } from '../links';
import { dark } from '../state';
import { Modal } from './Modal';

const PARTS: readonly (readonly [string, string])[] = [
  ['OpenChemLib', 'BSD-3-Clause'], ['three.js', 'MIT'], ['Preact', 'MIT'], ['Tauri', 'MIT, Apache-2.0'], ['Lucide', 'ISC'], ['Atkinson Hyperlegible Next', 'OFL 1.1'], ['Liberation Sans', 'OFL 1.1'],
];

/** Mentions légales, confidentialité et licences : hors de la vue, mais toujours à deux clics. */
export function About({ close }: { close: () => void }) {
  const full = useSignal<string | null>(null);
  const native = isNative();
  const online = !native && /^https?:$/.test(location.protocol) && location.hostname !== 'localhost';
  const { hebergeur: host } = site;
  const show = async () => {
    const read = async (file: string) => { const r = await fetch(file); if (!r.ok) throw new Error(file); return r.text(); };
    try { full.value = [await read('./licences.txt'), ...(native ? [await read('./licences-natif.txt')] : [])].join('\n\n'); } catch { full.value = tr('Les licences n’ont pas pu être chargées.'); }
  };
  return (
    <Modal title={`${NAME} ${__VERSION__}`} onClose={close}>
      <div class="about-head"><img src={dark.value ? './logo-fonce.svg' : './logo-clair.svg'} alt="" width="64" height="64" />
        <p>{tr('Conçu et testé par Florentin RAUTU, développé avec l’aide d’une IA. L’application, elle, n’utilise aucune IA.')}</p></div>
      <h3>{tr('Confidentialité')}</h3>
      <p>{tr('Pas de compte, pas de publicité, pas de cookie, pas de mesure d’audience. Tes dessins et tes réglages restent sur cet appareil : l’application n’envoie rien et ne contacte aucun autre site.')}</p>
      <p>{tr('Ils disparaissent si tu effaces les données du navigateur ou de l’application. Un fichier enregistré, lui, reste à toi.')}</p>
      {!native && <p>{tr('L’hébergeur du site reçoit, comme pour toute page web, l’adresse IP et l’heure de chaque visite.')}</p>}
      {native && <p>{tr('Sur Android, l’application ne demande aucune permission, pas même l’accès à Internet. La sauvegarde du système, si tu l’as activée, peut contenir tes dessins.')}</p>}
      <p>{tr('Un lien vers une source s’ouvre dans le navigateur : les règles de ce site s’appliquent alors.')}</p>
      <h3>{tr('Mentions légales')}</h3>
      <p>{site.editeur ? `${tr('Éditeur')}${colon()}${site.editeur}${site.contact ? `, ${site.contact}` : ''}.` : tr('Application gratuite, éditée par un particulier à titre non professionnel.')}</p>
      {!native && (host.nom
        ? <p>{tr('Hébergeur')}{colon()}{[host.nom, host.adresse, host.telephone].filter(Boolean).join(', ')}.</p>
        : online && <p class="bad">{tr('Version de travail : l’hébergeur doit être indiqué avant toute mise en ligne publique.')}</p>)}
      <p>{tr('Les résultats aident à étudier ; ils ne remplacent ni un cours, ni une fiche de sécurité, ni une vérification avant une manipulation.')}</p>
      <h3>{tr('Licences')}</h3>
      <p>© 2026 Florentin RAUTU. {tr('Logiciel libre : tu peux l’utiliser, l’étudier, le modifier et le partager, sans aucune garantie.')} {tr('Licence')}{colon()}<a href={SOURCES.gpl[1]} target="_blank" rel="noopener noreferrer">GNU GPL v3</a>. {tr('Une version dérivée garde la même licence et la mention « Basé sur {app}, créé par Florentin RAUTU », avec le lien du projet.', { app: NAME })}</p>
      <p>{tr('Projet')}{colon()}<a href={SOURCES.project[1]} target="_blank" rel="noopener noreferrer">{SOURCES.project[0]}</a></p>
      <p>{tr('Contenus dans l’application, chacun sous sa licence')}{colon().trimEnd()}</p>
      <dl class="keys">{PARTS.map(([name, licence]) => <div key={name}><dt>{name}</dt><dd>{licence}</dd></div>)}</dl>
      <p>{tr('Chaque fiche et chaque table cite ses autres sources.')}</p>
      {full.value === null ? <div class="actions"><button class="secondary" onClick={show}>{tr('Lire le texte des licences')}</button></div> : <pre class="licences" tabIndex={0}>{full.value}</pre>}
    </Modal>
  );
}
