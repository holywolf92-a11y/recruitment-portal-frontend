#!/usr/bin/env node

const express = require('express');
const path = require('path');
const axios = require('axios');

const app = express();
const PORT = process.env.PORT || 3000;

// Backend URL from environment or default
// Prefer explicit env vars, but fall back to the known live API service.
// NOTE: gleaming-healing is a Redis service and recruitment-portal-backend-production-d1f7
// no longer exists; both 404 for API routes.
const BACKEND_URL = (
  process.env.BACKEND_URL ||
  process.env.API_BASE_URL ||
  (process.env.VITE_API_BASE_URL || '').replace(/\/api\/?$/, '') ||
  'https://glorious-flexibility-production.up.railway.app'
).replace(/\/+$/, '');

// Serve static files from build directory
app.use(express.static(path.join(__dirname, 'build')));

// Share target (installed app → Share): normally the service worker answers this. If it
// isn't running yet, the shared files can't be kept, so just open the inbox.
app.post('/share-target', (req, res) => res.redirect(303, '/staff/whatsapp'));

// Parse requests with increased limits
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Proxy API requests to backend
app.use('/api', async (req, res) => {
  try {
    const apiUrl = `${BACKEND_URL}${req.originalUrl}`;
    const response = await axios({
      method: req.method,
      url: apiUrl,
      data: req.body,
      headers: {
        ...req.headers,
        'host': new URL(BACKEND_URL).host,
      },
      validateStatus: function (status) {
        // Accept any status code (including 304) as valid
        return status >= 200 && status < 600;
      },
    });
    res.status(response.status).send(response.data);
  } catch (error) {
    // Only log actual errors, not valid HTTP responses
    if (error.response) {
      console.error('Proxy error:', error.response.status, error.message);
      res.status(error.response.status).json({ 
        error: error.message 
      });
    } else {
      console.error('Proxy error:', error.message);
      res.status(500).json({ 
        error: error.message 
      });
    }
  }
});

// Serve index.html for all routes (SPA)
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'build', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Frontend server running on port ${PORT}`);
  console.log(`Backend proxying to ${BACKEND_URL}`);
});
