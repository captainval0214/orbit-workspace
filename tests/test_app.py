import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4

from fastapi.testclient import TestClient
from sqlalchemy.engine import URL

# Support running this test file directly as well as unittest discovery.
if __name__ == "__main__":
    import sys
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from main import create_app
from orbit.database import ROOT, database_url


class OrbitTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.url = URL.create("sqlite", database=str(Path(self.temp.name) / "test.sqlite3"))
        self.headers = {"X-Demo-Workspace": str(uuid4())}
        self.other = {"X-Demo-Workspace": str(uuid4())}
        self.client = TestClient(create_app(self.url))
        self.client.__enter__()

    def tearDown(self):
        self.client.__exit__(None, None, None)
        self.temp.cleanup()

    def test_pages_and_health(self):
        for path in ("/", "/board", "/calendar", "/timeline", "/team", "/activity", "/insights"):
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 200)
                self.assertIn("/static/app.js", response.text)
        self.assertEqual(self.client.get("/static/app.js").status_code, 200)
        self.assertEqual(self.client.get("/healthz").json(), {"status": "ok"})
        self.assertEqual(self.client.get("/docs").status_code, 200)

    def test_favicon_assets(self):
        page = self.client.get("/").text
        for path in ("/favicon.ico", "/static/favicon.svg", "/static/apple-touch-icon.png"):
            with self.subTest(path=path):
                self.assertIn(path, page)
                self.assertEqual(self.client.get(path).status_code, 200)

    def test_task_lifecycle(self):
        self.assertEqual(len(self.client.get("/api/tasks", headers=self.headers).json()), 8)
        response = self.client.post("/api/tasks", headers=self.headers, json={"title": "Demo task"})
        self.assertEqual(response.status_code, 201)
        task = response.json()
        task["status"] = "Done"
        path = f"/api/tasks/{task['id']}"
        self.assertEqual(self.client.put(path, headers=self.headers, json=task).json()["status"], "Done")
        self.assertEqual(self.client.delete(path, headers=self.headers).status_code, 200)
        events = self.client.get("/api/activity", headers=self.headers).json()
        self.assertEqual([event["kind"] for event in events[:3]], ["deleted", "completed", "created"])
        self.assertEqual(self.client.delete(path, headers=self.headers).status_code, 404)

    def test_persistence_and_isolation(self):
        self.client.post("/api/tasks", headers=self.headers, json={"title": "Saved task"})
        with TestClient(create_app(self.url)) as restarted:
            self.assertEqual(len(restarted.get("/api/tasks", headers=self.headers).json()), 9)
            self.assertEqual(len(restarted.get("/api/tasks", headers=self.other).json()), 8)
            self.assertEqual(restarted.post("/api/demo/reset", headers=self.other).status_code, 200)
            self.assertEqual(len(restarted.get("/api/tasks", headers=self.headers).json()), 9)
            restarted.post("/api/demo/reset", headers=self.headers)
            self.assertEqual(len(restarted.get("/api/tasks", headers=self.headers).json()), 8)

    def test_validation_and_scoping(self):
        self.assertEqual(self.client.get("/api/tasks").status_code, 422)
        for data in ({}, {"title": " "}, {"title": "Bad", "status": "Unknown"},
                     {"title": "Bad", "due": "2026-02-30"}):
            with self.subTest(data=data):
                self.assertEqual(self.client.post("/api/tasks", headers=self.headers, json=data).status_code, 422)
        task = self.client.post("/api/tasks", headers=self.headers, json={"title": "Private"}).json()
        self.assertEqual(self.client.delete(f"/api/tasks/{task['id']}", headers=self.other).status_code, 404)

    def test_insights_and_reset(self):
        response = self.client.get("/api/insights?days=7", headers=self.headers)
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["total"], 8)
        self.assertEqual(data["completed"], 2)
        self.assertEqual(data["completions_in_period"], 2)
        self.assertEqual(sum(b["completed"] for b in data["buckets"]), 2)
        self.assertEqual(sum(w["open"] + w["done"] for w in data["workload"]), 8)
        self.assertTrue(all(t["status"] != "Done" for t in data["at_risk"]))
        self.assertEqual(self.client.get("/api/insights?days=1", headers=self.headers).status_code, 422)
        self.client.post("/api/tasks", headers=self.headers, json={"title": "Extra"})
        self.client.post("/api/demo/reset", headers=self.headers)
        restored = self.client.get("/api/insights?days=90", headers=self.headers).json()
        self.assertEqual(restored["total"], 8)
        self.assertEqual(restored["completions_in_period"], 2)

    def test_sqlite_paths(self):
        with patch.dict("os.environ", {}, clear=True):
            self.assertEqual(Path(database_url().database), ROOT / "orbit.sqlite3")
        with patch.dict("os.environ", {"RENDER": "true"}, clear=True):
            self.assertEqual(Path(database_url().database), (Path(tempfile.gettempdir()) / "orbit.sqlite3").resolve())
        custom = Path(self.temp.name) / "custom.sqlite3"
        with patch.dict("os.environ", {"ORBIT_DB_PATH": str(custom)}, clear=True):
            self.assertEqual(Path(database_url().database), custom.resolve())


if __name__ == "__main__":
    unittest.main()
