import React,{useEffect,useState} from "react";

const api="/api";
const css={
 page:{minHeight:"100vh",background:"#f3f6fb",fontFamily:"Arial,sans-serif",color:"#17243b",padding:24},
 wrap:{maxWidth:1000,margin:"auto"},
 card:{background:"white",padding:20,borderRadius:15,marginBottom:16,border:"1px solid #e0e7f0"},
 input:{padding:12,width:"100%",boxSizing:"border-box",border:"1px solid #ccd5e2",borderRadius:8,margin:"7px 0 13px"},
 btn:{padding:"11px 16px",border:0,borderRadius:8,background:"#244b91",color:"white",fontWeight:"bold",cursor:"pointer",margin:4},
 light:{padding:"10px 14px",border:0,borderRadius:8,background:"#e8eef8",color:"#244b91",cursor:"pointer",margin:4}
};

export default function App(){
 const [token,setToken]=useState(localStorage.getItem("fd_token")||"");
 const [user,setUser]=useState(null),[mode,setMode]=useState("login");
 const [name,setName]=useState(""),[email,setEmail]=useState(""),[password,setPassword]=useState("");
 const [message,setMessage]=useState(""),[docs,setDocs]=useState([]),[links,setLinks]=useState([]),[shared,setShared]=useState([]);
 const [otp,setOtp]=useState(""),[generated,setGenerated]=useState("");
 const [linkId,setLinkId]=useState(""),[selected,setSelected]=useState([]);

 const headers=()=>({Authorization:"Bearer "+token});
 async function req(path,opts={}){
  const r=await fetch(api+path,{...opts,headers:{...headers(),...(opts.headers||{})}});
  const d=await r.json().catch(()=>({}));
  if(!r.ok)throw Error(d.detail||"Request failed");
  return d;
 }
 async function refresh(){
  const [d,l,s]=await Promise.all([req("/documents"),req("/family/links"),req("/family/shared")]);
  setDocs(d);setLinks(l);setShared(s);
 }
 useEffect(()=>{
  if(token)req("/me").then(setUser).then(refresh).catch(()=>{localStorage.removeItem("fd_token");setToken("");});
 },[token]);

 async function auth(e){
  e.preventDefault();
  try{
   const r=await fetch(api+(mode==="login"?"/login":"/signup"),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name,email,password})});
   const d=await r.json();if(!r.ok)throw Error(d.detail);
   localStorage.setItem("fd_token",d.token);setToken(d.token);setUser(d.user);setMessage("Login successful.");
  }catch(e){setMessage(e.message);}
 }
 async function generate(){
  try{const d=await req("/family/invite",{method:"POST"});setGenerated(d.otp);setMessage("OTP created. Share privately; expires in 10 minutes.");}
  catch(e){setMessage(e.message);}
 }
 async function connect(){
  try{const d=await req("/family/connect",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({otp})});setMessage(d.message);setOtp("");await refresh();}
  catch(e){setMessage(e.message);}
 }
 async function upload(e){
  const f=e.target.files?.[0];if(!f)return;
  const form=new FormData();form.append("file",f);
  try{await req("/documents",{method:"POST",body:form});setMessage("Uploaded.");await refresh();}
  catch(e){setMessage(e.message);}
  e.target.value="";
 }
 async function share(){
  try{const d=await req(`/family/links/${linkId}/share`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({document_ids:selected})});setMessage(`${d.shared_count} document(s) shared.`);setSelected([]);await refresh();}
  catch(e){setMessage(e.message);}
 }
 async function download(id,other=false){
  try{
   const r=await fetch(api+(other?`/family/shared/${id}/download`:`/documents/${id}/download`),{headers:headers()});
   if(!r.ok){const d=await r.json();throw Error(d.detail||"Download failed");}
   const blob=await r.blob(),url=URL.createObjectURL(blob),a=document.createElement("a");
   a.href=url;a.download="FamilyDoc";a.click();URL.revokeObjectURL(url);
  }catch(e){setMessage(e.message);}
 }
 async function disconnect(id){
  if(!window.confirm("Disconnect this family member?"))return;
  try{await req(`/family/links/${id}/revoke`,{method:"POST"});setMessage("Connection revoked.");await refresh();}
  catch(e){setMessage(e.message);}
 }
 async function logout(){
  try{await req("/logout",{method:"POST"});}catch{}
  localStorage.removeItem("fd_token");setToken("");setUser(null);
 }

 if(!token||!user)return <main style={css.page}><section style={{...css.card,maxWidth:430,margin:"70px auto"}}>
  <h1>FamilyDoc AI</h1><p>Private family document space</p>
  <form onSubmit={auth}>
   {mode==="signup"&&<><label>Name</label><input style={css.input} value={name} onChange={e=>setName(e.target.value)} required/></>}
   <label>Email</label><input style={css.input} type="email" value={email} onChange={e=>setEmail(e.target.value)} required/>
   <label>Password (minimum 8 characters)</label><input style={css.input} type="password" minLength="8" value={password} onChange={e=>setPassword(e.target.value)} required/>
   <button style={css.btn}>{mode==="login"?"Login":"Create account"}</button>
  </form>
  <button style={css.light} onClick={()=>setMode(mode==="login"?"signup":"login")}>{mode==="login"?"Create account":"Back to login"}</button>
  <p>{message}</p>
 </section></main>;

 return <main style={css.page}><div style={css.wrap}>
  <header style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
   <div><h1>FamilyDoc AI</h1><p>Welcome, {user.name}</p></div><button style={css.light} onClick={logout}>Logout</button>
  </header>
  {message&&<section style={css.card}>{message}</section>}
  <section style={css.card}>
   <h2>My private documents</h2><p>Only you can access these until you share them.</p>
   <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,.docx" onChange={upload}/>
   {docs.map(d=><p key={d.id}>{d.filename} <button style={css.light} onClick={()=>download(d.id)}>Download</button></p>)}
  </section>
  <section style={css.card}>
   <h2>Connect family</h2>
   <p>Generate a one-time OTP. It expires in 10 minutes.</p>
   <button style={css.btn} onClick={generate}>Generate Family OTP</button>
   {generated&&<h2 style={{letterSpacing:6,color:"#244b91"}}>{generated}</h2>}
   <hr/>
   <label>Enter family member OTP</label>
   <input style={{...css.input,maxWidth:250}} value={otp} maxLength={6} placeholder="6-digit OTP" onChange={e=>setOtp(e.target.value.replace(/\D/g,""))}/>
   <button style={css.btn} disabled={otp.length!==6} onClick={connect}>Connect using OTP</button>
   <h3>Connected family members</h3>
   {links.map(l=><div key={l.id} style={{borderTop:"1px solid #ddd",padding:10}}>
    <b>{l.member_name}</b> ({l.member_email})<br/>
    <button style={css.light} onClick={()=>{setLinkId(l.id);setSelected([]);}}>Choose documents to share</button>
    <button style={css.light} onClick={()=>disconnect(l.id)}>Disconnect</button>
    {linkId===l.id&&<div style={{background:"#f4f7fc",padding:12}}>
     {docs.map(d=><label key={d.id} style={{display:"block",padding:5}}>
      <input type="checkbox" checked={selected.includes(d.id)} onChange={e=>setSelected(old=>e.target.checked?[...old,d.id]:old.filter(x=>x!==d.id))}/> {d.filename}
     </label>)}
     <button style={css.btn} disabled={!selected.length} onClick={share}>Share selected documents</button>
    </div>}
   </div>)}
  </section>
  <section style={css.card}>
   <h2>Documents shared with me</h2>
   {shared.length===0?<p>No documents shared with you yet.</p>:shared.map(d=><p key={d.id}>{d.filename} — from {d.owner_name} <button style={css.light} onClick={()=>download(d.id,true)}>Download</button></p>)}
  </section>
 </div></main>;
}
