const express = require("express");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const Database = require("better-sqlite3");
const crypto = require("crypto");
const path = require("path");
const fs = require("fs");

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 8080;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "change-this-before-deploying";
const SESSION_SECRET = process.env.SESSION_SECRET || "development-only-change-me";
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
fs.mkdirSync(DATA_DIR, { recursive: true });

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));
app.use("/api/", rateLimit({ windowMs: 15 * 60 * 1000, limit: 120, standardHeaders: "draft-7", legacyHeaders: false }));

const db = new Database(path.join(DATA_DIR, "mips-freshers.sqlite"));
db.pragma("journal_mode = WAL");
db.exec(`
  CREATE TABLE IF NOT EXISTS students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    department TEXT NOT NULL,
    year TEXT NOT NULL DEFAULT '1st Year',
    bio TEXT DEFAULT '',
    photo TEXT DEFAULT '',
    instagram TEXT DEFAULT '',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS registrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    department TEXT NOT NULL,
    message TEXT DEFAULT '',
    pass_code TEXT UNIQUE,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
`);
const registrationColumns = db.prepare("PRAGMA table_info(registrations)").all().map(c => c.name);
if (!registrationColumns.includes("pass_code")) db.exec("ALTER TABLE registrations ADD COLUMN pass_code TEXT");

const count = db.prepare("SELECT COUNT(*) AS n FROM students").get().n;
if (!count) {
  const seed = db.prepare("INSERT INTO students (name, department, year, bio, photo) VALUES (?, ?, ?, ?, ?)");
  [
    ["Aarav Das", "Pharmacy", "1st Year", "Curious minds. New beginnings.", "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=500"],
    ["Ananya Roy", "Pharmacy", "1st Year", "Here to make memories that stay.", "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500"],
    ["Ritwik Saha", "Pharmacy", "1st Year", "A little ambition, a lot of energy.", "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=500"],
    ["Ishita Deb", "Pharmacy", "1st Year", "Making every moment count.", "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=500"]
  ].forEach(row => seed.run(...row));
}

const sessions = new Map();
function tokenFor(password) {
  return crypto.createHmac("sha256", SESSION_SECRET).update(password + Date.now() + crypto.randomBytes(16).toString("hex")).digest("hex");
}
function requireAdmin(req, res, next) {
  const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  const expiry = sessions.get(token);
  if (!expiry || expiry < Date.now()) {
    sessions.delete(token);
    return res.status(401).json({ error: "Please sign in again." });
  }
  next();
}

app.get("/api/config", (req, res) => res.json({
  eventDate: process.env.EVENT_DATE || "2026-12-20T17:00:00+05:30",
  eventName: "ATΛRAXIA 04",
  eventEdition: "MIPS FRESHERS · 2026"
}));

app.get("/api/students", (req, res) => {
  const q = String(req.query.q || "").trim().slice(0, 80);
  const dept = String(req.query.department || "").trim().slice(0, 80);
  let rows = db.prepare("SELECT id, name, department, year, bio, photo, instagram FROM students ORDER BY id DESC").all();
  if (q) rows = rows.filter(s => (s.name + " " + s.department + " " + s.bio).toLowerCase().includes(q.toLowerCase()));
  if (dept && dept !== "All") rows = rows.filter(s => s.department === dept);
  res.json(rows);
});

app.post("/api/register", rateLimit({ windowMs: 60 * 60 * 1000, limit: 8 }), (req, res) => {
  const { name, email, phone, department, message = "" } = req.body || {};
  if (![name, email, phone, department].every(v => typeof v === "string" && v.trim())) {
    return res.status(400).json({ error: "Please complete all required fields." });
  }
  if (name.length > 90 || email.length > 150 || phone.length > 24 || department.length > 80 || message.length > 500) {
    return res.status(400).json({ error: "One or more fields are too long." });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "Enter a valid email address." });
  const passCode = "MIPS26-" + crypto.randomBytes(4).toString("hex").toUpperCase();
  const info = db.prepare("INSERT INTO registrations (name, email, phone, department, message, pass_code) VALUES (?, ?, ?, ?, ?, ?)")
    .run(name.trim(), email.trim().toLowerCase(), phone.trim(), department.trim(), String(message).trim(), passCode);
  res.status(201).json({ success: true, id: info.lastInsertRowid, passCode, passUrl: `/pass.html?code=${passCode}`, message: "Registration received. Your digital entry pass is ready." });
});

app.get("/api/pass/:code", async (req, res) => {
  const code = String(req.params.code || "").trim().toUpperCase().slice(0, 40);
  const record = db.prepare("SELECT id, name, department, pass_code, created_at FROM registrations WHERE pass_code = ?").get(code);
  if (!record) return res.status(404).json({ error: "Pass not found. Check your pass ID." });
  const QRCode = require("qrcode");
  const passUrl = `${req.protocol}://${req.get("host")}/pass.html?code=${encodeURIComponent(record.pass_code)}`;
  const qr = await QRCode.toDataURL(passUrl, { width: 320, margin: 1, errorCorrectionLevel: "M" });
  res.json({ ...record, qr, passUrl, eventName: "ATΛRAXIA 04", eventEdition: "MIPS FRESHERS · 2026" });
});

app.post("/api/admin/login", (req, res) => {
  const password = String((req.body || {}).password || "");
  const a = Buffer.from(password);
  const b = Buffer.from(ADMIN_PASSWORD);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(401).json({ error: "Incorrect password." });
  const token = tokenFor(password);
  sessions.set(token, Date.now() + 8 * 60 * 60 * 1000);
  res.json({ token, expiresIn: 28800 });
});

app.get("/api/admin/overview", requireAdmin, (req, res) => {
  res.json({
    students: db.prepare("SELECT COUNT(*) AS n FROM students").get().n,
    registrations: db.prepare("SELECT COUNT(*) AS n FROM registrations").get().n,
    latest: db.prepare("SELECT id, name, email, phone, department, created_at FROM registrations ORDER BY id DESC LIMIT 8").all()
  });
});
app.get("/api/admin/registrations", requireAdmin, (req, res) => {
  res.json(db.prepare("SELECT * FROM registrations ORDER BY id DESC").all());
});
app.post("/api/admin/students", requireAdmin, (req, res) => {
  const { name, department, year = "1st Year", bio = "", photo = "", instagram = "" } = req.body || {};
  if (![name, department].every(v => typeof v === "string" && v.trim())) return res.status(400).json({ error: "Name and department are required." });
  if ([name, department, year, bio, photo, instagram].some(v => typeof v !== "string" || v.length > 500)) return res.status(400).json({ error: "Invalid field values." });
  const info = db.prepare("INSERT INTO students (name, department, year, bio, photo, instagram) VALUES (?, ?, ?, ?, ?, ?)")
    .run(name.trim(), department.trim(), year.trim(), bio.trim(), photo.trim(), instagram.trim());
  res.status(201).json({ id: info.lastInsertRowid });
});
app.delete("/api/admin/students/:id", requireAdmin, (req, res) => {
  const info = db.prepare("DELETE FROM students WHERE id = ?").run(Number(req.params.id));
  if (!info.changes) return res.status(404).json({ error: "Student not found." });
  res.json({ success: true });
});
app.post("/api/admin/logout", requireAdmin, (req, res) => {
  sessions.delete((req.headers.authorization || "").replace(/^Bearer\s+/i, ""));
  res.json({ success: true });
});

app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, "0.0.0.0", () => console.log(`MIPS Freshers 2026 running on ${PORT}`));
