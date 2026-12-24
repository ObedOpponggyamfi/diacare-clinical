from playwright.sync_api import sync_playwright
# A blood drop holding the cuff-gauge needle: glucose and blood pressure in one mark.
mark='''<g transform="translate(256 256) scale({s}) translate(-256 -256)"><path d="M256 84c58 78 106 134 106 206a106 106 0 0 1-212 0c0-72 48-128 106-206z" fill="#fff"/><path d="M186 292a70 70 0 0 1 140 0" fill="none" stroke="#0A4450" stroke-width="18" stroke-linecap="round"/><path d="M256 296l34-50" stroke="#C8322B" stroke-width="18" stroke-linecap="round"/><circle cx="256" cy="298" r="17" fill="#C8322B"/></g>'''
def svg(s,bg): return f'<body style="margin:0"><svg width="100%" height="100vh" viewBox="0 0 512 512">{bg}{mark.format(s=s)}</svg>'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for path,sz,s,bg in [('drawable-xxxhdpi/ic_fg',432,.82,''),('mipmap-xxxhdpi/ic_launcher',192,1.05,'<rect width="512" height="512" rx="110" fill="#0A4450"/>'),('mipmap-xhdpi/ic_launcher',96,1.05,'<rect width="512" height="512" rx="110" fill="#0A4450"/>')]:
        pg=b.new_page(viewport={'width':sz,'height':sz}); pg.set_content(svg(s,bg)); pg.screenshot(path=f'android/res/{path}.png',omit_background=True)
