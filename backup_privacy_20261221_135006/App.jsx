import React,{useEffect,useState} from "react";
import "./styles.css";
import {supabase} from "./supabase";

const API="/api";
const emptyProfile={phone:"",dob:"",address:"",gender:"",education:"",institution:"",course:"",bankName:"",accountHolder:"",accountNumber:"",medicalNotes:"",bloodGroup:""};

function App(){
 const [token,setToken]=useState(localStorage.getItem("fd_token")||"");
 const [user,setUser]=useState(null);
 const [mode,setMode]=useState("login");
 const [language,setLanguage]=useState(localStorage.getItem("fd_lang")||"en");
 const [theme,setTheme]=useState(localStorage.getItem("fd_theme")||"light");
 const [form,setForm]=useState({name:"",email:"",password:""});
 const [notice,setNotice]=useState("");
 const [loading,setLoading]=useState(false);
 const [members,setMembers]=useState([]);
 const [page,setPage]=useState("vault");
 const [ownProfile,setOwnProfile]=useState(emptyProfile);
 const [ownDocs,setOwnDocs]=useState([]);
 const [memberForm,setMemberForm]=useState({name:"",relation:"",password:"",confirm:""});
 const [adding,setAdding]=useState(false);
 const [activeMember,setActiveMember]=useState(null);
 const [memberToken,setMemberToken]=useState("");
 const [memberProfile,setMemberProfile]=useState(emptyProfile);
 const [memberDocs,setMemberDocs]=useState([]);
 const [memberSection,setMemberSection]=useState("personal");
 const [unlockId,setUnlockId]=useState("");
 const [unlockPassword,setUnlockPassword]=useState("");
 const [category,setCategory]=useState("Other");
 const ta=language==="ta";

 const w={
 login:ta?"உள்நுழை":"Login",signup:ta?"கணக்கை உருவாக்கு":"Create account",
 email:ta?"மின்னஞ்சல்":"Email",password:ta?"கடவுச்சொல்":"Password",
 name:ta?"பெயர்":"Name",vault:ta?"எனது குடும்பப் பெட்டகம்":"My Family Vault",
 add:ta?"உறுப்பினரைச் சேர்":"Add Member",personal:ta?"தனிப்பட்ட விவரங்கள்":"Personal Details",
 education:ta?"கல்வி":"Education",bank:ta?"வங்கி விவரங்கள்":"Bank Details",
 medical:ta?"மருத்துவ விவரங்கள்":"Medical Details",documents:ta?"ஆவணங்கள்":"Documents",
 relation:ta?"உறவு":"Relationship",save:ta?"சேமி":"Save Changes",
 userId:ta?"உங்கள் தனிப்பட்ட User ID":"Your unique User ID",
 unlock:ta?"பெட்டகத்தைத் திற":"Unlock Vault",back:ta?"திரும்ப":"Back",
 logout:ta?"வெளியேறு":"Logout",upload:ta?"ஆவணத்தைப் பதிவேற்று":"Upload Document",
 passwordConfirm:ta?"கடவுச்சொல்லை உறுதிப்படுத்தவும்":"Confirm Password"
 };

 async function req(path,options={}){
  const headers={...(options.headers||{})};
  if(token)headers.Authorization="Bearer "+token;
  if(options.memberToken)headers["X-Member-Token"]=options.memberToken;
  if(options.body&&!(options.body instanceof FormData))headers["Content-Type"]="application/json";
  const response=await fetch(API+path,{...options,headers});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(data.detail||"Request failed");
  return data;
 }

 async function load(){
  try{
   const me=await req("/me");setUser(me);setOwnProfile({...emptyProfile,...me.profile});
   setMembers(await req("/members"));setOwnDocs(await req("/documents"));
  }catch(e){localStorage.removeItem("fd_token");setToken("");setUser(null);}
 }

 useEffect(()=>{if(token)load();},[token]);

 useEffect(()=>{
  let alive=true;
  async function googleCheck(){
   try{
    const {data}=await supabase.auth.getSession();
    if(!data.session?.access_token||!alive)return;
    const r=await fetch(API+"/auth/supabase",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({access_token:data.session.access_token})});
    const d=await r.json();if(!r.ok)throw new Error(d.detail||"Google login failed");
    if(alive){localStorage.setItem("fd_token",d.token);setToken(d.token);}
   }catch(e){if(alive)setNotice(e.message);}
  }
  googleCheck();return()=>{alive=false;};
 },[]);

 async function authenticate(e){
  e.preventDefault();setLoading(true);setNotice("");
  try{
   const r=await fetch(API+(mode==="signup"?"/signup":"/login"),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(form)});
   const d=await r.json();if(!r.ok)throw new Error(d.detail||"Login failed");
   localStorage.setItem("fd_token",d.token);setToken(d.token);
  }catch(e){setNotice(e.message);}
  setLoading(false);
 }

 async function googleLogin(){
  setLoading(true);
  const {error}=await supabase.auth.signInWithOAuth({provider:"google",options:{redirectTo:window.location.origin}});
  if(error){setNotice(error.message);setLoading(false);}
 }

 async function logout(){
  try{await req("/logout",{method:"POST"});}catch(e){}
  localStorage.removeItem("fd_token");setToken("");setUser(null);
  setActiveMember(null);setMemberToken("");
 }

 async function addMember(e){
  e.preventDefault();setNotice("");
  if(memberForm.password.length<8){setNotice("Password must have at least 8 characters.");return;}
  if(memberForm.password!==memberForm.confirm){setNotice("Passwords do not match.");return;}
  try{
   await req("/members",{method:"POST",body:JSON.stringify({name:memberForm.name,relation:memberForm.relation,password:memberForm.password})});
   setMembers(await req("/members"));setMemberForm({name:"",relation:"",password:"",confirm:""});setAdding(false);
   setNotice("Private member vault created successfully.");
  }catch(e){setNotice(e.message);}
 }

 async function unlockMember(e){
  e.preventDefault();
  try{
   const d=await req("/members/"+unlockId+"/unlock",{method:"POST",body:JSON.stringify({password:unlockPassword})});
   const m=members.find(x=>x.id===unlockId);
   setActiveMember(m);setMemberToken(d.member_token);setUnlockId("");setUnlockPassword("");
   const v=await req("/members/"+m.id+"/vault",{memberToken:d.member_token});
   setMemberProfile({...emptyProfile,...v.profile});
   setMemberDocs(await req("/members/"+m.id+"/documents",{memberToken:d.member_token}));
   setMemberSection("personal");setPage("member");
  }catch(e){setNotice(e.message);}
 }

 async function saveMember(){
  try{
   await req("/members/"+activeMember.id+"/vault",{method:"PUT",memberToken,body:JSON.stringify({profile:memberProfile})});
   setNotice("Member vault saved.");
  }catch(e){setNotice(e.message);}
 }

 async function uploadMember(e){
  const file=e.target.files?.[0];if(!file)return;
  const fd=new FormData();fd.append("file",file);fd.append("category",category);
  try{
   await req("/members/"+activeMember.id+"/documents",{method:"POST",memberToken,body:fd});
   setMemberDocs(await req("/members/"+activeMember.id+"/documents",{memberToken}));
   setNotice("Document uploaded.");
  }catch(e){setNotice(e.message);}
  e.target.value="";
 }

 async function uploadOwn(e){
  const file=e.target.files?.[0];if(!file)return;
  const fd=new FormData();fd.append("file",file);
  try{
   await req("/documents",{method:"POST",body:fd});setOwnDocs(await req("/documents"));setNotice("Uploaded.");
  }catch(e){setNotice(e.message);}
  e.target.value="";
 }

 async function saveOwn(){
  try{
   await req("/profile",{method:"PUT",body:JSON.stringify({name:user.name,profile:ownProfile})});
   setNotice("Your details have been saved.");
  }catch(e){setNotice(e.message);}
 }

 function update(setter,key,value){setter(p=>({...p,[key]:value}));}
 function field(label,key,profile,setter,type="text"){
  return <label className="field">{label}<input type={type} value={profile[key]||""} onChange={e=>update(setter,key,e.target.value)}/></label>;
 }

 const sections=[
  ["personal",w.personal,"♙"],["education",w.education,"▤"],
  ["bank",w.bank,"▣"],["medical",w.medical,"✚"],["documents",w.documents,"▧"]
 ];

 function details(profile,setter){
  if(memberSection==="personal")return <>{field(ta?"தொலைபேசி":"Phone","phone",profile,setter,"tel")}{field(ta?"பிறந்த தேதி":"Date of birth","dob",profile,setter,"date")}{field(ta?"முகவரி":"Address","address",profile,setter)}{field(ta?"பாலினம்":"Gender","gender",profile,setter)}</>;
  if(memberSection==="education")return <>{field("Education","education",profile,setter)}{field("Institution","institution",profile,setter)}{field("Course","course",profile,setter)}</>;
  if(memberSection==="bank")return <>{field("Bank name","bankName",profile,setter)}{field("Account holder","accountHolder",profile,setter)}{field("Account number","accountNumber",profile,setter)}</>;
  if(memberSection==="medical")return <>{field("Blood group","bloodGroup",profile,setter)}<label className="field">Medical notes<textarea value={profile.medicalNotes||""} onChange={e=>update(setter,"medicalNotes",e.target.value)}/></label></>;
  return null;
 }

 if(!token||!user)return <main className="auth-shell"><section className="auth-card">
  <div className="brand-mark">F</div><h1>FamilyDoc AI</h1>
  <p>{ta?"உங்கள் குடும்ப ஆவணங்களுக்கு பாதுகாப்பான இடம்":"A private place for your family's important records"}</p>
  <div className="tabs"><button className={mode==="login"?"active":""} onClick={()=>setMode("login")}>{w.login}</button><button className={mode==="signup"?"active":""} onClick={()=>setMode("signup")}>{w.signup}</button></div>
  <form onSubmit={authenticate}>
   {mode==="signup"&&<label className="field">{w.name}<input required value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>}
   <label className="field">{w.email}<input required type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label>
   <label className="field">{w.password}<input required minLength="8" type="password" value={form.password} onChange={e=>setForm({...form,password:e.target.value})}/></label>
   <button className="primary full" disabled={loading}>{loading?"Please wait...":mode==="signup"?w.signup:w.login}</button>
  </form>
  <div className="google-divider">OR</div><button className="google-login-button" onClick={googleLogin}>G&nbsp; Continue with Google</button>
  {notice&&<p className="notice">{notice}</p>}
  <button className="language-button" onClick={()=>{const v=ta?"en":"ta";setLanguage(v);localStorage.setItem("fd_lang",v);}}>{ta?"English":"தமிழ்"}</button>
 </section></main>;

 return <div className={"app "+theme}>
  <header className="topbar"><div className="brand"><span className="brand-mark small">F</span> FamilyDoc AI</div>
   <div className="header-actions"><button onClick={()=>{setPage("vault");setActiveMember(null);setMemberToken("");}}>My Vault</button><button onClick={logout}>{w.logout}</button></div>
  </header>
  <main className="content">
   {notice&&<div className="notice" onClick={()=>setNotice("")}>{notice}　×</div>}

   {page==="vault"&&<section>
    <div className="hero"><div><span className="eyebrow">YOUR PRIVATE SPACE</span><h1>{w.vault}, {user.name}</h1><p>Keep your family's important information together.</p></div><div className="hero-symbol">⌂</div></div>
    <div className="id-card"><div><span>{w.userId}</span><strong>{user.user_id}</strong></div><button onClick={()=>navigator.clipboard?.writeText(user.user_id)}>Copy ID</button></div>
    <div className="section-heading"><div><h2>{ta?"குடும்ப உறுப்பினர்கள்":"Family Members"}</h2><p>Each member has a separate password-protected vault.</p></div><button className="primary" onClick={()=>setAdding(!adding)}>＋ {w.add}</button></div>
    {adding&&<form className="member-form" onSubmit={addMember}>
     <h3>{ta?"புதிய உறுப்பினர்":"Create member vault"}</h3>
     <label className="field">{w.name}<input required value={memberForm.name} onChange={e=>setMemberForm({...memberForm,name:e.target.value})}/></label>
     <label className="field">{w.relation}<input required value={memberForm.relation} onChange={e=>setMemberForm({...memberForm,relation:e.target.value})}/></label>
     <label className="field">{w.password}<input required minLength="8" type="password" value={memberForm.password} onChange={e=>setMemberForm({...memberForm,password:e.target.value})}/></label>
     <label className="field">{w.passwordConfirm}<input required type="password" value={memberForm.confirm} onChange={e=>setMemberForm({...memberForm,confirm:e.target.value})}/></label>
     <button className="primary">Create private vault</button><button type="button" className="secondary" onClick={()=>setAdding(false)}>Cancel</button>
    </form>}
    <div className="member-grid">
     <button className="member-card owner-card" onClick={()=>setPage("own")}>
      <div className="avatar">✦</div><h3>{user.name}</h3><p>My personal vault</p><span>Open my details →</span>
     </button>
     {members.map(m=><button className="member-card" key={m.id} onClick={()=>{setUnlockId(m.id);setUnlockPassword("");}}>
      <div className="avatar">♙</div><h3>{m.name}</h3><p>{m.relation}</p><span>🔒 Password protected</span>
     </button>)}
    </div>
    {members.length===0&&!adding&&<div className="empty-state"><div>♡</div><h3>Your family vault starts here</h3><p>Add your first family member using the button above.</p></div>}
    {unlockId&&<div className="modal-backdrop"><form className="unlock-box" onSubmit={unlockMember}>
     <h2>🔒 Unlock private vault</h2><p>Enter this member's own password.</p>
     <input autoFocus type="password" required value={unlockPassword} onChange={e=>setUnlockPassword(e.target.value)} placeholder="Member password"/>
     <button className="primary full">Unlock Vault</button><button type="button" className="secondary full" onClick={()=>setUnlockId("")}>Cancel</button>
    </form></div>}
   </section>}

   {page==="member"&&activeMember&&<section>
    <button className="back-button" onClick={()=>{setPage("vault");setActiveMember(null);setMemberToken("");}}>← {w.back} / My Vault</button>
    <div className="hero compact"><div><span className="eyebrow">PRIVATE MEMBER VAULT</span><h1>{activeMember.name}</h1><p>{activeMember.relation}</p></div><div className="hero-symbol">🔐</div></div>
    <div className="section-tabs">{sections.map(([id,label,icon])=><button className={memberSection===id?"selected":""} key={id} onClick={()=>setMemberSection(id)}>{icon} {label}</button>)}</div>
    <div className="panel">
     <h2>{sections.find(x=>x[0]===memberSection)?.[1]}</h2>
     {memberSection!=="documents"?<>{details(memberProfile,setMemberProfile)}<button className="primary" onClick={saveMember}>{w.save}</button></>:<>
      <p>Upload scanned documents or clear document images (PDF, JPG, PNG, WEBP). Maximum 20 MB.</p>
      <label className="field">Document category<select value={category} onChange={e=>setCategory(e.target.value)}><option>Other</option><option>Aadhaar - Front</option><option>Aadhaar - Back</option><option>Education</option><option>Bank</option><option>Medical</option><option>Identity</option></select></label>
      <label className="upload-button">＋ {w.upload}<input hidden type="file" accept=".pdf,image/jpeg,image/png,image/webp" onChange={uploadMember}/></label>
      <label className="upload-button">📷 Scan / Take photo<input hidden type="file" accept="image/*" capture="environment" onChange={uploadMember}/></label>
      {memberDocs.map(d=><div className="document" key={d.id}><span>{d.category} · {d.filename}</span><button onClick={()=>window.open(API+"/members/"+activeMember.id+"/documents/"+d.id+"/download","_blank")}>View</button></div>)}
      {memberDocs.length===0&&<p>No documents uploaded yet.</p>}
     </>}
    </div>
   </section>}

   {page==="own"&&<section><button className="back-button" onClick={()=>setPage("vault")}>← My Vault</button><div className="hero compact"><div><span className="eyebrow">YOUR PERSONAL SPACE</span><h1>My Details</h1><p>Your own information and documents.</p></div></div>
    <div className="section-tabs">{sections.map(([id,label,icon])=><button className={memberSection===id?"selected":""} key={id} onClick={()=>setMemberSection(id)}>{icon} {label}</button>)}</div>
    <div className="panel"><h2>{sections.find(x=>x[0]===memberSection)?.[1]}</h2>
     {memberSection!=="documents"?<>{details(ownProfile,setOwnProfile)}<button className="primary" onClick={saveOwn}>{w.save}</button></>:<>
      <label className="upload-button">＋ {w.upload}<input hidden type="file" accept=".pdf,.docx,.txt,.md,.csv,image/*" onChange={uploadOwn}/></label>
      {ownDocs.map(d=><div className="document" key={d.id}>{d.filename}<button onClick={()=>window.open(API+"/documents/"+d.id+"/download","_blank")}>View</button></div>)}
     </>}
    </div>
   </section>}

   {page==="settings"&&<section className="panel"><h1>Settings</h1>
    <label className="field">Language<select value={language} onChange={e=>{setLanguage(e.target.value);localStorage.setItem("fd_lang",e.target.value);}}><option value="en">English</option><option value="ta">தமிழ்</option></select></label>
    <label className="field">Appearance<select value={theme} onChange={e=>{setTheme(e.target.value);localStorage.setItem("fd_theme",e.target.value);}}><option value="light">Light</option><option value="dark">Dark</option></select></label>
    <p>{user.email}</p><p>{user.user_id}</p><button className="danger" onClick={logout}>{w.logout}</button>
   </section>}
  </main>
  <nav className="bottom-nav"><button onClick={()=>setPage("vault")}>⌂<span>My Vault</span></button><button onClick={()=>setPage("own")}>♙<span>My Details</span></button><button onClick={()=>setPage("settings")}>⚙<span>Settings</span></button></nav>
 </div>;
}
export default App;
