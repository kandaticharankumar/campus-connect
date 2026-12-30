import {
  Check,
  Layers,
  Cpu,
  Music,
  Briefcase,
  Trophy,
  Search,
} from "lucide-react";
import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { request, list, event } from "./api";

function useRemote(path, version = 0) {
  const [state, set] = useState({});
  const key = path + "#" + version;
  useEffect(() => {
    if (!path) {
      set({});
      return;
    }
    const controller = new AbortController();
    request(path, null, controller.signal)
      .then((data) => set({ key, data }))
      .catch((e) => {
        if (!controller.signal.aborted) set({ key, error: e.message });
      });
    return () => controller.abort();
  }, [key, path]);
  return !path ? {} : state.key === key ? { ...state } : { loading: true };
}
function rows(state, name) {
  if (!state.data) return [];
  try {
    return list(state.data, name);
  } catch (e) {
    state.error = e.message;
    return [];
  }
}
const seats = (e) =>
  e.count == null ? e.capacity || "—" : e.count + " / " + (e.capacity || "—");
const percent = (e) =>
  e.count != null && e.capacity
    ? Math.round((e.count / e.capacity) * 100)
    : null;
const total = (events) =>
  events.every((e) => e.count != null)
    ? events.reduce((n, e) => n + Number(e.count), 0)
    : null;
