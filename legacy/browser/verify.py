import subprocess,zipfile,pathlib,time
from playwright.sync_api import sync_playwright
url="http://127.0.0.1:3111/"
root=pathlib.Path('work/downloaded2')
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium')
 p=b.new_page(viewport={'width':1366,'height':768})
 p.goto(url)
 p.wait_for_selector('h1')
 assert p.locator('h1').inner_text()=='Overview'
 p.screenshot(path='work/release.png')
 p.locator('[data-act="go:Settings"]').click()
 for link,name in [('OneCommerce.zip','work/OneCommerce.zip'),('snapshot','work/snapshot.sqlite')]:
  with p.expect_download(timeout=5000) as item:
   p.locator('a[href="'+link+'"]').click()
  item.value.save_as(name)
 with zipfile.ZipFile('work/OneCommerce.zip') as z:
  assert all('sqlite' not in x and not x.startswith('data/') for x in z.namelist())
  z.extractall(root)
 (root/'data').mkdir(exist_ok=True)
 (root/'data/stores.sqlite').write_bytes(pathlib.Path('work/snapshot.sqlite').read_bytes())
 subprocess.run(['node','--test'],cwd=root,check=True)
 import os
 for i in range(2):
  proc=subprocess.Popen(['node','server.js'],cwd=root,env={**os.environ,'PORT':'3115','HOST':'127.0.0.1','DB':'data/stores.sqlite'})
  try:
   time.sleep(.4)
   p.goto("http://127.0.0.1:3115/")
   p.wait_for_selector('h1')
   if not i:
    p.locator('[data-act="switch"]').click()
    p.locator('dialog [data-act="addStore"]').click()
    p.fill('[name=name]','Local test')
    p.fill('[name=owner]','Demo')
    p.locator('dialog [type=submit]').click()
   p.wait_for_selector('.shop:has-text("Local test")',timeout=3000)
   print('Local app checked, pass',i+1)
  finally:
   proc.terminate();proc.wait()
