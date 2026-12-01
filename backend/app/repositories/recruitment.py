from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.recruitment import JobApplication
from app.schemas.recruitment import ApplicationInput


async def submit_application(session: AsyncSession, payload: ApplicationInput) -> None:
    statement = insert(JobApplication).values(**payload.model_dump(by_alias=False))
    await session.execute(statement.on_conflict_do_nothing(index_elements=["id"]))
    await session.commit()


async def list_applications(
    session: AsyncSession, offset: int, limit: int
) -> list[JobApplication]:
    statement = select(JobApplication).order_by(
        JobApplication.created_at.desc(), JobApplication.id.desc()
    )
    return list(await session.scalars(statement.offset(offset).limit(limit)))
