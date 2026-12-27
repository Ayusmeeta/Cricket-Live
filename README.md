# Krikbuzz Live
Live cricket match centre with a looping demo match.
Live: https://cricket-live-c1dc.onrender.com

## Setup
Install Node.js, run `npm install`, set the variables in `.env.example`, run `npm start`, open http://localhost:3000

Test fan login: fan@test.com / password123

## API
- GET /api/health
- POST /api/auth/signup, /api/auth/login
- GET /api/matches
- GET /api/matches/:id/balls?since=
- WebSocket /ws?matchId=demo&since=
- POST /api/matches/:id/predictions, chat, ask, simulate (Bearer token)
- GET /api/matches/:id/leaderboard

## Feature status
Working: auth and roles, live scoreboard, replay, predictions, leaderboard, moderated chat, Ask the Match.

Limited: simulate is admin-only but only reports status. Login, predictions, chat and Ask have no screen (API only). UI is plain HTML.

Not built: AI commentary, automated tests, G1, G2, bonus.

## Tests (manual)
- Health, balls API, signup, live scoreboard: passed
- Reconnect replay after 15 seconds offline: passed
- Prediction scored 10 points on leaderboard: passed
- Ask "top scorer": returned an answer
- Chat: clean message 201, abusive message 422
- Fan calling simulate: 403
- Rate limit, 50 clients, 1-second delivery: not tested

## AI usage log
- Claude: planning, generated code and documents, setup guidance.
- Groq (openai/gpt-oss-20b): Ask the Match classification and chat moderation.
- Verification: manual tests above.