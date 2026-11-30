require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const mysql = require('mysql2/promise');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { Client } = require('@elastic/elasticsearch');

const app = express();
const PORT = Number(process.env.PRODUCTS_SERVICE_PORT || 4020);
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';
const ALLOWED_ORIGINS = [
  FRONTEND_URL,
  'http://127.0.0.1:3000',
  'http://[::1]:3000',
  'http://localhost:8081',
  'http://127.0.0.1:8081'
];
const ELASTICSEARCH_URL = process.env.ELASTICSEARCH_URL || 'http://localhost:9200';
const ELASTICSEARCH_INDEX = process.env.ELASTICSEARCH_INDEX || 'products';
const JWT_SECRET = process.env.JWT_SECRET || 'mazapin-secret';

const elasticClient = process.env.ELASTICSEARCH_ENABLED === 'false' || !ELASTICSEARCH_URL
  ? null
  : new Client({ node: ELASTICSEARCH_URL });

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'mazapin',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  decimalNumbers: true
});

app.use(helmet());
app.use(cors({ origin: ALLOWED_ORIGINS }));
app.options('*', cors({ origin: ALLOWED_ORIGINS }));
app.use(express.json());

function normalizeProductRow(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    price: Number(row.price),
    vendorPrice: Number(row.vendorPrice ?? row.vendor_price ?? 0),
    stock: Number(row.stock),
    badge: row.badge,
    image: row.image || 'https://images.unsplash.com/photo-1517678032254-fa7be35a5d2c?auto=format&fit=crop&w=1200&q=80'
  };
}

function adminOnly(req, res, next) {
  const authorization = req.headers.authorization || '';
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return res.status(401).json({ error: 'No autorizado' });

  try {
    req.user = jwt.verify(token, JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Token inválido o expirado' });
  }

  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Acceso exclusivo para administradores' });
  }
  next();
}

async function indexProductInElastic(product) {
  if (!elasticClient) return;

  try {
    await elasticClient.index({
      index: ELASTICSEARCH_INDEX,
      id: product.id,
      document: {
        id: product.id,
        title: product.title,
        description: product.description,
        category: product.category,
        price: Number(product.price),
        vendorPrice: Number(product.vendorPrice || 0),
        stock: Number(product.stock),
        badge: product.badge || '',
        image: product.image || ''
      }
    });
  } catch (error) {
    console.warn('ElasticSearch index error:', error.message);
  }
}

async function searchProductsFromElastic(query, limit) {
  if (!elasticClient) {
    return null;
  }

  try {
    const result = await elasticClient.search({
      index: ELASTICSEARCH_INDEX,
      body: {
        query: {
          multi_match: {
            query,
            type: 'best_fields',
            fields: ['title^4', 'description^2', 'category^2', 'badge'],
            fuzziness: 'AUTO'
          }
        },
        sort: [{ _score: 'desc' }],
        size: limit
      }
    });

    const hits = (result.body?.hits?.hits || []).map(hit => ({
      ...hit._source,
      _score: hit._score
    }));

    return {
      query,
      total: result.body?.hits?.total?.value ?? hits.length,
      hits,
      tookMs: result.body?.took ?? 0,
      source: 'elasticsearch'
    };
  } catch (error) {
    console.warn('ElasticSearch search unavailable, using fallback:', error.message);
    return null;
  }
}

async function searchWebFromDuckDuckGo(query, limit) {
  if (process.env.WEB_SEARCH_ENABLED === 'false') {
    return null;
  }

  try {
    const response = await fetch(`https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1&kp=-2`, {
      headers: {
        'User-Agent': 'Mozilla/5.0'
      }
    });

    if (!response.ok) {
      return null;
    }

    const data = await response.json();
    const topics = Array.isArray(data?.RelatedTopics) ? data.RelatedTopics : [];
    const hits = [];

    const pushTopic = (item) => {
      if (!item || typeof item !== 'object') return;
      const title = item.Text ? String(item.Text).split(' - ')[0].trim() : item.Name || 'Resultado web';
      const url = item.FirstURL || item.URL || '';
      const description = item.Text ? String(item.Text).replace(new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[-–:]?\\s*`, 'i'), '').trim() : 'Resultado web real';
      if (url && title) {
        hits.push({
          id: `${url}-${hits.length}`,
          title,
          description: description || 'Resultado web real',
          url,
          source: 'duckduckgo',
          category: 'web'
        });
      }
    };

    topics.forEach(topic => {
      if (Array.isArray(topic.Topics)) {
        topic.Topics.forEach(pushTopic);
      } else {
        pushTopic(topic);
      }
    });

    return {
      query,
      total: hits.length,
      hits: hits.slice(0, limit),
      tookMs: 0,
      source: 'duckduckgo'
    };
  } catch (error) {
    console.warn('DuckDuckGo search failed:', error.message);
    return null;
  }
}

app.get('/api/products', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, title, description, category, price, vendor_price AS vendorPrice, stock, badge, image
       FROM products
       ORDER BY title`
    );
    res.json(rows.map(normalizeProductRow));
  } catch (error) {
    console.error('Products error:', error);
    res.status(500).json({ error: 'No se pudieron obtener productos' });
  }
});

