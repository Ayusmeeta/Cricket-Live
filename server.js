const express = require('express');
const http = require('http');
const { WebSocketServer } = require('ws');

const app = express();
app.use(express.json());
// Health check required by the brief
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

// One server handles both web requests and WebSockets
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
wss.on('connection', ws => ws.on('error', console.error));

server.listen(process.env.PORT || 3000, () => console.log('Running'));