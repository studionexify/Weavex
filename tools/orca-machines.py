"""Collects the printer code and limits Nexify Stitcher needs from OrcaSlicer's printer profiles (AGPL-3.0, github.com/OrcaSlicer/OrcaSlicer).
Use: python3 tools/orca-machines.py <OrcaSlicer checkout> > src/stitcher/machines.json"""
import glob, json, os, subprocess, sys

ROOT = sys.argv[1]
PRINTERS = {
    'a1': ('BBL', 'Bambu Lab A1'), 'a1m': ('BBL', 'Bambu Lab A1 mini'), 'p1s': ('BBL', 'Bambu Lab P1S'), 'p1p': ('BBL', 'Bambu Lab P1P'), 'x1c': ('BBL', 'Bambu Lab X1 Carbon'),
    'u1': ('Snapmaker', 'Snapmaker U1'),
    'n4': ('Elegoo', 'Elegoo Neptune 4'), 'n4pro': ('Elegoo', 'Elegoo Neptune 4 Pro'), 'n4plus': ('Elegoo', 'Elegoo Neptune 4 Plus'), 'n4m': ('Elegoo', 'Elegoo Neptune 4 Max'),
}

def load(vendor):
    out = {}
    for f in glob.glob(f'{ROOT}/resources/profiles/{vendor}/machine/**/*.json', recursive=True):
        j = json.load(open(f, encoding='utf-8')); out[j.get('name') or os.path.basename(f)[:-5]] = j
    return out

def flat(all, name):
    """A profile with everything it takes over from its parents and from the pieces it includes."""
    j = all[name]; out = flat(all, j['inherits']) if j.get('inherits') else {}
    for i in j.get('include', []): out.update({k: v for k, v in flat(all, i).items() if k not in ('name', 'inherits')})
    out.update(j); return out

one = lambda v: v[0] if isinstance(v, list) else v
points = lambda v: [[float(n) for n in p.split('x')] for p in v]
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'machines')
own = lambda f: open(os.path.join(HERE, f), encoding='utf-8').read().replace('\r', '').strip()
def clean(g):
    # the slicers divide whole numbers to a whole number, Weavex does not
    return g.replace('\r', '').replace('(24/20)', '1').strip()
def limits(p):
    """The machine limits a slicer writes in front of the start code of a Marlin printer."""
    m = lambda k: float(one(p['machine_max_' + k])); n = lambda v: f'{v:g}'
    return '\n'.join([
        'M201 ' + ' '.join(f"{a.upper()}{n(m('acceleration_' + a))}" for a in 'xyze'), 'M203 ' + ' '.join(f"{a.upper()}{n(m('speed_' + a))}" for a in 'xyze'),
        f"M204 P{n(m('acceleration_extruding'))} R{n(m('acceleration_retracting'))} T{n(m('acceleration_extruding'))}", 'M205 ' + ' '.join(f"{a.upper()}{m('jerk_' + a):.2f}" for a in 'xyze')])
def fans(id):
    """Bambu's filament start code, which cools the chamber. It is part of the filament, so it comes from the owner's sliced files."""
    g = own('a1.start.gcode' if id.startswith('a1') else 'p1s.start.gcode'); return g[g.index('; filament start gcode'):]

machines = {}
for id, (vendor, name) in PRINTERS.items():
    all = load(vendor); m = machines[id] = {'modelId': all[name].get('model_id', name), 'starts': [], 'tips': {}}
    for tip in ('0.2', '0.4', '0.6', '0.8', '1.0'):
        key = f'{name} ({tip} nozzle)' if vendor == 'Snapmaker' else f'{name} {tip} nozzle'
        if key not in all: continue
        p = flat(all, key); area = points(p['printable_area']); ban = points(p.get('bed_exclude_area') or [])
        m['origin'] = area[0]; m['bed'] = [area[2][0] - area[0][0], area[2][1] - area[0][1], float(p['printable_height'])]
        if len(ban) > 2: m['ban'] = [max(x for x, _ in ban), max(y for _, y in ban)]
        start = clean(one(p['machine_start_gcode'])); m['end'] = clean(one(p['machine_end_gcode'])); m['change'] = clean(one(p['change_filament_gcode']))
        if vendor == 'BBL': start = '\n'.join([limits(p), start, fans(id)])
        # slicers switch the fans off before anything else; the A1 has no second fan
        start = 'M106 S0\n' + ('' if id.startswith('a1') else 'M106 P2 S0\n') + start
        # a program of its own in the profile, which comes down to these lines
        if id == 'u1': m['change'] = own('u1.change.gcode')
        # what the printer needs at each layer; Weavex writes the layer number itself
        if id == 'n4pro': m['layer'] = clean(one(p['before_layer_change_gcode']))
        if start not in m['starts']: m['starts'].append(start)
        m['tips'][str(float(tip))] = {'start': m['starts'].index(start), 'retract': float(one(p['retraction_length'])), 'toolRetract': float(one(p['retract_length_toolchange']))}
rev = subprocess.run(['git', '-C', ROOT, 'rev-parse', 'HEAD'], capture_output=True, text=True).stdout.strip()
json.dump({'source': f'OrcaSlicer {rev}, resources/profiles, AGPL-3.0, https://github.com/OrcaSlicer/OrcaSlicer', 'machines': machines}, sys.stdout, ensure_ascii=False, indent=1)
