import os, sqlite3, hashlib, secrets, string, uuid
from pathlib import Path
from datetime import datetime, timedelta, timezone
from fastapi import FastAPI, HTTPException, Depends, Header, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, EmailStr
from typing import Optional

BASE = Path(__file__).resolve().parents[2]
DB_DIR = BASE / "backend" / "database"
DB_DIR.mkdir(parents=True, exist_ok=True)
DB = DB_DIR / "familydoc.db"
UPLOADS = BASE / "uploads"
UPLOADS.mkdir(parents=True, exist_ok=True)
DIST = BASE / "frontend" / "dist"

app = FastAPI(title="FamilyDoc AI")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

def now():
    return datetime.now(timezone.utc)

def stamp():
    return now().isoformat()

def db():
    c = sqlite3.connect(DB, timeout=20)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA foreign_keys=ON")
    return c

def hash_password(password, salt=None):
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 200000).hex()
    return salt + "$" + digest

def check_password(password, stored):
    try:
        salt, digest = stored.split("$", 1)
        actual = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 200000).hex()
        return secrets.compare_digest(actual, digest)
    except Exception:
        return False

with db() as c:
    c.executescript("""
    CREATE TABLE IF NOT EXISTS users(
      id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL, created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions(
      token TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS documents(
      id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, filename TEXT NOT NULL,
      stored_name TEXT NOT NULL, content_type TEXT, size INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS invites(
      id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, otp_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL, used_at TEXT, attempts INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS family_links(
      id TEXT PRIMARY KEY, user_a TEXT NOT NULL, user_b TEXT NOT NULL,
      created_at TEXT NOT NULL, revoked_at TEXT,
      UNIQUE(user_a,user_b)
    );
    CREATE TABLE IF NOT EXISTS shares(
      id TEXT PRIMARY KEY, link_id TEXT NOT NULL, owner_id TEXT NOT NULL,
      document_id TEXT NOT NULL, created_at TEXT NOT NULL, revoked_at TEXT,
      UNIQUE(link_id,document_id)
    );
    """)

class AuthBody(BaseModel):
    name: Optional[str] = None
    email: EmailStr
    password: str

class OtpBody(BaseModel):
    otp: str

class ShareBody(BaseModel):
    document_ids: list[str]

