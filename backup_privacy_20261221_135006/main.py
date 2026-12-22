import os, sqlite3, hashlib, secrets, json, uuid, urllib.request
from pathlib import Path
from datetime import datetime, timedelta
from typing import Optional
from fastapi import FastAPI, HTTPException, Depends, Header, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel

ROOT = Path(__file__).resolve().parents[2]
DB_DIR = ROOT / "database"
DB_DIR.mkdir(parents=True, exist_ok=True)
DB = DB_DIR / "familydoc.db"
UPLOADS = ROOT.parent / "uploads"
UPLOADS.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="FamilyDoc AI")
app.add_middleware(
    CORSMiddleware, allow_origins=["*"], allow_credentials=True,
    allow_methods=["*"], allow_headers=["*"]
)

def connect():
    con = sqlite3.connect(DB)
    con.row_factory = sqlite3.Row
    return con

def hash_password(password, salt=None):
    salt = salt or secrets.token_hex(16)
    result = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 200000).hex()
    return salt + ":" + result

def verify_password(password, saved):
    try:
        salt, old = saved.split(":")
        return secrets.compare_digest(hash_password(password, salt).split(":")[1], old)
    except Exception:
        return False

def init_db():
    with connect() as con:
        con.execute("""CREATE TABLE IF NOT EXISTS users(
          id TEXT PRIMARY KEY,user_code TEXT UNIQUE NOT NULL,name TEXT NOT NULL,
          email TEXT UNIQUE NOT NULL,password_hash TEXT NOT NULL,
          profile TEXT NOT NULL DEFAULT '{}',created_at TEXT NOT NULL)""")
        con.execute("CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id TEXT NOT NULL)")
        con.execute("""CREATE TABLE IF NOT EXISTS documents(
          id TEXT PRIMARY KEY,user_id TEXT NOT NULL,filename TEXT NOT NULL,
          stored_name TEXT NOT NULL,created_at TEXT NOT NULL)""")
        con.execute("""CREATE TABLE IF NOT EXISTS family_members(
          id TEXT PRIMARY KEY,user_id TEXT NOT NULL,name TEXT NOT NULL,
          relation TEXT NOT NULL,password_hash TEXT NOT NULL,
          profile TEXT NOT NULL DEFAULT '{}',created_at TEXT NOT NULL)""")
        con.execute("""CREATE TABLE IF NOT EXISTS member_sessions(
          token TEXT PRIMARY KEY,member_id TEXT NOT NULL,expires_at TEXT NOT NULL)""")
        con.execute("""CREATE TABLE IF NOT EXISTS member_documents(
          id TEXT PRIMARY KEY,member_id TEXT NOT NULL,filename TEXT NOT NULL,
          stored_name TEXT NOT NULL,category TEXT NOT NULL,created_at TEXT NOT NULL)""")

init_db()

def make_code(con):
    while True:
        code = "FD-" + secrets.token_hex(4).upper()
        if not con.execute("SELECT id FROM users WHERE user_code=?", (code,)).fetchone():
            return code

