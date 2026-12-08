# motionsmith-companion

Local MCP server that lets Claude Desktop (and other chat apps without terminal access) make videos with MotionSmith.

It connects to your MotionSmith account with an API key and gives the AI:

- the MotionSmith tools (`list_engines`, `start_project`, `get_guide`, `list_styles`, `get_style`,
  `list_effects`, `get_effect`, `get_sound_guide`, `find_sounds`, `get_setup`, `finish_setup`, `get_voice`, `account_status`)
- `install_engine`: downloads an engine's helper scripts to `~/.framewright/engines`
- `get_assets`: installs the site's resource packs (sound effects, fonts, textures, Lottie) once into `~/.framewright/assets`
- `download_video`: downloads a reference video from a link with yt-dlp (installed by the setup checklist)
- `download_file`: saves a file from a link (e.g. a style's fonts) into the workspace
- `list_files`, `read_file`, `write_file`: limited to your workspace folder (installed engines are readable)
- `run_command`, `job_status`: run commands (PowerShell on Windows, bash elsewhere) starting in the workspace, with background jobs for long renders

Your API key is never passed to the commands it runs.

## Setup

Requires Node.js 20+. In Claude Desktop → Settings → Developer → Edit Config:

```json
{
  "mcpServers": {
    "motionsmith": {
      "command": "npx",
      "args": ["-y", "motionsmith-companion"],
      "env": {
        "FRAMEWRIGHT_URL": "https://motionsmith.miftahul.com",
        "FRAMEWRIGHT_API_KEY": "fw_...",
        "FRAMEWRIGHT_WORKSPACE": "C:\\Users\\you\\Videos\\MotionSmith"
      }
    }
  }
}
```

Restart Claude Desktop. Claude asks for approval before each tool call, so review commands before allowing them.
