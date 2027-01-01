#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
# © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
"""
Gestes réels dans WebKitGTK, le moteur de l'application Linux, sur la version compilée (npm run build) :
    python3 tests/e2e/webkitgtk.py
Un écran X11 (Xvfb, xdotool, xclip), puis un bureau Wayland de la famille de COSMIC (labwc, wl-clipboard).
Il faut python3-gi, python3-gi-cairo et gir1.2-webkit2-4.1.
"""
import http.server, json, math, os, shutil, socket, struct, subprocess, sys, tempfile, threading, time

HERE = os.path.abspath(__file__)
DIST = os.path.join(os.path.dirname(HERE), '..', '..', 'dist')


class Pointer:
    """Souris et pavé tactile virtuels, par le protocole Wayland zwlr_virtual_pointer_v1."""

    def __init__(self):
        self.s = socket.socket(socket.AF_UNIX)
        self.s.connect(os.path.join(os.environ['XDG_RUNTIME_DIR'], os.environ['WAYLAND_DISPLAY']))
        self.send(1, 1, self.u(2))
        self.send(1, 0, self.u(3))
        names, buf, end = {}, b'', False
        while not end:
            buf += self.s.recv(65536)
            while len(buf) >= 8:
                o, op, n = struct.unpack('<IHH', buf[:8])
                if len(buf) < n:
                    break
                b, buf = buf[8:n], buf[n:]
                if o == 2 and op == 0:
                    name, size = struct.unpack('<II', b[:8])
                    names[b[8:8 + size - 1].decode()] = name
                end = end or o == 3
        for i, new in (('wl_seat', 4), ('zwlr_virtual_pointer_manager_v1', 5)):
            t = i.encode() + b'\0'
            self.send(2, 0, self.u(names[i], len(t)) + t + b'\0' * (-len(t) % 4) + self.u(1, new))
        self.send(5, 0, self.u(4, 6))

    @staticmethod
    def u(*a):
        return b''.join(struct.pack('<I', x & 0xffffffff) for x in a)

    def send(self, o, op, b=b''):
        self.s.sendall(struct.pack('<IHH', o, op, 8 + len(b)) + b)

    now = staticmethod(lambda: int(time.monotonic() * 1000))

    def at(self, x, y, w, h):
        self.send(6, 1, self.u(self.now(), int(x), int(y), w, h)); self.send(6, 4)

    def button(self, code, on):
        self.send(6, 2, self.u(self.now(), code, on)); self.send(6, 4)

    def scroll(self, source, dx, dy, steps=0):
        # wlroots range la source sur le dernier axe reçu : elle se redit après chaque axe.
        for axis, v in ((1, dx), (0, dy)):
            if not v: continue
            if source == 0: self.send(6, 7, self.u(self.now(), axis) + struct.pack('<i', round(v * 256)) + self.u(steps))
            else: self.send(6, 3, self.u(self.now(), axis) + struct.pack('<i', round(v * 256)))
            self.send(6, 5, self.u(source))
        self.send(6, 4)

    def lift(self):
        
        for axis in (1, 0): self.send(6, 6, self.u(self.now(), axis)); self.send(6, 5, self.u(1))
        self.send(6, 4)


