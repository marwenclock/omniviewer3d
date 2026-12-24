"""Main user flows (open, view, measure, paint, split, undo, export, convert) in real browser engines.

    pip install playwright trimesh numpy pillow   &&   python -m playwright install webkit firefox chromium
    npm run build
    python tests/browser/flows.py                 # every profile, one at a time (--jobs 2 on an idle PC)
    python tests/browser/flows.py webkit-phone    # one profile

Needs a build in dist/ (or --dist DIR). Downloads are opened with trimesh, a parser that shares no code with the app.
Playwright's WebKit on Windows is NOT Safari on an iPhone: it has the same layout and JavaScript engine family, but a
different graphics stack, no iOS memory limits, no iOS file picker and no AR Quick Look. See docs/device-test-matrix.md.
"""
import argparse, functools, http.server, io, json, os, subprocess, sys, tempfile, threading, time, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
SLOW = 60000  # generous: these engines draw 3D in software here, often on a busy PC
PROFILES = {
    'webkit-desktop': dict(engine='webkit', viewport=(1366, 820)),
    'webkit-phone': dict(engine='webkit', viewport=(390, 844), touch=True, ua=IPHONE, dpr=2),
    'webkit-small': dict(engine='webkit', viewport=(320, 568), touch=True, ua=IPHONE, dpr=2),
    'webkit-tablet': dict(engine='webkit', viewport=(820, 1180), touch=True, dpr=2),
    'firefox-desktop': dict(engine='firefox', viewport=(1366, 820)),
    'firefox-phone': dict(engine='firefox', viewport=(390, 844), touch=True),
    'chromium-desktop': dict(engine='chromium', viewport=(1366, 820)),
    'chromium-phone': dict(engine='chromium', viewport=(412, 915), touch=True, dpr=2),
}


def fixtures(d: Path):
    import trimesh
    from PIL import Image
    a = trimesh.creation.box((40, 30, 20))
    b = trimesh.creation.box((10, 10, 10)); b.apply_translation((40, 0, 0))
    trimesh.util.concatenate([a, b]).export(d / 'two-bodies.stl')  # 65 x 30 x 20 mm, two separate bodies
    Image.new('RGB', (8, 8), (220, 30, 30)).save(d / 'red.png')
    (d / 'quad.mtl').write_text('newmtl m\nKd 1 1 1\nmap_Kd red.png\n')
    (d / 'quad.obj').write_text('mtllib quad.mtl\nv 0 0 0\nv 50 0 0\nv 50 50 0\nv 0 50 0\nvt 0 0\nvt 1 0\nvt 1 1\nvt 0 1\nusemtl m\nf 1/1 2/2 3/3 4/4\n')


def serve(dist):
    class H(http.server.SimpleHTTPRequestHandler):
        extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json'}
        def log_message(self, *a): pass
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=str(dist)))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return f'http://localhost:{s.server_port}'


