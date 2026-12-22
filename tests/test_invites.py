"""Browser regression tests with a mocked Supabase API; no real writes."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from pathlib import Path
import json, os
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
UUID='5aaa95be-8680-41de-a72d-4023d750368d'
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*a,**kw): super().__init__(*a,directory=str(ROOT),**kw)
    def do_GET(self):
        if self.path.startswith('/convite-comunidade/c/'): self.path='/convite-comunidade/index.html'
        if self.path in ('/convite-comunidade/admin','/convite-comunidade/admin/'): self.path='/convite-comunidade/admin.html'
        super().do_GET()
    def log_message(self,*args): pass

server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}'
shared={}
main={'id':1,'inviter':'Guilherme Campara','button_url':'https://example.org/main','event_date':None,'event_time':None}
other={'id':2,'slug':UUID,'inviter':'Ana Clara','button_url':'https://example.org/ana','event_date':'2026-12-22','event_time':'19:00:00','public_slug':'ana-clara-terca'}
rows=[other.copy()]
def backend(route):
    req=route.request
    path=req.url.split('supabase.co')[1].split('?')[0]
    h={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS','access-control-allow-headers':'*','content-type':'application/json'}
    if req.method=='OPTIONS':
        route.fulfill(status=204,headers=h,body='');return
    if path.endswith('/community_invite_public_v2'):
        key=req.post_data_json['invite_key']
        if key=='slow': shared['pending']=route;return
        if key=='broken':
            route.fulfill(status=503,headers=h,body='{}');return
        if key is None: value=[main]
        else: value=[r for r in rows if key in [r['slug'],r.get('public_slug')]]
    elif path.endswith('/community_invite_by_slug'):
        value=[r for r in rows if r['slug']==req.post_data_json['invite_slug']]
    elif path.endswith('/auth/v1/token'): value={'access_token':'test'}
    elif path.endswith('/fx_is_admin'): value=True
    elif path.endswith('/community_invite_settings'):
        if req.method=='PATCH': main.update(req.post_data_json)
        value=[main]
    elif path.endswith('/community_invite_links'):
        if req.method=='POST':
            data=req.post_data_json
            rows.append({'id':len(rows)+2,'slug':'12345678-1234-1234-1234-123456789abc',**data})
            value=[rows[-1]]
        elif req.method=='PATCH':
            id=int(req.url.split('id=eq.')[1])
            record=next(r for r in rows if r['id']==id)
            record.update(req.post_data_json);value=[record]
        else: value=rows
    else: value=[]
    route.fulfill(status=200,headers=h,body=json.dumps(value))

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE'),headless=True,args=['--no-sandbox'])
    page=browser.new_page()
    page.route('https://arsdoxmbwtsjplkewyid.supabase.co/**',backend)
    page.goto(base+'/convite-comunidade/c/slow',wait_until='domcontentloaded')
    page.wait_for_function("document.querySelector('#hint').textContent.includes('Carregando')")
    assert page.locator('#inviter').text_content()==''
    assert not page.locator('#inviter-container').is_visible()
    assert page.locator('#seal').is_disabled()
    page.wait_for_timeout(300)
    assert 'pending' in shared
    shared['pending'].fulfill(status=200,headers={'access-control-allow-origin':'*','content-type':'application/json'},body=json.dumps([other]))
    page.locator('#inviter-container').wait_for(state='visible')
    assert page.locator('#inviter').text_content()=='Ana Clara'
    assert page.locator('#seal').is_enabled()
    assert page.locator('#form-link').get_attribute('href')=='https://example.org/ana'
    assert page.locator('#event-label').text_content()=='Encontro online · Terça-feira, 22/12/2026, às 19h'

    for route in ['/convite-comunidade/?convite='+UUID,'/convite-comunidade/c/ana-clara-terca']:
        page.goto(base+route)
        page.locator('#inviter-container').wait_for(state='visible')
        assert page.locator('#inviter').text_content()=='Ana Clara'
        assert page.locator('meta[property="og:title"]').get_attribute('content')=='Seu convite | +Novos da Mesa Club'
        assert page.locator('meta[property="og:image"]').get_attribute('content').endswith('/preview-convite.jpg')
    page.goto(base+'/convite-comunidade/')
    page.locator('#inviter-container').wait_for(state='visible')
    assert page.locator('#inviter').text_content()=='Guilherme Campara'
    for route,msg in [('/convite-comunidade/c/missing','Convite não encontrado.'),('/convite-comunidade/c/broken','Não foi possível carregar')]:
        page.goto(base+route)
        page.wait_for_function('(m)=>document.querySelector("#hint").textContent.includes(m)',arg=msg)
        assert page.locator('#seal').is_disabled()
        assert page.locator('#form-link').get_attribute('href') is None
        assert not page.locator('#inviter-container').is_visible()
    page.goto(base+'/convite-comunidade/admin')
    page.locator('[name=email]').fill('admin@example.org')
    page.locator('[name=password]').fill('test')
    page.locator('#login button').click()
    page.locator('#editor').wait_for(state='visible')
    page.locator('#new-invite').click()
    page.locator('[name=inviter]').fill('João da Silva')
    page.locator('[name=button_url]').fill('https://example.org/joao')
    page.locator('[name=event_date]').fill('2027-01-07')
    page.locator('[name=event_time]').fill('20:15')
    assert page.locator('[name=public_slug]').input_value()=='joao-da-silva-quinta'
    page.locator('#submit-invite').click()
    page.wait_for_function("document.querySelector('#status').textContent.includes('Convite criado')")
    url=page.locator('#share-url').input_value()
    assert url.endswith('/convite-comunidade/c/joao-da-silva-quinta')
    assert page.locator('[name=public_slug]').get_attribute('readonly') is not None
    assert len(rows)==2
    page.locator('[name=event_date]').fill('2027-01-12')
    page.locator('[name=event_time]').fill('18:45')
    page.locator('#submit-invite').click()
    page.wait_for_function("document.querySelector('#status').textContent.includes('Convite atualizado')")
    assert page.locator('#share-url').input_value()==url
    page.goto(url)
    page.locator('#inviter-container').wait_for(state='visible')
    assert page.locator('#inviter').text_content()=='João da Silva'
    assert page.locator('#event-label').text_content().endswith('Terça-feira, 12/01/2027, às 18h45')
    page.locator('#seal').click()
    page.locator('#invitation.opened').wait_for()
    assert page.locator('#form-link').get_attribute('href')=='https://example.org/joao'
    browser.close()
server.shutdown()
print('PASS: first frame, delayed render, legacy UUID/default, alias, metadata, invalid links, admin create/edit, open animation.')
