#!/usr/bin/env python3
"""Build feed.xml (RSS 2.0) from birds.json: the newest species by first-seen date.

Run it from the repo folder after you add a species, then commit birds.json + feed.xml:
    python3 build_feed.py

Every species in birds.json needs a "first" date (YYYY-MM-DD, the day you first saw it;
copy it from your eBird life list). The date is only used for ordering and for the feed.
Species that still have the placeholder photo are left out until a real photo is added.
"""
import json
import re
import sys
import unicodedata
from datetime import datetime, timezone
from email.utils import format_datetime
from xml.sax.saxutils import escape, quoteattr

SITE = "https://birdblog-majsujan.eu/"
TITLE = "BirdBlog by Sujan Abu Jafar"
DESCRIPTION = "New species and photos from my birding lifelist."
LIMIT = 30          # newest species kept in the feed
MAX_PHOTOS = 3      # photos shown per feed item
PHOTO_WIDTH = 1200  # ImageKit resize width for photos in the feed
PLACEHOLDER = "placeholder.jpg"


def slug(name):
    """Same rule as slug() in index.html, so feed links open the right bird."""
    s = unicodedata.normalize("NFD", name.lower())
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def photo_urls(entry):
    raw = entry.get("photos") or ([entry["photo"]] if entry.get("photo") else [])
    return [p if isinstance(p, str) else p.get("url") for p in raw if p]


def sized(url, width):
    if "ik.imagekit.io" in url and "tr=" not in url:
        return url + ("&" if "?" in url else "?") + f"tr=w-{width}"
    return url


def main():
    with open("birds.json", encoding="utf-8") as f:
        birds = json.load(f)

    slugs = {}
    for name in birds:
        if slug(name) in slugs:
            sys.exit(f"Two species share the link #{slug(name)}: {slugs[slug(name)]} / {name}")
        slugs[slug(name)] = name

    no_date = [n for n, v in birds.items() if not v.get("first")]
    if no_date:
        print("Warning: no \"first\" date, so left out of the feed:", ", ".join(no_date), file=sys.stderr)

    # Same order as "Newest" on the site: newest first, ties A-Z
    species = sorted(n for n in birds if birds[n].get("first"))               # A-Z
    species.sort(key=lambda n: birds[n]["first"], reverse=True)               # newest first, ties stay A-Z

    items, dates, no_photo = [], [], []
    for name in species:
        urls = [u for u in photo_urls(birds[name]) if PLACEHOLDER not in u]
        if not urls:
            if len(items) < LIMIT:
                no_photo.append(name)
            continue
        if len(items) >= LIMIT:
            break
        seen = datetime.strptime(birds[name]["first"], "%Y-%m-%d").replace(hour=12, tzinfo=timezone.utc)
        link = f"{SITE}#{slug(name)}"
        countries = ", ".join(birds[name].get("countries") or [])
        imgs = "".join(
            f'<p><img src={quoteattr(sized(u, PHOTO_WIDTH))} alt={quoteattr(name)} style="max-width:100%"></p>'
            for u in urls[:MAX_PHOTOS]
        )
        caption = " · ".join(filter(None, [escape(name), escape(countries), f"first seen {seen.day} {seen:%b %Y}"]))
        dates.append(seen)
        items.append(
            "<item>"
            f"<title>{escape(name)}</title>"
            f"<link>{escape(link)}</link>"
            f'<guid isPermaLink="false">{escape(link)}</guid>'
            f"<pubDate>{format_datetime(seen)}</pubDate>"
            f"<description>{escape(imgs + '<p>' + caption + '</p>')}</description>"
            "</item>"
        )

    if not items:
        sys.exit("No species with a first date and a real photo: nothing to write.")

    xml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n<channel>\n'
        f"<title>{escape(TITLE)}</title>\n<link>{SITE}</link>\n"
        f"<description>{escape(DESCRIPTION)}</description>\n<language>en</language>\n"
        f"<lastBuildDate>{format_datetime(dates[0])}</lastBuildDate>\n"
        f'<atom:link href="{SITE}feed.xml" rel="self" type="application/rss+xml"/>\n'
        + "\n".join(items)
        + "\n</channel>\n</rss>\n"
    )
    with open("feed.xml", "w", encoding="utf-8") as f:
        f.write(xml)

    print(f"feed.xml written: {len(items)} species, newest {species[0]} ({birds[species[0]]['first']})")
    if no_photo:
        print("Not in the feed yet (placeholder photo):", ", ".join(no_photo))


if __name__ == "__main__":
    main()
