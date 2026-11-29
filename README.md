# Denied - Simply Kings Game

A board game where you protect your Avatar with a team of 3 fighters. If your Avatar falls, you lose.

Right now it plays in the browser: you versus the AI, or pass-and-play on one phone.
Online play with friends and voice chat are planned (see Roadmap).

## Files

| File | What it is |
| --- | --- |
| `index.html` | The page: home screen, selection screens, board, menus |
| `style.css` | All the styling and animations |
| `game.js` | All the game rules, AI, effects and screens |
| `assets.js` | The artwork, packed as data (board, avatars, faces, homepage) |
| `server.js` | A tiny web server that serves the game. Multiplayer will live here later |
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
3. Choose all 8 files from this folder: `index.html`, `style.css`, `game.js`, `assets.js`, `server.js`, `package.json`, `render.yaml` and this `README.md`.
4. Tap **Commit changes**.

## Put it online with Render

1. Go to render.com and sign up with your GitHub account.
2. **New** > **Web Service** > pick your `denied-game` repository.
3. Settings: Runtime **Node**, Build Command `npm install`, Start Command `node server.js`, Instance Type **Free**.
4. Tap **Create Web Service**. When it says Live, open the link Render gives you.

Free Render services go to sleep after 15 minutes without traffic, so the first visit after a break can take about 30 seconds.

## Updating the game

Edit the files on GitHub (pencil icon) or upload new versions. Render redeploys by itself after each commit.

## Roadmap

- [x] Board, powers, Element Zones, AI, settings
- [x] Homepage, characters, how to play
- [ ] Online rooms with a code (WebSockets on the server)
- [ ] Voice chat between friends (WebRTC)
- [ ] Sounds and music
- [ ] Credits and achievements

## Art and names

The artwork and character designs belong to the game's creator. Before releasing publicly, check that every name, word and image is original and that you have the rights to use it.
