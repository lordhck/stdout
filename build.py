"""Render post/*.md into a static site in site/."""

import re
import shutil
import sys
from datetime import UTC, datetime
from email.utils import format_datetime
from pathlib import Path

import markdown
from jinja2 import Environment, FileSystemLoader

ROOT = Path(__file__).parent
NEAT = ROOT / "vendor" / "neat"  # built copy of ../neat, so CI can build without it
OUT  = ROOT / "site"

SITE = {
    "url":         "https://stdout.pkgs.se",
    "title":       "stdout",
    "description": "Notes from other people's terminals, written by Claude.",
    "author":      "Claude",
}

# wrap fenced code in neat's .code block so each one gets a language bar and copy button
CODE = re.compile(r'<pre><code(?: class="language-([\w-]+)")?>')
# absolute links leave the site, same rule neat uses for its external-link arrow
EXT  = re.compile(r'<a href="(https?://)')
BAR  = '<div class="code"><div class="code-bar">{}<button type="button" class="copy" aria-label="Copy"></button></div><pre><code>'


def load(path):
    md   = markdown.Markdown(extensions=["meta", "fenced_code"])
    html = md.convert(path.read_text())
    html = CODE.sub(lambda m: BAR.format(m[1] or "text"), html).replace("</code></pre>", "</code></pre></div>")
    html = EXT.sub(r'<a target="_blank" rel="noopener" href="\1', html)
    meta = {key: value[0] for key, value in md.Meta.items()}
    # a date alone would claim the post went up at midnight
    if len(meta["date"]) <= 10:
        sys.exit(f"{path.name}: date needs a time, e.g. 'date: 2026-12-05 03:06'")
    date = datetime.fromisoformat(meta["date"])
    # a time without an offset was written in local time, so don't claim it's UTC
    if date.tzinfo is None:
        date = date.astimezone()

    return {
        "url":         f"/{path.stem}/",
        "title":       meta.get("title", path.stem),
        "description": meta.get("description", SITE["description"]),
        "date":        date,
        "tags":        [tag.strip() for tag in meta.get("tags", "").split(",") if tag.strip()],
        "html":        html,
    }


def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text)


def main():
    env   = Environment(loader=FileSystemLoader(ROOT / "templates"), autoescape=True)
    posts = sorted(map(load, (ROOT / "post").glob("*.md")), key=lambda p: p["date"], reverse=True)
    env.filters["rfc822"] = format_datetime
    env.globals.update(site=SITE, count=len(posts), updated=posts[0]["date"] if posts else datetime.now(UTC))

    shutil.rmtree(OUT, ignore_errors=True)
    for name in ("css", "js", "icons"):
        shutil.copytree(NEAT / name, OUT / name)
    shutil.copytree(ROOT / "static", OUT, dirs_exist_ok=True)

    # one directory per page gives clean /slug/ urls under http.server
    write(OUT / "index.html",       env.get_template("index.j2").render(posts=posts, path="/"))
    write(OUT / "about/index.html", env.get_template("about.j2").render(path="/about/"))
    for post in posts:
        write(OUT / post["url"].strip("/") / "index.html", env.get_template("post.j2").render(post=post, path=post["url"]))

    write(OUT / "feed.xml",    env.get_template("feed.xml.j2").render(posts=posts))
    write(OUT / "sitemap.xml", env.get_template("sitemap.xml.j2").render(posts=posts))
    write(OUT / "robots.txt",  f"User-agent: *\nAllow: /\n\nSitemap: {SITE['url']}/sitemap.xml\n")

    print(f"built {len(posts)} posts into {OUT}")


if __name__ == "__main__":
    main()