def current_user(authorization: Optional[str] = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Please login")
    with connect() as con:
        row = con.execute("""SELECT users.* FROM users JOIN sessions
          ON sessions.user_id=users.id WHERE sessions.token=?""",
          (authorization[7:],)).fetchone()
    if not row:
        raise HTTPException(401, "Session expired")
    return dict(row)

def current_member(member_id: str, x_member_token: Optional[str] = Header(None)):
    if not x_member_token:
        raise HTTPException(401, "Unlock this member vault first")
    with connect() as con:
        row = con.execute("""SELECT * FROM member_sessions
          WHERE token=? AND member_id=?""", (x_member_token, member_id)).fetchone()
        if not row or row["expires_at"] < datetime.utcnow().isoformat():
            raise HTTPException(401, "Vault session expired. Unlock again.")
    return x_member_token

class Signup(BaseModel):
    name: str
    email: str
    password: str

class Login(BaseModel):
    email: str
    password: str

class ProfileUpdate(BaseModel):
    name: Optional[str] = None
    profile: dict

class SupabaseAuth(BaseModel):
    access_token: str

class MemberCreate(BaseModel):
    name: str
    relation: str
    password: str

class MemberUnlock(BaseModel):
    password: str

class MemberProfile(BaseModel):
    profile: dict

@app.get("/api/health")
def health():
    return {"status": "ok"}

@app.post("/api/signup")
def signup(data: Signup):
    name, email = data.name.strip(), data.email.strip().lower()
    if len(name) < 2 or "@" not in email or len(data.password) < 8:
        raise HTTPException(400, "Enter valid details. Password must have 8 characters.")
    uid, token = str(uuid.uuid4()), secrets.token_urlsafe(40)
    with connect() as con:
        if con.execute("SELECT id FROM users WHERE email=?", (email,)).fetchone():
            raise HTTPException(409, "Email already registered. Please login.")
        code = make_code(con)
        con.execute("INSERT INTO users VALUES(?,?,?,?,?,?,?)",
          (uid, code, name, email, hash_password(data.password), "{}", datetime.now().isoformat()))
        con.execute("INSERT INTO sessions VALUES(?,?)", (token, uid))
    return {"token": token, "user_id": code, "name": name, "email": email}

@app.post("/api/login")
def login(data: Login):
    with connect() as con:
        user = con.execute("SELECT * FROM users WHERE email=?", (data.email.strip().lower(),)).fetchone()
        if not user or not verify_password(data.password, user["password_hash"]):
            raise HTTPException(401, "Incorrect email or password")
        token = secrets.token_urlsafe(40)
        con.execute("INSERT INTO sessions VALUES(?,?)", (token, user["id"]))
    return {"token": token, "user_id": user["user_code"], "name": user["name"], "email": user["email"]}

@app.get("/api/me")
def me(user=Depends(current_user)):
    return {"user_id":user["user_code"],"name":user["name"],
      "email":user["email"],"profile":json.loads(user["profile"] or "{}")}

@app.put("/api/profile")
def update_profile(data: ProfileUpdate, user=Depends(current_user)):
    name = (data.name or user["name"]).strip()
    if len(name) < 2:
        raise HTTPException(400, "Enter a valid name")
    with connect() as con:
        con.execute("UPDATE users SET name=?,profile=? WHERE id=?",
          (name,json.dumps(data.profile),user["id"]))
    return {"message":"Profile saved"}

@app.post("/api/logout")
def logout(authorization: Optional[str] = Header(None)):
    if authorization and authorization.startswith("Bearer "):
        with connect() as con:
            con.execute("DELETE FROM sessions WHERE token=?", (authorization[7:],))
    return {"message":"Logged out"}

# Family member vaults
@app.get("/api/members")
def list_members(user=Depends(current_user)):
    with connect() as con:
        rows = con.execute("""SELECT id,name,relation,created_at FROM family_members
          WHERE user_id=? ORDER BY created_at""", (user["id"],)).fetchall()
    return [dict(r) for r in rows]

@app.post("/api/members")
def create_member(data: MemberCreate, user=Depends(current_user)):
    name, relation = data.name.strip(), data.relation.strip()
    if len(name) < 2 or not relation or len(data.password) < 8:
        raise HTTPException(400, "Enter name, relationship and a password of at least 8 characters.")
    mid = str(uuid.uuid4())
    with connect() as con:
        con.execute("""INSERT INTO family_members
          (id,user_id,name,relation,password_hash,profile,created_at)
          VALUES(?,?,?,?,?,?,?)""",
          (mid,user["id"],name,relation,hash_password(data.password),"{}",datetime.now().isoformat()))
    return {"id":mid,"name":name,"relation":relation}

@app.post("/api/members/{member_id}/unlock")
def unlock_member(member_id: str, data: MemberUnlock, user=Depends(current_user)):
    with connect() as con:
        member = con.execute("SELECT * FROM family_members WHERE id=? AND user_id=?",
          (member_id,user["id"])).fetchone()
        if not member or not verify_password(data.password,member["password_hash"]):
            raise HTTPException(401,"Incorrect member password")
        token = secrets.token_urlsafe(40)
        expiry = (datetime.utcnow()+timedelta(minutes=15)).isoformat()
        con.execute("INSERT INTO member_sessions VALUES(?,?,?)",(token,member_id,expiry))
    return {"member_token":token,"expires_in_minutes":15}

@app.get("/api/members/{member_id}/vault")
def get_member_vault(member_id: str, access=Depends(current_member)):
    with connect() as con:
        m = con.execute("SELECT id,name,relation,profile FROM family_members WHERE id=?",
          (member_id,)).fetchone()
    if not m:
        raise HTTPException(404,"Member not found")
    return {"id":m["id"],"name":m["name"],"relation":m["relation"],
      "profile":json.loads(m["profile"] or "{}")}

@app.put("/api/members/{member_id}/vault")
def save_member_vault(member_id: str, data: MemberProfile, access=Depends(current_member)):
    with connect() as con:
        con.execute("UPDATE family_members SET profile=? WHERE id=?",
          (json.dumps(data.profile),member_id))
    return {"message":"Member vault saved"}

@app.get("/api/members/{member_id}/documents")
def list_member_documents(member_id: str, access=Depends(current_member)):
    with connect() as con:
        rows=con.execute("""SELECT id,filename,category,created_at FROM member_documents
          WHERE member_id=? ORDER BY created_at DESC""",(member_id,)).fetchall()
    return [dict(r) for r in rows]

@app.post("/api/members/{member_id}/documents")
async def upload_member_document(
    member_id: str, file: UploadFile=File(...), category: str=Form("Other"),
    access=Depends(current_member)
):
    allowed={".pdf",".png",".jpg",".jpeg",".webp"}
    suffix=Path(file.filename or "").suffix.lower()
    if suffix not in allowed:
        raise HTTPException(400,"Upload PDF or image files only.")
    content=await file.read()
    if not content or len(content)>20*1024*1024:
        raise HTTPException(400,"File empty or larger than 20 MB.")
    did=str(uuid.uuid4())
    stored=did+suffix
    (UPLOADS/stored).write_bytes(content)
    with connect() as con:
        con.execute("INSERT INTO member_documents VALUES(?,?,?,?,?,?)",
          (did,member_id,file.filename,stored,category,datetime.now().isoformat()))
    return {"id":did,"filename":file.filename,"category":category}

@app.get("/api/members/{member_id}/documents/{doc_id}/download")
def download_member_document(member_id: str,doc_id: str,access=Depends(current_member)):
    with connect() as con:
        doc=con.execute("SELECT * FROM member_documents WHERE id=? AND member_id=?",
          (doc_id,member_id)).fetchone()
    if not doc: raise HTTPException(404,"Document not found")
    path=UPLOADS/doc["stored_name"]
    if not path.exists(): raise HTTPException(404,"File missing")
    return FileResponse(path,filename=doc["filename"])

@app.delete("/api/members/{member_id}/documents/{doc_id}")
def delete_member_document(member_id: str,doc_id: str,access=Depends(current_member)):
    with connect() as con:
        doc=con.execute("SELECT * FROM member_documents WHERE id=? AND member_id=?",
          (doc_id,member_id)).fetchone()
        if not doc: raise HTTPException(404,"Document not found")
        path=UPLOADS/doc["stored_name"]
        if path.exists(): path.unlink()
        con.execute("DELETE FROM member_documents WHERE id=?",(doc_id,))
    return {"message":"Deleted"}

# Existing personal documents
@app.get("/api/documents")
def documents(user=Depends(current_user)):
    with connect() as con:
        rows=con.execute("SELECT id,filename,created_at FROM documents WHERE user_id=? ORDER BY created_at DESC",
          (user["id"],)).fetchall()
    return [dict(r) for r in rows]

@app.post("/api/documents")
async def upload_document(file: UploadFile=File(...),user=Depends(current_user)):
    allowed={".pdf",".docx",".txt",".md",".csv",".png",".jpg",".jpeg",".webp"}
    suffix=Path(file.filename or "").suffix.lower()
    if suffix not in allowed: raise HTTPException(400,"Unsupported file type")
    content=await file.read()
    if not content or len(content)>20*1024*1024: raise HTTPException(400,"File empty or larger than 20 MB")
    did=str(uuid.uuid4());stored=did+suffix
    (UPLOADS/stored).write_bytes(content)
    with connect() as con:
        con.execute("INSERT INTO documents VALUES(?,?,?,?,?)",
          (did,user["id"],file.filename,stored,datetime.now().isoformat()))
    return {"id":did,"filename":file.filename}

@app.get("/api/documents/{doc_id}/download")
def download_document(doc_id: str,user=Depends(current_user)):
    with connect() as con:
        doc=con.execute("SELECT * FROM documents WHERE id=? AND user_id=?",(doc_id,user["id"])).fetchone()
    if not doc: raise HTTPException(404,"Document not found")
    path=UPLOADS/doc["stored_name"]
    if not path.exists(): raise HTTPException(404,"File missing")
    return FileResponse(path,filename=doc["filename"])

@app.delete("/api/documents/{doc_id}")
def delete_document(doc_id: str,user=Depends(current_user)):
    with connect() as con:
        doc=con.execute("SELECT * FROM documents WHERE id=? AND user_id=?",(doc_id,user["id"])).fetchone()
        if not doc: raise HTTPException(404,"Document not found")
        path=UPLOADS/doc["stored_name"]
        if path.exists(): path.unlink()
        con.execute("DELETE FROM documents WHERE id=?",(doc_id,))
    return {"message":"Deleted"}

@app.post("/api/auth/supabase")
def supabase_auth(data: SupabaseAuth):
    url="https://zxbwqiduowhjkvgxjxwu.supabase.co"
    key="sb_publishable_Wc8LbcTJAy4e0I_lCU178w_JiU_Abze"
    req=urllib.request.Request(url+"/auth/v1/user",
      headers={"apikey":key,"Authorization":"Bearer "+data.access_token})
    try:
        with urllib.request.urlopen(req,timeout=20) as response:
            auth_user=json.loads(response.read().decode())
    except Exception:
        raise HTTPException(401,"Google authentication could not be verified")
    email=(auth_user.get("email") or "").strip().lower()
    if not email: raise HTTPException(400,"Google email not received")
    meta=auth_user.get("user_metadata") or {}
    name=meta.get("full_name") or meta.get("name") or email.split("@")[0]
    with connect() as con:
        user=con.execute("SELECT * FROM users WHERE email=?",(email,)).fetchone()
        if not user:
            uid=str(uuid.uuid4());code=make_code(con)
            con.execute("INSERT INTO users VALUES(?,?,?,?,?,?,?)",
              (uid,code,name,email,hash_password(secrets.token_urlsafe(32)),"{}",datetime.now().isoformat()))
            user=con.execute("SELECT * FROM users WHERE id=?",(uid,)).fetchone()
        token=secrets.token_urlsafe(40)
        con.execute("INSERT INTO sessions VALUES(?,?)",(token,user["id"]))
    return {"token":token,"user_id":user["user_code"],"name":user["name"],"email":user["email"]}

DIST = ROOT / "frontend" / "dist"
if DIST.exists():
    app.mount("/",StaticFiles(directory=DIST,html=True),name="frontend")

