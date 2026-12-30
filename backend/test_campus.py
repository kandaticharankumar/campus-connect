import unittest
from unittest.mock import patch
from uuid import uuid4

with patch("supabase.create_client"), patch("dotenv.load_dotenv"), patch.dict(
    "os.environ", {"SUPABASE_URL": "https://example.invalid", "SUPABASE_KEY": "test",
                   "SUPABASE_SERVICE_ROLE_KEY": "test", "SUPABASE_PUBLISHABLE_KEY": "test"}
):
    import app


class CampusTests(unittest.TestCase):
    def setUp(self):
        self.client = app.app.test_client()
        self.uid = str(uuid4())
        self.event = dict(id=str(uuid4()), title="Workshop", capacity=2,
                          organizer_id=self.uid, status="upcoming")

    @patch.object(app, "all_rows")
    def test_public_names_only(self, rows):
        rows.return_value = [dict(id=self.uid, public_name=" Demo ", email="hidden"),
                             dict(id="private", public_name=None)]
        self.assertEqual(self.client.get("/api/users").json,
                         [dict(id=self.uid, public_name="Demo")])

    @patch.object(app, "all_rows")
    def test_counts(self, rows):
        rows.side_effect = [[self.event], [{"event_id": self.event["id"]}] * 2]
        report = self.client.get("/api/reports").json
        self.assertEqual(report["total_registrations"], 2)
        event = report["events"][0]
        self.assertEqual((event["available_seats"], event["status"]), (0, "full"))

    @patch.object(app, "supabase")
    def test_publish(self, db):
        self.assertEqual(self.client.post("/api/events", json={}).status_code, 400)
        table = db.table.return_value
        table.select.return_value.eq.return_value.execute.return_value.data = [{"id": self.uid}]
        table.insert.return_value.execute.return_value.data = [self.event]
        result = self.client.post("/api/events", json=dict(
            title="Workshop", capacity=2, organizer_id=self.uid))
        self.assertEqual(result.status_code, 201)
        self.assertEqual(result.json["available_seats"], 2)
        self.assertEqual(table.insert.call_args.args[0]["status"], "upcoming")

    @patch.object(app, "find_event")
    @patch.object(app, "supabase")
    def test_registration(self, db, find):
        find.return_value = self.event
        table = db.table.return_value
        q = table.select.return_value.eq.return_value
        q.execute.return_value.data = [{"id": self.uid}]
        q.eq.return_value.limit.return_value.execute.return_value.data = []
        count = q.limit.return_value.execute.return_value
        body = dict(event_id=self.event["id"], user_id=self.uid)
        table.insert.return_value.execute.return_value.data = [body]
        for booked, expected in [(1, 201), (2, 409)]:
            count.count = booked
            result = self.client.post("/api/registrations", json=body)
            self.assertEqual(result.status_code, expected)
        table.insert.assert_called_once()

