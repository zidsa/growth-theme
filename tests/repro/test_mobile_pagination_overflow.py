"""Store 3058705 repro: the /products/ and /blogs/ pagination rows must not make 360/375px phones scroll sideways.

Renders the real templates/products.jinja and templates/blogs.jinja with the plain-Jinja2 harness of
test_inquiry_728_oos_markup.py and loads it with the built assets/styles.css in Chromium.

Run: npm run build:css && uv run --with jinja2 --with pytest --with playwright \\
     python -m pytest tests/repro/test_mobile_pagination_overflow.py -q
"""
import pytest
from playwright.sync_api import sync_playwright

from test_inquiry_728_oos_markup import ROOT, make_env

ORIGIN = "https://store.test"


PAGES = {
    "products": {"products": {"results": [], "count": 240, "page": 3}},
    "blogs": {"posts": {"results": [{}], "count": 240, "page": 3, "page_size": 12}, "categories": {"results": []}},
}


class Url:
    def include_query_params(self, **k):
        return "/products?" + "&".join(f"{a}={b}" for a, b in k.items())


def render(lang, direction, translate=None, page="products"):
    env = make_env()
    if translate:
        env.globals["_"] = lambda s, *a, **k: translate(s, s)
    return env.get_template(f"templates/{page}.jinja").render(
        **PAGES[page],
        store={"name": "Test Store", "settings": {}},
        session={"lang": lang, "template": page, "query_params": {}, "url": Url(),
                 "locale": {"language": {"direction": direction}}},
    )


@pytest.fixture(scope="module")
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch(channel="chrome")
        yield b
        b.close()


@pytest.mark.parametrize("name", ["product", "blog"])
@pytest.mark.parametrize("lang,direction", [("ar", "rtl"), ("en", "ltr")])
@pytest.mark.parametrize("width", [360, 375])
def test_listing_page_does_not_scroll_sideways(browser, width, lang, direction, name):
    html = render(lang, direction, page=f"{name}s")
    page = browser.new_page(viewport={"width": width, "height": 800})
    page.route(f"{ORIGIN}/**", lambda r: r.fulfill(content_type="text/html", body=html))
    page.goto(f"{ORIGIN}/{name}s")
    page.add_style_tag(content=(ROOT / "assets/styles.css").read_text())
    row = page.locator(f"#{name}-pagination ul.md\\:hidden")
    assert row.locator("li").count() == 7, "harness did not render the 7-item mobile row"
    box = row.bounding_box()
    scroll = page.evaluate("document.documentElement.scrollWidth")
    page.close()
    assert box["x"] >= 0 and box["x"] + box["width"] <= width, f"row spans {box} at {width}px"
    assert scroll <= width, f"page scrolls sideways: scrollWidth {scroll} > {width}"


@pytest.mark.parametrize("name", ["product", "blog"])
@pytest.mark.parametrize("width", [768, 1280])
def test_desktop_row_keeps_its_gap(browser, width, name):
    html = render("en", "ltr", page=f"{name}s")
    page = browser.new_page(viewport={"width": width, "height": 800})
    page.route(f"{ORIGIN}/**", lambda r: r.fulfill(content_type="text/html", body=html))
    page.goto(f"{ORIGIN}/{name}s")
    page.add_style_tag(content=(ROOT / "assets/styles.css").read_text())
    gap = page.locator(f"#{name}-pagination ul.md\\:flex").evaluate("e => getComputedStyle(e).columnGap")
    page.close()
    assert gap == "10px", f"desktop pagination gap is {gap} at {width}px"
