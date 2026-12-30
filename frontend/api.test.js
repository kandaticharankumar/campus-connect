import { test } from "node:test";
import assert from "node:assert/strict";
import { request, event, list } from "./api.js";

test("event data and capacity", () => {
  const [row] = list(
    { events: [{ id: "abc", capacity: 20, available_seats: 2 }] },
    "events",
  );
  assert.equal(event(row).status, "filling fast");
  assert.equal(event({ ...row, available_seats: 0 }).status, "full");
  assert.deepEqual(list({ registrations: [] }, "registrations"), []);
  assert.throws(() => list({}, "events"));
});
test("registration payload and conflict without credentials", async (t) => {
  const body = { user_id: "u", event_id: "e" };
  let status = 201;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(
      url,
      "https://campus-connect-8y4z.onrender.com/api/registrations",
    );
    assert.equal(options.credentials, "omit");
    assert.equal(options.method, "POST");
    assert.deepEqual(JSON.parse(options.body), body);
    return Response.json(
      status === 201 ? { id: "r" } : { error: "Already registered" },
      { status },
    );
  });
  assert.deepEqual(await request("/registrations", body), { id: "r" });
  status = 409;
  await assert.rejects(
    request("/registrations", body),
    /409.*Already registered/,
  );
});
