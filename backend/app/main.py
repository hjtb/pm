import os
import secrets
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from starlette.middleware.sessions import SessionMiddleware

from app import auth, board, chat, tokens
from app.mcp_server import mcp_app, server

STATIC_DIR = Path(os.environ.get("STATIC_DIR", Path(__file__).parent.parent / "static"))


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Mounted apps get no lifespan of their own; the MCP transport needs its session manager running.
    async with server.session_manager.run():
        yield


app = FastAPI(lifespan=lifespan)
app.add_middleware(
    SessionMiddleware,
    secret_key=os.environ.get("SESSION_SECRET") or secrets.token_hex(32),
    same_site="strict",
)
app.include_router(auth.router)
app.include_router(board.router)
app.include_router(chat.router)
app.include_router(tokens.router)


@app.get("/api/health")
def health():
    return {"status": "ok"}


app.mount("/mcp", mcp_app)
app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="static")
