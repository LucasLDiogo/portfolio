"""Build: injeta mapa e QR, gera PDF do currículo e imagem OG."""
import json, re, asyncio, sys, os
HERE=os.path.dirname(os.path.abspath(__file__))
from playwright.async_api import async_playwright
SITE=os.path.dirname(HERE)
def inject():
    d=json.load(open(HERE+'/br_svg.json'))
    a=open(f'{SITE}/apresentacao.html',encoding='utf8').read()
    if '<!--BRMAP-->' in a:
        paths=''.join(f'<path class="uf" data-uf="{uf}" d="{dd}"/>' for uf,dd in d['paths'])
        a=a.replace('<!--BRMAP-->',paths); open(f'{SITE}/apresentacao.html','w',encoding='utf8').write(a); print('mapa injetado')
    c=open(f'{SITE}/curriculo.html',encoding='utf8').read()
    if '<!--QR-->' in c:
        q=open(HERE+'/qr.svg').read()
        q=re.sub(r'<\?xml[^>]*>','',q); q=re.sub(r'width="[^"]+" height="[^"]+"','',q,count=1).replace('<path ','<path fill="#0b1220" ',1)
        c=c.replace('<!--QR-->',q); open(f'{SITE}/curriculo.html','w',encoding='utf8').write(c); print('QR injetado')
async def pdf(base):
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        pg=await b.new_page()
        await pg.goto(base+'/curriculo',wait_until='networkidle'); await pg.evaluate('document.fonts.ready')
        await pg.pdf(path=f'{SITE}/curriculo-lucas-diogo-rtt.pdf',format='A4',print_background=True,margin={'top':'0','bottom':'0','left':'0','right':'0'},prefer_css_page_size=True)
        pg2=await b.new_page(viewport={'width':1200,'height':630},device_scale_factor=1)
        await pg2.emulate_media(reduced_motion='reduce')
        await pg2.goto(base+'/',wait_until='networkidle'); await pg2.wait_for_timeout(800)
        await pg2.add_style_tag(content='.nav,.scroll-hint{display:none!important}.hero{min-height:630px;padding:40px 0}')
        await pg2.wait_for_timeout(300)
        await pg2.screenshot(path=f'{SITE}/assets/og-rtt.jpg',type='jpeg',quality=82)
        await b.close(); print('PDF e OG gerados')
inject()
if len(sys.argv)>1: asyncio.run(pdf(sys.argv[1]))
