"""Tests that go through the app don't touch the developer's saves: no database unless a test makes one."""

import os

os.environ["DATABASE_URL"] = ""
