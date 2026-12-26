"""金融资讯 API：来源管理与资讯流。"""
from typing import Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.services.blog_posts import list_latest_posts
from app.services.news import NewsService

router = APIRouter()


class SourceCreate(BaseModel):
    name: str
    kind: str = "人物"
    rss_url: Optional[str] = None
    enabled: bool = True


class SourceUpdate(BaseModel):
    name: Optional[str] = None
    kind: Optional[str] = None
    rss_url: Optional[str] = None
    enabled: Optional[bool] = None


def get_service(db: Session = Depends(get_db)) -> NewsService:
    return NewsService(db)


@router.get("/news/sources")
def list_sources(service: NewsService = Depends(get_service)):
    return service.list_sources()


@router.post("/news/sources")
def create_source(item: SourceCreate, service: NewsService = Depends(get_service)):
    return service.create_source(item.model_dump())


@router.put("/news/sources/{source_id}")
def update_source(source_id: int, item: SourceUpdate, service: NewsService = Depends(get_service)):
    return service.update_source(source_id, item.model_dump(exclude_unset=True))


@router.delete("/news/sources/{source_id}")
def delete_source(source_id: int, service: NewsService = Depends(get_service)):
    return service.delete_source(source_id)


@router.get("/news/items")
def list_items(
    source_id: Optional[int] = None,
    kind: Optional[str] = None,
    limit: int = Query(50, ge=1, le=200),
    service: NewsService = Depends(get_service),
):
    return service.list_items(source_id=source_id, kind=kind, limit=limit)


@router.post("/news/refresh")
def refresh(source_id: Optional[int] = None, service: NewsService = Depends(get_service)):
    return service.refresh(source_id)


@router.get("/news/status")
def status(service: NewsService = Depends(get_service)):
    return service.status()


@router.get("/blog-posts")
def blog_posts(limit: int = Query(3, ge=1, le=20)):
    return list_latest_posts(limit=limit)
