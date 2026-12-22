from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title="FamilyDoc AI API",
    description="Family document management platform",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)

@app.get("/")
def home():
    return {
        "message": "FamilyDoc AI backend is running"
    }

@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "project": "FamilyDoc AI"
    }
