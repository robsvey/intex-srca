"""Bundle the review UI into one portable file; no application services required."""
import base64
import json
import subprocess
from pathlib import Path

root = Path(__file__).resolve().parent
assets = root / 'assets'

def data_uri(path, mime):
    return 'data:' + mime + ';base64,' + base64.b64encode(path.read_bytes()).decode()

fonts = []
for path in sorted(assets.glob('*.woff2')):
    family, weight = path.stem.rsplit('-', 1)
    name = {'fraunces': 'Fraunces', 'alegreya-sans': 'Alegreya Sans', 'bricolage-grotesque': 'Bricolage Grotesque', 'poppins': 'Poppins'}[family]
    fonts.append("@font-face{font-family:'%s';font-weight:%s;font-display:swap;src:url('%s') format('woff2')}" % (name, weight, data_uri(path, 'font/woff2')))
images = {path.stem: data_uri(path, {'.svg':'image/svg+xml', '.jpg':'image/jpeg','.pdf':'application/pdf', '.webp':'image/webp'}[path.suffix])
          for path in assets.iterdir() if path.suffix in ('.svg', '.webp', '.jpg', '.pdf')}
images['gsap'] = data_uri(assets / 'gsap.min.js', 'application/javascript')
script = '\n'.join((root / name).read_text() for name in ('core.js','public.js','donor.js','field.js','review-tools.js','catalog.js','brand-kit.js','walkthrough.js','office.js','site-brand.js','proof.js','night-home.js','editorial.js','public-motion.js','admin.js'))
licenses = '\n'.join(p.read_text() for p in assets.glob('*LICENSE.txt'))
html = """<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Solomon Rise &amp; Care</title><style>"""
styles = ['style.css'] + [p.name for p in sorted(root.glob('*-styles.css'))] + (['staff.css'] if (root / 'staff.css').exists() else [])
brand = (root / 'brand.css').read_text().replace(':root {', ':scope {').replace('body { margin:', ':scope { margin:')
html += ''.join(fonts) + '@scope (body.publicSite) {' + brand + '}' + '\n'.join((root / name).read_text() for name in styles)
log = subprocess.check_output(['node', str(root / 'prerender-log.mjs')], text=True)
fallback = '<noscript><main class="staticLog"><img width="167" height="48" alt="Solomon Rise &amp; Care" src="' + images['srca-logo-full-color'] + '"><h1>900 islands. One family at a time.</h1><p>Latest approved sample records from the team demo.</p>' + log + '<p>Contact the Honiara team at <a href="mailto:solomonriseandcare@gmail.com">solomonriseandcare@gmail.com</a>.</p></main></noscript>'
html += '</style></head><body>' + fallback + '<div id="app"></div><dialog id="dialog"></dialog><div hidden role="status" id="toast"></div><script>const ASSETS='
html += json.dumps(images) + ';\n' + script + '</script><!-- Embedded fonts: ' + licenses.replace('--','—') + ' --></body></html>'
(root / 'SRCA-Review.html').write_text(html)
