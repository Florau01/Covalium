// SPDX-License-Identifier: GPL-3.0-only
// © 2026 Florentin RAUTU — https://github.com/Florau01/Covalium — termes additionnels : MENTIONS.md
/**
 * Groupes, solvants et réactifs du menu de Molécule. Une ligne : clé ; étiquette ; nom français|anglais ; SMILES ; formule brute.
 * Le SMILES d'un groupe commence par l'atome qui s'attache. La formule, écrite à la main, sert à vérifier le SMILES.
 */
export const GROUPS: Readonly<Record<string, string>> = {
  'Alkyles|Alkyl groups': `
Me;CH₃;méthyle|methyl;C;CH3
Et;Et;éthyle|ethyl;CC;C2H5
nPr;nPr;propyle|propyl;CCC;C3H7
iPr;iPr;isopropyle|isopropyl;C(C)C;C3H7
nBu;nBu;butyle|butyl;CCCC;C4H9
iBu;iBu;isobutyle|isobutyl;CC(C)C;C4H9
sBu;sBu;sec-butyle|sec-butyl;C(C)CC;C4H9
tBu;tBu;tert-butyle|tert-butyl;C(C)(C)C;C4H9
cPr;cPr;cyclopropyle|cyclopropyl;C1CC1;C3H5
cPent;cPent;cyclopentyle|cyclopentyl;C1CCCC1;C5H9
Cy;Cy;cyclohexyle|cyclohexyl;C1CCCCC1;C6H11`,
  'Insaturés et aryles|Unsaturated and aryl groups': `
Ph;Ph;phényle|phenyl;c1ccccc1;C6H5
Bn;Bn;benzyle|benzyl;Cc1ccccc1;C7H7
vinyl;CH=CH₂;vinyle|vinyl;C=C;C2H3
allyl;allyl;allyle|allyl;CC=C;C3H5
ethynyl;C≡CH;éthynyle|ethynyl;C#C;C2H
propargyl;CH₂C≡CH;propargyle|propargyl;CC#C;C3H3
pTol;p-Tol;4-méthylphényle|4-methylphenyl;c1ccc(C)cc1;C7H7
PMP;PMP;4-méthoxyphényle|4-methoxyphenyl;c1ccc(OC)cc1;C7H7O
Mes;Mes;mésityle|mesityl;c1c(C)cc(C)cc1C;C9H11
Py;2-Py;pyridin-2-yle|pyridin-2-yl;c1ccccn1;C5H4N
furyl;2-furyl;furan-2-yle|furan-2-yl;c1ccco1;C4H3O
thienyl;2-thiényl|2-thienyl;thiophén-2-yle|thiophen-2-yl;c1cccs1;C4H3S`,
  'Oxygène|Oxygen': `
OH;OH;hydroxyle|hydroxyl;O;HO
CH2OH;CH₂OH;hydroxyméthyle|hydroxymethyl;CO;CH3O
OMe;OMe;méthoxy|methoxy;OC;CH3O
OEt;OEt;éthoxy|ethoxy;OCC;C2H5O
OiPr;OiPr;isopropoxy|isopropoxy;OC(C)C;C3H7O
OtBu;OtBu;tert-butoxy|tert-butoxy;OC(C)(C)C;C4H9O
OPh;OPh;phénoxy|phenoxy;Oc1ccccc1;C6H5O
OAc;OAc;acétate|acetate;OC(C)=O;C2H3O2
CHO;CHO;aldéhyde|aldehyde;C=O;CHO
Ac;COCH₃;acétyle|acetyl;C(C)=O;C2H3O
Bz;Bz;benzoyle|benzoyl;C(=O)c1ccccc1;C7H5O
COOH;COOH;acide carboxylique|carboxylic acid;C(O)=O;CHO2
COOMe;CO₂Me;ester méthylique|methyl ester;C(=O)OC;C2H3O2
COOEt;CO₂Et;ester éthylique|ethyl ester;C(=O)OCC;C3H5O2
COCl;COCl;chlorure d’acide|acid chloride;C(Cl)=O;CClO`,
  'Azote|Nitrogen': `
NH2;NH₂;amino|amino;N;H2N
NHMe;NHMe;méthylamino|methylamino;NC;CH4N
NMe2;NMe₂;diméthylamino|dimethylamino;N(C)C;C2H6N
NEt2;NEt₂;diéthylamino|diethylamino;N(CC)CC;C4H10N
NHAc;NHAc;acétamido|acetamido;NC(C)=O;C2H4NO
CONH2;CONH₂;amide|amide;C(N)=O;CH2NO
CONMe2;CONMe₂;diméthylamide|dimethylamide;C(=O)N(C)C;C3H6NO
CN;CN;nitrile|nitrile;C#N;CN
NO2;NO₂;nitro|nitro;[N+](=O)[O-];NO2
N3;N₃;azoture|azide;N=[N+]=[N-];N3
NCO;NCO;isocyanate|isocyanate;N=C=O;CNO
pyrrolidinyl;pyrrolidinyl;pyrrolidin-1-yle|pyrrolidin-1-yl;N1CCCC1;C4H8N
piperidinyl;pipéridinyl|piperidinyl;pipéridin-1-yle|piperidin-1-yl;N1CCCCC1;C5H10N
morpholinyl;morpholinyl;morpholin-4-yle|morpholin-4-yl;N1CCOCC1;C4H8NO
imidazolyl;imidazolyl;imidazol-1-yle|imidazol-1-yl;n1ccnc1;C3H3N2`,
  'Halogènes, soufre, phosphore|Halogens, sulfur, phosphorus': `
CF3;CF₃;trifluorométhyle|trifluoromethyl;C(F)(F)F;CF3
CCl3;CCl₃;trichlorométhyle|trichloromethyl;C(Cl)(Cl)Cl;CCl3
SH;SH;thiol|thiol;S;HS
SMe;SMe;méthylsulfanyle|methylsulfanyl;SC;CH3S
SPh;SPh;phénylsulfanyle|phenylsulfanyl;Sc1ccccc1;C6H5S
SO3H;SO₃H;acide sulfonique|sulfonic acid;S(=O)(=O)O;HO3S
OMs;OMs;mésylate|mesylate;OS(C)(=O)=O;CH3O3S
OTs;OTs;tosylate|tosylate;OS(=O)(=O)c1ccc(C)cc1;C7H7O3S
OTf;OTf;triflate|triflate;OS(=O)(=O)C(F)(F)F;CF3O3S
PPh2;PPh₂;diphénylphosphino|diphenylphosphino;P(c1ccccc1)c1ccccc1;C12H10P
POEt2;P(O)(OEt)₂;phosphonate de diéthyle|diethyl phosphonate;P(=O)(OCC)OCC;C4H10O3P`,
  'Groupes protecteurs|Protecting groups': `
Boc;Boc;tert-butoxycarbonyle|tert-butoxycarbonyl;C(=O)OC(C)(C)C;C5H9O2
Cbz;Cbz;benzyloxycarbonyle|benzyloxycarbonyl;C(=O)OCc1ccccc1;C8H7O2
Fmoc;Fmoc;fluorénylméthoxycarbonyle|fluorenylmethoxycarbonyl;C(=O)OCC1c2ccccc2-c2ccccc12;C15H11O2
Ts;Ts;tosyle|tosyl;S(=O)(=O)c1ccc(C)cc1;C7H7O2S
TMS;TMS;triméthylsilyle|trimethylsilyl;[Si](C)(C)C;C3H9Si
TES;TES;triéthylsilyle|triethylsilyl;[Si](CC)(CC)CC;C6H15Si
TBS;TBS;tert-butyldiméthylsilyle|tert-butyldimethylsilyl;[Si](C)(C)C(C)(C)C;C6H15Si
TIPS;TIPS;triisopropylsilyle|triisopropylsilyl;[Si](C(C)C)(C(C)C)C(C)C;C9H21Si
TBDPS;TBDPS;tert-butyldiphénylsilyle|tert-butyldiphenylsilyl;[Si](c1ccccc1)(c1ccccc1)C(C)(C)C;C16H19Si
MOM;MOM;méthoxyméthyle|methoxymethyl;COC;C2H5O
THP;THP;tétrahydropyran-2-yle|tetrahydropyran-2-yl;C1CCCCO1;C5H9O
PMB;PMB;4-méthoxybenzyle|4-methoxybenzyl;Cc1ccc(OC)cc1;C8H9O
Tr;Tr;trityle|trityl;C(c1ccccc1)(c1ccccc1)c1ccccc1;C19H15
Piv;Piv;pivaloyle|pivaloyl;C(=O)C(C)(C)C;C5H9O`,
  'Métaux et bore|Metals and boron': `
MgBr;MgBr;bromomagnésien|bromomagnesium;[Mg]Br;BrMg
MgCl;MgCl;chloromagnésien|chloromagnesium;[Mg]Cl;ClMg
Li;Li;lithien|lithium;[Li];Li
ZnBr;ZnBr;bromozincique|bromozinc;[Zn]Br;BrZn
BOH2;B(OH)₂;acide boronique|boronic acid;B(O)O;BH2O2
Bpin;Bpin;boronate de pinacol|pinacol boronate;B1OC(C)(C)C(C)(C)O1;C6H12BO2
SnBu3;SnBu₃;tributylstannyle|tributylstannyl;[Sn](CCCC)(CCCC)CCCC;C12H27Sn`,
};

