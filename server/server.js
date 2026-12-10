const express = require('express');
const cors = require('cors');
const path = require('path');
const dotenv = require('dotenv');

// Load environment variables reliably regardless of working directory
dotenv.config({ path: path.join(__dirname, '.env') });
dotenv.config({ path: path.join(__dirname, '..', '.env') });
dotenv.config();

const { connectDB, isMongoConnected, getLastConnectionError } = require('./config/db');

const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const complaintRoutes = require('./routes/complaintRoutes');
const taskRoutes = require('./routes/taskRoutes');
const departmentRoutes = require('./routes/departmentRoutes');
const auditLogRoutes = require('./routes/auditLogRoutes');
const unitRoutes = require('./routes/unitRoutes');
const companyRoutes = require('./routes/companyRoutes');
const certificateRoutes = require('./routes/certificateRoutes');
const ghgRoutes = require('./routes/ghgRoutes');
const committeeRoutes = require('./routes/committeeRoutes');
const { identifyCompany } = require('./middleware/companyMiddleware');

const app = express();

// Disable ETag generation so browser always receives 200 OK with fresh data instead of 304 Not Modified
app.set('etag', false);

// Global anti-caching middleware: eliminates 304 Not Modified across all API and server routes
app.use((req, res, next) => {
  // Strip conditional request headers so Express never triggers 304 Not Modified
  delete req.headers['if-none-match'];
  delete req.headers['if-modified-since'];

  // Enforce zero-cache headers across all API and static routes
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Surrogate-Control', 'no-store');
  next();
});

// Enable CORS for frontend
app.use(
  cors({
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Unit-Id',
      'x-unit-id',
      'X-Company-Slug',
      'x-company-slug',
      'X-Company-Id',
      'x-company-id',
      'X-Workspace-Slug',
      'x-workspace-slug',
    ],
  })
);

// Body parser
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));

// Static uploads folder for camera photos with explicit CORS and Cross-Origin headers
const uploadsPath = path.join(__dirname, 'uploads');
app.use(
  '/uploads',
  (req, res, next) => {
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(200);
    }
    next();
  },
  express.static(uploadsPath)
);

// DB initialization for serverless and standalone execution
let connectingPromise = null;
const ensureDBConnected = async () => {
  if (isMongoConnected()) {
    return true;
  }
  if (connectingPromise) {
    return connectingPromise;
  }
  connectingPromise = (async () => {
    try {
      const connected = await connectDB();
      if (connected) {
        console.log('⚡ [Server] MongoDB database operational.');
      } else {
        console.log('⚡ [Server] Operating with resilient fallback store.');
      }
      return connected;
    } catch (err) {
      console.warn('⚠️ [Server] Database initialization notice:', err.message);
      return false;
    } finally {
      connectingPromise = null;
    }
  })();
  return connectingPromise;
};

// Ensure DB is ready on incoming API requests and prevent browser 304 caching
app.use('/api', async (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  try {
    await ensureDBConnected();
    next();
  } catch (err) {
    console.error('[DB Initialization Error]:', err);
    next(err);
  }
});

// Company Workspace Isolation Middleware (runs request context inside AsyncLocalStorage)
app.use('/api', identifyCompany);
app.use(['/auth', '/users', '/complaints', '/tasks', '/departments', '/audit-logs', '/units', '/companies', '/certificates', '/ghg', '/committee-meetings'], identifyCompany);

// API Overview & Documentation helper (useful for Postman testing & browser verification)
const apiOverview = (req, res) => {
  res.status(200).json({
    success: true,
    name: 'Textile & Garment QMS Complaints System API',
    status: 'ONLINE',
    database: isMongoConnected() ? 'MongoDB (Connected)' : 'Resilient In-Memory Mode',
    message: 'Welcome to the Garment QMS REST API! Use the endpoints below to test with Postman.',
    auth: {
      loginEndpoint: 'POST /api/auth/login',
      postmanInstructions: '1. Send POST /api/auth/login with {"identifier": "<email_or_employeeId>", "password": "<password>"}.\n2. Copy the "token" from response.\n3. Add header "Authorization: Bearer <token>" to your Postman requests.'
    },
    endpoints: {
      health: 'GET /api/health',
      login: 'POST /api/auth/login',
      register: 'POST /api/auth/register',
      me: 'GET /api/auth/me',
      complaints: 'GET /api/complaints',
      createComplaint: 'POST /api/complaints',
      complaintDetail: 'GET /api/complaints/:id',
      kpiStats: 'GET /api/complaints/stats/kpi',
      adminOversight: 'GET /api/complaints/admin/oversight',
      departmentCompliance: 'GET /api/complaints/admin/department-compliance',
      tasks: 'GET /api/tasks',
      users: 'GET /api/users',
      departments: 'GET /api/departments',
    },
  });
};

// Root & overview endpoints for Postman / web probes
app.get('/', apiOverview);
app.get('/api', apiOverview);
app.get('/health', (req, res) => res.redirect('/api/health'));
app.get('/favicon.ico', (req, res) => {
  const icoPath = path.join(__dirname, '../client/public/favicon.ico');
  if (require('fs').existsSync(icoPath)) {
    return res.sendFile(icoPath);
  }
  res.status(204).end();
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    system: 'Textile & Garment QMS Complaints System',
    database: isMongoConnected() ? 'MongoDB' : 'In-Memory Resilient Store',
    mongoConnected: isMongoConnected(),
    lastError: typeof getLastConnectionError === 'function' ? getLastConnectionError() : null,
    timestamp: new Date().toISOString(),
  });
});

// Company Directory and Validation Routes
app.use('/api/companies', companyRoutes);
app.use('/companies', companyRoutes);

// API Routes
app.use('/api/auth', authRoutes);
app.use('/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/users', userRoutes);
app.use('/api/complaints', complaintRoutes);
app.use('/complaints', complaintRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/tasks', taskRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/departments', departmentRoutes);
app.use('/api/audit-logs', auditLogRoutes);
app.use('/audit-logs', auditLogRoutes);
app.use('/api/units', unitRoutes);
app.use('/units', unitRoutes);
app.use('/api/certificates', certificateRoutes);
app.use('/certificates', certificateRoutes);
app.use('/api/ghg', ghgRoutes);
app.use('/ghg', ghgRoutes);
app.use('/api/committee-meetings', committeeRoutes);
app.use('/committee-meetings', committeeRoutes);

// Central Error Handler
app.use((err, req, res, next) => {
  console.error('[Server Error]:', err);

  // Multer error handling
  if (err.name === 'MulterError') {
    return res.status(400).json({
      success: false,
      message: `File upload error: ${err.message}`,
    });
  }

  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal Server Error',
  });
});

const PORT = process.env.PORT || 5000;

// Start standalone server only when executed directly
if (require.main === module) {
  ensureDBConnected()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`=======================================================`);
        console.log(`🧵 GARMENT QMS SERVER ONLINE ON PORT ${PORT}`);
        console.log(`📍 REST API: http://localhost:${PORT}/api`);
        console.log(`📸 Proof Uploads: http://localhost:${PORT}/uploads`);
        console.log(`🗄️ Database: ${isMongoConnected() ? 'MongoDB' : 'Resilient In-Memory Mode'}`);
        console.log(`=======================================================`);
      });
    })
    .catch((err) => {
      console.error('Fatal database startup failure:', err);
    });
}

module.exports = app;
