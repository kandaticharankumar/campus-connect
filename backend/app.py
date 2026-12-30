import os
from collections import Counter
from datetime import datetime, timezone
from threading import Lock
from uuid import UUID, uuid4

from flask import Flask, jsonify, request
from httpx import RequestError
from werkzeug.exceptions import HTTPException
from markupsafe import escape
from supabase import create_client, Client
from postgrest import APIError
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)

try:
    from flask_cors import CORS
except ModuleNotFoundError:
    # Keep JSON requests and browser preflights working without Flask-CORS.
    @app.after_request
    def allow_origins(response):
        response.headers["Access-Control-Allow-Origin"] = "*"
        response.headers["Access-Control-Allow-Headers"] = "Content-Type"
        response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
        return response
else:
    CORS(app, origins="*")

supabase: Client = create_client(
    os.environ["SUPABASE_URL"],
    os.environ["SUPABASE_PUBLISHABLE_KEY"]
)


@app.get("/health")
def health():
    return jsonify(status="ok")


@app.route('/')
def index():
    try:
        response = supabase.table('users').select("public_name").execute()
    except APIError as error:
        app.logger.error("Users query failed: %s", error.message)
        return '<p>Error loading users</p>', 502

    names = [(row.get("public_name") or "").strip() for row in response.data]
    names = [name for name in names if name]
    if not names:
        return (
            '<h1>Campus Events API</h1>'
            '<p><a href="/api/events">Browse events</a> · '
            '<a href="/health">Check API status</a></p>'
            '<p>The directory only lists users who have shared a public name.</p>'
        )

    html = '<h1>Users</h1><ul>'
    for name in names:
        html += f'<li>{escape(name)}</li>'
    html += '</ul>'

    return html

EVENT_FIELDS = "id,organizer_id,capacity,title,status"
REGISTRATION_FIELDS = "id,user_id,event_id,created_at"
registration_lock = Lock()


@app.errorhandler(HTTPException)
def http_error(error):
    response = error.get_response()
    response.data = app.json.dumps({"error": error.description})
    response.content_type = "application/json"
    return response


@app.errorhandler(APIError)
@app.errorhandler(RequestError)
def database_error(error):
    if isinstance(error, APIError) and error.code == "23505":
        return jsonify(error="Already registered"), 409
    app.logger.error("Supabase request failed: %s", getattr(error, "code", type(error).__name__))
    return jsonify(error="Database request failed"), 502


def valid_uuid(value):
    if not isinstance(value, str):
        return False
    try:
        return str(UUID(value)) == value.lower()
    except ValueError:
        return False


def find_event(event_id):
    result = supabase.table("events").select(EVENT_FIELDS).eq("id", event_id).execute()
    return result.data[0] if result.data else None


def all_rows(table, fields, **filters):
    # Supabase can limit the number of rows returned per request.
    rows = []
    while True:
        query = supabase.table(table).select(fields, count="exact")
        for column, value in filters.items():
            query = query.eq(column, value)
        page = query.order("id").range(len(rows), len(rows) + 999).execute()
        rows.extend(page.data)
        if not page.data or len(rows) >= page.count:
            return rows


def with_counts(event, count):
    capacity = event["capacity"]
    available = None if capacity is None else max(0, capacity - count)
    status = event["status"]
    if available == 0 and status in ("upcoming", "open"):
        status = "full"
    return {**event, "status": status, "registered_count": count,
            "available_seats": available}


def event_snapshot():
    events = all_rows("events", EVENT_FIELDS)
    counts = Counter(r["event_id"] for r in all_rows("registrations", "event_id"))
    return [with_counts(e, counts[e["id"]]) for e in events]


@app.get("/api/users")
def public_users():
    users = [{"id": row["id"], "public_name": row["public_name"].strip()}
             for row in all_rows("users", "id,public_name")
             if (row.get("public_name") or "").strip()]
    return jsonify(sorted(users, key=lambda u: u["public_name"].casefold()))


