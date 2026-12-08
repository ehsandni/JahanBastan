"""Generate concise, right-to-left PDF packages for tours."""
# ruff: noqa: E501

from __future__ import annotations

import re
from datetime import date, datetime, timedelta
from html import escape, unescape
from io import BytesIO
from math import cos, pi, sin
from pathlib import Path
from types import SimpleNamespace
from zoneinfo import ZoneInfo

import arabic_reshaper
from anyio import to_thread
from bidi.algorithm import get_display
from PIL import Image as PILImage
from reportlab.graphics.shapes import Drawing, Polygon
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.lib.utils import ImageReader, simpleSplit
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import (
    CondPageBreak,
    Image,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.tour_stage_types import normalize_tour_stage_type
from app.models import MediaAsset, SiteSetting, Tour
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
_PERSIAN_DIGITS = str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹")
_PUBLIC_HEADER = colors.HexColor("#EEF4FA")
_PUBLIC_STRIPE = colors.HexColor("#315B80")
_PUBLIC_AIRLINE_BAND = colors.HexColor("#DCE8F3")
_PUBLIC_ROUTE = colors.HexColor("#7395B4")
_PUBLIC_COLUMN_HEADER = colors.HexColor("#EAF1F5")
_PUBLIC_ROW = colors.HexColor("#F2F5F8")
_PUBLIC_STARS = colors.HexColor("#E49B09")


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
    return (
        f"{price} + {_price(flight, flight_currency)}"
        if amount is not None and flight and flight > 0
        else price
    )


def _time(value: object | None) -> str:
    return str(value)[:5] if value else "-"


def _date_label(value: date | None) -> str:
    return _gregorian_to_jalali(value) if value else "-"


def _return_date(departure):
    if (
        departure.return_date
        or not departure.departure_date
        or departure.nights is None
    ):
        return departure.return_date
    return departure.departure_date + timedelta(days=departure.nights)


def _flight_label(tour: Tour, departure, returning: bool) -> str:
    prefix = "return_" if returning else "outbound_"
    fallback = "return_" if returning else ""
    parts = [
        getattr(departure, f"{prefix}{field}", None)
        or getattr(tour, f"{fallback}{field}", None)
        for field in (
            "airline_name",
            "flight_number",
            "origin_airport",
            "destination_airport",
            "departure_time",
            "arrival_time",
        )
    ]
    airline, number, origin, destination, takeoff, arrival = parts
    city = getattr(tour.destination, "title", None)
    route = " به ".join(
        filter(
            None,
            [
                origin or (city if returning else tour.origin),
                destination or (tour.origin if returning else city),
            ],
        )
    )
    times = f"{_time(takeoff)} تا {_time(arrival)}" if takeoff or arrival else None
    return "\n".join(
        filter(None, [route, " · ".join(filter(None, [airline, number])), times])
    )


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
    session: AsyncSession,
    tour: Tour,
    *,
    include_internal_note: bool,
    departure_id: int | None = None,
) -> bytes:
    """Render a tour package using the selected departure and public branding."""
    airline_logo: Path | None = None
    phone = None
    if not include_internal_note:
        departures = tour.departures
        featured_departure = next(
            (item for item in departures if item.id == departure_id), None
        )
        if featured_departure is None and len(departures) == 1:
            featured_departure = departures[0]
        logo_id = (
            getattr(featured_departure, "outbound_airline_logo_image_id", None)
            or tour.airline_logo_image_id
        )
        if logo_id is not None:
            asset = await session.get(MediaAsset, logo_id)
            if asset is not None:
                root = await to_thread.run_sync(Path(get_settings().MEDIA_ROOT).resolve)
                path = await to_thread.run_sync((root / asset.storage_key).resolve)
                if root in path.parents:
                    airline_logo = path
        settings = await session.get(SiteSetting, 1)
        phone = settings.phone if settings else None
    return await to_thread.run_sync(
        render_tour_package_pdf,
        tour,
        include_internal_note,
        departure_id,
        airline_logo,
        phone,
    )


def combined_pdf_variants(
    tour: Tour, departure_id: int | None = None
) -> list[SimpleNamespace]:
    """Project dated prices into PDF rows without mutating the saved packages."""
    departures = {item.id: item for item in tour.departures}
    variants = []
    has_dated_prices = any(
        package.departure_prices for package in tour.combined_packages
    )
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
            if departure is None or (
                departure_id is not None and departure.id != departure_id
            ):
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


