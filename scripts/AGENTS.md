# Scripts

Start and stop the app in Docker. Run from anywhere; the scripts change to the project root.

- `start.sh` (Mac, Linux) / `start.ps1` (Windows) - build the `pm` image, replace any existing `pm` container, run it on port 8000 with `.env` and the `pm-data` volume mounted at `/app/data`
- `stop.sh` / `stop.ps1` - stop and remove the `pm` container (the `pm-data` volume is kept)

On Windows, run `powershell -ExecutionPolicy Bypass -File scripts/start.ps1` if script execution is restricted.
