// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
/** Enregistrement de fichiers : navigateur, application native, ou page intégrée dans un site qui gère lui-même les téléchargements. */
interface TauriBridge { core: { invoke(cmd: string, args: unknown): Promise<unknown> } }
const tauri = () => (globalThis as { __TAURI__?: TauriBridge }).__TAURI__;
export const isNative = () => tauri() !== undefined;

/** Fonction fournie par la page qui intègre l'application, quand elle interdit les téléchargements ordinaires. */
type HostSave = (name: string, data: Blob) => Promise<boolean>;
const hosted = () => (globalThis as { hostSave?: HostSave }).hostSave;

/** Page installée comme une application. */
export const standalone = (): boolean => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const apple = (): boolean => /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
/** Téléphone ou tablette, même avec une souris ou un clavier branché. */
export const mobile = (): boolean => apple() || /Android/.test(navigator.userAgent) || matchMedia('(pointer: coarse)').matches;

/** Fichier lu par le côté natif : la page n'en reçoit que le nom et le texte. */
export interface Opened { readonly name: string; readonly text: string; readonly error?: string | null }
/** L'application Android ouvre et lit elle-même les fichiers choisis. */
export const nativePicker = (): boolean => isNative() && /Android/.test(navigator.userAgent);
export const pickFile = async (): Promise<Opened | null> => (await tauri()!.core.invoke('open_file', {})) as Opened | null;
/** Fichiers en attente dans l'application native ; aucun dans un navigateur. */
export const takeOpened = async (): Promise<readonly Opened[]> => {
  try { return ((await tauri()?.core.invoke('take_opened', {})) ?? []) as readonly Opened[]; } catch { return []; }
};

/** Renvoie false si la personne a annulé. */
export async function saveFile(name: string, data: Blob): Promise<boolean> {
  const bridge = tauri();
  if (bridge) {
    // Le côté natif ouvre lui-même la boîte de dialogue : la page n'a aucun accès au disque.
    const bytes = Array.from(new Uint8Array(await data.arrayBuffer()));
    return (await bridge.core.invoke('save_file', { name, bytes })) === true;
  }
  if (hosted()) return hosted()!(name, data);
  // Une page ajoutée à l'écran d'accueil d'un iPhone ou d'un iPad n'a pas de téléchargements : le menu de partage permet d'enregistrer dans Fichiers.
  if (standalone() && apple()) {
    const file = new File([data], name, { type: data.type || 'application/octet-stream' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return true; } catch (e) { if ((e as Error).name === 'AbortError') return false; }
    }
  }
  const url = URL.createObjectURL(data);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}

export async function rasterise(svg: string, width: number, height: number, scale: number): Promise<Blob> {
  const limit = 8192;
  const k = Math.min(scale, limit / width, limit / height);
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * k);
    canvas.height = Math.round(height * k);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise((ok, ko) => canvas.toBlob((b) => (b ? ok(b) : ko(new Error('Image impossible à créer'))), 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Prévient l'application native, qui demande confirmation avant de fermer sa fenêtre. */
export function setUnsaved(count: number, english: boolean): void {
  void tauri()?.core.invoke('set_unsaved', { count, english }).catch(() => {});
}

/** Dans l'application native, le lien s'ouvre dans le navigateur du système ; la fenêtre ne quitte jamais l'application. */
export function openLink(event: MouseEvent, url: string): void {
  const bridge = tauri();
  if (!bridge) return;
  event.preventDefault();
  void bridge.core.invoke('open_source', { url }).catch(() => {});
}
