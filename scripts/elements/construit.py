# SPDX-License-Identifier: GPL-3.0-only
# © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
"""Assemble les fiches des 118 éléments à partir de bases libres et de donnees.py, en recoupant ce qui peut l'être.
Dépendances : pip install mendeleev pymatgen chemicals crystals. Raies : git clone github.com/exoplanet5/spectral-line-wiki.
Usage : python3 scripts/elements/construit.py <dossier du dépôt spectral-line-wiki> <hpstatements-fr.json> <hpstatements-en.json>"""
import glob, gzip, json, math, os, re, sys, warnings
warnings.filterwarnings('ignore')
import crystals, pandas as pd, pymatgen.core as pc
from chemicals import Hfus, elements as CE, search_chemical
from mendeleev.db import get_engine
from monty.json import MontyDecoder
from pymatgen.core import Lattice, Structure
from pymatgen.symmetry.analyzer import SpacegroupAnalyzer
ICI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, ICI)
from donnees import *

eng = get_engine(); T = lambda n: pd.read_sql_table(n, eng)
E = T('elements').set_index('atomic_number'); PH = T('phasetransitions'); ISO = T('isotopes'); DEC = T('isotopedecaymodes'); EI = T('ionizationenergies')
PM = json.load(gzip.open(os.path.join(os.path.dirname(pc.__file__), 'periodic_table.json.gz')))
SYM = E.symbol.to_dict(); Z = {s: z for z, s in SYM.items()}
MASSE = dict(re.findall(r'\["(\w+)",([\d.]+)\]', open(f'{ICI}/../../src/core/elements.ts').read()))
alertes = []
def ok(x): return x is not None and x == x and not isinstance(x, str)
def sig(x, n=4): return float(f'{x:.{n}g}') if ok(x) else None
def lignes(bloc): return [x.split() for x in bloc.replace('\n', ';').split(';') if x.strip()]
def deux(t): a, _, b = t.partition(' | '); return [a.strip(), (b or a).strip().replace('’', "'")]

# ------------------------------------------------ textes
TX, cur = {}, None
for f in ('textes-1.txt', 'textes-2.txt'):
    for l in open(f'{ICI}/{f}'):
        l = l.rstrip('\n')
        if not l or l[0] == '#': continue
        if re.fullmatch(r'[A-Z][a-z]?', l): cur = TX.setdefault(l, {}); continue
        k, _, v = l.partition(': '); cur[k] = v
assert len(TX) == 118 and all(set(t) == {'a', 'e', 'f', 'y'} for t in TX.values()), [s for s in SYM.values() if set(TX.get(s, {})) != {'a', 'e', 'f', 'y'}]

# ------------------------------------------------ cristaux
COD = {os.path.basename(f)[:-4]: f for f in glob.glob(os.path.dirname(crystals.__file__) + '/**/*.cif', recursive=True)}
AF = {}
for p in json.load(gzip.open(os.path.join(os.path.dirname(pc.__file__), '../analysis/prototypes/aflow_prototypes.json.gz'))):
    st = p['snl'].structure if hasattr(p['snl'], 'structure') else MontyDecoder().process_decoded(p['snl']); st = getattr(st, 'structure', st)
    if len(st.composition.elements) == 1: AF[p['tags']['aflow'], st.composition.elements[0].symbol] = st
