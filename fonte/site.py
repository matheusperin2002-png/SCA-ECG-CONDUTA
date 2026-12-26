import shutil,os,subprocess
S='/home/claude/site'; shutil.rmtree(S,ignore_errors=True); shutil.copytree('/home/claude/jogo2',S)
shutil.copy('/home/claude/rede.js',S); shutil.copy('/home/claude/mq/node_modules/mqtt/dist/mqtt.min.js',S)
h=open(S+'/index.html').read(); a='<script src="cartas.js"></script>'; assert h.count(a)==1
h=h.replace(a,'<script src="mqtt.min.js"></script>\n<script src="rede.js"></script>\n'+a)
m='<meta name="viewport"'; assert h.count(m)==1
B='https://raw.githack.com/matheusperin2002-png/SCA-ECG-CONDUTA/trunfo/'
h=h.replace(m,f'<meta property="og:title" content="Trunfo dos bruxos"><meta property="og:description" content="Jogo de trunfo com 66 bruxos. Cada um no próprio celular, com um código."><meta property="og:image" content="{B}capa.jpg"><meta property="og:type" content="website"><meta name="robots" content="noindex"><link rel="icon" href="icone.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="icone.png">\n'+m)
open(S+'/index.html','w').write(h)
shutil.copy('/home/claude/capa.jpg',S); shutil.copy('/home/claude/icone.png',S)
open(S+'/icone.svg','w').write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#10153a"/><path d="M32 8l5 17 19 7-19 7-5 17-5-17-19-7 19-7z" fill="#f9d65c"/></svg>')

# versao final: um arquivo so (menos coisa para falhar ao abrir), com as fotos num servidor rapido
import re
FOTOS='https://cdn.jsdelivr.net/gh/matheusperin2002-png/SCA-ECG-CONDUTA@94c9c87affd369a90e0fd8d0153a4818d0076316/'
RESERVA='https://raw.githubusercontent.com/matheusperin2002-png/SCA-ECG-CONDUTA/trunfo/'
F='/home/claude/final'; shutil.rmtree(F,ignore_errors=True); shutil.copytree(S,F); h=open(F+'/index.html').read()
def poe(m):
    t=open(F+'/'+m[1]).read(); assert '</script' not in t.lower() and '<script' not in t.lower() and '<!--' not in t,m[1]
    if m[1]=='jogo.js': assert t.count('fotos/${')==2; t=t.replace('fotos/${',FOTOS+'fotos/${')
    os.remove(F+'/'+m[1]); return '<script>'+t.strip()+'</script>'
h,n=re.subn(r'<script src="([\w.]+\.js)"></script>',poe,h); assert n==5,n
assert h.count('url(cenario.svg)')==2 and h.count('url(textura.jpg)')==1
h=h.replace('url(cenario.svg)',f'url({FOTOS}cenario.svg)').replace('url(textura.jpg)',f'url({FOTOS}textura.jpg)').replace('href="icone.',f'href="{FOTOS}icone.')
a='<script>'; i=h.index(a)
h=h[:i]+"<script>document.addEventListener('error',e=>{const i=e.target;if(i.tagName==='IMG'&&!i.dataset.r){i.dataset.r=1;i.src=i.src.replace(/^.*\\/fotos\\//,'"+RESERVA+"fotos/')}},true)</script>\n"+h[i:]
assert not re.search(r'(src|href)="(?!https?:|#)[^"$]',h),re.findall(r'(?:src|href)="(?!https?:|#)[^"$][^"]*',h)
open(F+'/index.html','w').write(h)
