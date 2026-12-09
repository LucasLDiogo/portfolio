# Regressão: a seção IA (pin) deve começar onde está de fato, mesmo após filtro e cliques no menu.
# Uso: python3 check_pin.py  (com serve.py rodando na porta 8787). Os dois números de cada linha devem ser iguais.
import asyncio
from playwright.async_api import async_playwright
async def m():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        pg=await b.new_page(viewport={'width':1455,'height':800})
        await pg.goto('http://127.0.0.1:8787/',wait_until='networkidle'); await pg.wait_for_timeout(1200)
        st=lambda: pg.evaluate("(()=>{const st=ScrollTrigger.getAll().find(t=>t.pin);const sp=st.pin.parentElement;return [Math.round(st.start),Math.round(sp.getBoundingClientRect().top+scrollY+st.pin.offsetHeight/2-innerHeight/2)]})()")
        await pg.click('.nav a[href="#vaga"]'); await pg.wait_for_timeout(1500)
        await pg.click('[data-f=custo]'); await pg.wait_for_timeout(300); await pg.click('.nav a[href="#simulador"]'); await pg.wait_for_timeout(1600)
        print('nav+filtro', await st())
        await pg.click('.nav a[href="#vaga"]'); await pg.wait_for_timeout(1500); await pg.click('[data-f=all]'); await pg.wait_for_timeout(1500)
        print('todas', await st())
        await b.close()
asyncio.run(m())
