"""Read the public tour projection and write only the brand's editorial overlay."""

from datetime import datetime
from urllib.parse import quote

from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings

# One eligible public departure per product, following dated_tours()'s date
# and floating-room selection rules. Never return the raw commercial snapshot.
PUBLIC_TOURS = """
    SELECT DISTINCT ON (p->>'kind', p->>'resourceId')
        p->>'kind' AS kind, p->>'resourceId' AS product_id,
        CASE WHEN p->>'kind' = 'tour' THEN p->>'resourceId'
             ELSE (p->>'id') || '-' || (room->>'roomCode') END AS departure_id,
        coalesce(p->'presentation'->>'title', p->'tour'->>'name',
            p->'tour'->'package'->>'name',
            p->'floatingTour'->'package'->>'name') AS source_title,
        coalesce(p->'tour'->>'startsOn', room->>'checkIn') AS starts_on,
        coalesce(p->'tour'->>'endsOn', room->>'checkOut') AS ends_on,
        (p->>'salesStopped')::boolean AS sales_stopped,
        r.revision, r.received_at,
        e.title, e.summary, e.description
    FROM rubi_catalog_receipt r
    CROSS JOIN LATERAL jsonb_array_elements(r.snapshot->'data') AS items(p)
    LEFT JOIN LATERAL jsonb_array_elements(CASE
        WHEN p->>'kind' = 'floating-tour'
            AND jsonb_typeof(p->'floatingRooms') = 'array'
        THEN p->'floatingRooms' ELSE '[]'::jsonb END) AS rooms(room) ON true
    LEFT JOIN avina_tour_editorial e ON e.kind = p->>'kind'
        AND e.resource_id = p->>'resourceId'
    WHERE r.site = 'jahan-bastan' AND p->'enabled' = 'true'::jsonb
      AND NOT coalesce(e.hidden, false)
      AND NOT coalesce((p->>'previewOnly')::boolean, false)
      AND ((p->>'kind' = 'tour' AND p->'tour'->>'endsOn'
            >= to_char(now() at time zone 'Asia/Tehran', 'YYYY-MM-DD'))
        OR (p->>'kind' = 'floating-tour' AND room->>'roomCode' ~ '^[a-f0-9]{64}$'
            AND room->>'checkIn' >= to_char(now() at time zone 'Asia/Tehran',
                                           'YYYY-MM-DD')))
    ORDER BY p->>'kind', p->>'resourceId', starts_on, departure_id
"""


def public_url(path: str) -> str:
    return get_settings().PUBLIC_SITE_URL.rstrip("/") + path


async def context(session: AsyncSession) -> dict:
    receipt = (
        await session.execute(
            text("""
        SELECT revision, received_at FROM rubi_catalog_receipt
        WHERE site = 'jahan-bastan'
    """)
        )
    ).one_or_none()
    return {
        "resourceId": "catalog",
        "url": None,
        "version": str(receipt.revision) if receipt else None,
        "data": {
            "site": "jahan-bastan",
            "revision": str(receipt.revision) if receipt else None,
            "receivedAt": receipt.received_at.isoformat() if receipt else None,
        },
    }


async def tour(session: AsyncSession, key: str, *, lock: bool = False) -> dict:
    kind, _, product_id = key.partition(":")
    if kind not in {"tour", "floating-tour"} or not product_id:
        raise HTTPException(404, "Unknown SEO resource")
    args = {"kind": kind, "product_id": product_id}
    if lock:
        # Keep eligibility stable through the write. Materialise a default overlay
        # and lock the same row normal administrative updates write.
        await session.execute(
            text("""
            SELECT revision FROM rubi_catalog_receipt
            WHERE site = 'jahan-bastan' FOR SHARE
        """)
        )
        await session.execute(
            text("""
            INSERT INTO avina_tour_editorial(kind,resource_id)
            VALUES (:kind,:product_id) ON CONFLICT DO NOTHING
        """),
            args,
        )
        await session.execute(
            text("""
            SELECT title FROM avina_tour_editorial
            WHERE kind=:kind AND resource_id=:product_id FOR UPDATE
        """),
            args,
        )
    row = (
        (
            await session.execute(
                text(f"""
        SELECT * FROM ({PUBLIC_TOURS}) t
        WHERE kind=:kind AND product_id=:product_id
    """),
                args,
            )
        )
        .mappings()
        .one_or_none()
    )
    if row is None:
        raise HTTPException(404, "Tour is not in the current public catalog")
    return dict(row)


def tour_fields(row: dict) -> dict:
    return {
        "title": row["title"],
        "summary": row["summary"],
        "body": row["description"],
    }


def tour_data(row: dict) -> dict:
    return {
        **tour_fields(row),
        "kind": "tour",
        "state": "published",
        "sourceTitle": row["source_title"],
        "title": row["title"] or row["source_title"],
        "startsOn": row["starts_on"],
        "endsOn": row["ends_on"],
        "salesStopped": row["sales_stopped"],
        "revision": str(row["revision"]),
        "receivedAt": datetime.isoformat(row["received_at"]),
    }


def tour_url(row: dict) -> str:
    return public_url(f"/tours/departures/{quote(row['departure_id'], safe='')}/")


async def write_tour(session: AsyncSession, row: dict, fields: dict) -> None:
    limits = {"title": 180, "body": 20000, "summary": 300}
    if not fields or set(fields) - limits.keys():
        raise HTTPException(422, "Only title, summary and body can be edited")
    for field, value in fields.items():
        if value is not None and (
            not isinstance(value, str) or len(value) > limits[field]
        ):
            raise HTTPException(422, f"Invalid {field}")
    values = {**tour_fields(row), **fields}
    await session.execute(
        text("""
        UPDATE avina_tour_editorial
        SET title=:title, summary=:summary, description=:body
        WHERE kind=:kind AND resource_id=:product_id
    """),
        {**values, "kind": row["kind"], "product_id": row["product_id"]},
    )
