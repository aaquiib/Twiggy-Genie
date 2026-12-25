#!/bin/sh
# Update the tables and load the dataset. Runs before each new version starts.
set -e
alembic upgrade head
python -m scripts.seed
