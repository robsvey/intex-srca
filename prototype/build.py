"""Bundle the review UI into one portable file; no application services required."""
import base64
import json
from pathlib import Path

root = Path(__file__).resolve().parent
assets = root / 'assets'

def data_uri(path, mime):
    return 'data:' + mime + ';base64,' + base64.b64encode(path.read_bytes()).decode()

fonts = []
for path in sorted(assets.glob('*.woff2')):
    family, weight = path.stem.rsplit('-', 1)
    name = 'Fraunces' if family == 'fraunces' else 'Alegreya Sans'
    fonts.append("@font-face{font-family:'%s';font-weight:%s;font-display:swap;src:url('%s') format('woff2')}" % (name, weight, data_uri(path, 'font/woff2')))
images = {path.stem: data_uri(path, 'image/svg+xml' if path.suffix == '.svg' else 'image/webp')
          for path in assets.iterdir() if path.suffix in ('.svg', '.webp')}
script = '\n'.join((root / name).read_text() for name in ('core.js','public.js','donor.js','field.js','review-tools.js','catalog.js','brand-artwork.js','brand-kit.js','walkthrough.js','office.js','admin.js'))
licenses = '\n'.join(p.read_text() for p in assets.glob('*LICENSE.txt'))
html = """<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Solomon Rise &amp; Care</title><style>"""
styles = ['style.css'] + [p.name for p in sorted(root.glob('*-styles.css'))] + (['staff.css'] if (root / 'staff.css').exists() else [])
html += ''.join(fonts) + '\n'.join((root / name).read_text() for name in styles)
html += '</style></head><body><div id="app"></div><dialog id="dialog"></dialog><div hidden role="status" id="toast"></div><script>const ASSETS='
html += json.dumps(images) + ';\n' + script + '</script><!-- Embedded fonts: ' + licenses.replace('--','—') + ' --></body></html>'
(root / 'SRCA-Review.html').write_text(html)
