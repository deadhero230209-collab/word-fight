/**
 * Single-port reverse proxy so LAN devices (phones on Wi-Fi) and public HTTPS tunnels
 * reach Next.js, Fastify REST API (/api/*), and Socket.IO WebSockets (/socket.io/*)
 * on one origin (default :3000).
 */
import http from 'node:http';
import net from 'node:net';

const PORT = Number(process.env.PORT ?? process.env.GATEWAY_PORT ?? 3000);
const HOST = process.env.GATEWAY_HOST ?? '0.0.0.0';
const WEB_PORT = Number(process.env.WEB_PORT ?? 3001);
const API_PORT = Number(process.env.API_PORT ?? 4000);

function isApiPath(url = '/') {
  return url === '/api' || url.startsWith('/api/') || url.startsWith('/socket.io');
}

const server = http.createServer((req, res) => {
  const targetPort = isApiPath(req.url) ? API_PORT : WEB_PORT;
  const headers = { ...req.headers };
  if (req.socket.remoteAddress) {
    headers['x-forwarded-for'] = headers['x-forwarded-for']
      ? `${headers['x-forwarded-for']}, ${req.socket.remoteAddress}`
      : req.socket.remoteAddress;
  }

  const proxyReq = http.request(
    {
      hostname: '127.0.0.1',
      port: targetPort,
      method: req.method,
      path: req.url,
      headers,
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode ?? 502, proxyRes.headers);
      proxyRes.pipe(res);
    },
  );

  proxyReq.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(502, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Upstream service starting, retry in a moment' }));
    } else {
      res.end();
    }
  });

  req.on('aborted', () => proxyReq.destroy());
  req.pipe(proxyReq);
});

server.on('upgrade', (req, clientSocket, head) => {
  const targetPort = isApiPath(req.url) ? API_PORT : WEB_PORT;
  const upstream = net.connect(targetPort, '127.0.0.1', () => {
    clientSocket.setNoDelay(true);
    upstream.setNoDelay(true);
    let raw = `${req.method} ${req.url} HTTP/${req.httpVersion}\r\n`;
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      raw += `${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}\r\n`;
    }
    raw += '\r\n';
    upstream.write(raw);
    if (head && head.length > 0) upstream.write(head);
    upstream.pipe(clientSocket);
    clientSocket.pipe(upstream);
  });

  const killBoth = () => {
    if (!clientSocket.destroyed) clientSocket.destroy();
    if (!upstream.destroyed) upstream.destroy();
  };
  upstream.on('error', killBoth);
  clientSocket.on('error', killBoth);
  upstream.on('close', () => !clientSocket.destroyed && clientSocket.end());
  clientSocket.on('close', () => !upstream.destroyed && upstream.end());
});

server.listen(PORT, HOST, () => {
  console.log(
    `[gateway] listening on http://${HOST}:${PORT} -> web :${WEB_PORT}, api/ws :${API_PORT}`,
  );
});

const shutdown = () => {
  server.close(() => process.exit(0));
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