def _public_price(value, currency, flight=None, flight_currency=None) -> str:
    def formatted(amount, unit):
        if amount is None:
            return "-"
        local_labels = {
            "IRT": "تومان",
            "TOMAN": "تومان",
            "TMN": "تومان",
            "IRR": "ریال",
            "RIAL": "ریال",
        }
        code = str(unit or "").strip().upper()
        label = local_labels.get(code, {"EUR": "یورو", "USD": "دلار"}.get(code, code))
        number = format(amount, ",f")
        if "." in number:
            number = number.rstrip("0").rstrip(".")
        return f"{number.translate(_PERSIAN_DIGITS)} {label}".strip()

    price = formatted(value, currency)
    if value is None or flight is None or flight <= 0:
        return price
    fare = formatted(flight, flight_currency)
    if (flight_currency or "").strip().upper() in {
        "IRR",
        "IRT",
        "RIAL",
        "TOMAN",
        "TMN",
    }:
        price, fare = fare, price
    return f"{price}\n+\n{fare}"


def _hotel_stars(rating: int) -> Drawing:
    count = max(0, min(5, rating))
    drawing = Drawing(count * 8, 8)
    drawing.hAlign = "CENTER"
    for index in range(count):
        points = []
        for point in range(10):
            angle = pi / 2 + point * pi / 5
            radius = 3.7 if point % 2 == 0 else 1.55
            points.extend(
                (4 + index * 8 + radius * cos(angle), 4 + radius * sin(angle))
            )
        drawing.add(Polygon(points, fillColor=_PUBLIC_STARS, strokeColor=None))
    return drawing


def _package_logo(path: Path | None) -> ImageReader | None:
    if path is not None and path.is_file():
        try:
            with PILImage.open(path) as source:
                logo = source.convert("RGBA")
            # Airline uploads can have large transparent margins around the mark.
            bounds = (
                logo.getchannel("A")
                .point(lambda opacity: 255 if opacity > 24 else 0)
                .getbbox()
            )
            if bounds:
                return ImageReader(logo.crop(bounds))
        except (OSError, ValueError):
            pass
    return None


