# SPDX-License-Identifier: GPL-3.0-only
# © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
"""Données recopiées à la main de sources citées, pour ce que les bases ne donnent pas ou donnent mal.
Consultées en décembre 2026. Chaque bloc dit d'où il vient."""

# https://en.wikipedia.org/wiki/Prices_of_chemical_elements — USD par kg, année. « - » : non commercialisé.
PRIX = """H 1.39 2012;He 24 2018;Li 81.4-85.6 2020;Be 857 2020;B 3.68 2019;C 0.122 2018;N 0.140 2001;O 0.154 2001;F 1.84-2.16 2017;Ne 240 1999
Na 2.57-3.43 2020;Mg 2.32 2019;Al 1.79 2019;Si 1.70 2019;P 2.69 2019;S 0.0926 2019;Cl 0.082 2013;Ar 0.931 2019;K 12.1-13.6 2020;Ca 2.21-2.35 2020
Sc 3460 2020;Ti 11.1-11.7 2020;V 357-385 2020;Cr 9.40 2019;Mn 1.82 2019;Fe 0.424 2020;Co 32.8 2019;Ni 13.9 2019;Cu 6.00 2019;Zn 2.55 2019
Ga 1530 2026;Ge 4860 2026;As 0.999-1.31 2020;Se 21.4 2019;Br 4.39 2019;Kr 290 1999;Rb 15500 2018;Sr 6.53-6.68 2019;Y 31.0 2019;Zr 35.7-37.1 2020
Nb 61.4-85.6 2020;Mo 40.1 2019;Tc 100000 2004;Ru 10400-10600 2020;Rh 147000 2019;Pd 49500 2019;Ag 521 2019;Cd 2.73 2019;In 167 2019;Sn 18.7 2019
Sb 22.9 2026;Te 63.5 2019;I 35 2019;Xe 1800 1999;Cs 61800 2018;Ba 0.246-0.275 2016;La 4.78-4.92 2020;Ce 4.57-4.71 2020;Pr 103 2019;Nd 57.5 2019
Pm 460000 2003 147;Sm 13.9 2019;Eu 31.4 2020;Gd 28.6 2020;Tb 658 2019;Dy 307 2019;Ho 57.1 2020;Er 26.4 2020;Tm 3000 2003;Yb 17.1 2020
Lu 643 2020;Hf 900 2017;Ta 298-312 2019;W 127 2026;Re 3010-4150 2020;Os 30000 2025;Ir 144000 2025;Pt 27800 2019;Au 75430 2024;Hg 30.2 2017
Tl 4200 2017;Pb 2.00 2019;Bi 6.36 2019;Po 49.2e12 2004 209;Ac 29e12 2004 225;Th 287 2010;U 101 2018;Np 660000 2003;Pu 6490000 2019 239
Am 728000 1998 241;Cm 185000000 2004 244;Bk 185e9 2004 249;Cf 185e9 2004 249"""

# Règlement CLP (CE) 1272/2008, annexe VI, version consolidée du 1er juillet 2026 : classification harmonisée des corps simples.
CLP = {
 'H': [('', '220')], 'Li': [('', '260 314 EUH014')], 'Be': [('', '350i 330 301 372 319 335 315 317')], 'O': [('', '270')], 'F': [('', '270 330 314')],
 'Na': [('', '260 314 EUH014')], 'Mg': [('poudre', '260 250'), ('copeaux', '228 261 252')], 'Al': [('poudre', '261 250'), ('stabilisee', '261 228')],
 'P': [('blanc', '250 330 300 314 400'), ('rouge', '228 412')], 'S': [('', '315')], 'Cl': [('', '270 331 319 335 315 400')], 'K': [('', '260 314 EUH014')], 'Ca': [('', '261')],
 'Co': [('', '350 341 360F 334 317 413')], 'Ni': [('', '351 372 317'), ('poudre', '351 372 317 412')], 'Cu': [('poudre', '400 410')], 'Zn': [('poudre', '260 250 400 410'), ('stabilisee', '400 410')],
 'As': [('', '331 301 400 410')], 'Se': [('', '331 301 373 413')], 'Br': [('', '330 314 400')], 'Zr': [('poudre', '260 250'), ('stabilisee', '251')],
 'Ag': [('', '361f 373'), ('poudre', '361f 373 400 410')], 'Cd': [('', '350 341 361fd 330 372 400 410')], 'Te': [('', '360Df 362')], 'I': [('', '332 312 400')],
 'Hg': [('', '360D 330 372 400 410')], 'Tl': [('', '330 300 373 413')], 'Pb': [('poudre', '360FD 362 400 410'), ('massif', '360FD 362 410')], 'U': [('', '330 300 373 413')],
}
# Texte français et anglais des codes absents du fichier mhchem ou à compléter.

