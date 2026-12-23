import React, { useEffect, useState } from "react";
import { supabase } from "./supabase";
import { UserRound, Landmark, GraduationCap, Stethoscope, Folder, Globe, Moon, Shield, Lock, KeyRound, FileText, Paperclip } from "lucide-react";

const API = "/api";
const categories = [
  { id: "personal", title: "Personal", icon: <UserRound size={22}/>, desc: "Identity and personal records", docs: ["Aadhaar Card","PAN Card","Voter ID","Passport","Driving Licence","Birth Certificate","Ration Card","Address Proof","Marriage Certificate"] },
  { id: "bank", title: "Bank Details", icon: <Landmark size={22}/>, desc: "Banking and financial records", docs: ["Bank Passbook","Bank Statement","Cancelled Cheque","Insurance Policy","Loan Documents","Fixed Deposit Receipt"] },
  { id: "education", title: "Education", icon: <GraduationCap size={22}/>, desc: "Academic records and certificates", docs: ["10th Marksheet","12th Marksheet","First Graduate Certificate","First Graduate Declaration","First Graduate Family Member Certificate","Transfer Certificate","Bonafide Certificate","Community Certificate","Income Certificate","Degree Certificate","Semester Marksheet","College ID","Scholarship Documents"] },
  { id: "medical", title: "Medical", icon: <Stethoscope size={22}/>, desc: "Medical records and reports", docs: ["Medical Reports","Prescription","Lab Test Report","Discharge Summary","Vaccination Record","Health Insurance"] },
  { id: "other", title: "Other Documents", icon: <Folder size={22}/>, desc: "Additional important records", docs: ["Property Documents","Rental Agreement","Employment Certificate","Salary Slip","Experience Certificate","Utility Bill","Other"] }
];
const labels = {
  en: {
    welcome:"Welcome back", vault:"My Vault", private:"Your private document space",
    open:"Open vault", save:"Save details", saved:"Details saved successfully",
    upload:"Upload document", download:"Download", delete:"Delete", documents:"Documents",
    details:"Details", back:"Back to My Vault", login:"Login", signup:"Create account",
    email:"Email address", password:"Password", name:"Full name", google:"Continue with Google",
    or:"OR", noaccount:"Don't have an account?", haveaccount:"Already have an account?",
    profile:"Profile", userId:"Your User ID", language:"Language", logout:"Logout",
    family:"Family connection", otp:"Generate Family OTP", enterOtp:"Enter family OTP",
    connect:"Connect", members:"Connected family members", shared:"Documents shared with me",
    empty:"No documents uploaded yet.", choose:"Choose a file", category:"Category",
    removeConfirm:"Delete this document?", personal:"Personal details", bank:"Bank details",
    education:"Education details", medical:"Medical details", other:"Other details",
    first:"First Graduate Certificate", voter:"Voter ID"
  },
  ta: {
    welcome:"மீண்டும் வரவேற்கிறோம்", vault:"எனது ஆவணப் பெட்டகம்",
    private:"உங்கள் தனிப்பட்ட ஆவண இடம்", open:"பெட்டகத்தைத் திறக்க",
    save:"விவரங்களைச் சேமி", saved:"விவரங்கள் வெற்றிகரமாகச் சேமிக்கப்பட்டன",
    upload:"ஆவணத்தைப் பதிவேற்று", download:"பதிவிறக்கு", delete:"நீக்கு",
    documents:"ஆவணங்கள்", details:"விவரங்கள்", back:"பெட்டகத்திற்குத் திரும்பு",
    login:"உள்நுழை", signup:"கணக்கை உருவாக்கு", email:"மின்னஞ்சல்",
    password:"கடவுச்சொல்", name:"முழுப் பெயர்", google:"Google மூலம் தொடரவும்",
    or:"அல்லது", noaccount:"கணக்கு இல்லையா?", haveaccount:"ஏற்கனவே கணக்கு உள்ளதா?",
    profile:"சுயவிவரம்", userId:"உங்கள் பயனர் எண்", language:"மொழி",
    logout:"வெளியேறு", family:"குடும்ப இணைப்பு", otp:"குடும்ப OTP உருவாக்கு",
    enterOtp:"குடும்ப OTP உள்ளிடவும்", connect:"இணைக்கவும்",
    members:"இணைக்கப்பட்ட குடும்ப உறுப்பினர்கள்",
    shared:"என்னுடன் பகிரப்பட்ட ஆவணங்கள்",
    empty:"இதுவரை ஆவணங்கள் பதிவேற்றப்படவில்லை.",
    choose:"கோப்பைத் தேர்ந்தெடுக்கவும்", category:"வகை",
    removeConfirm:"இந்த ஆவணத்தை நீக்கவா?",
    personal:"தனிப்பட்ட விவரங்கள்", bank:"வங்கி விவரங்கள்",
    education:"கல்வி விவரங்கள்", medical:"மருத்துவ விவரங்கள்",
    other:"மற்ற விவரங்கள்",
    first:"முதல் பட்டதாரி சான்றிதழ்", voter:"வாக்காளர் அடையாள அட்டை"
  }
};

