#!/usr/bin/env python3
# Faz cartas/exemplo.json: cartas FALSAS só para teste, no formato certo. Nunca entram no jogo final (o build recusa ids "tst-").
import json, random
random.seed(7)
C = {
 'pessoa': ['Zefa Pipoqueira','Tio do Barco','Vizinha Risonha','Mestre Cuca Falso','Goleiro Distraído','Princesa Tartaruga','Pirata Sonolento','Astronauta Caipira','Professor Pardal Azul','Dona Marmota','Violeiro Mudo','Carteiro Veloz'],
 'lugar': ['Ilha do Bolinho','Serra do Cochilo','Beco da Pamonha','Lagoa Quadrada','Morro do Sofá','Cidade Travesseiro','Porto Panqueca','Vale do Chinelo','Praia do Guardanapo','Castelo de Isopor','Mercado Invisível','Ponte do Soluço'],
 'coisa': ['Laranja Mecânica Falsa','Guarda-chuva Furado','Tamborim','Barbante','Colher Torta','Relógio Parado','Ventilador','Pantufa','Bolinha de Gude','Cadeado','Rede de Dormir','Champanhe'],
 'ano': ['1901','1913','1927','1934','1949','1955','1962','1977','1981','1996','2003','2011'],
 'digital': ['Figurinha Animada','Botão Curtir Falso','Senha Esquecida','Aba Aberta','Mapa Pixelado','Nuvem de Teste','Robô de Conversa','Pasta Perdida','Tela Azul Falsa','Filtro de Gato','Barra de Rolagem','Vídeo em Loop'],
}
FR = [1]*6 + [2]*8 + [3]*4
TX = {1:['Muita gente passa por mim sem reparar, e tudo bem.','Combino com tarde de domingo e conversa comprida.','Já apareci em histórias contadas na varanda.'],
      2:['Quem me conhece de perto costuma lembrar de um cheiro, de um som ou de uma cor muito particular.','Apareço em festas, mas quase nunca sou convidado de propósito.','Mudei bastante com o passar do tempo, e quem compara fotografias antigas leva um susto.'],
      3:['Se você juntar as pistas mais óbvias desta mesa e pensar no nome mais estranho possível, vai chegar em mim agora mesmo.','Meu nome tem duas partes e nenhuma delas engana.','Só sirvo para teste, e isso já diz quase tudo.']}
out = []
for cat, rs in C.items():
    for i, r in enumerate(rs, 1):
        id = f'tst-{cat[:3]}-{i:02d}'
        d = [[f'{TX[f][k%3]} Pista {k+1} de {cat}, letra {chr(65+k)}.' if len(TX[f][k%3]) < 90 else TX[f][k%3], f] for k, f in enumerate(FR)]
        random.shuffle(d)
        d[0][0] = 'Dica com <b>marca</b> & "aspas" para ver se a página escapa o texto.'
        out.append({'id': id, 'cat': cat, 'r': r, 'ac': [r.split(' ')[0] + ' de teste'] if cat != 'ano' else [], 'tema': 'teste', 'v': 1 if i % 4 == 0 else 0, 'dif': 1 + i % 3, 'd': d})
json.dump(out, open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), '..', 'cartas', 'exemplo.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(out), 'cartas falsas')
