import sys,time,hmac,json,hashlib,urllib.request as u,urllib.error as ue,concurrent.futures
class NoRedirect(u.HTTPRedirectHandler):
 def redirect_request(self,*a,**kw):return None
print('ready',flush=True)
url,token,secret=json.loads(input())
def run(c):
 timestamp=str(int(time.time()*1000))
 sig=hmac.new(secret.encode(),('health:'+c+':'+timestamp).encode(),hashlib.sha256).hexdigest()
 headers={'OAI-Sites-Authorization':'Bearer '+token,'X-Check-Time':timestamp,'X-Check-Signature':'sha256='+sig,'X-Channel':c,'Content-Type':'application/json'}
 try:
  res=u.build_opener(NoRedirect()).open(u.Request(url+'/api/health/channel',data=b'{}',headers=headers),timeout=60)
 except ue.HTTPError as e:res=e
 except Exception as e:print(c,type(e).__name__);return
 try:
  result=json.loads(res.read())
  print(c,res.status,{k:result.get(k) for k in ['demo','verified','received','qty','total','payment','error']},flush=True)
 except:print(c,res.status,'Non JSON')
with concurrent.futures.ThreadPoolExecutor(2) as ex:list(ex.map(run,['WhatsApp','Instagram']))
