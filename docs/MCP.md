# MCP server

The app serves an MCP server at `http://localhost:8000/mcp/` (Streamable HTTP, stateless, JSON responses), so AI tools can read and change your board. Note the trailing slash: `/mcp` without it is not the MCP endpoint (a POST gets 405).

## Get a token

Sign in, click the key button in the header (API tokens), name a token and click Create. Copy it straight away: it is shown once. Revoking it there cuts off access immediately.

Each token acts as the user who created it, on that user's board.

## Claude Code

```
claude mcp add --transport http pm http://localhost:8000/mcp/ --header "Authorization: Bearer <token>"
```

The tokens panel shows this command with your token filled in.

## Claude Desktop

Claude Desktop starts local servers as commands, so bridge to the HTTP server with `mcp-remote` (needs Node.js). In `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "pm": {
      "command": "npx",
      "args": ["mcp-remote", "http://localhost:8000/mcp/", "--header", "Authorization:${PM_TOKEN}"],
      "env": { "PM_TOKEN": "Bearer <token>" }
    }
  }
}
```

The header value is passed through an environment variable because some clients split arguments on spaces.

## Tools

| Tool | Arguments | Effect |
| --- | --- | --- |
| `get_board` | none | Returns the board: columns in order with their `cardIds`, and `cards` by id |
| `add_card` | `column_id`, `title`, `details` (optional) | Adds a card at the bottom of the column |
| `edit_card` | `card_id`, `title` and/or `details` | Changes a card |
| `move_card` | `card_id`, `column_id`, `position` (optional, 0-based; default bottom) | Moves a card |
| `delete_card` | `card_id` | Deletes a card |
| `rename_column` | `column_id`, `title` | Renames a column (the five column ids are fixed) |

Every changing tool returns the updated board. Changes are validated like any other save, show up in the app on its next load, and are listed in the Activity panel with source MCP. Errors (unknown ids, an empty title) come back as tool errors with the reason.

## Limits

- Requests must use a `localhost` or `127.0.0.1` host with a port (the MCP SDK's DNS rebinding protection); other hosts get 421.
- An open browser tab does not refresh on its own after an MCP change; reload it. A save from a stale tab overwrites the MCP change.
