from uuid import UUID

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.recruitment import JobApplication
from app.schemas.recruitment import ApplicationInput


async def submit_application(
    session: AsyncSession,
    payload: ApplicationInput,
    resume_pdf: bytes | None = None,
    photo_data: bytes | None = None,
) -> None:
    statement = insert(JobApplication).values(
        **payload.model_dump(by_alias=False),
        resume_pdf=resume_pdf,
        photo_data=photo_data,
    )
    await session.execute(statement.on_conflict_do_nothing(index_elements=["id"]))
    await session.commit()


async def application_resume(
    session: AsyncSession, application_id: UUID
) -> bytes | None:
    query = select(JobApplication.resume_pdf).where(JobApplication.id == application_id)
    return (await session.execute(query)).scalar_one_or_none()


async def application_photo(
    session: AsyncSession, application_id: UUID
) -> bytes | None:
    query = select(JobApplication.photo_data).where(JobApplication.id == application_id)
    return (await session.execute(query)).scalar_one_or_none()


async def list_applications(
    session: AsyncSession, offset: int, limit: int
) -> list[JobApplication]:
    statement = select(JobApplication).order_by(
        JobApplication.created_at.desc(), JobApplication.id.desc()
    )
    return list(await session.scalars(statement.offset(offset).limit(limit)))
