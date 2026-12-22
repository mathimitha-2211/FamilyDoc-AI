import os, sqlite3, hashlib, secrets, string, uuid, json, urllib.request, urllib.error
from pathlib import Path
from datetime import datetime, timedelta, timezone
from typing import Optional
from fastapi import FastAPI, HTTPException, Depends, Header, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, EmailStr

BASE = Path(__file__).resolve().parents[2]
DB_DIR = BASE / "backend" / "database"
DB_DIR.mkdir(parents=True, exist_ok=True)
DB = DB_DIR / "familydoc.db"
UPLOADS = BASE / "uploads"
UPLOADS.mkdir(parents=True, exist_ok=True)
DIST = BASE / "frontend" / "dist"

app = FastAPI(title="FamilyDoc AI")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)

def now():
    return datetime.now(timezone.utc)

def stamp():
    return now().isoformat()

def db():
    c = sqlite3.connect(DB, timeout=30)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA foreign_keys=ON")
    return c

def hash_password(password, salt=None):
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode(), bytes.fromhex(salt), 200000
    ).hex()
    return salt + "$" + digest

def check_password(password, stored):
    try:
        salt, digest = stored.split("$", 1)
        actual = hashlib.pbkdf2_hmac(
            "sha256", password.encode(), bytes.fromhex(salt), 200000
        ).hex()
        return secrets.compare_digest(actual, digest)
    except Exception:
        return False

def make_user_code():
    return "FD-" + secrets.token_hex(4).upper()

def make_username(name):
    base = "".join(ch.lower() for ch in name if ch.isalnum())[:18] or "member"
    return base + secrets.token_hex(2)

