"""INQUIRY-1179 repro: category grid cards and subcategory tiles on the categories
page must load a file at least as wide as the card's device pixels.

Renders the real templates/categories.jinja with the plain-Jinja2 harness of
test_inquiry_728_oos_markup.py, loads it with the built assets/styles.css in
Chromium, and reads the resize width the browser picked from each img's currentSrc.

Run: npm run build:css && uv run --with jinja2 --with pytest --with playwright \
     python -m pytest tests/repro/test_inquiry_1179_category_card_retina.py -q
"""
import re
from pathlib import Path

import pytest
from playwright.sync_api import sync_playwright

from test_inquiry_728_oos_markup import ROOT, make_env

ORIGIN = "https://store.test"


def image_url(src, w=None, q=None, f=None):
    return f"https://img.zid.store/img/w={w},q={q},f={f}/{src}"


def render():
    env = make_env()
    env.globals.update(image_url=image_url)
    categories = [
        {
            "id": i,
            "slug": f"c{i}",
            "name": f"Cat {i}",
            "image": f"img{i}.jpg",
            "image_full_size": f"full{i}.jpg",
            "sub_categories": [
                {"id": 100 + j, "slug": f"s{j}", "name": f"Sub {j}", "image": f"simg{j}.jpg", "image_full_size": f"sfull{j}.jpg"}
                for j in range(3)
            ]
            if i == 0
            else [],
        }
        for i in range(4)
    ]
    return env.get_template("templates/categories.jinja").render(
        categories=categories,
        store={"name": "Test Store", "settings": {}},
        session={"lang": "en", "template": "categories", "locale": {"language": {"direction": "ltr"}}},
    )


def fake_resize(route):
    route.fulfill(content_type="image/svg+xml", body='<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"/>')


@pytest.fixture(scope="module")
def html():
    return render()


@pytest.fixture(scope="module")
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome")
        yield b
        b.close()


def measure(browser, html, width, dpr):
    css = (ROOT / "assets/styles.css").read_text()
    page = browser.new_page(viewport={"width": width, "height": 900}, device_scale_factor=dpr)
    page.route("https://img.zid.store/**", fake_resize)
    page.route(f"{ORIGIN}/**", lambda r: r.fulfill(content_type="text/html", body=html))
    page.goto(f"{ORIGIN}/categories")
    page.add_style_tag(content=css)
    imgs = page.locator('a img[src*="full"]')
    imgs.first.wait_for()
    page.evaluate("document.querySelectorAll('img').forEach(i => i.loading = 'eager')")
    page.wait_for_function("[...document.querySelectorAll('a img[src*=full]')].every(i => i.complete)")
    rows = page.evaluate(
        """() => [...document.querySelectorAll('a img[src*=full]')].map(i => ({
            src: i.currentSrc, srcset: i.getAttribute('srcset'),
            css: i.getBoundingClientRect().width }))"""
    )
    page.close()
    return rows


@pytest.mark.parametrize("width,dpr", [(390, 3), (1440, 1)], ids=["iphone-390@3x", "desktop-1440"])
def test_card_images_cover_their_device_pixels(browser, html, width, dpr):
    rows = measure(browser, html, width, dpr)
    cards = [r for r in rows if "/sfull" not in r["src"]]
    tiles = [r for r in rows if "/sfull" in r["src"]]
    assert len(cards) == 4 and len(tiles) == 3, f"harness did not render 4 cards and 3 tiles: {rows}"
    for r in rows:
        # The theme's own cap is 768w (sections/categories.jinja); past that, the largest candidate is fine.
        need = min(r["css"] * dpr, 768)
        served = int(re.search(r"/w=(\d+),", r["src"]).group(1))
        assert served >= need, f"{r['src']} is {served}px for a {r['css']:.0f}px card at {dpr}x"
        assert r["srcset"], f"no srcset on {r['src']}"
