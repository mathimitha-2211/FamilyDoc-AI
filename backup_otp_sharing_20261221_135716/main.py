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

# Family member password creation and vault routes disabled.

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