def _public_page_frame(
    canvas: Canvas,
    doc: SimpleDocTemplate,
    *,
    tour: Tour,
    departure,
    departures,
    brand_logo: ImageReader | None,
    airline_logo: ImageReader | None,
    phone: str | None,
) -> None:
    page_width, page_height = A4
    margin = doc.leftMargin
    band_bottom = page_height - 120
    center = page_width / 2
    airline = getattr(departure, "outbound_airline_name", None) or tour.airline_name
    start = (
        departure.departure_date
        if departure
        else tour.departure_date
        if not departures
        else None
    )
    end = (
        _return_date(departure)
        if departure
        else tour.return_date
        if not departures
        else None
    )
    nights = (
        departure.nights
        if departure and departure.nights is not None
        else tour.stay_nights
    )
    days = nights + 1 if departure and nights is not None else tour.duration_days

    def text(value, x, y, *, size=9, color=_NAVY, bold=False, align="center"):
        canvas.setFont(_BOLD_FONT_NAME if bold else _FONT_NAME, size)
        canvas.setFillColor(color)
        rendered = get_display(
            arabic_reshaper.reshape(str(value).translate(_PERSIAN_DIGITS))
        )
        if align == "right":
            canvas.drawRightString(x, y, rendered)
        else:
            canvas.drawCentredString(x, y, rendered)

    def logo(asset, x, y, width, height):
        pixels_wide, pixels_high = asset.getSize()
        scale = min(width / pixels_wide, height / pixels_high)
        w, h = pixels_wide * scale, pixels_high * scale
        canvas.drawImage(asset, x - w / 2, y - h / 2, w, h, mask="auto")

    canvas.saveState()
    canvas.setFillColor(_PUBLIC_HEADER)
    canvas.rect(0, band_bottom, page_width, 120, fill=1, stroke=0)
    canvas.setFillColor(_PUBLIC_STRIPE)
    canvas.rect(0, band_bottom - 2, page_width, 2, fill=1, stroke=0)

    # Short dotted arcs frame the carrier name without crossing the date or duration.
    if airline:
        for direction in (-1, 1):
            end_x = center + direction * 151
            route = canvas.beginPath()
            route.moveTo(center + direction * 104, band_bottom + 25)
            route.curveTo(
                center + direction * 122,
                band_bottom + 25,
                center + direction * 136,
                band_bottom + 44,
                end_x,
                band_bottom + 44,
            )
            canvas.setStrokeColor(_PUBLIC_ROUTE)
            canvas.setLineWidth(0.8)
            canvas.setDash(2, 2.6)
            canvas.drawPath(route)
            canvas.setDash()
            canvas.circle(end_x, band_bottom + 44, 2.1, stroke=1, fill=0)

    brand_center = page_width - margin - 44
    if brand_logo:
        logo(brand_logo, brand_center, page_height - 36, 87, 49)
    else:
        text("جهان باستان", brand_center, page_height - 39, size=14, bold=True)
    stay = " و ".join(
        part
        for part in (f"{nights} شب" if nights else "", f"{days} روز" if days else "")
        if part
    )
    if stay:
        text("مدت اقامت", brand_center, band_bottom + 37, color=_MUTED)
        text(stay, brand_center, band_bottom + 18, size=11, bold=True)

    airline_center = margin + 44
    if airline_logo:
        logo(airline_logo, airline_center, page_height - 36, 87, 53)
    elif airline:
        text(airline, airline_center, page_height - 43, size=9, bold=True)
    if start or end:
        for index, (label, value) in enumerate((("رفت", start), ("برگشت", end))):
            if value:
                y = band_bottom + 23 - 14 * index
                text(label, airline_center + 45, y, size=9, align="right")
                text(_date_label(value), airline_center - 14, y, size=10)
    elif departures:
        text("چند تاریخ برگزاری", airline_center, band_bottom + 20, size=9)

    title_lines = simpleSplit(_plain_text(tour.title), _BOLD_FONT_NAME, 17, 306)
    for index, line in enumerate(title_lines[:2]):
        if index == 1 and len(title_lines) > 2:
            line = line.rstrip() + "…"
        text(
            line,
            center,
            page_height - (44 if len(title_lines) == 1 else 37) - index * 20,
            size=17,
            bold=True,
        )
    if airline:
        canvas.setFillColor(_PUBLIC_AIRLINE_BAND)
        canvas.roundRect(center - 96, band_bottom + 14, 192, 24, 5, fill=1, stroke=0)
        text(airline, center, band_bottom + 22, size=9)

    canvas.setStrokeColor(_BORDER)
    canvas.setLineWidth(0.55)
    canvas.line(margin, 40, page_width - margin, 40)
    text(
        "جهان باستان" + (f"  -  \u202a{phone}\u202c" if phone else ""),
        page_width - margin,
        25,
        color=_NAVY,
        align="right",
        size=8,
    )
    canvas.setFont(_FONT_NAME, 8)
    canvas.setFillColor(_NAVY)
    canvas.drawString(
        margin,
        25,
        get_display(
            arabic_reshaper.reshape(f"صفحه {doc.page}".translate(_PERSIAN_DIGITS))
        ),
    )
    canvas.drawCentredString(center, 25, "jahanbastan.ir")
    canvas.linkURL(
        "https://jahanbastan.ir/", (center - 45, 21, center + 45, 36), relative=0
    )
    canvas.restoreState()