# https://en.wikipedia.org/wiki/Standard_electrode_potential_(data_page) — volts, à 25 °C, contre l'électrode standard à hydrogène.
REDOX = """Li Li+/Li -3.0401;Cs Cs+/Cs -3.026;Rb Rb+/Rb -2.98;K K+/K -2.931;Fr Fr+/Fr -2.9;Na Na+/Na -2.71;Ba Ba2+/Ba -2.912;Sr Sr2+/Sr -2.899;Ca Ca2+/Ca -2.868;Ra Ra2+/Ra -2.8
Eu Eu2+/Eu -2.812;Yb Yb2+/Yb -2.76;Yb Yb3+/Yb -2.19;Sm Sm2+/Sm -2.68;Sm Sm3+/Sm -2.304;Mg Mg2+/Mg -2.372;Be Be2+/Be -1.847;Y Y3+/Y -2.372;La La3+/La -2.379;Ce Ce3+/Ce -2.336;Pr Pr3+/Pr -2.353;Nd Nd3+/Nd -2.323
Gd Gd3+/Gd -2.279;Tb Tb3+/Tb -2.28;Dy Dy3+/Dy -2.295;Ho Ho3+/Ho -2.33;Er Er3+/Er -2.331;Tm Tm3+/Tm -2.319;Lu Lu3+/Lu -2.28;Sc Sc3+/Sc -2.077;Ac Ac3+/Ac -2.2;Al Al3+/Al -1.662;Ga Ga3+/Ga -0.549;Ga Ga+/Ga -0.2
In In3+/In -0.34;In In+/In -0.126;Tl Tl3+/Tl 0.741;Tl Tl+/Tl -0.34;Ti Ti2+/Ti -1.63;Ti Ti3+/Ti -1.37;Zr Zr4+/Zr -1.45;Th Th4+/Th -1.899;U U3+/U -1.798;Np Np3+/Np -1.856;Pu Pu3+/Pu -2.031;Am Am2+/Am -1.9;Cm Cm3+/Cm -2.04
Cr Cr2+/Cr -0.9;Cr Cr3+/Cr -0.74;V V2+/V -1.13;Nb Nb3+/Nb -1.099;Ta Ta3+/Ta -0.6;Mn Mn2+/Mn -1.185;Fe Fe2+/Fe -0.44;Fe Fe3+/Fe -0.04;Co Co2+/Co -0.28;Ni Ni2+/Ni -0.257;Ru Ru2+/Ru 0.455;Pd Pd2+/Pd 0.915;Pt Pt2+/Pt 1.188
Au Au+/Au 1.83;Au Au3+/Au 1.52;Ag Ag+/Ag 0.7996;Cu Cu+/Cu 0.52;Cu Cu2+/Cu 0.337;Hg Hg2^2+/Hg 0.7973;Hg Hg2+/Hg 0.85;Zn Zn2+/Zn -0.7618;Cd Cd2+/Cd -0.4;Sn Sn2+/Sn -0.13;Pb Pb2+/Pb -0.126;Bi Bi3+/Bi 0.308;Ge Ge4+/Ge 0.12;Re Re3+/Re 0.5
H H+/H2 0;F F2/F- 2.87;Cl Cl2/Cl- 1.36;Br Br2/Br- 1.066;I I2/I- 0.54;At At/At- 0.3;O O2/H2O 1.229;S S/H2S 0.144;Se Se/H2Se -0.11;Te Te/Te2- -1.143;N N2/NH4+ 0.27;P P/PH3 -0.063;As H3AsO3/As 0.24;Sb SbO+/Sb 0.2;Si SiO2/Si -0.909;C C/CH4 0.13;B B(OH)3/B -0.89"""

