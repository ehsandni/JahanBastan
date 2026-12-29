from hashlib import sha256

from fastapi import HTTPException

from app.integrations.avina import AvinaError, avina_client


async def sync_agency_account(email: str, profile: object, *, approved: bool) -> None:
    if not avina_client.configured:
        return
    email = email.strip().casefold()
    external = sha256(email.encode()).hexdigest()
    try:
        await avina_client.request(
            "POST",
            f"agency-accounts/{external}",
            payload={
                "legalName": profile.legal_name,
                "nationalId": profile.national_id,
                "economicCode": profile.economic_code,
                "registrationNumber": profile.registration_number,
                "licenseNumber": profile.license_number,
                "phone": profile.phone,
                "city": profile.city,
                "province": profile.province,
                "address": profile.address,
                "postalCode": profile.postal_code,
                "managerName": profile.manager_name,
                "username": email,
                "email": email,
                "approved": approved,
            },
        )
    except AvinaError as error:
        raise HTTPException(
            503 if error.retryable or error.status == 404 else 409,
            "ثبت اطلاعات آژانس در آوینا کامل نشد. دوباره تلاش کنید.",
        ) from error