def maille(sg, a, b, c, al, be, ga, s, *xyz): return Structure.from_spacegroup(sg, Lattice.from_parameters(a, b, c, al, be, ga), [s] * len(xyz), list(xyz))
def cubique(sg, s, a): return maille(sg, a, a, a, 90, 90, 90, s, [0, 0, 0])
def hexa(s, a, c): return maille('P6_3/mmc', a, a, c, 90, 90, 120, s, [1/3, 2/3, .25])
def dhcp(s, a, c): return maille('P6_3/mmc', a, a, c, 90, 90, 120, s, [0, 0, 0], [1/3, 2/3, .25])
CX = {}
def cristal(s, st, src, form=None, T=None, **o):
    a = SpacegroupAnalyzer(st, .02); c = a.get_conventional_standard_structure(); l = c.lattice
    rho = E.atomic_weight[Z[s]] * len(c) / (l.volume * .602214)
    CX[s] = dict(sg=a.get_space_group_symbol(), n=a.get_space_group_number(), a=[round(x, 3) for x in l.abc], g=[round(x, 2) for x in l.angles], at=[[round(float(v) % 1, 4) % 1 for v in x.frac_coords] for x in c], rho=sig(rho), src=src, **({'form': form} if form else {}), **({'T': T} if T else {}), **o)
FORME = dict(B='α', C='graphite', P='noir', S='α', Mn='α', Sn='β', Ce='γ', Pu='α', Br='solide', Np='α', U='α')
FICHIER = dict(Pu='Pu-alpha', Sn='Sn-beta', Ce='Ce-gamma')
for s in SYM.values():
    f = FICHIER.get(s, s)
    if f in COD and s not in 'Li Na K Rb Cs Ba Tl Sm Am'.split():
        txt = open(COD[f]).read(); m = re.search(r'at T = (\d+) K', txt)
        cristal(s, Structure.from_file(COD[f]), 'COD ' + re.search(r'data_(\d+)', txt)[1], FORME.get(s), int(m[1]) if m and int(m[1]) < 290 else None)
for s, a in dict(Li=3.5101, Na=4.2906, K=5.328, Rb=5.703, Cs=6.141, Ba=5.023, Ra=5.148).items(): cristal(s, cubique('Im-3m', s, a), 'CRC')
for s, (a, c) in dict(Tl=(3.4566, 5.5248), Tc=(2.738, 4.394)).items(): cristal(s, hexa(s, a, c), 'CRC')
cristal('He', hexa('He', 3.57, 5.83), 'CRC', T=2); cristal('H', hexa('H', 3.776, 6.162), 'CRC', T=4, mol=2)
for s, a, t in (('Ne', 4.4637, 4), ('Ar', 5.311, 4), ('Kr', 5.721, 58), ('Xe', 6.197, 58)): cristal(s, cubique('Fm-3m', s, a), 'CRC', T=t)
cristal('Es', cubique('Fm-3m', 'Es', 5.75), 'CRC')
for s, a, c in (('Pm', 3.65, 11.65), ('Am', 3.468, 11.241), ('Cm', 3.496, 11.331), ('Bk', 3.416, 11.069), ('Cf', 3.39, 11.015)): cristal(s, dhcp(s, a, c), 'CRC')
for s, p, t in (('Sm', 'A_hR3_166_ac', None), ('Hg', 'A_hR1_166_a', 80), ('Pa', 'A_tI2_139_a', None), ('Po', 'A_cP1_221_a', None), ('Se', 'A_hP3_152_a', None), ('N', 'A_cP8_205_c', 20), ('O', 'A_mC4_12_i', 20)): cristal(s, AF[p, s], 'AFLOW ' + p, {'Hg': 'α', 'Po': 'α', 'Se': 'gris', 'N': 'α', 'O': 'α', 'Sm': 'α'}.get(s), t)
cristal('Te', maille('P3_121', 4.4572, 4.4572, 5.929, 90, 90, 120, 'Te', [.2633, 0, 1/3]), 'CRC')
cristal('F', maille('C2/c', 5.50, 3.28, 7.28, 90, 102.17, 90, 'F', [.285, .317, .0997]), 'doi:10.1016/0022-4596(70)90074-5', 'α', 23)
# Chlore : maille mesurée à 22 K (Powell 1984, COD 9013120) ; orientation des molécules reprise du brome, isotype, avec la liaison mesurée de 1,994 Å.
br = CX['Br']; v = br['at'][0]; a, b, c = 4.3954, 6.1453, 8.1537
cl = Structure(Lattice.orthorhombic(a, b, c), ['Br'] * 8, br['at'])
n0 = min((n for n in cl.get_neighbors(cl[0], 3)), key=lambda n: n.nn_distance); k = 1.994 / n0.nn_distance
coords = []
for x in cl:
    n = min(cl.get_neighbors(x, 3), key=lambda n: n.nn_distance); mid = (x.coords + n.coords) / 2; coords.append(mid + (x.coords - mid) * k)
