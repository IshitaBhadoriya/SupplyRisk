"""merge remaining migration heads

Revision ID: 3577373e7b3c
Revises: c585b30e0e1f, d4430ae3d476
Create Date: 2026-12-13 16:14:46.922127

"""
from alembic import op
import sqlalchemy as sa


revision = '3577373e7b3c'
down_revision = ('c585b30e0e1f', 'd4430ae3d476')
branch_labels = None
depends_on = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
