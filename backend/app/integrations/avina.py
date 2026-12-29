"""Authenticated server-only client for Avina's site-commerce boundary."""

import asyncio
import re
from decimal import Decimal, InvalidOperation
from typing import Any, cast
from uuid import UUID

import httpx

from app.core.config import get_settings


class AvinaError(RuntimeError):
    def __init__(self, code: str, message: str, *, retryable: bool, status: int = 502):
        super().__init__(message)
        self.code = code
        self.retryable = retryable
        self.status = status


_CONTRACT_STATUSES = {
    "DRAFT",
    "PENDING_CONFIRMATION",
    "CONFIRMED",
    "SENT_TO_RESERVATIONS",
    "IN_PROGRESS",
    "COMPLETED",
    "CANCELLED",
}


def contract_identifier(identifier: object) -> str | None:
    if not isinstance(identifier, str):
        return None
    try:
        contract_id = UUID(identifier)
    except ValueError:
        return None
    return str(contract_id) if contract_id.int else None


def linked_contract_number(
    identifier: object, number: object, status: object
) -> str | None:
    if (
        not contract_identifier(identifier)
        or type(number) not in (str, int)
        or not isinstance(status, str)
        or status not in _CONTRACT_STATUSES
    ):
        return None
    display = str(number).strip()
    if not re.fullmatch(r"[0-9]{1,40}", display) or not display.lstrip("0"):
        return None
    return display


def contract_receipt(response: dict[str, Any], external_id: str) -> dict[str, Any]:
    data = response.get("data")
    if isinstance(data, dict):
        identifier = data.get("contractId")
        number = linked_contract_number(
            identifier, data.get("contractNumber"), data.get("status")
        )
        if (
            number is not None
            and data.get("externalId") == external_id
            and data.get("siteCode", "jahan-bastan") == "jahan-bastan"
        ):
            return {
                **data,
                "contractId": contract_identifier(identifier),
                "contractNumber": number,
            }
    raise AvinaError(
        "invalid_contract_receipt", "شماره قرارداد از آوینا تأیید نشد.", retryable=True
    )


def person_payload(
    *,
    first_name: str,
    last_name: str,
    birth_date: str | None,
    national_id: str | None = None,
    passport_number: str | None = None,
    passport_expiry: str | None = None,
    passport_first: str | None = None,
    passport_last: str | None = None,
    gender: str | None = None,
    nationality: str | None = None,
    role: str,
) -> dict[str, Any]:
    value: dict[str, Any] = {
        "kind": "person",
        "firstName": first_name,
        "lastName": last_name,
        "displayName": f"{first_name} {last_name}".strip(),
        "roles": [role],
    }
    optional = {
        "birthDate": birth_date,
        "nationalId": national_id,
        "passportNumber": passport_number,
        "passportExpiryDate": passport_expiry,
        "passportFirstName": passport_first,
        "passportLastName": passport_last,
        "gender": {"male": "M", "female": "F"}.get(gender or ""),
        "nationalityCode": nationality,
    }
    value.update({key: item for key, item in optional.items() if item})
    return value


