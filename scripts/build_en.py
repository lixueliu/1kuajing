"""Generate /en/ from index.html, retaining Chinese for in-place switching."""
import json
import re
import sys
from html import escape, unescape
from html.parser import HTMLParser
from pathlib import Path

root = Path(__file__).resolve().parents[1]
source = (root / "index.html").read_text(encoding="utf-8")


class Translation(HTMLParser):
    def __init__(self):
        super().__init__()
        self.lines = [0] + [m.end() for m in re.finditer("\n", source)]
        self.edits = []
        self.meta = {}

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "html":
            attrs["lang"] = "en-US"
        elif not any(key.startswith("data-en") for key in attrs):
            return
        line, column = self.getpos()
        start = self.lines[line - 1] + column
        raw = self.get_starttag_text()
        end = start + len(raw)
        replacement = ""
        # data-en is only used on elements whose content is plain text.
        if "data-en" in attrs:
            end = source.index("<", end)
            if not source.startswith(f"</{tag}>", end):
                raise ValueError(f"Expected plain text on line {line}")
            replacement = escape(attrs["data-en"], quote=False)
            if tag == "h1":
                self.meta["name"] = attrs["data-en"]
            attrs["data-en"] = unescape(source[start + len(raw):end])
        for key in list(attrs):
            if key.startswith("data-en-"):
                field = key[len("data-en-"):]
                attrs[field], attrs[key] = attrs[key], attrs[field]
        if attrs.get("property") == "og:description":
            self.meta["description"] = attrs["content"]
        if attrs.get("rel") == "canonical":
            self.meta["url"] = attrs["href"]

        translated = "<" + tag
        for key, value in attrs.items():
            translated += " " + key.replace("data-en", "data-zh", 1)
            if value is not None:
                translated += f'="{escape(value)}"'
        translated += ">"
        self.edits.append((start, end, translated + replacement))

    def render(self):
        self.feed(source)
        result = source
        for start, end, translated in reversed(self.edits):
            result = result[:start] + translated + result[end:]
        start = result.index("{", result.index('type="application/ld+json"'))
        end = result.index("</script>", start)
        graph = json.loads(result[start:end])
        app = next(item for item in graph["@graph"] if item["@type"] == "WebApplication")
        app.update(self.meta, inLanguage="en-US")
        app["@id"] = app["url"] + "#calculator"
        block = json.dumps(graph, ensure_ascii=False, indent=2).replace("\n", "\n  ")
        return result[:start] + block + "\n  " + result[end:]


target = root / "en/index.html"
page = Translation().render().replace(
    "<!doctype html>", "<!doctype html>\n<!-- Generated from index.html by scripts/build_en.py -->", 1
)
if "--check" in sys.argv:
    if not target.exists() or target.read_text(encoding="utf-8") != page:
        sys.exit("Run python3 scripts/build_en.py to update en/index.html")
else:
    target.parent.mkdir(exist_ok=True)
    target.write_text(page, encoding="utf-8")
