import React, { useState } from "react";
import {
  LayoutDashboard, Users, FolderOpen, ClipboardList, Search,
  Settings, Bell, Plus, GraduationCap, Wallet, HeartPulse,
  FileText, UserRound, X, ArrowRight, ShieldCheck, Languages
} from "lucide-react";
import "./styles.css";

export default function App() {
  const [language, setLanguage] = useState("en");
  const [members, setMembers] = useState([
    { name: "Your Profile", relation: "Student", initials: "YP" },
    { name: "Father", relation: "Father", initials: "FA" },
    { name: "Mother", relation: "Mother", initials: "MO" }
  ]);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [relation, setRelation] = useState("");

  const ta = language === "ta";

  const t = {
    dashboard: ta ? "முகப்பு" : "Dashboard",
    family: ta ? "குடும்ப உறுப்பினர்கள்" : "Family Members",
    documents: ta ? "ஆவணங்கள்" : "My Documents",
    assistant: ta ? "விண்ணப்ப உதவியாளர்" : "Application Assistant",
    welcome: ta ? "வணக்கம்!" : "Welcome back!",
    subtitle: ta ? "உங்கள் குடும்ப ஆவணங்களை ஒரே இடத்தில் நிர்வகிக்கவும்." : "Manage your family's important documents in one secure place.",
    add: ta ? "உறுப்பினரைச் சேர்" : "Add Member",
    categories: ta ? "ஆவண வகைகள்" : "Document Categories",
    quick: ta ? "விரைவான செயல்கள்" : "Quick Actions",
    personal: ta ? "தனிப்பட்ட ஆவணங்கள்" : "Personal Documents",
    education: ta ? "கல்வி ஆவணங்கள்" : "Education Documents",
    financial: ta ? "நிதி ஆவணங்கள்" : "Financial Documents",
    medical: ta ? "மருத்துவ ஆவணங்கள்" : "Medical Documents",
    checklist: ta ? "ஆவண சரிபார்ப்பு பட்டியல்" : "Document Checklist",
    checklistDesc: ta ? "உங்கள் விண்ணப்பத்திற்கு தேவையான ஆவணங்களை அறியுங்கள்." : "Find out which documents you need for an application.",
    open: ta ? "திறக்கவும்" : "Open",
    total: ta ? "குடும்ப உறுப்பினர்கள்" : "Family Members",
    stored: ta ? "சேமிக்கப்பட்ட ஆவணங்கள்" : "Stored Documents",
    pending: ta ? "நிலுவையில் உள்ளவை" : "Pending Documents",
    secure: ta ? "பாதுகாப்பான குடும்ப இடம்" : "Your secure family workspace",
    memberName: ta ? "உறுப்பினர் பெயர்" : "Member name",
    relationship: ta ? "உறவு" : "Relationship",
    cancel: ta ? "ரத்து செய்" : "Cancel",
    save: ta ? "சேமி" : "Save Member"
  };

  function addMember(e) {
    e.preventDefault();
    if (!name.trim() || !relation.trim()) return;
    setMembers([...members, {
      name: name.trim(),
      relation: relation.trim(),
      initials: name.trim().split(" ").map(x => x[0]).join("").slice(0, 2).toUpperCase()
    }]);
    setName("");
    setRelation("");
    setShowForm(false);
  }

  const categories = [
    { icon: UserRound, title: t.personal, color: "blue", count: "0" },
    { icon: GraduationCap, title: t.education, color: "purple", count: "0" },
    { icon: Wallet, title: t.financial, color: "green", count: "0" },
    { icon: HeartPulse, title: t.medical, color: "rose", count: "0" }
  ];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">F</div>
          <div><strong>FamilyDoc</strong><small>AI DOCUMENT ASSISTANT</small></div>
        </div>

        <div className="nav-label">MENU</div>
        <nav>
          <a className="nav-item active"><LayoutDashboard size={19}/>{t.dashboard}</a>
          <a className="nav-item"><Users size={19}/>{t.family}</a>
          <a className="nav-item"><FolderOpen size={19}/>{t.documents}</a>
          <a className="nav-item"><ClipboardList size={19}/>{t.assistant}</a>
        </nav>

        <div className="sidebar-bottom">
          <div className="privacy-note"><ShieldCheck size={20}/><span>{t.secure}</span></div>
          <a className="nav-item"><Settings size={19}/>{ta ? "அமைப்புகள்" : "Settings"}</a>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="mobile-brand">FamilyDoc AI</div>
          <div className="top-actions">
            <button className="language-btn" onClick={() => setLanguage(ta ? "en" : "ta")}>
              <Languages size={17}/>{ta ? "English" : "தமிழ்"}
            </button>
            <button className="icon-btn" aria-label="Notifications"><Bell size={20}/></button>
            <div className="profile-avatar">U</div>
          </div>
        </header>

        <section className="page">
          <div className="welcome-row">
            <div>
              <p className="eyebrow">FAMILY WORKSPACE</p>
              <h1>{t.welcome}</h1>
              <p className="muted">{t.subtitle}</p>
            </div>
            <div className="date-pill"><ShieldCheck size={16}/> {t.secure}</div>
          </div>

          <div className="stats-grid">
            <div className="stat-card"><div className="stat-icon blue"><Users/></div><div><strong>{members.length}</strong><span>{t.total}</span></div></div>
            <div className="stat-card"><div className="stat-icon purple"><FileText/></div><div><strong>0</strong><span>{t.stored}</span></div></div>
            <div className="stat-card"><div className="stat-icon orange"><ClipboardList/></div><div><strong>0</strong><span>{t.pending}</span></div></div>
          </div>

          <section className="section">
            <div className="section-heading">
              <div><h2>{t.family}</h2><p className="muted">Manage individual family profiles</p></div>
              <button className="primary-btn" onClick={() => setShowForm(true)}><Plus size={18}/>{t.add}</button>
            </div>
            <div className="members-grid">
              {members.map((member, index) => (
                <div className="member-card" key={index}>
                  <div className="member-avatar">{member.initials}</div>
                  <div className="member-info"><strong>{member.name}</strong><span>{member.relation}</span></div>
                  <ArrowRight size={18} className="member-arrow"/>
                </div>
              ))}
              <button className="add-member-card" onClick={() => setShowForm(true)}>
                <span><Plus size={23}/></span><strong>{t.add}</strong>
              </button>
            </div>
          </section>

          <section className="section">
            <div className="section-heading"><div><h2>{t.categories}</h2><p className="muted">Keep documents organised by type</p></div></div>
            <div className="category-grid">
              {categories.map((item, index) => {
                const Icon = item.icon;
                return <div className="category-card" key={index}>
                  <div className={"category-icon " + item.color}><Icon size={23}/></div>
                  <strong>{item.title}</strong>
                  <span>{item.count} documents</span>
                  <ArrowRight size={17} className="category-arrow"/>
                </div>;
              })}
            </div>
          </section>

          <section className="assistant-card">
            <div className="assistant-icon"><ClipboardList size={27}/></div>
            <div className="assistant-copy">
              <span className="assistant-tag">SMART ASSISTANT</span>
              <h2>{t.checklist}</h2>
              <p>{t.checklistDesc}</p>
            </div>
            <button className="assistant-btn">{t.open}<ArrowRight size={17}/></button>
          </section>
        </section>
      </main>

      {showForm && (
        <div className="modal-overlay" onClick={() => setShowForm(false)}>
          <form className="member-modal" onSubmit={addMember} onClick={e => e.stopPropagation()}>
            <button type="button" className="close-btn" onClick={() => setShowForm(false)}><X/></button>
            <div className="modal-icon"><Users size={25}/></div>
            <h2>{t.add}</h2>
            <p className="muted">Create a separate profile for your family member.</p>
            <label>{t.memberName}</label>
            <input value={name} onChange={e => setName(e.target.value)} placeholder="Enter full name" required/>
            <label>{t.relationship}</label>
            <input value={relation} onChange={e => setRelation(e.target.value)} placeholder="e.g. Sister, Brother, Grandparent" required/>
            <div className="modal-actions">
              <button type="button" className="secondary-btn" onClick={() => setShowForm(false)}>{t.cancel}</button>
              <button type="submit" className="primary-btn">{t.save}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
