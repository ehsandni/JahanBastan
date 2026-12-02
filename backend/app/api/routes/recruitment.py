from pathlib import PurePath
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, File, Form, HTTPException, Query, Response, UploadFile
from pydantic import ValidationError

from app.api.dependencies.auth import AdminManager, DatabaseSession, TrustedOrigin
from app.core.config import get_settings
from app.repositories.recruitment import (
    application_photo,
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
MAX_PHOTO_BYTES = 2 * 1024 * 1024


@router.post("/recruitment/with-resume", status_code=204)
async def apply_with_resume(
    application: Annotated[str, Form(max_length=65536)],
    session: DatabaseSession,
    _origin: TrustedOrigin,
    resume: Annotated[UploadFile | None, File()] = None,
    photo: Annotated[UploadFile | None, File()] = None,
) -> Response:
    try:
        payload = ApplicationInput.model_validate_json(application)
    except ValidationError as exc:
        raise HTTPException(422, "Invalid application details.") from exc
    document = None
    if resume is not None:
        content = await resume.read(MAX_RESUME_BYTES + 1)
        if len(content) > MAX_RESUME_BYTES:
            raise HTTPException(413, "Resume exceeds the file size limit.")
        validate_document_bytes(content, "pdf")
        document = await encode_private_document(content, get_settings())

    portrait = None
    if photo is not None:
        extension = PurePath(photo.filename or "").suffix.casefold()
        if extension not in {".jpg", ".jpeg", ".png"}:
            raise HTTPException(415, "Unsupported portrait format.")
        content = await photo.read(MAX_PHOTO_BYTES + 1)
        if len(content) > MAX_PHOTO_BYTES:
            raise HTTPException(413, "Portrait exceeds the file size limit.")
        try:
            validate_document_bytes(content, extension)
        except SyntaxError as exc:
            raise HTTPException(415, "Invalid portrait structure.") from exc
        portrait = await encode_private_document(content, get_settings())

    await submit_application(session, payload, document, portrait)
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


@router.get("/admin/recruitment/{application_id}/photo")
async def download_photo(
    application_id: UUID, session: DatabaseSession, _admin: AdminManager
) -> Response:
    document = await application_photo(session, application_id)
    if document is None:
        raise HTTPException(404, "Portrait not found.")
    content = decode_private_document(document, get_settings())
    extension = "png" if content.startswith(b"\x89PNG") else "jpg"
    return Response(
        content,
        media_type="application/octet-stream",
        headers={
            "Content-Disposition": f'attachment; filename="portrait.{extension}"',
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
