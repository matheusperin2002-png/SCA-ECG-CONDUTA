"""Recorta a foto da capa. Foto: Lago Municipal de Laranjeiras do Sul, SamirNosteb, Wikimedia Commons, 28/01/2012, CC BY-SA 3.0.
O resultado (capa/lago.jpg) e uma adaptacao, na mesma licenca. Uso: python3 capa/faz.py original.jpg"""
import sys, os
from PIL import Image, ImageFilter, ImageEnhance
D = os.path.dirname(os.path.abspath(__file__))
im = Image.open(sys.argv[1]).convert('RGB').crop((605, 4, 1901, 1006))
ceu = im.filter(ImageFilter.GaussianBlur(2.2)); m = Image.linear_gradient('L').resize(im.size)  # tira o granulado so do ceu
m = m.point(lambda v: 255 if v < 118 else max(0, 255 - (v - 118) * 14)); im = Image.composite(ceu, im, m)
im = ImageEnhance.Color(im).enhance(1.06); im.save(os.path.join(D, 'lago.jpg'), quality=74, optimize=True, progressive=True, subsampling=2); print(im.size, os.path.getsize(os.path.join(D, 'lago.jpg')))