def inside(url):
    """À l'intérieur de l'écran d'essai : ouvre la page et rejoue les gestes."""
    import gi
    gi.require_version('WebKit2', '4.1'); gi.require_version('Gtk', '3.0')
    from gi.repository import Gtk, WebKit2
    way = os.environ['GDK_BACKEND'] == 'wayland'
    W, H = 1200, 800
    v = WebKit2.WebView()
    w = Gtk.Window(); w.set_decorated(False); w.set_default_size(W, H); w.add(v)
    if way:
        w.fullscreen()
    w.show_all()
    painted = []
    v.connect('draw', lambda _, cr: (painted.append([(r[0], r[1], r[0] + r[2], r[1] + r[3]) for r in cr.copy_clip_rectangle_list()]), False)[1])

    def rest(t):
        end = time.time() + t
        while time.time() < end:
            Gtk.main_iteration_do(False); time.sleep(0.001)

    def js(code):
        out = {}
        def done(_, r):
            try: out['v'] = json.loads(v.evaluate_javascript_finish(r).to_string())
            except Exception as e: out['v'] = f'ERREUR {e}'
        v.evaluate_javascript('JSON.stringify((()=>{' + code + '})())??"null"', -1, None, None, None, done)
        end = time.time() + 20
        while 'v' not in out and time.time() < end:
            Gtk.main_iteration_do(False); time.sleep(0.001)
        return out.get('v')

    def until(code, t=25):
        end = time.time() + t
        while time.time() < end:
            if js(f'return !!({code})') is True: return
            rest(.1)
        raise AssertionError(f'jamais vrai : {code}')

    def run(*a, **k):
        p = subprocess.Popen(a, **k)
        while p.poll() is None: Gtk.main_iteration_do(False); time.sleep(0.0005)

    v.load_uri(url)
    until("document.querySelector('.canvas svg')&&document.querySelector('#smiles')")
    size = js('return [innerWidth,innerHeight]')
    pointer = Pointer() if way else None
    CODE = {1: 272, 2: 274, 3: 273}

    def go(x, y):
        if way: pointer.at(x, y, *size)
        else: run('xdotool', 'mousemove', str(int(x)), str(int(y)))
        rest(.03)
    def hold(b, on):
        if way: pointer.button(CODE[b], int(on))
        else: run('xdotool', 'mousedown' if on else 'mouseup', str(b))
        rest(.05)
    def drag(b, x, y, dx, dy):
        go(x, y); hold(b, True)
        for i in range(1, 6): go(x + dx * i / 5, y + dy * i / 5)
        hold(b, False); rest(.3)
    def notch(up):
        if way: pointer.scroll(0, 0, -15 if up else 15, -1 if up else 1)
        else: run('xdotool', 'click', '4' if up else '5')
        rest(.4)

    ok = lambda text: print(f'  ✓ {"Wayland" if way else "X11"} : {text}', flush=True)
    js("const i=document.querySelector('#smiles');i.value='C[C@H](O)[C@@H](N)Br';i.dispatchEvent(new Event('input',{bubbles:true}));i.form.requestSubmit()")
    until("document.querySelector('.verdict')")
    js("window.vus=[];document.querySelector('.canvas').addEventListener('wheel',e=>vus.push([e.deltaY,e.wheelDeltaY]),true);window.colles=0;addEventListener('paste',()=>colles++)")
    where = lambda: js("return document.querySelector('.canvas > svg > g').getAttribute('transform').match(/-?[\\d.]+(?:e-?\\d+)?/g).map(Number)")
    formula = lambda: js("return document.querySelector('.formula').textContent")
    b = js("const r=document.querySelector('.canvas').getBoundingClientRect();return [r.x+r.width*0.75,r.y+r.height*0.75]")

    # 1. Molette et pavé tactile.
    go(*b); old = where(); notch(True); new = where()
    assert new[2] > old[2] * 1.05, f'un cran doit zoomer : {old} puis {new}, {js("return vus")}'
    old = new; notch(False); assert where()[2] < old[2]
    if way:
        old = where(); pointer.scroll(0, 0, -2); rest(.1); pointer.scroll(0, 0, -3); rest(.4); assert where()[2] > old[2], f'molette fine : {js("return vus")}'
        old = where()
        for _ in range(5): pointer.scroll(1, 0, 4); rest(.012)
        pointer.lift(); rest(.6); new = where(); assert new[2] == old[2] and new[1] < old[1] - 20, f'le pavé doit déplacer : {old} puis {new}'
        old = new
        for _ in range(4): pointer.scroll(1, 3, 10); rest(.012)
        pointer.lift(); rest(.1); mid = where(); assert mid[2] == old[2], 'pavé rapide'
        notch(True); assert where()[2] > mid[2], 'souris juste après le pavé'
    ok(f'la molette zoome{", le pavé tactile déplace, l’un après l’autre sans réglage" if way else ""} {js("return vus.slice(0,2)")}')

    # 2. Clic de molette avec un texte choisi ailleurs, puis 3. clic droit.
    owner = subprocess.Popen(['wl-copy', '--primary', '--foreground', 'c1ccccc1'] if way else ['xclip', '-selection', 'primary', '-quiet'], stdin=subprocess.PIPE, stderr=subprocess.DEVNULL)
    if not way: owner.stdin.write(b'c1ccccc1'); owner.stdin.close()
    rest(.8); before = formula()
    until("document.querySelector('.stage canvas')&&!document.querySelector('.cover')")
    for button, name in ((2, 'molette enfoncée'), (3, 'clic droit')):
        old = where(); drag(button, *b, 60, -35); rest(.6); new = where()
        assert abs(new[0] - old[0] - 60) < 1.5 and abs(new[1] - old[1] + 35) < 1.5, f'{name} : {old} puis {new}'
    s = js("const r=document.querySelector('.stage').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]")
    drag(2, *s, 30, 20); rest(.6); go(*b); hold(2, True); hold(2, False); rest(.8)
    assert formula() == before and js("return document.querySelectorAll('.notice,[role=alert]').length") == 0, 'le clic de molette a collé'
    assert js('return colles') == 0
    f = js("const i=document.querySelector('#smiles');i.value='';i.dispatchEvent(new Event('input',{bubbles:true}));const r=i.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]")
    go(*f); hold(2, True); hold(2, False); rest(.8); seen = js("return [colles,document.querySelector('#smiles').value]")
    # Dans ce bureau d'essai, WebKitGTK colle un texte vide, même sur une page nue : on y vérifie seulement que rien ne le bloque.
    assert seen[0] == 1 and (way or seen[1] == 'c1ccccc1'), f'le champ de texte doit garder le collage : {seen!r}'
    owner.kill(); ok('la molette enfoncée et le clic droit déplacent, rien n’est collé hors d’un champ')

    # 4. Chaque image d'un mouvement redessine tout le cadre des projections. Mesurable sans composition graphique seulement.
    if not way:
        js("[...document.querySelectorAll('.spaces button')].find(b=>b.textContent.includes('Stéréo')).click()")
        until("document.querySelector('.newman .group')&&document.querySelector('.energy')"); rest(3)
        boxes = js("return [...document.querySelectorAll('.board svg, .energy')].map(s=>{const r=s.getBoundingClientRect();return [r.x,r.y,r.right,Math.min(r.bottom,innerHeight)].map(Math.round)})")
        n = js("const s=document.querySelector('.newman').getBoundingClientRect();const r=[...document.querySelectorAll('.newman .group')].find(t=>t.textContent==='OH').getBoundingClientRect();return [s.x+s.width/2,s.y+s.height/2,r.x+r.width/2,r.y+r.height/2]")
        a, R = math.atan2(n[3] - n[1], n[2] - n[0]), math.hypot(n[2] - n[0], n[3] - n[1])
        go(n[2], n[3]); hold(1, True); rest(.4)
        for i in range(4):
            a += .15; painted.clear(); go(n[0] + R * math.cos(a), n[1] + R * math.sin(a)); rest(.35)
            for box in boxes:
                whole = [p for p in painted if any(r[0] <= box[0] + 1 and r[1] <= box[1] + 1 and r[2] >= box[2] - 1 and r[3] >= box[3] - 1 for r in p)]
                assert len(whole) >= 2, f'cadre {box} redessiné en entier {len(whole)} fois seulement : {painted}'
        hold(1, False)
        ms = js("window.temps=null;(async()=>{const s=document.querySelector('.rotation input[type=range]');const t=[];for(let i=0;i<40;i++){const t0=performance.now();s.value=String(i*4-80);s.dispatchEvent(new Event('input',{bubbles:true}));await new Promise(requestAnimationFrame);t.push(performance.now()-t0)}window.temps=t.sort((a,b)=>a-b)[30]})();return 1")
        until('window.temps!==null'); ms = js('return window.temps')
        ok(f'chaque image redessine tout le cadre de Cram, Newman, Fischer et de la courbe ({ms:.0f} ms)')