def current_user(authorization: Optional[str] = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Please login.")
    token = authorization[7:].strip()
    with db() as c:
        row = c.execute(
            "SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires_at>?",
            (token, stamp())
        ).fetchone()
    if not row:
        raise HTTPException(401, "Session expired. Please login again.")
    return dict(row)

@app.get("/api/health")
def health():
    return {"status":"ok"}

@app.post("/api/signup")
def signup(body: AuthBody):
    if len(body.password) < 8:
        raise HTTPException(400, "Password must contain at least 8 characters.")
    if not body.name or len(body.name.strip()) < 2:
        raise HTTPException(400, "Enter your name.")
    uid = str(uuid.uuid4())
    token = secrets.token_urlsafe(32)
    try:
        with db() as c:
            c.execute("INSERT INTO users VALUES(?,?,?,?,?)",
                (uid, body.name.strip(), body.email.lower(), hash_password(body.password), stamp()))
            c.execute("INSERT INTO sessions VALUES(?,?,?)",
                (token, uid, (now()+timedelta(days=30)).isoformat()))
    except sqlite3.IntegrityError:
        raise HTTPException(409, "Email already registered.")
    return {"token":token,"user":{"id":uid,"name":body.name.strip(),"email":body.email.lower()}}

@app.post("/api/login")
def login(body: AuthBody):
    with db() as c:
        u = c.execute("SELECT * FROM users WHERE email=?", (body.email.lower(),)).fetchone()
        if not u or not check_password(body.password, u["password_hash"]):
            raise HTTPException(401, "Incorrect email or password.")
        token = secrets.token_urlsafe(32)
        c.execute("INSERT INTO sessions VALUES(?,?,?)",
            (token,u["id"],(now()+timedelta(days=30)).isoformat()))
    return {"token":token,"user":{"id":u["id"],"name":u["name"],"email":u["email"]}}

@app.get("/api/me")
def me(user=Depends(current_user)):
    return {"id":user["id"],"name":user["name"],"email":user["email"]}

@app.post("/api/logout")
def logout(authorization: Optional[str] = Header(None), user=Depends(current_user)):
    with db() as c:
        c.execute("DELETE FROM sessions WHERE token=?", (authorization[7:].strip(),))
    return {"ok":True}

@app.post("/api/family/invite")
def create_invite(user=Depends(current_user)):
    otp = "".join(secrets.choice(string.digits) for _ in range(6))
    with db() as c:
        c.execute("UPDATE invites SET used_at=? WHERE owner_id=? AND used_at IS NULL",(stamp(),user["id"]))
        c.execute("INSERT INTO invites(id,owner_id,otp_hash,expires_at,created_at) VALUES(?,?,?,?,?)",
            (str(uuid.uuid4()),user["id"],hashlib.sha256(otp.encode()).hexdigest(),
             (now()+timedelta(minutes=10)).isoformat(),stamp()))
    return {"otp":otp,"expires_in_minutes":10}

@app.post("/api/family/connect")
def connect(body: OtpBody,user=Depends(current_user)):
    otp=body.otp.strip()
    if len(otp)!=6 or not otp.isdigit():
        raise HTTPException(400,"Enter a valid 6-digit OTP.")
    with db() as c:
        inv=c.execute("SELECT * FROM invites WHERE otp_hash=? AND used_at IS NULL AND expires_at>? ORDER BY created_at DESC LIMIT 1",
            (hashlib.sha256(otp.encode()).hexdigest(),stamp())).fetchone()
        if not inv:
            raise HTTPException(400,"OTP invalid, expired, or already used.")
        if inv["owner_id"]==user["id"]:
            raise HTTPException(400,"You cannot use your own OTP.")
        a,b=sorted([inv["owner_id"],user["id"]])
        c.execute("UPDATE invites SET used_at=? WHERE id=?",(stamp(),inv["id"]))
        existing=c.execute("SELECT id,revoked_at FROM family_links WHERE user_a=? AND user_b=?",(a,b)).fetchone()
        if existing:
            c.execute("UPDATE family_links SET revoked_at=NULL,created_at=? WHERE id=?",(stamp(),existing["id"]))
        else:
            c.execute("INSERT INTO family_links VALUES(?,?,?,?,NULL)",(str(uuid.uuid4()),a,b,stamp()))
    return {"ok":True,"message":"Family connected. Documents remain private until shared."}

@app.get("/api/family/links")
def links(user=Depends(current_user)):
    with db() as c:
        rows=c.execute("""
        SELECT l.id,l.created_at,
        CASE WHEN l.user_a=? THEN u2.name ELSE u1.name END member_name,
        CASE WHEN l.user_a=? THEN u2.email ELSE u1.email END member_email
        FROM family_links l JOIN users u1 ON u1.id=l.user_a
        JOIN users u2 ON u2.id=l.user_b
        WHERE (l.user_a=? OR l.user_b=?) AND l.revoked_at IS NULL
        """,(user["id"],user["id"],user["id"],user["id"])).fetchall()
    return [dict(r) for r in rows]

@app.post("/api/family/links/{link_id}/revoke")
def revoke_link(link_id: str,user=Depends(current_user)):
    with db() as c:
        l=c.execute("SELECT id FROM family_links WHERE id=? AND (user_a=? OR user_b=?) AND revoked_at IS NULL",
            (link_id,user["id"],user["id"])).fetchone()
        if not l: raise HTTPException(404,"Connection not found.")
        c.execute("UPDATE family_links SET revoked_at=? WHERE id=?",(stamp(),link_id))
        c.execute("UPDATE shares SET revoked_at=? WHERE link_id=? AND revoked_at IS NULL",(stamp(),link_id))
    return {"ok":True}

@app.get("/api/documents")
def documents(user=Depends(current_user)):
    with db() as c:
        rows=c.execute("SELECT id,filename,content_type,size,created_at FROM documents WHERE owner_id=? ORDER BY created_at DESC",(user["id"],)).fetchall()
    return [dict(r) for r in rows]

@app.post("/api/documents")
async def upload(file: UploadFile=File(...),user=Depends(current_user)):
    data=await file.read()
    if not data: raise HTTPException(400,"File is empty.")
    if len(data)>20*1024*1024: raise HTTPException(413,"Maximum size is 20 MB.")
    ext=Path(file.filename or "").suffix.lower()
    if ext not in [".pdf",".jpg",".jpeg",".png",".webp",".txt",".docx"]:
        raise HTTPException(400,"Allowed: PDF, JPG, PNG, WEBP, TXT, DOCX.")
    did=str(uuid.uuid4())
    stored=did+ext
    folder=UPLOADS/user["id"]
    folder.mkdir(parents=True,exist_ok=True)
    (folder/stored).write_bytes(data)
    with db() as c:
        c.execute("INSERT INTO documents VALUES(?,?,?,?,?,?,?)",
            (did,user["id"],Path(file.filename).name,stored,file.content_type,len(data),stamp()))
    return {"ok":True,"id":did}

@app.get("/api/documents/{did}/download")
def download(did: str,user=Depends(current_user)):
    with db() as c:
        d=c.execute("SELECT * FROM documents WHERE id=? AND owner_id=?",(did,user["id"])).fetchone()
    if not d: raise HTTPException(404,"Document not found.")
    p=UPLOADS/user["id"]/d["stored_name"]
    if not p.exists(): raise HTTPException(404,"File missing.")
    return FileResponse(p,filename=d["filename"],media_type=d["content_type"] or "application/octet-stream")

@app.delete("/api/documents/{did}")
def delete_doc(did: str,user=Depends(current_user)):
    with db() as c:
        d=c.execute("SELECT * FROM documents WHERE id=? AND owner_id=?",(did,user["id"])).fetchone()
        if not d: raise HTTPException(404,"Document not found.")
        c.execute("DELETE FROM shares WHERE document_id=?",(did,))
        c.execute("DELETE FROM documents WHERE id=?",(did,))
    p=UPLOADS/user["id"]/d["stored_name"]
    if p.exists(): p.unlink()
    return {"ok":True}

@app.post("/api/family/links/{link_id}/share")
def share(link_id: str,body: ShareBody,user=Depends(current_user)):
    if not body.document_ids: raise HTTPException(400,"Select documents.")
    with db() as c:
        l=c.execute("SELECT id FROM family_links WHERE id=? AND (user_a=? OR user_b=?) AND revoked_at IS NULL",
            (link_id,user["id"],user["id"])).fetchone()
        if not l: raise HTTPException(404,"Family connection not found.")
        ids=set(body.document_ids)
        valid={r["id"] for r in c.execute(
            "SELECT id FROM documents WHERE owner_id=?",(user["id"],)).fetchall()}
        if not ids.issubset(valid): raise HTTPException(403,"You can share only your own documents.")
        for did in ids:
            c.execute("""INSERT INTO shares VALUES(?,?,?,?,?,NULL)
            ON CONFLICT(link_id,document_id) DO UPDATE SET revoked_at=NULL,owner_id=excluded.owner_id""",
            (str(uuid.uuid4()),link_id,user["id"],did,stamp()))
    return {"ok":True,"shared_count":len(ids)}

@app.get("/api/family/shared")
def shared(user=Depends(current_user)):
    with db() as c:
        rows=c.execute("""SELECT d.id,d.filename,d.content_type,d.size,u.name owner_name
        FROM shares s JOIN documents d ON d.id=s.document_id JOIN users u ON u.id=s.owner_id
        JOIN family_links l ON l.id=s.link_id
        WHERE (l.user_a=? OR l.user_b=?) AND l.revoked_at IS NULL
        AND s.owner_id<>? AND s.revoked_at IS NULL""",(user["id"],user["id"],user["id"])).fetchall()
    return [dict(r) for r in rows]

@app.get("/api/family/shared/{did}/download")
def download_shared(did: str,user=Depends(current_user)):
    with db() as c:
        d=c.execute("""SELECT d.*,s.owner_id FROM shares s JOIN documents d ON d.id=s.document_id
        JOIN family_links l ON l.id=s.link_id WHERE d.id=? AND (l.user_a=? OR l.user_b=?)
        AND l.revoked_at IS NULL AND s.owner_id<>? AND s.revoked_at IS NULL LIMIT 1""",
        (did,user["id"],user["id"],user["id"])).fetchone()
    if not d: raise HTTPException(403,"Owner has not shared this document.")
    p=UPLOADS/d["owner_id"]/d["stored_name"]
    if not p.exists(): raise HTTPException(404,"File missing.")
    return FileResponse(p,filename=d["filename"],media_type=d["content_type"] or "application/octet-stream")

@app.delete("/api/family/links/{link_id}/share/{did}")
def unshare(link_id: str,did: str,user=Depends(current_user)):
    with db() as c:
        r=c.execute("UPDATE shares SET revoked_at=? WHERE link_id=? AND document_id=? AND owner_id=? AND revoked_at IS NULL",
            (stamp(),link_id,did,user["id"]))
        if not r.rowcount: raise HTTPException(404,"Share not found.")
    return {"ok":True}

if DIST.exists():
    from fastapi.staticfiles import StaticFiles
    app.mount("/",StaticFiles(directory=DIST,html=True),name="frontend")
