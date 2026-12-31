# SPDX-License-Identifier: GPL-3.0-only
# © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
"""Traduit un nom chimique français systématique en anglais, pour le faire relire par OPSIN."""
import re, unicodedata
METAL={'cuivre':'copper','fer':'iron','argent':'silver','plomb':'lead','etain':'tin','soufre':'sulfur','azote':'nitrogen','phosphore':'phosphorus','bore':'boron','carbone':'carbon','chrome':'chromium','hydrogene':'hydrogen','oxygene':'oxygen'}
def plain(s):
    s=s.replace('œ','oe').replace('−','-')
    return ''.join(c for c in unicodedata.normalize('NFD',s) if not unicodedata.combining(c))
def word(w):
    w=METAL.get(w,w)
    r=[(r'quinoleine',r'quinoline'),(r'naphtal',r'naphthal'),(r'naphto',r'naphtho'),(r'naphtyl',r'naphthyl'),(r'naphtol\b','naphthol'),(r'phtal','phthal'),(r'tryptophane','tryptophan'),
       (r'furane(?=[-\b]|$)','furan'),(r'pyrane\b','pyran'),(r'couronne','crown'),(r'saccharose','sucrose'),(r'aldehyde','aldehyde'),(r'camphre','camphor'),
       (r'azote?ure','azide'),(r'boro?hydrure','borohydride'),(r'hydrure','hydride'),(r'chlorure','chloride'),(r'bromure','bromide'),(r'iodure','iodide'),(r'fluorure','fluoride'),(r'cyanure','cyanide'),(r'oxyde','oxide'),
       (r'hydruro','hydrido'),(r'hydrogeno','hydrogen'),(r'sulfoxide','sulfoxide'),(r'yle\b','yl'),(r'anolate\b','anolate'),(r'cetone','ketone'),(r'linalol\b','linalool'),(r'caine\b','caine'),(r'coumarine','coumarin'),(r'vanilline','vanillin'),(r'cafeine','caffeine'),
       (r'phenytoine','phenytoin'),(r'urée|uree\b','urea'),(r'ammoniac\b','ammonia'),(r'lactame','lactam'),(r'benzile\b','benzil'),(r'benzoine\b','benzoin'),(r'cinnam','cinnam'),(r'catechol','catechol'),(r'ibuprofene','ibuprofen'),(r'naproxene','naproxen'),
       (r'gaiacol','guaiacol'),(r'gerani','gerani'),(r'chromen','chromen'),(r'ninhydrine','ninhydrin'),(r'carotene','carotene'),(r'quinolein','quinolin'),(r'^cuivre','copper'),(r'^fer\(','iron('),(r'^di(chlor|brom|iod|hydrogen|oxygen)e$',r'di\1ine'),(r'^dihydrogenine$','dihydrogen'),(r'^dioxygenine$','dioxygen'),(r'^diazote$','dinitrogen'),(r'^eau$','water'),(r'metaperiodate','metaperiodate'),(r'phtaleine\b','phthalein'),(r'hydrogenphthalate','hydrogen phthalate')]
    for a,b in r: w=re.sub(a,b,w)
    return w
def traduit(fr):
    s=plain(fr).replace("’","'").strip()
    m=re.match(r"acide (.*)$",s)
    if m:
        b=m.group(1); b=re.sub(r'ique\b','ic',b); return ' '.join(word(x) for x in b.split())+' acid'
    m=re.match(r"anhydride (.*)ique$",s)
    if m: return word(m.group(1))+'ic anhydride'
    m=re.match(r"alcool (.*)ique$",s)
    if m: return word(m.group(1))+' alcohol'
    m=re.match(r"ether (di)?(.*)ique$",s)
    if m: return (m.group(1) or 'di')+word(m.group(2))+' ether'
    m=re.match(r"(.+?) (?:de |d')(.+)$",s)
    if m: return word(m.group(2))+' '+word(m.group(1))
    return word(s)
