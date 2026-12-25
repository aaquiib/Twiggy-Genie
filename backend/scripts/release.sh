#!/bin/sh
# Update the tables and load the dataset. Run it before releasing a change to either.
set -e
alembic upgrade head
python -m scripts.seed
