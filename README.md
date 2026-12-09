# Pomo Tasks

A Pomodoro countdown timer panel for [Obsidian](https://obsidian.md) built around your vault tasks, with a circular or digital progress display and a macOS menu bar indicator.

## Features

- **Digital or circular timer**: Switch between a large digital clock with a fill-up progress bar and an SVG dial with 60 tick marks and a fill-up ring.
- **Vault task selector**: Automatically lists open checklist tasks and active `#task` notes from your vault in a clean dropdown, with an optional tag or keyword filter (for example `#task` or `#now`).
- **Automatic focus and break cycles**: Runs wall-clock accurate focus and break countdowns with optional chimes on completion.
- **macOS menu bar indicator**: Optionally displays a red timer icon (focus) or green pause icon (break) with the live countdown and quick controls in the macOS menu bar.
- **Status bar & mode tabs toggles**: Show or hide the Obsidian bottom status bar countdown and the **Focus** / **Break** mode tabs above the timer.
- **Inline & plugin settings**: Configure everything right inside the panel via the gear button or in **Settings → Pomo Tasks**.

## Screenshots
*Main Panel*\
![Main Panel](screenshots/panel-demo.png)\
*Break Mode*\
![Break Mode](screenshots/break-mode.png)\
*Settings*\
![Settings](screenshots/settings.png)\
*Supports obsidian-tasks queries*\
![Supports obsidian-tasks queries](screenshots/task-query.png)\
*Optional tasks list*\
![Optional tasks list](screenshots/task-list.png)\
*Obsidian status bar*\
![Obsidian status bar](screenshots/obsidian-status-bar.png)\
*MacOs menu bar - focus mode*\
![MacOs menu bar - focus mode](screenshots/mac-menu-bar-focus.png)\
*MacOs menu bar - break mode*\
![MacOs menu bar - break mode](screenshots/mac-menu-bar-break.png)\

## Installation

### Using BRAT

1. Install the [BRAT](https://github.com/TfTHacker/obsidian42-brat) community plugin in Obsidian.
2. Open **Settings → BRAT → Add Beta plugin**.
3. Enter `https://github.com/kgathuru/pomo-tasks` and select **Add Plugin**.
4. Enable **Pomo Tasks** in **Settings → Community plugins**.

### Manual installation

1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest release](https://github.com/kgathuru/pomo-tasks/releases).
2. Copy them into `<YourVault>/.obsidian/plugins/pomo-tasks/`.
3. Reload Obsidian and enable **Pomo Tasks** in **Settings → Community plugins**.

### Community plugins

Once approved in `obsidian-releases`, install directly from **Settings → Community plugins → Browse** by searching for **Pomo Tasks**.

## Settings

| Setting | Description | Default |
| --- | --- | --- |
| **Show in macOS system menu bar** | Show the countdown and focus/break icon in the macOS menu bar (macOS desktop only) | Enabled |
| **Show in status bar** | Show the countdown in Obsidian's bottom status bar (desktop only) | Enabled |
| **Show mode tabs** | Display the **Focus** and **Break** mode tabs above the timer | Enabled |
| **Show current task details** | Display the selected task below the task selector dropdown | Enabled |
| **Show task list** | Display the filtered list of open tasks in the timer panel | Disabled |
| **Enable sounds** | Play a Web Audio chime when focus or break finishes | Enabled |
| **Append tomatoes to task** | Append a 🍅 to the selected task each time a focus session completes | Enabled |
| **Auto pause after focus** | Pause the timer when a focus session completes instead of starting the break automatically | Disabled |
| **Timer style** | Choose between `Circular` and `Digital` | `Circular` |
| **Use Obsidian tasks queries** | Interpret **Task filter** as an Obsidian Tasks query (`not done`, `due before tomorrow`, `sort by ...`, `group by ...`, `limit ...`, `explain`) | Disabled |
| **Task filter** | Space- or comma-separated tags/keywords (or multi-line Obsidian Tasks query when enabled; blank for all tasks) | `#task` |
| **Focus period length (minutes)** | Focus session duration (`1–240`) | `25` |
| **Break period length (minutes)** | Break duration (`1–240`) | `5` |

## Development

```bash
npm install
npm run dev     # watch mode (builds main.js)
npm run build   # type-check + production bundle
npm run lint    # ESLint + eslint-plugin-obsidianmd
```