cristal('Cl', Structure(cl.lattice, ['Cl'] * 8, coords, coords_are_cartesian=True), 'COD 9013120', None, 22)
SYSTEME = lambda n: 'triclinique' if n < 3 else 'monoclinique' if n < 16 else 'orthorhombique' if n < 75 else 'quadratique' if n < 143 else 'trigonal' if n < 168 else 'hexagonal' if n < 195 else 'cubique'
def genre(s, c):
    n, N = c['n'], len(c['at'])
    if s in ('H', 'He'): return 'hc'
    if n == 225: return 'cfc'
    if n == 229: return 'cc'
    if n == 194: return 'graphite' if s == 'C' else 'dhc' if N == 4 else 'hc'
    if n == 227: return 'diamant'
    if n == 221: return 'cs'
    return {139: 'tc', 141: 'etain', 152: 'helice', 64: 'couches' if s in ('P', 'Ga') else 'moleculaire', 205: 'moleculaire', 12: 'moleculaire', 15: 'moleculaire', 70: 's8'}.get(n, 'sm' if s == 'Sm' else 'rhombo' if s == 'Hg' else 'a7' if s in ('As', 'Sb', 'Bi') else 'complexe')
# Coordinence : premiers voisins, à 25 % près pour les mailles compactes ou centrées un peu déformées.
COORD = dict(hc=12, cfc=12, cc=8, dhc=12, sm=12, diamant=4, cs=6, graphite=3, tc=None, etain=6, helice=2, a7=3, rhombo=6)

# ------------------------------------------------ raies d'émission (air, nm)
LIG = {}
for l in json.load(open(f'{sys.argv[1]}/data/handbook.json'))['lines']:
    w = l['wl'] / 10
    if 380 <= w <= 790 and l['int'] and l['ion'] in ('I', 'II'): LIG.setdefault(l['Z'], []).append((round(w, 2), l['int'], 1 if l['ion'] == 'I' else 2))
def raies(z):
    L = sorted(LIG.get(z, []), key=lambda x: -x[1])[:70]
    if not L: return None
    m = L[0][1]
    return sorted([w, max(1, round(100 * i / m)), k] for w, i, k in L)

