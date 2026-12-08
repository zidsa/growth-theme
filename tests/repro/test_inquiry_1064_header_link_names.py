"""INQUIRY-1064 repro: every header link and button must have an accessible name.

PageSpeed flagged "Links must have discernible text" on the header cart icon
(nav.theme-container > ul.flex > li.relative > a.relative): the link holds only
an SVG and the count badge, with no aria-label. Home, Login, Profile and Search
already carry one.

Run: python3 -m pytest tests/repro/test_inquiry_1064_header_link_names.py -q
"""
from html.parser import HTMLParser

import pytest

from test_inquiry_728_oos_markup import make_env

VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}


class Controls(HTMLParser):
    def __init__(self):
        super().__init__()
        self.open, self.found = [], []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in ("a", "button"):
            self.open.append([tag, a.get("href"), a.get("aria-label") or "", []])
        elif tag not in VOID and self.open:
            self.open[-1][3].append("hidden" in a or tag == "svg")

    def handle_endtag(self, tag):
        if tag in ("a", "button") and self.open:
            t, href, label, _ = self.open.pop()
            self.found.append((t, href, label.strip()))
        elif self.open and self.open[-1][3]:
            self.open[-1][3].pop()

    def handle_data(self, data):
        if self.open and not any(self.open[-1][3]) and data.strip():
            self.open[-1][2] = self.open[-1][2] or data.strip()


@pytest.fixture(scope="module")
def controls():
    env = make_env()
    env.globals["url_for"] = lambda name, *a, **k: f"/{name}"
    html = env.get_template("header.jinja").render(
        store={"name": "Test Store", "settings": {}},
        session={"lang": "en", "template": "home", "locale": {"language": {"direction": "ltr"}}},
        settings={},
    )
    p = Controls()
    p.feed(html)
    return p.found


def test_header_renders_the_cart_link(controls):
    assert any(href == "/cart_page" for _, href, _ in controls)


def test_cart_icon_link_has_an_accessible_name(controls):
    cart = [label for _, href, label in controls if href == "/cart_page"]
    assert cart[0], f"cart icon link has no accessible name: {controls}"


def test_every_header_control_has_an_accessible_name(controls):
    unnamed = [(t, href) for t, href, label in controls if not label]
    assert not unnamed, unnamed
