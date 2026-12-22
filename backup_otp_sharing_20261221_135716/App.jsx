import React, { useEffect, useState } from "react";
import "./styles.css";
import { supabase } from "./supabase";

const API = "/api";
const emptyProfile = {
 phone:"", dob:"", address:"", gender:"",
 education:"", institution:"", course:"",
 bankName:"", accountHolder:"", accountNumber:"",
 medicalNotes:"", bloodGroup:""
};

function App() {
 const [token,setToken] = useState(localStorage.getItem("fd_token") || "");
 const [user,setUser] = useState(null);
 const [mode,setMode] = useState("login");
 const [language,setLanguage] = useState(localStorage.getItem("fd_lang") || "en");
 const [theme,setTheme] = useState(localStorage.getItem("fd_theme") || "light");
 const [form,setForm] = useState({name:"",email:"",password:""});
 const [profile,setProfile] = useState(emptyProfile);
 const [docs,setDocs] = useState([]);
 const [section,setSection] = useState("personal");
 const [page,setPage] = useState("vault");
 const [notice,setNotice] = useState("");
 const [loading,setLoading] = useState(false);

 const ta = language === "ta";

 const w = {
  login:ta?"உள்நுழை":"Login",
  signup:ta?"புதிய கணக்கை உருவாக்கு":"Create account",
  name:ta?"பெயர்":"Name",
  email:ta?"மின்னஞ்சல்":"Email",
  password:ta?"கடவுச்சொல்":"Password",
  vault:ta?"எனது தனிப்பட்ட பெட்டகம்":"My Private Vault",
  personal:ta?"தனிப்பட்ட விவரங்கள்":"Personal Details",
  education:ta?"கல்வி விவரங்கள்":"Education Details",
  bank:ta?"வங்கி விவரங்கள்":"Bank Details",
  medical:ta?"மருத்துவ விவரங்கள்":"Medical Details",
  documents:ta?"ஆவணங்கள்":"Documents",
  save:ta?"சேமி":"Save Changes",
  logout:ta?"வெளியேறு":"Logout",
  upload:ta?"ஆவணத்தைப் பதிவேற்று":"Upload Document",
  settings:ta?"அமைப்புகள்":"Settings",
  userId:ta?"உங்கள் தனிப்பட்ட User ID":"Your unique User ID",
  private:ta?"உங்கள் தகவல்கள் உங்களுக்கே சொந்தமானவை":"Your information belongs to you"
 };

 async function request(path, options={}) {
  const headers = {...(options.headers || {})};
  if(token) headers.Authorization = "Bearer " + token;
  if(options.body && !(options.body instanceof FormData)) {
   headers["Content-Type"] = "application/json";
  }
  const response = await fetch(API + path,{...options,headers});
  const data = await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(data.detail || "Request failed");
  return data;
 }

 async function loadAccount() {
  try {
   const me = await request("/me");
   setUser(me);
   setProfile({...emptyProfile,...me.profile});
   setDocs(await request("/documents"));
  } catch(e) {
   localStorage.removeItem("fd_token");
   setToken("");
   setUser(null);
   setNotice(e.message);
  }
 }

 useEffect(()=>{
  if(token) loadAccount();
 },[token]);

 useEffect(()=>{
  let alive = true;
  async function checkGoogle() {
   try {
    const {data} = await supabase.auth.getSession();
    if(!data.session?.access_token || !alive) return;
    const response = await fetch(API+"/auth/supabase",{
     method:"POST",
     headers:{"Content-Type":"application/json"},
     body:JSON.stringify({access_token:data.session.access_token})
    });
    const result = await response.json();
    if(!response.ok) throw new Error(result.detail || "Google login failed");
    if(alive) {
     localStorage.setItem("fd_token",result.token);
     setToken(result.token);
    }
   } catch(e) {
    if(alive) setNotice(e.message);
   }
  }
  checkGoogle();
  return ()=>{alive=false;};
 },[]);

 async function authenticate(e) {
  e.preventDefault();
  setLoading(true);
  setNotice("");
  try {
   const response = await fetch(API+(mode==="signup"?"/signup":"/login"),{
    method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify(form)
   });
   const data = await response.json();
   if(!response.ok) throw new Error(data.detail || "Authentication failed");
   localStorage.setItem("fd_token",data.token);
   setToken(data.token);
  } catch(e) {
   setNotice(e.message);
  } finally {
   setLoading(false);
  }
 }

 async function googleLogin() {
  setLoading(true);
  const {error} = await supabase.auth.signInWithOAuth({
   provider:"google",
   options:{redirectTo:window.location.origin}
  });
  if(error) {
   setNotice(error.message);
   setLoading(false);
  }
 }

 async function logout() {
  try { await request("/logout",{method:"POST"}); } catch(e) {}
  try { await supabase.auth.signOut(); } catch(e) {}
  localStorage.removeItem("fd_token");
  setToken("");
  setUser(null);
  setProfile(emptyProfile);
  setDocs([]);
  setPage("vault");
 }

 async function saveProfile() {
  try {
   await request("/profile",{
    method:"PUT",
    body:JSON.stringify({name:user.name,profile})
   });
   setNotice(ta?"விவரங்கள் சேமிக்கப்பட்டன":"Your details have been saved.");
  } catch(e) {
   setNotice(e.message);
  }
 }

 async function uploadDocument(e) {
  const file = e.target.files?.[0];
  if(!file) return;
  const fd = new FormData();
  fd.append("file",file);
  try {
   await request("/documents",{method:"POST",body:fd});
   setDocs(await request("/documents"));
   setNotice(ta?"ஆவணம் பதிவேற்றப்பட்டது":"Document uploaded.");
  } catch(e) {
   setNotice(e.message);
  }
  e.target.value = "";
 }

 async function downloadDocument(id,filename) {
  try {
   const response = await fetch(API+"/documents/"+id+"/download",{
    headers:{Authorization:"Bearer "+token}
   });
   if(!response.ok) throw new Error("Unable to open document.");
   const blob = await response.blob();
   const url = URL.createObjectURL(blob);
   const a = document.createElement("a");
   a.href = url;
   a.download = filename;
   a.click();
   URL.revokeObjectURL(url);
  } catch(e) {
   setNotice(e.message);
  }
 }

 async function deleteDocument(id) {
  if(!window.confirm(ta?"இந்த ஆவணத்தை நீக்கவா?":"Delete this document?")) return;
  try {
   await request("/documents/"+id,{method:"DELETE"});
   setDocs(await request("/documents"));
   setNotice(ta?"ஆவணம் நீக்கப்பட்டது":"Document deleted.");
  } catch(e) {
   setNotice(e.message);
  }
 }

 function update(key,value) {
  setProfile(old=>({...old,[key]:value}));
 }

 function field(label,key,type="text") {
  return (
   <label className="field">
    {label}
    <input type={type} value={profile[key] || ""}
     onChange={e=>update(key,e.target.value)}/>
   </label>
  );
 }

 const sections = [
  ["personal",w.personal,"♙"],
  ["education",w.education,"▤"],
  ["bank",w.bank,"▣"],
  ["medical",w.medical,"✚"],
  ["documents",w.documents,"▧"]
 ];

 function sectionContent() {
  if(section==="personal") return <>
   {field(ta?"தொலைபேசி":"Phone","phone","tel")}
   {field(ta?"பிறந்த தேதி":"Date of birth","dob","date")}
   {field(ta?"முகவரி":"Address","address")}
   {field(ta?"பாலினம்":"Gender","gender")}
  </>;

  if(section==="education") return <>
   {field(ta?"கல்வி":"Education","education")}
   {field(ta?"கல்வி நிறுவனம்":"Institution","institution")}
   {field(ta?"பாடப்பிரிவு":"Course","course")}
  </>;

  if(section==="bank") return <>
   {field(ta?"வங்கி பெயர்":"Bank name","bankName")}
   {field(ta?"கணக்கு வைத்திருப்பவர்":"Account holder","accountHolder")}
   {field(ta?"கணக்கு எண்":"Account number","accountNumber")}
  </>;

  if(section==="medical") return <>
   {field(ta?"இரத்த வகை":"Blood group","bloodGroup")}
   <label className="field">
    {ta?"மருத்துவ குறிப்புகள்":"Medical notes"}
    <textarea value={profile.medicalNotes || ""}
     onChange={e=>update("medicalNotes",e.target.value)}/>
   </label>
  </>;

  return null;
 }

 if(!token || !user) return (
  <main className="auth-shell">
   <section className="auth-card">
    <div className="brand-mark">F</div>
    <h1>FamilyDoc AI</h1>
    <p>{ta?"உங்கள் குடும்ப ஆவணங்களுக்கான தனிப்பட்ட இடம்":"A private place for your important records"}</p>
    <div className="tabs">
     <button className={mode==="login"?"active":""} onClick={()=>setMode("login")}>{w.login}</button>
     <button className={mode==="signup"?"active":""} onClick={()=>setMode("signup")}>{w.signup}</button>
    </div>
    <form onSubmit={authenticate}>
     {mode==="signup" && <label className="field">{w.name}
      <input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/>
     </label>}
     <label className="field">{w.email}
      <input required type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/>
     </label>
     <label className="field">{w.password}
      <input required minLength="8" type="password" value={form.password} onChange={e=>setForm({...form,password:e.target.value})}/>
     </label>
     <button className="primary full" disabled={loading}>
      {loading?"Please wait...":mode==="signup"?w.signup:w.login}
     </button>
    </form>
    <div className="google-divider">OR</div>
    <button className="google-login-button" onClick={googleLogin}>G&nbsp; Continue with Google</button>
    {notice && <p className="notice">{notice}</p>}
    <button className="language-button" onClick={()=>{
     const v=ta?"en":"ta";
     setLanguage(v);
     localStorage.setItem("fd_lang",v);
    }}>{ta?"English":"தமிழ்"}</button>
   </section>
  </main>
 );

 return (
  <div className={"app "+theme}>
   <header className="topbar">
    <div className="brand"><span className="brand-mark small">F</span> FamilyDoc AI</div>
    <div className="header-actions">
     <button onClick={()=>setPage("vault")}>{w.vault}</button>
     <button onClick={()=>setPage("settings")}>{w.settings}</button>
     <button onClick={logout}>{w.logout}</button>
    </div>
   </header>

   <main className="content">
    {notice && <div className="notice" onClick={()=>setNotice("")}>{notice}　×</div>}

    {page==="vault" && <>
     <section className="hero">
      <div>
       <span className="eyebrow">YOUR PRIVATE SPACE</span>
       <h1>{w.vault}, {user.name}</h1>
       <p>{w.private}</p>
      </div>
      <div className="hero-symbol">⌂</div>
     </section>

     <div className="id-card">
      <div><span>{w.userId}</span><strong>{user.user_id}</strong></div>
      <button onClick={()=>{
       navigator.clipboard?.writeText(user.user_id);
       setNotice("User ID copied.");
      }}>Copy ID</button>
     </div>

     <div className="panel">
      <h2>{ta?"எனது தனிப்பட்ட விவரங்கள்":"My Personal Information"}</h2>
      <p>{ta?"உங்கள் கணக்கை நீங்கள் மட்டுமே பயன்படுத்த முடியும்.":"Sign in with your own account to access your private information."}</p>
      <div className="section-tabs">
       {sections.map(([id,label,icon])=><button key={id}
        className={section===id?"selected":""}
        onClick={()=>setSection(id)}>{icon} {label}</button>)}
      </div>

      <h2>{sections.find(x=>x[0]===section)?.[1]}</h2>

      {section!=="documents" ? <>
       {sectionContent()}
       <button className="primary" onClick={saveProfile}>{w.save}</button>
      </> : <>
       <p>{ta?"PDF மற்றும் பட ஆவணங்களை பதிவேற்றலாம்.":"Upload PDF or image documents. Maximum 20 MB."}</p>
       <label className="upload-button">
        ＋ {w.upload}
        <input hidden type="file" accept=".pdf,.docx,.txt,.md,.csv,image/*" onChange={uploadDocument}/>
       </label>
       <label className="upload-button">
        📷 Scan / Take Photo
        <input hidden type="file" accept="image/*" capture="environment" onChange={uploadDocument}/>
       </label>
       {docs.map(d=><div className="document" key={d.id}>
        <span>{d.filename}</span>
        <button onClick={()=>downloadDocument(d.id,d.filename)}>View</button>
        <button onClick={()=>deleteDocument(d.id)}>Delete</button>
       </div>)}
       {docs.length===0 && <p>{ta?"ஆவணங்கள் எதுவும் இல்லை.":"No documents uploaded yet."}</p>}
      </>}
     </div>
    </>}

    {page==="settings" && <section className="panel">
     <h1>{w.settings}</h1>
     <label className="field">Language
      <select value={language} onChange={e=>{
       setLanguage(e.target.value);
       localStorage.setItem("fd_lang",e.target.value);
      }}>
       <option value="en">English</option>
       <option value="ta">தமிழ்</option>
      </select>
     </label>
     <label className="field">Appearance
      <select value={theme} onChange={e=>{
       setTheme(e.target.value);
       localStorage.setItem("fd_theme",e.target.value);
      }}>
       <option value="light">Light</option>
       <option value="dark">Dark</option>
      </select>
     </label>
     <p>{user.email}</p>
     <p>{user.user_id}</p>
     <button className="danger" onClick={logout}>{w.logout}</button>
    </section>}
   </main>

   <nav className="bottom-nav">
    <button onClick={()=>setPage("vault")}>⌂<span>{w.vault}</span></button>
    <button onClick={()=>setPage("settings")}>⚙<span>{w.settings}</span></button>
   </nav>
  </div>
 );
}

export default App;
