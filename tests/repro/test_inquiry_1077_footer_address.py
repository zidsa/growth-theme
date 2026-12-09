"""INQUIRY-1077 repro: the footer's contact block shows the business address
once (country, city, district, street), not the street a second time on its
own line.

Run: python3 -m pytest tests/repro/test_inquiry_1077_footer_address.py -q
"""
import re

from test_inquiry_728_oos_markup import make_env

STREET = "شارع الملك عبدالعزيز"


def render(street=STREET):
    address = {
        "show_location": True,
        "street": street,
        "district": "العارض",
        "city": {"name": "الرياض", "country": {"name": "السعودية"}},
    }
    return make_env().get_template("footer.jinja").render(
        store={"name": "Test Store", "settings": {"general": {"business_address": address}, "contact": {}}},
        session={"lang": "ar", "locale": {"language": {"direction": "rtl"}}, "query_params": {}},
    )


def address_text(html):
    m = re.search(r"<a\b[^>]*>((?:(?!</a>).)*العارض(?:(?!</a>).)*)</a>", html, flags=re.S)
    assert m, "address block not rendered"
    return re.sub(r"\s+", " ", m.group(1)).strip()


def test_street_shown_once():
    text = address_text(render())
    assert text.count(STREET) == 1, f"street repeated: {text!r}"


def test_full_address_in_order():
    text = address_text(render())
    assert re.search(r"السعودية,\s*الرياض,\s*العارض,\s*" + STREET, text), text
