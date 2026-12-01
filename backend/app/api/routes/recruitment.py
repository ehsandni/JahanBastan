from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, File, Form, HTTPException, Query, Response, UploadFile
from pydantic import ValidationError

from app.api.dependencies.auth import AdminManager, DatabaseSession, TrustedOrigin
from app.core.config import get_settings
from app.repositories.recruitment import (
    application_resume,
    list_applications,
    submit_application,
)
from app.schemas.recruitment import ApplicationInput, ApplicationRead
from app.services.private_storage import (
    decode_private_document,
    encode_private_document,
)
from app.services.upload_safety import validate_document_bytes

router = APIRouter(tags=["recruitment"])


@router.post("/recruitment", status_code=204)
async def apply(
    payload: ApplicationInput, session: DatabaseSession, _origin: TrustedOrigin
) -> Response:
    await submit_application(session, payload)
    return Response(status_code=204)


MAX_RESUME_BYTES = 5 * 1024 * 1024


@router.post("/recruitment/with-resume", status_code=204)
async def apply_with_resume(
    application: Annotated[str, Form(max_length=32000)],
    resume: Annotated[UploadFile, File()],
    session: DatabaseSession,
    _origin: TrustedOrigin,
) -> Response:
    try:
        payload = ApplicationInput.model_validate_json(application)
    except ValidationError as exc:
        raise HTTPException(422, "Invalid application details.") from exc
    content = await resume.read(MAX_RESUME_BYTES + 1)
    if len(content) > MAX_RESUME_BYTES:
        raise HTTPException(413, "Resume exceeds the file size limit.")
    validate_document_bytes(content, "pdf")
    document = await encode_private_document(content, get_settings())
    await submit_application(session, payload, document)
    return Response(status_code=204)


@router.get("/admin/recruitment/{application_id}/resume")
async def download_resume(
    application_id: UUID, session: DatabaseSession, _admin: AdminManager
) -> Response:
    document = await application_resume(session, application_id)
    if document is None:
        raise HTTPException(404, "Resume not found.")
    return Response(
        decode_private_document(document, get_settings()),
        media_type="application/pdf",
        headers={
            "Content-Disposition": 'attachment; filename="resume.pdf"',
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get("/admin/recruitment", response_model=list[ApplicationRead])
async def inbox(
    session: DatabaseSession,
    _admin: AdminManager,
    response: Response,
    offset: int = Query(0, ge=0),
    limit: int = Query(21, ge=1, le=100),
) -> list[ApplicationRead]:
    response.headers["Cache-Control"] = "private, no-store"
    return [
        ApplicationRead.model_validate(row)
        for row in await list_applications(session, offset, limit)
    ]
