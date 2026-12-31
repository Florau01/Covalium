# SPDX-License-Identifier: GPL-3.0-only
# © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
"""Construit bibliotheque.json en croisant plusieurs sources. Une fiche non confirmée est rejetée."""
import json, os, re, statistics, sys, warnings, subprocess, tempfile
warnings.filterwarnings('ignore')
from rdkit import Chem, RDLogger
from rdkit.Chem import Descriptors, rdMolDescriptors
RDLogger.DisableLog('rdApp.*')
import chemicals as c
from chemicals.identifiers import search_chemical
from py2opsin import py2opsin
from traduit import traduit
here=os.path.dirname(os.path.abspath(__file__))
rows=[];cat=None
for line in open(here+'/entrees.txt',encoding='utf8'):
    line=line.strip()
    if not line or line.startswith('#'): continue
    if line[0]=='[': cat=line.strip('[]'); continue
    fr,alt,en=line.split('|'); rows.append((cat,fr,[a.strip() for a in alt.split(';') if a.strip()],en))
names=sorted({n for r in rows for n in [r[1],*r[2]]})
en=[traduit(n) for n in names]
keys=py2opsin(en,output_format='StdInChIKey')
opsin={n:(e,k) for n,e,k in zip(names,en,keys)}
enlook=sorted({r[3] for r in rows if not re.match(r'^\d+-\d\d-\d$',r[3])})
enk=dict(zip(enlook,py2opsin(enlook,output_format='StdInChIKey')))
# Noms anglais des fiches trouvées par numéro CAS : la base en donne parfois un faux ou un vague.
ANGLAIS={'norbornène':'norbornene','norbornane':'norbornane','1,3-dinitrobenzène':'1,3-dinitrobenzene','(R)-butan-2-ol':'(R)-butan-2-ol','(S)-butan-2-ol':'(S)-butan-2-ol',
'3,4-dihydro-2H-pyrane':'3,4-dihydro-2H-pyran','(E)-but-2-énal':'(E)-but-2-enal','dibenzylidèneacétone':'(1E,4E)-1,5-diphenylpenta-1,4-dien-3-one',
'acide (S)-lactique':'(S)-lactic acid','acide (R)-lactique':'(R)-lactic acid','acide L-tartrique':'L-tartaric acid','acide D-tartrique':'D-tartaric acid','acide mésotartrique':'meso-tartaric acid',
'acide L-malique':'L-malic acid','acide (R)-mandélique':'(R)-mandelic acid','acide mandélique':'mandelic acid','(R)-1-phényléthan-1-amine':'(R)-1-phenylethan-1-amine','(S)-1-phényléthan-1-amine':'(S)-1-phenylethan-1-amine',
'NMP':'1-methylpyrrolidin-2-one','AIBN':'azobisisobutyronitrile','D-glucose':'D-glucose','β-D-glucopyranose':'beta-D-glucopyranose','α-D-glucopyranose':'alpha-D-glucopyranose','(R)-limonène':'(R)-limonene','(S)-limonène':'(S)-limonene',
'(−)-menthol':'(-)-menthol','(−)-menthone':'(-)-menthone','(R)-carvone':'(R)-carvone','(S)-carvone':'(S)-carvone','(+)-camphre':'(+)-camphor','camphre':'camphor','(+)-α-pinène':'(+)-alpha-pinene','(−)-β-pinène':'(-)-beta-pinene',
'géraniol':'geraniol','nérol':'nerol','géranial':'geranial','(E)-isoeugénol':'(E)-isoeugenol','nicotine':'nicotine','(S)-ibuprofène':'(S)-ibuprofen','hélianthine':'methyl orange (acid form)','azobenzène':'(E)-azobenzene'}
ank=dict(zip(ANGLAIS.values(),py2opsin(list(ANGLAIS.values()),output_format='StdInChIKey')))
def key(sm):
    m=Chem.MolFromSmiles(sm); return Chem.MolToInchiKey(m) if m else ''
def consensus(vals,tol,digits=1):
    """Médiane du plus grand groupe de sources concordantes, ou None s'il y en a moins de deux."""
    best=[]
    for v in vals:
        g=[w for w in vals if abs(w-v)<=tol]
        if len(g)>len(best): best=g
    return (round(statistics.median(best),digits),len(best)) if len(best)>=2 and len(best)*2>len(vals) else None
SRC=('CRC_ORG','CRC_INORG','COMMON_CHEMISTRY','WEBBOOK','WIKIDATA','OPEN_NTBKM','YAWS')
from thermo.volume import VolumeLiquid
smi=dict(zip(names,py2opsin(en,output_format='SMILES')))
flat=lambda k: k.split('-')[1][:8]=='UHFFFAOY' if k else True
# Écrits sous leur forme covalente, seule utile en cours ; la base les décrit comme des sels.
COVALENT={'bromure de phénylmagnésium','bromure d\'éthylmagnésium','n-butyllithium',"hydrure d'aluminium et de lithium",'periodate de sodium'}
# OPSIN ne lit pas ces noms et la base sépare les ions : écrits à la main, formule contrôlée par la base.
A_LA_MAIN={"hydrure d'aluminium et de lithium":'[Li+].[AlH4-]','periodate de sodium':'[Na+].[O-]I(=O)(=O)=O'}
# Relu par OPSIN sous une forme erronée ; structure, formule et numéro CAS viennent de la base.
BASE_SEULE={'trioxyde de chrome'}
def point(cas,f,methods):
    v=[f(cas,method=m)-273.15 for m in methods(cas) if m in SRC]
    return consensus(v,2.0)
