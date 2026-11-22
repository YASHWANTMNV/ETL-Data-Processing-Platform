"""Add pipeline_jobs table and worker tracking

Revision ID: 002_add_pipeline_jobs
Revises: 001_initial_schema
Create Date: 2026-11-08 12:00:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "002_add_pipeline_jobs"
down_revision: Union[str, None] = "001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Create pipeline_jobs table for PostgreSQL queue
    op.create_table(
        "pipeline_jobs",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("run_id", sa.String(length=36), nullable=False),
        sa.Column("dataset_id", sa.String(length=36), nullable=False),
        sa.Column("status", sa.String(length=50), nullable=False, server_default="queued"),
        sa.Column("priority", sa.Integer(), nullable=False, server_default="10"),
        sa.Column("retry_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("max_retries", sa.Integer(), nullable=False, server_default="3"),
        sa.Column("worker_id", sa.String(length=100), nullable=True),
        sa.Column("payload", sa.JSON(), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("started_at", sa.DateTime(), nullable=True),
        sa.Column("completed_at", sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(["dataset_id"], ["datasets.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["run_id"], ["pipeline_runs.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_pipeline_jobs_status", "pipeline_jobs", ["status"], unique=False)
    op.create_index("ix_pipeline_jobs_priority", "pipeline_jobs", ["priority"], unique=False)
    op.create_index("ix_pipeline_jobs_run_id", "pipeline_jobs", ["run_id"], unique=False)
    op.create_index("ix_pipeline_jobs_dataset_id", "pipeline_jobs", ["dataset_id"], unique=False)

    # 2. Add job_id and worker_id to pipeline_runs if not present
    with op.batch_alter_table("pipeline_runs") as batch_op:
        batch_op.add_column(sa.Column("job_id", sa.String(length=36), nullable=True))
        batch_op.add_column(sa.Column("worker_id", sa.String(length=100), nullable=True))
        batch_op.create_index("ix_pipeline_runs_job_id", ["job_id"], unique=False)


def downgrade() -> None:
    with op.batch_alter_table("pipeline_runs") as batch_op:
        batch_op.drop_index("ix_pipeline_runs_job_id")
        batch_op.drop_column("worker_id")
        batch_op.drop_column("job_id")
    op.drop_table("pipeline_jobs")

