import React, { useEffect, useState } from "react";
import { supabase } from "./supabase";
import {
  ShieldCheck, Users, MessageCircle, FolderLock, LogOut,
  Plus, Languages, Bell, LockKeyhole, Chrome
} from "lucide-react";
import "./styles.css";

export default function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [language, setLanguage] = useState("en");
  const [userId, setUserId] = useState("");
  const [notice, setNotice] = useState("");
  const [connections, setConnections] = useState([]);
  const [requests, setRequests] = useState([]);
  const [targetId, setTargetId] = useState("");
  const [busy, setBusy] = useState(false);

  const ta = language === "ta";

  const words = {
    tagline: ta ? "தனிப்பட்ட குடும்ப பணியிடம்" : "PRIVATE FAMILY WORKSPACE",
    title: "FamilyDoc AI",
    welcome: ta ? "உங்கள் குடும்ப பணியிடத்திற்கு வரவேற்கிறோம்" : "Welcome to your family workspace",
    login: ta ? "உள்நுழை" : "Login",
    signup: ta ? "கணக்கை உருவாக்கு" : "Create Account",
    email: ta ? "மின்னஞ்சல் முகவரி" : "Email",
    password: ta ? "கடவுச்சொல்" : "Password",
    name: ta ? "முழு பெயர்" : "Full name",
    namePlaceholder: ta ? "உங்கள் முழு பெயரை உள்ளிடவும்" : "Enter your full name",
    emailPlaceholder: "name@example.com",
    passwordPlaceholder: ta ? "குறைந்தது 8 எழுத்துகள்" : "At least 8 characters",
    wait: ta ? "தயவுசெய்து காத்திருக்கவும்..." : "Please wait...",
    google: ta ? "Google மூலம் தொடரவும்" : "Continue with Google",
    or: ta ? "அல்லது மின்னஞ்சல் மூலம் தொடரவும்" : "OR CONTINUE WITH EMAIL",
    secure: ta ? "பாதுகாப்பான கணக்கு அங்கீகாரம்" : "Protected account authentication",
    connect: ta ? "குடும்ப உறுப்பினருடன் இணைக்கவும்" : "Connect with family",
    send: ta ? "கோரிக்கை அனுப்பு" : "Send Request",
    connections: ta ? "குடும்ப இணைப்புகள்" : "Family Connections",
    requests: ta ? "இணைப்பு கோரிக்கைகள்" : "Connection Requests",
    documents: ta ? "தனிப்பட்ட ஆவணங்கள்" : "Private Documents",
    messages: ta ? "செய்திகள்" : "Messages",
    logout: ta ? "வெளியேறு" : "Log out",
    yourId: ta ? "உங்கள் தனிப்பட்ட பயனர் அடையாள எண்" : "Your unique User ID",
    pending: ta ? "நிலுவையில்" : "Pending",
    accept: ta ? "ஏற்கவும்" : "Accept",
    deny: ta ? "நிராகரிக்கவும்" : "Deny",
    noRequests: ta ? "புதிய கோரிக்கைகள் இல்லை" : "No new requests",
    enterId: ta ? "குடும்ப உறுப்பினரின் User ID உள்ளிடவும்" : "Enter family member User ID",
    idExample: "Example: FDA-12345678",
    privateSpace: ta ? "உங்கள் தனிப்பட்ட இடம்" : "YOUR PRIVATE SPACE",
    privateInfo: ta
      ? "உங்கள் சுயவிவரம் தனிப்பட்டது. குடும்ப இணைப்புகள் தானாகவே அணுகலை வழங்காது."
      : "Your profile is private. Family connections do not automatically grant access.",
    preparing: ta ? "அடையாள எண் உருவாக்கப்படுகிறது..." : "Preparing your ID...",
    noConnections: ta ? "இன்னும் குடும்ப இணைப்புகள் இல்லை." : "No accepted connections yet.",
    connected: ta ? "இணைக்கப்பட்டது" : "Connected",
    familyRequest: ta ? "குடும்ப இணைப்பு கோரிக்கை" : "Family connection request",
    workspace: ta ? "எனது பணியிடம்" : "My Workspace",
    accountCreated: ta ? "கணக்கு வெற்றிகரமாக உருவாக்கப்பட்டது." : "Account created successfully.",
    confirmEmail: ta
      ? "கணக்கு உருவாக்கப்பட்டது. உள்நுழைவதற்கு முன் மின்னஞ்சலை உறுதிப்படுத்தவும்."
      : "Account created. Check your email to confirm before logging in.",
    userNotFound: ta ? "இந்த User ID கிடைக்கவில்லை." : "User ID not found.",
    ownAccount: ta ? "உங்கள் சொந்த கணக்குடன் இணைக்க முடியாது." : "You cannot connect to your own account.",
    requestSent: ta ? "இணைப்பு கோரிக்கை அனுப்பப்பட்டது!" : "Connection request sent!",
    accepted: ta ? "இணைப்பு ஏற்கப்பட்டது." : "Connection accepted.",
    denied: ta ? "கோரிக்கை நிராகரிக்கப்பட்டது." : "Request denied."
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, newSession) => setSession(newSession)
    );

    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session?.user) {
      loadProfile();
    } else {
      setProfile(null);
      setUserId("");
      setConnections([]);
      setRequests([]);
    }
  }, [session]);

  async function loadProfile() {
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", session.user.id)
      .maybeSingle();

    if (error) {
      setNotice(ta
        ? "சுயவிவர அமைப்பு நிலுவையில் உள்ளது. தரவுத்தள அமைப்பைச் சரிபார்க்கவும்."
        : "Profile setup is pending. Please check the database setup.");
      return;
    }

    setProfile(data);
    if (data) {
      setUserId(data.user_code);
      await loadConnections();
    }
  }

  async function loadConnections() {
    const uid = session.user.id;

    const { data: sent } = await supabase
      .from("connection_requests")
      .select("*")
      .eq("sender_id", uid);

    const { data: received } = await supabase
      .from("connection_requests")
      .select("*")
      .eq("receiver_id", uid);

    setConnections([...(sent || []), ...(received || [])]);
    setRequests((received || []).filter(x => x.status === "pending"));
  }

  async function authenticate(e) {
    e.preventDefault();
    setBusy(true);
    setNotice("");

    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName } }
        });

        if (error) throw error;

        setNotice(data.session ? words.accountCreated : words.confirmEmail);
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password
        });
        if (error) throw error;
      }
    } catch (err) {
      setNotice(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function googleLogin() {
    setBusy(true);
    setNotice("");

    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: window.location.origin
      }
    });

    if (error) {
      setNotice(error.message);
      setBusy(false);
    }
  }

  async function sendConnection() {
    if (!targetId.trim()) return;
    setNotice("");

    const { data: target, error: findError } = await supabase
      .from("profiles")
      .select("id")
      .eq("user_code", targetId.trim().toUpperCase())
      .maybeSingle();

    if (findError || !target) {
      setNotice(words.userNotFound);
      return;
    }

    if (target.id === session.user.id) {
      setNotice(words.ownAccount);
      return;
    }

    const { error } = await supabase.from("connection_requests").insert({
      sender_id: session.user.id,
      receiver_id: target.id
    });

    setNotice(error ? error.message : words.requestSent);

    if (!error) {
      setTargetId("");
      await loadConnections();
    }
  }

  async function respondToRequest(requestId, status) {
    const { error } = await supabase
      .from("connection_requests")
      .update({ status })
      .eq("id", requestId);

    if (error) {
      setNotice(error.message);
    } else {
      setNotice(status === "accepted" ? words.accepted : words.denied);
      await loadConnections();
    }
  }

  async function logout() {
    await supabase.auth.signOut();
  }

  if (!session) {
    return (
      <main className="auth-page">
        <div className="auth-language">
          <button onClick={() => setLanguage(ta ? "en" : "ta")}>
            <Languages size={17}/> {ta ? "தமிழ்" : "English"}
          </button>
        </div>

        <section className="auth-card">
          <div className="logo"><ShieldCheck size={29}/></div>
          <p className="eyebrow">{words.tagline}</p>
          <h1>{words.title}</h1>
          <p className="muted">{words.welcome}</p>

          <div className="auth-tabs">
            <button
              className={mode === "login" ? "selected" : ""}
              onClick={() => { setMode("login"); setNotice(""); }}
            >
              {words.login}
            </button>
            <button
              className={mode === "signup" ? "selected" : ""}
              onClick={() => { setMode("signup"); setNotice(""); }}
            >
              {words.signup}
            </button>
          </div>

          <button
            type="button"
            className="google-login full"
            onClick={googleLogin}
            disabled={busy}
          >
            <Chrome size={19}/>
            {words.google}
          </button>

          <div className="auth-divider"><span>{words.or}</span></div>

          <form onSubmit={authenticate}>
            {mode === "signup" && (
              <>
                <label>{words.name}</label>
                <input
                  required
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  placeholder={words.namePlaceholder}
                />
              </>
            )}

            <label>{words.email}</label>
            <input
              type="email"
              required
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder={words.emailPlaceholder}
            />

            <label>{words.password}</label>
            <input
              type="password"
              required
              minLength="8"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder={words.passwordPlaceholder}
            />

            <button className="primary full" disabled={busy}>
              {busy ? words.wait : mode === "login" ? words.login : words.signup}
            </button>
          </form>

          {notice && <p className="notice">{notice}</p>}

          <div className="secure-foot">
            <LockKeyhole size={15}/> {words.secure}
          </div>
        </section>
      </main>
    );
  }

  return (
    <div className="dashboard">
      <aside className="side">
        <div className="brand">
          <div className="logo small"><ShieldCheck/></div>
          <strong>{words.title}</strong>
        </div>

        <div className="nav active"><Users size={19}/> {words.connections}</div>
        <div className="nav"><FolderLock size={19}/> {words.documents}</div>
        <div className="nav"><MessageCircle size={19}/> {words.messages}</div>

        <div className="side-bottom">
          <button className="language" onClick={() => setLanguage(ta ? "en" : "ta")}>
            <Languages size={18}/>{ta ? "தமிழ்" : "English"}
          </button>
          <button className="logout" onClick={logout}>
            <LogOut size={18}/>{words.logout}
          </button>
        </div>
      </aside>

      <main className="content">
        <header className="header">
          <span>{words.welcome}</span>
          <div>
            <Bell size={20}/>
            <span className="avatar">{(profile?.full_name || "U")[0]}</span>
          </div>
        </header>

        <section className="welcome">
          <p className="eyebrow">{words.privateSpace}</p>
          <h1>{profile?.full_name || words.workspace}</h1>
          <p className="muted">{words.privateInfo}</p>
        </section>

        <section className="id-card">
          <div>
            <span>{words.yourId}</span>
            <strong>{userId || words.preparing}</strong>
          </div>
          <ShieldCheck size={30}/>
        </section>

        <div className="section-title"><h2>{words.connect}</h2></div>

        <section className="connect-card">
          <div className="round-icon"><Users/></div>
          <div className="connect-input">
            <label>{words.enterId}</label>
            <input
              value={targetId}
              onChange={e => setTargetId(e.target.value)}
              placeholder={words.idExample}
            />
          </div>
          <button className="primary" onClick={sendConnection}>
            <Plus size={17}/>{words.send}
          </button>
        </section>

        <div className="section-title">
          <h2>{words.requests}</h2>
          <span>{requests.length}</span>
        </div>

        <section className="request-list">
          {requests.length === 0 ? (
            <p className="muted">{words.noRequests}</p>
          ) : requests.map(r => (
            <div className="request-row" key={r.id}>
              <span>{words.familyRequest}</span>
              <div>
                <button className="accept" onClick={() => respondToRequest(r.id, "accepted")}>
                  {words.accept}
                </button>
                <button className="deny" onClick={() => respondToRequest(r.id, "denied")}>
                  {words.deny}
                </button>
              </div>
            </div>
          ))}
        </section>

        <div className="section-title"><h2>{words.connections}</h2></div>

        <section className="request-list">
          {connections.filter(x => x.status === "accepted").length === 0 ? (
            <p className="muted">{words.noConnections}</p>
          ) : connections.filter(x => x.status === "accepted").map(x => (
            <div className="request-row" key={x.id}>
              <span>{words.familyRequest}</span>
              <span className="status">{words.connected}</span>
            </div>
          ))}
        </section>

        {notice && <p className="notice">{notice}</p>}
      </main>
    </div>
  );
}