def render_tour_package_pdf(
    tour: Tour,
    include_internal_note: bool,
    departure_id: int | None = None,
    airline_logo_path: Path | None = None,
    phone: str | None = None,
) -> bytes:
    """Render schedule, flight, hotel, and pricing data into an A4 PDF."""
    _register_fonts()
    departures = [
        item
        for item in tour.departures
        if departure_id is None or item.id == departure_id
    ]
    selected = departures[0] if departure_id is not None and departures else None
    public = not include_internal_note
    featured_departure = selected or (departures[0] if len(departures) == 1 else None)
    price_value = _public_price if public else _price
    price_pair = _public_price if public else _price_pair
    buffer = BytesIO()
    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=34 if public else 1.35 * cm,
        leftMargin=34 if public else 1.35 * cm,
        topMargin=130 if public else 2.15 * cm,
        bottomMargin=47 if public else 1.45 * cm,
        title=f"پکیج تور {tour.title}",
        author="جهان باستان",
    )
    base = getSampleStyleSheet()
    body = ParagraphStyle(
        "TourPackageBody",
        parent=base["BodyText"],
        fontName=_FONT_NAME,
        fontSize=10 if public else 9.25,
        leading=16 if public else 15,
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
        fontSize=8.75 if public else 7.5,
        leading=12,
        alignment=TA_CENTER,
        textColor=_NAVY if public else colors.white,
    )
    table_cell = ParagraphStyle(
        "TourPackageTableCell",
        parent=body,
        fontSize=8.1 if public else 7.5,
        leading=10.5 if public else 12,
        textColor=colors.HexColor("#161C25" if public else "#44516A"),
    )
    muted = ParagraphStyle(
        "TourPackageMuted",
        parent=body,
        fontSize=7,
        leading=11,
        textColor=_MUTED,
    )
    centered = ParagraphStyle("PackageCentered", parent=table_cell, alignment=TA_CENTER)
    fact_value = ParagraphStyle(
        "PackageFact",
        parent=body,
        fontName=_BOLD_FONT_NAME,
        fontSize=10,
        leading=16,
        textColor=_TABLE_BLUE,
    )
    story: list[object] = []

    def paragraph(value: object | None, style: ParagraphStyle = body) -> Paragraph:
        text = _plain_text(value)
        if public:
            text = text.translate(_PERSIAN_DIGITS)
        return Paragraph(_rtl(text) or "-", style)

    def add_table(
        section_title: str,
        headers: list[str],
        rows: list[list[object | None]],
        widths: list[float],
        text_columns: int = 0,
        show_title: bool = True,
        hotel_ratings: list[int | None] | None = None,
    ) -> None:
        if not rows:
            return
        if show_title:
            story.extend([CondPageBreak(72), paragraph(section_title, heading)])
        headers, rows, widths = _right_to_left_table(headers, rows, widths)
        data = [[paragraph(header, table_header) for header in headers]]
        for row_number, row in enumerate(rows):
            cells = [
                paragraph(
                    value, table_cell if index >= len(row) - text_columns else centered
                )
                for index, value in enumerate(row)
            ]
            if hotel_ratings and hotel_ratings[row_number]:
                cells[-1] = [cells[-1], _hotel_stars(hotel_ratings[row_number])]
            data.append(cells)
        scale = (document.width - 12) / sum(widths)
        if not public:
            scale = min(1, scale)
        rendered = Table(
            data,
            colWidths=[width * scale for width in widths],
            repeatRows=1,
            hAlign="RIGHT",
        )
        rendered.setStyle(
            TableStyle(
                [
                    (
                        "BACKGROUND",
                        (0, 0),
                        (-1, 0),
                        _PUBLIC_COLUMN_HEADER if public else _TABLE_BLUE,
                    ),
                    (
                        "ROWBACKGROUNDS",
                        (0, 1),
                        (-1, -1),
                        [colors.white, _PUBLIC_ROW if public else _LIGHT_BLUE],
                    ),
                    ("LINEBELOW", (0, 0), (-1, 0), 0.5, _BORDER)
                    if public
                    else ("GRID", (0, 0), (-1, -1), 0.55, _BORDER),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("ALIGN", (0, 0), (-1, -1), "CENTER" if public else "RIGHT"),
                    ("TOPPADDING", (0, 0), (-1, -1), 4 if public else 7),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4 if public else 7),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 4 if public else 6),
                    ("LEFTPADDING", (0, 0), (-1, -1), 4 if public else 6),
                ]
            )
        )
        story.append(rendered)

    content_width = document.width - 12
    brand_logo = Path(__file__).resolve().parents[1] / "assets" / "tour-pdf-logo.png"
    if not public:
        brand_name = ParagraphStyle(
            "PackageBrand",
            parent=body,
            fontName=_BOLD_FONT_NAME,
            fontSize=15,
            leading=21,
            textColor=_NAVY,
        )
        page_title = ParagraphStyle(
            "PackageTourTitle", parent=title, fontSize=19, leading=27
        )
        logo_cell = ""
        if brand_logo.is_file():
            pixels_wide, pixels_high = ImageReader(str(brand_logo)).getSize()
            logo_height = 1.25 * cm
            logo_cell = Image(
                str(brand_logo),
                width=logo_height * pixels_wide / pixels_high,
                height=logo_height,
                mask="auto",
            )
        brand = Table(
            [
                [
                    [
                        paragraph("جهان باستان", brand_name),
                        paragraph("آژانس گردشگری", muted),
                    ],
                    logo_cell,
                ]
            ],
            colWidths=[4.15 * cm, 1.65 * cm],
        )
        brand.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "MIDDLE")]))
        banner = Table(
            [
                [
                    [paragraph("پکیج تور", muted), paragraph(tour.title, page_title)],
                    brand,
                ]
            ],
            colWidths=[content_width - 6.5 * cm, 6.5 * cm],
            hAlign="RIGHT",
        )
        banner.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), colors.white),
                    ("LINEBELOW", (0, 0), (-1, -1), 2.3, _NAVY),
                    ("LINEBELOW", (1, 0), (1, -1), 2.3, _ACCENT),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 8),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 13),
                ]
            )
        )
        story.extend([banner, Spacer(1, 0.42 * cm)])

        selected_nights = (
            selected.nights
            if selected and selected.nights is not None
            else tour.stay_nights
        )
        duration = (
            selected_nights + 1
            if selected and selected.nights is not None
            else tour.duration_days
        )
        facts = [
            ("مقصد", getattr(tour.destination, "title", None)),
            ("مبدأ", tour.origin),
            ("مدت سفر", f"{duration} روز" if duration else None),
            (
                "حمل و نقل",
                tour.transportation or ("هواپیما" if tour.airline_name else None),
            ),
            (
                "ایرلاین",
                (selected.outbound_airline_name if selected else None)
                or tour.airline_name,
            ),
            (
                "امتیاز",
                f"{tour.rating_score} از ۵" if tour.rating_score is not None else None,
            ),
        ]
        if include_internal_note:
            facts.extend(
                [
                    ("نوع تور", tour.tour_type),
                    (
                        "قیمت پایه",
                        _price(tour.price_amount, tour.currency)
                        if tour.price_amount
                        else None,
                    ),
                    ("پرواز در پکیج", "بله" if tour.flight_included else "خیر"),
                    (
                        "ترانسفر فرودگاهی",
                        "بله" if tour.airport_transfer_included else "خیر",
                    ),
                ]
            )
        cells = [
            [paragraph(label, muted), paragraph(value, fact_value)]
            for label, value in facts
        ]
        cells += [""] * (-len(cells) % 3)
        facts_grid = Table(
            [list(reversed(cells[i : i + 3])) for i in range(0, len(cells), 3)],
            colWidths=[content_width / 3] * 3,
            hAlign="RIGHT",
        )
        facts_grid.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), _LIGHT_BLUE),
                    ("GRID", (0, 0), (-1, -1), 0.55, _BORDER),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("TOPPADDING", (0, 0), (-1, -1), 7),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
                ]
            )
        )
        story.append(facts_grid)

    def add_detail_row(label: str, value: str) -> None:
        row = Table(
            [[paragraph(value, fact_value), paragraph(label, muted)]],
            colWidths=[content_width * 0.58, content_width * 0.42],
            hAlign="RIGHT",
        )
        row.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), _PALE_CYAN),
                    ("BOX", (0, 0), (-1, -1), 0.55, _BORDER),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("TOPPADDING", (0, 0), (-1, -1), 7),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
                ]
            )
        )
        story.extend([Spacer(1, 0.38 * cm), row])

    if not public:
        add_detail_row("تاریخ و ساعت تهیه فایل", _generated_at_jalali())
    if not public and tour.flight_price_amount:
        add_detail_row(
            "هزینه جداگانه پرواز",
            _price(tour.flight_price_amount, tour.flight_price_currency),
        )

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

    def add_transport_tables() -> None:
        if not departures:
            add_table(
                "اطلاعات پرواز",
                ["مسیر", "ایرلاین", "شماره", "فرودگاه ها", "حرکت", "رسیدن"],
                flight_rows,
                [2.25 * cm, 2.55 * cm, 2.1 * cm, 4.7 * cm, 2.25 * cm, 2.25 * cm],
            )

        if departures:
            status_labels = {
                "open": "قابل رزرو",
                "sold_out": "تکمیل ظرفیت",
                "closed": "بسته",
                "cancelled": "لغوشده",
            }
            add_table(
                "بازه انتخاب‌شده و اطلاعات مسیر"
                if selected
                else "تاریخ‌های برگزاری و اطلاعات مسیر",
                [
                    "تاریخ حرکت",
                    "تاریخ پایان",
                    "ظرفیت",
                    "وضعیت",
                    "مسیر رفت",
                    "مسیر برگشت",
                ],
                [
                    [
                        _date_label(departure.departure_date),
                        _date_label(_return_date(departure)),
                        departure.capacity_remaining
                        if departure.capacity_remaining is not None
                        else departure.capacity_total,
                        "تکمیل ظرفیت"
                        if departure.capacity_remaining == 0
                        else status_labels.get(
                            departure.booking_status, departure.booking_status
                        ),
                        _flight_label(tour, departure, False),
                        _flight_label(tour, departure, True),
                    ]
                    for departure in departures
                ],
                [2.25 * cm, 2.25 * cm, 1.65 * cm, 2.1 * cm, 4.975 * cm, 4.975 * cm],
            )

    if not public:
        add_transport_tables()
    departure_hotel_rows: list[list[object | None]] = []
    if departures:
        hotel_ratings: list[int | None] = []
        for departure in departures:
            for offer in departure.hotel_prices:
                if not include_internal_note and (
                    not offer.is_available or offer.capacity_remaining == 0
                ):
                    continue
                child_currency = offer.child_with_bed_currency or offer.package_currency
                local_units = {"IRR", "IRT", "RIAL", "TOMAN", "TMN"}
                child_flight = offer.child_with_bed_flight_price
                hotel_ratings.append(offer.hotel.star_rating)
                if public:
                    hotel = (
                        offer.hotel.name
                        if featured_departure
                        else f"{_date_label(departure.departure_date)}\n{offer.hotel.name}"
                    )
                    hotel_columns = [hotel, offer.service_type, offer.room_type]
                else:
                    hotel = (
                        f"{offer.hotel.name} ({offer.hotel.star_rating} ستاره)"
                        if selected and offer.hotel.star_rating
                        else offer.hotel.name
                        if selected
                        else f"{departure.label} | {offer.hotel.name}"
                    )
                    hotel_columns = [
                        hotel,
                        " / ".join(filter(None, [offer.room_type, offer.service_type])),
                    ]
                departure_hotel_rows.append(
                    [
                        *hotel_columns,
                        price_pair(
                            offer.double_price,
                            offer.double_currency or offer.package_currency,
                            offer.double_flight_price
                            if offer.double_flight_price is not None
                            else offer.flight_price_per_person,
                            offer.flight_currency,
                        ),
                        price_pair(
                            offer.single_price,
                            offer.single_currency or offer.package_currency,
                            offer.single_flight_price
                            if offer.single_flight_price is not None
                            else offer.flight_price_per_person,
                            offer.flight_currency,
                        ),
                        price_pair(
                            offer.child_with_bed_price,
                            child_currency,
                            child_flight
                            if (child_currency or "").upper() not in local_units
                            else None,
                            offer.child_with_bed_flight_currency,
                        ),
                        price_pair(
                            offer.child_without_bed_price,
                            offer.child_without_bed_currency,
                            child_flight
                            if (offer.child_without_bed_currency or "").upper()
                            not in local_units
                            else None,
                            offer.child_with_bed_flight_currency,
                        ),
                        price_value(offer.infant_price, offer.infant_currency),
                    ]
                )
        local_price_units = (
            {
                line.split()[-1]
                for row in departure_hotel_rows
                for fare in row[3:]
                for line in fare.splitlines()
                if line.endswith((" تومان", " ریال"))
            }
            if public
            else set()
        )
        common_unit = (
            next(iter(local_price_units)) if len(local_price_units) == 1 else None
        )
        if common_unit:
            for row in departure_hotel_rows:
                row[3:] = [
                    "\n".join(
                        line.removesuffix(f" {common_unit}")
                        for line in fare.splitlines()
                    )
                    for fare in row[3:]
                ]
        add_table(
            "جدول قیمت هتل‌ها",
            [
                *(
                    [
                        "هتل" if featured_departure else "تاریخ و هتل",
                        "خدمات",
                        "نوع اتاق",
                    ]
                    if public
                    else ["نام هتل" if selected else "تاریخ و هتل", "اتاق / خدمات"]
                ),
                "اتاق دو تخته" if public else "دو تخته",
                "اتاق یک تخته" if public else "یک تخته",
                "کودک با تخت",
                "کودک\nبدون تخت",
                "نوزاد",
            ],
            departure_hotel_rows,
            [101, 49, 105, 63, 61, 60, 54, 49]
            if public
            else [4.6 * cm, 4.0 * cm, 1.8 * cm, 1.8 * cm, 2.1 * cm, 2.1 * cm, 1.7 * cm],
            text_columns=0 if public else 2,
            show_title=not public,
            hotel_ratings=hotel_ratings if public else None,
        )
        if common_unit:
            story.append(
                paragraph(
                    f"مبالغ بدون واحد در جدول هتل‌ها به {common_unit} هستند.", muted
                )
            )

    combined_packages = combined_pdf_variants(tour, departure_id)
    if combined_packages:
        add_table(
            "پکیج های اقامت ترکیبی",
            [
                "هتل‌ها و خدمات",
                "دو تخته",
                "یک تخته",
                "کودک با تخت",
                "کودک\nبدون تخت",
                "نوزاد",
            ],
            [
                [
                    "\n".join(
                        f"{assignment.hotel.name} ({assignment.nights} شب"
                        f"{f'، {assignment.board_type}' if assignment.board_type else ''}"
                        f"{f'، {assignment.room_type}' if getattr(assignment, 'room_type', None) else ''})"
                        for assignment in package.hotels
                    ),
                    price_value(package.double_price, package.double_currency),
                    price_value(package.single_price, package.single_currency),
                    price_value(
                        package.child_with_bed_price,
                        package.child_with_bed_currency,
                    ),
                    price_value(
                        package.child_without_bed_price,
                        package.child_without_bed_currency,
                    ),
                    price_value(package.infant_price, package.infant_currency),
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
                    + price_value(
                        package.double_flight_price
                        if package.double_flight_price is not None
                        else package.regular_flight_price,
                        package.regular_flight_currency,
                    )
                    + " / یک تخته: "
                    + price_value(
                        package.single_flight_price
                        if package.single_flight_price is not None
                        else package.regular_flight_price,
                        package.regular_flight_currency,
                    ),
                    "با تخت: "
                    + price_value(
                        package.child_with_bed_flight_price,
                        package.child_with_bed_flight_currency,
                    )
                    + " / بی تخت: "
                    + price_value(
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
            [
                "هتل",
                "اقامت",
                "دو تخته",
                "یک تخته",
                "کودک با تخت",
                "کودک\nبدون تخت",
                "نوزاد",
            ],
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
                    price_value(package.double_price, package.currency),
                    price_value(package.single_price, package.currency),
                    price_value(package.child_with_bed_price, package.currency),
                    price_value(package.child_without_bed_price, package.currency),
                    price_value(
                        getattr(package, "infant_price", None), package.currency
                    ),
                ]
                for package in tour.hotel_packages
            ],
            [3.8 * cm, 2.4 * cm, 2.4 * cm, 2.4 * cm, 2.4 * cm, 2.4 * cm, 2.4 * cm],
        )
    elif tour.hotel and (not public or not (departure_hotel_rows or combined_packages)):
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

    def add_text_section(section_title: str, values) -> None:
        lines = [
            line
            for value in values
            for line in _plain_text(value).splitlines()
            if line.strip()
        ]
        if not lines:
            return
        story.extend([CondPageBreak(54), paragraph(section_title, heading)])
        for line in lines:
            # Shape each line independently to preserve right-to-left reading order when it wraps.
            logical_lines = simpleSplit(
                line, body.fontName, body.fontSize, content_width - 8
            )
            story.append(paragraph("\n".join(logical_lines)))

    if public:
        story.extend(
            [
                Spacer(1, 7),
                paragraph(f"زمان تهیه نرخ‌نامه: {_generated_at_jalali()}", muted),
            ]
        )
        if tour.flight_price_amount:
            story.append(
                paragraph(
                    f"هزینه جداگانه پرواز: {price_value(tour.flight_price_amount, tour.flight_price_currency)}",
                    muted,
                )
            )
        if tour.itinerary_days:
            add_text_section(
                "برنامه سفر",
                (
                    " - ".join(
                        filter(
                            None,
                            [
                                f"روز {item.day_number}",
                                item.title,
                                _plain_text(item.description),
                            ],
                        )
                    )
                    for item in sorted(
                        tour.itinerary_days, key=lambda entry: entry.day_number
                    )
                ),
            )
        elif tour.itinerary:
            add_text_section("برنامه سفر", [tour.itinerary])
        elif tour.travel_legs:
            add_text_section(
                "برنامه سفر",
                (
                    " - ".join(
                        filter(
                            None,
                            [
                                item.title,
                                " به ".join(
                                    filter(None, [item.origin, item.destination])
                                ),
                                _date_label(item.departure_date)
                                if item.departure_date
                                else None,
                            ],
                        )
                    )
                    for item in tour.travel_legs
                ),
            )
        elif featured_departure:
            add_text_section(
                "برنامه سفر",
                (
                    " - ".join(
                        filter(
                            None,
                            [
                                "مسیر برگشت" if returning else "مسیر رفت",
                                " · ".join(
                                    _flight_label(
                                        tour, featured_departure, returning
                                    ).splitlines()
                                ),
                            ],
                        )
                    )
                    for returning in (False, True)
                    if not returning or _return_date(featured_departure)
                ),
            )
        add_text_section("مدارک لازم", [tour.required_documents])
        add_text_section("قوانین سفر", [tour.refund_policy, tour.tour_notes])
        add_text_section("خدمات تور", [tour.included_services])
        add_text_section("شرایط اقساط", [tour.installment_terms])
        if (
            not featured_departure
            or tour.itinerary_days
            or tour.itinerary
            or tour.travel_legs
        ):
            add_transport_tables()

    if not public and tour.itinerary_days:
        add_table(
            "برنامه روزانه سفر",
            ["روز", "عنوان", "شرح برنامه"],
            [
                [f"روز {item.day_number}", item.title, item.description]
                for item in tour.itinerary_days
            ],
            [1.5 * cm, 4.0 * cm, 12.8 * cm],
        )
    elif not public and tour.itinerary:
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

    if not public and tour.required_documents:
        lines = [
            line.strip()
            for line in _plain_text(tour.required_documents).splitlines()
            if line.strip()
        ]
        add_table(
            "مدارک لازم",
            ["ردیف", "مدرک"],
            [[index, line] for index, line in enumerate(lines, 1)],
            [1.3 * cm, 16.8 * cm],
            text_columns=2,
        )

    for section_title, column_title, value in [
        ("خدمات تور", "خدمات", tour.included_services),
        ("شرایط اقساط", "شرایط", tour.installment_terms),
        ("قوانین لغو و استرداد", "قوانین", tour.refund_policy),
        ("توضیحات تکمیلی", "توضیحات", tour.tour_notes),
    ]:
        if include_internal_note and value:
            add_table(
                section_title, [column_title], [[value]], [18.3 * cm], text_columns=1
            )
    if include_internal_note and tour.internal_note:
        add_table(
            "یادداشت داخلی مدیران", ["یادداشت"], [[tour.internal_note]], [18.3 * cm]
        )

    def admin_page_frame(canvas: Canvas, doc: SimpleDocTemplate) -> None:
        canvas.saveState()
        canvas.setFont(_BOLD_FONT_NAME, 9)
        canvas.setFillColor(_NAVY)
        canvas.drawRightString(
            19.5 * cm, 28.75 * cm, _rtl("جهان باستان | اطلاعات پکیج")
        )
        canvas.setStrokeColor(_BORDER)
        canvas.setLineWidth(0.5)
        canvas.line(1.35 * cm, 28.42 * cm, 19.65 * cm, 28.42 * cm)
        canvas.setFont(_FONT_NAME, 8)
        canvas.setFillColor(_MUTED)
        canvas.drawRightString(19.5 * cm, 0.82 * cm, _rtl("جهان باستان | پکیج تور"))
        canvas.drawString(1.35 * cm, 0.82 * cm, str(doc.page))
        canvas.restoreState()

    if public:
        brand_asset = _package_logo(brand_logo)
        airline_asset = _package_logo(airline_logo_path)

        def page_frame(canvas: Canvas, doc: SimpleDocTemplate) -> None:
            _public_page_frame(
                canvas,
                doc,
                tour=tour,
                departure=featured_departure,
                departures=departures,
                brand_logo=brand_asset,
                airline_logo=airline_asset,
                phone=phone,
            )

    else:
        page_frame = admin_page_frame
    document.build(story, onFirstPage=page_frame, onLaterPages=page_frame)
    return buffer.getvalue()
