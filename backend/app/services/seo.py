"""Transactional site connector used by the Rubi SEO worker."""

import hashlib
import json
from typing import Any, Literal

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Article, ArticleCategory
from app.schemas.editorial_management import ArticleUpdate, ArticleWrite
from app.services import editorial_management_commands as editorial
from app.services import seo_catalog

ARTICLE_FIELDS = {
    "title": "title",
    "slug": "slug",
    "summary": "excerpt",
    "body": "body",
    "category": "category",
    "authorName": "author_name",
    "metaTitle": "meta_title",
    "metaDescription": "meta_description",
}


class SeoRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    site: Literal["jahan-bastan"]
    requestId: str | None = Field(default=None, min_length=1, max_length=160)
    resourceId: str | None = Field(default=None, min_length=1, max_length=240)
    expectedVersion: str | None = Field(default=None, min_length=1, max_length=160)
    data: dict[str, Any] = Field(default_factory=dict)


def digest(value: Any) -> str:
    packed = json.dumps(
        value, ensure_ascii=False, sort_keys=True, separators=(",", ":")
    )
    return hashlib.sha256(packed.encode()).hexdigest()


def allowed(data: dict, fields: set) -> None:
    if data.keys() - fields:
        raise HTTPException(422, "Unsupported SEO field")


async def article(session: AsyncSession, key: str, *, lock: bool = False) -> Article:
    raw_id = key.removeprefix("article:")
    if (
        raw_id == key
        or not raw_id.isascii()
        or not raw_id.isdecimal()
        or len(raw_id) > 18
    ):
        raise HTTPException(404, "Unknown article")
    stmt = select(Article).where(Article.id == int(raw_id))
    if lock:
        stmt = stmt.with_for_update()
    row = await session.scalar(stmt)
    if row is None:
        raise HTTPException(404, "Article not found")
    return row


def article_result(row: Article) -> dict:
    key = f"article:{row.id}"
    data = {field: getattr(row, attr) for field, attr in ARTICLE_FIELDS.items()}
    data.update(kind="article", state=row.status.value)
    return {
        "resourceId": key,
        "version": digest([key, data, row.updated_at.isoformat()]),
        "url": seo_catalog.public_url(f"/articles/{row.slug}/"),
        "data": data,
    }


def tour_result(key: str, row: dict) -> dict:
    return {
        "resourceId": key,
        "url": seo_catalog.tour_url(row),
        "version": digest([key, seo_catalog.tour_fields(row)]),
        "data": seo_catalog.tour_data(row),
    }


async def read(session: AsyncSession, key: str) -> dict:
    if key.startswith("article:"):
        return article_result(await article(session, key))
    return tour_result(key, await seo_catalog.tour(session, key))


