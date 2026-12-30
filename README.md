# Auto clip for OBS: a free Twitch auto clipper

Makes OBS clip by itself while you are live: it saves your replay buffer when your Twitch chat goes wild, or when somebody types `!replay`. Free, MIT, one small page, no plugin, no login.

![Chat goes wild, and the panel saves a replay](demo.gif)

The stream in the picture is our own cartoon.

## Quick start

1. In OBS open **Settings**, **Output** and tick **Enable Replay Buffer**. Set the time to 60 seconds.
2. Open **Tools**, **WebSocket Server Settings** and tick **Enable WebSocket server**. Under **Show Connect Info** you can copy the password.
3. Open [clipsie.app/tools/obs-auto-clip](https://clipsie.app/tools/obs-auto-clip) in Chrome or Edge on the same PC. Type your Twitch channel and the password and press **Start**. Your browser asks about apps on this device: choose **Allow**.
4. Leave the page open while you stream.

The page starts the replay buffer if it isn't running. The clips are on your PC, in the folder where OBS puts your recordings.

### As a panel inside OBS

Open **Docks**, **Custom Browser Docks**, give it a name and paste this address:

```
https://clipsie.app/tools/obs-auto-clip?dock
```

Next time it starts together with OBS.

## Options

| Option | What it does | At the start |
| --- | --- | --- |
| Twitch channel | The chat it listens to. A twitch.tv link works too. | empty |
| OBS server password | From **Show Connect Info** in OBS | empty |
| OBS port | From the same window | `4455` |
| Save when chat jumps | For good moments, for small ones too, only for the biggest, or never | For good moments |
| Chat word | Saves a replay right away | `!replay` |
| Who may use it | Everyone, or you and your mods | Everyone |

There is also a button **Save one now**.

## How it works

- It reads the public Twitch chat without an account and learns the usual pace of the last five minutes.
- A replay is saved when several people write much more than usual within ten seconds. One person alone can't do it. Bots and commands that start with `!` don't count, so a giveaway is no moment.
- After a jump it waits six seconds, so the reaction is in the replay too. The chat word saves at once.
- After a save it waits 45 seconds before the next one.
- It talks to OBS on your own computer through the WebSocket server that OBS brings along. It only starts the replay buffer, asks if it runs, and saves replays.

The password is saved in your browser and never leaves your computer. The page in this folder talks to Twitch chat and to your OBS, to nobody else. The hosted page also counts that it was used, without your channel or your password.

## Host it yourself

Download this folder and open `index.html` in Chrome or Edge. That's all, there is no server and nothing to build.

As a panel inside OBS: open `index.html` in your browser, copy the address from the address bar, add `?dock` at the end and paste it under **Docks**, **Custom Browser Docks**.

| File | What it is |
| --- | --- |
| `index.html`, `style.css` | The page |
| `core.js` | Reads chat lines and decides when chat goes wild. The numbers are at the top, change them as you like. |
| `app.js` | Connects chat and OBS |

## Known limits

- It listens for a minute before it saves for the first time by itself.
- A quiet chat rarely jumps. Use the chat word: one viewer or mod who types it is enough.
- The page has to run on the PC where OBS runs, and it has to stay open.
- It saves what the replay buffer holds, as a normal OBS recording. It doesn't cut, and it doesn't post.
- It needs OBS 28 or newer.

## Made by Clipsie

[Clipsie](https://clipsie.app/s/gha) watches your Twitch stream, finds the best moments and turns them into vertical clips with captions for TikTok and YouTube Shorts. The first clip is free, no card.

Problems or ideas: open an issue. Not affiliated with OBS. Not affiliated with Twitch.
