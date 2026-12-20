"""Additive ZeroQ public placement, staff, reporting and review records.

Revision ID: 20261220zeroq1
Revises: 718717373009
Create Date: 2026-12-20
"""
from alembic import op
import sqlalchemy as sa

revision = "20261220zeroq1"
down_revision = "718717373009"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "zeroq_staff",
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), primary_key=True),
        sa.Column("school_id", sa.Integer(), sa.ForeignKey("schools.id"), nullable=False),
        sa.Column("role", sa.String(length=20), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.CheckConstraint("role in ('officer', 'gate', 'principal')", name="ck_zeroq_staff_role"),
    )
    op.create_index("ix_zeroq_staff_school_id", "zeroq_staff", ["school_id"])

    op.create_table(
        "zeroq_reporting_slots",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("school_id", sa.Integer(), sa.ForeignKey("schools.id"), nullable=False),
        sa.Column("starts_at", sa.DateTime(), nullable=False),
        sa.Column("ends_at", sa.DateTime(), nullable=False),
        sa.Column("capacity", sa.Integer(), nullable=False, server_default="50"),
        sa.Column("created_by", sa.Integer(), sa.ForeignKey("users.id")),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.CheckConstraint("capacity > 0", name="ck_zeroq_slot_capacity_positive"),
    )
    op.create_index("ix_zeroq_reporting_slots_school_id", "zeroq_reporting_slots", ["school_id"])

    op.create_table(
        "zeroq_placements",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("school_id", sa.Integer(), sa.ForeignKey("schools.id"), nullable=False),
        sa.Column("application_id", sa.Integer(), sa.ForeignKey("student_applications.id"), nullable=False, unique=True),
        sa.Column("kjsea_index", sa.String(length=40), nullable=False),
        sa.Column("parent_phone", sa.String(length=20), nullable=False),
        sa.Column("placement_status", sa.String(length=30), nullable=False, server_default="placed"),
        sa.Column("slot_id", sa.Integer(), sa.ForeignKey("zeroq_reporting_slots.id")),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.UniqueConstraint("school_id", "kjsea_index", name="uq_zeroq_school_kjsea_index"),
    )
    op.create_index("ix_zeroq_placements_school_id", "zeroq_placements", ["school_id"])

    op.create_table(
        "zeroq_document_reviews",
        sa.Column("document_id", sa.Integer(), sa.ForeignKey("application_documents.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("school_id", sa.Integer(), sa.ForeignKey("schools.id"), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="pending"),
        sa.Column("note", sa.String(length=500)),
        sa.Column("checked_by", sa.Integer(), sa.ForeignKey("users.id")),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.CheckConstraint("status in ('pending', 'verified', 'rejected')", name="ck_zeroq_document_review_status"),
    )
    op.create_index("ix_zeroq_document_reviews_school_id", "zeroq_document_reviews", ["school_id"])


def downgrade():
    # Deliberately non-destructive: ZeroQ migrations are additive-only.
    pass
