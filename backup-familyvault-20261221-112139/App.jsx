import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { supabase } from "./supabase";

const API = "/api";
const blank = {
  phone:"", dob:"", address:"", gender:"",
  education:"", institution:"", course:"",
  bankName:"", accountHolder:"", accountNumber:"",
  medicalNotes:"", bloodGroup:"",
  familyMembers:[]
};

function App(){
  const [token,setToken] = useState(localStorage.getItem("fd_token") || "");
  const [user,setUser] = useState(null);
  const [mode,setMode] = useState("login");
  const [page,setPage] = useState("home");
  const [language,setLanguage] = useState(localStorage.getItem("fd_lang") || "en");
  const [theme,setTheme] = useState(localStorage.getItem("fd_theme") || "light");
  const [form,setForm] = useState({name:"",email:"",password:""});
  const [profile,setProfile] = useState(blank);
  const [notice,setNotice] = useState("");
  const [documents,setDocuments] = useState([]);
  const [loading,setLoading] = useState(false);
  const [newId,setNewId] = useState("");

  const ta = language === "ta";
  const words = {
    login:ta?"உள்நுழை":"Login", signup:ta?"கணக்கு உருவாக்கு":"Create account",
    email:ta?"மின்னஞ்சல்":"Email", password:ta?"கடவுச்சொல்":"Password",
    name:ta?"முழுப் பெயர்":"Full name", home:ta?"முகப்பு":"Dashboard",
    profile:ta?"சுயவிவரம்":"Profile", personal:ta?"தனிப்பட்ட விவரங்கள்":"Personal details",
    education:ta?"கல்வி":"Education", family:ta?"குடும்பம்":"Family",
    bank:ta?"வங்கி விவரங்கள்":"Bank details", medical:ta?"மருத்துவ விவரங்கள்":"Medical details",
    documents:ta?"ஆவணங்கள்":"Documents", settings:ta?"அமைப்புகள்":"Settings",
    save:ta?"சேமி":"Save changes", logout:ta?"வெளியேறு":"Logout",
    add:ta?"குடும்ப உறுப்பினரைச் சேர்":"Add family member",
    upload:ta?"ஆவணத்தைப் பதிவேற்று":"Upload document",
    language:ta?"மொழி":"Language", theme:ta?"தோற்றம்":"Appearance",
    welcome:ta?"FamilyDoc AI-க்கு வரவேற்கிறோம்":"Welcome to FamilyDoc AI",
    userId:ta?"உங்கள் தனிப்பட்ட User ID":"Your unique User ID",
    continue:ta?"தொடரவும்":"Continue",
    back:ta?"பின்னால்":"Back", download:ta?"பதிவிறக்கு":"Download",
    delete:ta?"நீக்கு":"Delete", address:ta?"முகவரி":"Address",
    phone:ta?"தொலைபேசி எண்":"Phone number", dob:ta?"பிறந்த தேதி":"Date of birth",
    gender:ta?"பாலினம்":"Gender", institution:ta?"கல்வி நிறுவனம்":"Institution",
    course:ta?"படிப்பு":"Course", bankName:ta?"வங்கி பெயர்":"Bank name",
    accountHolder:ta?"கணக்கு வைத்திருப்பவர்":"Account holder",
    accountNumber:ta?"கணக்கு எண்":"Account number",
    bloodGroup:ta?"இரத்த வகை":"Blood group",
    medicalNotes:ta?"மருத்துவக் குறிப்புகள்":"Medical notes",
    noDocs:ta?"ஆவணங்கள் எதுவும் இல்லை":"No documents uploaded yet",
    saved:ta?"விவரங்கள் சேமிக்கப்பட்டன":"Changes saved successfully"
  };

  async function request(path, options={}){
    const headers = {...(options.headers||{})};
    if(token) headers.Authorization = "Bearer " + token;
    if(options.body && !(options.body instanceof FormData)) headers["Content-Type"]="application/json";
    const response = await fetch(API+path,{...options,headers});
    const data = await response.json().catch(()=>({}));
    if(!response.ok) throw new Error(data.detail || "Something went wrong");
    return data;
  }

  async function load(){
    try{
      const data=await request("/me");
      setUser(data);
      setProfile({...blank,...data.profile});
      const docs=await request("/documents");
      setDocuments(docs);
    }catch(e){
      localStorage.removeItem("fd_token");
      setToken("");
      setUser(null);
    }
  }

  useEffect(()=>{if(token) load();},[token]);


  useEffect(()=>{
    let active = true;
    async function checkGoogleSession(){
      try{
        const { data, error } = await supabase.auth.getSession();
        if(error || !data.session?.access_token || !active) return;

        const response = await fetch(API + "/auth/supabase", {
          method: "POST",
          headers: {"Content-Type":"application/json"},
          body: JSON.stringify({access_token:data.session.access_token})
        });

        const result = await response.json();
        if(!response.ok) throw new Error(result.detail || "Google login failed");

        if(active){
          localStorage.setItem("fd_token", result.token);
          setToken(result.token);
        }
      }catch(error){
        if(active) setNotice(error.message);
      }
    }
    checkGoogleSession();
    return ()=>{active=false;};
  },[]);
  async function authenticate(e){
    e.preventDefault();
    setLoading(true); setNotice("");
    try{
      const data=await fetch(API+(mode==="signup"?"/signup":"/login"),{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify(form)
      }).then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.detail);return d;});
      localStorage.setItem("fd_token",data.token);
      setToken(data.token);
      if(mode==="signup") setNewId(data.user_id);
      else setNotice((ta?"மீண்டும் வரவேற்கிறோம்!":"Welcome back!"));
    }catch(err){setNotice(err.message);}
    setLoading(false);
  }


  async function googleLogin(){
    setLoading(true);
    setNotice("");
    try{
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: window.location.origin
        }
      });
      if(error) throw error;
    }catch(error){
      setNotice(error.message || "Google login failed");
      setLoading(false);
    }
  }
  async function saveProfile(){
    try{
      await request("/profile",{method:"PUT",body:JSON.stringify({name:user.name,profile})});
      setNotice(words.saved);
      setUser({...user,profile});
    }catch(e){setNotice(e.message);}
  }

  async function logout(){
    try{await request("/logout",{method:"POST"});}catch(e){}
    localStorage.removeItem("fd_token");
    setToken("");setUser(null);setPage("home");setNewId("");
  }

  async function upload(e){
    const file=e.target.files[0]; if(!file)return;
    const fd=new FormData();fd.append("file",file);
    try{
      await request("/documents",{method:"POST",body:fd});
      setDocuments(await request("/documents"));setNotice((ta?"ஆவணம் பதிவேற்றப்பட்டது":"Document uploaded"));
    }catch(err){setNotice(err.message);}
    e.target.value="";
  }

  async function deleteDoc(id){
    if(!window.confirm((ta?"இந்த ஆவணத்தை நீக்கவா?":"Delete this document?")))return;
    try{await request("/documents/"+id,{method:"DELETE"});setDocuments(await request("/documents"));}
    catch(e){setNotice(e.message);}
  }

  function update(key,value){setProfile(p=>({...p,[key]:value}));}
  function addMember(){
    update("familyMembers",[...(profile.familyMembers||[]),{name:"",relation:"",phone:""}]);
  }
  function memberChange(i,key,value){
    const arr=[...(profile.familyMembers||[])];arr[i]={...arr[i],[key]:value};update("familyMembers",arr);
  }

  const nav=[
    ["home","⌂",words.home],["personal","♙",words.personal],
    ["education","▤",words.education],["family","♡",words.family],
    ["bank","▣",words.bank],["medical","✚",words.medical],
    ["documents","▧",words.documents],["settings","⚙",words.settings]
  ];

  function field(label,key,type="text"){
    return <label className="field">{label}<input type={type} value={profile[key]||""} onChange={e=>update(key,e.target.value)}/></label>;
  }

  if(!token || !user){
    return <main className="auth-shell">
      <section className="auth-card">
        <div className="brand-mark">F</div>
        <h1>FamilyDoc AI</h1><p>{words.welcome}</p>
        <div className="tabs">
          <button className={mode==="login"?"active":""} onClick={()=>{setMode("login");setNotice("");}}>{words.login}</button>
          <button className={mode==="signup"?"active":""} onClick={()=>{setMode("signup");setNotice("");}}>{words.signup}</button>
        </div>
        {newId ? (
          <div className="id-result">
            <h2>Account created!</h2>
            <p>{words.userId}</p>
            <strong>{newId}</strong>
            <p>Save this ID for future reference.</p>
            <button type="button" className="primary" onClick={()=>{setNewId("");setPage("home");}}>
              {words.continue}
            </button>
          </div>
        ) : (
          <form onSubmit={authenticate}>
            {mode==="signup" && <label className="field">{words.name}<input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>}
            <label className="field">{words.email}<input required type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label>
            <label className="field">{words.password}<input required minLength="8" type="password" value={form.password} onChange={e=>setForm({...form,password:e.target.value})}/></label>
            {mode==="signup" && <small>Password must contain at least 8 characters.</small>}
            <button className="primary full" disabled={loading}>
              {loading?(ta?"காத்திருக்கவும்...":"Please wait..."):mode==="signup"?words.signup:words.login}
            </button>
            <div className="google-divider">OR</div>
            <button type="button" className="google-login-button" onClick={googleLogin} disabled={loading}>
              <span className="google-g">G</span> Continue with Google
            </button>
            {notice && <p className="notice">{notice}</p>}
            <div className="auth-bottom">
              <button type="button" onClick={()=>{const v=ta?"en":"ta";setLanguage(v);localStorage.setItem("fd_lang",v);}}>
                {ta?"English":"தமிழ்"}
              </button>
            </div>
          </form>
        )}
      </section>
    </main>;
  }

  return <div className={"app "+theme}>
    <header className="topbar">
      <div className="brand"><span className="brand-mark small">F</span> FamilyDoc AI</div>
      <button className="profile-button" onClick={()=>setPage("personal")}>◉ {user.name}</button>
    </header>
    <div className="layout">
      <aside className="sidebar">
        <div className="side-label">MENU</div>
        {nav.map(([id,icon,label])=><button key={id} className={page===id?"nav active":"nav"} onClick={()=>setPage(id)}><span>{icon}</span>{label}</button>)}
        <button className="nav logout" onClick={logout}><span>↪</span>{words.logout}</button>
      </aside>
      <main className="content">
        {notice && <div className="notice" onClick={()=>setNotice("")}>{notice}　×</div>}
        {page==="home" && <section>
          <h1>{ta?"வணக்கம்":"Hello"}, {user.name} 👋</h1>
          <p className="muted">Your private family information workspace.</p>
          <div className="id-card"><span>{words.userId}</span><strong>{user.user_id}</strong><button onClick={()=>navigator.clipboard?.writeText(user.user_id)}>Copy ID</button></div>
          <div className="dashboard-grid">
            {nav.slice(1).map(([id,icon,label])=><button className="dash-card" key={id} onClick={()=>setPage(id)}><span>{icon}</span><strong>{label}</strong><small>Open section →</small></button>)}
          </div>
        </section>}

        {page==="personal" && <section className="panel">
          <h1>{words.personal}</h1><p className="muted">Manage your personal information.</p>
          <label className="field">{words.name}<input value={user.name || ""} onChange={e=>setUser({...user,name:e.target.value})}/></label>
          {field(words.phone,"phone","tel")}
          {field(words.dob,"dob","date")}
          {field(words.gender,"gender")}
          {field(words.address,"address")}
          <button className="primary" onClick={saveProfile}>{words.save}</button>
        </section>}

        {page==="education" && <section className="panel">
          <h1>{words.education}</h1>
          {field(words.education,"education")}
          {field(words.institution,"institution")}
          {field(words.course,"course")}
          <button className="primary" onClick={saveProfile}>{words.save}</button>
        </section>}

        {page==="family" && <section className="panel">
          <h1>{words.family}</h1><p className="muted">Add and manage family members in your private profile.</p>
          {(profile.familyMembers||[]).map((m,i)=><div className="member" key={i}>
            <h3>Family member {i+1}</h3>
            <label className="field">Name<input value={m.name||""} onChange={e=>memberChange(i,"name",e.target.value)}/></label>
            <label className="field">Relationship<input value={m.relation||""} onChange={e=>memberChange(i,"relation",e.target.value)}/></label>
            <label className="field">Phone<input value={m.phone||""} onChange={e=>memberChange(i,"phone",e.target.value)}/></label>
            <button className="danger" onClick={()=>update("familyMembers",profile.familyMembers.filter((_,j)=>j!==i))}>Remove</button>
          </div>)}
          <button className="secondary" onClick={addMember}>＋ {words.add}</button>
          <button className="primary" onClick={saveProfile}>{words.save}</button>
        </section>}

        {page==="bank" && <section className="panel">
          <h1>{words.bank}</h1>
          {field(words.bankName,"bankName")}
          {field(words.accountHolder,"accountHolder")}
          {field(words.accountNumber,"accountNumber")}
          <button className="primary" onClick={saveProfile}>{words.save}</button>
          <p className="muted">Do not enter PINs, passwords or OTPs here.</p>
        </section>}

        {page==="medical" && <section className="panel">
          <h1>{words.medical}</h1>
          {field(words.bloodGroup,"bloodGroup")}
          <label className="field">{words.medicalNotes}<textarea value={profile.medicalNotes||""} onChange={e=>update("medicalNotes",e.target.value)}/></label>
          <button className="primary" onClick={saveProfile}>{words.save}</button>
        </section>}

        {page==="documents" && <section className="panel">
          <h1>{words.documents}</h1>
          <p className="muted">Upload PDF, DOCX, TXT, MD or CSV files. Maximum 20 MB.</p>
          <label className="upload-button">＋ {words.upload}<input hidden type="file" accept=".pdf,.docx,.txt,.md,.csv" onChange={upload}/></label>
          {documents.length===0?<p>{words.noDocs}</p>:documents.map(d=><div className="document" key={d.id}>
            <span>▤ {d.filename}</span>
            <button onClick={()=>window.open(API+"/documents/"+d.id+"/download","_blank")}>{words.download}</button>
            <button className="danger" onClick={()=>deleteDoc(d.id)}>{words.delete}</button>
          </div>)}
        </section>}

        {page==="settings" && <section className="panel">
          <h1>{words.settings}</h1>
          <label className="field">{words.language}
            <select value={language} onChange={e=>{setLanguage(e.target.value);localStorage.setItem("fd_lang",e.target.value);}}>
              <option value="en">English</option><option value="ta">தமிழ்</option>
            </select>
          </label>
          <label className="field">{words.theme}
            <select value={theme} onChange={e=>{setTheme(e.target.value);localStorage.setItem("fd_theme",e.target.value);}}>
              <option value="light">Light</option><option value="dark">Dark</option>
            </select>
          </label>
          <div className="settings-item"><strong>Account</strong><span>{user.email}</span></div>
          <div className="settings-item"><strong>User ID</strong><span>{user.user_id}</span></div>
          <button className="danger" onClick={logout}>{words.logout}</button>
        </section>}
      </main>
    </div>
  </div>;
}

export default App;





