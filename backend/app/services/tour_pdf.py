"""Generate concise, right-to-left PDF packages for tours."""
# ruff: noqa: E501

from __future__ import annotations

import re
from datetime import date, datetime, timedelta
from html import escape, unescape
from io import BytesIO
from pathlib import Path
from types import SimpleNamespace
from zoneinfo import ZoneInfo

import arabic_reshaper
from anyio import to_thread
from bidi.algorithm import get_display
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader
from reportlab.platypus import CondPageBreak, Image, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.tour_stage_types import normalize_tour_stage_type
from app.models import Tour
from app.services.excel_pricing import _gregorian_to_jalali

_TAG_PATTERN = re.compile(r"<[^>]+>")
_BREAK_PATTERN = re.compile(r"<\s*br\s*/?\s*>", re.IGNORECASE)
_PARAGRAPH_PATTERN = re.compile(r"</\s*p\s*>", re.IGNORECASE)
_FONT_NAME = "Samim"
_BOLD_FONT_NAME = "Samim-Bold"
_MUTED = colors.HexColor("#5B6B84")
_NAVY = colors.HexColor("#102644")
_TABLE_BLUE = colors.HexColor("#1E357E")
_PALE_CYAN = colors.HexColor("#EAFBFC")
_ACCENT = colors.HexColor("#DE4E8D")
_LIGHT_BLUE = colors.HexColor("#EEF4FF")
_BORDER = colors.HexColor("#D9E3F5")
_TEHRAN_TIMEZONE = ZoneInfo("Asia/Tehran")


def _font_path(name: str) -> Path:
    return Path(__file__).resolve().parents[1] / "assets" / "fonts" / name


def _register_fonts() -> None:
    if _FONT_NAME not in pdfmetrics.getRegisteredFontNames():
        pdfmetrics.registerFont(TTFont(_FONT_NAME, str(_font_path("Samim.ttf"))))
        pdfmetrics.registerFont(
            TTFont(_BOLD_FONT_NAME, str(_font_path("Samim-Bold.ttf")))
        )


def _plain_text(value: object | None) -> str:
    if value is None:
        return ""
    text = _BREAK_PATTERN.sub("\n", str(value))
    text = _PARAGRAPH_PATTERN.sub("\n", text)
    return unescape(_TAG_PATTERN.sub("", text)).replace("\r", "").strip()


def _rtl(value: object | None) -> str:
    text = _plain_text(value)
    if not text:
        return ""
    return "<br/>".join(
        escape(get_display(arabic_reshaper.reshape(line))) if line else "&nbsp;"
        for line in text.split("\n")
    )


def _price(value: object | None, currency: object | None) -> str:
    if value is None:
        return "-"
    try:
        rendered = f"{value:,.0f}"
    except (TypeError, ValueError):
        rendered = str(value)
    labels = {"IRT": "تومان", "IRR": "ریال", "USD": "دلار", "EUR": "یورو"}
    unit = str(currency or "").upper()
    return f"{rendered} {labels.get(unit, unit)}".strip()


def _price_pair(amount, currency, flight, flight_currency) -> str:
    price = _price(amount, currency)
    return f"{price} + {_price(flight, flight_currency)}" if amount is not None and flight and flight > 0 else price


def _time(value: object | None) -> str:
    return str(value)[:5] if value else "-"


def _date_label(value: date | None) -> str:
    return _gregorian_to_jalali(value) if value else "-"


def _return_date(departure):
    if departure.return_date or not departure.departure_date or departure.nights is None:
        return departure.return_date
    return departure.departure_date + timedelta(days=departure.nights)


def _flight_label(tour: Tour, departure, returning: bool) -> str:
    prefix = "return_" if returning else "outbound_"
    fallback = "return_" if returning else ""
    parts = [
        getattr(departure, f"{prefix}{field}", None) or getattr(tour, f"{fallback}{field}", None)
        for field in ("airline_name", "flight_number", "origin_airport", "destination_airport", "departure_time", "arrival_time")
    ]
    airline, number, origin, destination, takeoff, arrival = parts
    city = getattr(tour.destination, "title", None)
    route = " به ".join(filter(None, [origin or (city if returning else tour.origin), destination or (tour.origin if returning else city)]))
    times = f"{_time(takeoff)} تا {_time(arrival)}" if takeoff or arrival else None
    return "\n".join(filter(None, [route, " · ".join(filter(None, [airline, number])), times]))


