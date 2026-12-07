import os
import tempfile

_tmp = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp}/test.db"
os.environ["ENABLE_WATCHDOG"] = "false"
os.environ["UPLOAD_DIR"] = f"{_tmp}/uploads"
os.environ["SMS_PROVIDER"] = "console"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.db import Base, engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture()
def client():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def user(client):
    r = client.post("/api/users", json={"name": "Varsha", "phone": "98450 12345"})
    assert r.status_code == 201
    token = r.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}
    r = client.post("/api/contacts", json={"name": "Amma", "phone": "9876543210", "relation": "mother"}, headers=headers)
    assert r.status_code == 201
    return headers
