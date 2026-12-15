"""Muscles as non-overlapping panels: each claims its shape in priority order, neighbours are cut back
by an even groove, corners are rounded, and everything sits inset from the silhouette. Right half is
built, clipped short of the midline, then mirrored, so the centre groove matches every other one."""
from shapely.geometry import Polygon, MultiPolygon, box
from shapely.affinity import scale
from shapely.ops import unary_union
import figure as A2
from anatomy import smooth, mirror

GAP, INSET, ROUND = 2.1, 1.7, 1.3

def sample(P, closed=True, n=14, t=1.0):
    out, N = [], len(P)
    for i in range(N if closed else N - 1):
        p0, p1, p2, p3 = P[(i - 1) % N], P[i], P[(i + 1) % N], P[(i + 2) % N]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6 * t, p1[1] + (p2[1] - p0[1]) / 6 * t)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6 * t, p2[1] - (p3[1] - p1[1]) / 6 * t)
        for k in range(n):
            u = k / n; v = 1 - u
            out.append((v**3*p1[0] + 3*v*v*u*c1[0] + 3*v*u*u*c2[0] + u**3*p2[0],
                        v**3*p1[1] + 3*v*v*u*c1[1] + 3*v*u*u*c2[1] + u**3*p2[1]))
    return out

def _sil():
    left = [(200 - x, y) for x, y in reversed(A2.RIGHT[1:-1])]
    return Polygon(sample(A2.RIGHT + left, t=0.9)).buffer(0)
SIL = _sil()

ORDER = {
    'front': ['chest', 'abdominals', 'quadriceps', 'shoulders', 'biceps', 'forearms', 'obliques', 'serratus',
              'traps', 'neck', 'abductors', 'adductors', 'calves'],
    'back': ['traps', 'upper_back', 'lats', 'lower_back', 'glutes', 'hamstrings', 'shoulders', 'triceps',
             'forearms', 'calves', 'abductors', 'adductors', 'neck'],
}

def _d(geom):
    out = []
    geoms = geom.geoms if isinstance(geom, MultiPolygon) else [geom]
    for g in geoms:
        if g.is_empty or g.area < 16: continue
        g = g.simplify(0.2)
        pts = list(g.exterior.coords)[:-1]
        out.append('M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in pts) + ' Z')
    return out

def _front():
    f = {k: list(v) for k, v in A2.FRONT.items()}
    f.pop('neck')
    f['calves'] = f['calves'][:2]                     # the shin strip only made slivers
    lat, rect, med = f['quadriceps']
    med = [(107, 280), (116, 288), (122, 306), (123, 322), (114, 328), (106, 316), (104, 298)]
    f['quadriceps'] = [lat, med, rect]                # the teardrop above the knee claims before the middle
    f['forearms'] = f['forearms'][:1]
    return f
def _back():
    b = {k: list(v) for k, v in A2.BACK.items()}
    b.pop('neck')
    return b
FRONT_T, BACK_T = _front(), _back()

def build(view_name):
    view = FRONT_T if view_name == 'front' else BACK_T
    allowed = SIL.buffer(-INSET).intersection(box(100 + GAP / 2, -10, 220, 440))
    claimed, parts = [], {}
    for name in ORDER[view_name]:
        for pts in view.get(name, []):
            g = Polygon(sample(pts)).buffer(0).intersection(allowed)
            if claimed:
                g = g.difference(unary_union(claimed).buffer(GAP, join_style=1))
            g = g.buffer(-ROUND, join_style=1).buffer(ROUND, join_style=1)
            if g.is_empty: continue
            claimed.append(g)
            parts.setdefault(name, []).append(g)
    out = {}
    for name, gs in parts.items():
        ds = []
        for g in gs:
            ds += _d(g) + _d(scale(g, xfact=-1, yfact=1, origin=(100, 0)))
        out[name] = ds
    return out

_CACHE = {}
def muscle_paths(view):
    key = 'front' if view is A2.FRONT else 'back'
    if key not in _CACHE: _CACHE[key] = build(key)
    return _CACHE[key]

def _b(pts): return [smooth(pts, closed=False), smooth(mirror(pts), closed=False)]
LINES_FRONT = [
    *_b([(104, 83), (118, 79.5), (134, 81)]),                                    # collarbone
    *_b([(111, 329), (117, 325.5), (123, 329), (121, 335), (113, 335), (111, 329)]),  # kneecap
]
LINES_BACK = [*_b([(120, 386), (121, 398)])]                                     # achilles
