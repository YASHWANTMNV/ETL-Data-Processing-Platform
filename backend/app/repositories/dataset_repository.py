from typing import List, Optional, Tuple
from sqlalchemy import select, func
from sqlalchemy.orm import Session
from app.db.models.dataset import Dataset
from app.db.models.dataset_schema import DatasetSchemaVersion


class DatasetRepository:
    def __init__(self, db: Session):
        self.db = db

    def get_by_id(self, dataset_id: str) -> Optional[Dataset]:
        stmt = select(Dataset).where(Dataset.id == dataset_id)
        return self.db.scalar(stmt)

    def list_datasets(
        self,
        skip: int = 0,
        limit: int = 20,
        status: Optional[str] = None,
        search: Optional[str] = None
    ) -> Tuple[List[Dataset], int]:
        stmt = select(Dataset)
        count_stmt = select(func.count()).select_from(Dataset)

        if status:
            stmt = stmt.where(Dataset.status == status)
            count_stmt = count_stmt.where(Dataset.status == status)

        if search:
            search_filter = Dataset.name.ilike(f"%{search}%") | Dataset.original_filename.ilike(f"%{search}%")
            stmt = stmt.where(search_filter)
            count_stmt = count_stmt.where(search_filter)

        total = self.db.scalar(count_stmt) or 0
        items = list(self.db.scalars(stmt.order_by(Dataset.created_at.desc()).offset(skip).limit(limit)).all())
        return items, total

    def create(self, dataset: Dataset) -> Dataset:
        self.db.add(dataset)
        self.db.commit()
        self.db.refresh(dataset)
        return dataset

    def update(self, dataset: Dataset) -> Dataset:
        self.db.commit()
        self.db.refresh(dataset)
        return dataset

    def get_latest_schema(self, dataset_id: str) -> Optional[DatasetSchemaVersion]:
        stmt = (
            select(DatasetSchemaVersion)
            .where(DatasetSchemaVersion.dataset_id == dataset_id)
            .order_by(DatasetSchemaVersion.version_number.desc())
            .limit(1)
        )
        return self.db.scalar(stmt)

    def create_schema_version(self, schema: DatasetSchemaVersion) -> DatasetSchemaVersion:
        self.db.add(schema)
        self.db.commit()
        self.db.refresh(schema)
        return schema
