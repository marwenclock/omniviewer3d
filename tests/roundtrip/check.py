"""Opens every exported file with parsers that share no code with OMNIVIEWER and compares it with manifest.json.

trimesh reads STL and GLB; 3MF is read here from the raw XML against the 3MF core specification (and by trimesh too);
manifold3d decides whether each body is a closed, outward-facing solid, the question a slicer asks.
"""
import json, struct, subprocess, sys, zipfile
from pathlib import Path
import numpy as np, trimesh, manifold3d
from lxml import etree

out = Path(sys.argv[1]); cases = json.loads((out / 'manifest.json').read_text(encoding='utf8')); fails = []
MM = {'micron': .001, 'millimeter': 1, 'centimeter': 10, 'inch': 25.4, 'foot': 304.8, 'meter': 1000}
CORE, MAT = '{http://schemas.microsoft.com/3dmanufacturing/core/2015/02}', '{http://schemas.microsoft.com/3dmanufacturing/material/2015/02}'


def read_3mf(f):
    """[(name, verts, faces)], colours, unit, following only the build items, as a slicer does."""
    root = etree.fromstring(zipfile.ZipFile(f).read('3D/3dmodel.model')); unit = root.get('unit', 'millimeter')
    objs, colours, used = {}, {}, set()
    for r in root.find(CORE + 'resources'):
        if r.tag == CORE + 'basematerials': colours[r.get('id')] = [b.get('displaycolor')[1:7].lower() for b in r]
        if r.tag == MAT + 'colorgroup': colours[r.get('id')] = [b.get('color')[1:7].lower() for b in r]
        if r.tag == CORE + 'object':
            m = r.find(CORE + 'mesh'); tri = m.find(CORE + 'triangles')
            v = np.array([[float(p.get(a)) for a in 'xyz'] for p in m.find(CORE + 'vertices')]); t = np.array([[int(p.get(a)) for a in ('v1', 'v2', 'v3')] for p in tri])
            assert len(v) and t.min() >= 0 and t.max() < len(v), 'triangle index out of range'
            c = set()
            for p in tri:
                pid = p.get('pid', r.get('pid'))
                for a in ('p1', 'p2', 'p3'):
                    i = p.get(a) or p.get('p1') or r.get('pindex')
                    if pid is not None and i is not None: c.add(colours[pid][int(i)])
            objs[r.get('id')] = (r.get('name'), v, t, c)
    parts = [objs[i.get('objectid')] for i in root.find(CORE + 'build')]
    for p in parts: used |= p[3]
    return parts, used, unit


def solid(v, f):
    m = manifold3d.Manifold(manifold3d.Mesh(np.asarray(v, np.float32), np.asarray(f, np.uint32)))
    return str(m.status()).split('.')[-1].replace(' ', '').lower()


for c in cases:
    label = f"{c['name']}/{c['fmt']}"; bad = []
    if 'error' in c: fails.append((label, ['export failed: ' + c['error']])); continue
    f = out / c['file']; tol = c.get('tol', 1e-4); names, colours = None, None
    try:
        if c['fmt'] == '3mf':
            parts, colours, unit = read_3mf(f); k = MM[unit]; names = [p[0] for p in parts]
            m = trimesh.util.concatenate([trimesh.Trimesh(p[1] * k, p[2], process=False) for p in parts])
            t = trimesh.load(f, force='mesh')
            if len(t.faces) != len(m.faces): bad.append(f'trimesh reads {len(t.faces)} triangles from the 3MF, the XML holds {len(m.faces)}')
            for p in parts:
                s = solid(p[1] * k, p[2])
                if s != 'noerror': bad.append(f'part {p[0]!r} is not a valid solid: {s}')
        elif c['fmt'] == 'glb':
            raw = f.read_bytes(); assert raw[:4] == b'glTF' and struct.unpack('<I', raw[8:12])[0] == len(raw), 'bad GLB header'
            s = trimesh.load(f); m = s.to_mesh() if hasattr(s, 'to_mesh') else s
            m.apply_transform(trimesh.transformations.rotation_matrix(np.pi / 2, (1, 0, 0))); m.apply_scale(1000)
            js = json.loads(raw[20:20 + struct.unpack('<I', raw[12:16])[0]]); names = [(n.get('name') or '').replace('\x07', '') for n in js['nodes']]  # JSON may carry control characters
            srgb = lambda x: 12.92 * x if x <= .0031308 else 1.055 * x ** (1 / 2.4) - .055
            colours = {''.join(f'{round(srgb(x) * 255):02x}' for x in g.get('pbrMetallicRoughness', {}).get('baseColorFactor', [1, 1, 1])[:3]) for g in js.get('materials', [])}
            if any('EXT_mesh_gpu_instancing' in n.get('extensions', {}) for n in js['nodes']) and 'instanc' in c['name']: bad.append('relies on EXT_mesh_gpu_instancing, which many viewers ignore')
            if c['name'] in ('skinned', 'morph'): continue  # glTF keeps the rig itself; trimesh doesn't pose it
            if c['name'] == 'painted':
                colours = None
                if not any('COLOR_0' in p['attributes'] for q in js['meshes'] for p in q['primitives']): bad.append('vertex colours are missing')
        else: m = trimesh.load(f, force='mesh')
        m.merge_vertices(merge_tex=True, merge_norm=True)
        size = m.extents
        if any(abs(a - b) > tol * b for a, b in zip(size, c['size'])): bad.append(f"size {np.round(size, 5).tolist()} instead of {c['size']}")
        if len(m.faces) != c['triangles']: bad.append(f"{len(m.faces)} triangles instead of {c['triangles']}")
        if m.body_count != c['bodies']: bad.append(f"{m.body_count} bodies instead of {c['bodies']}")
        if abs(m.volume - c['volume']) > 10 * tol * c['volume']: bad.append(f"volume {m.volume:.6g} instead of {c['volume']:.6g}" + (' (inside out)' if m.volume < 0 else ''))
        s = solid(m.vertices - m.vertices.mean(axis=0), m.faces)
        if s != 'noerror': bad.append('not a valid solid: ' + s)
        if names is not None and c.get('names') and not set(c['names']) <= set(names): bad.append(f"names {names} lack {c['names']}")
        if colours is not None and c.get('colours') and not set(c['colours']) <= colours: bad.append(f"colours {sorted(colours)} lack {c['colours']}")
    except Exception as e: bad.append(f'{type(e).__name__}: {str(e)[:160]}')
    if bad: fails.append((label, bad))
for l, b in fails: print('MISMATCH', l, '|', ' ; '.join(b))
print(f'{len(cases) - len(fails)} of {len(cases)} files read back correctly'); sys.exit(1 if fails else 0)
