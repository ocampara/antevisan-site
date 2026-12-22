"""Browser regression tests with a mocked Supabase API; no real writes."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from pathlib import Path
import json, os, base64, time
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
shared={'refreshes':0,'logouts':0,'admin':True}
USER={'id':'12345678-1234-1234-1234-123456789abc','aud':'authenticated','role':'authenticated','email':'admin@example.org','app_metadata':{},'user_metadata':{},'created_at':'2026-01-01T00:00:00Z'}
def jwt():
    encode=lambda x:base64.urlsafe_b64encode(json.dumps(x).encode()).decode().rstrip('=')
    return encode({'alg':'HS256','typ':'JWT'})+'.'+encode({'sub':USER['id'],'exp':int(time.time())+3600,'aud':'authenticated','role':'authenticated'})+'.test'
def auth_session():
    return {'access_token':jwt(),'refresh_token':'fake-refresh-'+str(shared['refreshes']),'token_type':'bearer','expires_in':3600,'expires_at':int(time.time())+3600,'user':USER}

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
    elif path.endswith('/auth/v1/token'):
        if shared.get('hold_login'):
            shared['pending_login']=route;return
        if 'grant_type=refresh_token' in req.url: shared['refreshes']+=1
        value=auth_session()
    elif path.endswith('/auth/v1/user'): value=USER
    elif path.endswith('/auth/v1/logout'):
        assert 'scope=local' in req.url
        shared['logouts']+=1
        route.fulfill(status=204,headers=h,body='');return
    elif path.endswith('/fx_is_admin'): value=shared['admin']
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
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu'])
    page=browser.new_page(viewport={'width':1440,'height':1000})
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
        assert page.locator('link[rel=icon]').get_attribute('href')=='/convite-comunidade/favicon-selo-v2.png'
        assert page.locator('meta[property="og:title"]').get_attribute('content')=='Seu convite | +Novos da Mesa Club'
        assert page.locator('meta[property="og:image"]').get_attribute('content').endswith('/preview-convite.jpg')
    page.goto(base+'/convite-comunidade/c/ana-pascual-terca-19h')
    page.locator('#inviter-container').wait_for(state='visible')
    assert page.locator('#inviter').text_content()=='Ana Clara'
    page.goto(base+'/convite-comunidade/c/guilherme-campara-quinta-19h')
    page.locator('#inviter-container').wait_for(state='visible')
    assert page.locator('#inviter').text_content()=='Guilherme Campara'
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
    page.locator('#login').wait_for(state='visible')
    assert not page.locator('.topbar').is_visible()
    assert page.locator('#login h1').count()==1
    assert page.locator('link[rel=icon]').get_attribute('href')=='/convite-comunidade/favicon-selo-v2.png'
    assert page.locator('.login-seal').evaluate('(img)=>img.complete && img.naturalWidth>0')
    assert page.locator('.login-seal').bounding_box()['y']<100
    assert page.locator('#login .remember').evaluate('(el)=>getComputedStyle(el).display')=='flex'
    assert page.locator('#login input').count()==3
    if os.getenv('INVITE_TEST_SCREENSHOTS'):
        page.screenshot(path='/tmp/invite-login-desktop.png')
        page.set_viewport_size({'width':390,'height':844})
        page.screenshot(path='/tmp/invite-login-mobile.png')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.set_viewport_size({'width':1440,'height':1000})
    page.locator('[name=email]').fill('admin@example.org')
    page.locator('[name=password]').fill('test')
    shared['hold_login']=True
    page.locator('#login button').click()
    assert page.locator('#login button').text_content()=='Entrando…'
    assert page.locator('#login button').is_disabled()
    assert page.locator('#status').text_content()==''
    page.wait_for_timeout(250)
    assert 'pending_login' in shared
    shared['hold_login']=False
    backend(shared.pop('pending_login'))
    page.locator('#editor').wait_for(state='visible')
    assert page.evaluate("localStorage.getItem('plusnm:invite-admin:session:v1')") is None
    page.reload()
    page.locator('#login').wait_for(state='visible')
    page.locator('[name=email]').fill('admin@example.org')
    page.locator('[name=password]').fill('test')
    page.locator('[name=remember]').check()
    page.locator('#login button').click()
    page.locator('#editor').wait_for(state='visible')
    assert page.locator('.invite-card').count()==2
    assert page.locator('.invite-group-heading').count()==2
    assert page.locator('.invite-card[aria-current=true]').count()==1
    assert page.evaluate("() => {document.querySelectorAll('.invite-card')[1].click();return !!document.querySelector('.invite-selection-flight')}")
    page.locator('.invite-selection-flight').wait_for(state='detached')
    assert page.locator('[name=inviter]').input_value()=='Ana Clara'
    assert page.evaluate("() => {document.querySelectorAll('.invite-card')[0].click();return !!document.querySelector('.invite-selection-flight')}")
    page.locator('.invite-selection-flight').wait_for(state='detached')
    assert page.locator('[name=inviter]').input_value()=='Guilherme Campara'
    page.locator('button[data-day="2"]').click()
    assert page.locator('.invite-card').count()==1
    assert page.locator('[name=inviter]').input_value()=='Ana Clara'
    page.locator('button[data-day="all"]').click()
    assert page.locator('.invite-card').count()==2
    page.locator('.invite-card').first.hover()
    assert page.locator('#invite-list').evaluate('(el)=>el.scrollWidth<=el.clientWidth')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not page.locator('#navigation').is_visible()
    assert not page.locator('#date-note').is_visible()
    assert page.locator('.share-area').evaluate('(el)=>getComputedStyle(el).marginTop===getComputedStyle(el).paddingTop')
    assert page.locator('#form-preview-frame').get_attribute('src') is None
    page.context.route('https://docs.google.com/forms/**', lambda route: route.fulfill(content_type='text/html; charset=utf-8', body='<h1>Form preview test</h1>'))
    previous_form=page.locator('[name=button_url]').input_value()
    page.locator('[name=button_url]').fill('https://docs.google.com/forms/d/e/EXAMPLE/viewform')
    page.locator('#form-preview summary').click()
    page.locator('#form-preview-frame').wait_for(state='visible')
    assert page.locator('#form-preview-frame').get_attribute('src').endswith('viewform?embedded=true')
    page.frame_locator('#form-preview-frame').get_by_text('Form preview test').wait_for(state='visible')
    page.locator('#form-preview summary').click()
    page.locator('#form-preview-frame').wait_for(state='hidden')
    page.locator('[name=button_url]').fill(previous_form)
    if os.getenv('INVITE_TEST_SCREENSHOTS'):
        page.wait_for_timeout(250)
        page.screenshot(path='/tmp/invite-admin-desktop.png',full_page=True)
        page.set_viewport_size({'width':390,'height':844})
        assert page.locator('#invite-list').evaluate('(el)=>el.scrollWidth<=el.clientWidth')
        page.screenshot(path='/tmp/invite-admin-mobile.png',full_page=True)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.set_viewport_size({'width':1440,'height':1000})
    saved=page.evaluate("localStorage.getItem('plusnm:invite-admin:session:v1')")
    assert saved and 'fake-refresh' in saved and 'password' not in saved
    page.reload()
    page.locator('#editor').wait_for(state='visible')
    assert not page.locator('#login').is_visible()
    # Expiration forces the official SDK to exchange and rotate the refresh token.
    page.evaluate("() => {const k='plusnm:invite-admin:session:v1';const x=JSON.parse(localStorage.getItem(k));x.expires_at=1;localStorage.setItem(k,JSON.stringify(x));}")
    page.reload()
    page.locator('#editor').wait_for(state='visible')
    assert shared['refreshes']>=1
    assert 'fake-refresh-'+str(shared['refreshes']) in page.evaluate("localStorage.getItem('plusnm:invite-admin:session:v1')")
    page.locator('#new-invite').click()
    page.locator('[name=inviter]').fill('João da Silva')
    page.locator('[name=button_url]').fill('https://example.org/joao')
    page.locator('[name=event_date]').fill('2027-01-07')
    page.locator('[name=event_time]').fill('20:15')
    assert page.locator('[name=public_slug]').input_value()=='joao-da-silva-quinta-20h15'
    page.locator('#submit-invite').click()
    page.locator("#save-toast").wait_for(state="visible")
    assert page.locator("#save-toast").text_content()=="Criado"
    url=page.locator('#share-url').input_value()
    assert url.endswith('/convite-comunidade/c/joao-da-silva-quinta-20h15')
    assert page.locator('[name=public_slug]').get_attribute('readonly') is not None
    assert len(rows)==2
    page.locator('[name=event_date]').fill('2027-01-12')
    page.locator('[name=event_time]').fill('18:45')
    assert page.locator('#preset-tuesday strong').text_content()=='18h45'
    assert page.locator('#preset-tuesday').get_attribute('aria-pressed')=='true'
    assert page.locator('#preset-thursday strong').text_content()=='19h'
    page.locator('#preset-tuesday').click()
    assert page.locator('[name=event_time]').input_value()=='18:45'
    assert page.locator('[name=event_date]').input_value()=='2027-01-12'
    page.locator('#submit-invite').click()
    page.locator("#save-toast").wait_for(state="visible")
    assert page.locator("#save-toast").text_content()=="Atualizado"
    assert page.locator("#status").text_content()==""
    page.locator("#save-toast").wait_for(state="hidden",timeout=6000)
    assert page.locator('#share-url').input_value()==url
    page.locator('#sign-out').click()
    page.locator('#login').wait_for(state='visible')
    assert page.evaluate("localStorage.getItem('plusnm:invite-admin:session:v1')") is None
    page.reload();page.locator('#login').wait_for(state='visible')
    assert shared['logouts']>=1
    assert page.locator('#status').text_content()==''
    page.locator('[name=email]').fill('admin@example.org')
    page.locator('[name=password]').fill('test')
    page.locator('[name=remember]').check()
    page.locator('#login button').click()
    page.locator('#editor').wait_for(state='visible')
    shared['admin']=False
    page.reload()
    page.locator('#login').wait_for(state='visible')
    assert not page.locator('#workspace').is_visible()
    assert not page.evaluate("localStorage.getItem('plusnm:invite-admin:session:v1')")
    shared['admin']=True
    page.goto(url)
    page.locator('#inviter-container').wait_for(state='visible')
    assert page.locator('#inviter').text_content()=='João da Silva'
    assert page.locator('#event-label').text_content().endswith('Terça-feira, 12/01/2027, às 18h45')
    page.locator('#seal').click()
    page.locator('#invitation.opened').wait_for()
    assert page.locator('#form-link').get_attribute('href')=='https://example.org/joao'
    browser.close()
server.shutdown()
print('PASS: first frame, delayed render, legacy UUID/default, alias, metadata, invalid links, admin create/edit, open animation, opt-in persistence, reload, local logout.')
