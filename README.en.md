# YTM_Immersion

[日本語](README.md) | **English**

**A browser extension that turns the YouTube Music web player into a full-screen, Apple Music–inspired lyrics player.**

[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/ytm-immersion/nnpgbfkmlfneiclbeaniejaheojikhnb)

---

## Features

* **Synced lyrics:** Word-by-word synced lyrics where available, line-synced otherwise. Lyrics are looked up by the exact track you are playing (its video ID) first, then from other sources.
* **Several lyric sources:** YouTube Music, LRCHub, SimpMusic, LyricsPlus and LRCLIB. Lyrics whose timing disagrees with the other sources are replaced automatically. You can switch sources and adjust the timing from the lyrics menu.
* **Translation:** Translations under each line, using Chrome's built-in translator. A DeepL API key is optional.
* **Pronunciation guide:** Readings for foreign lyrics (romanization for Korean and Japanese when the interface is in English). Off by default; turn on "Show lyric pronunciation" in Settings.
* **Glass UI and artwork backgrounds:** The player bar and navigation become translucent glass, and the background is generated from the album artwork.
* **Picture-in-Picture:** A small lyrics window that stays on top while you work.
* **Video mode:** Watch the music video with lyrics. When signed in, lyrics are aligned to the music video's timeline.
* **Lyric cards:** Pick 1–4 lines from the song you're listening to and turn them into an image colored from the artwork. Press "Lyric card" in the button row; the line being sung is selected, and you can tap lines to change the range (lines don't seek while you're selecting). The image is made on your device and can be copied or saved. Nothing is uploaded.
* **Your own lyrics:** Load `.lrc` (including enhanced LRC), TTML or `.txt` files for songs that have no lyrics.
* **Daily Replay:** A look back at what you've been listening to.

The interface is available in English, Japanese, Korean, Simplified Chinese and Traditional Chinese.

---

## Installation

Install it from the [Chrome Web Store](https://chromewebstore.google.com/detail/ytm-immersion/nnpgbfkmlfneiclbeaniejaheojikhnb), or load it manually:

### 1. Get the files

#### Option 1: Clone with Git
```bash
git clone https://github.com/naikaku1/YTM_Immersion
```
#### Option 2: Download the ZIP (updating takes more work)
1. Choose **Download ZIP** from the green **Code** menu.
2. Unzip the downloaded folder.

### 2. Load it in Chrome

1. Open your browser.
2. Go to **`chrome://extensions`** (Chrome / Edge).
3. Turn on **Developer mode** in the top-right corner.
4. Click **Load unpacked** in the top-left corner.
5. Select the **whole folder** from step 1.

### 3. Usage

1. Open YouTube Music and play a song.
2. Click the **[IMMERSION]** button in the player bar at the bottom right to switch Immersion mode on or off.
3. You can also use the extension's toolbar icon or the shortcut **Alt+Shift+I** (**Option+Shift+I** on Mac). This helps when YouTube Music changes its layout and the button can't be found. You can change the shortcut at `chrome://extensions/shortcuts`.

---

## Supported browsers

* Any Chromium-based browser.
* Works on Mac, Windows and Linux. It is developed on a Mac, so **the layout may break on Windows** in places.

---

## Development

No build step. The source is loaded as-is.

```bash
# Syntax check
for f in src/js/*.js src/js/module/*.js; do node --check "$f"; done

# Tests (on Node 24, pass a glob; a directory doesn't work)
node --test tests/*.test.mjs
```

How lyrics are fetched and drawn is described in detail in the [Japanese README](README.md).

---

## Community

Feature requests, bug reports and chat are welcome on [Discord](https://discord.gg/cpBCACpt6j).

---

## Privacy

No personally identifiable information is collected. Where the extension connects, what it sends and how sign-in state is handled are described in [Privacy.md](Privacy.md) (Japanese).

Copyright of lyrics belongs to their respective owners. This extension does not host or distribute lyrics; it only displays what it retrieves.

---

## Disclaimer and license

* This extension collects no personal information or passwords.
* It is an unofficial, personal project made to improve the YouTube Music experience, and is not affiliated with Google LLC.
* It is released under the **MIT License**.
* It bundles the Japanese model of Google's [BudouX](https://github.com/google/budoux) (Apache License 2.0) to decide where Japanese lyric lines wrap (`src/js/module/budoux-ja.js`).
* Bug reports and suggestions are always welcome.
