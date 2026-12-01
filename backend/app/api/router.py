from fastapi import APIRouter

from app.api.routes.agents import router as agents_router
from app.api.routes.assessments import router as assessments_router
from app.api.routes.change_detection import router as change_detection_router
from app.api.routes.detection import router as detection_router
from app.api.routes.georeferencing import router as georeferencing_router
from app.api.routes.health import router as health_router
from app.api.routes.images import router as images_router
from app.api.routes.response_units import router as response_units_router

api_router = APIRouter()
api_router.include_router(health_router)
api_router.include_router(images_router)
api_router.include_router(detection_router)
api_router.include_router(georeferencing_router)
api_router.include_router(change_detection_router)
api_router.include_router(agents_router)
api_router.include_router(assessments_router)
api_router.include_router(response_units_router)
