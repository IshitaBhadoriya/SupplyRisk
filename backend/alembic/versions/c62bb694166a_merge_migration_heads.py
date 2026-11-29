"""merge migration heads

Revision ID: c62bb694166a
Revises: c585b30e0e1f, d4430ae3d476
Create Date: 2026-11-29 16:34:40.922218

"""
from alembic import op
import sqlalchemy as sa


revision = 'c62bb694166a'
down_revision = ('c585b30e0e1f', 'd4430ae3d476')
branch_labels = None
depends_on = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