export const SPECIES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  solvents: {
    'Protiques|Protic': `
H2O;H₂O;eau|water;O;H2O
MeOH;MeOH;méthanol|methanol;CO;CH4O
EtOH;EtOH;éthanol|ethanol;CCO;C2H6O
iPrOH;iPrOH;propan-2-ol|propan-2-ol;CC(C)O;C3H8O
tBuOH;tBuOH;tert-butanol|tert-butanol;CC(C)(C)O;C4H10O
glycol;glycol;éthylène glycol|ethylene glycol;OCCO;C2H6O2
HCOOH;HCOOH;acide formique|formic acid;OC=O;CH2O2
AcOH;AcOH;acide acétique|acetic acid;CC(=O)O;C2H4O2
TFA;TFA;acide trifluoroacétique|trifluoroacetic acid;OC(=O)C(F)(F)F;C2HF3O2`,
    'Polaires aprotiques|Polar aprotic': `
acetone;acétone|acetone;propanone|propanone;CC(C)=O;C3H6O
MEK;MEK;butanone|butanone;CCC(C)=O;C4H8O
MeCN;MeCN;acétonitrile|acetonitrile;CC#N;C2H3N
DMF;DMF;diméthylformamide|dimethylformamide;CN(C)C=O;C3H7NO
DMAc;DMAc;diméthylacétamide|dimethylacetamide;CC(=O)N(C)C;C4H9NO
DMSO;DMSO;diméthylsulfoxyde|dimethyl sulfoxide;CS(C)=O;C2H6OS
NMP;NMP;N-méthylpyrrolidone|N-methylpyrrolidone;CN1CCCC1=O;C5H9NO
HMPA;HMPA;hexaméthylphosphoramide|hexamethylphosphoramide;CN(C)P(=O)(N(C)C)N(C)C;C6H18N3OP
MeNO2;MeNO₂;nitrométhane|nitromethane;C[N+](=O)[O-];CH3NO2
AcOEt;AcOEt;acétate d’éthyle|ethyl acetate;CCOC(C)=O;C4H8O2
pyridine;pyridine;pyridine|pyridine;c1ccncc1;C5H5N`,
    'Éthers|Ethers': `
THF;THF;tétrahydrofurane|tetrahydrofuran;C1CCOC1;C4H8O
MeTHF;2-MeTHF;2-méthyltétrahydrofurane|2-methyltetrahydrofuran;CC1CCCO1;C5H10O
Et2O;Et₂O;éther diéthylique|diethyl ether;CCOCC;C4H10O
MTBE;MTBE;méthyl tert-butyl éther|methyl tert-butyl ether;COC(C)(C)C;C5H12O
DME;DME;1,2-diméthoxyéthane|1,2-dimethoxyethane;COCCOC;C4H10O2
dioxane;dioxane;1,4-dioxane|1,4-dioxane;C1COCCO1;C4H8O2
diglyme;diglyme;éther diméthylique du diéthylène glycol|diethylene glycol dimethyl ether;COCCOCCOC;C6H14O3`,
    'Chlorés|Chlorinated': `
DCM;DCM;dichlorométhane|dichloromethane;ClCCl;CH2Cl2
CHCl3;CHCl₃;chloroforme|chloroform;ClC(Cl)Cl;CHCl3
CCl4;CCl₄;tétrachlorométhane|carbon tetrachloride;ClC(Cl)(Cl)Cl;CCl4
DCE;DCE;1,2-dichloroéthane|1,2-dichloroethane;ClCCCl;C2H4Cl2
PhCl;PhCl;chlorobenzène|chlorobenzene;Clc1ccccc1;C6H5Cl`,
    'Hydrocarbures et autres|Hydrocarbons and others': `
pentane;pentane;pentane|pentane;CCCCC;C5H12
hexane;hexane;hexane|hexane;CCCCCC;C6H14
heptane;heptane;heptane|heptane;CCCCCCC;C7H16
cyclohexane;cyclohexane;cyclohexane|cyclohexane;C1CCCCC1;C6H12
benzene;benzène|benzene;benzène|benzene;c1ccccc1;C6H6
toluene;toluène|toluene;méthylbenzène|methylbenzene;Cc1ccccc1;C7H8
xylene;o-xylène|o-xylene;1,2-diméthylbenzène|1,2-dimethylbenzene;Cc1ccccc1C;C8H10
CS2;CS₂;disulfure de carbone|carbon disulfide;S=C=S;CS2`,
  },
  reagents: {
    'Acides et acides de Lewis|Acids and Lewis acids': `
HCl;HCl;acide chlorhydrique|hydrochloric acid;Cl;ClH
H2SO4;H₂SO₄;acide sulfurique|sulfuric acid;OS(=O)(=O)O;H2O4S
HNO3;HNO₃;acide nitrique|nitric acid;O[N+](=O)[O-];HNO3
H3PO4;H₃PO₄;acide phosphorique|phosphoric acid;OP(=O)(O)O;H3O4P
TsOH;TsOH;acide para-toluènesulfonique|para-toluenesulfonic acid;Cc1ccc(cc1)S(=O)(=O)O;C7H8O3S
AlCl3;AlCl₃;chlorure d’aluminium|aluminium chloride;Cl[Al](Cl)Cl;AlCl3
BF3;BF₃·OEt₂;trifluorure de bore éthérate|boron trifluoride etherate;CC[O+](CC)[B-](F)(F)F;C4H10BF3O`,
    'Bases|Bases': `
NaOH;NaOH;hydroxyde de sodium|sodium hydroxide;[Na+].[OH-];HNaO
K2CO3;K₂CO₃;carbonate de potassium|potassium carbonate;[K+].[O-]C([O-])=O.[K+];CK2O3
tBuOK;tBuOK;tert-butylate de potassium|potassium tert-butoxide;[K+].CC(C)(C)[O-];C4H9KO
NaH;NaH;hydrure de sodium|sodium hydride;[Na+].[H-];HNa
LDA;LDA;diisopropylamidure de lithium|lithium diisopropylamide;[Li+].CC(C)[N-]C(C)C;C6H14LiN
nBuLi;nBuLi;butyllithium|butyllithium;CCCC[Li];C4H9Li
Et3N;Et₃N;triéthylamine|triethylamine;CCN(CC)CC;C6H15N
DIPEA;DIPEA;diisopropyléthylamine|diisopropylethylamine;CCN(C(C)C)C(C)C;C8H19N
DMAP;DMAP;4-diméthylaminopyridine|4-dimethylaminopyridine;CN(C)c1ccncc1;C7H10N2
DBU;DBU;1,8-diazabicyclo[5.4.0]undéc-7-ène|1,8-diazabicyclo[5.4.0]undec-7-ene;C1CCC2=NCCCN2CC1;C9H16N2
imidazole;imidazole;imidazole|imidazole;c1c[nH]cn1;C3H4N2`,
    'Réducteurs et oxydants|Reducing and oxidising agents': `
NaBH4;NaBH₄;borohydrure de sodium|sodium borohydride;[Na+].[BH4-];BH4Na
LiAlH4;LiAlH₄;aluminohydrure de lithium|lithium aluminium hydride;[Li+].[AlH4-];AlH4Li
DIBAL;DIBAL-H;hydrure de diisobutylaluminium|diisobutylaluminium hydride;CC(C)C[AlH]CC(C)C;C8H19Al
mCPBA;mCPBA;acide 3-chloroperbenzoïque|3-chloroperbenzoic acid;OOC(=O)c1cccc(Cl)c1;C7H5ClO3
H2O2;H₂O₂;peroxyde d’hydrogène|hydrogen peroxide;OO;H2O2
KMnO4;KMnO₄;permanganate de potassium|potassium permanganate;[K+].[O-][Mn](=O)(=O)=O;KMnO4
OsO4;OsO₄;tétroxyde d’osmium|osmium tetroxide;O=[Os](=O)(=O)=O;O4Os
DMP;DMP;périodinane de Dess-Martin|Dess-Martin periodinane;CC(=O)OI1(OC(C)=O)(OC(C)=O)OC(=O)c2ccccc12;C13H13IO8`,
    'Activation et halogénation|Activation and halogenation': `
SOCl2;SOCl₂;chlorure de thionyle|thionyl chloride;ClS(Cl)=O;Cl2OS
COCl2;(COCl)₂;chlorure d’oxalyle|oxalyl chloride;ClC(=O)C(Cl)=O;C2Cl2O2
PBr3;PBr₃;tribromure de phosphore|phosphorus tribromide;BrP(Br)Br;Br3P
POCl3;POCl₃;oxychlorure de phosphore|phosphoryl chloride;O=P(Cl)(Cl)Cl;Cl3OP
NBS;NBS;N-bromosuccinimide|N-bromosuccinimide;O=C1CCC(=O)N1Br;C4H4BrNO2
MsCl;MsCl;chlorure de mésyle|mesyl chloride;CS(=O)(=O)Cl;CH3ClO2S
TsCl;TsCl;chlorure de tosyle|tosyl chloride;Cc1ccc(cc1)S(=O)(=O)Cl;C7H7ClO2S
Tf2O;Tf₂O;anhydride triflique|triflic anhydride;FC(F)(F)S(=O)(=O)OS(=O)(=O)C(F)(F)F;C2F6O5S2
Ac2O;Ac₂O;anhydride acétique|acetic anhydride;CC(=O)OC(C)=O;C4H6O3
AcCl;AcCl;chlorure d’acétyle|acetyl chloride;CC(Cl)=O;C2H3ClO
Boc2O;Boc₂O;dicarbonate de di-tert-butyle|di-tert-butyl dicarbonate;CC(C)(C)OC(=O)OC(=O)OC(C)(C)C;C10H18O5
TMSCl;TMSCl;chlorure de triméthylsilyle|trimethylsilyl chloride;C[Si](C)(C)Cl;C3H9ClSi
DCC;DCC;dicyclohexylcarbodiimide|dicyclohexylcarbodiimide;C(=NC1CCCCC1)=NC1CCCCC1;C13H22N2`,
    'Nucléophiles et électrophiles|Nucleophiles and electrophiles': `
NH3;NH₃;ammoniac|ammonia;N;H3N
NaCN;NaCN;cyanure de sodium|sodium cyanide;[Na+].[C-]#N;CNNa
NaN3;NaN₃;azoture de sodium|sodium azide;[Na+].[N-]=[N+]=[N-];N3Na
MeI;MeI;iodométhane|iodomethane;CI;CH3I
MeMgBr;MeMgBr;bromure de méthylmagnésium|methylmagnesium bromide;C[Mg]Br;CH3BrMg
PhMgBr;PhMgBr;bromure de phénylmagnésium|phenylmagnesium bromide;Br[Mg]c1ccccc1;C6H5BrMg
PPh3;PPh₃;triphénylphosphine|triphenylphosphine;P(c1ccccc1)(c1ccccc1)c1ccccc1;C18H15P
DEAD;DEAD;azodicarboxylate de diéthyle|diethyl azodicarboxylate;CCOC(=O)N=NC(=O)OCC;C6H10N2O4
Br2;Br₂;dibrome|bromine;BrBr;Br2
I2;I₂;diiode|iodine;II;I2`,
  },
};