export default function App() {
  const [token,setToken] = useState(localStorage.getItem("fd_token") || "");
  const [user,setUser] = useState(null);
  const [mode,setMode] = useState("login");
  const [name,setName] = useState("");
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [lang,setLang] = useState(localStorage.getItem("fd_lang") || "en");
  const [page,setPage] = useState("home");
  const [category,setCategory] = useState(null);
  const [details,setDetails] = useState({});
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveStatus, setSaveStatus] = useState('');
  const [docs,setDocs] = useState([]);
  const [links,setLinks] = useState([]);
  const [shared,setShared] = useState([]);
  const [otp,setOtp] = useState("");
  const [generated,setGenerated] = useState("");
  const [message,setMessage] = useState("");
  const [previewUrl,setPreviewUrl] = useState("");
  const [previewName,setPreviewName] = useState("");
  const [previewType,setPreviewType] = useState("");
  const [loading,setLoading] = useState(false);
  const [profileOpen,setProfileOpen] = useState(false);
  const [settingsOpen,setSettingsOpen] = useState(false);
  const [accountScreen,setAccountScreen] = useState('');
  const [darkMode,setDarkMode] = useState(localStorage.getItem('fd_theme') === 'dark');
  const [vaultModal,setVaultModal] = useState(false);
  const [vaultPassword,setVaultPassword] = useState("");
  const [vaultConfigured,setVaultConfigured] = useState(false);
  const [vaultBusy,setVaultBusy] = useState(false);
  const [vaultError, setVaultError] = useState('');
  const [settingsSection,setSettingsSection] = useState("");
  const [currentAccountPassword,setCurrentAccountPassword] = useState("");
  const [newAccountPassword,setNewAccountPassword] = useState("");
  const [confirmAccountPassword,setConfirmAccountPassword] = useState("");
  const [passwordBusy,setPasswordBusy] = useState(false);
  const [settingsNotice,setSettingsNotice] = useState("");

  // fd-theme-effect
  useEffect(() => {
    document.documentElement.setAttribute("data-fd-theme", darkMode ? "dark" : "light");
    localStorage.setItem("fd_theme", darkMode ? "dark" : "light");
  }, [darkMode]);
  const t = labels[lang];
  // profileOutsideClickHandler
  useEffect(() => {
    if (!profileOpen) return;
    function closeProfile(event) {
      if (!event.target.closest(".profile-panel") &&
          !event.target.closest(".profile-button")) {
        setProfileOpen(false);
        setSettingsOpen(false);
      }
    }
    document.addEventListener("mousedown", closeProfile);
    document.addEventListener("touchstart", closeProfile);
    return () => {
      document.removeEventListener("mousedown", closeProfile);
      document.removeEventListener("touchstart", closeProfile);
    };
  }, [profileOpen]);
  const headers = () => ({ Authorization:"Bearer "+token });
  async function req(path,opts={}) {
    const r = await fetch(API+path,{...opts,headers:{...headers(),...(opts.headers||{})}});
    const d = await r.json().catch(()=>({}));
    if(!r.ok) throw Error(d.detail || "Request failed");
    return d;
  }
  async function refresh() {
    const [d,l,s] = await Promise.all([
      req("/documents"),req("/family/links"),req("/family/shared")
    ]);
    setDocs(d);setLinks(l);setShared(s);
  }
  useEffect(() => {
    if(!token) return;
    req("/me").then(setUser).then(refresh).catch(() => {
      localStorage.removeItem("fd_token");setToken("");setUser(null);
    });
  },[token]);

  useEffect(() => {
    // Finish Supabase Google OAuth redirect and exchange the token with backend.
    supabase.auth.getSession().then(async ({data}) => {
      const access = data?.session?.access_token;
      if(!access || localStorage.getItem("fd_token")) return;
      try {
        const r = await fetch(API+"/auth/supabase",{
          method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({access_token:access})
        });
        const raw = await r.text();
        let d = {};
        try {
          d = raw ? JSON.parse(raw) : {};
        } catch {
          d = {};
        }
        if (!r.ok) {
          throw Error(d.detail || raw || ("Google login server error (HTTP " + r.status + ")"));
        }
        if (!d.token || !d.user) {
          throw Error("Google login server returned an incomplete response (HTTP " + r.status + ").");
        }
        if(!r.ok) throw Error(d.detail || "Google login failed");
        localStorage.setItem("fd_token",d.token);setToken(d.token);setUser(d.user);
      } catch(e) { setMessage(e.message); }
    });
  },[]);

  async function changeAccountPassword(e) {
    e.preventDefault();
    setSettingsNotice("");

    if (newAccountPassword.length < 8) {
      setSettingsNotice("New password must contain at least 8 characters.");
      return;
    }
    if (newAccountPassword !== confirmAccountPassword) {
      setSettingsNotice("New passwords do not match.");
      return;
    }

    setPasswordBusy(true);
    try {
      await req("/account/change-password", {
        method: "POST",
        headers: {"Content-Type":"application/json"},
        body: JSON.stringify({
          current_password: currentAccountPassword,
          new_password: newAccountPassword
        })
      });

      setSettingsNotice("Password changed successfully.");
      setCurrentAccountPassword("");
      setNewAccountPassword("");
      setConfirmAccountPassword("");
    } catch (error) {
      setSettingsNotice(error.message);
    } finally {
      setPasswordBusy(false);
    }
  }
  async function openVault() {
    setMessage("");
    setVaultPassword("");
    try {
      const status = await req("/vault-password/status");
      setVaultConfigured(status.configured);
      setVaultModal(true);
    } catch(e) {
      setMessage(e.message);
    }
  }

  async function submitVaultPassword(e) {
    e.preventDefault();

    if (vaultBusy) return;

    if (vaultPassword.length < 6) {
      setVaultError("Please enter at least 6 characters.");
      return;
    }

    setVaultBusy(true);
    setVaultError("");

    try {
      await req(vaultConfigured ? "/vault-password/verify" : "/vault-password/set", {
        method: "POST",
        headers: {"Content-Type":"application/json"},
        body: JSON.stringify({password:vaultPassword})
      });

      setVaultModal(false);
      setVaultPassword("");
      setVaultError("");
      setPage("vault");
    } catch(e) {
      setVaultPassword("");
      setVaultError(e.message || "Incorrect Vault password.");
    } finally {
      setVaultBusy(false);
    }
  }

  async function auth(e) {
    e.preventDefault();setLoading(true);setMessage("");
    try {
      const r = await fetch(API+(mode==="login"?"/login":"/signup"),{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({name,email,password})
      });
      const raw = await r.text();
        let d = {};
        try {
          d = raw ? JSON.parse(raw) : {};
        } catch {
          d = {};
        }
        if (!r.ok) {
          throw Error(d.detail || raw || ("Google login server error (HTTP " + r.status + ")"));
        }
        if (!d.token || !d.user) {
          throw Error("Google login server returned an incomplete response (HTTP " + r.status + ").");
        }
      if(!r.ok) throw Error(d.detail || "Authentication failed");
      localStorage.setItem("fd_token",d.token);setToken(d.token);setUser(d.user);
    } catch(e) { setMessage(e.message); }
    finally { setLoading(false); }
  }
  async function googleLogin() {
    setMessage("");
    const {error} = await supabase.auth.signInWithOAuth({
      provider:"google",
      options:{redirectTo:window.location.origin}
    });
    if(error) setMessage(error.message);
  }
  async function openCategory(c) {
    setCategory(c);setPage("category");setMessage("");
    try { setDetails(await req("/vault/"+c.id)); }
    catch(e) { setMessage(e.message); }
  }
  async function saveDetails() {
    if (!category || !category.id || saveBusy) return;

    setSaveBusy(true);
    setSaveStatus("Saving...");

    try {
      await req("/vault/" + category.id, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data: details })
      });

      const verified = await req("/vault/" + category.id);
      if (JSON.stringify(verified) !== JSON.stringify(details)) {
        throw new Error("Data verification failed. Please try again.");
      }

      setDetails(verified);
      setSaveStatus("Saved successfully ✓");
    } catch (e) {
      setSaveStatus("Save failed: " + (e.message || "Please try again."));
    } finally {
      setSaveBusy(false);
    }
  }
  async function upload(e,cat,docName) {
    const f=e.target.files?.[0];
    if(!f)return;

    if(!docName) {
      setMessage("Please select a document type.");
      e.target.value="";
      return;
    }

    const form=new FormData();
    form.append("file",f);
    form.append("category",cat.title);
    form.append("document_type",docName);

    try {
      await req("/documents",{method:"POST",body:form});
      setMessage(docName+" uploaded successfully.");
      await refresh();
    } catch(err) {
      setMessage(err.message);
    } finally {
      e.target.value="";
    }
  }
  async function download(id,other=false) {
    try {
      const r=await fetch(API+(other?`/family/shared/${id}/download`:`/documents/${id}/download`),{headers:headers()});
      if(!r.ok) {const d=await r.json();throw Error(d.detail||"Download failed");}
      const blob=await r.blob(),url=URL.createObjectURL(blob),a=document.createElement("a");
      a.href=url;a.download="FamilyDoc";a.click();URL.revokeObjectURL(url);
    } catch(e) {setMessage(e.message);}
  }
  async function preview(id, filename) {
    try {
      if (previewUrl) URL.revokeObjectURL(previewUrl);

      const r = await fetch(API+`/documents/${id}/download`, {
        headers: headers()
      });

      if (!r.ok) {
        const d = await r.json();
        throw Error(d.detail || "Preview failed");
      }

      const blob = await r.blob();
      const url = URL.createObjectURL(blob);

      setPreviewUrl(url);
      setPreviewName(filename || "Document preview");
      setPreviewType(blob.type || "");
    } catch (e) {
      setMessage(e.message);
    }
  }

  function closePreview() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl("");
    setPreviewName("");
    setPreviewType("");
  }

  async function deleteDoc(id) {
    if(!window.confirm(t.delete+"?"))return;
    try {await req("/documents/"+id,{method:"DELETE"});await refresh();setMessage("Document deleted.");}
    catch(e) {setMessage(e.message);}
  }
  async function generateOtp() {
    try {const d=await req("/family/invite",{method:"POST"});setGenerated(d.otp);setMessage("OTP expires in 10 minutes.");}
    catch(e) {setMessage(e.message);}
  }
  async function connect() {
    try {
      const d=await req("/family/connect",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({otp})});
      setMessage(d.message);setOtp("");await refresh();
    } catch(e) {setMessage(e.message);}
  }
  async function share(linkId) {
    const ids=docs.filter(d=>d._selected).map(d=>d.id);
    if(!ids.length)return;
    try {
      await req(`/family/links/${linkId}/share`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({document_ids:ids})});
      setMessage("Selected documents shared.");await refresh();
    } catch(e) {setMessage(e.message);}
  }
  async function logout() {
    try {await req("/logout",{method:"POST"});} catch {}
    localStorage.removeItem("fd_token");setToken("");setUser(null);
    setPage("home");setCategory(null);
  }
  function field(key,label,type="text") {
    return <label className="field" key={key}>{label}
      <input type={type} value={details[key]||""}
        onChange={e=>setDetails(v=>({...v,[key]:e.target.value}))}/>
    </label>;
  }

  if(!token || !user) return <main className="auth-shell">
    <section className="auth-card">
      <div className="brand-mark">F</div>
      <h1>FamilyDoc AI</h1>
      <p>Private family document space</p>
      <div className="language-row">
        <span>{t.language}</span>
        <button className={lang==="en"?"active":""} onClick={()=>{setLang("en");localStorage.setItem("fd_lang","en");}}>English</button>
        <button className={lang==="ta"?"active":""} onClick={()=>{setLang("ta");localStorage.setItem("fd_lang","ta");}}>தமிழ்</button>
      </div>
      <button className="google-login-button" onClick={googleLogin}><Globe size={18}/> {t.google}</button>
      <div className="google-divider">{t.or}</div>
      <div className="tabs">
        <button className={mode==="login"?"active":""} onClick={()=>setMode("login")}>{t.login}</button>
        <button className={mode==="signup"?"active":""} onClick={()=>setMode("signup")}>{t.signup}</button>
      </div>
      <form onSubmit={auth}>
        {mode==="signup" && <label className="field">{t.name}<input value={name} onChange={e=>setName(e.target.value)} required/></label>}
        <label className="field">{t.email}<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label>
        <label className="field">{t.password}<input type="password" minLength="8" value={password} onChange={e=>setPassword(e.target.value)} required/></label>
        <button className="primary full" disabled={loading}>{loading?"Please wait...":t.login}</button>
      </form>
      <p className="auth-switch" onClick={()=>setMode(mode==="login"?"signup":"login")}>
        {mode==="login"?t.noaccount:t.haveaccount}
      </p>
      {previewUrl && <div style={{
        position:"fixed", inset:0, zIndex:99999,
        background:"rgba(0,0,0,0.85)",
        display:"flex", alignItems:"center",
        justifyContent:"center", padding:"15px"
      }}>
        <section style={{
          background:"var(--panel, white)",
          color:"var(--text, #111)",
          width:"100%", maxWidth:"1000px",
          height:"90vh", borderRadius:"14px",
          display:"flex", flexDirection:"column",
          overflow:"hidden"
        }}>
          <div style={{
            display:"flex", alignItems:"center",
            justifyContent:"space-between",
            padding:"12px 16px", gap:"10px"
          }}>
            <strong style={{overflow:"hidden",textOverflow:"ellipsis"}}>
              {previewName}
            </strong>
            <button type="button" onClick={closePreview}
              style={{
                fontSize:"18px", padding:"8px 16px",
                cursor:"pointer", borderRadius:"8px"
              }}>
              × Close
            </button>
          </div>
          <div style={{flex:1, minHeight:0, background:"#eeeeee"}}>
            {previewType.startsWith("image/") ?
              <img src={previewUrl} alt={previewName}
                style={{
                  width:"100%", height:"100%",
                  objectFit:"contain"
                }} />
              :
              <iframe src={previewUrl} title={previewName}
                style={{
                  width:"100%", height:"100%",
                  border:0, background:"white"
                }} />
            }
          </div>
        </section>
      </div>}
      {message && <div className="notice">{message}</div>}
    </section>
  </main>;

  return <main className="app">
    <header className="topbar">
      <div className="brand"><span className="brand-mark small">F</span> FamilyDoc AI</div>
      <div className="header-actions">
                <button
          type="button"
          className="profile-button profile-round-button"
          aria-label="Open profile menu"
          onClick={()=>setProfileOpen(v=>!v)}
        >
          {(user.name || "U").trim().charAt(0).toUpperCase()}
        </button>
      </div>
    </header>

            

    {profileOpen && <aside className="profile-panel">
      <div className="profile-dropdown-heading">
        <div className="profile-dropdown-avatar">
          {(user.name || user.username || "U").trim().charAt(0).toUpperCase()}
        </div>
        <div>
          <strong>{user.name || user.username}</strong>
          <small>{user.email}</small>
        </div>
      </div>

      <div className="profile-dropdown-info">
        <p><span>Username</span><strong>@{user.username}</strong></p>
        <p><span>{t.userId}</span><strong>{user.user_code}</strong></p>
      </div>

      <div className="profile-language">
        <strong>{t.language}</strong>
        <div>
          <button className={lang==="en"?"active-language":""}
            onClick={()=>{setLang("en");localStorage.setItem("fd_lang","en");}}>
            English
          </button>
          <button className={lang==="ta"?"active-language":""}
            onClick={()=>{setLang("ta");localStorage.setItem("fd_lang","ta");}}>
            {"தமிழ்"}
          </button>
        </div>
      </div>

      <button type="button" className="profile-dropdown-action"
        onClick={()=>{setProfileOpen(false);setSettingsSection("");setAccountScreen("settings");}}>
        ⚙️ {lang==="en"?"Settings":"அமைப்புகள்"}
        <span>→</span>
      </button>

      <button type="button" className="profile-dropdown-logout"
        onClick={()=>{setProfileOpen(false);logout();}}>
        ↪ {t.logout}
      </button>
    </aside>}
    {accountScreen !== "" && <div className="account-page-overlay">
      <section className="account-page">

        <header className="account-page-header">
          <button className="account-back-button"
            onClick={()=>setAccountScreen("")}>
            ←
          </button>
          <h2>
            {accountScreen==="profile"
              ? (lang==="en"?"My Profile":"à®Žà®©à®¤à¯ à®šà¯à®¯à®µà®¿à®µà®°à®®à¯")
              : (lang==="en"?"Settings":"அமைப்புகள்")}
          </h2>
          <span className="account-header-space"></span>
        </header>

        {accountScreen==="profile" && <>
          <section className="account-profile-card">
            <div className="account-avatar">
              {(user.name || "U").trim().charAt(0).toUpperCase()}
            </div>
            <h2>{user.name}</h2>
            <p>{user.email}</p>
            <div className="account-info">
              <span>{lang==="en"?"Username":"à®ªà®¯à®©à®°à¯ à®ªà¯†à®¯à®°à¯"}</span>
              <strong>@{user.username}</strong>
            </div>
            <div className="account-info">
              <span>{t.userId}</span>
              <strong>{user.user_code}</strong>
            </div>
          </section>

          <section className="account-section">
            <h3>{lang==="en"?"Language preference":"மொழி à®µà®¿à®°à¯à®ªà¯à®ªà®®à¯"}</h3>
            <p>{lang==="en"?"Choose your preferred language":"à®‰à®™à¯à®•à®³à¯à®•à¯à®•à¯ à®µà®¿à®°à¯à®ªà¯à®ªà®®à®¾à®© à®®à¯Šà®´à®¿à®¯à¯ˆà®¤à¯ à®¤à¯‡à®°à¯à®µà¯ à®šà¯†à®¯à¯à®¯à®µà¯à®®à¯"}</p>
            <div className="account-language-options">
              <button className={lang==="en"?"selected":""}
                onClick={()=>{setLang("en");localStorage.setItem("fd_lang","en");}}>
                English {lang==="en"?"✓":""}
              </button>
              <button className={lang==="ta"?"selected":""}
                onClick={()=>{setLang("ta");localStorage.setItem("fd_lang","ta");}}>
                {"தமிழ்"} {lang==="ta"?"✓":""}
              </button>
            </div>
          </section>

          <button className="account-menu-item"
            onClick={()=>setAccountScreen("settings")}>
            <span>⚙️</span>
            <span>
              <strong>{lang==="en"?"Settings":"அமைப்புகள்"}</strong>
              <small>{lang==="en"?"Appearance, account and security":"à®¤à¯‹à®±à¯à®±à®®à¯, à®•à®£à®•à¯à®•à¯ à®®à®±à¯à®±à¯à®®à¯ à®ªà®¾à®¤à¯à®•à®¾à®ªà¯à®ªà¯"}</small>
            </span>
            <span className="account-arrow">→</span>
          </button>

          <button className="account-logout-button" onClick={logout}>
            ↪ {t.logout}
          </button>
        </>}

        {accountScreen==="settings" && <>
          {!settingsSection && <>
          <section className="account-section">
            <h3>{lang==="en"?"Appearance":"à®¤à¯‹à®±à¯à®± à®…à®®à¯ˆà®ªà¯à®ªà¯"}</h3>
            <p>{lang==="en"?"Choose how FamilyDoc AI looks on your device.":"à®‰à®™à¯à®•à®³à¯ à®šà¯†à®¯à®²à®¿à®¯à®¿à®©à¯ à®¤à¯‹à®±à¯à®±à®¤à¯à®¤à¯ˆà®¤à¯ à®¤à¯‡à®°à¯à®µà¯ à®šà¯†à®¯à¯à®¯à®µà¯à®®à¯."}</p>
            <div className="theme-options">
              <button className={!darkMode?"theme-card selected":"theme-card"}
                onClick={()=>setDarkMode(false)}>
                <span className="theme-preview light-preview">☀️</span>
                <strong>{lang==="en"?"Light mode":"ஒளி தோற்றம்"}</strong>
                {!darkMode && <small>✓ Selected</small>}
              </button>
              <button className={darkMode?"theme-card selected":"theme-card"}
                onClick={()=>setDarkMode(true)}>
                <span className="theme-preview dark-preview"><Moon size={20}/></span>
                <strong>{lang==="en"?"Dark mode":"இருண்ட தோற்றம்"}</strong>
                {darkMode && <small>✓ Selected</small>}
              </button>
            </div>
          </section>

          <section className="account-section settings-list">
  <h3>{lang==="en"?"General":"à®ªà¯Šà®¤à¯ à®…à®®à¯ˆà®ªà¯à®ªà¯à®•à®³à¯"}</h3>

  <button type="button" className="settings-detail-row settings-detail-button"
    onClick={()=>{setSettingsSection("account");setSettingsNotice("");}}>
    <span><UserRound size={20}/></span>
    <div>
      <strong>{lang==="en"?"Account preferences":"à®•à®£à®•à¯à®•à¯ à®µà®¿à®°à¯à®ªà¯à®ªà®™à¯à®•à®³à¯"}</strong>
      <small>{lang==="en"?"Your profile and account information":"à®‰à®™à¯à®•à®³à¯ à®•à®£à®•à¯à®•à¯ à®µà®¿à®µà®°à®™à¯à®•à®³à¯"}</small>
    </div>
    <span className="settings-row-arrow">›</span>
  </button>

  <button type="button" className="settings-detail-row settings-detail-button"
    onClick={()=>{setSettingsSection("privacy");setSettingsNotice("");}}>
    <span><Shield size={20}/></span>
    <div>
      <strong>{lang==="en"?"Privacy":"à®¤à®©à®¿à®¯à¯à®°à®¿à®®à¯ˆ"}</strong>
      <small>{lang==="en"?"Private documents and family sharing":"à®¤à®©à®¿à®ªà¯à®ªà®Ÿà¯à®Ÿ à®†à®µà®£à®™à¯à®•à®³à¯ à®®à®±à¯à®±à¯à®®à¯ à®•à¯à®Ÿà¯à®®à¯à®ªà®ªà¯ à®ªà®•à®¿à®°à¯à®µà¯"}</small>
    </div>
    <span className="settings-row-arrow">›</span>
  </button>

  <button type="button" className="settings-detail-row settings-detail-button"
    onClick={async()=>{
      setSettingsSection("security");
      setSettingsNotice("");
      try {
        const status = await req("/vault-password/status");
        setVaultConfigured(status.configured);
      } catch(error) {
        setSettingsNotice(error.message);
      }
    }}>
    <span><Lock size={20}/></span>
    <div>
      <strong>{lang==="en"?"Security":"à®ªà®¾à®¤à¯à®•à®¾à®ªà¯à®ªà¯"}</strong>
      <small>{lang==="en"?"Vault protection and account security":"à®ªà¯†à®Ÿà¯à®Ÿà®•à®ªà¯ à®ªà®¾à®¤à¯à®•à®¾à®ªà¯à®ªà¯"}</small>
    </div>
    <span className="settings-row-arrow">›</span>
  </button>

  <button type="button" className="settings-detail-row settings-detail-button"
    onClick={()=>{setSettingsSection("password");setSettingsNotice("");}}>
    <span><KeyRound size={20}/></span>
    <div>
      <strong>{lang==="en"?"Change password":"à®•à®Ÿà®µà¯à®šà¯à®šà¯Šà®²à¯à®²à¯ˆ à®®à®¾à®±à¯à®±à¯"}</strong>
      <small>{lang==="en"?"Update your account password":"à®•à®£à®•à¯à®•à¯ à®•à®Ÿà®µà¯à®šà¯à®šà¯Šà®²à¯à®²à¯ˆà®ªà¯ à®ªà¯à®¤à¯à®ªà¯à®ªà®¿à®•à¯à®•à®µà¯à®®à¯"}</small>
    </div>
    <span className="settings-row-arrow">›</span>
  </button>
</section>
          </>}

{settingsSection && <section className="account-section settings-subpage">
  <button type="button" className="settings-subpage-back"
    onClick={()=>{setSettingsSection("");setSettingsNotice("");}}>
    ← {lang==="en"?"Back to Settings":"அமைப்புகளுக்கு திரும்பு"}
  </button>

  {settingsSection==="account" && <>
    <h3>{lang==="en"?"Account preferences":"à®•à®£à®•à¯à®•à¯ à®µà®¿à®°à¯à®ªà¯à®ªà®™à¯à®•à®³à¯"}</h3>
    <div className="settings-info-row">
      <small>{lang==="en"?"Full name":"à®®à¯à®´à¯à®ªà¯ à®ªà¯†à®¯à®°à¯"}</small>
      <strong>{user?.name || "—"}</strong>
    </div>
    <div className="settings-info-row">
      <small>Email</small>
      <strong>{user?.email || "—"}</strong>
    </div>
    <div className="settings-info-row">
      <small>{lang==="en"?"Username":"à®ªà®¯à®©à®°à¯ à®ªà¯†à®¯à®°à¯"}</small>
      <strong>{user?.username || "—"}</strong>
    </div>
    <div className="settings-info-row">
      <small>{lang==="en"?"User ID":"à®ªà®¯à®©à®°à¯ à®Žà®£à¯"}</small>
      <strong>{user?.user_code || user?.id || "—"}</strong>
    </div>
  </>}

  {settingsSection==="privacy" && <>
    <h3>{lang==="en"?"Privacy":"à®¤à®©à®¿à®¯à¯à®°à®¿à®®à¯ˆ"}</h3>
    <p>{lang==="en"
      ?"Your private Vault documents are stored under your account. Family connections and document sharing are separate features."
      :"à®‰à®™à¯à®•à®³à¯ à®¤à®©à®¿à®ªà¯à®ªà®Ÿà¯à®Ÿ à®†à®µà®£à®™à¯à®•à®³à¯ à®‰à®™à¯à®•à®³à¯ à®•à®£à®•à¯à®•à®¿à®©à¯ à®•à¯€à®´à¯ à®šà¯‡à®®à®¿à®•à¯à®•à®ªà¯à®ªà®Ÿà¯à®•à®¿à®©à¯à®±à®©. à®•à¯à®Ÿà¯à®®à¯à®ª à®‡à®£à¯ˆà®ªà¯à®ªà¯à®®à¯ à®†à®µà®£à®ªà¯ à®ªà®•à®¿à®°à¯à®µà¯à®®à¯ à®¤à®©à®¿à®¤à¯à®¤à®©à®¿ à®…à®®à¯à®šà®™à¯à®•à®³à¯."}</p>
    <div className="settings-info-row">
      <small>{lang==="en"?"Your uploaded documents":"à®‰à®™à¯à®•à®³à¯ à®ªà®¤à®¿à®µà¯‡à®±à¯à®±à®¿à®¯ à®†à®µà®£à®™à¯à®•à®³à¯"}</small>
      <strong>{docs.length}</strong>
    </div>
    <div className="settings-info-row">
      <small>{lang==="en"?"Family connections":"à®•à¯à®Ÿà¯à®®à¯à®ª à®‡à®£à¯ˆà®ªà¯à®ªà¯à®•à®³à¯"}</small>
      <strong>{links.length}</strong>
    </div>
    <p className="settings-help-text">
      {lang==="en"
        ?"Only share documents with people you trust. You can manage existing family connections from the Family Connection section."
        :"à®¨à®®à¯à®ªà®•à®®à®¾à®©à®µà®°à¯à®•à®³à¯à®Ÿà®©à¯ à®®à®Ÿà¯à®Ÿà¯à®®à¯‡ à®†à®µà®£à®™à¯à®•à®³à¯ˆà®ªà¯ à®ªà®•à®¿à®°à®µà¯à®®à¯. à®•à¯à®Ÿà¯à®®à¯à®ª à®‡à®£à¯ˆà®ªà¯à®ªà¯à®ªà¯ à®ªà®•à¯à®¤à®¿à®¯à®¿à®²à¯ à®‡à®£à¯ˆà®ªà¯à®ªà¯à®•à®³à¯ˆ à®¨à®¿à®°à¯à®µà®•à®¿à®•à¯à®•à®²à®¾à®®à¯."}
    </p>
  </>}

  {settingsSection==="security" && <>
    <h3>{lang==="en"?"Security":"à®ªà®¾à®¤à¯à®•à®¾à®ªà¯à®ªà¯"}</h3>
    <div className="settings-info-row">
      <small>{lang==="en"?"Separate Vault password":"à®¤à®©à®¿à®ªà¯à®ªà®Ÿà¯à®Ÿ Vault à®•à®Ÿà®µà¯à®šà¯à®šà¯Šà®²à¯"}</small>
      <strong>{vaultConfigured
        ? (lang==="en"?"Configured":"à®…à®®à¯ˆà®•à¯à®•à®ªà¯à®ªà®Ÿà¯à®Ÿà¯à®³à¯à®³à®¤à¯")
        : (lang==="en"?"Not configured":"à®…à®®à¯ˆà®•à¯à®•à®ªà¯à®ªà®Ÿà®µà®¿à®²à¯à®²à¯ˆ")}</strong>
    </div>
    <p>{lang==="en"
      ?"Your Vault has a separate password protection feature. You can set it when opening My Vault."
      :"à®‰à®™à¯à®•à®³à¯ Vault-à®•à¯à®•à¯ à®¤à®©à®¿à®ªà¯à®ªà®Ÿà¯à®Ÿ à®•à®Ÿà®µà¯à®šà¯à®šà¯Šà®²à¯ à®ªà®¾à®¤à¯à®•à®¾à®ªà¯à®ªà¯ à®‰à®³à¯à®³à®¤à¯. My Vault à®¤à®¿à®±à®•à¯à®•à¯à®®à¯à®ªà¯‹à®¤à¯ அதை à®…à®®à¯ˆà®•à¯à®•à®²à®¾à®®à¯."}</p>
    <p className="settings-help-text">
      {lang==="en"
        ?"Keep your login password and Vault password private. Never share your OTP with anyone."
        :"à®‰à®™à¯à®•à®³à¯ à®‰à®³à¯à®¨à¯à®´à¯ˆà®µà¯ à®®à®±à¯à®±à¯à®®à¯ Vault à®•à®Ÿà®µà¯à®šà¯à®šà¯Šà®±à¯à®•à®³à¯ˆ ரகசியமாக à®µà¯ˆà®¤à¯à®¤à®¿à®°à¯à®™à¯à®•à®³à¯. OTP-à® à®¯à®¾à®°à®¿à®Ÿà®®à¯à®®à¯ பகிர à®µà¯‡à®£à¯à®Ÿà®¾à®®à¯."}
    </p>
  </>}

  {settingsSection==="password" && <>
    <h3>{lang==="en"?"Change account password":"à®•à®£à®•à¯à®•à¯ à®•à®Ÿà®µà¯à®šà¯à®šà¯Šà®²à¯à®²à¯ˆ à®®à®¾à®±à¯à®±à¯"}</h3>
    <p className="settings-help-text">
      {lang==="en"
        ?"For accounts created using email and password. Google-only accounts do not have a separate FamilyDoc password to change."
        :"à®®à®¿à®©à¯à®©à®žà¯à®šà®²à¯ à®®à®±à¯à®±à¯à®®à¯ à®•à®Ÿà®µà¯à®šà¯à®šà¯Šà®²à¯ à®®à¯‚à®²à®®à¯ à®‰à®°à¯à®µà®¾à®•à¯à®•à®¿à®¯ à®•à®£à®•à¯à®•à¯à®•à®³à¯à®•à¯à®•à¯ à®®à®Ÿà¯à®Ÿà¯à®®à¯. Google à®®à¯‚à®²à®®à¯ à®®à®Ÿà¯à®Ÿà¯à®®à¯ à®‰à®³à¯à®¨à¯à®´à¯ˆà®¯à¯à®®à¯ à®•à®£à®•à¯à®•à¯à®•à®³à¯à®•à¯à®•à¯ தனி FamilyDoc à®•à®Ÿà®µà¯à®šà¯à®šà¯Šà®²à¯ à®‡à®²à¯à®²à¯ˆ."}
    </p>
    <form className="settings-password-form" onSubmit={changeAccountPassword}>
      <label>
        {lang==="en"?"Current password":"à®¤à®±à¯à®ªà¯‹à®¤à¯ˆà®¯ à®•à®Ÿà®µà¯à®šà¯à®šà¯Šà®²à¯"}
        <input type="password" value={currentAccountPassword}
          onChange={e=>setCurrentAccountPassword(e.target.value)}
          autoComplete="current-password" required />
      </label>
      <label>
        {lang==="en"?"New password":"à®ªà¯à®¤à®¿à®¯ à®•à®Ÿà®µà¯à®šà¯à®šà¯Šà®²à¯"}
        <input type="password" value={newAccountPassword}
          onChange={e=>setNewAccountPassword(e.target.value)}
          minLength="8" autoComplete="new-password" required />
      </label>
      <label>
        {lang==="en"?"Confirm new password":"à®ªà¯à®¤à®¿à®¯ à®•à®Ÿà®µà¯à®šà¯à®šà¯Šà®²à¯à®²à¯ˆ à®‰à®±à¯à®¤à®¿à®ªà¯à®ªà®Ÿà¯à®¤à¯à®¤à®µà¯à®®à¯"}
        <input type="password" value={confirmAccountPassword}
          onChange={e=>setConfirmAccountPassword(e.target.value)}
          minLength="8" autoComplete="new-password" required />
      </label>
      {settingsNotice && <p className="settings-notice">{settingsNotice}</p>}
      <button type="submit" className="primary" disabled={passwordBusy}>
        {passwordBusy
          ? (lang==="en"?"Please wait...":"à®•à®¾à®¤à¯à®¤à®¿à®°à¯à®•à¯à®•à®µà¯à®®à¯...")
          : (lang==="en"?"Update password":"à®•à®Ÿà®µà¯à®šà¯à®šà¯Šà®²à¯à®²à¯ˆà®ªà¯ à®ªà¯à®¤à¯à®ªà¯à®ªà®¿")}
      </button>
    </form>
  </>}
</section>}
        </>}
      </section>
    </div>}
    {vaultModal && <div className="modal-backdrop">
      <section className="vault-lock-card">
        <div className="vault-lock-icon"><Lock size={20}/></div>
        <h2>{vaultConfigured ? "Unlock My Vault" : "Set My Vault Password"}</h2>
        <p>{vaultConfigured
          ? "Enter your Vault password to access your private documents."
          : "Create a separate password to protect your private Vault."}</p>
        <form onSubmit={submitVaultPassword}>
          <label className="field">Vault password
            <input type="password" value={vaultPassword}
              onChange={e=>setVaultPassword(e.target.value)}
              minLength="6" autoComplete="new-password"
              placeholder="At least 6 characters" required />
          </label>
          {vaultError && <div className="notice" role="alert">{vaultError}</div>}
          <button className="primary full" disabled={vaultBusy}>
            {vaultBusy ? "Please wait..." : (vaultConfigured ? "Unlock Vault" : "Set Password")}
          </button>
          <button type="button" className="secondary full"
            onClick={()=>{setVaultModal(false);setVaultPassword("");}}>
            Cancel
          </button>
        </form>
      </section>
    </div>}

    <div className="content">
      {page==="home" && <>
        <section className="hero">
          <div>
            <div className="eyebrow">YOUR PRIVATE FAMILY SPACE</div>
            <h1>{t.welcome}, {user.name}</h1>
            <p>Keep your important family documents together.</p>
          </div>
          <div className="hero-symbol">✦</div>
        </section>
        <section className="id-card">
          <div><span>{t.userId}</span><strong>{user.user_code}</strong></div>
          <span>@{user.username}</span>
        </section>
        <button className="vault-main" onClick={openVault}>
          <div className="vault-icon"><Lock size={20}/></div>
          <div><h2>{t.vault}</h2><p>{t.private}</p></div>
          <strong>→</strong>
        </button>
        <section className="panel">
          <h2>{t.family}</h2>
          <p>Generate a one-time OTP and share it privately with a family member.</p>
          <button className="primary" onClick={generateOtp}>{t.otp}</button>
          {generated && <div className="otp-display">{generated}<small>10 minutes</small></div>}
          <label className="field">{t.enterOtp}
            <input value={otp} maxLength="6" onChange={e=>setOtp(e.target.value.replace(/\D/g,""))} placeholder="6-digit OTP"/>
          </label>
          <button className="secondary" disabled={otp.length!==6} onClick={connect}>{t.connect}</button>
          <h3>{t.members}</h3>
          {links.length===0?<p>No family members connected yet.</p>:links.map(l=><p key={l.id}>{l.member_name} ({l.member_email})</p>)}
        </section>
        <section className="panel">
          <h2>{t.shared}</h2>
          {shared.length===0?<p>No documents shared with you yet.</p>:shared.map(d=><div className="document" key={d.id}>
            <span>{d.filename} — {d.owner_name}</span><button onClick={()=>download(d.id,true)}>{t.download}</button>
          </div>)}
        </section>
      </>}

      {page==="vault" && <>
        <button className="back-button" onClick={()=>setPage("home")}>← Home</button>
        <div className="section-heading"><div><h1>{t.vault}</h1><p>{t.private}</p></div></div>
        <div className="member-grid">
          {categories.map(c=><button className="member-card" key={c.id} onClick={()=>openCategory(c)}>
            <div className="avatar">{c.icon}</div><h3>{c.title}</h3><p>{c.desc}</p><span>Open category →</span>
          </button>)}
        </div>
      </>}

      {page==="category" && category && <>
        <button className="back-button" onClick={() => setPage("vault")}>← {t.back}</button>
        <section className="hero compact">
          <div><div className="eyebrow">MY VAULT</div><h1>{category.icon} {category.title}</h1><p>{category.desc}</p></div>
        </section>
        <section className="panel">
          <h2>{t.details}</h2>
          {category.id==="personal" && <>
            {field("full_name","Full name")}
            {field("dob","Date of birth","date")}
            {field("mobile","Mobile number","tel")}
            {field("email","Email address","email")}
            {field("current_address","Current address")}
            {field("permanent_address","Permanent address")}
            {field("blood_group","Blood group")}
            {field("emergency_contact","Emergency contact")}
          </>}
          {category.id==="bank" && <>
            {field("account_holder","Account holder name")}
            {field("bank_name","Bank name")}
            {field("account_number","Account number")}
            {field("ifsc","IFSC code")}
            {field("branch","Branch")}
            {field("account_type","Account type")}
            {field("upi","UPI ID")}
            {field("nominee","Nominee name")}
          </>}
          {category.id==="education" && <>
            {field("student_name","Student name")}
            {field("institution","Institution name")}
            {field("register_number","Register number")}
            {field("course","Course / Degree")}
            {field("department","Department")}
            {field("year","Year of study")}
            {field("graduation_year","Graduation year")}
          </>}
          {category.id==="medical" && <>
            {field("patient_name","Patient name")}
            {field("blood_group","Blood group")}
            {field("allergies","Allergies")}
            {field("emergency_contact","Emergency contact")}
            {field("doctor","Doctor details")}
            {field("hospital","Hospital details")}
          </>}
          {category.id==="other" && <>
            {field("description","Description")}
            {field("notes","Additional notes")}
          </>}
          <button type="button" className="primary" onClick={saveDetails} disabled={saveBusy}>{saveBusy ? "Saving..." : t.save}</button>
          {saveStatus && <div className="notice" role="status">{saveStatus}</div>}
        </section>
        <section className="panel">
          <div className="section-heading"><h2>{t.documents}</h2></div>


          {category.docs.map(docName=>{
            const matchingFiles=docs.filter(d=>
              (d.category||"").toLowerCase()===category.title.toLowerCase()
              && d.document_type===docName
            );

            return <div className="document-type" key={docName}>
              <div className="document-type-heading">
                <span><FileText size={18}/> {docName}</span>
                <label className="mini-upload">
                  Add file
                  <input type="file" hidden
                    onChange={e=>upload(e,category,docName)}/>
                </label>
              </div>

              {matchingFiles.length===0
                ? <p className="muted">No files saved under this type.</p>
                : matchingFiles.map(d=>
                    <div className="document" key={d.id}>
                      <span><Paperclip size={18}/> {d.filename}</span>
                      <div>
                        <button onClick={()=>preview(d.id,d.filename)}>Preview</button><button onClick={()=>download(d.id)}>{t.download}</button>
                        <button className="danger"
                          onClick={()=>deleteDoc(d.id)}>{t.delete}</button>
                      </div>
                    </div>
                  )
              }
            </div>;
          })}

          <h3>Previously saved files (type not assigned)</h3>
          {docs.filter(d=>
            (d.category||"").toLowerCase()===category.title.toLowerCase()
            && !d.document_type
          ).length===0
            ? <p className="muted">No previously saved unassigned files.</p>
            : docs.filter(d=>
                (d.category||"").toLowerCase()===category.title.toLowerCase()
                && !d.document_type
              ).map(d=>
                <div className="document" key={d.id}>
                  <span><Paperclip size={18}/> {d.filename}</span>
                  <div>
                    <button onClick={()=>preview(d.id,d.filename)}>Preview</button><button onClick={()=>download(d.id)}>{t.download}</button>
                    <button className="danger"
                      onClick={()=>deleteDoc(d.id)}>{t.delete}</button>
                  </div>
                </div>
              )
          }
        </section>
      </>}
      {previewUrl && <div style={{
        position:"fixed", inset:0, zIndex:99999,
        background:"rgba(0,0,0,0.85)",
        display:"flex", alignItems:"center",
        justifyContent:"center", padding:"15px"
      }}>
        <section style={{
          background:"var(--panel, white)",
          color:"var(--text, #111)",
          width:"100%", maxWidth:"1000px",
          height:"90vh", borderRadius:"14px",
          display:"flex", flexDirection:"column",
          overflow:"hidden"
        }}>
          <div style={{
            display:"flex", alignItems:"center",
            justifyContent:"space-between",
            padding:"12px 16px", gap:"10px"
          }}>
            <strong style={{overflow:"hidden",textOverflow:"ellipsis"}}>
              {previewName}
            </strong>
            <button type="button" onClick={closePreview}
              style={{
                fontSize:"18px", padding:"8px 16px",
                cursor:"pointer", borderRadius:"8px"
              }}>
              × Close
            </button>
          </div>
          <div style={{flex:1, minHeight:0, background:"#eeeeee"}}>
            {previewType.startsWith("image/") ?
              <img src={previewUrl} alt={previewName}
                style={{
                  width:"100%", height:"100%",
                  objectFit:"contain"
                }} />
              :
              <iframe src={previewUrl} title={previewName}
                style={{
                  width:"100%", height:"100%",
                  border:0, background:"white"
                }} />
            }
          </div>
        </section>
      </div>}
      {message && <div className="notice" onClick={()=>setMessage("")}>{message}　×</div>}
    </div>
  </main>;
}








