let token = sessionStorage.getItem("mipsAdminToken") || "";
const $ = s => document.querySelector(s);
const headers = () => ({ Authorization: `Bearer ${token}`, "Content-Type": "application/json" });
const esc = s => String(s ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function call(url, options={}) {
  const r=await fetch(url,{...options,headers:{...headers(),...(options.headers||{})}});
  const d=await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(d.error||"Request failed");
  return d;
}
function showDashboard(){ $("#login").classList.add("hidden"); $("#dashboard").classList.remove("hidden"); refresh(); }
async function refresh(){
  try {
    const [overview,students,registrations]=await Promise.all([call("/api/admin/overview"),call("/api/students"),call("/api/admin/registrations")]);
    $("#studentTotal").textContent=overview.students; $("#registrationTotal").textContent=overview.registrations;
    $("#studentsTable").innerHTML=students.map(s=>`<tr><td>${esc(s.name)}</td><td>${esc(s.department)}</td><td>${esc(s.year)}</td><td><button class="danger" data-delete="${s.id}">DELETE</button></td></tr>`).join("")||'<tr><td colspan="4">No students yet.</td></tr>';
    $("#registrationsTable").innerHTML=registrations.map(r=>`<tr><td>${esc(r.name)}</td><td>${esc(r.email)}</td><td>${esc(r.phone)}</td><td>${esc(r.department)}</td></tr>`).join("")||'<tr><td colspan="4">No registrations yet.</td></tr>';
  } catch(e){ $("#loginStatus").textContent=e.message; sessionStorage.removeItem("mipsAdminToken"); token=""; $("#login").classList.remove("hidden"); $("#dashboard").classList.add("hidden"); }
}
$("#loginForm").addEventListener("submit",async e=>{e.preventDefault();const password=new FormData(e.currentTarget).get("password");try{const d=await fetch("/api/admin/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password})}).then(async r=>{const x=await r.json();if(!r.ok)throw Error(x.error);return x});token=d.token;sessionStorage.setItem("mipsAdminToken",token);showDashboard()}catch(err){$("#loginStatus").textContent=err.message}});
$("#studentForm").addEventListener("submit",async e=>{e.preventDefault();try{await call("/api/admin/students",{method:"POST",body:JSON.stringify(Object.fromEntries(new FormData(e.currentTarget)))});e.currentTarget.reset();$("#studentStatus").textContent="Student added.";refresh()}catch(err){$("#studentStatus").textContent=err.message}});
$("#studentsTable").addEventListener("click",async e=>{const id=e.target.dataset.delete;if(!id)return;if(!confirm("Delete this student profile?"))return;try{await call(`/api/admin/students/${id}`,{method:"DELETE"});refresh()}catch(err){alert(err.message)}});
$("#logout").addEventListener("click",async()=>{try{await call("/api/admin/logout",{method:"POST"})}catch{}sessionStorage.removeItem("mipsAdminToken");token="";location.reload()});
if(token)showDashboard();