def _generated_at_jalali() -> str:
    """Return the PDF generation date in Tehran's local Jalali calendar."""
    now = datetime.now(_TEHRAN_TIMEZONE)
    return f"{_gregorian_to_jalali(now.date())} · {now:%H:%M}"


def _right_to_left_table(
    headers: list[str],
    rows: list[list[object | None]],
    widths: list[float],
) -> tuple[list[str], list[list[object | None]], list[float]]:
    """Put the first logical column at the visual right edge of the table."""
    return (
        list(reversed(headers)),
        [list(reversed(row)) for row in rows],
        list(reversed(widths)),
    )


async def create_tour_package_pdf(
    session: AsyncSession, tour: Tour, *, include_internal_note: bool, departure_id: int | None = None
) -> bytes:
    """Render the operational tour package in a worker thread.

    The session argument remains for route compatibility. Images are intentionally
    excluded from this compact package.
    """
    del session
    return await to_thread.run_sync(
        render_tour_package_pdf, tour, include_internal_note, departure_id
    )


def combined_pdf_variants(tour: Tour, departure_id: int | None = None) -> list[SimpleNamespace]:
    """Project dated prices into PDF rows without mutating the saved packages."""
    departures = {item.id: item for item in tour.departures}
    variants = []
    has_dated_prices = any(package.departure_prices for package in tour.combined_packages)
    fields = (
        "double",
        "single",
        "child_with_bed",
        "child_without_bed",
        "infant",
        "regular_flight",
        "child_without_bed_flight",
    )
    for package in tour.combined_packages:
        base = {
            f"{field}_{suffix}": getattr(package, f"{field}_{suffix}")
            for field in fields
            for suffix in ("price", "currency")
        }
        base.update(
            {
                f"add_flight_to_{field}": getattr(package, f"add_flight_to_{field}")
                for field in fields[:5]
            }
        )
        base.update(title=package.title, hotels=package.hotels)
        for occupancy in ("double", "single"):
            base[f"{occupancy}_flight_price"] = getattr(
                package, f"{occupancy}_flight_price", None
            )
        if not package.departure_prices:
            if departure_id is not None and has_dated_prices:
                continue
            base["add_flight_to_child_with_bed"] = False
            base["add_flight_to_infant"] = False
            base["add_flight_to_child_without_bed"] = bool(
                package.add_flight_to_child_without_bed
                and package.child_without_bed_flight_price
            )
            variants.append(
                SimpleNamespace(
                    **base,
                    child_with_bed_flight_price=None,
                    child_with_bed_flight_currency="IRT",
                )
            )
            continue
        for rate in package.departure_prices:
            departure = departures.get(rate.departure_id)
            if departure is None or (departure_id is not None and departure.id != departure_id):
                continue
            values = dict(base)
            for occupancy in ("double", "single"):
                values[f"{occupancy}_flight_price"] = getattr(
                    rate, f"{occupancy}_flight_price", None
                )
            for field in (*fields[:6], "child_with_bed_flight"):
                for suffix in ("price", "currency"):
                    values[f"{field}_{suffix}"] = getattr(rate, f"{field}_{suffix}")
            values.update(
                title=f"{package.title} · {_gregorian_to_jalali(departure.departure_date) if departure.departure_date else departure.label}",
                add_flight_to_double=True,
                add_flight_to_single=True,
                add_flight_to_child_with_bed=bool(
                    rate.child_with_bed_flight_price
                    and (rate.child_with_bed_flight_currency or "IRT").strip().upper()
                    not in {"IRT", "IRR", "RIAL", "TOMAN", "TMN"}
                ),
                add_flight_to_child_without_bed=False,
                add_flight_to_infant=False,
                child_without_bed_flight_price=None,
            )
            variants.append(SimpleNamespace(**values))
    return variants


