"""Servidor local que imita as rotas do Worker lldworks-rtt."""
import http.server, socketserver, os, sys
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SITE=ROOT+'/rtt-parts'
ROUTES={'/':'index.html','/index.html':'index.html','/apresentacao':'apresentacao.html','/apresentacao.html':'apresentacao.html','/apresentacao-rtt.html':'apresentacao.html',
'/curriculo':'curriculo.html','/curriculo.html':'curriculo.html','/design-system':'design-system.html','/design-system.html':'design-system.html',
'/curriculo-lucas-diogo-rtt.pdf':'curriculo-lucas-diogo-rtt.pdf','/curriculo.pdf':'curriculo-lucas-diogo-rtt.pdf'}
class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(self,path):
        p=path.split('?')[0].split('#')[0]
        if p in ROUTES: return os.path.join(SITE,ROUTES[p])
        if p.startswith('/assets/'): return SITE+p
        if p.startswith('/p/'): return ROOT+'/assets/'+p[3:]
        return os.path.join(SITE,'__404__')
    def log_message(self,*a): pass
socketserver.TCPServer.allow_reuse_address=True
with socketserver.ThreadingTCPServer(('127.0.0.1',int(sys.argv[1]) if len(sys.argv)>1 else 8787),H) as s: s.serve_forever()
