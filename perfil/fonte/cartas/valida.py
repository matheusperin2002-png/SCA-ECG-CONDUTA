#!/usr/bin/env python3
# Valida um lote de cartas: formato, forças, tamanho, vazamento da resposta, repetição e lista proibida.
import json,sys,re,unicodedata,glob,os
D=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART={'o','a','os','as','um','uma','uns','umas','de','da','do','das','dos','e','the','em','no','na','nos','nas','ao','com','para','por','que','se'}
def norm(t):
    t=unicodedata.normalize('NFD',t.lower());t=''.join(c for c in t if unicodedata.category(c)!='Mn')
    return re.sub(r'\s+',' ',re.sub(r'[^a-z0-9 ]+',' ',t)).strip()
def chave(t): 
    p=[w for w in norm(t).split() if w not in ART]
    return ' '.join(p) or norm(t)
def sing(k): return ' '.join(re.sub(r's$','',w) if len(w)>3 else w for w in k.split())
_ev=D+'/levantamento/evitar.json'  # lista de respostas de jogos antigos; opcional, só dá aviso
evitar={sing(chave(x['r'])):x for x in json.load(open(_ev,encoding='utf-8'))} if os.path.exists(_ev) else {}
def valida(arqs):
    erros=[];avisos=[];resp={};cont=0
    for a in arqs:
        try: L=json.load(open(a,encoding='utf-8'))
        except Exception as e: erros.append(f'{a}: JSON invalido: {e}');continue
        ids=set()
        for c in L:
            cont+=1;i=c.get('id','?');E=lambda m:erros.append(f'{i} {c.get("r","?")}: {m}');W=lambda m:avisos.append(f'{i} {c.get("r","?")}: {m}')
            if i in ids:E('id repetido')
            ids.add(i)
            for k in('id','cat','r','ac','tema','v','dif','d'):
                if k not in c:E(f'falta {k}')
            if c.get('cat') not in('pessoa','lugar','coisa','ano','digital'):E('categoria')
            if c.get('v') not in(0,1):E('v')
            if c.get('dif') not in(1,2,3):E('dif')
            d=c.get('d',[])
            if len(d)!=18:E(f'{len(d)} dicas')
            f=[x[1] for x in d if isinstance(x,list) and len(x)==2]
            if len(f)!=len(d):E('dica fora do formato [texto,força]');continue
            n=[f.count(k) for k in(1,2,3)]
            if sum(n)!=len(f):E('força fora de 1 a 3')
            if not(5<=n[0]<=7 and 7<=n[1]<=9 and 3<=n[2]<=5):E(f'forças {n}')
            nomes=[c['r']]+list(c.get('ac',[]))
            for nm in nomes:
                k=sing(chave(nm))
                if k in evitar and '-q' not in sys.argv:W(f'"{nm}" já saiu em Perfil antigo ({evitar[k]["tipo"]}): as dicas têm de ser nossas')
            k=sing(chave(c['r']))
            if k in resp and resp[k]!=i:E(f'resposta repetida com {resp[k]}')
            resp[k]=i
            palavras={w for nm in nomes for w in norm(nm).split() if len(w)>=4 and w not in ART and not w.isdigit()}
            txt=[]
            for j,(t,_) in enumerate(d):
                nt=norm(t);txt.append(nt)
                if len(t)>120:E(f'dica {j+1} com {len(t)} letras')
                if len(t)<8:E(f'dica {j+1} curta demais')
                if '(' in t or '/' in t:W(f'dica {j+1} com parêntese ou barra: {t}')
                ws=nt.split()
                for p in palavras:
                    if p in ws or p+'s' in ws or (p.endswith('s') and p[:-1] in ws):E(f'dica {j+1} usa "{p}": {t}')
                    elif len(p)>=6 and any(w[:6]==p[:6] for w in ws if len(w)>=6):W(f'dica {j+1} palavra parecida com "{p}": {t}')
                if c.get('cat')=='ano' and str(c['r']) in t:E(f'dica {j+1} cita o ano')
                if re.search(r'\b(tambem|alem disso|como eu disse|dica anterior)\b',nt):W(f'dica {j+1} depende de outra? {t}')
                if re.search(r'\b(atual|atualmente|hoje em dia|recorde|o maior|a maior|ultimo|ultima)\b',nt):W(f'dica {j+1} pode envelhecer: {t}')
            if len(set(txt))!=len(txt):E('dica repetida')
            if not c.get('fontes') and c.get('dif')!=0:W('sem fontes')
    return cont,erros,avisos
if __name__=='__main__':
    arqs=[a for a in sys.argv[1:] if a!='-q'] or sorted(glob.glob(D+'/cartas/lote-*.json'))
    n,e,w=valida(arqs)
    for x in w:print('AVISO',x)
    for x in e:print('ERRO',x)
    print(f'{n} cartas, {len(e)} erros, {len(w)} avisos');sys.exit(1 if e else 0)