class Run:
    def __init__(self, name, dist, out):
        self.name, self.p, self.out = name, PROFILES[name], out
        self.dist, self.results, self.errors = dist, [], []
        self.phone = self.p['viewport'][0] <= 700

    def step(self, label, fn):
        t = time.time(); n = len(self.errors)
        try:
            note = fn() or ''
            new = self.errors[n:]
            ok = not new
            if new: note = 'page error: ' + new[0]
        except Exception as e:
            ok, note = False, f'{type(e).__name__}: {(str(e).splitlines() or [''])[0][:260]}'
            try: self.page.screenshot(path=str(self.out / f'{self.name}-{label.replace(" ", "-")}.png'))
            except Exception: pass
            try: self.page.keyboard.press('Escape'); self.page.evaluate("document.querySelector('[data-modal-close]')?.click()")
            except Exception: pass
        self.results.append(dict(step=label, ok=ok, note=str(note), s=round(time.time() - t, 1)))
        print(f'{self.name:17} {"ok  " if ok else "FAIL"} {label:26} {self.results[-1]["s"]:5}s {note}', flush=True)

    # ---- helpers
    def ev(self, js, arg=None): return self.page.evaluate(js, arg)
    def press(self, sel):
        """Clicks (or taps) the first visible match, the way a person would: fails if something covers it."""
        loc = self.page.locator(sel).locator('visible=true').first
        loc.tap(timeout=SLOW) if self.p.get('touch') else loc.click(timeout=SLOW)
    def at(self, world):
        """Screen position of a model point (file coordinates)."""
        return self.ev("""w => { const v = omniview.viewer, m = v.model; m.updateWorldMatrix(true, true);
            const p = m.localToWorld(m.position.clone().set(...w)); p.project(v.camera);
            const r = v.renderer.domElement.getBoundingClientRect();
            return [r.left + (p.x + 1) / 2 * r.width, r.top + (1 - p.y) / 2 * r.height]; }""", world)
    def settle(self):
        """Waits until the view stops gliding after a drag, so a tap lands where it was aimed (at most 10 s)."""
        last = None
        for _ in range(40):
            now = self.ev("omniview.viewer.camera.matrixWorld.elements.concat(omniview.viewer.renderer.domElement.clientHeight)")
            if last and max(abs(a - b) for a, b in zip(now, last)) < 1e-3: return
            last = now; self.page.wait_for_timeout(250)
    def poke(self, world):
        self.settle(); x, y = self.at(world)
        if self.p.get('touch'): self.page.touchscreen.tap(x, y)
        else: self.page.mouse.move(x, y); self.page.wait_for_timeout(500); self.page.mouse.click(x, y)
        self.page.wait_for_timeout(250)
    def open(self, *files):
        self.page.set_input_files('#fileInput', [str(self.fx / f) for f in files])
        self.page.wait_for_function("n => document.body.classList.contains('has-model') && omniview.viewer.model && omniview.viewer.model !== window.__last", timeout=SLOW)
        self.ev('() => { window.__last = omniview.viewer.model }'); self.page.wait_for_timeout(700)
    def pixels(self):
        """Share of canvas pixels that differ from the corner (0 = blank view)."""
        from PIL import Image
        if self.p['engine'] == 'webkit':  # this WebKit stops showing a resized WebGL canvas (see the test matrix): read the drawing itself
            import base64
            data = base64.b64decode(self.ev("omniview.viewer.renderer.domElement.toDataURL('image/png')").split(',')[1])
        else: data = self.page.locator('#viewport canvas').first.screenshot()
        im = Image.open(io.BytesIO(data)).convert('RGB')
        im.thumbnail((200, 200))
        import numpy as np
        px = np.asarray(im).astype(int); return float((abs(px - px[0, 5]).sum(axis=2) > 40).mean())
    def tool(self, t):
        """Turns a tool on: from the bottom bar or toolbar when it shows there, else through the command search."""
        sel = f'#mobileBar [data-m="{t}"]' if self.phone else f'[data-tool="{t}"]'
        if self.page.locator(sel).locator('visible=true').count(): self.press(sel)
        else: self.command({'measure': 'Measure', 'paint': 'Paint', 'report': 'Inspection report', 'compare': 'Compare with', 'turntable': 'Turntable', 'drawing': 'Technical drawing'}[t])
        self.page.wait_for_timeout(500)
    def command(self, text):
        self.press('#mobileBar [data-m="palette"]' if self.phone else '[data-action="palette"]')
        self.page.wait_for_timeout(200)
        self.page.keyboard.type(text); self.page.wait_for_timeout(200); self.page.keyboard.press('Enter')
        self.page.wait_for_timeout(300)
    def done(self): self.page.keyboard.press('Escape'); self.page.wait_for_timeout(150); self.page.keyboard.press('Escape'); self.page.wait_for_timeout(250)

    # ---- flows
    def welcome(self):
        r = self.page.goto(self.base + '/stl-viewer/', wait_until='load', timeout=SLOW); assert r.ok
        self.page.wait_for_function('window.omniview', timeout=SLOW)
        over = self.ev('document.documentElement.scrollWidth - innerWidth'); assert over <= 1, f'page is {over}px too wide'
        assert self.page.locator('#dropZone').is_visible()
        return self.ev("(() => { const g = omniview.viewer.renderer.getContext(); return g.getParameter(g.VERSION) })()")
    def open_stl(self):
        self.open('two-bodies.stl')
        t = self.ev("(() => { let n = 0; omniview.viewer.model.traverse(o => { if (o.isMesh) n += (o.geometry.index || o.geometry.attributes.position).count / 3 }); return n })()")
        assert t == 24, f'{t} triangles'
        assert self.page.locator('text=/65/').count(), 'the size (65 mm) is not shown'
    def view(self):
        p = self.pixels(); assert p > 0.02, f'the view is blank ({p:.3f})'
        x, y = self.at((0, 0, 0)); before = self.ev('omniview.viewer.camera.position.toArray()')
        if not self.p.get('touch'):
            self.page.mouse.move(x, y + 5); self.page.mouse.down(); self.page.mouse.move(x + 90, y + 40, steps=5); self.page.mouse.up()
            self.page.mouse.wheel(0, 240)
        else:  # touch events are synthesised: Playwright has tap but no drag
            self.ev("""([x, y]) => { const c = omniview.viewer.renderer.domElement, f = (t, x, y) => c.dispatchEvent(new PointerEvent(t, { pointerId: 9, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, button: t === 'pointermove' ? -1 : 0, buttons: t === 'pointerup' ? 0 : 1, bubbles: true, cancelable: true }));
                c.setPointerCapture = c.releasePointerCapture = () => {}; f('pointerdown', x, y); for (let i = 1; i < 6; i++) f('pointermove', x + i * 15, y + i * 6); f('pointerup', x + 75, y + 30); delete c.setPointerCapture; delete c.releasePointerCapture; }""", [x, y])
        self.page.wait_for_timeout(500)
        after = self.ev('omniview.viewer.camera.position.toArray()')
        assert max(abs(a - b) for a, b in zip(before, after)) > 1e-3, 'dragging did not turn the view'
        assert self.pixels() > 0.02, 'blank after orbiting'
        self.ev("omniview.viewer.fit(omniview.viewer.model, 'front')"); self.settle()
        d = self.ev("omniview.viewer.camera.position.clone().sub(omniview.viewer.controls.target).normalize().toArray()")
        assert d[2] > 0.99999, f'Front is not straight on after a drag: {d}'
        self.ev("omniview.viewer.fit(omniview.viewer.model, 'iso')"); self.page.wait_for_timeout(700)
    def measure(self):
        kept = lambda: json.dumps(self.ev("omniview.measure.toJSON(v => v.toFixed(3))"))
        self.tool('measure')
        cam = lambda: self.ev('omniview.viewer.controls.target.toArray().concat(omniview.viewer.camera.position.toArray())')
        self.page.wait_for_timeout(600); self.settle(); was = cam()
        w = self.ev('innerWidth'); seen = [self.at(p) for p in ((-20, -15, 10), (45, 5, -5))]
        assert all(0 <= x <= w for x, _ in seen), f'opening the tool cut the model off: {seen}'
        self.poke((0, -14.7, 10)); self.poke((0, -14.7, 10))  # the 40 mm front edge; a second click keeps the result
        assert '40.000' in kept(), f'edge: expected 40 mm, got {kept()[:200]}'
        assert max(abs(a - b) for a, b in zip(was, cam())) < 1, f'picking the same edge twice moved the view: {was} -> {cam()}'
        self.ev("() => { omniview.measure.clear(); omniview.measure.setMode('distance') }")
        self.poke((19.7, -14.7, 10)); self.poke((-19.7, -14.7, 10))  # two corners
        assert '40.000' in kept(), f'corners: expected 40 mm, got {kept()[:200]}'
        x, y = self.at((-20, -15, 10))  # 4 px outside the outer corner still means that corner; far outside means nothing
        hit = lambda dx: self.ev("([x, y]) => { const e = { clientX: x, clientY: y, pointerType: 'mouse' }, t = omniview.measure.analyze(e); return t && t.snap }", [x - dx, y])
        assert hit(4) == 'corner' and hit(60) is None, f'near the outline: {hit(4)}, far away: {hit(60)}'
        self.ev("() => { omniview.measure.clear(); omniview.measure.setMode('select') }"); self.done()
    def paint(self):
        self.tool('paint'); self.press('[data-pmode="piece"]'); self.poke((0, 0, 10))
        c = "(() => { let s = new Set(); omniview.viewer.model.traverse(o => { const a = o.geometry?.attributes.color; if (a) for (let i = 0; i < a.count; i++) s.add([a.getX(i), a.getY(i), a.getZ(i)].map(v => v.toFixed(2)).join()) }); return s.size })()"
        assert self.ev(c) == 2, f'{self.ev(c)} colours after painting one body'
        self.done()
        self.press('#mobileBar ~ * [data-action="undo"], .mview [data-action="undo"]' if self.phone else '[data-action="undo"]')
        self.page.wait_for_timeout(200); assert self.ev(c) <= 1, 'undo did not remove the paint'
        self.ev('omniview.history.redo()'); assert self.ev(c) == 2, 'redo lost the paint'
    def split(self):
        self.command('Split into separate pieces'); self.page.wait_for_timeout(500)
        n = "(() => { let n = 0; omniview.viewer.model.traverse(o => n += !!o.isMesh); return n })()"
        assert self.ev(n) == 2, f'{self.ev(n)} parts'
        self.ev('omniview.history.undo()'); assert self.ev(n) == 1, 'undo did not join the parts'
        self.ev('omniview.history.redo()'); self.page.wait_for_timeout(200)
    def export(self, fmt, size):
        import trimesh
        self.press('#mobileBar [data-m="export"]' if self.phone else '[data-action="export"]')
        self.press(f'.export-opt[data-export="{fmt}"]')
        with self.page.expect_download(timeout=SLOW) as d: self.press('#expGo')
        ext = Path(d.value.suggested_filename).suffix; assert ext == '.' + fmt, d.value.suggested_filename
        f = self.out / f'{self.name}.{fmt}'; d.value.save_as(f)
        m = trimesh.load(f, force='mesh'); got = sorted(float(x) for x in m.extents)
        assert all(abs(a - b) <= 1e-3 * b for a, b in zip(got, sorted(size))), f'size {got}, expected {sorted(size)}'
        assert len(m.faces) == 24, f'{len(m.faces)} triangles'
        self.page.wait_for_timeout(300)
        self.ev("document.querySelector('#modalCard [data-modal-close]')?.click()")
        return d.value.suggested_filename
    def report(self):
        self.tool('report')
        with self.page.expect_download(timeout=SLOW) as d: self.press('[data-rgo]')
        f = self.out / f'{self.name}-report.html'; d.value.save_as(f); h = f.read_text(encoding='utf8')
        assert '65' in h and 'data:image' in h, 'the report lacks its size or pictures'
        self.done()
    def compare(self):
        self.tool('compare')
        with self.page.expect_file_chooser() as c: self.press('[data-cmpopen]')
        c.value.set_files(str(self.fx / 'two-bodies.stl')); self.page.locator('[data-cmpdev]').first.wait_for(timeout=SLOW); self.done()
    def turntable(self):
        self.tool('turntable'); self.page.locator('[data-ttgo]').first.wait_for(timeout=SLOW); self.done()
    def rotate_phone(self):
        w, h = self.p['viewport']; self.page.set_viewport_size(dict(width=h, height=w)); self.page.wait_for_timeout(700)
        a = self.pixels(); self.page.set_viewport_size(dict(width=w, height=h)); self.page.wait_for_timeout(700)
        assert a > 0.01 and self.pixels() > 0.01, 'blank after rotating the screen'
    def textures(self):
        self.ev('omniview.history.markClean()'); self.open('quad.obj', 'quad.mtl', 'red.png')
        self.page.wait_for_function("(() => { let ok = false; omniview.viewer.model.traverse(o => { for (const m of [].concat(o.material || [])) if (m.map?.image?.width === 8) ok = true }); return ok })()", timeout=SLOW)
    def convert(self):
        import trimesh
        self.page.goto(self.base + '/stl-to-glb/', wait_until='load', timeout=SLOW); self.page.wait_for_function('window.omniview', timeout=SLOW)
        over = self.ev('document.documentElement.scrollWidth - innerWidth'); assert over <= 1, f'page is {over}px too wide'
        with self.page.expect_file_chooser(timeout=SLOW) as c: self.press('.qc-drop, #qcDrop, [data-qcopen], [data-qa="add"], #dropZone')
        with self.page.expect_download(timeout=SLOW) as d:
            c.value.set_files(str(self.fx / 'two-bodies.stl'))
            self.page.wait_for_timeout(1500)
        f = self.out / f'{self.name}-convert.glb'; d.value.save_as(f)
        got = sorted(float(x) for x in trimesh.load(f, force='mesh').extents)
        assert all(abs(a - b) < 1e-5 for a, b in zip(got, (.02, .03, .065))), f'size {got}'

    def go(self):
        from playwright.sync_api import sync_playwright
        with tempfile.TemporaryDirectory() as td, sync_playwright() as pw:
            self.fx = Path(td); fixtures(self.fx); self.base = serve(self.dist)
            o = dict(viewport=dict(zip(('width', 'height'), self.p['viewport'])), device_scale_factor=self.p.get('dpr', 1), has_touch=bool(self.p.get('touch')), service_workers='block', accept_downloads=True)
            if self.p.get('ua'): o['user_agent'] = self.p['ua']
            if self.p['engine'] != 'firefox' and self.phone: o['is_mobile'] = True
            b = getattr(pw, self.p['engine']).launch(**(dict(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader']) if self.p['engine'] == 'chromium' else {}))
            self.page = b.new_context(**o).new_page()
            self.page.on('pageerror', lambda e: self.errors.append(str(e)[:200]))
            self.page.on('console', lambda m: self.errors.append('console: ' + m.text[:200]) if m.type == 'error' else None)
            for label, fn in [
                ('welcome', self.welcome), ('open STL', self.open_stl), ('view', self.view), ('measure', self.measure), ('paint + undo', self.paint),
                ('split + undo', self.split), ('export STL', lambda: self.export('stl', (65, 30, 20))), ('export 3MF', lambda: self.export('3mf', (65, 30, 20))),
                ('export GLB', lambda: self.export('glb', (.065, .03, .02))), ('report', self.report), ('compare', self.compare), ('turntable panel', self.turntable),
                *([('rotate screen', self.rotate_phone)] if self.p.get('touch') else []), ('OBJ + texture', self.textures), ('convert page', self.convert),
            ]: self.step(label, fn)
            b.close()
        (self.out / f'{self.name}.json').write_text(json.dumps(self.results, indent=1))
        return all(r['ok'] for r in self.results)


if __name__ == '__main__':
    a = argparse.ArgumentParser(); a.add_argument('profiles', nargs='*'); a.add_argument('--dist', default=str(ROOT / 'dist'))
    a.add_argument('--out', default=str(Path(tempfile.gettempdir()) / 'omniviewer-flows')); a.add_argument('--jobs', type=int, default=1)
    a = a.parse_args(); out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    names = a.profiles or list(PROFILES)
    if len(names) == 1: sys.exit(0 if Run(names[0], a.dist, out).go() else 1)
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(a.jobs) as ex:
        codes = list(ex.map(lambda n: subprocess.run([sys.executable, __file__, n, '--dist', a.dist, '--out', str(out)]).returncode, names))
    print('\n'.join(f'{n:17} {"pass" if not c else "FAIL"}' for n, c in zip(names, codes))); sys.exit(any(codes))
