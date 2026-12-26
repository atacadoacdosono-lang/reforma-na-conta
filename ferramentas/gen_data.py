import sqlite3, json, sys, re
db, classjson, out = sys.argv[1], sys.argv[2], sys.argv[3]
c = sqlite3.connect(f'file:{db}?mode=ro', uri=True)
q = lambda s, *a: c.execute(s, a).fetchall()
hoje = '2027-01-01'
viv = "(%s_INICIO_VIGENCIA <= '{d}' and (%s_FIM_VIGENCIA is null or %s_FIM_VIGENCIA >= '{d}'))"
def vig(p): return (viv % (p, p, p)).format(d=hoje)
ncm_all = dict(q(f"select NCM_CD, NCM_DESCRICAO from NCM where {vig('NCM')}"))
def limpa(t): return re.sub(r'^[-\s]+', '', t or '').strip().rstrip('.')
def caminho(cod):
    partes = []
    for n in (4, 5, 6, 7):
        p = cod[:n]
        if p in ncm_all and limpa(ncm_all[p]) and (not partes or limpa(ncm_all[p]) != partes[-1]): partes.append(limpa(ncm_all[p]))
    folha = limpa(ncm_all[cod])
    if not partes or folha != partes[-1]: partes.append(folha)
    return " > ".join(partes)
itens = [["p", a, caminho(a)] for a in ncm_all if len(a) == 8]
itens += [["s", a, b] for a, b in q(f"select NBS_CD, NBS_DESCRICAO from NBS where length(NBS_CD)=9 and {vig('NBS')}")]
# classificações CBS/IBS (da API), apenas as de alíquota padrão ou com redução, usadas em NF-e ou NFS-e
cl = json.load(open(classjson))
trat = {}
for x in cl:
    dfes = {t['tipo'] for t in x.get('tiposDfeClassificacao', [])}
    if not dfes & {55, 65, 91}: continue
    cst = x['codigo'][:3]
    trat[x['codigo']] = {"cst": cst, "d": x['descricao'], "t": x.get('descricaoTratamentoTributario', ''),
        "rc": x.get('percentualReducaoCbs', 0), "ru": x.get('percentualReducaoIbsUf', 0), "rm": x.get('percentualReducaoIbsMun', 0),
        "nom": x.get('nomenclatura', ''), "nfse": 91 in dfes, "nfe": bool(dfes & {55, 65})}
# NCM/NBS -> classificações
apl = {}
for cod, cltr in q(f"""select a.NCMA_NCM_CD, t.CLTR_CD from NCM_APLICAVEL a join CLASSIFICACAO_TRIBUTARIA t on t.CLTR_ID=a.NCMA_CLTR_ID where {vig('a.NCMA')}"""):
    if cltr in trat: apl.setdefault(cod, set()).add(cltr)
for cod, cltr in q(f"""select a.NBSA_NBS_CD, t.CLTR_CD from NBS_APLICAVEL a join CLASSIFICACAO_TRIBUTARIA t on t.CLTR_ID=a.NBSA_CLTR_ID where {vig('a.NBSA')}"""):
    if cltr in trat: apl.setdefault(cod, set()).add(cltr)
excl = {}
for cod, pref in q(f"""select e.ENCM_NCM_CD, a.NCMA_NCM_CD from EXCECAO_NCM_APLICAVEL e join NCM_APLICAVEL a on a.NCMA_ID=e.ENCM_NCMA_ID where {vig('e.ENCM')}"""):
    excl.setdefault(cod, []).append(pref)
apl = {k: sorted(v) for k, v in apl.items()}
ufs = [[a, b, n] for a, b, n in q("select UF_CD, UF_SIGLA, UF_NOME from UF order by UF_SIGLA")]
mun = {}
for cd, uf, nome in q(f"select MUNI_CD, MUNI_UF_CD, MUNI_NOME from MUNICIPIO where {vig('MUNI')} order by MUNI_NOME"):
    mun.setdefault(str(uf), []).append([cd, nome])
versao = q("select VRBD_VERSAO_BASE_DADO, VRBD_DATA from VERSAO_BASE_DADO order by VRBD_ID desc limit 1")[0]
for name, obj in [("itens", itens), ("tratamentos", trat), ("aplicaveis", {"apl": apl, "excl": excl}), ("ufs", ufs), ("municipios", mun), ("versao", {"versaoDb": versao[0], "dataDb": versao[1]})]:
    json.dump(obj, open(f"{out}/{name}.json", "w"), ensure_ascii=False, separators=(",", ":"))
print(len(itens), len(trat), len(apl), len(excl), versao)
