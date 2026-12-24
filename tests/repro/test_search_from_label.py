"""Store 3058705 repro: Arabic instant search must say "من", so layout.jinja has to hand search.js a translated `from`.

Run: uv run --with jinja2 --with pytest --with playwright python -m pytest tests/repro/test_search_from_label.py -q
"""
from test_mobile_pagination_overflow import render


def test_layout_passes_translated_from_to_search():
    html = render("ar", "rtl", translate={"From": "من"}.get)
    assert 'from: "من"' in html.split("window.productTranslations", 1)[1].split("};", 1)[0]


def test_layout_keeps_from_untranslated_in_english():
    html = render("en", "ltr")
    assert 'from: "From"' in html.split("window.productTranslations", 1)[1].split("};", 1)[0]