# ------------------------------------------------ isotopes
AN = 31556926
U = dict(asec=1e-18, zsec=1e-21, ysec=1e-24, psec=1e-12, nsec=1e-9, usec=1e-6, msec=1e-3, sec=1, minute=60, hour=3600, day=86400, year=AN, kyear=AN*1e3, Myear=AN*1e6, Gyear=AN*1e9, Tyear=AN*1e12, Pyear=AN*1e15, Eyear=AN*1e18, Zyear=AN*1e21, Yyear=AN*1e24)
MODE = {'B-': 'β⁻', 'B+': 'β⁺/ε', 'EC': 'ε', 'EC+B+': 'β⁺/ε', 'e+': 'β⁺', 'A': 'α', 'SF': 'FS', 'n': 'n', 'p': 'p', '2n': '2n', '2p': '2p', '3n': '3n', '3p': '3p', '4n': '4n', '2B-': '2β⁻', '2B+': '2β⁺/ε', 'B-n': 'β⁻n', 'B+p': 'β⁺p', 'B+A': 'β⁺α', 'B-A': 'β⁻α', 'B+SF': 'β⁺FS', 'B-SF': 'β⁻FS', 'B-p': 'β⁻p', 'B-d': 'β⁻d', 'B-t': 'β⁻t', 'B+pA': 'β⁺pα'}
par = DEC.groupby('isotope_id'); isotopes = {}
for z, g in ISO.sort_values('mass_number').groupby('atomic_number'):
    rows = []
    for r in g.itertuples():
        A = int(r.mass_number); s = SYM[z]; ab = sig(r.abundance, 6) if ok(r.abundance) and r.abundance > 0 else 0
        t = r.half_life * U[r.half_life_unit] if ok(r.half_life) and r.half_life_unit else None
        if s in SUPERLOURDS and SUPERLOURDS[s][0] == A: t = SUPERLOURDS[s][1]
        stable = ab > 0 and not r.is_radioactive
        modes = []
        if r.id in par.groups:
            d = par.get_group(r.id)
            for q in sorted(d.itertuples(), key=lambda q: -(q.intensity if ok(q.intensity) else -1)):
                if q.is_allowed_not_observed or not ok(q.intensity) or q.intensity < .05 or q.mode not in MODE: continue
                modes.append([MODE[q.mode], sig(q.intensity, 3)])
        if (s, A) in (('Xe', 124), ('Kr', 78)): stable, t, modes = False, {'Xe': 1.8e22, 'Kr': 9.2e21}[s] * AN, [['2ε', 100.0]]  # double capture observée (XENON, Baksan)
        rows.append([A, round(r.mass, 6), ab, -1 if stable else sig(t) if t else 0, (r.spin or '') + (r.parity or '') if isinstance(r.spin, str) else '', *([modes[:3]] if modes and not stable else [])])
    isotopes[SYM[z]] = rows
stables = sum(r[3] == -1 for v in isotopes.values() for r in v)
# Tantale 180 : l'isotope naturel est l'isomère ¹⁸⁰ᵐTa, jamais vu se désintégrer.
assert stables == 251, stables

# ------------------------------------------------ fiches
prix = {}
for p in lignes(PRIX):
    lo, _, hi = p[1].partition('-'); prix[p[0]] = [float(lo), float(hi or lo), int(p[2]), *([int(p[3])] if len(p) > 3 else [])]
ox = {x[0]: sorted({0, *map(int, x[1:])}) for x in lignes(OX)}; oxc = {x[0]: list(map(int, x[1:])) for x in lignes(COURANTS)}
redox = {}
for s, c, v in lignes(REDOX): redox.setdefault(s, []).append([*c.split('/'), float(v)])
corps = {x[0]: (float(x[1]), x[2]) for x in lignes(CORPS)}
sol = [float(x) for x in SOLEIL.split()]; total = sum(n * E.atomic_weight[i + 1] for i, n in enumerate(sol))
EA_CALC = 'Pm Sm Tb Dy Ho Er Fr Ra Ac Pa Np Pu Am Cm Bk Cf Es Fm Md No Lr Rg Cn Nh Fl Mc Lv Ts Og'.split()
CID = dict(H=783, N=947, O=977, F=24524, Cl=24526, Br=24408, I=807)
SMI = dict(H='[H][H]', N='N#N', O='O=O', F='FF', Cl='ClCl', Br='BrBr', I='II')
AFF = {'Tm': 1.029}
def ph(z, col, allo=None):
    q = PH[PH.atomic_number == z]
    if allo: q = q[q.allotrope == allo]
    v = [x for x in q[col] if ok(x)]
    return v[-1] if v else None