def outside():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a): super().__init__(*a, directory=DIST)
        def log_message(self, *a): pass
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Quiet)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url, failed = f'http://127.0.0.1:{server.server_port}/', 0
    for way in (False, True):
        folder = tempfile.mkdtemp(prefix='webkitgtk-'); os.chmod(folder, 0o700)
        env = {**os.environ, **{k: folder for k in ('XDG_DATA_HOME', 'XDG_CACHE_HOME', 'XDG_CONFIG_HOME', 'XDG_RUNTIME_DIR')}, 'NO_AT_BRIDGE': '1', 'GDK_BACKEND': 'wayland' if way else 'x11'}
        me = f'{sys.executable} {HERE} --dedans {url}'
        if way:
            env.update(WLR_BACKENDS='headless', WLR_RENDERER='pixman', WLR_LIBINPUT_NO_DEVICES='1'); env.pop('DISPLAY', None)
            cmd = ['dbus-run-session', '--', 'timeout', '150', 'labwc', '-s', f'sh -c "{me} > {folder}/sortie 2>&1; echo fin $? >> {folder}/sortie; kill \\$PPID"']
        else:
            env['WEBKIT_DISABLE_COMPOSITING_MODE'] = '1'
            cmd = ['xvfb-run', '-a', '-s', '-screen 0 1200x800x24', 'dbus-run-session', '--', 'timeout', '150', 'sh', '-c', f'{me} > {folder}/sortie 2>&1; echo fin $? >> {folder}/sortie']
        if not shutil.which('labwc' if way else 'xvfb-run'): print('  – outil absent :', 'labwc' if way else 'xvfb-run'); continue
        p = subprocess.Popen(cmd, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        text = ''
        for _ in range(320):
            time.sleep(.5)
            text = open(f'{folder}/sortie').read() if os.path.exists(f'{folder}/sortie') else ''
            if '\nfin ' in f'\n{text}' or p.poll() is not None: break
        if p.poll() is None: p.terminate()
        good = '\nfin 0' in f'\n{text}'
        print('\n'.join(l for l in text.splitlines() if l.startswith('  ✓') or (not good and l.strip())), flush=True)
        failed += not good
        shutil.rmtree(folder, ignore_errors=True)
    print('WebKitGTK :', 'échec' if failed else 'réussi')
    sys.exit(failed)


if __name__ == '__main__':
    inside(sys.argv[2]) if len(sys.argv) > 2 and sys.argv[1] == '--dedans' else outside()
