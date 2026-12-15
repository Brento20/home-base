"""Writes src/lib/features/training/body-figure.ts: python3 tools/body-figure/make.py (needs shapely)."""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import panels as tiled, figure as A2
from anatomy import smooth
fr = tiled.muscle_paths(A2.FRONT); bk = tiled.muscle_paths(A2.BACK)
def short(d):  # trim ".0"
    return d.replace('.0 ', ' ').replace('.0Z', 'Z').replace('.0L', 'L')
sil = tiled._sil().simplify(0.15)
silpath = 'M' + ' L'.join(f'{x:.1f} {y:.1f}' for x, y in list(sil.exterior.coords)[:-1]) + ' Z'
out = '''/**
 * The body drawn for BodyMap: generated (tools/body-figure/make.py), not edited by hand. 200 × 430
 * units, centre line at x = 100. Muscles are panels that never overlap: each claims its shape in
 * turn, neighbours are cut back by an even groove, corners rounded, all inset from the outline.
 * Keys are Hevy's muscle names, plus `obliques` and `serratus`, which take the core's level.
 */
'''
out += f"export const SILHOUETTE = {json.dumps(short(silpath))};\n\n"
for name, data in (('FRONT', fr), ('BACK', bk)):
    out += f"export const {name}: Record<string, string[]> = {{\n"
    for k, ds in data.items():
        out += f"\t{k}: [\n" + ''.join(f"\t\t{json.dumps(short(d))},\n" for d in ds) + "\t],\n"
    out += "};\n\n"
for name, lines in (('FRONT_LINES', tiled.LINES_FRONT), ('BACK_LINES', tiled.LINES_BACK)):
    out += f"export const {name} = [\n" + ''.join(f"\t{json.dumps(d)},\n" for d in lines) + "];\n\n"
open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/lib/features/training/body-figure.ts'), 'w').write(out.rstrip() + '\n')
print(len(out))
