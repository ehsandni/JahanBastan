from fastapi import APIRouter, Query, Response

from app.api.dependencies.auth import AdminManager, DatabaseSession, TrustedOrigin
from app.repositories.recruitment import list_applications, submit_application
from app.schemas.recruitment import ApplicationInput, ApplicationRead

router = APIRouter(tags=["recruitment"])


@router.post("/recruitment", status_code=204)
async def apply(
    payload: ApplicationInput, session: DatabaseSession, _origin: TrustedOrigin
) -> Response:
    await submit_application(session, payload)
    return Response(status_code=204)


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