def rho(cas,mw):
    try: v=VolumeLiquid(CASRN=cas,MW=mw)
    except Exception: return None
    d=[]
    for m in v.all_methods:
        try:
            x=v.calculate(293.15,m)
            if x: d.append(mw/1e6/x)
        except Exception: pass
    r=consensus(d,0.006,3); return r[0] if r else None
out=[];bad=[];stats=dict(double=0,anglais=0,base=0)
seen={}
for cat,fr,alt,look in rows:
    try: m=search_chemical(look)
    except Exception: bad.append((fr,look,'introuvable dans la base')); continue
    dbk=key(m.smiles); s=m.smiles; ion=False
    if dbk[:14]!=m.InChI_key[:14] and fr not in COVALENT: bad.append((fr,m.smiles,'base incohérente')); continue
    read=[(n,opsin[n][1]) for n in [fr,*alt] if opsin[n][1]]
    best=dbk
    if fr in COVALENT:
        if fr in A_LA_MAIN: s=A_LA_MAIN[fr]; best=key(s)
        else: nm=next(n for n in [fr,*alt] if opsin[n][1]); best=opsin[nm][1]; s=smi[nm]
        if rdMolDescriptors.CalcMolFormula(Chem.MolFromSmiles(s)).rstrip('+-')!=rdMolDescriptors.CalcMolFormula(Chem.MolFromSmiles(m.smiles)).rstrip('+-'): bad.append((fr,s,'formule')); continue
        how='base' if fr in A_LA_MAIN else 'double'
    elif fr in BASE_SEULE: how='base'
    else:
        for n,k in read:   # la base donne parfois l'ion au lieu de l'acide
            if k[:-1]==dbk[:-1] and k[-1]=='N' and dbk[-1]!='N' and '.' not in m.smiles: dbk=best=k; s=smi[n]; ion=True
        full=sorted({k for n,k in read if k[:14]==dbk[:14] and not flat(k)})
        if flat(dbk) and len(full)==1:
            best=full[0]; s=next(smi[n] for n,k in read if k==best)   # la base a perdu la stéréochimie
            try: note='CAS retrouvé par InChIKey : '+search_chemical('InChIKey='+best).CASs
            except Exception: note='isomère absent de la base'
            print('STÉRÉO PAR LE NOM',fr,best,note)
        if not flat(dbk) and flat(best): bad.append((fr,'stéréo perdue')); continue
        # Un nom lu sans stéréochimie n'est pas un désaccord si OPSIN ignore le signe optique ou le nom usuel.
        wrong=[(n,k) for n,k in read if k!=best and not (k[:14]==best[:14] and (flat(k) or k[-1]!=best[-1]))]
        if wrong: bad.append((fr,m.CASs,best,wrong)); continue
        if any(k==best for n,k in read): how='double'
        elif enk.get(look)==best: how='anglais'
        else: bad.append((fr,m.CASs,s,best,[(n,opsin[n]) for n in [fr,*alt]])); continue
    stats[how]+=1
    cas=m.CASs
    if not flat(best) and flat(dbk):
        # Le bon numéro CAS est celui de l'isomère exact.
        try: cas=search_chemical('InChIKey='+best).CASs
        except Exception:
            if re.match(r'^\d+-\d\d-\d$',look): cas=look
            elif fr not in ('acide mésotartrique','xylitol','squalène','saccharose','quinine','azobenzène'): cas=None
    mol=Chem.MolFromSmiles(s)
    if best in seen: bad.append((fr,'doublon de',seen[best])); continue
    seen[best]=fr
    mw=Descriptors.MolWt(mol)
    if abs(mw-m.MW)>(2.1 if ion else 0.05): bad.append((fr,'masse',mw,m.MW)); continue
    tf=point(cas or m.CASs,c.Tm,c.Tm_methods); tb=point(cas or m.CASs,c.Tb,c.Tb_methods)
    if tf and tb and tf[0]>=tb[0]: tb=None
    d=rho(m.CASs,m.MW) if (tf is None or tf[0]<20) and tb and tb[0]>20 else None
    e={'n':fr,'t':cat,'s':Chem.MolToSmiles(mol,kekuleSmiles=False)}
    # Nom anglais : celui qui a servi à trouver la fiche, sinon le nom usuel de la base.
    e['x']=m.common_name if re.match(r'^\d+-\d\d-\d$',look) else look
    if fr in ANGLAIS:
        e['x']=ANGLAIS[fr]; k2=ank[e['x']]
        if not k2: print('ANGLAIS non relu',fr,e['x'])
        elif k2!=best and not (k2[:14]==best[:14] and flat(k2)): bad.append((fr,'nom anglais faux',e['x'],k2,best))
    if alt: e['a']=[x for x in alt]
    if cas: e['c']=cas
    if tf: e['f']=tf[0]
    if tb: e['e']=tb[0]
    if d: e['d']=d
    e['_k']=best; out.append(e)
root=os.path.dirname(os.path.dirname(here))
json.dump({e['n']:[e.pop('_k')] for e in out},open(root+'/tests/fixtures/bibliotheque-inchikey.json','w'),ensure_ascii=False,indent=0)
json.dump(out,open(here+'/fiches.json','w',encoding='utf8'),ensure_ascii=False,indent=0)
print(len(rows),'candidats,',len(out),'retenus',stats,'| Tf',sum('f' in e for e in out),'Teb',sum('e' in e for e in out),'d',sum('d' in e for e in out),'CAS',sum('c' in e for e in out))
for b in bad: print('REJET',b)
