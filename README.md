# Anki Gate

A browser extension that blocks the sites you choose until you finish today's [Anki](https://apps.ankiweb.net/) cards and study time.

## Features

- **Card check** — Waits until no cards are left for today in any deck, or only in the decks you pick
- **Study time** — Set the minutes needed per day, with different times for some days of the week
- **Study timer** — Start and pause it from the toolbar popup or the block page
- **Anki time counts** — Time spent answering cards is added to your study time, without counting it twice while the timer runs
- **Breaks** — Finishing the cards and each hour of study earn time on the blocked sites, to use when you like
- **Daily reset** — Once you finish, the sites stay open until the next Anki day starts

## Requirements

- Brave, Chrome or another Chromium-based browser, version 120 or later (tested in Brave)
- Anki, running on the same computer, with the [AnkiConnect](https://ankiweb.net/shared/info/2055492159) add-on

## Installation

1. Get the code:

   ```bash
   git clone https://github.com/farleyoli/anki-gate.git
   ```

2. Open `brave://extensions` (or `chrome://extensions`) and turn on **Developer mode**.
3. Click **Load unpacked** and select the `anki-gate` folder.

## Usage

Keep Anki open so the extension can see your progress. Click the toolbar icon to see the time and cards left, start the timer, or sync Anki. The timer pauses by itself if the computer sleeps or the browser is closed.

To use the break time you saved, press **Unlock** in the popup or on a block page, then refresh the block page to open the site. This pauses the study timer. The sites are blocked again when the time runs out, or when you press **Lock again** to keep the rest for later.

### Options

Click **Options** in the popup to set:

- **Study time** — Minutes needed per day. Days of the week left empty use the usual time. 0 means only the cards matter.
- **Breaks** — Minutes earned for finishing the cards (30) and for every 60 minutes of study (15). Unused time is saved until the day ends.
- **Blocked sites** — Subdomains are included. The browser asks for permission for each new site. The list starts with x.com, twitter.com and reddit.com.

### More settings

These are in `config.js`. Reload the extension after changing them.

| Setting | Default | Meaning |
|---|---|---|
| `decks` | `[]` | Decks to finish, including their subdecks. `[]` means every deck |
| `includeNew` | `true` | Whether new cards must be finished too |
| `countAnkiTime` | `true` | Whether time spent answering cards counts as study time |
| `dayStartsAt` | `4` | Hour when a new day starts. Match "Next day starts at" in Anki |
| `ankiConnect` | `http://127.0.0.1:8765` | AnkiConnect address |
| `apiKey` | `""` | Only needed if you set one in AnkiConnect. Don't commit it |

## Privacy

The extension talks only to AnkiConnect on your own computer. Your settings and progress stay in the browser.
