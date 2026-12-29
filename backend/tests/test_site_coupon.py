import asyncio
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import AsyncMock

from fastapi import HTTPException

from app.services.site_coupon import confirmed_coupon, preview_coupon


class TestCoupon(TestCase):
    def setUp(self):
        self.erp = AsyncMock()
        self.valid = dict(code="SAVE", gross="1000", discount="200", net="800")
        self.erp.preview_coupon.return_value = {"data": self.valid}
        self.lines = [SimpleNamespace(currency_code="IRR", amount="1000.00")]

    def test_preview_and_confirm(self):
        for service in ("TOUR", "FLIGHT"):
            result = asyncio.run(
                preview_coupon(self.erp, "SAVE", "test", self.lines, service)
            )
            self.erp.preview_coupon.assert_awaited_with(
                {"phone": "test", "gross": "1000", "code": "SAVE", "service": service}
            )
            self.assertEqual(result, self.valid)
            self.assertEqual(
                asyncio.run(
                    confirmed_coupon(self.erp, result, "test", self.lines, service)
                ),
                dict(code="SAVE", discount="200", phone="test"),
            )

    def test_reject_unsafe_quotes(self):
        for phone, totals in [
            (None, self.lines),
            ("test", []),
            ("test", self.lines + [SimpleNamespace(currency_code="EUR", amount="1")]),
        ]:
            with self.assertRaises(HTTPException):
                asyncio.run(preview_coupon(self.erp, "SAVE", phone, totals, "TOUR"))
        self.erp.preview_coupon.assert_not_awaited()

    def test_mismatch(self):
        for invalid in [
            dict(gross="1500"),
            dict(net="1"),
            dict(discount="-1"),
            dict(discount="100.2"),
            dict(code=None),
        ]:
            self.erp.preview_coupon.return_value = {"data": self.valid | invalid}
            with self.assertRaises(HTTPException):
                asyncio.run(
                    preview_coupon(self.erp, "SAVE", "test", self.lines, "FLIGHT")
                )

    def test_missing_coupon_returns_friendly_message(self):
        from app.integrations.avina import AvinaError

        self.erp.preview_coupon.side_effect = AvinaError(
            "coupon_not_found", "کد تخفیف پیدا نشد.", retryable=False, status=400
        )
        with self.assertRaises(HTTPException) as error:
            asyncio.run(preview_coupon(self.erp, "MISSING", "test", self.lines, "TOUR"))
        self.assertEqual(error.exception.detail, "کد تخفیف پیدا نشد.")

    def test_changed_discount(self):
        with self.assertRaises(HTTPException) as error:
            asyncio.run(
                confirmed_coupon(
                    self.erp,
                    self.valid | {"discount": "201"},
                    "test",
                    self.lines,
                    "TOUR",
                )
            )
        self.assertEqual(error.exception.status_code, 409)


class TestReviewRoutes(TestCase):
    def test_flight_review_uses_server_quote_and_session_phone(self):
        from unittest.mock import patch

        from app.api.routes.erp_checkout import review_erp_flight_checkout
        from app.schemas.erp_checkout import (
            ErpFlightCheckoutCreate,
            ErpFlightQuoteLine,
            ErpFlightQuoteReview,
        )

        flight = SimpleNamespace(product_ids=["flight-1"])
        review = ErpFlightQuoteReview(
            quote_version="a" * 64,
            totals=[ErpFlightQuoteLine(currency_code="IRR", amount="1000")],
            fares=[],
        )
        payload = ErpFlightCheckoutCreate(
            productIds=["flight-1"],
            passengerIds=[7],
            quoteVersion="a" * 64,
            coupon={"code": "SAVE"},
        )
        client = AsyncMock()
        client.preview_coupon.return_value = {
            "data": dict(code="SAVE", gross="1000", discount="200", net="800")
        }
        with (
            patch(
                "app.api.routes.erp_checkout.rubi_catalog.all_flights",
                AsyncMock(return_value=[flight]),
            ),
            patch("app.api.routes.erp_checkout.ErpFlightCheckoutService") as service,
            patch("app.api.routes.erp_checkout.avina_client", client),
        ):
            service.return_value.review = AsyncMock(return_value=review)
            result = asyncio.run(
                review_erp_flight_checkout(
                    SimpleNamespace(state=SimpleNamespace(verified_phone="test")),
                    payload,
                    None,
                    SimpleNamespace(id=1),
                    None,
                )
            )
        self.assertEqual(result.coupon["net"], "800")
        client.preview_coupon.assert_awaited_once_with(
            dict(code="SAVE", phone="test", gross="1000", service="FLIGHT")
        )

    def test_stale_review_never_calls_preview(self):
        from unittest.mock import patch

        from app.api.routes.erp_checkout import review_erp_flight_checkout
        from app.schemas.erp_checkout import (
            ErpFlightCheckoutCreate,
            ErpFlightQuoteReview,
        )

        flight = SimpleNamespace(product_ids=["flight-1"])
        review = ErpFlightQuoteReview(quote_version="b" * 64, totals=[], fares=[])
        payload = ErpFlightCheckoutCreate(
            productIds=["flight-1"],
            passengerIds=[7],
            quoteVersion="a" * 64,
            coupon={"code": "SAVE"},
        )
        client = AsyncMock()
        with (
            patch(
                "app.api.routes.erp_checkout.rubi_catalog.all_flights",
                AsyncMock(return_value=[flight]),
            ),
            patch("app.api.routes.erp_checkout.ErpFlightCheckoutService") as service,
            patch("app.api.routes.erp_checkout.avina_client", client),
        ):
            service.return_value.review = AsyncMock(return_value=review)
            with self.assertRaises(HTTPException) as error:
                asyncio.run(
                    review_erp_flight_checkout(
                        SimpleNamespace(state=SimpleNamespace(verified_phone="test")),
                        payload,
                        None,
                        SimpleNamespace(id=1),
                        None,
                    )
                )
        self.assertEqual(error.exception.status_code, 409)
        client.preview_coupon.assert_not_awaited()
