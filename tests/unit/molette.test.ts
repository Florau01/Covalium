// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
import { describe, expect, it } from 'vitest';
import { deviceOf, type Engine, engineOf, fromMouse } from '../../src/app/wheel';

const wheel = (deltaY: number, wheelDeltaY: number | undefined, more: Partial<{ deltaX: number; deltaMode: number; timeStamp: number; wheelDeltaX: number }> = {}) => ({ deltaX: 0, deltaY, deltaMode: 0, timeStamp: 0, wheelDeltaX: 0, wheelDeltaY, ...more });
let clock = 0;
/** Suite de signaux d'un même geste, après une seconde de repos. */
const gesture = (on: Engine, list: readonly ReturnType<typeof wheel>[]) => { clock += 1000; return list.map((e) => fromMouse({ ...e, timeStamp: (clock += 12) }, on)); };

describe('molette de souris ou pavé tactile (retour n° 1 de la 1.0.0)', () => {
  it('reconnaît le moteur', () => {
    expect(engineOf('Mozilla/5.0 (X11; Ubuntu; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/60.5 Safari/605.1.15')).toBe('exact');
    expect(engineOf('Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0')).toBe('exact');
    expect(engineOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0')).toBe('chromium');
    for (const x of ['Version/18.0 Safari/605.1.15', 'Chrome/140.0.0.0 Safari/537.36']) expect(engineOf(`Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) ${x}`)).toBe('mac');
  });

  // Valeurs relevées dans WebKitGTK 2.52.6, avec une souris et un pavé virtuels.
  it('WebKitGTK : un cran sous X11 (120), sous Wayland (180) et une molette fine sont une souris', () => {
    for (const [d, w] of [[-71, 120], [71, -120], [-106.5, 180], [106.5, -180], [-14.2, 24], [-21.3, 36]]) expect(deviceOf(wheel(d, w), 'exact'), `${d} ${w}`).toBe('mouse');
  });
  it('WebKitGTK : le pavé reste un pavé, même rapide ou en biais', () => {
    for (const [d, w] of [[6, -18], [24, -72], [40, -120], [80, -240], [56.4, -169]]) expect(deviceOf(wheel(d, w), 'exact'), `${d} ${w}`).toBe('pad');
    expect(deviceOf(wheel(0, 0, { deltaX: 12, wheelDeltaX: -36 }), 'exact')).toBe('pad');
  });
  it('WebKitGTK : souris et pavé l’un après l’autre, sans pause', () => {
    expect(gesture('exact', [wheel(6, -18), wheel(-106.5, 180), wheel(40, -120), wheel(-14.2, 24)])).toEqual([false, true, false, true]);
  });
  it('Firefox : une souris compte en lignes', () => {
    expect(deviceOf(wheel(3, -120, { deltaMode: 1 }), 'exact')).toBe('mouse');
    expect(deviceOf(wheel(17, -51), 'exact')).toBe('pad');
  });
  it('Chromium, sous Linux et Windows', () => {
    for (const [d, w] of [[100, -120], [-120, 120], [66.7, -120], [150, -180], [200, -240]]) expect(gesture('chromium', [wheel(d, w)]), `${d} ${w}`).toEqual([true]);
    expect(gesture('chromium', [wheel(4, -4), wheel(30, -30), wheel(120, -120)])).toEqual([false, false, false]);
    expect(gesture('chromium', [wheel(120, -120, { deltaX: 3 })])).toEqual([false]);
  });
  it('Mac : les petits crans accélérés d’une souris, et le pavé', () => {
    for (const d of [4.000244140625, 12.000732421875, -40.00244140625]) expect(gesture('mac', [wheel(d, Math.round(-3 * d))]), String(d)).toEqual([true]);
    for (const d of [1, 4, 17, 33]) expect(gesture('mac', [wheel(d, -3 * d)]), String(d)).toEqual([false]);
    expect(gesture('mac', [wheel(2, -6), wheel(40, -120)])).toEqual([false, false]);
  });
});
