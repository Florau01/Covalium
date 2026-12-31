// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { Component, type ComponentChildren } from 'preact';
import { tr } from '../i18n';
import { canUndo, notify, undo } from '../state';

/** Une erreur dans un espace reste dans cet espace : les autres, les onglets et l'enregistrement continuent de marcher. */
export class Guard extends Component<{ children: ComponentChildren }, { failed: string | null }> {
  override state: { failed: string | null } = { failed: null };
  private last = -Infinity;
  override componentDidCatch(e: unknown): void {
    console.error(e);
    // Une panne passagère se répare en rouvrant l'espace ; si elle revient aussitôt, on l'explique.
    if (Date.now() - this.last > 3000) setTimeout(() => this.setState({ failed: null }), 0);
    this.last = Date.now();
    this.setState({ failed: e instanceof Error ? `${e.message}\n${e.stack ?? ''}`.slice(0, 1500) : String(e) });
  }
  render() {
    const { failed } = this.state;
    if (failed === null) return this.props.children;
    const retry = () => this.setState({ failed: null });
    return (
      <main class="workshop"><div class="work"><section class="pane broken" role="alert">
        <h2>{tr('Cet espace s’est arrêté')}</h2>
        <p>{tr('Ton travail est toujours là, et les autres espaces marchent. Annule ta dernière action si l’erreur revient.')}</p>
        <div class="row">{canUndo.value && <button class="primary" onClick={() => { undo(); retry(); }}>{tr('Annuler la dernière action')}</button>}<button class="secondary" onClick={retry}>{tr('Rouvrir')}</button><button class="secondary" onClick={() => void navigator.clipboard.writeText(`${navigator.userAgent}\n${failed}`).then(() => notify('Détail copié'), () => notify('La copie a été refusée par le navigateur', 'error'))}>{tr('Copier le détail')}</button></div>
        <p class="muted">{failed.split('\n')[0]}</p>
      </section></div></main>
    );
  }
}