class AvinaClient:
    """Keep credentials and Nora cookies on the server and out of logs."""

    site = "jahan-bastan"

    def __init__(self, client: httpx.AsyncClient | None = None) -> None:
        settings = get_settings()
        self._url = str(settings.AVINA_ERP_API_URL or "").rstrip("/")
        self._username = (
            settings.AVINA_ERP_USERNAME.get_secret_value()
            if settings.AVINA_ERP_USERNAME
            else ""
        )
        self._password = (
            settings.AVINA_ERP_PASSWORD.get_secret_value()
            if settings.AVINA_ERP_PASSWORD
            else ""
        )
        self._client = client or httpx.AsyncClient(
            timeout=settings.AVINA_ERP_TIMEOUT_SECONDS,
            follow_redirects=False,
            headers={"Accept": "application/json", "x-nora-site-commerce": "1"},
        )
        self._login_lock = asyncio.Lock()

    @property
    def configured(self) -> bool:
        return bool(self._url and self._username and self._password)

    async def _login(self) -> None:
        if not self.configured:
            raise AvinaError(
                "erp_not_configured",
                "اتصال ERP برای ثبت پیش‌نویس تنظیم نشده است.",
                retryable=False,
                status=503,
            )
        async with self._login_lock:
            try:
                response = await self._client.post(
                    f"{self._url}/iam/auth/login",
                    json={"username": self._username, "password": self._password},
                )
            except httpx.TimeoutException as error:
                raise AvinaError(
                    "erp_timeout", "ERP پاسخ نداد.", retryable=True
                ) from error
            except httpx.HTTPError as error:
                raise AvinaError(
                    "erp_unavailable", "ارتباط با ERP برقرار نشد.", retryable=True
                ) from error
            if response.status_code >= 400:
                raise AvinaError(
                    "erp_authentication_failed",
                    "احراز هویت ERP ناموفق بود.",
                    retryable=response.status_code >= 500,
                    status=503,
                )

    async def request(
        self, method: str, path: str, *, payload: dict[str, Any] | None = None
    ) -> dict[str, Any]:
        return cast(
            dict[str, Any],
            await self._request(
                method,
                f"sales/site-commerce/v1/{self.site}/{path.lstrip('/')}",
                payload,
            ),
        )

    async def preview_coupon(self, payload: dict[str, Any]) -> dict[str, Any]:
        return cast(
            dict[str, Any],
            await self._request(
                "POST",
                "sales/site-commerce/v1/jahan-bastan/coupons/preview",
                payload,
                commerce_coupon=True,
            ),
        )

    async def recruitment_application(
        self,
        application_id: str,
        application: str,
        files: dict[str, tuple[str, bytes, str]],
    ) -> dict[str, Any]:
        return cast(
            dict[str, Any],
            await self._request(
                "POST",
                f"sales/site-commerce/v1/{self.site}/recruitment/applications/{application_id}",
                None,
                multipart={"application": (None, application), **files},
            ),
        )

    async def insurance_pdf(self, external_id: str, policy_id: str) -> bytes:
        path = (
            f"sales/site-commerce/v1/{self.site}/orders/{external_id}"
            f"/tour-insurance/{policy_id}"
        )
        return cast(bytes, await self._request("GET", path, None, pdf=True))

    async def support(
        self, method: str, path: str = "", *, payload: dict[str, Any] | None = None
    ) -> dict[str, Any]:
        return cast(
            dict[str, Any],
            await self._request(
                method,
                f"customer-affairs/sites/jahanbastan/tickets{path}",
                payload,
                bearer=True,
            ),
        )

    async def _request(
        self,
        method: str,
        path: str,
        payload: dict[str, Any] | None,
        *,
        multipart: dict[str, Any] | None = None,
        bearer: bool = False,
        commerce_coupon: bool = False,
        pdf: bool = False,
    ) -> dict[str, Any] | bytes:
        if not self.configured:
            await self._login()
        url = f"{self._url}/{path}"
        for attempt in range(2):
            if not self._client.cookies.get("nora_access"):
                await self._login()
            token = self._client.cookies.get("nora_access")
            headers = {"Authorization": f"Bearer {token}"} if bearer and token else None
            if commerce_coupon:
                headers = {"X-Nora-Site-Commerce": "1"}
            try:
                response = await self._client.request(
                    method, url, json=payload, files=multipart, headers=headers
                )
            except httpx.TimeoutException as error:
                raise AvinaError(
                    "erp_timeout", "ERP پاسخ نداد.", retryable=True
                ) from error
            except httpx.HTTPError as error:
                raise AvinaError(
                    "erp_unavailable", "ارتباط با ERP برقرار نشد.", retryable=True
                ) from error
            if response.status_code == 401 and attempt == 0:
                self._client.cookies.delete("nora_access")
                continue
            if response.status_code >= 400:
                if commerce_coupon and response.status_code in {400, 404, 422}:
                    try:
                        error = response.json().get("error", {})
                    except ValueError:
                        error = {}
                    if (
                        isinstance(error, dict)
                        and error.get("message") == "کد تخفیف پیدا نشد."
                    ):
                        raise AvinaError(
                            "coupon_not_found",
                            "کد تخفیف پیدا نشد.",
                            retryable=False,
                            status=response.status_code,
                        )
                retryable = response.status_code >= 500 or response.status_code == 429
                code = "erp_conflict" if response.status_code == 409 else "erp_rejected"
                raise AvinaError(
                    code,
                    "ERP درخواست ثبت پیش‌نویس را نپذیرفت.",
                    retryable=retryable,
                    status=503 if retryable else response.status_code,
                )
            if pdf:
                if (
                    response.headers.get("content-type", "").split(";")[0]
                    != "application/pdf"
                    or not response.content.startswith(b"%PDF-")
                    or len(response.content) > 20 * 1024 * 1024
                ):
                    raise AvinaError(
                        "erp_invalid_response", "بیمه‌نامه معتبر نبود.", retryable=False
                    )
                return response.content
            try:
                value = response.json()
            except ValueError as error:
                raise AvinaError(
                    "erp_invalid_response", "پاسخ ERP معتبر نبود.", retryable=True
                ) from error
            if not isinstance(value, dict):
                raise AvinaError(
                    "erp_invalid_response", "پاسخ ERP معتبر نبود.", retryable=True
                )
            return value
        raise AvinaError(
            "erp_authentication_failed", "احراز هویت ERP ناموفق بود.", retryable=False
        )

    async def quote(
        self, product_ids: list[str], birth_dates: list[str]
    ) -> list[dict[str, Any]]:
        response = await self.request(
            "POST",
            "flight-quote",
            payload={"productIds": product_ids, "birthDates": birth_dates},
        )
        data = response.get("data")
        if not isinstance(data, list) or len(data) != len(product_ids):
            raise AvinaError("erp_invalid_quote", "نرخ ERP معتبر نبود.", retryable=True)
        try:
            valid = all(
                isinstance(item, dict)
                and Decimal(str(item.get("amount"))).is_finite()
                and Decimal(str(item.get("amount"))) >= 0
                and bool(re.fullmatch(r"[A-Z]{3}", str(item.get("currencyCode"))))
                for item in data
            )
        except (InvalidOperation, TypeError, ValueError):
            valid = False
        if not valid:
            raise AvinaError("erp_invalid_quote", "نرخ ERP معتبر نبود.", retryable=True)
        return data

    async def catalog(self) -> list[dict[str, Any]]:
        data = (await self.request("GET", "catalog")).get("data")
        if not isinstance(data, list) or not all(
            isinstance(item, dict) for item in data
        ):
            raise AvinaError(
                "erp_invalid_catalog", "فهرست محصولات آوینا معتبر نبود.", retryable=True
            )
        return data

    async def buyer(self, account_id: int, payload: dict[str, Any]) -> dict[str, Any]:
        return await self.request("PUT", f"buyer-profile/{account_id}", payload=payload)

    async def person(self, payload: dict[str, Any]) -> dict[str, Any]:
        return await self.request("POST", "people", payload=payload)

    async def saved_person(self, payload: dict[str, Any]) -> dict[str, Any]:
        return await self.request("POST", "people/saved", payload=payload)

    async def check_people(
        self, passengers: list[dict[str, Any]]
    ) -> list[dict[str, Any]] | None:
        try:
            result = await self.request(
                "POST", "people/check", payload={"passengers": passengers}
            )
        except AvinaError as error:
            if error.status == 404:
                # Older Avina builds support drafts but lack the read-only identity API.
                return None
            raise
        items = result.get("data")
        if (
            not isinstance(items, list)
            or len(items) != len(passengers)
            or any(
                not isinstance(item, dict)
                or type(item.get("index")) is not int
                or item["index"] != index
                or type(item.get("valid")) is not bool
                for index, item in enumerate(items)
            )
        ):
            raise AvinaError(
                "erp_invalid_identity_check",
                "پاسخ بررسی هویت آوینا معتبر نبود.",
                retryable=True,
            )
        return items

    async def draft(self, external_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        return await self.request("POST", f"orders/{external_id}", payload=payload)

    async def status(self, external_id: str) -> dict[str, Any]:
        return await self.request("GET", f"orders/{external_id}")


avina_client = AvinaClient()
