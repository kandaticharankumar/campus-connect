export const host = "https://campus-connect-8y4z.onrender.com/api";
export async function request(path, body, signal) {
  const response = await fetch(host + path, {
    credentials: "omit",
    signal,
    ...(body && {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok)
    throw Error(
      response.status +
        " · " +
        (data?.error ||
          data?.message ||
          (response.status === 409
            ? "Registration conflict"
            : "Request failed")),
    );
  if (!data && !body) throw Error("No data received");
  return data;
}
export function list(data, key) {
  const rows =
    data?.[key] ?? data?.data?.[key] ?? data?.data ?? data?.attendees ?? data;
  if (!Array.isArray(rows)) throw Error("Unexpected response format");
  return rows;
}
export function event(row) {
  const capacity = Number(row.capacity);
  const count =
    row.registration_count ??
    row.registered_count ??
    row.registrations_count ??
    row.registered ??
    row.attendee_count ??
    (row.available_seats != null ? capacity - row.available_seats : null);
  const title = row.title || row.name || "Untitled event";

  const category =
    row.category ||
    (/music|art|acoustic|film/i.test(title)
      ? "Music & Arts"
      : /career|mixer/i.test(title)
        ? "Career"
        : /sport|hoop|3v3/i.test(title)
          ? "Sports"
          : /hack|tech|cloud|code|ai\b|python|data science|machine learning|docker|javascript|sql|api\b|react|kubernetes|git\b|cybersecurity/i.test(
                title,
              )
            ? "Tech & AI"
            : "Campus");
  const photo = { "Tech & AI": 0, "Music & Arts": 1, Career: 2 }[category];
  return {
    id: row.id ?? row.event_id,
    title,
    category,
    capacity,
    count,
    owner: row.organizer_id,
    description: row.description || row.desc,
    venue: row.venue || row.location,
    date: row.datetime || row.event_date || row.start_time,
    image: row.image_url || (photo != null ? "/" + photo + ".jpg" : null),
    status:
      capacity && count >= capacity
        ? "full"
        : String(
            row.status ||
              (capacity && count / capacity >= 0.9 ? "filling fast" : "open"),
          ).toLowerCase(),
  };
}
