"""Build the hosted review with cacheable sample images and fonts."""
import base64
import hashlib
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
prototype = root.parent / "prototype"
page = (prototype / "SRCA-Review.html").read_text()
assets = {}
for suffix, media_type in [("webp", "image/webp"), ("js", "application/javascript"), ("jpg", "image/jpeg"), ("pdf", "application/pdf"), ("svg", "image/svg+xml"), ("woff2", "font/woff2")]:
    for file in sorted((prototype / "assets").glob("*." + suffix)):
        if suffix == "js" and file.name != "gsap.min.js":
            continue
        if suffix == "svg" and not file.name.startswith("srca-logo-"):
            continue
        data = file.read_bytes()
        encoded = base64.b64encode(data).decode()
        uri = f"data:{media_type};base64,{encoded}"
        assert uri in page, file.name
        revision = hashlib.sha256(data).hexdigest()[:12]
        page = page.replace(uri, f"?asset={file.name}&v={revision}")
        assets[file.name] = {"body": encoded, "type": media_type, "revision": revision}

feedback = (root / "worker" / "feedback-ui.js").read_text()
boundary = "</script><!-- Embedded fonts:"
assert page.count(boundary) == 1
page = page.replace(boundary, "\n" + feedback + "\n" + boundary, 1)
handler = (root / "worker" / "handler.js").read_text()
(root / "worker" / "index.js").write_text(
    "const page = " + json.dumps(page) + ";\nconst assets = " + json.dumps(assets) + ";\n" + handler
)
