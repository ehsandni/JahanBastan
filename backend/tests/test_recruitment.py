from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.dependencies.auth import get_current_admin
from app.db.session import get_session
from app.main import create_application
from app.models import AdminUser, JobApplication


@pytest.fixture
def inbox_client():
    app = create_application()
    engine = create_engine(
        "sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False}
    )
    JobApplication.__table__.create(engine)

    class TestSession:
        def __init__(self, session):
            self.execute_sync = session

        async def execute(self, query):
            return self.execute_sync.execute(query)

        async def commit(self):
            self.execute_sync.commit()

        async def scalars(self, query):
            return self.execute_sync.scalars(query)

    async def session():
        with Session(engine) as db:
            yield TestSession(db)

    app.dependency_overrides[get_session] = session
    try:
        yield TestClient(app), app
    finally:
        engine.dispose()


def test_submit_retry_and_private_inbox(inbox_client):
    client, app = inbox_client
    payload = {
        "id": str(uuid4()),
        "fullName": "Test Applicant",
        "phone": "۰۹۱۲۱۲۳۴۵۶۷",
        "position": "Sales",
        "experience": "Tour sales",
    }
    url = "/api/v1/recruitment"
    assert client.post(url, json={**payload, "phone": "incorrect"}).status_code == 422
    for _ in range(2):
        assert client.post(url, json=payload).status_code == 204
    inbox = "/api/v1/admin/recruitment"
    assert client.get(inbox).status_code == 401
    app.dependency_overrides[get_current_admin] = lambda: AdminUser(role="editor")
    assert client.get(inbox).status_code == 403
    app.dependency_overrides[get_current_admin] = lambda: AdminUser(role="admin")
    result = client.get(inbox)
    assert result.status_code == 200
    [row] = result.json()
    assert row["id"] == payload["id"] and row["fullName"] == payload["fullName"]
    assert row["phone"] == "+989121234567" and row["createdAt"]
    assert client.get(inbox, params={"offset": 1}).json() == []
