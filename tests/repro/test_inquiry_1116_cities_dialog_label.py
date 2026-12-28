"""INQUIRY-1116 repro: Arabic stores must see "أخرى (عدد المدن: N)" in the shipping cities dialog.

shipping-payment.js reads the group name and count text from the dialog's data attributes, so the real
components/shipping-payment/cities-dialog.jinja must emit them through `_()` and the Arabic catalog must translate them.

Run: uv run -q --with jinja2 --with pytest python -m pytest tests/repro/test_inquiry_1116_cities_dialog_label.py -q
"""
import re

from test_inquiry_728_oos_markup import ROOT, make_env

PO = ROOT / "locale/ar/LC_MESSAGES/messages.po"


def render(catalog=None):
    env = make_env()
    if catalog is not None:
        env.globals["_"] = lambda s, *a, **k: catalog.get(s, s)
    return env.get_template("components/shipping-payment/cities-dialog.jinja").render()


def arabic_catalog():
    return dict(re.findall(r'^msgid "(.+)"\nmsgstr "(.+)"$', PO.read_text(), re.M))


def test_dialog_emits_arabic_group_label_and_count_pattern():
    html = render(arabic_catalog())
    assert 'data-other-label="أخرى"' in html
    assert 'data-cities-count-pattern="(عدد المدن: {count})"' in html


def test_dialog_falls_back_to_english_msgids_without_translation():
    html = render({})
    assert 'data-other-label="Other"' in html
    assert 'data-cities-count-pattern="({count} cities)"' in html