fiches = []
for z in range(1, 119):
    s = SYM[z]; e = E.loc[z]; pm = PM.get(s, {}); P = PREDIT.get(s, {}); t = TX[s]; f = {'s': s}; pred = []
    def mets(k, v, prevu=False):
        if ok(v) or (v is not None and not isinstance(v, float)): f[k] = v; prevu and pred.append(k)
    an, _, qui = t['y'].partition(' ; '); f['an'] = int(an) if an.isdigit() else deux(an); f['qui'] = deux(qui)
    f['look'], f['texte'], f['fait'] = deux(t['a']), deux(t['e']), deux(t['f'])
    f['m'] = float(MASSE[s])
    if abs(f['m'] - e.atomic_weight) > max(.02, .02 * f['m'] if z > 83 else 0): alertes.append(f'{s} masse {f["m"]} / {e.atomic_weight}')
    f['cas'] = e.cas; f['smi'] = SMI.get(s, f'[{s}]')
    cid = CID.get(s) or CE.periodic_table[s].PubChem; mets('cid', cid)
    f['conf'] = re.sub(r'([spdf])(?= |$)', r'\g<1>1', {'Ds': '[Rn] 5f14 6d8 7s2', 'Rg': '[Rn] 5f14 6d9 7s2'}.get(s, e.electronic_configuration))  # Ds et Rg : prévision relativiste retenue par Wikipédia
    if z > 108: pred.append('conf')
    # Densité : bases, puis contrôle par la maille plus bas.
    rho = P.get('rho') or DENSITE.get(s) or e.density; mets('rho', sig(rho, 5), 'rho' in P)
    al = {'P': 'white', 'S': 'monoclinic', 'Sn': 'white', 'Se': 'gray'}.get(s)
    mets('mp', sig(P.get('mp') or (4762 if s == 'C' else ph(z, 'melting_point', al)), 6), 'mp' in P); mets('bp', sig(P.get('bp') or ph(z, 'boiling_point', al), 6), 'bp' in P)
    if s in ('At',): f['mp'] = 575; f['bp'] = 610; pred += ['mp', 'bp']
    if s in ('C', 'As'): del f['bp']
    if s == 'Fr': f['mp'] = 300; f['bp'] = 950; pred += ['mp', 'bp']
    if s in ('Np', 'Am', 'Cm', 'Bk', 'Cf', 'Es') and 'bp' not in f: f['bp'] = {'Np': 4447, 'Am': 2880, 'Cm': 3383, 'Bk': 2900, 'Cf': 1743, 'Es': 1269}[s]; pred += ['bp']
    if s in ('C', 'As'): f['sub'] = sig(ph(z, 'boiling_point'), 6)  # se sublime à 1 atm ; fusion sous pression
    f['ph'] = P.get('phase') or ('g' if s in GAZ else 'l' if s in ('Br', 'Hg') else 's')
    if z > 99: pred.append('ph')
    hf = FUSION[s] if s in FUSION else (Hfus(CE.periodic_table[s].CAS) or 0) / 1000 or e.fusion_heat; mets('hf', sig(hf, 4) if hf and z < 118 else None)
    hv = VAPO[s] if s in VAPO else e.evaporation_heat; mets('hv', sig(hv, 4))
    cpm = e.molar_heat_capacity; cp = e.specific_heat_capacity
    if ok(cp): f['cp'] = sig(cp, 4); f['cpm'] = sig(cpm, 5)
    k = pm.get('Thermal conductivity'); k = {'K': 102.5}.get(s, k); mets('k', sig(float(k), 4) if k else None)
    a = pm.get('Coefficient of linear thermal expansion'); mets('dil', sig(a * 1e6, 4) if ok(a) else None)
    # Affinité électronique (eV) ; négative : l'anion isolé n'existe pas.
    ea = AFF.get(s, pm.get('Electron affinity'))
    if ok(ea):
        if ea <= 0: f['ea'] = 0
        else: mets('ea', sig(ea, 4), s in EA_CALC)
    en = pm.get('X'); en = {'Pb': 1.87, 'Fr': .79, 'Kr': 3.0, 'Xe': 2.6}.get(s, en if ok(en) else None); mets('en', en if en else None); mets('ena', sig(e.en_allen * .169, 3))
    f['ox'] = ox[s]; mets('oxc', oxc.get(s))
    if z > 104 and s not in ('Db', 'Sg', 'Bh', 'Hs', 'Cn'): pred.append('ox')
    # Potentiels d'ionisation, eV.
    q = EI[EI.atomic_number == z].sort_values('ion_charge')
    if P.get('ei'): f['ei'] = [sig(x / 96.485, 4) for x in P['ei']]; pred.append('ei')
    else:
        f['ei'] = [sig(x, 6) for x in q.ionization_energy[:20]]; cal = [i for i, x in enumerate(zip(q.is_theoretical[:20], q.is_semi_empirical[:20])) if any(v is True or v == 1 for v in x)]
        if cal and z > 2: f['eic'] = cal[0]
    b = {'ra': (P.get('ra'), None if s in ('He', 'Ne', 'Ar') else e.atomic_radius), 'rk': (None, pm['Atomic radius calculated'] * 100 if ok(pm.get('Atomic radius calculated')) else None), 'rc': (P.get('rc'), e.covalent_radius_cordero if ok(e.covalent_radius_cordero) else e.covalent_radius_pyykko), 'rw': (None, e.vdw_radius), 'rm': (None, e.metallic_radius)}
    for key, (p_, v) in b.items(): mets(key, sig(p_ or v, 4), bool(p_) or (key == 'rc' and z > 96))
    r = pm.get('Electrical resistivity'); mets('res', sig(r, 4) if ok(r) else None)
    f['mag'] = 'ferro' if s in ('Fe', 'Co', 'Ni', 'Gd') else 'antiferro' if s == 'Cr' else 'para' if s in PARA else 'dia' if s in DIA else None
    if f['mag'] is None: del f['mag']
    mets('tc', CURIE.get(s)); mets('tn', NEEL.get(s)); mets('sc', SUPRA.get(s))
    n = pm.get('Refractive index'); mets('ind', n if ok(n) else None)
    mets('mohs', {'C': 1.5}.get(s, pm.get('Mineral hardness') if ok(pm.get('Mineral hardness')) and s != 'Hg' else None)); mets('young', pm.get('Youngs modulus') if ok(pm.get('Youngs modulus')) else None)
    mets('prix', prix.get(s))
    ab = {}
    if z <= len(sol) and sol[z - 1]: ab['u'] = sig(sol[z - 1] * e.atomic_weight / total, 3)
    if ok(e.abundance_crust): ab['c'] = sig(e.abundance_crust * 1e-6, 3)
    if ok(e.abundance_sea): ab['m'] = sig(e.abundance_sea * 1e-6, 3)
    if s in corps: ab['h'] = corps[s][0]; f['vital'] = corps[s][1]
    if s in AIR: ab['a'] = AIR[s]
    if ab: f['ab'] = ab
    if s in redox: f['pot'] = redox[s]
    if s in CLP: f['clp'] = [[n, c.split()] for n, c in CLP[s]]
    f['radio'] = not any(x[3] == -1 for x in isotopes[s])
    rr = raies(z); mets('raies', rr)
    c = CX.get(s)
    if c:
        g = genre(s, c); c['k'] = g; cn = COORD.get(g)
        if cn: c['cn'] = cn
        f['cr'] = c
        if s not in GAZ and s not in ('Br', 'Hg', 'P') and abs(c['rho'] / f['rho'] - 1) > .035: alertes.append(f'{s} densité {f["rho"]} / maille {c["rho"]}')
    elif P.get('sys'):
        k_ = P['sys']; m = f['m']; r_ = f.get('rho')
        if s == 'Rn': f['cr'] = {'k': k_, 'src': 'prédit'}
        else:
            V = m * {'cfc': 4, 'cc': 2, 'hc': 2}[k_] / (r_ * .602214); a_ = (V / (math.sqrt(3) / 2 * math.sqrt(8 / 3))) ** (1 / 3) if k_ == 'hc' else V ** (1 / 3)
            st = hexa('H', a_, a_ * math.sqrt(8 / 3)) if k_ == 'hc' else cubique('Fm-3m' if k_ == 'cfc' else 'Im-3m', 'H', a_)
            l = st.lattice; f['cr'] = dict(k=k_, n={'hc': 194, 'cfc': 225, 'cc': 229}[k_], sg={'hc': 'P6_3/mmc', 'cfc': 'Fm-3m', 'cc': 'Im-3m'}[k_], a=[round(x, 2) for x in l.abc], g=[round(x) for x in l.angles], at=[[round(float(v) % 1, 4) % 1 for v in x.frac_coords] for x in st], cn=COORD[k_], src='prédit')
        pred.append('cr')
    # Isotope le plus stable ou le plus abondant.
    li = isotopes[s]; best = max(li, key=lambda x: x[2]) if any(x[2] for x in li) else next(x for x in li if x[0] == SUPERLOURDS[s][0]) if s in SUPERLOURDS else max(li, key=lambda x: x[3])
    f['iso'] = [best[0], best[2]]
    vit = -1 if not f['radio'] else max((x[3] for x in li)) if s not in SUPERLOURDS else SUPERLOURDS[s][1]
    f['vie'] = vit; f['viea'] = best[0] if vit == -1 else SUPERLOURDS[s][0] if s in SUPERLOURDS else max(li, key=lambda x: x[3])[0]
    if pred: f['pred'] = sorted(set(pred))
    fiches.append(f)