@app.get("/api/events")
def list_events():
    return jsonify(event_snapshot())


@app.get("/api/reports")
def reports():
    events = event_snapshot()
    return jsonify(
        events=events,
        total_registrations=sum(e["registered_count"] for e in events),
        total_capacity=sum(e["capacity"] or 0 for e in events),
        active_events=sum(e["status"] in ("open", "upcoming", "full") for e in events),
        organizers=len({e["organizer_id"] for e in events if e["organizer_id"]}),
    )


@app.post("/api/events")
def create_event():
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return jsonify(error="Expected a JSON object"), 400
    title = body.get("title")
    capacity = body.get("capacity")
    organizer = body.get("organizer_id")
    if not valid_uuid(organizer):
        return jsonify(error="Select a valid organizer"), 400
    if not isinstance(title, str) or not 1 <= len(title.strip()) <= 150:
        return jsonify(error="Enter a title between 1 and 150 characters"), 400
    if type(capacity) is not int or not 1 <= capacity <= 2147483647:
        return jsonify(error="Capacity must be a positive integer"), 400
    if not supabase.table("users").select("id").eq("id", organizer).execute().data:
        return jsonify(error="Organizer not found"), 404
    event = {"id": str(uuid4()), "organizer_id": organizer, "title": title.strip(),
             "capacity": capacity, "status": "upcoming"}
    result = supabase.table("events").insert(event).execute()
    return jsonify(with_counts(result.data[0], 0)), 201


@app.get("/api/events/<id>")
def event_details(id):
    if not valid_uuid(id):
        return jsonify(error="Invalid event ID"), 400
    event = find_event(id)
    if not event:
        return jsonify(error="Event not found"), 404
    booked = (supabase.table("registrations").select("id", count="exact")
              .eq("event_id", id).limit(1).execute())
    return jsonify(with_counts(event, booked.count))


@app.post("/api/registrations")
def create_registration():
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return jsonify(error="Expected a JSON object"), 400
    user_id = body.get("user_id")
    event_id = body.get("event_id")
    if not valid_uuid(user_id) or not valid_uuid(event_id):
        return jsonify(error="user_id and event_id must be UUIDs"), 400

    user = supabase.table("users").select("id").eq("id", user_id).execute()
    if not user.data:
        return jsonify(error="User not found"), 404

    # Serialize checks and inserts within this Flask process.
    with registration_lock:
        event = find_event(event_id)
        if not event:
            return jsonify(error="Event not found"), 404

        if event["status"] in ("closed", "full", "draft", "cancelled"):
            return jsonify(error="Event is not open for registration"), 409
        registrations = supabase.table("registrations")
        duplicate = (registrations.select("id").eq("event_id", event_id)
                     .eq("user_id", user_id).limit(1).execute())
        if duplicate.data:
            return jsonify(error="Already registered"), 409

        capacity = event["capacity"]
        if capacity is not None:
            booked = (registrations.select("id", count="exact")
                      .eq("event_id", event_id).limit(1).execute())
            if booked.count >= capacity:
                return jsonify(error="Event is full"), 409

        registration = {
            "id": str(uuid4()),
            "user_id": user_id,
            "event_id": event_id,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        result = registrations.insert(registration).execute()
        return jsonify(result.data[0]), 201


@app.get("/api/me/registrations")
def my_registrations():
    user_id = request.args.get("user_id")
    if not valid_uuid(user_id):
        return jsonify(error="A valid user_id is required"), 400
    return jsonify(all_rows("registrations", REGISTRATION_FIELDS, user_id=user_id))


@app.get("/api/events/<id>/registrations")
def event_attendees(id):
    if not valid_uuid(id):
        return jsonify(error="Invalid event ID"), 400
    if not find_event(id):
        return jsonify(error="Event not found"), 404
    return jsonify(all_rows("registrations", "id,user_id,created_at", event_id=id))


if __name__ == '__main__':
    app.run(port=int(os.getenv("PORT", "5000")))
