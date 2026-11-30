"""Bygger qc.html fra qc.template.html og qc-browser.js.

Kør efter hver ændring i qc-browser.js:  python3 build-qc.py
"""
import html
import pathlib
import urllib.parse

here = pathlib.Path(__file__).parent
src = (here / "qc-browser.js").read_text(encoding="utf-8")
tpl = (here / "qc.template.html").read_text(encoding="utf-8")

url = "https://alangeland.github.io/Taobao_Unchained/qc-browser.js"
loader = (
    "(()=>{const u='" + url + "?'+Date.now();const s=document.createElement('script');s.src=u;"
    "s.onerror=()=>fetch(u).then(r=>r.text()).then(t=>(0,eval)(t))"
    ".catch(()=>alert('QC-browseren kunne ikke hentes. Brug reserveudgaven fra qc-siden.'));"
    "document.body.appendChild(s)})()"
)
loader_href = "javascript:" + urllib.parse.quote(loader, safe="()=>{};,.'+/:?!*")
inline_href = "javascript:" + urllib.parse.quote(src.strip() + "\n;void 0", safe="")

out = tpl.replace("LOADER_HREF", html.escape(loader_href, quote=True)).replace("INLINE_HREF", html.escape(inline_href, quote=True))
(here / "qc.html").write_text(out, encoding="utf-8")
print("qc.html", len(out), "bytes")