# ------------------------------------------------ recoupements
for f in fiches:
    s = f['s']; z = Z[s]; pm = PM.get(s, {}); an = f['an']
    for k, col in (('mp', 'Melting point'), ('bp', 'Boiling point')):
        v = pm.get(col); v = float(re.search(r'[\d.]+', str(v))[0]) if v and re.search(r'\d', str(v)) else None
        if v and k in f and abs(v / f[k] - 1) > .06 and k not in f.get('pred', []): alertes.append(f'{s} {k} {f[k]} / {v}')
    if isinstance(an, int) and ok(E.discovery_year[z]) and abs(an - E.discovery_year[z]) > 2: alertes.append(f'{s} année {an} / {int(E.discovery_year[z])}')
    n = sum(int(x) for x in re.findall(r'[spdf](\d+)', f['conf'])) + {'He': 2, 'Ne': 10, 'Ar': 18, 'Kr': 36, 'Xe': 54, 'Rn': 86}.get((re.match(r'\[(\w+)\]', f['conf']) or [0, 0])[1], 0)
    assert n == z, (s, f['conf'], n)
hp = {}
codes = sorted({c for v in CLP.values() for _, l in v for c in l.split()})
F, A = (json.load(open(p)) for p in sys.argv[2:4])
def phrase(d, c, l):
    code = c if c.startswith('EUH') else 'H' + c; r = d['statements'].get(f'latest/{l}/{code}')
    if not r: alertes.append('phrase absente : ' + code); return code
    r = r if isinstance(r, str) else ' '.join(r)
    r = re.sub(r'\s*<[^>]*>', '', r).replace("'", '’').strip().rstrip('. ')
    return (r[0].upper() + r[1:] + '.').replace(' ;', '\u202f;')
for c in codes: hp[c if c.startswith('EUH') else 'H' + c] = [phrase(F, c, 'fr'), phrase(A, c, 'en').replace('’', "'")]
D = f'{ICI}/../../src/data'
json.dump({'fiches': fiches, 'h': hp}, open(f'{D}/elements.json', 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump(isotopes, open(f'{D}/isotopes.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('\n'.join(alertes)); print(stables, 'isotopes stables ;', sum(map(len, isotopes.values())), 'isotopes ;', {k: os.path.getsize(f'{D}/{k}.json') for k in ('elements', 'isotopes')})
print(json.dumps(hp, ensure_ascii=False)[:6000])