const cap = (events) => events.reduce((n, e) => n + (e.capacity || 0), 0);
function Status({ e }) {
  return (
    <small
      className={
        e.status === "full" ? "red" : e.status === "open" ? "green" : "amber"
      }
    >
      {e.status}
    </small>
  );
}
function Feedback({ state }) {
  return <div role="status">{state.loading ? "Loading…" : state.error}</div>;
}
function Identifier({ label, value, onChange }) {
  const [draft, set] = useState(value);
  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        onChange(draft.trim());
      }}
    >
      <input
        aria-label={label}
        placeholder={label}
        value={draft}
        onChange={(ev) => set(ev.target.value)}
      />
      <button className="gold">Apply</button>
    </form>
  );
}
function Modal({
  users,
  e,
  attendees,
  close,
  uid,
  setUid,
  org,
  setOrg,
  demo,
  refresh,
  joined,
}) {
  const dialog = useRef();
  const [pending, busy] = useState(false),
    [message, say] = useState("");
  const id = encodeURIComponent(e.id);
  const state = useRemote(
    demo
      ? null
      : attendees
        ? org
          ? "/events/" +
            id +
            "/registrations?organizer_id=" +
            encodeURIComponent(org)
          : null
        : "/events/" + id,
  );
  const people = rows(attendees ? state : {}, "registrations");
  const info =
    state.data && !attendees
      ? event(state.data.event ?? state.data.data ?? state.data)
      : e;
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  async function submit(ev) {
    ev.preventDefault();
    const user_id = ev.target.elements.user_id.value.trim();
    if (!user_id || pending) return;
    busy(true);
    try {
      await request("/registrations", { event_id: e.id, user_id });
      setUid(user_id);
      say("Seat reserved!");
      refresh();
    } catch (err) {
      say(err.message);
      busy(false);
    }
  }
  return (
    <dialog ref={dialog} onCancel={close} aria-label={e.title}>
      <button className="close" onClick={close} aria-label="Close">
        ×
      </button>
      <h2>{attendees ? "Event Attendees" : "Event Details"}</h2>
      <h3>{e.title}</h3>
      <code>{e.id}</code>
      {attendees ? (
        <>
          <Identifier label="Organizer UUID" value={org} onChange={setOrg} />
          {people.map((p, i) => (
            <div className="item" key={i}>
              {p.email || p.user_email || p.user?.email || p.user_id || p.id}
              <br />
              <code>{p.created_at || p.registered_at}</code>
            </div>
          ))}
          {state.data && !people.length && !state.error && "No attendees yet."}
        </>
      ) : (
        <>
          <p>{info.description}</p>
          <p>
            {seats(info)} seats <Status e={info} />
          </p>
        </>
      )}
      <Feedback state={state} />
      {demo ? (
        <p>Read-only design preview</p>
      ) : (
        !attendees && (
          <form onSubmit={submit}>
            {users.length ? (
              <select
                name="user_id"
                aria-label="Register as"
                required
                defaultValue={uid}
              >
                <option value="">Select a user</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.public_name}
                  </option>
                ))}
              </select>
            ) : (
              <input
                required
                name="user_id"
                aria-label="User ID"
                placeholder="User ID"
                defaultValue={uid}
              />
            )}
            <button
              disabled={
                pending ||
                state.loading ||
                ["full", "closed", "cancelled", "draft"].includes(info.status)
              }
              className="blue"
            >
              Confirm Registration
            </button>
          </form>
        )
      )}
      <strong role="status">{message}</strong>
    </dialog>
  );
}
function Reports({ events, report }) {
  const count = report?.total_registrations ?? total(events),
    capacity = report?.total_capacity ?? cap(events);
  function download() {
    const csv = [
      ["Event", "ID", "Organizer", "Registered", "Capacity", "Status"],
      ...events.map((e) => [
        e.title,
        e.id,
        e.owner,
        e.count,
        e.capacity,
        e.status,
      ]),
    ]
      .map((r) =>
        r
          .map(
            (v) =>
              '"' +
              String(v ?? "")
                .replace(/^([=+@-])/, "'$1")
                .replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    link.download = "quadpulse.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  const full = events.filter((e) => e.status === "full").length;
  return (
    <>
      <Banner
        role="admin"
        title="Campus Event Reports & Attendance"
        note="Track registrations and available seats across campus."
      >
        <button className="blue" disabled={!events.length} onClick={download}>
          <Download /> Export CSV Report
        </button>
      </Banner>
      <div className="metrics">
        {[
          ["Total registrations", count, UserCheck, "Across listed events"],
          [
            "Active events",
            report?.active_events ??
              events.filter((e) =>
                ["open", "upcoming", "full", "filling fast"].includes(e.status),
              ).length,
            CalendarCheck,
            full + " full",
          ],
          [
            "Avg Capacity Fill",
            capacity && count != null
              ? ((100 * count) / capacity).toFixed(1) + "%"
              : null,
            ChartPie,
            (count ?? "—") + " / " + capacity + " total seats",
          ],
          [
            "Organizers",
            report?.organizers ??
              new Set(events.map((e) => e.owner).filter(Boolean)).size,
            Users,
            "Hosting listed events",
          ],
        ].map(([label, n, Icon, note]) => (
          <section key={label}>
            <div className="row">
              {label}
              <Icon />
            </div>
            <strong>{n ?? "—"}</strong>
            {note}
          </section>
        ))}
      </div>
      <Table
        title="Events & Registrations Report"
        note="Attendance and capacity by event"
        headers={[
          "Event ID",
          "Event",
          "Organizer ID",
          "Seats / capacity",
          "Fill Rate",
          "Status",
        ]}
        data={events.map((e) => [
          e.id,
          e.title,
          e.owner,
          seats(e),
          percent(e) == null ? "—" : percent(e) + "%",
          <Status e={e} />,
        ])}
      />
    </>
  );
}
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/work-sans";
import "@fontsource/ibm-plex-mono/500.css";
import {
  Zap,
  Database,
  ArrowLeftRight,
  Clock,
  MapPin,
  UserCheck,
  Users,
  Download,
  CalendarCheck,
  ChartPie,
  RefreshCw,
  CalendarPlus,
  ArrowRight,
} from "lucide-react";
import { USERS, EVENTS, REGISTRATIONS } from "./sample";
import "./style.css";
function Table({ title, note, headers, data, empty }) {
  return (
    <section className="table">
      <div className="row">
        <div>
          <h2>{title}</h2>
          <code>{note}</code>
        </div>
        <small>{data.length} rows</small>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {headers.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((r, i) => (
              <tr key={i}>
                {r.map((v, j) => (
                  <td key={j}>{v ?? "—"}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!data.length && <p>{empty || "No records available."}</p>}
    </section>
  );
}
function Banner({ role, title, note, id, email, children }) {
  return (
    <section className="row hero">
      <div>
        <div className="line">
          <span className="eyebrow">
            {role === "student"
              ? "Student hub"
              : role === "organizer"
                ? "Organizer studio"
                : "Admin reports"}
          </span>
        </div>
        <h1>{title}</h1>
        <p>{note}</p>
      </div>
      {children}
    </section>
  );
}
function CreateEvent({ uid, demo, refresh }) {
  const [message, set] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(ev) {
    ev.preventDefault();
    const form = ev.currentTarget,
      data = new FormData(form);
    if (!uid || demo || busy) return;
    setBusy(true);
    set("");
    try {
      const created = await request("/events", {
        title: data.get("title").trim(),
        capacity: Number(data.get("capacity")),
        organizer_id: uid,
      });
      form.reset();
      set("Published " + created.title + ".");
      refresh();
    } catch (e) {
      set(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <div className="row">
        <h2>
          <CalendarPlus /> Create Event
        </h2>
        <code>New events are published as upcoming</code>
      </div>
      <form className="draft" onSubmit={submit}>
        <label>
          Title
          <input required maxLength={150} name="title" />
        </label>
        <label>
          Capacity
          <input
            required
            type="number"
            name="capacity"
            min="1"
            max="2147483647"
          />
        </label>
        <button className="blue" disabled={!uid || busy || demo}>
          {busy ? "Publishing?" : "Publish Event"}
        </button>
      </form>
      <p role="status">
        {message ||
          (demo
            ? "Preview only"
            : !uid
              ? "Select an organizer above to publish."
              : "")}
      </p>
    </section>
  );
}
const samples = {
  student: USERS,
  organizer: {
    [EVENTS[0].organizer_id]: { email: "acm.robotics@college.edu" },
    [EVENTS[1].organizer_id]: { email: "acoustic.union@college.edu" },
  },
  admin: {
    "adm-0004-9e12-4a1b-8c01": { email: "dean.life@college.edu" },
    "adm-0011-9e12-4a1b-9d02": { email: "activities@college.edu" },
  },
};
function App() {
  const [role, switchRole] = useState("student"),
    [ids, setIds] = useState({}),
    [sample, pick] = useState({}),
    [filter, choose] = useState("All Events"),
    [modal, open] = useState(null),
    [version, bump] = useState(0),
    [roster, select] = useState(null);
  const directory = useRemote("/users");
  const users = rows(directory, "users");
  const report = useRemote(role === "admin" ? "/reports" : null, version);
  const source = useRemote("/events", version);
  const live = rows(source, "events");
  const demo = !!source.error;
  const events = (demo ? EVENTS : live).map(event);
  const org = role === "organizer";
  const uid = demo
    ? sample[role] || Object.keys(samples[role])[0]
    : ids[role] || "";
  const setUid = (id) => setIds((prev) => ({ ...prev, [role]: id }));
  const refresh = () => bump((v) => v + 1);
  const mine = useRemote(
    uid && !demo && role !== "admin"
      ? "/me/registrations?user_id=" + encodeURIComponent(uid)
      : null,
    version,
  );
  const regs = demo
    ? REGISTRATIONS.filter((r) => r.user_id === uid)
    : rows(mine, "registrations");
  const people = useRemote(
    org && uid && roster && !demo
      ? "/events/" +
          encodeURIComponent(roster) +
          "/registrations?organizer_id=" +
          encodeURIComponent(uid)
      : null,
    version,
  );
  const attendees = rows(people, "registrations");
  const [query, search] = useState("");
  const visible = events
    .filter((e) =>
      [e.title, e.venue, e.description, e.category]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
    )
    .filter((e) => org || filter === "All Events" || filter === e.category);
  const categories = [
    ...new Set([
      "All Events",
      "Tech & AI",
      "Music & Arts",
      "Career",
      "Sports",
      ...events.map((e) => e.category),
    ]),
  ];
  function card(e, i) {
    const featured = !org && !i;
    const joined = regs.some((r) => (r.event_id ?? r.event?.id) === e.id);
    const owned = org && uid && e.owner === uid;
    const closed = ["full", "closed", "cancelled", "draft"].includes(e.status);
    return (
      <article key={e.id} className={featured ? "feature" : ""}>
        {!org && (e.image || e.category === "Sports" || featured) && (
          <img
            alt=""
            src={
              e.image || (e.category === "Sports" ? "/sports.jpg" : "/0.jpg")
            }
            onError={(ev) => (ev.currentTarget.hidden = true)}
          />
        )}
        <div className="body">
          <div className="row">
            <code className="link">{owned ? "Your event" : e.category}</code>
            <small className={closed ? "red" : ""}>
              {closed
                ? e.status
                : e.count == null
                  ? e.status
                  : Math.max(0, e.capacity - e.count) + " spots left"}
            </small>
          </div>
          <h2>{e.title}</h2>
          <p>{e.description}</p>
          <div className="line meta">
            {e.date && (
              <code>
                <Clock /> {e.date}
              </code>
            )}
            {e.venue && (
              <code>
                <MapPin /> {e.venue}
              </code>
            )}
            {org && <code>{e.owner}</code>}
          </div>
          <div className="actions">
            <div className="row">
              <code>
                {e.count == null
                  ? "Capacity: " + seats(e) + " seats"
                  : seats(e) + " seats filled"}
              </code>
              <code>{percent(e) != null && percent(e) + "%"}</code>
            </div>
            {percent(e) != null && (
              <progress
                max="100"
                value={percent(e)}
                aria-label="Capacity filled"
              />
            )}
            <div className="row">
              <button onClick={() => open(e)}>View Details</button>
              {org && (owned || !uid || !e.owner) ? (
                <button
                  className="blue"
                  onClick={() => {
                    select(e.id);
                    setTimeout(
                      () =>
                        document
                          .querySelector("#roster")
                          ?.scrollIntoView({ behavior: "smooth" }),
                      0,
                    );
                  }}
                >
                  View Attendees
                </button>
              ) : (
                <button
                  className="blue"
                  disabled={closed || joined}
                  onClick={() => open(e)}
                >
                  {joined
                    ? "Registered"
                    : closed
                      ? e.status
                      : featured
                        ? "Reserve a seat"
                        : "Register Now"}
                  {joined ? <Check /> : !closed && <ArrowRight />}
                </button>
              )}
            </div>
          </div>
        </div>
      </article>
    );
  }
  return (
    <>
      <header>
        <div className="wrap row">
          <div className="line">
            <i>
              <Zap />
            </i>
            <div>
              <strong>QuadPulse</strong>
              <code>CAMPUS EVENT CONNECT</code>
            </div>
            <span className="badge">
              {demo
                ? "Preview"
                : source.loading
                  ? "Connecting…"
                  : "Live events"}
            </span>
          </div>
          <div className="line controls">
            {demo ? (
              <label>
                <Database /> Preview as
                <select
                  value={uid}
                  onChange={(ev) =>
                    pick({ ...sample, [role]: ev.target.value })
                  }
                >
                  {Object.entries(samples[role]).map(([id, u]) => (
                    <option key={id} value={id}>
                      {u.email}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              role !== "admin" &&
              (users.length ? (
                <label>
                  <Database />
                  {org ? "Organizer" : "Student"}
                  <select
                    value={uid}
                    onChange={(ev) => {
                      setUid(ev.target.value);
                      select(null);
                    }}
                  >
                    <option value="">Select a user</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.public_name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <div className="line">
                  <Database />
                  <Identifier
                    key={role + uid}
                    label="User ID"
                    value={uid}
                    onChange={setUid}
                  />
                </div>
              ))
            )}
            <label className="role">
              <ArrowLeftRight /> Role
              <select
                value={role}
                onChange={(ev) => {
                  switchRole(ev.target.value);
                  choose("All Events");
                  search("");
                  select(null);
                }}
              >
                {Object.keys(samples).map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
            <button aria-label="Refresh events" onClick={refresh}>
              <RefreshCw />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        {demo && (
          <div className="notice row" role="alert">
            <span title={source.error}>
              Live events are unavailable. Showing sample data.
            </span>
            <button onClick={refresh}>Retry live data</button>
          </div>
        )}
        {role === "admin" ? (
          <>
            <Feedback state={report} />
            <Reports
              report={report.data}
              events={report.data?.events?.map(event) ?? events}
            />
          </>
        ) : (
          <>
            <Banner
              role={role}
              id={uid}
              email={demo ? samples[role][uid].email : null}
              title={org ? "Manage your events" : "This week on campus"}
              note={
                org
                  ? "Inspect attendee lists for your events or register for campus events."
                  : "Find your next workshop, game or night out."
              }
            >
              <div className="summary line">
                <UserCheck />
                <div>
                  <code>{org ? "YOUR EVENTS" : "MY SCHEDULE"}</code>
                  <strong>
                    {org
                      ? events.filter((e) => e.owner === uid).length +
                        " Owned • "
                      : ""}
                    {demo || mine.data
                      ? regs.length + " registrations"
                      : "Select a user above"}
                  </strong>
                </div>
              </div>
            </Banner>
            {org && <CreateEvent {...{ uid, demo, refresh }} />}
            <div className="row">
              {org ? (
                <h2>Owned & Campus Events</h2>
              ) : (
                <div className="line tabs">
                  {categories.map((c) => (
                    <button
                      key={c}
                      aria-pressed={filter === c}
                      className={filter === c ? "blue" : ""}
                      onClick={() => choose(c)}
                    >
                      {
                        {
                          "All Events": <Layers />,
                          "Tech & AI": <Cpu />,
                          "Music & Arts": <Music />,
                          Career: <Briefcase />,
                          Sports: <Trophy />,
                        }[c]
                      }
                      {c}
                    </button>
                  ))}
                </div>
              )}
              <div className="line tools">
                <code aria-live="polite">
                  {visible.length} {visible.length === 1 ? "event" : "events"}
                </code>
                <label className="search">
                  <Search />
                  <input
                    type="search"
                    placeholder="Search events"
                    aria-label="Search events"
                    value={query}
                    onChange={(ev) => search(ev.target.value)}
                  />
                </label>
              </div>
            </div>
            <div className="cards">
              {visible.map(card)}
              {!visible.length &&
                (source.loading ? "Loading events…" : "No matching events.")}
            </div>
            {org && (
              <div id="roster">
                <Table
                  title={
                    "Attendee List" +
                    (roster
                      ? " · " +
                        (events.find((e) => e.id === roster)?.title || roster)
                      : "")
                  }
                  note="Registrations for the selected event"
                  headers={[
                    "Registration ID",
                    "user_id",
                    "Public name",
                    "Registered on",
                  ]}
                  data={attendees.map((p) => [
                    p.id,
                    p.user_id,
                    users.find((u) => u.id === p.user_id)?.public_name,
                    p.created_at,
                  ])}
                  empty={
                    !roster
                      ? "Select View Attendees on an event."
                      : demo
                        ? "Live rosters are unavailable in preview."
                        : !uid
                          ? "Select an organizer."
                          : people.error ||
                            (people.loading ? "Loading…" : "No attendees yet.")
                  }
                />
              </div>
            )}
            <Table
              title="My Registrations"
              note="Your reserved places across campus"
              headers={[
                "Registration ID",
                "Event",
                "Event ID",
                "Registered on",
              ]}
              data={regs.map((r) => [
                r.id || r.registration_id,
                r.event_title ||
                  r.event?.title ||
                  events.find((e) => e.id === r.event_id)?.title,
                r.event_id,
                r.created_at || r.registered_at,
              ])}
              empty={
                mine.error ||
                (!uid
                  ? "Select a user to load registrations."
                  : mine.loading
                    ? "Loading…"
                    : "No registrations yet.")
              }
            />
          </>
        )}
      </main>
      {modal && (
        <Modal
          e={modal}
          close={() => open(null)}
          {...{ users, uid, setUid, demo, refresh }}
        />
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