# https://en.wikipedia.org/wiki/Oxidation_state — tous les états connus (l'état 0, celui du corps simple, est ajouté partout).
OX = """H -1 1;He;Li -1 1;Be -2 1 2;B -5 -1 1 2 3;C -4 -3 -2 -1 1 2 3 4;N -3 -2 -1 1 2 3 4 5;O -2 -1 1 2;F -1;Ne;Na -1 1;Mg 1 2;Al -2 -1 1 2 3;Si -4 -3 -2 -1 1 2 3 4;P -3 -2 -1 1 2 3 4 5;S -2 -1 1 2 3 4 5 6;Cl -1 1 2 3 4 5 6 7;Ar;K -1 1;Ca 1 2
Sc 1 2 3;Ti -2 -1 1 2 3 4;V -3 -1 1 2 3 4 5;Cr -4 -2 -1 1 2 3 4 5 6;Mn -3 -2 -1 1 2 3 4 5 6 7;Fe -2 -1 1 2 3 4 5 6 7;Co -3 -1 1 2 3 4 5;Ni -2 -1 1 2 3 4;Cu -2 -1 1 2 3 4;Zn -2 1 2;Ga -5 -4 -3 -2 -1 1 2 3;Ge -4 -3 -2 -1 1 2 3 4;As -3 -2 -1 1 2 3 4 5
Se -2 -1 1 2 3 4 5 6;Br -1 1 2 3 4 5 7;Kr 2;Rb -1 1;Sr 1 2;Y 1 2 3;Zr -2 1 2 3 4;Nb -3 -1 1 2 3 4 5;Mo -4 -2 -1 1 2 3 4 5 6;Tc -1 1 2 3 4 5 6 7;Ru -2 -1 1 2 3 4 5 6 7 8;Rh -3 -1 1 2 3 4 5 6 7;Pd 1 2 3 4 5;Ag -2 -1 1 2 3;Cd -2 1 2
In -5 -2 -1 1 2 3;Sn -4 -3 -2 -1 1 2 3 4;Sb -3 -2 -1 1 2 3 4 5;Te -2 -1 1 2 3 4 5 6;I -1 1 2 3 4 5 6 7;Xe 2 4 6 8;Cs -1 1;Ba 1 2;La 1 2 3;Ce 2 3 4;Pr 1 2 3 4 5;Nd 2 3 4;Pm 2 3;Sm 1 2 3;Eu 2 3;Gd 1 2 3;Tb 1 2 3 4;Dy 2 3 4;Ho 2 3;Er 2 3;Tm 1 2 3;Yb 1 2 3;Lu 2 3
Hf -2 1 2 3 4;Ta -3 -1 1 2 3 4 5;W -4 -2 -1 1 2 3 4 5 6;Re -3 -1 1 2 3 4 5 6 7;Os -2 -1 1 2 3 4 5 6 7 8;Ir -3 -2 -1 1 2 3 4 5 6 7 8 9;Pt -3 -2 -1 1 2 3 4 5 6;Au -3 -2 -1 1 2 3 5;Hg -2 1 2;Tl -5 -2 -1 1 2 3;Pb -4 -2 -1 1 2 3 4;Bi -3 -2 -1 1 2 3 4 5;Po -2 2 4 5 6;At -1 1 3 5 7;Rn 2 6
Fr 1;Ra 2;Ac 2 3;Th -1 1 2 3 4;Pa 2 3 4 5;U -1 1 2 3 4 5 6;Np 2 3 4 5 6 7;Pu 2 3 4 5 6 7 8;Am 2 3 4 5 6 7;Cm 2 3 4 5 6;Bk 2 3 4 5;Cf 2 3 4 5;Es 2 3 4;Fm 2 3;Md 2 3;No 2 3;Lr 3;Rf 3 4;Db 3 4 5;Sg 3 4 5 6;Bh 3 4 5 7;Hs 3 4 6 8;Mt 1 3 6;Ds 2 4 6;Rg -1 3 5;Cn 2 4;Nh;Fl;Mc 1 3;Lv -2 2 4;Ts -1 1 3 5;Og -1 1 2 4 6"""
# États courants (pymatgen « Common oxidation states », relus : carbone et azote ramenés aux états de cours, cuivre, sodium… ; superlourds : fiches Wikipédia).
COURANTS = """H -1 1;Li 1;Be 2;B 3;C -4 2 4;N -3 3 5;O -2;F -1;Na 1;Mg 2;Al 3;Si -4 4;P -3 3 5;S -2 2 4 6;Cl -1 1 3 5 7;K 1;Ca 2;Sc 3;Ti 3 4;V 3 4 5;Cr 3 6;Mn 2 4 7;Fe 2 3;Co 2 3;Ni 2;Cu 1 2;Zn 2;Ga 3;Ge -4 2 4;As -3 3 5;Se -2 2 4 6;Br -1 1 3 5;Kr 2;Rb 1;Sr 2;Y 3;Zr 4;Nb 5;Mo 4 6;Tc 4 7
Ru 3 4;Rh 3;Pd 2 4;Ag 1;Cd 2;In 3;Sn 2 4;Sb -3 3 5;Te -2 2 4 6;I -1 1 3 5 7;Xe 2 4 6;Cs 1;Ba 2;La 3;Ce 3 4;Pr 3;Nd 3;Pm 3;Sm 3;Eu 2 3;Gd 3;Tb 3;Dy 3;Ho 3;Er 3;Tm 3;Yb 3;Lu 3;Hf 4;Ta 5;W 4 6;Re 4 7;Os 4;Ir 3 4;Pt 2 4;Au 1 3;Hg 1 2;Tl 1 3;Pb 2 4;Bi 3;Po -2 2 4;At -1 1;Rn 2;Fr 1;Ra 2;Ac 3;Th 4;Pa 5;U 4 6;Np 5;Pu 4;Am 3;Cm 3;Bk 3;Cf 3;Es 3;Fm 3;Md 3;No 2;Lr 3
Rf 4;Db 5;Sg 6;Bh 7;Hs 8;Cn 2"""

