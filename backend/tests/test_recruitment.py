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
        response = client.post(url, json=payload)
        assert response.status_code == 204, response.text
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


def test_private_resume_upload_and_download(inbox_client):
    import json

    client, app = inbox_client
    payload = {
        "id": str(uuid4()),
        "fullName": "Applicant",
        "phone": "09121234567",
        "position": "Sales",
        "experience": "Experience",
    }
    url = "/api/v1/recruitment/with-resume"
    document = b"%PDF-1.4\nexample\n%%EOF"

    def send(content):
        return client.post(
            url,
            data={"application": json.dumps(payload)},
            files={"resume": ("resume.pdf", content, "application/pdf")},
        )

    assert send(b"invalid").status_code == 415
    assert send(b"x" * (5 * 1024 * 1024 + 1)).status_code == 413
    assert send(document).status_code == 204
    assert send(document.replace(b"example", b"retry")).status_code == 204
    download = f"/api/v1/admin/recruitment/{payload['id']}/resume"
    assert client.get(download).status_code == 401
    app.dependency_overrides[get_current_admin] = lambda: AdminUser(role="editor")
    assert client.get(download).status_code == 403
    app.dependency_overrides[get_current_admin] = lambda: AdminUser(role="admin")
    [row] = client.get("/api/v1/admin/recruitment").json()
    assert row["hasResume"] is True
    response = client.get(download)
    assert response.content == document
    assert response.headers["content-disposition"].startswith("attachment;")
    assert "no-store" in response.headers["cache-control"]
    assert client.get(f"/api/v1/admin/recruitment/{uuid4()}/resume").status_code == 404


def test_questionnaire_and_photo_are_available_only_in_private_inbox(inbox_client):
    import json
    from io import BytesIO

    from PIL import Image

    client, app = inbox_client
    answers = {"education.0.degree": "Bachelor", "english.reading": "Good"}
    payload = {
        "id": str(uuid4()),
        "fullName": "Test Applicant",
        "phone": "09121234567",
        "position": "Sales",
        "experience": "Tour sales",
        "answers": answers,
    }
    with BytesIO() as buffer:
        Image.new("RGB", (4, 4), "white").save(buffer, "PNG")
        photo = buffer.getvalue()
    url = "/api/v1/recruitment/with-resume"
    form = {"application": json.dumps(payload)}
    assert (
        client.post(
            url, data=form, files={"photo": ("photo.png", b"invalid", "image/png")}
        ).status_code
        == 415
    )
    assert (
        client.post(
            url, data=form, files={"photo": ("photo.png", photo, "image/png")}
        ).status_code
        == 204
    )

    inbox = "/api/v1/admin/recruitment"
    photo_url = f"{inbox}/{payload['id']}/photo"
    assert client.get(photo_url).status_code == 401
    app.dependency_overrides[get_current_admin] = lambda: AdminUser(role="editor")
    assert client.get(photo_url).status_code == 403
    app.dependency_overrides[get_current_admin] = lambda: AdminUser(role="admin")
    [row] = client.get(inbox).json()
    assert row["answers"] == answers and row["hasPhoto"] is True
    assert row["hasResume"] is False
    response = client.get(photo_url)
    assert response.content == photo
    assert "no-store" in response.headers["cache-control"]
