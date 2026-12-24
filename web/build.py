"""Builds the browser version into docs/ from www/. GitHub Pages serves it."""
import pathlib, shutil
R = pathlib.Path(__file__).resolve().parent.parent; D = R / 'docs'
shutil.rmtree(D, ignore_errors=True); shutil.copytree(R / 'www', D)
for f in ('web.js', 'web.css'): shutil.copy(R / 'web' / f, D / f)
h = (D / 'index.html').read_text()
def sub(a, b):
    global h
    assert h.count(a) == 1, a
    h = h.replace(a, b)
sub('<link rel="stylesheet" href="app.css">', '<meta name="robots" content="noindex"><link rel="icon" href="icon.png"><link rel="stylesheet" href="app.css"><link rel="stylesheet" href="web.css">')
sub('<body>', '<body><div class="webbar">Web test version. Do not enter real patients.</div>')
sub('<script src="core.js">', '<script src="web.js"></script><script src="core.js">')
(D / 'index.html').write_text(h)
f = (D / 'forms.js').read_text(); a = "window.addEventListener('load', () => App.start());"; assert f.count(a) == 1
(D / 'forms.js').write_text(f.replace(a, "window.addEventListener('load', async () => { try { await Web.boot(); } catch (e) { return App.broken('This browser is not allowing storage. Turn off private browsing, or use Chrome. ' + e.message); } App.start(); });"))
shutil.copy(R / 'android/res/mipmap-xxxhdpi/ic_launcher.png', D / 'icon.png'); (R / '.nojekyll').write_text(''); (D / '.nojekyll').write_text('')
(R / 'index.html').write_text('<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="robots" content="noindex"><title>DiaCare Clinical</title><link rel="icon" href="docs/icon.png"><meta http-equiv="refresh" content="0;url=docs/"><a href="docs/">Open DiaCare Clinical</a></html>\n')
print('built', D)