def render_tour_package_pdf(tour: Tour, include_internal_note: bool, departure_id: int | None = None) -> bytes:
    """Render schedule, flight, hotel, and pricing data into an A4 PDF."""
    _register_fonts()
    departures = [item for item in tour.departures if departure_id is None or item.id == departure_id]
    selected = departures[0] if departure_id is not None and departures else None
    buffer = BytesIO()
    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=1.35 * cm,
        leftMargin=1.35 * cm,
        topMargin=2.15 * cm,
        bottomMargin=1.45 * cm,
        title=f"پکیج تور {tour.title}",
        author="جهان باستان",
    )
    base = getSampleStyleSheet()
    body = ParagraphStyle(
        "TourPackageBody",
        parent=base["BodyText"],
        fontName=_FONT_NAME,
        fontSize=9.25,
        leading=15,
        alignment=TA_RIGHT,
        textColor=colors.HexColor("#19355D"),
    )
    title = ParagraphStyle(
        "TourPackageTitle",
        parent=body,
        fontName=_BOLD_FONT_NAME,
        fontSize=21,
        leading=29,
        textColor=_NAVY,
    )
    heading = ParagraphStyle(
        "TourPackageHeading",
        parent=body,
        fontName=_BOLD_FONT_NAME,
        fontSize=12,
        leading=18,
        spaceBefore=11,
        spaceAfter=6,
        textColor=_TABLE_BLUE,
    )
    table_header = ParagraphStyle(
        "TourPackageTableHeader",
        parent=body,
        fontName=_BOLD_FONT_NAME,
        fontSize=7.5,
        leading=12,
        alignment=TA_CENTER,
        textColor=colors.white,
    )
    table_cell = ParagraphStyle(
        "TourPackageTableCell",
        parent=body,
        fontSize=7.5,
        leading=12,
        textColor=colors.HexColor("#44516A"),
    )
    muted = ParagraphStyle(
        "TourPackageMuted",
        parent=body,
        fontSize=7,
        leading=11,
        textColor=_MUTED,
    )
    centered = ParagraphStyle("PackageCentered", parent=table_cell, alignment=TA_CENTER)
    fact_value = ParagraphStyle("PackageFact", parent=body, fontName=_BOLD_FONT_NAME, fontSize=10, leading=16, textColor=_TABLE_BLUE)
    story: list[object] = []

    def paragraph(value: object | None, style: ParagraphStyle = body) -> Paragraph:
        return Paragraph(_rtl(value) or "-", style)

    def add_table(
        section_title: str,
        headers: list[str],
        rows: list[list[object | None]],
        widths: list[float],
        text_columns: int = 0,
    ) -> None:
        if not rows:
            return
        story.extend([CondPageBreak(72), paragraph(section_title, heading)])
        headers, rows, widths = _right_to_left_table(headers, rows, widths)
        data = [[paragraph(header, table_header) for header in headers]]
        data.extend(
            [
                paragraph(value if value not in (None, "") else "-", table_cell if index >= len(row) - text_columns else centered)
                for index, value in enumerate(row)
            ]
            for row in rows
        )
        scale = min(1, (document.width - 12) / sum(widths))
        rendered = Table(data, colWidths=[width * scale for width in widths], repeatRows=1, hAlign="RIGHT")
        rendered.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), _TABLE_BLUE),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, _LIGHT_BLUE]),
                    ("GRID", (0, 0), (-1, -1), 0.55, _BORDER),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("ALIGN", (0, 0), (-1, -1), "RIGHT"),
                    ("TOPPADDING", (0, 0), (-1, -1), 7),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                    ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ]
            )
        )
        story.append(rendered)

    content_width = document.width - 12
    brand_name = ParagraphStyle("PackageBrand", parent=body, fontName=_BOLD_FONT_NAME, fontSize=15, leading=21, textColor=_NAVY)
    page_title = ParagraphStyle("PackageTourTitle", parent=title, fontSize=19, leading=27)
    brand_logo = Path(__file__).resolve().parents[1] / "assets" / "tour-pdf-logo.png"
    logo_cell = ""
    if brand_logo.is_file():
        pixels_wide, pixels_high = ImageReader(str(brand_logo)).getSize()
        logo_height = 1.25 * cm
        logo_cell = Image(str(brand_logo), width=logo_height * pixels_wide / pixels_high, height=logo_height, mask="auto")
    brand = Table(
        [[[paragraph("جهان باستان", brand_name), paragraph("آژانس گردشگری", muted)], logo_cell]],
        colWidths=[4.15 * cm, 1.65 * cm],
    )
    brand.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "MIDDLE")]))
    banner = Table(
        [[[paragraph("پکیج تور", muted), paragraph(tour.title, page_title)], brand]],
        colWidths=[content_width - 6.5 * cm, 6.5 * cm],
        hAlign="RIGHT",
    )
    banner.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), colors.white),
        ("LINEBELOW", (0, 0), (-1, -1), 2.3, _NAVY),
        ("LINEBELOW", (1, 0), (1, -1), 2.3, _ACCENT),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 13),
    ]))
    story.extend([banner, Spacer(1, 0.42 * cm)])

    selected_nights = selected.nights if selected and selected.nights is not None else tour.stay_nights
    duration = selected_nights + 1 if selected and selected.nights is not None else tour.duration_days
    facts = [
        ("مقصد", getattr(tour.destination, "title", None)),
        ("مبدأ", tour.origin),
        ("مدت سفر", f"{duration} روز" if duration else None),
        ("حمل و نقل", tour.transportation or ("هواپیما" if tour.airline_name else None)),
        ("ایرلاین", (selected.outbound_airline_name if selected else None) or tour.airline_name),
        ("امتیاز", f"{tour.rating_score} از ۵" if tour.rating_score is not None else None),
    ]
    if include_internal_note:
        facts.extend([
            ("نوع تور", tour.tour_type),
            ("قیمت پایه", _price(tour.price_amount, tour.currency) if tour.price_amount else None),
            ("پرواز در پکیج", "بله" if tour.flight_included else "خیر"),
            ("ترانسفر فرودگاهی", "بله" if tour.airport_transfer_included else "خیر"),
        ])
    cells = [[paragraph(label, muted), paragraph(value, fact_value)] for label, value in facts]
    cells += [""] * (-len(cells) % 3)
    facts_grid = Table(
        [list(reversed(cells[i:i + 3])) for i in range(0, len(cells), 3)],
        colWidths=[content_width / 3] * 3,
        hAlign="RIGHT",
    )
    facts_grid.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), _LIGHT_BLUE),
        ("GRID", (0, 0), (-1, -1), 0.55, _BORDER),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
    ]))
    story.append(facts_grid)

    def add_detail_row(label: str, value: str) -> None:
        row = Table([[paragraph(value, fact_value), paragraph(label, muted)]],
                    colWidths=[content_width * 0.58, content_width * 0.42], hAlign="RIGHT")
        row.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), _PALE_CYAN),
            ("BOX", (0, 0), (-1, -1), 0.55, _BORDER),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("TOPPADDING", (0, 0), (-1, -1), 7),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
        ]))
        story.extend([Spacer(1, 0.38 * cm), row])

    add_detail_row("تاریخ و ساعت تهیه فایل", _generated_at_jalali())
    if tour.flight_price_amount:
        add_detail_row("هزینه جداگانه پرواز", _price(tour.flight_price_amount, tour.flight_price_currency))

    flight_rows: list[list[object | None]] = []
    if any(
        [
            tour.airline_name,
            tour.flight_number,
            tour.origin_airport,
            tour.destination_airport,
            tour.departure_time,
        ]
    ):
        flight_rows.append(
            [
                "پرواز رفت",
                tour.airline_name,
                tour.flight_number,
                f"{tour.origin_airport or '-'} به {tour.destination_airport or '-'}",
                _time(tour.departure_time),
                _time(getattr(tour, "arrival_time", None)),
            ]
        )
    if any(
        [
            tour.return_airline_name,
            tour.return_flight_number,
            tour.return_origin_airport,
            tour.return_destination_airport,
            tour.return_departure_time,
        ]
    ):
        flight_rows.append(
            [
                "پرواز برگشت",
                tour.return_airline_name,
                tour.return_flight_number,
                f"{tour.return_origin_airport or '-'} به {tour.return_destination_airport or '-'}",
                _time(tour.return_departure_time),
                _time(tour.return_arrival_time),
            ]
        )
    if not departures:
        add_table(
            "اطلاعات پرواز",
            ["مسیر", "ایرلاین", "شماره", "فرودگاه ها", "حرکت", "رسیدن"],
            flight_rows,
            [2.25 * cm, 2.55 * cm, 2.1 * cm, 4.7 * cm, 2.25 * cm, 2.25 * cm],
        )

    if departures:
        status_labels = {"open": "قابل رزرو", "sold_out": "تکمیل ظرفیت", "closed": "بسته", "cancelled": "لغوشده"}
        add_table(
            "بازه انتخاب‌شده و اطلاعات مسیر" if selected else "تاریخ‌های برگزاری و اطلاعات مسیر",
            ["تاریخ حرکت", "تاریخ پایان", "ظرفیت", "وضعیت", "مسیر رفت", "مسیر برگشت"],
            [
                [
                    _date_label(departure.departure_date),
                    _date_label(_return_date(departure)),
                    departure.capacity_remaining if departure.capacity_remaining is not None else departure.capacity_total,
                    "تکمیل ظرفیت" if departure.capacity_remaining == 0 else status_labels.get(departure.booking_status, departure.booking_status),
                    _flight_label(tour, departure, False),
                    _flight_label(tour, departure, True),
                ]
                for departure in departures
            ],
            [2.25 * cm, 2.25 * cm, 1.65 * cm, 2.1 * cm, 4.975 * cm, 4.975 * cm],
        )
        departure_hotel_rows: list[list[object | None]] = []
        for departure in departures:
            for offer in departure.hotel_prices:
                if not include_internal_note and (not offer.is_available or offer.capacity_remaining == 0):
                    continue
                child_currency = offer.child_with_bed_currency or offer.package_currency
                local_units = {"IRR", "IRT", "RIAL", "TOMAN", "TMN"}
                child_flight = offer.child_with_bed_flight_price
                departure_hotel_rows.append(
                    [
                        f"{offer.hotel.name} ({offer.hotel.star_rating} ستاره)" if selected and offer.hotel.star_rating else offer.hotel.name if selected else f"{departure.label} | {offer.hotel.name}",
                        " / ".join(filter(None, [offer.room_type, offer.service_type])),
                        _price_pair(offer.double_price, offer.double_currency or offer.package_currency, offer.double_flight_price if offer.double_flight_price is not None else offer.flight_price_per_person, offer.flight_currency),
                        _price_pair(offer.single_price, offer.single_currency or offer.package_currency, offer.single_flight_price if offer.single_flight_price is not None else offer.flight_price_per_person, offer.flight_currency),
                        _price_pair(offer.child_with_bed_price, child_currency, child_flight if (child_currency or "").upper() not in local_units else None, offer.child_with_bed_flight_currency),
                        _price_pair(offer.child_without_bed_price, offer.child_without_bed_currency, child_flight if (offer.child_without_bed_currency or "").upper() not in local_units else None, offer.child_with_bed_flight_currency),
                        _price(offer.infant_price, offer.infant_currency),
                    ]
                )
        add_table(
            "جدول قیمت هتل‌ها",
            [
                "نام هتل" if selected else "تاریخ و هتل",
                "اتاق / خدمات",
                "دو تخته",
                "یک تخته",
                "کودک با تخت",
                "کودک\nبدون تخت",
                "نوزاد",
            ],
            departure_hotel_rows,
            [4.6 * cm, 4.0 * cm, 1.8 * cm, 1.8 * cm, 2.1 * cm, 2.1 * cm, 1.7 * cm],
            text_columns=2,
        )

    combined_packages = combined_pdf_variants(tour, departure_id)
    if combined_packages:
        add_table(
            "پکیج های اقامت ترکیبی",
            ["هتل‌ها و خدمات", "دو تخته", "یک تخته", "کودک با تخت", "کودک\nبدون تخت", "نوزاد"],
            [
                [
                    "\n".join(
                        f"{assignment.hotel.name} ({assignment.nights} شب"
                        f"{f'، {assignment.board_type}' if assignment.board_type else ''}"
                        f"{f'، {assignment.room_type}' if getattr(assignment, 'room_type', None) else ''})"
                        for assignment in package.hotels
                    ),
                    _price(package.double_price, package.double_currency),
                    _price(package.single_price, package.single_currency),
                    _price(
                        package.child_with_bed_price,
                        package.child_with_bed_currency,
                    ),
                    _price(
                        package.child_without_bed_price,
                        package.child_without_bed_currency,
                    ),
                    _price(package.infant_price, package.infant_currency),
                ]
                for package in combined_packages
            ],
            [6.45 * cm, 2.35 * cm, 2.35 * cm, 2.35 * cm, 2.35 * cm, 2.35 * cm],
            text_columns=1,
        )
        add_table(
            "هزینه پرواز پکیج های ترکیبی",
            ["عنوان", "پرواز عادی", "پرواز کودک با تخت / بی تخت", "اعمال پرواز برای"],
            [
                [
                    package.title,
                    "دو تخته: "
                    + _price(
                        package.double_flight_price
                        if package.double_flight_price is not None
                        else package.regular_flight_price,
                        package.regular_flight_currency,
                    )
                    + " / یک تخته: "
                    + _price(
                        package.single_flight_price
                        if package.single_flight_price is not None
                        else package.regular_flight_price,
                        package.regular_flight_currency,
                    ),
                    "با تخت: "
                    + _price(
                        package.child_with_bed_flight_price,
                        package.child_with_bed_flight_currency,
                    )
                    + " / بی تخت: "
                    + _price(
                        None
                        if not package.add_flight_to_child_without_bed
                        else (
                            package.child_without_bed_flight_price
                            if package.child_without_bed_flight_price is not None
                            else package.regular_flight_price
                        ),
                        (
                            package.child_without_bed_flight_currency
                            if package.child_without_bed_flight_price is not None
                            else package.regular_flight_currency
                        ),
                    ),
                    "، ".join(
                        label
                        for enabled, label in (
                            (
                                package.add_flight_to_double and package.double_price,
                                "دو تخته",
                            ),
                            (
                                package.add_flight_to_single and package.single_price,
                                "یک تخته",
                            ),
                            (
                                package.add_flight_to_child_with_bed
                                and package.child_with_bed_price,
                                "کودک با تخت",
                            ),
                            (
                                package.add_flight_to_child_without_bed
                                and package.child_without_bed_price,
                                "کودک بی تخت",
                            ),
                            (
                                package.add_flight_to_infant and package.infant_price,
                                "نوزاد",
                            ),
                        )
                        if enabled
                    ),
                ]
                for package in combined_packages
            ],
            [4.0 * cm, 3.6 * cm, 4.2 * cm, 6.3 * cm],
        )

    if tour.hotel_packages:
        add_table(
            "پکیج های اقامت",
            ["هتل", "اقامت", "دو تخته", "یک تخته", "کودک با تخت", "کودک\nبدون تخت", "نوزاد"],
            [
                [
                    f"{package.hotel.name} | {package.hotel.star_rating or '-'} ستاره",
                    " | ".join(
                        part
                        for part in [
                            f"{package.nights} شب" if package.nights else None,
                            package.board_type,
                        ]
                        if part
                    ),
                    _price(package.double_price, package.currency),
                    _price(package.single_price, package.currency),
                    _price(package.child_with_bed_price, package.currency),
                    _price(package.child_without_bed_price, package.currency),
                    _price(getattr(package, "infant_price", None), package.currency),
                ]
                for package in tour.hotel_packages
            ],
            [3.8 * cm, 2.4 * cm, 2.4 * cm, 2.4 * cm, 2.4 * cm, 2.4 * cm, 2.4 * cm],
        )
    elif tour.hotel:
        add_table(
            "هتل تور",
            ["هتل", "درجه", "آدرس"],
            [
                [
                    tour.hotel.name,
                    f"{tour.hotel.star_rating or '-'} ستاره",
                    tour.hotel.address,
                ]
            ],
            [4.8 * cm, 2.8 * cm, 10.7 * cm],
        )

    if tour.itinerary_days:
        add_table(
            "برنامه روزانه سفر",
            ["روز", "عنوان", "شرح برنامه"],
            [
                [f"روز {item.day_number}", item.title, item.description]
                for item in tour.itinerary_days
            ],
            [1.5 * cm, 4.0 * cm, 12.8 * cm],
        )
    elif tour.itinerary:
        add_table("برنامه سفر", ["شرح برنامه"], [[tour.itinerary]], [18.3 * cm])

    if tour.travel_legs:
        add_table(
            "مسیرهای سفر",
            ["وسیله", "تاریخ", "مبدا", "مقصد", "حرکت", "رسیدن"],
            [
                [
                    " | ".join(
                        part
                        for part in [
                            item.title,
                            normalize_tour_stage_type(item.stage_type),
                            item.transportation,
                            item.travel_class,
                            f"{item.duration_minutes} دقیقه"
                            if item.duration_minutes
                            else None,
                            f"{item.baggage_allowance_kg} کیلو بار"
                            if item.baggage_allowance_kg
                            else None,
                        ]
                        if part
                    ),
                    _date_label(item.departure_date),
                    f"{item.origin or '-'} {item.origin_terminal or ''}".strip(),
                    f"{item.destination or '-'} {item.destination_terminal or ''}".strip(),
                    _time(item.departure_time),
                    _time(item.arrival_time),
                ]
                for item in tour.travel_legs
            ],
            [2.4 * cm, 2.6 * cm, 3.5 * cm, 3.5 * cm, 3.15 * cm, 3.15 * cm],
        )

    if tour.required_documents:
        lines = [line.strip() for line in _plain_text(tour.required_documents).splitlines() if line.strip()]
        add_table("مدارک لازم", ["ردیف", "مدرک"], [[index, line] for index, line in enumerate(lines, 1)],
                  [1.3 * cm, 16.8 * cm], text_columns=2)

    for section_title, column_title, value in [
        ("خدمات تور", "خدمات", tour.included_services),
        ("شرایط اقساط", "شرایط", tour.installment_terms),
        ("قوانین لغو و استرداد", "قوانین", tour.refund_policy),
        ("توضیحات تکمیلی", "توضیحات", tour.tour_notes),
    ]:
        if include_internal_note and value:
            add_table(section_title, [column_title], [[value]], [18.3 * cm], text_columns=1)
    if include_internal_note and tour.internal_note:
        add_table(
            "یادداشت داخلی مدیران", ["یادداشت"], [[tour.internal_note]], [18.3 * cm]
        )

    def page_frame(canvas: object, doc: object) -> None:
        canvas.saveState()  # type: ignore[attr-defined]
        canvas.setFont(_BOLD_FONT_NAME, 9)  # type: ignore[attr-defined]
        canvas.setFillColor(_NAVY)  # type: ignore[attr-defined]
        canvas.drawRightString(
            19.5 * cm, 28.75 * cm, _rtl("جهان باستان | اطلاعات پکیج")
        )  # type: ignore[attr-defined]
        canvas.setStrokeColor(_BORDER)  # type: ignore[attr-defined]
        canvas.setLineWidth(0.5)  # type: ignore[attr-defined]
        canvas.line(1.35 * cm, 28.42 * cm, 19.65 * cm, 28.42 * cm)  # type: ignore[attr-defined]
        canvas.setFont(_FONT_NAME, 8)  # type: ignore[attr-defined]
        canvas.setFillColor(_MUTED)  # type: ignore[attr-defined]
        canvas.drawRightString(19.5 * cm, 0.82 * cm, _rtl("جهان باستان | پکیج تور"))  # type: ignore[attr-defined]
        canvas.drawString(1.35 * cm, 0.82 * cm, str(doc.page))  # type: ignore[attr-defined]
        canvas.restoreState()  # type: ignore[attr-defined]

    document.build(story, onFirstPage=page_frame, onLaterPages=page_frame)
    return buffer.getvalue()
