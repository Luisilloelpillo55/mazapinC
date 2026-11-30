require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const { createProxyMiddleware } = require('http-proxy-middleware');

const app = express();
const PORT = Number(process.env.API_GATEWAY_PORT || 4000);
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';
const ALLOWED_ORIGINS = [
  FRONTEND_URL,
  'http://127.0.0.1:3000',
  'http://[::1]:3000',
  'http://localhost:8081',
  'http://127.0.0.1:8081'
];
const USERS_SERVICE_URL = process.env.USERS_SERVICE_URL || 'http://localhost:4010';
const PRODUCTS_SERVICE_URL = process.env.PRODUCTS_SERVICE_URL || 'http://localhost:4020';
const WEARABLE_SERVICE_URL = process.env.WEARABLE_SERVICE_URL || 'http://localhost:4030';

const corsOptions = {
  origin(origin, callback) {
    if (!origin || ALLOWED_ORIGINS.includes(origin)) {
      return callback(null, true);
    }
    callback(new Error(`CORS policy blocked origin ${origin}`));
  },
  credentials: true
};

app.use(helmet());
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(express.json({
  strict: false,
  limit: '10mb',
  type: ['application/json', 'application/*+json']
}));

app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    console.warn(`Invalid JSON body on ${req.method} ${req.originalUrl}: ${err.message}`);
    return res.status(400).json({ error: 'Invalid JSON body' });
  }
  next(err);
});

function proxyBodyRewrite(proxyReq, req) {
  const hasBody = Number(req.headers['content-length']) > 0 || Boolean(req.headers['transfer-encoding']);
  if (!req.body || (!Object.keys(req.body).length && !hasBody)) return;
  const bodyData = JSON.stringify(req.body);
  proxyReq.setHeader('Content-Type', 'application/json');
  proxyReq.setHeader('Content-Length', Buffer.byteLength(bodyData));
  proxyReq.write(bodyData);
  proxyReq.end();
}

app.get('/api', (req, res) => {
  res.json({ service: 'Mazapin API Gateway', uptime: process.uptime(), timestamp: new Date().toISOString() });
});

app.use('/api/auth', createProxyMiddleware({
  target: USERS_SERVICE_URL,
  changeOrigin: true,
  secure: false,
  pathRewrite: { '^/api/auth': '/api/auth' },
  onProxyReq: (proxyReq, req, res) => {
    proxyReq.setHeader('X-Forwarded-Host', req.headers.host);
    proxyBodyRewrite(proxyReq, req);
  }
}));

app.use('/api/users', createProxyMiddleware({
  target: USERS_SERVICE_URL,
  changeOrigin: true,
  secure: false,
  pathRewrite: { '^/api/users': '/api/users' },
  onProxyReq: proxyBodyRewrite
}));

app.use('/api/orders', createProxyMiddleware({
  target: USERS_SERVICE_URL,
  changeOrigin: true,
  secure: false,
  pathRewrite: { '^/api/orders': '/api/orders' },
  onProxyReq: proxyBodyRewrite
}));

app.use('/api/reports', createProxyMiddleware({
  target: USERS_SERVICE_URL,
  changeOrigin: true,
  secure: false,
  pathRewrite: { '^/api/reports': '/api/reports' },
  onProxyReq: proxyBodyRewrite
}));

app.use('/api/status', createProxyMiddleware({
  target: USERS_SERVICE_URL,
  changeOrigin: true,
  secure: false,
  pathRewrite: { '^/api/status': '/api/status' }
}));

app.use('/api/cart', createProxyMiddleware({
  target: USERS_SERVICE_URL,
  changeOrigin: true,
  secure: false,
  pathRewrite: { '^/api/cart': '/api/cart' },
  onProxyReq: proxyBodyRewrite
}));

app.use('/api/events', createProxyMiddleware({
  target: USERS_SERVICE_URL,
  changeOrigin: true,
  secure: false,
  pathRewrite: { '^/api/events': '/api/events' }
}));

app.use('/api/products', createProxyMiddleware({
  target: PRODUCTS_SERVICE_URL,
  changeOrigin: true,
  secure: false,
  pathRewrite: { '^/api/products': '/api/products' },
  onProxyReq: proxyBodyRewrite
}));

app.use('/api/search', createProxyMiddleware({
  target: PRODUCTS_SERVICE_URL,
  changeOrigin: true,
  secure: false,
  pathRewrite: { '^/api/search': '/api/search' }
}));

const wearableProxy = createProxyMiddleware({
  target: WEARABLE_SERVICE_URL,
  changeOrigin: true,
  secure: false,
  ws: true,
  onProxyReq: proxyBodyRewrite
});

app.use('/api/wearable', wearableProxy);

const server = app.listen(PORT, () => {
  console.log(`Mazapin API Gateway running on http://localhost:${PORT}`);
});

server.on('upgrade', (request, socket, head) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  if (pathname === '/api/wearable/socket') {
    wearableProxy.upgrade(request, socket, head);
  } else {
    socket.destroy();
  }
});