# Type magnétique à température ambiante : periodictable.com (Wolfram ElementData), complété par les fiches Wikipédia (Fr ; étain blanc paramagnétique).
DIA = 'H He Be B C N Ne Si P S Cl Ar Cu Zn Ga Ge As Se Br Kr Ag Cd In Sb Te I Xe Au Hg Tl Pb Bi F Po Rn'.split()
PARA = 'Li O Na Mg Al K Ca Sc Ti V Mn Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Sn Cs Ba La Ce Pr Nd Pm Sm Eu Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Fr Ra Th Pa U Np Pu Am Cm'.split()
# Températures d'ordre, en kelvins : Curie (ferromagnétisme) — Wikipedia « Curie temperature » ; Néel — tableau Sigma-Aldrich pour les lanthanides, Cr et Mn : CRC Handbook.
CURIE = {'Fe': 1043, 'Co': 1400, 'Ni': 627, 'Gd': 293, 'Tb': 219, 'Dy': 88, 'Ho': 20, 'Er': 20, 'Tm': 25}
NEEL = {'Cr': 311, 'Mn': 95, 'Ce': 12.5, 'Nd': 19, 'Eu': 90, 'Tb': 229, 'Dy': 179, 'Ho': 131, 'Er': 84, 'Tm': 56}

# https://en.wikipedia.org/wiki/List_of_superconductors — K, à pression ambiante ; Be et Am : CRC, repris par pymatgen.
SUPRA = dict(Al=1.20, Bi=5.3e-4, Cd=0.52, Ga=1.083, Hf=0.165, Hg=4.15, In=3.4, Ir=0.14, La=4.9, Li=4e-4, Mo=0.92, Nb=9.26, Os=0.65, Pa=1.4, Pb=7.19, Re=2.4, Rh=3.25e-4, Ru=0.49, Sn=3.72, Ta=4.48, Tc=7.8, Th=1.37, Ti=0.39, Tl=2.39, U=0.68, V=5.03, W=0.015, Zn=0.855, Zr=0.55, Be=0.026, Am=0.6)

