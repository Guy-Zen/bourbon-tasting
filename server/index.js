const express = require('express');
const cors = require('cors');
const path = require('path');
const seed = require('./seed');

const authRoutes = require('./routes/auth');
const roundRoutes = require('./routes/rounds');
const bourbonRoutes = require('./routes/bourbons');
const scoreRoutes = require('./routes/scores');

const app = express();
const PORT = process.env.PORT || 3001;
const IS_PROD = process.env.NODE_ENV === 'production';

// SESSION_SECRET is available for future signing needs; warn if missing in prod
if (IS_PROD && !process.env.SESSION_SECRET) {
  console.warn('⚠️  SESSION_SECRET is not set. Set it in your Railway environment variables.');
}

// In production the frontend is served from the same origin, so CORS only
// needs to be permissive in development.
if (!IS_PROD) {
  app.use(cors({
    origin: ['http://localhost:5173', 'http://localhost:3000'],
    credentials: true,
  }));
}

app.disable('x-powered-by');
app.use((req,res,next)=>{res.set('X-Content-Type-Options','nosniff');res.set('Referrer-Policy','no-referrer');res.set('X-Frame-Options','DENY');next()});
app.use(express.json({limit:'32kb'}));
app.use('/api',(req,res,next)=>{res.set('Cache-Control','no-store');next()});
const attempts=new Map();
app.use(['/api/login','/api/guest'],(req,res,next)=>{
 if(req.method!=='POST')return next();
 const now=Date.now(),key=req.ip;
 for(const [k,v] of attempts)if(v.until<=now)attempts.delete(k);
 const item=attempts.get(key)||{n:0,until:now+60000};
 if(item.n>=20)return res.status(429).json({error:'Too many attempts; try again in a minute'});
 item.n++;attempts.set(key,item);next();
});

// API routes
app.use('/api', authRoutes);
app.use('/api/rounds', roundRoutes);
app.use('/api/rounds/:id/bourbons', bourbonRoutes);
app.use('/api/scores', scoreRoutes);
app.use('/api/v2', require('./routes/v2'));

// Health check
app.get('/api/health', (req, res) => res.json({ ok: true }));

app.use('/api',(req,res)=>res.status(404).json({error:'API route not found'}));
app.use((err,req,res,next)=>{console.error('Request error:',err.message);if(!res.headersSent)res.status(err.status||500).json({error:err.status===400?'Invalid request':'Request failed'});else next(err)});
// Serve React frontend in production (must come AFTER all /api routes)
if (IS_PROD) {
  const clientDist = path.join(__dirname, '../client/dist');
  app.use(express.static(clientDist));
  app.get('*', (req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

async function start() {
  await seed();
  require('./backup').start();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 Server running on http://0.0.0.0:${PORT}`);
  });
}

if(require.main===module)start().catch(e=>{console.error(e.message);process.exit(1)});
module.exports=app;
