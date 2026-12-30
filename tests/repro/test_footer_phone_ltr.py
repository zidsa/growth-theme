"""HubSpot 53256378530 repro: on an RTL page the footer phone "+9665..." showed
the "+" at the end. The number must sit in a dir="ltr" element, and the link
keeps the page direction so ms-2 still spaces it from the icon.

Run: python3 -m pytest tests/repro/test_footer_phone_ltr.py -q
"""
import re

from test_inquiry_728_oos_markup import make_env

PHONE = "+966501234567"


def phone_link():
    html = make_env().get_template("footer.jinja").render(
        store={"name": "Test Store", "settings": {"general": {}, "contact": {"phone": PHONE}}},
        session={"lang": "ar", "locale": {"language": {"direction": "rtl"}}, "query_params": {}},
    )
    m = re.search(r'(<a\b[^>]*href="tel:[^"]*"[^>]*>)(.*?)</a>', html, flags=re.S)
    assert m, "phone link not rendered"
    return m.group(1), m.group(2)


def test_phone_number_renders_ltr():
    _, inner = phone_link()
    assert re.search(r'<(\w+)\b[^>]*\bdir="ltr"[^>]*>\s*' + re.escape(PHONE) + r"\s*</\1>", inner), inner


def test_link_keeps_page_direction_for_spacing():
    tag, _ = phone_link()
    assert "ms-2" in tag and "dir=" not in tag, tag
