import pytest

from test_inquiry_728_oos_markup import in_stock_product, make_env


def render_card(product_class):
    product = in_stock_product()
    product["product_class"] = product_class
    env = make_env()
    env.globals["url_for"] = lambda name, **kw: f"/{name}/{kw.get('slug', '')}"
    return env.get_template("components/products/product-card.jinja").render(
        product=product, store={"name": "Test Store", "settings": {}}, session={"lang": "en"},
    )


def test_dynamic_bundle_card_links_to_product_page():
    html = render_card("dynamic_bundle")
    assert 'data-add-to-cart="prod-1"' not in html
    assert "data-open-quick-view" not in html
    assert '<a href="/product_details/test-service" class="btn' in html
    assert "Select options" in html


@pytest.mark.parametrize("product_class", [None, "voucher"])
def test_simple_product_card_still_adds_to_cart(product_class):
    assert 'data-add-to-cart="prod-1"' in render_card(product_class)
