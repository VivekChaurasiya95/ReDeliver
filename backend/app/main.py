import uuid
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.auth import router as auth_router
from app.api.customer_chat import router as customer_chat_router
from app.api.eval import router as eval_router
from app.api.health import router as health_router
from app.api.ops import router as ops_router
from app.api.voice import router as voice_router
from app.api.webhooks import router as webhooks_router
from app.api.whatsapp import router as whatsapp_router
from app.core.config import get_settings
from app.core.logging import configure_logging

settings = get_settings()
configure_logging(settings.log_level)

if settings.app_env == "production" and settings.app_encryption_key == "dev-insecure-change-me-in-production":
    raise RuntimeError("APP_ENCRYPTION_KEY must be set to a strong secret in production.")

if settings.sentry_dsn:
    try:
        import sentry_sdk  # type: ignore[import-not-found]

        def _scrub_sentry_event(event, hint):  # type: ignore[no-untyped-def]
            req = event.get("request")
            if isinstance(req, dict) and isinstance(req.get("headers"), dict):
                for h in list(req["headers"].keys()):
                    if h.lower() in {"authorization", "x-ops-key", "cookie", "x-webhook-secret"}:
                        req["headers"][h] = "[REDACTED]"
            return event

        sentry_sdk.init(
            dsn=settings.sentry_dsn,
            environment=settings.app_env,
            before_send=_scrub_sentry_event,
        )
    except ImportError:
        pass

app = FastAPI(title="ReDeliver — Dellivery NDR Rescue", version="0.1.0")

allowed_origins = [origin.strip() for origin in settings.frontend_origin.split(",") if origin.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    request_id = str(uuid.uuid4())
    return JSONResponse(
        status_code=500,
        content={
            "error": {
                "code": "INTERNAL_ERROR",
                "message": "An unexpected error occurred.",
                "request_id": request_id,
            }
        },
    )


@app.api_route("/", methods=["GET", "HEAD"])
async def root() -> dict[str, str]:
    return {"service": "ReDeliver API", "status": "ok", "health": "/health", "docs": "/docs"}


app.include_router(health_router)
app.include_router(auth_router)
app.include_router(eval_router)
app.include_router(customer_chat_router)
app.include_router(ops_router)
app.include_router(voice_router)
app.include_router(webhooks_router)
app.include_router(whatsapp_router)