async def inventory(session: AsyncSession, data: dict) -> dict:
    allowed(data, {"cursor", "limit"})
    cursor = data.get("cursor") or ""
    limit = data.get("limit", 25)
    if not isinstance(cursor, str) or len(cursor) > 240 or type(limit) is not int:
        raise HTTPException(422, "Invalid page")
    if not 1 <= limit <= 100:
        raise HTTPException(422, "Invalid page size")
    # Keep one snapshot for both the index and its projected records.
    await session.execute(text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ"))
    ids = list(
        await session.scalars(
            text(f"""
        SELECT key FROM (
            SELECT 'article:' || id::text AS key FROM articles
            WHERE status='published'
            UNION ALL
            SELECT kind || ':' || product_id FROM ({seo_catalog.PUBLIC_TOURS}) t
        ) inventory WHERE key > :after ORDER BY key LIMIT :count
    """),
            {"after": cursor, "count": limit + 1},
        )
    )
    return {
        "items": [await read(session, key) for key in ids[:limit]],
        "nextCursor": ids[limit - 1] if len(ids) > limit else None,
    }


async def draft(session: AsyncSession, payload: SeoRequest) -> dict:
    if payload.resourceId or payload.expectedVersion:
        raise HTTPException(422, "A new draft cannot target an existing resource")
    data = payload.data.copy()
    if (
        data.pop("kind", "article") != "article"
        or data.pop("state", "draft") != "draft"
    ):
        raise HTTPException(422, "Expected an article draft")
    allowed(data, set(ARTICLE_FIELDS))
    if "category" not in data:
        data["category"] = await session.scalar(
            select(ArticleCategory.name).order_by(ArticleCategory.id).limit(1)
        )
    data.setdefault("authorName", "تحریریه جهان باستان")
    values = {ARTICLE_FIELDS[k]: v for k, v in data.items()}
    created = await editorial.create_article(
        ArticleWrite(**values), session, None, None
    )
    return article_result(await article(session, f"article:{created.id}"))


async def previous(session: AsyncSession, key: str, version: str, data: dict) -> dict:
    allowed(data, {"changeId"})
    change_id = data.get("changeId")
    if not isinstance(change_id, str) or not 1 <= len(change_id) <= 160:
        raise HTTPException(422, "Expected changeId")
    row = (
        await session.execute(
            text("""
        SELECT result,previous_fields FROM seo_operations WHERE request_id=:rid
    """),
            {"rid": change_id},
        )
    ).one_or_none()
    if row is None or row.result["resourceId"] != key:
        raise HTTPException(404, "Unknown change for this resource")
    if row.result["version"] != version:
        raise HTTPException(409, "The resource has changed since that operation")
    if not row.previous_fields:
        raise HTTPException(409, "No earlier editable fields for this operation")
    return row.previous_fields


async def change(session: AsyncSession, op: str, payload: SeoRequest) -> tuple:
    if op == "draft":
        return await draft(session, payload), {}
    key = payload.resourceId
    if not key or not payload.expectedVersion:
        raise HTTPException(422, "resourceId and expectedVersion are required")
    is_article = key.startswith("article:")
    if is_article:
        row = await article(session, key, lock=True)
        old = article_result(row)
        before = old["data"]
    else:
        tour = await seo_catalog.tour(session, key, lock=True)
        old = tour_result(key, tour)
        before = seo_catalog.tour_fields(tour)
    if old["version"] != payload.expectedVersion:
        raise HTTPException(409, "Version conflict")
    fields = payload.data.copy()
    if op == "rollback":
        fields = await previous(session, key, old["version"], fields)
    elif op == "publish":
        if not is_article or before["state"] != "draft":
            raise HTTPException(409, "Only a draft article can be published")
        allowed(fields, set())
        fields = {"state": "published"}
    else:
        if fields.get("kind") == old["data"]["kind"]:
            fields.pop("kind")
        allowed(
            fields, set(ARTICLE_FIELDS) if is_article else {"title", "body", "summary"}
        )
        if not fields:
            raise HTTPException(422, "No change requested")
    saved = {k: before[k] for k in fields}
    if is_article:
        values = {ARTICLE_FIELDS.get(k, "status"): v for k, v in fields.items()}
        for name, value in values.items():
            if value is None and name not in {"meta_title", "meta_description"}:
                raise HTTPException(422, f"Invalid null {name}")
        await editorial.update_article(
            row.id, ArticleUpdate(**values), session, None, None
        )
    else:
        await seo_catalog.write_tour(session, tour, fields)
    return await read(session, key), saved


async def run_operation(session: AsyncSession, op: str, payload: SeoRequest) -> dict:
    if op == "receipt":
        if (
            not payload.requestId
            or payload.data
            or payload.resourceId
            or payload.expectedVersion
        ):
            raise HTTPException(422, "A receipt lookup takes only requestId")
        result = await session.scalar(
            text("SELECT result FROM seo_operations WHERE request_id=:rid"),
            {"rid": payload.requestId},
        )
        if result is None:
            raise HTTPException(404, "Receipt not found")
        return result
    if op == "inventory":
        return await inventory(session, payload.data)
    if op == "context" and not payload.resourceId:
        return await seo_catalog.context(session)
    if op in {"read", "context"}:
        if not payload.resourceId:
            raise HTTPException(422, "resourceId required")
        return await read(session, payload.resourceId)
    if op not in {"draft", "update", "publish", "rollback"} or not payload.requestId:
        raise HTTPException(422, "Known mutation and requestId are required")
    fingerprint = digest([op, payload.model_dump()])
    async with session.begin():
        await session.execute(
            text("""
            SELECT pg_advisory_xact_lock(hashtextextended(:rid, 41735))
        """),
            {"rid": payload.requestId},
        )
        receipt = (
            await session.execute(
                text("""
            SELECT fingerprint,result FROM seo_operations WHERE request_id=:rid
        """),
                {"rid": payload.requestId},
            )
        ).one_or_none()
        if receipt:
            if receipt.fingerprint != fingerprint:
                raise HTTPException(
                    409, "requestId already used for a different request"
                )
            return receipt.result
        session.info["editorial_atomic"] = True
        try:
            result, saved = await change(session, op, payload)
        except ValidationError as exc:
            raise HTTPException(
                422,
                exc.errors(
                    include_input=False, include_url=False, include_context=False
                ),
            ) from exc
        finally:
            session.info.pop("editorial_atomic", None)
        await session.execute(
            text("""
            INSERT INTO seo_operations(request_id,fingerprint,result,previous_fields)
            VALUES (:rid,:fp,CAST(:result AS json),CAST(:previous AS json))
        """),
            {
                "rid": payload.requestId,
                "fp": fingerprint,
                "result": json.dumps(result),
                "previous": json.dumps(saved),
            },
        )
        return result
