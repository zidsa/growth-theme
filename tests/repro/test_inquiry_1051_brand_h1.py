"""INQUIRY-1051 repro: a brand page titles itself with one <h1> (the brand name)
and shows the brand description under it when the brand has one, as the
category hero does.

Run: python3 -m pytest tests/repro/test_inquiry_1051_brand_h1.py -q
"""
import re

from test_inquiry_728_oos_markup import make_env


def render(description):
    brand = {"name": "rakaez", "display_name": "دار ركائز", "slug": "rakaez", "description": description}
    return make_env().get_template("templates/brand.jinja").render(
        brand=brand,
        products={"count": 0, "results": [], "page": 1},
        store={"name": "Test Store", "settings": {}},
        session={"lang": "ar", "template": "brand_details", "locale": {"language": {"direction": "rtl"}}, "query_params": {}},
    )


def h1s(html):
    return re.findall(r"<h1\b[^>]*>(.*?)</h1>", html, flags=re.S)


def test_brand_name_is_the_only_h1():
    found = h1s(render("كتب ومؤلفات"))
    assert len(found) == 1, f"expected one <h1>, got {len(found)}"
    assert "دار ركائز" in found[0]


def test_description_renders_after_the_h1():
    html = render("كتب ومؤلفات")
    assert re.search(r"</h1>\s*<p\b[^>]*>\s*كتب ومؤلفات\s*</p>", html), "description not right under the <h1>"


def test_no_empty_description_paragraph_without_description():
    html = render(None)
    assert len(h1s(html)) == 1
    assert not re.search(r"</h1>\s*<p\b", html), "empty description paragraph rendered"