# https://en.wikipedia.org/wiki/Composition_of_the_human_body — fraction massique ; essentiel : o(ui), n(on), ?.
CORPS = """O .65 o;C .18 o;H .10 o;N .025 o;Ca .013 o;P 6e-3 o;K 1.75e-3 o;S 2.5e-3 o;Na 1.5e-3 o;Cl 1.5e-3 o;Mg 5e-4 o;Fe 6e-5 o;F 3.7e-5 ?;Zn 3.2e-5 o;Si 2e-5 ?;Rb 4.6e-6 n;Sr 4.6e-6 n;Br 2.9e-6 ?;Pb 1.7e-6 n;Cu 1e-6 o;Al 8.7e-7 n;Cd 7.2e-7 n;Ce 5.7e-7 n;Ba 3.1e-7 n;Sn 2.4e-7 ?;I 1.6e-7 o;Ti 1.3e-7 n
B 6.9e-7 ?;Se 1.9e-7 o;Ni 1.4e-7 ?;Cr 2.4e-8 ?;Mn 1.7e-7 o;As 2.6e-7 ?;Li 3.1e-8 ?;Hg 1.9e-7 n;Cs 2.1e-8 n;Mo 1.3e-7 o;Co 2.1e-8 o;Sb 1.1e-7 n;Ag 1e-8 n;Zr 6e-9 n;Au 3e-9 n;V 2.6e-7 ?"""
# Air sec, fraction en volume (atmosphère standard).
AIR = dict(N=.78084, O=.20946, Ar=.00934, Ne=1.818e-5, He=5.24e-6, Kr=1.14e-6, H=5.3e-7, Xe=8.7e-8)
# https://en.wikipedia.org/wiki/Abundances_of_the_elements_(data_page), colonne Y2 (Anders et Grevesse) : atomes pour un atome de silicium, Système solaire.
SOLEIL = """2.79e4 2.72e3 5.71e-5 7.3e-7 2.12e-5 10.1 3.13 23.8 8.43e-4 3.44 5.74e-2 1.074 8.49e-2 1 1.04e-2 .515 5.24e-3 .101 3.77e-3 6.11e-2 3.42e-5 2.4e-3 2.93e-4 1.35e-2 9.55e-3 .9 2.25e-3 4.93e-2 5.22e-4 1.26e-3 3.78e-5 1.19e-4 6.56e-6 6.21e-5 1.18e-5 4.5e-5 7.09e-6 2.35e-5 4.64e-6 1.14e-5 6.98e-7 2.55e-6 0
1.86e-6 3.44e-7 1.39e-6 4.86e-7 1.61e-6 1.84e-7 3.82e-6 3.09e-7 4.81e-6 9e-7 4.7e-6 3.72e-7 4.49e-6 4.46e-7 1.136e-6 1.669e-7 8.279e-7 0 2.582e-7 9.73e-8 3.3e-7 6.03e-8 3.942e-7 8.89e-8 2.508e-7 3.78e-8 2.479e-7 3.67e-8 1.54e-7 2.07e-8 1.33e-7 5.17e-8 6.75e-7 6.61e-7 1.34e-6 1.87e-7 3.4e-7 1.84e-7 3.15e-6 1.44e-7 0 0 0 0 0 0 3.35e-8 0 9e-9"""

