const $ = (s) => document.querySelector(s);
const studentGrid = $("#studentGrid");
let allStudents = [];

async function api(url, options = {}) {
  const res = await fetch(url, { headers: { "Content-Type": "application/json", ...(options.headers || {}) }, ...options });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}
function escapeHTML(value="") {
  return String(value).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
}
function renderStudents(rows) {
  $("#studentCount").textContent = `${rows.length} ${rows.length === 1 ? "STUDENT" : "STUDENTS"}`;
  if (!rows.length) { studentGrid.innerHTML = '<div class="loading-card">NO MATCHES YET. TRY ANOTHER SEARCH.</div>'; return; }
  studentGrid.innerHTML = rows.map((s, i) => `
    <article class="student-card">
      <span class="student-index">${String(i + 1).padStart(2,"0")}</span>
      <div class="student-photo"><img src="${escapeHTML(s.photo || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=500")}" alt="${escapeHTML(s.name)}" loading="lazy" onerror="this.src='https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=500'"></div>
      <div class="student-meta"><small>${escapeHTML(s.department.toUpperCase())} · ${escapeHTML(s.year.toUpperCase())}</small><h3>${escapeHTML(s.name)}</h3><p>${escapeHTML(s.bio || "A new story begins.")}</p></div>
    </article>`).join("");
}
async function loadStudents() {
  try {
    allStudents = await api("/api/students");
    const departments = [...new Set(allStudents.map(s => s.department))].sort();
    $("#departmentFilter").innerHTML = '<option>All</option>' + departments.map(d => `<option>${escapeHTML(d)}</option>`).join("");
    filterStudents();
  } catch (e) { studentGrid.innerHTML = '<div class="loading-card">THE DIRECTORY COULD NOT LOAD. PLEASE REFRESH.</div>'; }
}
function filterStudents() {
  const q = $("#studentSearch").value.toLowerCase().trim(), d = $("#departmentFilter").value;
  renderStudents(allStudents.filter(s => (!q || `${s.name} ${s.department} ${s.bio}`.toLowerCase().includes(q)) && (d === "All" || s.department === d)));
}
$("#studentSearch").addEventListener("input", filterStudents);
$("#departmentFilter").addEventListener("change", filterStudents);

$("#registrationForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = e.currentTarget.querySelector("button"), status = $("#formStatus");
  btn.disabled = true; btn.querySelector("span").textContent = "SENDING...";
  try {
    const payload = Object.fromEntries(new FormData(e.currentTarget).entries());
    const result = await api("/api/register", { method: "POST", body: JSON.stringify(payload) });
    status.innerHTML = `${escapeHTML(result.message)} <a class="pass-result-link" href="${escapeHTML(result.passUrl)}">OPEN YOUR DIGITAL PASS ↗</a>`;
    e.currentTarget.reset();
  } catch (err) { status.textContent = err.message; }
  finally { btn.disabled = false; btn.querySelector("span").textContent = "SUBMIT REGISTRATION"; }
});

function startCountdown(date) {
  const target = new Date(date).getTime();
  function tick() {
    let diff = Math.max(0, target - Date.now());
    const vals = [Math.floor(diff/86400000), Math.floor(diff%86400000/3600000), Math.floor(diff%3600000/60000), Math.floor(diff%60000/1000)];
    $("#countdown").querySelectorAll("b").forEach((el,i) => el.textContent = String(vals[i]).padStart(2,"0"));
  }
  tick(); setInterval(tick, 1000);
}
api("/api/config").then(c => startCountdown(c.eventDate)).catch(() => startCountdown("2026-12-20T17:00:00+05:30"));
$(".menu-toggle").addEventListener("click", () => $("nav").classList.toggle("open"));
document.querySelectorAll("nav a").forEach(a => a.addEventListener("click", () => $("nav").classList.remove("open")));
loadStudents();
