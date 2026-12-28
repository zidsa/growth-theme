"""INCIDENT-15998 repro: the closed "Product options" panel must not download its
variant photos; they compete with the main product image on a slow phone.

Renders the real templates/product.jinja with the plain-Jinja2 harness of
test_inquiry_728_oos_markup.py and counts the photo requests Chrome makes before
and after the panel opens.

Run: uv run --with jinja2 --with pytest --with playwright \
     python -m pytest tests/repro/test_incident_15998_lazy_variant_images.py -q
"""
import re

import pytest
from playwright.sync_api import sync_playwright

from test_inquiry_728_oos_markup import in_stock_product, make_env

ORIGIN = "https://store.test"
PHOTO = re.compile(r"^https://img\.test/variant-(\d+)\.jpg$")
VARIANTS = 6
SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"/>'


def render_panel():
    env = make_env()
    env.globals.update(image_url=lambda src, **k: src)
    product = in_stock_product()
    product["variants"] = [
        {
            "id": f"v{i}",
            "name": f"Variant {i}",
            "in_stock": True,
            "formatted_price": "99.00 SAR",
            "attributes": [{"value": f"Size {i}"}],
            "images": [{"image": {"medium": f"https://img.test/variant-{i}.jpg"}, "alt_text": ""}],
        }
        for i in range(VARIANTS)
    ]
    html = env.get_template("templates/product.jinja").render(
        product=product,
        store={"name": "Test Store", "settings": {}},
        session={"lang": "en", "template": "product_details", "locale": {"language": {"direction": "ltr"}}},
    )
    panel = re.search(r'<el-disclosure\s+id="product-options".*?</el-disclosure>', html, re.S)
    assert panel, "harness did not render the product options panel"
    return panel.group(0)


@pytest.fixture(scope="module")
def page():
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome")
        yield browser.new_page(viewport={"width": 390, "height": 2000})
        browser.close()


def test_variant_photos_load_only_once_the_panel_opens(page):
    requested = set()

    def photo(route):
        requested.add(route.request.url)
        route.fulfill(content_type="image/svg+xml", body=SVG)

    page.route(PHOTO, photo)
    page.route(f"{ORIGIN}/**", lambda r: r.fulfill(content_type="text/html", body=f"<!doctype html>{render_panel()}"))
    page.goto(ORIGIN, wait_until="load")
    page.wait_for_timeout(300)
    assert page.locator("#product-options img").count() == VARIANTS
    assert requested == set(), "the closed panel downloaded variant photos"

    # el-disclosure opens the panel by dropping `hidden`.
    page.evaluate("document.getElementById('product-options').hidden = false")
    page.wait_for_function(
        "[...document.querySelectorAll('#product-options img')].every((i) => i.complete && i.naturalWidth)"
    )
    assert len(requested) == VARIANTS
