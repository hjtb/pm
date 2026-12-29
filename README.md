# Kanban Studio

A project management board with drag and drop, an AI chat sidebar, and an MCP server for AI tools. Next.js frontend, FastAPI backend, SQLite, one Docker container.

## Run

Put `OPENROUTER_API_KEY` (and optionally `SESSION_SECRET`, `OPENROUTER_MODEL`) in `.env` at the project root, then:

- Mac, Linux: `scripts/start.sh` (stop: `scripts/stop.sh`)
- Windows: `scripts/start.ps1` (stop: `scripts/stop.ps1`)

Open http://localhost:8000. Create an account with Sign up, or use the demo account `user` / `password`.

## AI tools (MCP)

Create a token with the key button in the header, then connect Claude Code:

```
claude mcp add --transport http pm http://localhost:8000/mcp/ --header "Authorization: Bearer <token>"
```

See [docs/MCP.md](docs/MCP.md) for Claude Desktop and the tool list.
