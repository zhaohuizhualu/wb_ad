"""投资笔记 API：仅声明 HTTP 契约。"""
from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.services.investment_notes import InvestmentNoteService

router = APIRouter()


class InvestmentNoteCreate(BaseModel):
    title: str
    content: str
    code: Optional[str] = None
    name: Optional[str] = None


class InvestmentNoteUpdate(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    code: Optional[str] = None
    name: Optional[str] = None


def get_service(db: Session = Depends(get_db)) -> InvestmentNoteService:
    return InvestmentNoteService(db)


@router.get('/investment-notes')
def list_notes(code: Optional[str] = None, service: InvestmentNoteService = Depends(get_service)):
    return service.list(code)


@router.post('/investment-notes')
def add_note(item: InvestmentNoteCreate, service: InvestmentNoteService = Depends(get_service)):
    return service.add(item.model_dump())


@router.put('/investment-notes/{note_id}')
def update_note(
    note_id: int, item: InvestmentNoteUpdate, service: InvestmentNoteService = Depends(get_service)
):
    return service.update(note_id, item.model_dump(exclude_unset=True))


@router.delete('/investment-notes/{note_id}')
def delete_note(note_id: int, service: InvestmentNoteService = Depends(get_service)):
    return service.delete(note_id)
