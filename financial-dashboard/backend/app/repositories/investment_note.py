"""投资笔记持久化。"""
from sqlalchemy.orm import Session

from app.models.models import InvestmentNote


class InvestmentNoteRepository:
    def __init__(self, db: Session):
        self.db = db

    def list(self, code=None) -> list[InvestmentNote]:
        query = self.db.query(InvestmentNote)
        if code:
            query = query.filter(InvestmentNote.code == code.upper())
        return query.order_by(InvestmentNote.created_at.desc(), InvestmentNote.id.desc()).all()

    def get(self, note_id: int):
        return self.db.query(InvestmentNote).filter(InvestmentNote.id == note_id).first()

    def create(self, **fields) -> InvestmentNote:
        record = InvestmentNote(**fields)
        self.db.add(record)
        self.db.commit()
        self.db.refresh(record)
        return record

    def update(self, record: InvestmentNote, fields: dict) -> None:
        for key, value in fields.items():
            setattr(record, key, value)
        self.db.commit()

    def delete(self, record: InvestmentNote) -> None:
        self.db.delete(record)
        self.db.commit()
