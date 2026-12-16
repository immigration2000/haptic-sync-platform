import http.server,os,re,sys
R=os.path.dirname(os.path.abspath(__file__))
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s,*a,**k): super().__init__(*a,directory=R,**k)
    def end_headers(s): s.send_header('Cache-Control','no-store'); super().end_headers()
    def do_POST(s):
        m=re.fullmatch(r'/save/([A-Za-z0-9_.-]{1,60}\.(mp4|json|jpg))',s.path)
        if not m: s.send_error(404); return
        n=int(s.headers['Content-Length']); open(os.path.join(R,'out',m[1]),'wb').write(s.rfile.read(n)); s.send_response(200); s.end_headers()
    def log_message(s,*a): pass
http.server.ThreadingHTTPServer(('127.0.0.1',5502),H).serve_forever()
