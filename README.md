# Denied - Simply Kings Game

A board game where you protect your Avatar with a team of 3 fighters. If your Avatar falls, you lose.

It plays in the browser: you versus the AI, pass-and-play on one phone, or online with 2 to 4 friends using a room code, with voice chat.

## Files

| File | What it is |
| --- | --- |
| `index.html` | The page: home screen, selection screens, board, menus |
| `style.css` | All the styling and animations |
| `game.js` | All the game rules, AI, effects and screens |
| `roster.js` | The 28 named fighters and their unique powers. Edit a line here to rename a fighter or tweak a power |
| `sound.js` | All the sound effects and phone vibration, generated live in the browser (no audio files) |
| `online.js` | Online rooms, move syncing and voice chat (runs in the browser) |
| `assets.js` | The artwork, packed as data (board, avatars, faces, homepage) |
| `server.js` | The web server. Serves the game, hands out room codes and passes moves between players |
| `package.json` | Tells Node how to start the server |
| `render.yaml` | Optional: lets Render set the service up automatically |

## Run it on your computer

1. Install Node.js 18 or newer.
2. In this folder run `node server.js`.
3. Open http://localhost:3000

(You can also just open `index.html` in a browser.)

## Put it on GitHub (from a phone)

1. Go to github.com, sign in, tap **+** then **New repository**. Name it `denied-game`, keep it **Public** or **Private**, and tap **Create repository**.
2. On the new repo page, tap **uploading an existing file**.
3. Choose all 11 files from this folder: `index.html`, `style.css`, `game.js`, `online.js`, `sound.js`, `roster.js`, `assets.js`, `server.js`, `package.json`, `render.yaml` and this `README.md`.
4. Tap **Commit changes**.

## Put it online with Render

1. Go to render.com and sign up with your GitHub account.
2. **New** > **Web Service** > pick your `denied-game` repository.
3. Settings: Runtime **Node**, Build Command `npm install`, Start Command `node server.js`, Instance Type **Free**.
4. Tap **Create Web Service**. When it says Live, open the link Render gives you.

Free Render services go to sleep after 15 minutes without traffic, so the first visit after a break can take about 30 seconds.

## Play online with friends

1. Everyone opens the game and taps **PLAY WITH FRIENDS**.
2. One player taps **Create a room** and gets a 4-letter code. Tap **Share link** to send it, or tell your friends the code.
3. Friends tap **PLAY WITH FRIENDS**, type the code and tap **Join room** (or just open the shared link).
4. Everyone taps **Choose team**. Avatars and fighters already taken by a friend are greyed out.
5. When 2 to 4 players have chosen teams, the host taps **Start game**.

Each phone only sees its own dice and buttons. Dice results are the same on every phone because they all use one shared seed.
If someone loses connection, the game waits up to 60 seconds for them to come back. After that they are out of the match.
If your Avatar falls in an online match you are out, but you keep watching the game and stay in the voice chat.

### 2v2 team mode

The host taps **2v2 mode** in the room. It needs exactly 4 players. Teams follow the Avatars: **Fire + Air** play against **Water + Earth**, so pick your Avatar to pick your partner.
Partners never capture each other, partner traps do not catch you, and your partner's fighters help defend your Avatar. A team wins when both enemy Avatars have fallen.

### Reactions

During an online match tap the 😀 button to send GG, 😂, 😱, 🔥, 👏, 😭, 👑 or 😡. It pops up above your dice for everyone. Knocked-out players can still send them.

### Voice chat

Tap **Join voice** in the room (or the mic button during the game) and allow the microphone. Voice goes straight between phones.
Most connections work out of the box. If two friends can hear nobody, they are probably on strict mobile networks and need a relay (TURN) server.
In Render, open your service, go to **Environment** and add `TURN_URL` (for example `turn:your-server:3478`), `TURN_USER` and `TURN_PASS`. Redeploy and voice will use it automatically.

### Limits to know about

- Rooms live in the server's memory. If Render restarts or puts the free service to sleep, open rooms are lost.
- If you reload the page or your browser closes, open the game again within 10 minutes and it rejoins your room by itself. In a match it replays the game at full speed and puts you back where you were. You have 60 seconds before the others carry on without you. Voice chat has to be switched on again.

## Updating the game

Edit the files on GitHub (pencil icon) or upload new versions. Render redeploys by itself after each commit.

## Roadmap

- [x] Board, powers, Element Zones, AI, settings
- [x] Homepage, characters, how to play
- [x] Online rooms with a code (WebSockets on the server)
- [x] Voice chat between friends (WebRTC)
- [ ] Sounds and music
- [ ] Credits and achievements

## Art and names

The artwork and character designs belong to the game's creator. Before releasing publicly, check that every name, word and image is original and that you have the rights to use it.
