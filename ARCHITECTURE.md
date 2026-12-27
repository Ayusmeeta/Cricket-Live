# Architecture
```mermaid
flowchart LR
  Browser -->|HTTP and WebSocket| Server[Node and Express on Render]
  Server --> DB[(Supabase Postgres)]
  Server --> Groq
```
## Data model
- users: id, email, name, password_hash, role
- matches: id, name
- balls: seq, data (JSON)
- predictions: user_id, match_id, innings, over_no, bucket, points
- chat_messages: id, user_id, match_id, text, created_at

## Realtime and replay
Each ball is saved, then broadcast. A reconnecting client sends its last seq, receives later balls, then joins the live list.

## AI safeguards
For Ask, the model only picks a statistic and code calculates it. Chat is posted only if moderation returns "allow"; if the AI fails, it is rejected.

## Trade-offs
- One server with in-memory cache and rate limit: simple, but cannot scale out.
- Plain HTML instead of React: faster to build.
- Free hosting can sleep or restart.

## Scaling to 20,000 fans
The single WebSocket server is the first limit. Add instances, a load balancer and Redis pub/sub.
