export const USERS = {
  "841e2f90-0841-4c3d-9e12-001122334401": {
    email: "maya.patel@college.edu",
    role: "student",
  },
  "1094a8b2-1094-4d1e-8a21-001122334402": {
    email: "liam.chen@college.edu",
    role: "student",
  },
  "2219c3d4-2219-4f8a-b310-001122334403": {
    email: "zoe.brooks@college.edu",
    role: "student",
  },
};

export const EVENTS = [
  {
    id: "evt-4020-9a1b-4c3d-8e11",
    title: "Midnight Hackathon Kickoff",
    category: "Tech & AI",
    venue: "Engineering Hall 204",
    datetime: "Fri 7:00 PM",
    organizer_id: "org-0112-7b2c-4d1e-9f01",
    registered: 142,
    capacity: 160,
    status: "open",

    desc: "Build a campus utility in 24 hours. Free pizza, hardware lab access, and mentor office hours.",
  },
  {
    id: "evt-4080-2d4e-4f5a-9b22",
    title: "Open Mic & Acoustic Night",
    category: "Music & Arts",
    venue: "Student Union Stage",
    datetime: "Sat 8:00 PM",
    organizer_id: "org-0205-8c3d-4e2f-a102",
    registered: 88,
    capacity: 100,
    status: "open",

    desc: "Live indie sets from student bands, espresso bar, and open sign-up slots.",
  },
  {
    id: "evt-4150-3e5f-4a6b-8c33",
    title: "Spring Career & Club Mixer",
    category: "Career",
    venue: "Quad Pavilion",
    datetime: "Thu 5:30 PM",
    organizer_id: "org-0112-7b2c-4d1e-9f01",
    registered: 116,
    capacity: 150,
    status: "open",

    desc: "Meet 25+ alumni founders, student lab leads, and summer internship recruiters.",
  },
  {
    id: "evt-4210-4f6a-4b7c-9d44",
    title: "Intramural 3v3 Twilight Hoops",
    category: "Sports",
    venue: "Rec Center Court B",
    datetime: "Sun 6:00 PM",
    organizer_id: "org-0205-8c3d-4e2f-a102",
    registered: 48,
    capacity: 48,
    status: "full",

    desc: "Fast-paced bracket tournament with live DJ, hydration station, and trophy points.",
  },
];

export const REGISTRATIONS = [
  {
    id: "reg-9001-aa11",
    user_id: "841e2f90-0841-4c3d-9e12-001122334401",
    event_id: "evt-4020-9a1b-4c3d-8e11",
    created_at: "2026-12-04T18:12:00Z",
  },
  {
    id: "reg-9002-bb22",
    user_id: "841e2f90-0841-4c3d-9e12-001122334401",
    event_id: "evt-4150-3e5f-4a6b-8c33",
    created_at: "2026-12-04T19:45:00Z",
  },
];