app.get('/api/search', async (req, res) => {
  try {
    const query = String(req.query.q || '').trim();
    const limit = Math.min(Number(req.query.limit || 10), 25);

    if (!query) {
      return res.json({ query: '', total: 0, hits: [], tookMs: 0, source: 'elasticsearch' });
    }

    const elasticResult = await searchProductsFromElastic(query, limit);
    if (elasticResult && elasticResult.hits.length > 0) {
      return res.json(elasticResult);
    }

    const internetResult = await searchWebFromDuckDuckGo(query, limit);
    if (internetResult && internetResult.hits.length > 0) {
      return res.json(internetResult);
    }

    const [rows] = await pool.query(
      `SELECT id, title, description, category, price, vendor_price AS vendorPrice, stock, badge, image
       FROM products
       ORDER BY title`
    );

    const normalizedQuery = query.toLowerCase();
    const hits = rows
      .filter(row => {
        const haystack = [row.title, row.description, row.category, row.badge].join(' ').toLowerCase();
        return haystack.includes(normalizedQuery);
      })
      .slice(0, limit)
      .map(normalizeProductRow);

    return res.json({
      query,
      total: hits.length,
      hits,
      tookMs: 0,
      source: 'fallback'
    });
  } catch (error) {
    console.error('Search error:', error);
    res.status(500).json({ error: 'No se pudo ejecutar la búsqueda' });
  }
});

app.post('/api/products', adminOnly, async (req, res) => {
  try {
    const { title, description, category, price, vendorPrice, stock, badge, image } = req.body || {};
    if (!title || !description || !category || price === undefined || vendorPrice === undefined || stock === undefined) {
      return res.status(400).json({ error: 'Datos incompletos para crear producto' });
    }

    const newProduct = {
      id: crypto.randomUUID ? crypto.randomUUID() : `prod-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      title: String(title).trim(),
      description: String(description).trim(),
      category: String(category).trim(),
      price: Number(price),
      vendor_price: Number(vendorPrice),
      stock: Number(stock),
      badge: badge ? String(badge).trim() : null,
      image: image ? String(image).trim() : null
    };

    const createdProduct = {
      id: newProduct.id,
      title: newProduct.title,
      description: newProduct.description,
      category: newProduct.category,
      price: newProduct.price,
      vendorPrice: newProduct.vendor_price,
      stock: newProduct.stock,
      badge: newProduct.badge,
      image: newProduct.image || 'https://images.unsplash.com/photo-1517678032254-fa7be35a5d2c?auto=format&fit=crop&w=1200&q=80'
    };

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      await connection.execute(
        `INSERT INTO products (id, title, description, category, price, vendor_price, stock, badge, image)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          newProduct.id,
          newProduct.title,
          newProduct.description,
          newProduct.category,
          newProduct.price,
          newProduct.vendor_price,
          newProduct.stock,
          newProduct.badge,
          newProduct.image
        ]
      );

      const [registeredUsers] = await connection.query(
        `SELECT DISTINCT user_id
         FROM wearable_devices
         WHERE revoked_at IS NULL`
      );
      for (const { user_id: userId } of registeredUsers) {
        await connection.execute(
          `INSERT INTO wearable_notifications
             (id, event_key, user_id, type, title, message, product_id, product_json)
           VALUES (?, ?, ?, 'product_added', 'Nuevo producto disponible', ?, ?, ?)
           ON DUPLICATE KEY UPDATE event_key = VALUES(event_key)`,
          [
            crypto.randomUUID(),
            `product_added:${newProduct.id}:${userId}`,
            userId,
            `Se agregó ${createdProduct.title} al catálogo.`,
            newProduct.id,
            JSON.stringify(createdProduct)
          ]
        );
      }
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    await indexProductInElastic(createdProduct);

    try {
      const usersServiceUrl = process.env.USERS_SERVICE_URL || 'http://localhost:4010';
      await fetch(`${usersServiceUrl}/api/internal/product-added`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(createdProduct)
      });
    } catch (notifyError) {
      console.warn('No se pudo notificar al servicio de usuarios sobre el producto:', notifyError);
    }

    res.status(201).json(createdProduct);
  } catch (error) {
    console.error('Product create error:', error);
    res.status(500).json({ error: 'No se pudo crear el producto' });
  }
});

app.listen(PORT, () => {
  console.log(`Mazapin Products Service running on http://localhost:${PORT}`);
});
