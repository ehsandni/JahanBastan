"""Run against a disposable migrated PostgreSQL database, never a deployment."""

import asyncio
import json
import os
import sys
from uuid import uuid4

import pytest

TEST_URL = os.getenv("SEO_TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(not TEST_URL, reason="Set SEO_TEST_DATABASE_URL")


def test_editorial_contract(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", TEST_URL)
    monkeypatch.setenv("APP_ENV", "test")
    monkeypatch.setenv(
        "LEAD_PAYLOAD_ENCRYPTION_KEY", "unused-only-in-seo-fixture-123456789"
    )
    monkeypatch.setenv("SEO_SERVICE_TOKEN", "test-site-token".ljust(40, "t"))

    async def run():
        from fastapi import FastAPI
        from httpx import ASGITransport, AsyncClient
        from sqlalchemy import text
        from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

        from app.api.routes.catalog import router as catalog
        from app.api.routes.seo import router as seo
        from app.core.config import get_settings
        from app.db.session import get_session

        get_settings.cache_clear()
        engine = create_async_engine(TEST_URL)
        sessions = async_sessionmaker(engine, expire_on_commit=False)

        async def provide():
            async with sessions() as session:
                yield session

        app = FastAPI()
        app.dependency_overrides[get_session] = provide
        app.include_router(seo, prefix="/api/v1")
        app.include_router(catalog, prefix="/api/v1")
        rid = uuid4().hex
        slug = "seo-test-" + rid
        async with sessions.begin() as s:
            await s.execute(
                text("""
                INSERT INTO article_categories(name,slug)
                VALUES (:name,:slug)
            """),
                {"name": rid, "slug": slug},
            )
        try:
            async with AsyncClient(
                transport=ASGITransport(app=app), base_url="http://testserver"
            ) as client:
                site = "jahan-bastan"
                payload = {
                    "site": site,
                    "requestId": rid,
                    "data": {
                        "kind": "article",
                        "slug": slug,
                        "title": "Test headline",
                        "summary": "Enough summary text",
                        "body": "This article links to [tours](/tours/).",
                        "category": rid,
                    },
                }

                async def post(op, **params):
                    return await client.post(
                        "/api/v1/seo/" + op, json={"site": site, **params}
                    )

                assert (await post("inventory")).status_code == 401
                assert (await post("receipt", requestId=rid)).status_code == 401
                client.headers["authorization"] = (
                    "Bearer " + os.environ["SEO_SERVICE_TOKEN"]
                )
                assert (await post("inventory", site="ghestiroo")).status_code == 422
                assert (await post("receipt", requestId=rid)).status_code == 404
                first, second = await asyncio.gather(
                    post("draft", **payload), post("draft", **payload)
                )
                assert first.status_code == 200, first.text
                assert first.json() == second.json()
                item = first.json()
                key = item["resourceId"]
                article_url = "/api/v1/articles/" + slug
                assert (await client.get(article_url)).status_code == 404
                conflict = {
                    **payload,
                    "data": {**payload["data"], "title": "Other draft"},
                }
                assert (await post("draft", **conflict)).status_code == 409

                def command(item, suffix, data=None):
                    return {
                        "resourceId": key,
                        "expectedVersion": item["version"],
                        "requestId": rid + suffix,
                        "data": data or {},
                    }

                pub = await post("publish", **command(item, "p"))
                assert pub.status_code == 200, pub.text
                receipt = await post("receipt", requestId=rid, data={})
                assert receipt.status_code == 200 and receipt.json() == item
                assert (await client.get(article_url)).json()["body"] == payload[
                    "data"
                ]["body"]
                edit = await post(
                    "update", **command(pub.json(), "e", {"title": "Better title"})
                )
                assert edit.status_code == 200, edit.text
                assert (
                    await post(
                        "update", **command(pub.json(), "x", {"title": "Stale title"})
                    )
                ).status_code == 409
                assert (
                    await post(
                        "update", **command(edit.json(), "price", {"price": 200})
                    )
                ).status_code == 422
                undo = await post(
                    "rollback", **command(edit.json(), "r", {"changeId": rid + "e"})
                )
                assert undo.status_code == 200, undo.text
                assert (await client.get(article_url)).json()[
                    "title"
                ] == "Test headline"
                stale_rollback = await post(
                    "rollback", **command(undo.json(), "s", {"changeId": rid + "p"})
                )
                assert stale_rollback.status_code == 409
                await check_tour(client, sessions, rid)
        finally:
            async with sessions.begin() as s:
                await s.execute(
                    text("DELETE FROM seo_operations WHERE request_id LIKE :p"),
                    {"p": rid + "%"},
                )
                await s.execute(text("DELETE FROM articles WHERE slug=:s"), {"s": slug})
                await s.execute(
                    text("DELETE FROM article_categories WHERE name=:r"), {"r": rid}
                )
            await engine.dispose()
            get_settings.cache_clear()

    with asyncio.Runner(
        loop_factory=asyncio.SelectorEventLoop if sys.platform == "win32" else None
    ) as runner:
        runner.run(run())


async def check_tour(client, sessions, rid):
    from sqlalchemy import text

    site = "jahan-bastan"
    publication = uuid4().hex
    key = "tour:" + publication
    raw = {
        "enabled": True,
        "kind": "tour",
        "id": "publication-id",
        "resourceId": publication,
        "salesStopped": False,
        "tour": {
            "name": "Public heading",
            "endsOn": "2100-01-02",
            "startsOn": "2100-01-01",
        },
    }
    # A disposable database is required: refuse to overwrite any existing
    # delivery and remove only this test's signed-catalog fixture.
    async with sessions.begin() as s:
        await s.execute(
            text("""
            INSERT INTO rubi_catalog_receipt(site,revision,snapshot)
            VALUES (:site,1,CAST(:snapshot AS jsonb))
        """),
            {"site": site, "snapshot": json.dumps({"data": [raw]})},
        )

    async def call(op, **params):
        return await client.post("/api/v1/seo/" + op, json={"site": site, **params})

    try:
        index = await call("inventory", data={"limit": 100})
        assert index.status_code == 200, index.text
        i = (await call("read", resourceId=key)).json()
        result = await call(
            "update",
            resourceId=key,
            requestId=rid + "t",
            expectedVersion=i["version"],
            data={"title": "Editorial tour title"},
        )
        assert result.status_code == 200, result.text
        assert result.json()["data"]["title"] == "Editorial tour title"
        async with sessions.begin() as s:
            raw["salesStopped"] = True
            await s.execute(
                text("""
                UPDATE rubi_catalog_receipt SET revision=2,snapshot=CAST(:snap AS jsonb)
                WHERE site=:site
            """),
                {"site": site, "snap": json.dumps({"data": [raw]})},
            )
        now = (await call("context", resourceId=key)).json()
        assert now["data"]["salesStopped"] is True
        assert now["data"]["title"] == "Editorial tour title"
        undone = await call(
            "rollback",
            resourceId=key,
            requestId=rid + "tu",
            expectedVersion=now["version"],
            data={"changeId": rid + "t"},
        )
        assert undone.status_code == 200, undone.text
        assert undone.json()["data"]["title"] == "Public heading"
        assert undone.json()["data"]["salesStopped"] is True
        async with sessions.begin() as s:
            await s.execute(
                text("""
                UPDATE avina_tour_editorial SET hidden=true WHERE resource_id=:id
            """),
                {"id": publication},
            )
        assert (await call("read", resourceId=key)).status_code == 404
    finally:
        async with sessions.begin() as s:
            await s.execute(
                text("DELETE FROM avina_tour_editorial WHERE resource_id=:id"),
                {"id": publication},
            )
            await s.execute(
                text("DELETE FROM rubi_catalog_receipt WHERE site=:site"),
                {"site": site},
            )
