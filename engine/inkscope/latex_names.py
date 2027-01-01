"""Names that a linked number cannot have, because LaTeX or a common package already uses them."""
from collections.abc import Collection

from .paper_records import LINK_NAME

TAKEN = frozenset("""
addcontentsline addtocounter addtolength aleph alph alpha amalg and angle appendix approx arabic arccos arcsin arctan arg arraycolsep arraystretch arrow ast asymp author autoref
bar baselinestretch batchmode begin beta bezier bf bfseries bibitem bibliography bibliographystyle big bigcap bigcup bigl bigr bigskip bmod boldmath boldsymbol book bot bottomrule bowtie box boxed breve bullet
cal cap caption captionof cases cdot cdots center centering centerline cfrac chapter char check chi choose circ cite citep citet citeyear clearpage cline cmidrule color colon columnbreak columncolor columnsep columnwidth cong contentsline coprod copyright cos cosh cot coth csc csname cup cref
dag dagger dashv date day ddag ddot ddots def deg degree delta det dfrac diamond dim displaystyle div documentclass dot doteq dots doublespacing downarrow
edef else em emph empty emptyset end endcsname endgroup endinput enlargethispage enspace ensuremath epsilon eqref equal equation equiv errorstopmode eta evensidemargin exists exp expandafter
family fbox fboxrule fboxsep fi figure figurename file fill flat flushbottom flushleft flushright fnsymbol font fontfamily fontseries fontshape fontsize footnote footnotemark footnotesize footnotetext footskip forall foreach frac frame framebox frown
gamma gcd gdef ge geometry geq gets gg glossary graphicspath group
halign hat hbar hbox headheight headsep hfill hline hom hoffset hrule hrulefill hskip hspace hss huge hyperlink hyperref hypersetup hypertarget hyphenation
if ifcase ifnum ifx ignorespaces im imath in include includegraphics includeonly indent index inf infty input insert int intertext iota it item itemize itemsep itshape
jmath jobname join kappa ker kern kill
label labelsep labelwidth lambda land langle large lastpage lbrace lceil ldots le leaders left leftarrow leftmargin leftrightarrow leq let lfloor lg lgroup lim liminf limits limsup line linebreak linespread linethickness linewidth list listoffigures listoftables ll lmoustache ln loading log long longleftarrow longrightarrow looseness lor lower lowercase
makeatletter makeatother makebox makeindex maketitle mapsto marginpar marginparsep marginparwidth mark markboth markright math mathbb mathbf mathbin mathcal mathfrak mathit mathop mathrel mathring mathrm mathsf mathstrut mathtt max mbox mdseries medskip mho mid midrule min minipage mod month mp mu multicolumn multimap multiput multirow
nabla natural ne nearrow neg neq newcommand newcounter newenvironment newfont newlength newline newpage newsavebox newtheorem ng ni noalign nobreak nocite noindent nolinebreak nonumber nopagebreak normal normalfont normalsize not notag note nu null num number numberwithin
oddsidemargin odot oe of oint omega ominus onecolumn oplus or oslash otimes outer output oval over overbrace overfullrule overline overset
page pagebreak pagecolor pagename pagenumbering pageref pagestyle par paragraph parallel parbox parindent parsep parskip part partial partname penalty perp phantom phi pi pm pmb pmod poptabs pounds pr prec preceq prime printbibliography printindex proclaim prod propto protect providecommand ps psi put
qbezier qed qquad quad qty
raggedbottom raggedleft raggedright raise raisebox rangle rceil re real ref refname refstepcounter relax renewcommand renewenvironment require resizebox restriction rfloor rho right rightarrow rightmargin rm rmfamily roman root rotatebox row rowcolor rule
savebox sb sbox sc scalebox scriptscriptstyle scriptsize scriptstyle scshape searrow sec section selectfont setcounter setlength setminus settowidth sf sffamily sharp shortstack si sigma sim simeq sin sinh skip sl sloppy slshape small smallskip smash smile so space sp special sqrt ss stackrel star step stepcounter stop stretch strut subfigure subparagraph subsection subset subseteq substack subsubsection succ succeq sum sup supset surd swarrow symbol
tabcolsep table tablename tableofcontents tabularnewline tag tan tanh tau tbinom tc text textasciitilde textbf textbullet textcolor textdegree textgreater textheight textit textless textmd textnormal textrm textsc textsf textsl textstyle textsubscript textsuperscript texttt textup textwidth tfrac th thanks the theequation thefigure thefootnote thepage thesection thetable theta thicklines thickspace thinlines thinspace thispagestyle tilde times tiny title titlepage to today top topmargin topskip toprule topsep triangle tt ttfamily twocolumn typein typeout
unboldmath underbar underbrace underline underset unit unitlength unskip uparrow uplus uppercase upshape upsilon url usebox usecounter usepackage
value varepsilon varphi varpi varrho varsigma vartheta vbox vdash vdots vec vee verb verse vert vfill vline voffset vphantom vrule vskip vspace vss vtop
wedge while widehat widetilde width wp wr write xi xdef xspace year zeta
AA AE AmS And Bar Bbb Big Box Cap Cup DH DJ Dot H Hat IJ IeC Im L Lsh NG O OE P Phi Pi Pr Psi Re Ref Rsh S SS TH TeX Vec Xi a aa ae b c cr d dh dj do dp ell eth fam ggg ht i iff ij j jot k l lhd lll lq
mag mit o pod r rhd rq t u v wd yen
between Gamma Delta Theta Lambda Sigma Upsilon Omega above abovedisplayshortskip abovedisplayskip abovewithdelims accent adjdemerits advance afterassignment aftergroup atop atopwithdelims badness
baselineskip belowdisplayshortskip belowdisplayskip binoppenalty botmark boxmaxdepth brokenpenalty catcode chardef cleaders closein closeout clubpenalty copy count countdef crcr deadcycles defaulthyphenchar
defaultskewchar delcode delimiter delimiterfactor delimitershortfall dimen dimendef discretionary displayindent displaylimits displaywidowpenalty displaywidth divide doublehyphendemerits dump
emergencystretch endlinechar errhelp errmessage errorcontextlines escapechar everycr everydisplay everyhbox everyjob everymath everypar everyvbox exhyphenpenalty finalhyphendemerits floatingpenalty
fontdimen fontname futurelet global globaldefs hangafter hangindent hbadness hfil hfilneg hfuzz holdinginserts hsize hyphenchar hyphenpenalty ifcat ifdim ifeof iffalse ifhbox ifhmode ifinner ifmmode ifodd
iftrue ifvbox ifvmode ifvoid immediate inputlineno insertpenalties interlinepenalty lastbox lastkern lastpenalty lastskip lccode leftskip leqno linepenalty lineskip lineskiplimit mathaccent mathchar
mathchardef mathchoice mathclose mathcode mathinner mathopen mathord mathpunct mathsurround maxdeadcycles maxdepth meaning medmuskip message mkern moveleft moveright mskip multiply muskip muskipdef
newlinechar noboundary noexpand nolimits nonscript nonstopmode nulldelimiterspace nullfont omit openin openout outputpenalty overwithdelims pagedepth pagefilllstretch pagefillstretch pagefilstretch pagegoal
pageshrink pagestretch pagetotal parfillskip parshape patterns pausing postdisplaypenalty predisplaypenalty predisplaysize pretolerance prevdepth prevgraf radical read relpenalty rightskip romannumeral
scriptfont scriptscriptfont scriptspace scrollmode setbox setlanguage sfcode shipout show showbox showboxbreadth showboxdepth showlists showthe skewchar skipdef spacefactor spaceskip span splitbotmark
splitfirstmark splitmaxdepth splittopskip string tabskip textfont thickmuskip thinmuskip time toks toksdef tolerance topmark tracingcommands tracinglostchars tracingmacros tracingonline tracingoutput
tracingpages tracingparagraphs tracingrestores tracingstats uccode uchyph unhbox unhcopy unkern unpenalty unvbox unvcopy vadjust valign vbadness vcenter vfil vfilneg vfuzz vsize vsplit widowpenalty xleaders
xspaceskip middle unless protected detokenize unexpanded numexpr dimexpr glueexpr muexpr marks scantokens readline interactionmode currentgrouplevel currentgrouptype fontcharht fontcharwd fontchardp
fontcharic gluestretch glueshrink lastnodetype pagediscards splitdiscards showtokens showgroups
""".split())


def problem_with_name(name: str, others: Collection[str], in_paper: Collection[str]) -> str:
    """A sentence, or nothing if the name is good. `others` are linked already, and `in_paper` are commands of the author."""
    if not LINK_NAME.fullmatch(name):
        return "Use only the letters A to Z. LaTeX does not allow numbers or spaces in a name."
    if name in TAKEN:
        return f"LaTeX already uses \\{name}. Choose another name."
    if name in others:
        return "Another linked number has this name."
    if name in in_paper:
        return f"Your paper already has its own command \\{name}. Choose another name."
    return ""


def free_name(name: str, taken: Collection[str]) -> str:
    """The same name, or with a letter at its end: “meanA”, “meanAB”, …"""
    ends = ("", *"BCDEFGHIJKLMNOPQRSTUVWXYZ")
    return next((free for more in ends for end in ends if (free := f"{name}{more}{end}") not in taken and free not in TAKEN), name)