def add_column(c, table, column, definition):
    columns = [r["name"] for r in c.execute(f"PRAGMA table_info({table})")]
    if column not in columns:
        c.execute(f"ALTER TABLE {table} ADD COLUMN {column} {definition}")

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
    CREATE TABLE IF NOT EXISTS vault_details(
      user_id TEXT NOT NULL, category TEXT NOT NULL,
      data TEXT NOT NULL DEFAULT '{}', updated_at TEXT NOT NULL,
      PRIMARY KEY(user_id,category)
    );
    CREATE TABLE IF NOT EXISTS vault_security(
      user_id TEXT PRIMARY KEY,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    """)
    add_column(c, "users", "username", "TEXT")
    add_column(c, "users", "user_code", "TEXT")
    add_column(c, "documents", "category", "TEXT DEFAULT 'Other'")
    add_column(c, "vault_security", "failed_attempts", "INTEGER NOT NULL DEFAULT 0")
    add_column(c, "vault_security", "locked_until", "REAL")
    c.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username ON users(username)")
    c.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_user_code ON users(user_code)")
    for u in c.execute("SELECT id,name FROM users WHERE username IS NULL OR user_code IS NULL").fetchall():
        c.execute(
            "UPDATE users SET username=COALESCE(username,?), user_code=COALESCE(user_code,?) WHERE id=?",
            (make_username(u["name"]), make_user_code(), u["id"])
        )

class AuthBody(BaseModel):
    name: Optional[str] = None
    email: EmailStr
    password: str

class OtpBody(BaseModel):
    otp: str

class ShareBody(BaseModel):
    document_ids: list[str]

class DetailsBody(BaseModel):
    data: dict

class GoogleBody(BaseModel):
    access_token: str

class VaultPasswordBody(BaseModel):
    password: str

class ChangePasswordBody(BaseModel):
    current_password: str
    new_password: str

def current_user(authorization: Optional[str] = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Please login.")
    token = authorization[7:].strip()
    with db() as c:
        row = c.execute(
            """SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id
            WHERE s.token=? AND s.expires_at>?""", (token, stamp())
        ).fetchone()
    if not row:
        raise HTTPException(401, "Session expired. Please login again.")
    return dict(row)

def user_result(u):
    return {
        "id": u["id"], "name": u["name"], "email": u["email"],
        "username": u["username"], "user_code": u["user_code"]
    }

@app.get("/api/health")
def health():
    return {"status": "ok"}

@app.post("/api/signup")
def signup(body: AuthBody):
    if len(body.password) < 8:
        raise HTTPException(400, "Password must contain at least 8 characters.")
    if not body.name or len(body.name.strip()) < 2:
        raise HTTPException(400, "Enter your name.")
    uid = str(uuid.uuid4())
    token = secrets.token_urlsafe(32)
    username = make_username(body.name.strip())
    code = make_user_code()
    try:
        with db() as c:
            c.execute(
                """INSERT INTO users(id,name,email,password_hash,created_at,username,user_code)
                VALUES(?,?,?,?,?,?,?)""",
                (uid, body.name.strip(), body.email.lower(),
                 hash_password(body.password), stamp(), username, code)
            )
            c.execute("INSERT INTO sessions VALUES(?,?,?)",
                      (token, uid, (now()+timedelta(days=30)).isoformat()))
            u = c.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
    except sqlite3.IntegrityError:
        raise HTTPException(409, "Email already registered.")
    return {"token": token, "user": user_result(u)}

@app.post("/api/login")
def login(body: AuthBody):
    with db() as c:
        u = c.execute("SELECT * FROM users WHERE email=?", (body.email.lower(),)).fetchone()
        if not u or not check_password(body.password, u["password_hash"]):
            raise HTTPException(401, "Incorrect email or password.")
        if not u["username"] or not u["user_code"]:
            c.execute("UPDATE users SET username=?,user_code=? WHERE id=?",
                      (make_username(u["name"]), make_user_code(), u["id"]))
            u = c.execute("SELECT * FROM users WHERE id=?", (u["id"],)).fetchone()
        token = secrets.token_urlsafe(32)
        c.execute("INSERT INTO sessions VALUES(?,?,?)",
                  (token, u["id"], (now()+timedelta(days=30)).isoformat()))
    return {"token": token, "user": user_result(u)}

@app.post("/api/auth/supabase")
def supabase_login(body: GoogleBody):
    # Validate Supabase access token against Supabase Auth user endpoint.
    url = os.getenv("SUPABASE_URL", "").rstrip("/")
    key = os.getenv("SUPABASE_ANON_KEY", "")
    if not url or not key:
        raise HTTPException(503, "Supabase server configuration is missing.")
    req = urllib.request.Request(
        url + "/auth/v1/user",
        headers={"apikey": key, "Authorization": "Bearer " + body.access_token}
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as response:
            info = json.loads(response.read().decode())
    except Exception:
        raise HTTPException(401, "Google login verification failed.")
    email = (info.get("email") or "").lower()
    if not email:
        raise HTTPException(400, "Google account email not available.")
    meta = info.get("user_metadata") or {}
    name = meta.get("full_name") or meta.get("name") or email.split("@")[0]
    with db() as c:
        u = c.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
        if not u:
            uid = str(uuid.uuid4())
            try:
                c.execute(
                    """INSERT INTO users(id,name,email,password_hash,created_at,username,user_code)
                    VALUES(?,?,?,?,?,?,?)""",
                    (uid, name, email, hash_password(secrets.token_urlsafe(32)),
                     stamp(), make_username(name), make_user_code())
                )
            except sqlite3.IntegrityError:
                pass
            u = c.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
        if not u["username"] or not u["user_code"]:
            c.execute("UPDATE users SET username=?,user_code=? WHERE id=?",
                      (make_username(u["name"]), make_user_code(), u["id"]))
            u = c.execute("SELECT * FROM users WHERE id=?", (u["id"],)).fetchone()
        token = secrets.token_urlsafe(32)
        c.execute("INSERT INTO sessions VALUES(?,?,?)",
                  (token, u["id"], (now()+timedelta(days=30)).isoformat()))
    return {"token": token, "user": user_result(u)}

@app.get("/api/me")
def me(user=Depends(current_user)):
    return user_result(user)

@app.post("/api/logout")
def logout(authorization: Optional[str] = Header(None), user=Depends(current_user)):
    with db() as c:
        c.execute("DELETE FROM sessions WHERE token=?", (authorization[7:].strip(),))
    return {"ok": True}

@app.get("/api/vault/{category}")
def get_details(category: str, user=Depends(current_user)):
    with db() as c:
        row = c.execute(
            "SELECT data FROM vault_details WHERE user_id=? AND category=?",
            (user["id"], category)
        ).fetchone()
    return json.loads(row["data"]) if row else {}

@app.put("/api/vault/{category}")
def save_details(category: str, body: DetailsBody, user=Depends(current_user)):
    allowed = {"personal", "bank", "education", "medical", "other"}
    if category not in allowed:
        raise HTTPException(400, "Invalid vault category.")

    try:
        encoded = json.dumps(body.data, ensure_ascii=False)
        with db() as c:
            c.execute(
                """INSERT INTO vault_details(user_id,category,data,updated_at)
                VALUES(?,?,?,?) ON CONFLICT(user_id,category)
                DO UPDATE SET data=excluded.data,updated_at=excluded.updated_at""",
                (user["id"], category, encoded, stamp())
            )
            c.commit()

            row = c.execute(
                "SELECT data FROM vault_details WHERE user_id=? AND category=?",
                (user["id"], category)
            ).fetchone()

        if not row or json.loads(row["data"]) != body.data:
            raise HTTPException(500, "Details could not be verified in the database.")

        return {"ok": True, "saved": True}
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(500, "Could not save details: " + str(error))
@app.get("/api/documents")
def documents(user=Depends(current_user)):
    with db() as c:
        rows = c.execute(
            """SELECT id,filename,content_type,size,created_at,COALESCE(category,'Other') category
            FROM documents WHERE owner_id=? ORDER BY created_at DESC""", (user["id"],)
        ).fetchall()
    return [dict(r) for r in rows]

@app.post("/api/documents")
async def upload(
    file: UploadFile = File(...),
    category: str = Form("Other"),
    user=Depends(current_user)
):
    data = await file.read()
    if not data:
        raise HTTPException(400, "File is empty.")
    if len(data) > 20*1024*1024:
        raise HTTPException(413, "Maximum size is 20 MB.")
    ext = Path(file.filename or "").suffix.lower()
    if ext not in [".pdf", ".jpg", ".jpeg", ".png", ".webp", ".txt", ".docx"]:
        raise HTTPException(400, "Allowed: PDF, JPG, PNG, WEBP, TXT, DOCX.")
    if category not in ["Personal", "Bank", "Education", "Medical", "Other"]:
        raise HTTPException(400, "Invalid category.")
    did = str(uuid.uuid4())
    stored = did + ext
    folder = UPLOADS / user["id"]
    folder.mkdir(parents=True, exist_ok=True)
    (folder / stored).write_bytes(data)
    with db() as c:
        c.execute(
            """INSERT INTO documents(id,owner_id,filename,stored_name,content_type,size,created_at,category)
            VALUES(?,?,?,?,?,?,?,?)""",
            (did, user["id"], Path(file.filename).name, stored,
             file.content_type, len(data), stamp(), category)
        )
    return {"ok": True, "id": did}

@app.get("/api/documents/{did}/download")
def download(did: str, user=Depends(current_user)):
    with db() as c:
        d = c.execute("SELECT * FROM documents WHERE id=? AND owner_id=?",
                      (did, user["id"])).fetchone()
    if not d:
        raise HTTPException(404, "Document not found.")
    p = UPLOADS / user["id"] / d["stored_name"]
    if not p.exists():
        raise HTTPException(404, "File missing.")
    return FileResponse(p, filename=d["filename"],
                        media_type=d["content_type"] or "application/octet-stream")

@app.delete("/api/documents/{did}")
def delete_doc(did: str, user=Depends(current_user)):
    with db() as c:
        d = c.execute("SELECT * FROM documents WHERE id=? AND owner_id=?",
                      (did, user["id"])).fetchone()
        if not d:
            raise HTTPException(404, "Document not found.")
        c.execute("DELETE FROM shares WHERE document_id=?", (did,))
        c.execute("DELETE FROM documents WHERE id=?", (did,))
    p = UPLOADS / user["id"] / d["stored_name"]
    if p.exists():
        p.unlink()
    return {"ok": True}

# Existing OTP family connection and selected-document sharing are retained.
@app.post("/api/family/invite")
def create_invite(user=Depends(current_user)):
    otp = "".join(secrets.choice(string.digits) for _ in range(6))
    with db() as c:
        c.execute("UPDATE invites SET used_at=? WHERE owner_id=? AND used_at IS NULL",
                  (stamp(), user["id"]))
        c.execute(
            "INSERT INTO invites(id,owner_id,otp_hash,expires_at,created_at) VALUES(?,?,?,?,?)",
            (str(uuid.uuid4()), user["id"], hashlib.sha256(otp.encode()).hexdigest(),
             (now()+timedelta(minutes=10)).isoformat(), stamp())
        )
    return {"otp": otp, "expires_in_minutes": 10}

@app.post("/api/family/connect")
def connect(body: OtpBody, user=Depends(current_user)):
    otp = body.otp.strip()
    if len(otp) != 6 or not otp.isdigit():
        raise HTTPException(400, "Enter a valid 6-digit OTP.")
    with db() as c:
        inv = c.execute(
            """SELECT * FROM invites WHERE otp_hash=? AND used_at IS NULL
            AND expires_at>? ORDER BY created_at DESC LIMIT 1""",
            (hashlib.sha256(otp.encode()).hexdigest(), stamp())
        ).fetchone()
        if not inv:
            raise HTTPException(400, "OTP invalid, expired, or already used.")
        if inv["owner_id"] == user["id"]:
            raise HTTPException(400, "You cannot use your own OTP.")
        a, b = sorted([inv["owner_id"], user["id"]])
        c.execute("UPDATE invites SET used_at=? WHERE id=?", (stamp(), inv["id"]))
        existing = c.execute(
            "SELECT id FROM family_links WHERE user_a=? AND user_b=?", (a, b)
        ).fetchone()
        if existing:
            c.execute("UPDATE family_links SET revoked_at=NULL,created_at=? WHERE id=?",
                      (stamp(), existing["id"]))
        else:
            c.execute("INSERT INTO family_links VALUES(?,?,?,?,NULL)",
                      (str(uuid.uuid4()), a, b, stamp()))
    return {"ok": True, "message": "Family connected. Documents remain private until shared."}

@app.get("/api/family/links")
def links(user=Depends(current_user)):
    with db() as c:
        rows = c.execute(
            """SELECT l.id,l.created_at,
            CASE WHEN l.user_a=? THEN u2.name ELSE u1.name END member_name,
            CASE WHEN l.user_a=? THEN u2.email ELSE u1.email END member_email
            FROM family_links l JOIN users u1 ON u1.id=l.user_a
            JOIN users u2 ON u2.id=l.user_b
            WHERE (l.user_a=? OR l.user_b=?) AND l.revoked_at IS NULL""",
            (user["id"], user["id"], user["id"], user["id"])
        ).fetchall()
    return [dict(r) for r in rows]

@app.post("/api/family/links/{link_id}/revoke")
def revoke_link(link_id: str, user=Depends(current_user)):
    with db() as c:
        l = c.execute(
            "SELECT id FROM family_links WHERE id=? AND (user_a=? OR user_b=?) AND revoked_at IS NULL",
            (link_id, user["id"], user["id"])
        ).fetchone()
        if not l:
            raise HTTPException(404, "Connection not found.")
        c.execute("UPDATE family_links SET revoked_at=? WHERE id=?", (stamp(), link_id))
        c.execute("UPDATE shares SET revoked_at=? WHERE link_id=? AND revoked_at IS NULL",
                  (stamp(), link_id))
    return {"ok": True}

@app.post("/api/family/links/{link_id}/share")
def share(link_id: str, body: ShareBody, user=Depends(current_user)):
    if not body.document_ids:
        raise HTTPException(400, "Select documents.")
    with db() as c:
        l = c.execute(
            "SELECT id FROM family_links WHERE id=? AND (user_a=? OR user_b=?) AND revoked_at IS NULL",
            (link_id, user["id"], user["id"])
        ).fetchone()
        if not l:
            raise HTTPException(404, "Family connection not found.")
        ids = set(body.document_ids)
        valid = {r["id"] for r in c.execute(
            "SELECT id FROM documents WHERE owner_id=?", (user["id"],)
        ).fetchall()}
        if not ids.issubset(valid):
            raise HTTPException(403, "You can share only your own documents.")
        for did in ids:
            c.execute(
                """INSERT INTO shares VALUES(?,?,?,?,?,NULL)
                ON CONFLICT(link_id,document_id) DO UPDATE
                SET revoked_at=NULL,owner_id=excluded.owner_id""",
                (str(uuid.uuid4()), link_id, user["id"], did, stamp())
            )
    return {"ok": True, "shared_count": len(ids)}

@app.get("/api/family/shared")
def shared(user=Depends(current_user)):
    with db() as c:
        rows = c.execute(
            """SELECT d.id,d.filename,d.content_type,d.size,u.name owner_name
            FROM shares s JOIN documents d ON d.id=s.document_id
            JOIN users u ON u.id=s.owner_id JOIN family_links l ON l.id=s.link_id
            WHERE (l.user_a=? OR l.user_b=?) AND l.revoked_at IS NULL
            AND s.owner_id<>? AND s.revoked_at IS NULL""",
            (user["id"], user["id"], user["id"])
        ).fetchall()
    return [dict(r) for r in rows]

@app.get("/api/family/shared/{did}/download")
def download_shared(did: str, user=Depends(current_user)):
    with db() as c:
        d = c.execute(
            """SELECT d.*,s.owner_id FROM shares s JOIN documents d ON d.id=s.document_id
            JOIN family_links l ON l.id=s.link_id
            WHERE d.id=? AND (l.user_a=? OR l.user_b=?)
            AND l.revoked_at IS NULL AND s.owner_id<>? AND s.revoked_at IS NULL LIMIT 1""",
            (did, user["id"], user["id"], user["id"])
        ).fetchone()
    if not d:
        raise HTTPException(403, "Owner has not shared this document.")
    p = UPLOADS / d["owner_id"] / d["stored_name"]
    if not p.exists():
        raise HTTPException(404, "File missing.")
    return FileResponse(p, filename=d["filename"],
                        media_type=d["content_type"] or "application/octet-stream")

@app.delete("/api/family/links/{link_id}/share/{did}")
def unshare(link_id: str, did: str, user=Depends(current_user)):
    with db() as c:
        r = c.execute(
            """UPDATE shares SET revoked_at=? WHERE link_id=? AND document_id=?
            AND owner_id=? AND revoked_at IS NULL""",
            (stamp(), link_id, did, user["id"])
        )
        if not r.rowcount:
            raise HTTPException(404, "Share not found.")
    return {"ok": True}


@app.get("/api/vault-password/status")
def vault_password_status(user=Depends(current_user)):
    with db() as c:
        row = c.execute(
            "SELECT user_id FROM vault_security WHERE user_id=?",
            (user["id"],)
        ).fetchone()
    return {"configured": bool(row)}

@app.post("/api/vault-password/set")
def set_vault_password(body: VaultPasswordBody, user=Depends(current_user)):
    if len(body.password) < 6:
        raise HTTPException(400, "Vault password must contain at least 6 characters.")
    with db() as c:
        existing = c.execute(
            "SELECT user_id FROM vault_security WHERE user_id=?",
            (user["id"],)
        ).fetchone()
        if existing:
            raise HTTPException(409, "Vault password is already set.")
        c.execute(
            "INSERT INTO vault_security(user_id,password_hash,created_at) VALUES(?,?,?)",
            (user["id"], hash_password(body.password), stamp())
        )
    return {"ok": True}

@app.post("/api/vault-password/verify")
def verify_vault_password(body: VaultPasswordBody, user=Depends(current_user)):
    now = __import__("time").time()
    lock_minutes = 15

    with db() as c:
        row = c.execute(
            "SELECT password_hash, failed_attempts, locked_until FROM vault_security WHERE user_id=?",
            (user["id"],)
        ).fetchone()

        if not row:
            raise HTTPException(404, "Vault password is not configured.")

        locked_until = row["locked_until"] or 0
        if locked_until > now:
            remaining = max(1, int((locked_until - now + 59) // 60))
            raise HTTPException(
                423,
                f"Vault is locked after 5 incorrect attempts. Try again in {remaining} minute(s)."
            )

        # Reset an expired lock before checking the next password.
        if locked_until and locked_until <= now:
            c.execute(
                "UPDATE vault_security SET failed_attempts=0, locked_until=NULL WHERE user_id=?",
                (user["id"],)
            )

        if not check_password(body.password, row["password_hash"]):
            attempts = int(row["failed_attempts"] or 0) + 1

            if attempts >= 5:
                c.execute(
                    "UPDATE vault_security SET failed_attempts=5, locked_until=? WHERE user_id=?",
                    (now + lock_minutes * 60, user["id"])
                )
                raise HTTPException(
                    423,
                    "Incorrect Vault password. Maximum 5 attempts reached. My Vault is locked for 15 minutes."
                )

            remaining_attempts = 5 - attempts
            c.execute(
                "UPDATE vault_security SET failed_attempts=?, locked_until=NULL WHERE user_id=?",
                (attempts, user["id"])
            )
            raise HTTPException(
                401,
                f"Incorrect Vault password. {remaining_attempts} attempt(s) remaining."
            )

        # Correct password: clear failed attempts.
        c.execute(
            "UPDATE vault_security SET failed_attempts=0, locked_until=NULL WHERE user_id=?",
            (user["id"],)
        )

    return {"ok": True}
@app.post("/api/account/change-password")
def change_account_password(body: ChangePasswordBody, user=Depends(current_user)):
    if len(body.new_password) < 8:
        raise HTTPException(400, "New password must contain at least 8 characters.")

    with db() as c:
        row = c.execute(
            "SELECT password_hash FROM users WHERE id=?",
            (user["id"],)
        ).fetchone()

        if not row or not check_password(body.current_password, row["password_hash"]):
            raise HTTPException(401, "Current password is incorrect.")

        c.execute(
            "UPDATE users SET password_hash=? WHERE id=?",
            (hash_password(body.new_password), user["id"])
        )

    return {"ok": True, "message": "Password changed successfully."}

if DIST.exists():
    app.mount("/", StaticFiles(directory=DIST, html=True), name="frontend")

