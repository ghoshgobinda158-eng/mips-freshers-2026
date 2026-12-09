const el = document.querySelector("#passContent");
const code = new URLSearchParams(location.search).get("code");
const esc = s => String(s ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function load() {
  if (!code) { el.innerHTML = '<div class="error">PASS ID IS MISSING. OPEN THE LINK FROM YOUR REGISTRATION CONFIRMATION.</div>'; return; }
  try {
    const r = await fetch(`/api/pass/${encodeURIComponent(code)}`);
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || "Pass could not be loaded.");
    el.innerHTML = `
      <div class="ticket-head"><span class="micro">MILESTONES INSTITUTE OF PHARMACEUTICAL SCIENCES</span><span class="pass-stamp">OFFICIAL<br>FRESHER PASS</span>
      <h1>ATΛRAXIA <em>04</em></h1><p>MIPS FRESHERS · 2026 &nbsp; / &nbsp; YOUR NEW CHAPTER</p></div>
      <div class="ticket-body"><span class="ticket-label">THIS PASS BELONGS TO</span><div class="ticket-person">${esc(d.name)}</div>
      <div class="ticket-info"><div><span class="ticket-label">DEPARTMENT</span><strong>${esc(d.department)}</strong></div><div><span class="ticket-label">PASS TYPE</span><strong>FRESHER ENTRY</strong></div></div>
      <div class="ticket-divider"></div><div class="qr-area"><img src="${d.qr}" alt="Entry QR code"><div><span class="ticket-label">UNIQUE PASS ID</span><div class="pass-code">${esc(d.pass_code)}</div><p>Present this QR code at the entry desk. One pass per registered student.</p></div></div></div>`;
    document.querySelector("#sharePass").href = `https://wa.me/?text=${encodeURIComponent("My MIPS Freshers 2026 entry pass: " + d.passUrl)}`;
  } catch(e) { el.innerHTML = `<div class="error">${esc(e.message)}</div>`; }
}
load();
