from playwright.sync_api import sync_playwright
import sys
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium')
 page=b.new_page()
 page.on('pageerror',lambda e: print('ERR', e))
 page.on('console',lambda e: print(e.text[:300]))
 page.goto('http://127.0.0.1:3111');page.wait_for_timeout(400)
 for w in map(int,sys.argv[1:]):
  page.set_viewport_size({'width':w,'height':940})
  page.wait_for_timeout(150);page.screenshot(path='work/w%d.png'%w)
