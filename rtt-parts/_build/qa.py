import asyncio, sys
from playwright.async_api import async_playwright
BASE=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8787'
OUT='/home/claude/ref/qa'
async def main():
    import os; os.makedirs(OUT,exist_ok=True)
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
        errs=[]
        # desktop portfolio: rolar e capturar seções
        pg=await b.new_page(viewport={'width':1440,'height':900})
        pg.on('console',lambda m: errs.append(('index',m.type,m.text)) if m.type in('error','warning') else None)
        pg.on('pageerror',lambda e: errs.append(('index','pageerror',str(e))))
        pg.on('requestfailed',lambda r: errs.append(('index','reqfail',r.url)))
        await pg.goto(BASE+'/',wait_until='networkidle'); await pg.wait_for_timeout(2200)
        await pg.screenshot(path=f'{OUT}/d-hero.png')
        H=await pg.evaluate('document.documentElement.scrollHeight'); print('altura',H)
        for name,sel in [('rtt','#rtt'),('vaga','#vaga'),('ia','#ia'),('sim','#simulador'),('cases','#cases'),('prod','#produtos'),('deck','#apresentacao'),('plano','#plano'),('traj','#trajetoria'),('contato','#contato')]:
            y=await pg.evaluate(f"document.querySelector('{sel}').getBoundingClientRect().top+scrollY")
            # rola em passos para disparar ScrollTrigger
            cur=await pg.evaluate('scrollY')
            for yy in range(int(cur),int(y)+1,400): await pg.evaluate(f'scrollTo(0,{yy})'); await pg.wait_for_timeout(30)
            await pg.evaluate(f'scrollTo(0,{y})'); await pg.wait_for_timeout(1300)
            await pg.screenshot(path=f'{OUT}/d-{name}.png')
            if name=='ia':
                for k in range(1,4):
                    await pg.evaluate(f'scrollTo(0,{y}+{k*900})'); await pg.wait_for_timeout(1200); await pg.screenshot(path=f'{OUT}/d-ia{k}.png')
        # dialog
        await pg.evaluate('scrollTo(0,0)'); await pg.wait_for_timeout(500)
        await pg.click('.hero [data-open-deck]'); await pg.wait_for_timeout(3500)
        await pg.screenshot(path=f'{OUT}/d-dialog.png')
        # apresentação: todos os slides
        ap=await b.new_page(viewport={'width':1600,'height':900})
        ap.on('console',lambda m: errs.append(('apr',m.type,m.text)) if m.type in('error','warning') else None)
        ap.on('pageerror',lambda e: errs.append(('apr','pageerror',str(e))))
        await ap.goto(BASE+'/apresentacao',wait_until='networkidle'); await ap.wait_for_timeout(1800)
        for i in range(1,15):
            await ap.screenshot(path=f'{OUT}/s{i:02d}.png')
            await ap.keyboard.press('ArrowRight'); await ap.wait_for_timeout(2600 if i in (2,8) else 2000)
        # mobile
        mp=await b.new_page(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True)
        mp.on('pageerror',lambda e: errs.append(('mobile','pageerror',str(e))))
        await mp.goto(BASE+'/',wait_until='networkidle'); await mp.wait_for_timeout(2000)
        await mp.screenshot(path=f'{OUT}/m-hero.png')
        for name,sel in [('vaga','#vaga .req'),('ia','#ia .panel'),('sim','#simulador .res')]:
            y=await mp.evaluate(f"document.querySelector('{sel}').getBoundingClientRect().top+scrollY")
            for yy in range(0,int(y)+1,500): await mp.evaluate(f'scrollTo(0,{yy})'); await mp.wait_for_timeout(20)
            await mp.evaluate(f'scrollTo(0,{y}-60)'); await mp.wait_for_timeout(1300); await mp.screenshot(path=f'{OUT}/m-{name}.png')
        ov=await mp.evaluate('document.documentElement.scrollWidth'); print('mobile scrollWidth',ov)
        bad=await mp.evaluate('''[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.right>innerWidth+1&&!e.closest('.marquee,.hero,dialog')}).slice(0,12).map(e=>e.tagName+'.'+e.className+' '+Math.round(e.getBoundingClientRect().right))''')
        print('overflow:',bad)
        ds=await b.new_page(viewport={'width':1280,'height':900}); ds.on('pageerror',lambda e: errs.append(('ds','pageerror',str(e))))
        await ds.goto(BASE+'/design-system',wait_until='networkidle'); await ds.wait_for_timeout(1500); await ds.screenshot(path=f'{OUT}/ds.png',full_page=True)
        await b.close()
        print('ERROS:'); [print(' ',e) for e in errs]
asyncio.run(main())