# Valeurs prédites ou estimées des éléments 100 à 118 : fiches Wikipédia. rho g/cm³, fusion et ébullition K, rayons pm, énergies d'ionisation kJ/mol, réseau, phase.
PREDIT = {
 'Fm': dict(rho=9.7, mp=1800, sys='cfc'), 'Md': dict(rho=10.3, mp=1100, sys='cfc'), 'No': dict(rho=9.9, mp=1100, sys='cfc'), 'Lr': dict(rho=14.4, mp=1900, sys='hc'),
 'Rf': dict(rho=17, mp=2400, bp=5800, sys='hc', rc=157, ra=150, ei=[580, 1390, 2300]), 'Db': dict(rho=21.6, sys='cc', rc=149, ra=139, ei=[665, 1547, 2378]), 'Sg': dict(rho=23.5, sys='cc', rc=143, ra=132, ei=[757, 1733, 2484]),
 'Bh': dict(rho=26.5, sys='hc', rc=141, ra=128, ei=[740, 1690, 2570]), 'Hs': dict(rho=28, sys='hc', rc=134, ra=126, ei=[730, 1760, 2830]), 'Mt': dict(rho=27.5, sys='cfc', rc=129, ra=128, ei=[800, 1820, 2900]),
 'Ds': dict(rho=26.5, sys='cc', rc=128, ra=132, ei=[960, 1890, 3030]), 'Rg': dict(rho=23, sys='cc', rc=121, ra=114, ei=[1020, 2070, 3080]), 'Cn': dict(rho=14, mp=283, bp=340, sys='hc', rc=122, ra=147, ei=[1155, 2170, 3160], phase='l'),
 'Nh': dict(rho=16, mp=700, bp=1430, sys='hc', rc=176, ra=170, ei=[704.9, 2240, 3020]), 'Fl': dict(rho=11.4, mp=284, rc=174, ra=180, ei=[832.2, 1600, 3370], phase='l'), 'Mc': dict(rho=13.5, mp=670, bp=1400, rc=157, ra=187, ei=[538.3, 1760, 2650]),
 'Lv': dict(rho=12.9, mp=709, bp=1085, rc=164, ra=183, ei=[663.9, 1330, 2850]), 'Ts': dict(rho=7.2, mp=723, bp=883, rc=156.5, ra=138, ei=[742.9, 1435.4, 2161.9]), 'Og': dict(rho=7.2, mp=325, bp=450, sys='cfc', rc=157, ra=152, ei=[860, 1560]),
 'Fr': dict(rho=2.458, sys='cc'), 'At': dict(rho=8.93, sys='cfc'), 'Rn': dict(sys='cfc'),
}
# Isotope connu le plus stable des superlourds, demi-vie en secondes : fiches Wikipédia (mesures postérieures à NUBASE2020).
SUPERLOURDS = dict(Rf=(267, 2880), Db=(268, 57600), Sg=(269, 780), Bh=(270, 144), Hs=(271, 46), Mt=(278, 4.5), Ds=(281, 14), Rg=(282, 100), Cn=(285, 28), Nh=(286, 9.5), Fl=(289, 1.9), Mc=(290, .65), Lv=(293, .057), Ts=(294, .051), Og=(294, .0007))

# Corrections de la base mendeleev, justifiées une à une.
FUSION = dict(H=.12, C=None, N=.72, O=.44, F=.51, P=.66, S=1.72, Cl=6.40, Br=10.57, I=15.52)  # kJ/mol du corps simple (H₂, N₂…) ; P et S : par mole d'atomes. CRC Handbook.
VAPO = dict(K=76.9, N=5.57, O=6.82, Ru=591.6, As=None, C=None, P=12.4, S=None)  # la base donne 2,33 pour K : décalage de colonne.
DENSITE = dict(K=.862, Am=13.67, Tc=11.4, Ra=5.5)  # contrôlées par la maille cristalline (test automatique)
GAZ = 'H He N O F Ne Cl Ar Kr Xe Rn'.split()
